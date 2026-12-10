// Paystack client (Ghana: GHS, mobile money + card). Server-side only; the secret key never reaches the browser.
// Docs: https://paystack.com/docs/api/
import crypto from "node:crypto";
import { AppError } from "../errors.ts";

const API = "https://api.paystack.co";
const secret = () => process.env.PAYSTACK_SECRET_KEY || "";

export const paystackEnabled = () => /^sk_(test|live)_/.test(secret());
/** "paystack:test" / "paystack:live": test and live subaccounts are different objects at Paystack, so we keep them apart. */
export const paystackMode = () => (secret().startsWith("sk_live_") ? "paystack:live" : "paystack:test");

async function call<T = any>(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<T> {
  if (!paystackEnabled()) throw new AppError(503, "payments_unavailable", "Online payments are coming soon.");
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${secret()}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    console.error("[paystack] network", path, e);
    throw new AppError(502, "provider_unreachable", "We couldn't reach the payment provider. Please try again.");
  }
  const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!res.ok || !json?.status) {
    console.error("[paystack]", method, path, res.status, json?.message);
    throw new AppError(res.status >= 500 ? 502 : 400, "provider_error", json?.message || "The payment provider rejected the request.");
  }
  return json.data as T;
}

/** Webhook authenticity: HMAC-SHA512 of the raw body with the secret key, in x-paystack-signature. */
export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  if (!signature || !paystackEnabled()) return false;
  const expected = crypto.createHmac("sha512", secret()).update(rawBody).digest("hex");
  return signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// ---------------- Banks & mobile money networks
export type PayoutBank = { code: string; name: string; type: "mobile_money" | "bank" };
let banksCache: { at: number; list: PayoutBank[] } | null = null;
export async function payoutBanks(): Promise<PayoutBank[]> {
  if (banksCache && Date.now() - banksCache.at < 6 * 3600_000) return banksCache.list;
  const rows = await call<{ code: string; name: string; type: string; active?: boolean; is_deleted?: boolean }[]>("GET", "/bank?currency=GHS&perPage=200");
  const list = rows
    .filter((b) => b.active !== false && !b.is_deleted)
    .map((b) => ({
      code: b.code,
      // Paystack still lists Telecel under its old name.
      name: b.type === "mobile_money" ? ({ MTN: "MTN MoMo", VOD: "Telecel Cash", ATL: "AirtelTigo Money" } as Record<string, string>)[b.code] ?? b.name : b.name,
      type: (b.type === "mobile_money" ? "mobile_money" : "bank") as PayoutBank["type"],
    }))
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "mobile_money" ? -1 : 1));
  banksCache = { at: Date.now(), list };
  return list;
}

export async function resolveAccount(accountNumber: string, bankCode: string) {
  const d = await call<{ account_name: string }>("GET", `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
  return d.account_name;
}

// ---------------- Subaccounts (split payments: the seller's share settles straight to them)
export async function upsertSubaccount(existingCode: string | null, input: { businessName: string; bankCode: string; accountNumber: string; email?: string }) {
  const body = {
    business_name: input.businessName.slice(0, 100),
    settlement_bank: input.bankCode,
    account_number: input.accountNumber,
    // Our commission is set per transaction (transaction_charge), so the default percentage is unused.
    percentage_charge: 0,
    primary_contact_email: input.email,
  };
  const d = existingCode
    ? await call<{ subaccount_code: string; account_name?: string }>("PUT", `/subaccount/${encodeURIComponent(existingCode)}`, body)
    : await call<{ subaccount_code: string; account_name?: string }>("POST", "/subaccount", body);
  return { subaccountCode: d.subaccount_code, accountName: d.account_name ?? null };
}

// ---------------- Transactions
export async function initializeTransaction(input: {
  email: string; amountMinor: number; currency: string; reference: string; callbackUrl: string;
  subaccount: string; platformChargeMinor: number; metadata: Record<string, unknown>;
}) {
  const d = await call<{ authorization_url: string; access_code: string; reference: string }>("POST", "/transaction/initialize", {
    email: input.email,
    amount: input.amountMinor,
    currency: input.currency,
    reference: input.reference,
    callback_url: input.callbackUrl,
    channels: ["mobile_money", "card"],
    subaccount: input.subaccount,
    transaction_charge: input.platformChargeMinor, // SoundzRoot's commission, a flat amount in pesewas
    bearer: "subaccount", // Paystack's processing fee comes out of the seller's share, as in our ledger
    metadata: { ...input.metadata, cancel_action: input.callbackUrl },
  });
  return d.authorization_url;
}

export type PaystackTransaction = { id: number; status: string; reference: string; amount: number; currency: string; channel?: string; fees?: number | null };
export async function verifyTransaction(reference: string) {
  return call<PaystackTransaction>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
}

// ---------------- Refunds
export type PaystackRefund = { id: number; amount: number; currency: string; status: string; transaction?: number | { id: number; reference?: string } };
export async function createRefund(reference: string, amountMinor: number, note: string) {
  return call<PaystackRefund>("POST", "/refund", { transaction: reference, amount: amountMinor, merchant_note: note.slice(0, 200) });
}
export async function listRefunds(reference: string) {
  // /refund filters by transaction id, so look the transaction up first.
  const t = await verifyTransaction(reference);
  return call<PaystackRefund[]>("GET", `/refund?transaction=${t.id}&perPage=100`);
}
