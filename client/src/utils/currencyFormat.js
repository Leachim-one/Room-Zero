const NGN_FORMATTER = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const SYMBOLS = { NGN: '₦', USD: '$', EUR: '€', GBP: '£' };

export function formatNaira(amount = 0) {
  const num = Math.round(Number(amount) || 0);
  const formatted = NGN_FORMATTER.format(num).replace(/NGN\s*/g, '₦');
  return formatted.includes('₦') ? formatted : `₦${num.toLocaleString('en-US')}`;
}

export function formatMoneyDual(nairaValue = 0, originalAmount = null, originalCurrency = 'NGN', exchangeRateUsed = 1) {
  const ngnText = formatNaira(nairaValue);
  const cur = String(originalCurrency || 'NGN').toUpperCase();
  if (cur === 'NGN' || originalAmount === null || originalAmount === undefined) {
    return ngnText;
  }
  const sym = SYMBOLS[cur] || `${cur} `;
  const origFmt = Number(originalAmount).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const rateFmt = Math.round(Number(exchangeRateUsed) || 0).toLocaleString('en-US');
  return `${ngnText} (${sym}${origFmt} at ₦${rateFmt})`;
}
