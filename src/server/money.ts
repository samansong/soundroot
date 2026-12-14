// Commercial model (spec §01). Validate before launch; values are configuration, not constants of nature.
export const BEAT_COMMISSION_BPS = 1200; // 12% of beat sales
export const STUDIO_COMMISSION_BPS = 2000; // 20% of studio payments made online through SoundzRoot (booking deposits and project balances); the studio gets 80%. Walk-ins recorded by staff take no money through us, so nothing is charged.
export const PROVIDER_FEE_BPS = 195; // sandbox provider processing fee
export const CURRENCY = "GHS";

export const bps = (amount: number, b: number) => Math.round((amount * b) / 10_000);

export function formatMoney(minor: number, currency = CURRENCY) {
  const v = (minor / 100).toLocaleString("en-GH", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${currency} ${v}`;
}
