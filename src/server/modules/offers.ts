// Negotiable exclusives: when a producer sets the Exclusive license to "open to offers", buyers send an offer
// (an amount and/or a message). The producer accepts at a final price or declines. An accepted offer lets that
// buyer check out the exclusive at the agreed price within 72 hours, through the normal hold + payment flow.
import { liveChallenge } from "./challenge-lock.ts";
import { z } from "zod";
import { addMinutes, all, insert, now, one, run, tx, uuid } from "../db.ts";
import { type Actor, requireActor, requireRole, requireVerified } from "../auth.ts";
import { badRequest, conflict, forbidden, notFound } from "../errors.ts";
import { audit, notify } from "../audit.ts";
import { formatMoney } from "../money.ts";
import { registerSweep } from "../queue.ts";

export const OFFER_ACCEPT_HOURS = 72;
const OPEN = ["pending", "accepted"];

const shape = (o: any) => ({
  id: o.id, beatId: o.beat_id, beatTitle: o.beat_title, licenseVersionId: o.license_version_id, status: o.status as string,
  amountMinor: o.amount_minor as number | null, acceptedMinor: o.accepted_minor as number | null, message: o.message, sellerNote: o.seller_note,
  buyerName: o.buyer_name, expiresAt: o.expires_at, createdAt: o.created_at, respondedAt: o.responded_at, orderId: o.order_id,
});
const SELECT = `SELECT x.*, b.title beat_title, u.name buyer_name FROM exclusive_offers x JOIN beats b ON b.id=x.beat_id JOIN users u ON u.id=x.buyer_id`;

export function makeOffer(actorIn: Actor | null, beatId: string, input: unknown) {
  const actor = requireVerified(actorIn);
  const d = z.object({ amount: z.coerce.number().min(1).max(10_000_000).optional().nullable(), message: z.string().trim().max(600).default("") }).parse(input);
  if (!d.amount && d.message.length < 5) throw badRequest("Add an amount or a short message for the producer");
  return tx(() => {
    const beat = one("SELECT b.*, p.user_id seller_id FROM beats b JOIN producer_profiles p ON p.id=b.producer_id WHERE b.id=?", beatId);
    if (!beat || beat.status !== "published") throw conflict("This beat is no longer available");
    if (beat.seller_id === actor.id) throw badRequest("You can't make an offer on your own beat");
    const lic = one("SELECT * FROM license_versions WHERE beat_id=? AND tier='exclusive' AND is_current=1", beatId);
    if (!lic || lic.price_mode !== "offer") throw badRequest("This exclusive has a fixed price — buy it directly");
    if (one(`SELECT 1 FROM exclusive_offers WHERE beat_id=? AND buyer_id=? AND status IN ('pending','accepted')`, beatId, actor.id)) throw conflict("You already have an open offer on this beat");
    const id = uuid();
    const amount = d.amount ? Math.round(d.amount * 100) : null;
    insert("exclusive_offers", { id, beat_id: beatId, license_version_id: lic.id, buyer_id: actor.id, seller_user_id: beat.seller_id, amount_minor: amount, message: d.message, status: "pending", created_at: now() });
    audit(actor.id, "offer.create", "beat", beatId, { offerId: id, amount });
    notify(beat.seller_id, "offer", `New offer on "${beat.title}"`, `${amount ? formatMoney(amount) : "Price to discuss"} from ${actor.name}${d.message ? ` — “${d.message.slice(0, 140)}”` : ""}`, "/producer?tab=offers");
    return shape(one(`${SELECT} WHERE x.id=?`, id));
  });
}

export function withdrawOffer(actorIn: Actor | null, offerId: string) {
  const actor = requireActor(actorIn);
  const o = one("SELECT x.*, b.title FROM exclusive_offers x JOIN beats b ON b.id=x.beat_id WHERE x.id=?", offerId);
  if (!o || o.buyer_id !== actor.id) throw notFound("Offer not found");
  if (!OPEN.includes(o.status)) throw conflict(`This offer is already ${o.status}`);
  run("UPDATE exclusive_offers SET status='withdrawn', responded_at=? WHERE id=?", now(), offerId);
  audit(actor.id, "offer.withdraw", "beat", o.beat_id, { offerId });
  notify(o.seller_user_id, "offer", `Offer withdrawn on "${o.title}"`, `${actor.name} withdrew their offer.`, "/producer?tab=offers");
}

export function respondOffer(actorIn: Actor | null, offerId: string, input: unknown) {
  const actor = requireRole(actorIn, "beatmaker");
  const d = z.object({ action: z.enum(["accept", "decline"]), amount: z.coerce.number().min(1).max(10_000_000).optional().nullable(), note: z.string().trim().max(400).default("") }).parse(input);
  return tx(() => {
    const o = one("SELECT x.*, b.title, b.status beat_status FROM exclusive_offers x JOIN beats b ON b.id=x.beat_id WHERE x.id=?", offerId);
    if (!o) throw notFound("Offer not found");
    if (o.seller_user_id !== actor.id) throw forbidden("This offer is for someone else's beat");
    if (o.status !== "pending") throw conflict(`This offer is already ${o.status}`);
    if (d.action === "decline") {
      run("UPDATE exclusive_offers SET status='declined', seller_note=?, responded_at=? WHERE id=?", d.note, now(), offerId);
      audit(actor.id, "offer.decline", "beat", o.beat_id, { offerId });
      notify(o.buyer_id, "offer", `Offer declined for "${o.title}"`, d.note || "The producer declined this offer. You can send a new one.", `/beats/${o.beat_id}`);
      return shape(one(`${SELECT} WHERE x.id=?`, offerId));
    }
    if (o.beat_status !== "published") throw conflict("This beat is no longer on sale");
    if (liveChallenge(o.beat_id)) throw conflict("This beat is in a challenge. You can accept exclusive offers once the challenge ends");
    const lic = one("SELECT is_current FROM license_versions WHERE id=?", o.license_version_id);
    if (!lic?.is_current) throw conflict("You changed this beat's exclusive licence since the offer — ask the buyer to send a new one");
    const finalMinor = d.amount ? Math.round(d.amount * 100) : o.amount_minor;
    if (!finalMinor) throw badRequest("Set the price you're accepting");
    const expires = addMinutes(new Date(), OFFER_ACCEPT_HOURS * 60);
    run("UPDATE exclusive_offers SET status='accepted', accepted_minor=?, seller_note=?, expires_at=?, responded_at=? WHERE id=?", finalMinor, d.note, expires, now(), offerId);
    audit(actor.id, "offer.accept", "beat", o.beat_id, { offerId, acceptedMinor: finalMinor });
    notify(o.buyer_id, "offer", `Offer accepted for "${o.title}" 🎉`, `Agreed price ${formatMoney(finalMinor)}. Complete checkout within ${OFFER_ACCEPT_HOURS} hours to secure the exclusive.${d.note ? ` Note: “${d.note}”` : ""}`, `/beats/${o.beat_id}`);
    return shape(one(`${SELECT} WHERE x.id=?`, offerId));
  });
}

export function sellerOffers(actorIn: Actor | null) {
  const actor = requireRole(actorIn, "beatmaker");
  return all(`${SELECT} WHERE x.seller_user_id=? ORDER BY CASE x.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, x.created_at DESC LIMIT 200`, actor.id).map(shape);
}

export function myOffers(actorIn: Actor | null) {
  const actor = requireActor(actorIn);
  return all(`${SELECT} WHERE x.buyer_id=? ORDER BY x.created_at DESC LIMIT 100`, actor.id).map(shape);
}

/** The signed-in buyer's latest offer on a beat (shown on the beat page). */
export function myOfferForBeat(actor: Actor | null, beatId: string) {
  if (!actor) return null;
  const o = one(`${SELECT} WHERE x.beat_id=? AND x.buyer_id=? ORDER BY x.created_at DESC LIMIT 1`, beatId, actor.id);
  return o ? shape(o) : null;
}

/** Used by checkout: an accepted, unexpired offer for this buyer and license. */
export function acceptedOfferForCheckout(offerId: string, buyerId: string, licenseVersionId: string) {
  const o = one("SELECT * FROM exclusive_offers WHERE id=?", offerId);
  if (!o || o.buyer_id !== buyerId) throw notFound("Offer not found");
  if (o.status !== "accepted") throw conflict(o.status === "purchased" ? "You've already bought this exclusive" : `This offer is ${o.status}`);
  if (o.expires_at && o.expires_at < now()) throw conflict("This accepted offer has expired — send a new one", "offer_expired");
  if (o.license_version_id !== licenseVersionId) throw conflict("This offer was for a different licence version", "license_stale");
  return o as { id: string; accepted_minor: number };
}

/** After an exclusive sells: mark the buyer's offer purchased and close everyone else's. */
export function settleOffersAfterExclusiveSale(beatId: string, orderId: string) {
  run("UPDATE exclusive_offers SET status='purchased' WHERE order_id=?", orderId);
  const beat = one("SELECT title FROM beats WHERE id=?", beatId);
  for (const o of all("SELECT id, buyer_id FROM exclusive_offers WHERE beat_id=? AND status IN ('pending','accepted')", beatId)) {
    run("UPDATE exclusive_offers SET status='closed', responded_at=? WHERE id=?", now(), o.id);
    notify(o.buyer_id, "offer", `"${beat?.title}" exclusive has been sold`, "Your offer was closed because the exclusive rights were sold to another buyer.", "/beats");
  }
}

// Accepted offers that weren't paid within the window expire.
registerSweep(() => {
  for (const o of all("SELECT x.id, x.buyer_id, x.seller_user_id, b.title FROM exclusive_offers x JOIN beats b ON b.id=x.beat_id WHERE x.status='accepted' AND x.expires_at < ?", now())) {
    run("UPDATE exclusive_offers SET status='expired' WHERE id=? AND status='accepted'", o.id);
    notify(o.buyer_id, "offer", `Accepted offer expired for "${o.title}"`, "The checkout window closed. You can send a new offer.", "/beats");
  }
});
