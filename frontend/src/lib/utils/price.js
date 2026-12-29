// Either groups of three separated by spaces/apostrophes ("1 299,00"), or plain digits with . and ,
const NUMBER = /\d{1,3}(?:[ \u00a0\u202f'’]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d[\d.,]*/;

function parseNumber(raw) {
  const value = raw.replace(/[ \u00a0\u202f'’]/g, '').replace(/[.,]+$/, '');
  const lastDot = value.lastIndexOf('.');
  const lastComma = value.lastIndexOf(',');
  const last = Math.max(lastDot, lastComma);
  if (last === -1) return Number(value);

  const separator = value[last];
  const hasBoth = lastDot !== -1 && lastComma !== -1;
  const repeated = value.indexOf(separator) !== last;
  // "1.299" and "1,299" are thousands; "1.299,00" and "1299,5" have a decimal part.
  const isDecimal = !repeated && (hasBoth || value.length - last - 1 !== 3);
  if (!isDecimal) return Number(value.replace(/[.,]/g, ''));
  return Number(`${value.slice(0, last).replace(/[.,]/g, '')}.${value.slice(last + 1)}`);
}

function parseCurrency(text) {
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/\bRSD\b|\bdin\b|дин/i.test(text)) return 'RSD';
  if (/(^|[^a-z])\$|\bUSD\b/i.test(text)) return 'USD';
  // Another currency was named: guessing EUR would turn 5000 ₽ into 5000 €.
  if (/[\p{Sc}\p{L}]/u.test(text)) return null;
  return 'EUR';
}

/**
 * Parse a price written as text, e.g. "1 299,00 €" or "$1,299.00".
 * @returns {{ amount: number, currency: string } | null} null when it cannot be stored reliably
 */
export function parsePrice(text) {
  const match = String(text ?? '').match(NUMBER);
  const currency = parseCurrency(String(text ?? ''));
  if (!match || !currency) return null;
  const amount = parseNumber(match[0]);
  return Number.isFinite(amount) ? { amount, currency } : null;
}
