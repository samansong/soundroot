// Payout accounts: where a seller's share of each sale goes. With Paystack split payments the seller's share is
// settled by Paystack straight to this MoMo wallet or bank account; SoundzRoot never holds it.
import { z } from "zod";
import { all, insert, now, one, run, uuid } from "../db.ts";
import { type Actor, hasRole, requireActor, requireStudio, requireVerified } from "../auth.ts";
import { conflict, forbidden } from "../errors.ts";
import { audit, notify } from "../audit.ts";
import { paystackEnabled, paystackMode, payoutBanks, resolveAccount, upsertSubaccount } from "../payments/paystack.ts";

export type PayoutOwner = { kind: "user" | "studio"; id: string };

export function payoutAccountFor(owner: PayoutOwner) {
  if (!paystackEnabled()) return null;
  const a = one("SELECT * FROM payout_accounts WHERE owner_kind=? AND owner_id=? AND provider=?", owner.kind, owner.id, paystackMode());
  return a ? { subaccountCode: a.subaccount_code as string, bankName: a.bank_name as string, accountType: a.account_type as string, last4: a.account_last4 as string, accountName: a.account_name as string, updatedAt: a.updated_at as string } : null;
}

/** Who receives the money for an order: the producer for beats, the studio for bookings and projects. */
export function payeeForOrder(order: { kind: string; booking_id?: string | null; project_id?: string | null; id: string }): PayoutOwner {
  if (order.kind === "beat") return { kind: "user", id: one("SELECT seller_user_id FROM order_items WHERE order_id=? LIMIT 1", order.id)!.seller_user_id };
  const studioId = order.kind === "booking"
    ? one("SELECT studio_id FROM bookings WHERE id=?", order.booking_id ?? null)!.studio_id
    : one("SELECT studio_id FROM projects WHERE id=?", order.project_id ?? null)!.studio_id;
  return { kind: "studio", id: studioId };
}

/** For pages: can this producer (by profile id) or studio take payments right now? Always true without Paystack. */
export function payeeReady(owner: { producerProfileId: string } | { studioId: string }) {
  if (!paystackEnabled()) return true;
  if ("studioId" in owner) return !!payoutAccountFor({ kind: "studio", id: owner.studioId });
  const u = one("SELECT user_id FROM producer_profiles WHERE id=?", owner.producerProfileId);
  return !!u && !!payoutAccountFor({ kind: "user", id: u.user_id });
}

/** With Paystack on, a seller must have somewhere to be paid before anyone can pay them. */
export function assertPayee(owner: PayoutOwner) {
  if (!paystackEnabled() || payoutAccountFor(owner)) return;
  throw conflict(
    owner.kind === "user"
      ? "This producer hasn't set up where to receive payments yet, so this beat can't be bought right now."
      : "This studio hasn't set up where to receive payments yet, so it can't take online payments right now.",
    "payee_not_ready",
  );
}

function authorise(actorIn: Actor | null, owner: PayoutOwner) {
  const actor = requireActor(actorIn);
  if (owner.kind === "user") {
    if (owner.id !== actor.id) throw forbidden();
    if (!hasRole(actor, "beatmaker")) throw forbidden("Producers only");
  } else {
    const { membership } = requireStudio(actor, owner.id, "finance");
    if (membership.role !== "owner") throw forbidden("Only the studio owner can change where the studio is paid");
  }
  return actor;
}

/** Studios this producer owns that already have a payout account they could reuse for beat sales. */
function ownedStudioAccounts(userId: string) {
  return all(
    `SELECT s.id, s.name FROM memberships m JOIN studios s ON s.id=m.studio_id
     WHERE m.user_id=? AND m.role='owner' AND m.revoked_at IS NULL ORDER BY s.name`, userId,
  ).flatMap((st) => {
    const a = payoutAccountFor({ kind: "studio", id: st.id });
    return a ? [{ studioId: st.id as string, studioName: st.name as string, bankName: a.bankName, last4: a.last4, accountName: a.accountName }] : [];
  });
}

export async function getPayoutSetup(actorIn: Actor | null, owner: PayoutOwner) {
  const actor = authorise(actorIn, owner);
  if (!paystackEnabled()) return { enabled: false as const, account: null, banks: [], studioAccounts: [] };
  const studioAccounts = owner.kind === "user" ? ownedStudioAccounts(actor.id) : [];
  return { enabled: true as const, account: payoutAccountFor(owner), banks: await payoutBanks(), studioAccounts };
}

/** A producer who owns a studio can have beat sales paid to the studio's payout account, without re-entering it. */
export function useStudioPayoutAccount(actorIn: Actor | null, studioId: string) {
  const actor = requireVerified(authorise(actorIn, { kind: "user", id: requireActor(actorIn).id }));
  requireStudio(actor, studioId, "finance");
  if (!ownedStudioAccounts(actor.id).some((s) => s.studioId === studioId)) throw forbidden("Only a studio you own with a payout account can be used");
  const src = one("SELECT * FROM payout_accounts WHERE owner_kind='studio' AND owner_id=? AND provider=?", studioId, paystackMode())!;
  const copy = {
    subaccount_code: src.subaccount_code, bank_code: src.bank_code, bank_name: src.bank_name, account_type: src.account_type,
    account_last4: src.account_last4, account_name: src.account_name, updated_by: actor.id, updated_at: now(),
  };
  const existing = one("SELECT id FROM payout_accounts WHERE owner_kind='user' AND owner_id=? AND provider=?", actor.id, paystackMode());
  if (existing) run(`UPDATE payout_accounts SET ${Object.keys(copy).map((k) => `${k}=?`).join(", ")} WHERE id=?`, ...Object.values(copy), existing.id);
  else insert("payout_accounts", { id: uuid(), owner_kind: "user", owner_id: actor.id, provider: paystackMode(), ...copy, created_at: now() });
  audit(actor.id, "payout_account.use_studio", "user", actor.id, { studioId, last4: copy.account_last4 });
  notify(actor.id, "payout", existing ? "Payout account changed" : "Payout account added", `Beat sales now go to ${copy.account_name} · ${copy.bank_name} ending ${copy.account_last4} (your studio's account). If this wasn't you, contact support now.`, "/producer");
  return payoutAccountFor({ kind: "user", id: actor.id })!;
}

const accountInput = z.object({
  bankCode: z.string().min(2).max(20),
  accountNumber: z.string().transform((s) => s.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{8,20}$/, "Enter the number using digits only")),
});

/** Checks the account with Paystack, creates or updates the seller's subaccount, and stores what we show back. */
export async function savePayoutAccount(actorIn: Actor | null, owner: PayoutOwner, input: unknown) {
  const actor = requireVerified(authorise(actorIn, owner));
  if (!paystackEnabled()) throw conflict("Online payments are coming soon.", "payments_unavailable");
  const d = accountInput.parse(input);
  const bank = (await payoutBanks()).find((b) => b.code === d.bankCode);
  if (!bank) throw conflict("Choose a mobile money network or bank from the list");
  let accountName: string;
  try { accountName = await resolveAccount(d.accountNumber, d.bankCode); } catch {
    throw conflict(bank.type === "mobile_money" ? "We couldn't find a wallet with that number on this network. Check the number and network." : "We couldn't verify that account number with this bank.", "account_unverified");
  }
  const name = owner.kind === "user"
    ? one("SELECT display_name n FROM producer_profiles WHERE user_id=?", owner.id)?.n ?? actor.name
    : one("SELECT name n FROM studios WHERE id=?", owner.id)!.n;
  const existing = one("SELECT * FROM payout_accounts WHERE owner_kind=? AND owner_id=? AND provider=?", owner.kind, owner.id, paystackMode());
  // If this Paystack account is shared (a producer using their studio's account), changing it here must not move the
  // other one's money too: create a separate Paystack account instead of editing the shared one.
  const shared = existing && one("SELECT 1 FROM payout_accounts WHERE subaccount_code=? AND id<>?", existing.subaccount_code, existing.id);
  const sub = await upsertSubaccount(existing && !shared ? existing.subaccount_code : null, { businessName: `${name} (SoundzRoot)`, bankCode: d.bankCode, accountNumber: d.accountNumber, email: actor.email });
  const row = {
    subaccount_code: sub.subaccountCode, bank_code: bank.code, bank_name: bank.name, account_type: bank.type,
    account_last4: d.accountNumber.slice(-4), account_name: sub.accountName || accountName, updated_by: actor.id, updated_at: now(),
  };
  if (existing) {
    run(`UPDATE payout_accounts SET ${Object.keys(row).map((k) => `${k}=?`).join(", ")} WHERE id=?`, ...Object.values(row), existing.id);
  } else {
    insert("payout_accounts", { id: uuid(), owner_kind: owner.kind, owner_id: owner.id, provider: paystackMode(), ...row, created_at: now() });
  }
  audit(actor.id, "payout_account.save", owner.kind, owner.id, { bank: bank.code, last4: row.account_last4 });
  // Changing where money goes is sensitive: always tell the account holder(s).
  const recipients = owner.kind === "user" ? [owner.id] : all("SELECT user_id FROM memberships WHERE studio_id=? AND role='owner' AND revoked_at IS NULL", owner.id).map((m) => m.user_id);
  for (const u of recipients) notify(u, "payout", existing ? "Payout account changed" : "Payout account added", `Payments now go to ${row.account_name} · ${bank.name} ending ${row.account_last4}. If this wasn't you, contact support now.`, owner.kind === "user" ? "/producer" : "/studio");
  return payoutAccountFor(owner)!;
}
