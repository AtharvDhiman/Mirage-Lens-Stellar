const currency =
  /(?:inr|usd|eur|usdt|btc|eth|gbp|aud|cad|jpy|cny|sgd|nzd|hkd|aed|brl|chf|mxn|zar|kes|ksh|pln|nok|sek|dkk|pkr|php|thb|idr|myr|ngn|krw|bhd|sar|bdt|twd|vnd|rs(?=\.? \d))/
const symbol = /(?:\b(?:a|c|nz|hk|s|us|r)\$|[₹$€£¥₦₱₩฿])/
const number = /(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)/
export const externalCurrency = new RegExp('\\b' + currency.source + '(?:\\b|(?=\\d))|' + symbol.source)
export const externalAmount = new RegExp(
  '(?:' +
    symbol.source +
    ' ?|\\b' +
    currency.source +
    ' ?)' +
    number.source +
    '\\b|\\b' +
    number.source +
    ' ' +
    currency.source +
    '\\b',
  'g',
)

// Currency alone gives no evidence of a recipient. For the expanded external
// vocabulary require a single positive amount and a complete arrival clause.
// The markers belong only to this grammar, never to an extracted claim.
export function externalCredit(line: string) {
  if (/[¤§@]/.test(line) || line.length > 500) return false
  if (/\b(?:you|your)\b/.test(line) && /\b(?:i|my)\b/.test(line)) return false
  const compact = line
    .replace(/[.! ]+$/, '')
    .replace(externalAmount, (value) => (/[1-9]/.test(value) ? '¤' : value))
    .replace(
      /\b(?:my|your|the buyers|the customers|the recipients) (?:available |original |personal |payment |bank |debit |credit )?(?:wallet|account|card|balance)(?: balance)?\b/g,
      '@',
    )
    .replace(
      /(?:\b(?:a|the|your|my) )?(?:¤ (?:refund|reimbursement)\b|\b(?:refund|reimbursement) (?:of |for )?¤)/g,
      '§',
    )
  if (compact.split('§').length !== 2 || compact.includes('¤')) return false
  return [
    /^§ (?:has |was |has been |is )?(?:just |now )?(?:credited|added|deposited|posted|returned|refunded|arrived|landed|available|reflected|received) (?:back )?(?:to|in|into|on) @$/,
    /^§ (?:has )?(?:just |now )?(?:reached|hit) @$/,
    /^§ (?:is )?(?:now |back )in @$/,
    /^@ (?:now )?(?:reflects|shows|includes) §$/,
    /^@ (?:was |has been )?credited with §$/,
    /^(?:you|i|the buyer|the customer|the recipient) (?:have |has )?(?:just )?(?:received|got) §(?: in @)?$/,
    /^(?:we|the merchant|the seller) (?:have |has )?(?:credited|deposited|added|returned) § (?:back )?(?:in|to|into) @$/,
  ].some((pattern) => pattern.test(compact))
}
