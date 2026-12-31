/**
 * Promo codes (SS-21). An organiser makes codes for one event: a percentage or a fixed amount off
 * the tickets, with an optional use limit and end date. A fan applies one at checkout when paying
 * for everyone. The best discount wins: a promo code and the group discount don't stack.
 *
 * A use counts while an order with the code is paid or being paid, so an abandoned Stripe page
 * gives its use back.
 */
import { db } from "./db";
import type { Tx } from "./orders";
import { priceFor, type Price } from "./seatlogic";
import { InvalidInputError } from "./venues";

type Promo = { id: string; percentOff: number | null; amountOff: number | null };

/** Price for these seats with an optional promo code. */
export function priceWithPromo(seatPrices: number[], promo: Promo | null): Price & { promoOff: number } {
  const base = priceFor(seatPrices);
  if (!promo) return { ...base, promoOff: 0 };
  const off = Math.min(base.subtotal, promo.percentOff ? Math.round((base.subtotal * promo.percentOff) / 100) : (promo.amountOff ?? 0));
  if (off <= base.discount) return { ...base, promoOff: 0 };
  return { ...base, discount: off, total: base.subtotal + base.fee - off, promoOff: off };
}

const norm = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");
const LIVE_ORDERS = { status: { in: ["PAID", "AWAITING_PAYMENT"] as ("PAID" | "AWAITING_PAYMENT")[] } };

export async function createPromo(organisationId: string, eventId: string, input: { code: string; percentOff?: number | null; amountOff?: number | null; maxUses?: number | null; expiresAt?: Date | null }) {
  const event = await db().event.findFirst({ where: { id: eventId, organisationId } });
  if (!event) throw new InvalidInputError("That event isn't yours.");
  const code = norm(input.code);
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new InvalidInputError("Codes are 3 to 20 letters, numbers or dashes.");
  const pct = input.percentOff ?? null;
  const amt = input.amountOff ?? null;
  if ((pct == null) === (amt == null)) throw new InvalidInputError("Give a percentage or an amount off, not both.");
  if (pct != null && !(Number.isInteger(pct) && pct >= 1 && pct <= 100)) throw new InvalidInputError("The percentage must be between 1 and 100.");
  if (amt != null && !(Number.isInteger(amt) && amt >= 1)) throw new InvalidInputError("The amount off must be more than zero.");
  if (input.maxUses != null && !(Number.isInteger(input.maxUses) && input.maxUses >= 1)) throw new InvalidInputError("The use limit must be 1 or more.");
  if (await db().promoCode.count({ where: { eventId, code } })) throw new InvalidInputError("This event already has that code.");
  return db().promoCode.create({ data: { organisationId, eventId, code, percentOff: pct, amountOff: amt, maxUses: input.maxUses ?? null, expiresAt: input.expiresAt ?? null } });
}

export async function promosFor(eventId: string, organisationIds: string[]) {
  const codes = await db().promoCode.findMany({ where: { eventId, organisationId: { in: organisationIds } }, orderBy: { createdAt: "asc" }, include: { _count: { select: { orders: { where: { status: "PAID" } } } } } });
  return codes.map((c) => ({ ...c, used: c._count.orders }));
}

export async function setPromoActive(organisationId: string, promoId: string, active: boolean) {
  await db().promoCode.updateMany({ where: { id: promoId, organisationId }, data: { active } });
}

/** Why this code can't be used now, or null if it can. Pass the transaction when about to charge. */
async function promoProblem(tx: Tx | ReturnType<typeof db>, promo: { id: string; active: boolean; maxUses: number | null; expiresAt: Date | null }, now: Date) {
  if (!promo.active || (promo.expiresAt && promo.expiresAt <= now)) return "This code has ended.";
  if (promo.maxUses != null && (await tx.order.count({ where: { promoCodeId: promo.id, ...LIVE_ORDERS } })) >= promo.maxUses) return "This code has been used up.";
  return null;
}

/** Applies a code to the fan's hold. Returns the new price. */
export async function applyPromo(holdId: string, userId: string, rawCode: string, now = new Date()) {
  const hold = await db().hold.findFirst({ where: { id: holdId, userId, status: "ACTIVE" }, include: { seats: { include: { tier: true } } } });
  if (!hold) throw new InvalidInputError("Your hold has ended. Pick seats again.");
  const promo = await db().promoCode.findUnique({ where: { eventId_code: { eventId: hold.eventId, code: norm(rawCode) } } });
  if (!promo) throw new InvalidInputError("That code doesn't work for this event.");
  const problem = await promoProblem(db(), promo, now);
  if (problem) throw new InvalidInputError(problem);
  const price = priceWithPromo(hold.seats.map((s) => s.tier.price), promo);
  if (!price.promoOff) throw new InvalidInputError("Your group discount is already better than this code, so we kept it.");
  await db().hold.update({ where: { id: holdId }, data: { promoCodeId: promo.id } });
  return price;
}

export async function removePromo(holdId: string, userId: string) {
  await db().hold.updateMany({ where: { id: holdId, userId }, data: { promoCodeId: null } });
}

export class PromoEndedError extends InvalidInputError {}

/**
 * The price to charge for a hold, inside the payment transaction. Locks the code so two fans can't
 * both take its last use. If the code ended since it was applied, nothing is charged and the fan is
 * told (callers remove the code so the checkout page shows the new total).
 */
export async function chargeFor(tx: Tx, hold: { promoCodeId: string | null; seats: { tier: { price: number } }[] }, now: Date) {
  const prices = hold.seats.map((s) => s.tier.price);
  if (!hold.promoCodeId) return { ...priceWithPromo(prices, null), promoCodeId: null };
  await tx.$queryRaw`SELECT id FROM "PromoCode" WHERE id = ${hold.promoCodeId} FOR UPDATE`;
  const promo = await tx.promoCode.findUnique({ where: { id: hold.promoCodeId } });
  const problem = promo ? await promoProblem(tx, promo, now) : "This code has ended.";
  if (problem) throw new PromoEndedError(`${problem} We've taken it off, so check the new total.`);
  const price = priceWithPromo(prices, promo!);
  return { ...price, promoCodeId: price.promoOff ? promo!.id : null };
}
