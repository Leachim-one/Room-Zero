/**
 * Central Treasury Money Formatter.
 * Ensures consistent Intl currency formatting everywhere and strict fixed-width masking
 * in Telegram/external outputs whenever mask mode is active.
 */

export const MASKED_AMOUNT_PLACEHOLDER = '••••';

export function minorToMajor(minorUnits = 0) {
  return Math.round(Number(minorUnits || 0)) / 100;
}

export function majorToMinor(majorAmount = 0) {
  const num = Number(majorAmount || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Formats integer minor units (or major unit when minor=false) cleanly with Intl.
 */
export function formatCurrencyAmount(
  value,
  { currency = 'NGN', fromMinor = false, showDecimals = null } = {}
) {
  const major = fromMinor ? minorToMajor(value) : Number(value || 0);
  const safeMajor = Number.isFinite(major) ? major : 0;
  const hasKobo = Math.abs(Math.round(safeMajor * 100) % 100) > 0;
  const decimals = showDecimals !== null ? showDecimals : hasKobo ? 2 : 0;
  const absFormatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safeMajor));

  const prefix = currency === 'XOF' ? 'XOF ' : '₦';
  return safeMajor < 0 ? `-${prefix}${absFormatted}` : `${prefix}${absFormatted}`;
}

/**
 * ONLY helper permitted to format money in outgoing Telegram Treasury messages & confirmations.
 * When masked=true, returns a fixed-width placeholder ('••••') leaking zero digits or magnitude.
 */
export function formatTelegramMoney(
  value,
  { masked = false, currency = 'NGN', fromMinor = false, sign = '' } = {}
) {
  if (masked) {
    return `${currency === 'XOF' ? 'XOF ' : ''}${MASKED_AMOUNT_PLACEHOLDER}`;
  }
  const formatted = formatCurrencyAmount(value, { currency, fromMinor });
  if (sign === '+' && !formatted.startsWith('-')) return `+${formatted}`;
  if (sign === '-' && !formatted.startsWith('-')) return `-${formatted}`;
  return formatted;
}
