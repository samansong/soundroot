// License certificates: every purchased license gets its own number (SRL-XXXX-XXXX-XXXX), a signed snapshot of
// what was granted, and a public verify page. Status (valid / under review / revoked) is read live from the order,
// so refunds and chargebacks show up immediately.
//
// Signing: Ed25519. The private key comes from LICENSE_SIGNING_KEY (PKCS#8 PEM) or, if unset, a key file generated
// next to the database. Public keys are stored in signing_keys and published at /api/v1/licenses/keys, so anyone can
// check a certificate's signature offline, and old certificates still verify after a key rotation.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { all, insert, now, one, uuid } from "../db.ts";
import { registerSweep } from "../queue.ts";
import type { LicenseTerms } from "./catalog.ts";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const GROUPS = 3; // 12 base-32 characters = 60 random bits
export const CERT_PREFIX = "SRL";

export function newCertificateNumber(): string {
  const chars = Array.from({ length: GROUPS * 4 }, () => CROCKFORD[crypto.randomInt(32)]).join("");
  return `${CERT_PREFIX}-${chars.match(/.{4}/g)!.join("-")}`;
}

/** Accepts "srl 7kq4 m9xd 2pht", "SRL-7KQ4-M9XD-2PHT", "7KQ4M9XD2PHT"; reads O as 0 and I/L as 1. Null if malformed. */
export function normaliseCertificateNumber(input: string): string | null {
  let s = String(input ?? "").toUpperCase().replace(/[\s\-_.]/g, "");
  if (s.startsWith(CERT_PREFIX)) s = s.slice(CERT_PREFIX.length);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== GROUPS * 4 || [...s].some((c) => !CROCKFORD.includes(c))) return null;
  return `${CERT_PREFIX}-${s.match(/.{4}/g)!.join("-")}`;
}

// ---------------- Signing keys
type Key = { kid: string; privateKey: crypto.KeyObject };
let cached: Key | null = null;

function keyFile() {
  const dbFile = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.DATABASE_PATH || "data/soundroot.db");
  return path.join(path.dirname(dbFile), "keys", "license-signing.pem");
}

function signingKey(): Key {
  if (cached) return cached;
  let pem = process.env.LICENSE_SIGNING_KEY?.replace(/\\n/g, "\n");
  if (!pem) {
    const file = keyFile();
    if (fs.existsSync(file)) pem = fs.readFileSync(file, "utf8");
    else {
      const { privateKey } = crypto.generateKeyPairSync("ed25519");
      pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, pem, { mode: 0o600, flag: "wx" });
    }
  }
  const privateKey = crypto.createPrivateKey(pem);
  const publicKey = crypto.createPublicKey(privateKey);
  const der = publicKey.export({ type: "spki", format: "der" });
  const kid = crypto.createHash("sha256").update(der).digest("hex").slice(0, 16);
  if (!one("SELECT 1 FROM signing_keys WHERE kid=?", kid)) {
    insert("signing_keys", { kid, algorithm: "Ed25519", public_pem: publicKey.export({ type: "spki", format: "pem" }).toString(), created_at: now() });
  }
  cached = { kid, privateKey };
  return cached;
}

export function publicSigningKeys() {
  signingKey();
  return all("SELECT kid, algorithm, public_pem, created_at FROM signing_keys ORDER BY created_at").map((k) => ({
    kid: k.kid, algorithm: k.algorithm, publicKeyPem: k.public_pem, createdAt: k.created_at,
  }));
}

/** Deterministic JSON: object keys sorted at every level, so the same content always hashes the same. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object).sort().filter((k) => (v as any)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson((v as any)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

// ---------------- Issuing
export type CertificatePayload = {
  v: 1;
  number: string;
  issuedAt: string;
  beat: { id: string; title: string; producer: string };
  license: { tier: string; name: string; version: number; exclusive: boolean };
  terms: LicenseTerms;
  licensee: { name: string };
};

/** Issues the certificate for a paid order item, or returns the existing one. Idempotent; safe inside a transaction. */
export function issueCertificate(orderItemId: string) {
  const existing = one("SELECT * FROM license_certificates WHERE order_item_id=?", orderItemId);
  if (existing) return existing;
  const item = one("SELECT oi.*, o.buyer_id, o.paid_at, o.created_at order_created FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE oi.id=?", orderItemId);
  if (!item?.license_snapshot_json || !item.beat_id) return null;
  const snap = JSON.parse(item.license_snapshot_json);
  const buyer = one("SELECT name FROM users WHERE id=?", item.buyer_id)!;
  let number = newCertificateNumber();
  while (one("SELECT 1 FROM license_certificates WHERE number=?", number)) number = newCertificateNumber();
  const payload: CertificatePayload = {
    v: 1, number, issuedAt: item.paid_at ?? item.order_created,
    beat: { id: snap.beat.id, title: snap.beat.title, producer: snap.beat.producer },
    license: { tier: snap.tier, name: snap.name, version: snap.version, exclusive: !!snap.terms.exclusive },
    terms: snap.terms,
    licensee: { name: buyer.name },
  };
  const body = canonicalJson(payload);
  const key = signingKey();
  const row = {
    id: uuid(), number, order_item_id: item.id, order_id: item.order_id, beat_id: item.beat_id,
    payload_json: body,
    content_hash: crypto.createHash("sha256").update(body).digest("hex"),
    signature: crypto.sign(null, Buffer.from(body), key.privateKey).toString("base64url"),
    key_id: key.kid, issued_at: payload.issuedAt,
  };
  insert("license_certificates", row);
  return row;
}

export function certificateFor(orderItemId: string): { number: string; contentHash: string; keyId: string } | null {
  const c = one("SELECT number, content_hash, key_id FROM license_certificates WHERE order_item_id=?", orderItemId);
  return c ? { number: c.number, contentHash: c.content_hash, keyId: c.key_id } : null;
}

// Backfill licenses sold before certificates existed (and any missed issuance), a batch at a time.
registerSweep(() => {
  for (const r of all(
    `SELECT oi.id FROM order_items oi JOIN orders o ON o.id=oi.order_id
     LEFT JOIN license_certificates c ON c.order_item_id=oi.id
     WHERE c.id IS NULL AND oi.beat_id IS NOT NULL AND oi.license_snapshot_json IS NOT NULL
       AND o.status IN ('paid','partially_refunded','disputed','refunded') AND o.paid_at IS NOT NULL
     LIMIT 50`,
  )) issueCertificate(r.id);
});

// ---------------- Verifying
export type VerifyStatus = "valid" | "under_review" | "revoked" | "tampered";

function checkSignature(c: any): boolean {
  const k = one("SELECT public_pem FROM signing_keys WHERE kid=?", c.key_id);
  if (!k) return false;
  const hashOk = crypto.createHash("sha256").update(c.payload_json).digest("hex") === c.content_hash;
  let sigOk = false;
  try { sigOk = crypto.verify(null, Buffer.from(c.payload_json), crypto.createPublicKey(k.public_pem), Buffer.from(c.signature, "base64url")); } catch { sigOk = false; }
  return hashOk && sigOk;
}

/** Public lookup by certificate number. Shows only what a license holder would show a label or distributor. */
export function verifyCertificate(input: string) {
  const number = normaliseCertificateNumber(input);
  if (!number) return { found: false as const, reason: "format" as const };
  const c = one("SELECT * FROM license_certificates WHERE number=?", number);
  if (!c) return { found: false as const, reason: "unknown" as const, number };
  const p = JSON.parse(c.payload_json) as CertificatePayload;
  const o = one("SELECT status FROM orders WHERE id=?", c.order_id)!;
  const ent = one("SELECT revoked_at FROM entitlements WHERE order_item_id=?", c.order_item_id);
  const signatureValid = checkSignature(c);

  let status: VerifyStatus = "valid";
  let changedAt: string | null = null;
  if (!signatureValid) status = "tampered";
  else if (o.status === "refunded" || ent?.revoked_at) {
    status = "revoked";
    changedAt = ent?.revoked_at ?? one<{ t: string }>("SELECT MAX(created_at) t FROM ledger_entries WHERE order_id=? AND entry_type='collected_refund'", c.order_id)?.t ?? null;
  } else if (o.status === "disputed") status = "under_review";

  // A non-exclusive license sold before the beat went exclusive stays valid; say so, since the beat is off the store.
  let exclusiveSoldAt: string | null = null;
  if (!p.license.exclusive) {
    exclusiveSoldAt = one<{ t: string }>(
      `SELECT MIN(o.paid_at) t FROM order_items oi JOIN orders o ON o.id=oi.order_id
       WHERE oi.beat_id=? AND json_extract(oi.license_snapshot_json,'$.tier')='exclusive' AND o.status IN ('paid','partially_refunded','disputed')`,
      c.beat_id,
    )?.t ?? null;
  }
  return {
    found: true as const,
    number,
    status,
    changedAt,
    issuedAt: p.issuedAt,
    beat: p.beat,
    license: p.license,
    terms: p.terms,
    licensee: p.licensee,
    exclusiveSoldAt: exclusiveSoldAt && exclusiveSoldAt > p.issuedAt ? exclusiveSoldAt : null,
    signature: { valid: signatureValid, algorithm: "Ed25519", keyId: c.key_id, contentHash: c.content_hash },
  };
}

/** Machine-readable record for offline checks: the exact signed bytes, signature and key id. */
export function certificateRecord(input: string) {
  const number = normaliseCertificateNumber(input);
  const c = number ? one("SELECT payload_json, signature, key_id, content_hash FROM license_certificates WHERE number=?", number) : null;
  if (!c) return null;
  return { payload: c.payload_json, signature: c.signature, keyId: c.key_id, contentHash: c.content_hash, algorithm: "Ed25519" };
}
