// A compact feature vector keeps receipt text out of the trained weights and benchmark logs.
// Character fragments tolerate a single missing, split or misread glyph in a scan.
export const terms = ['refund', 'change', 'paid'] as const
export type Term = (typeof terms)[number]
export function features(input: string, term: Term) {
  const raw = input.slice(0, 100000).normalize('NFKC').toUpperCase()
  // Exclude whole words where the same substring would change the meaning.
  const text =
    term === 'change'
      ? raw.replace(
          /\b(?:exchanges?|exchangeable|changed|unchanged|orang(?:es?)?|ranges?|strange|arrange(?:ment)?s?)\b/gi,
          ' ',
        )
      : term === 'paid'
        ? raw.replace(/\b(?:un|pre|over|under|post|re)pa[i1]d\b/gi, ' ')
        : raw
  const cleaned = text.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S')
  const compact = cleaned.replace(/[^A-Z\n]/g, '')
  const token = term.toUpperCase()
  const start = term === 'refund' ? /\bREFUND\w*\b/ : term === 'change' ? /\bCHANGE\b/ : /\bPAID\b/
  const context =
    term === 'refund'
      ? [/\bNON\b/, /RETURNABLE/, /STRICTLY/, /NO CASH/, /GOODS SOLD/, /EXCHANGE/]
      : term === 'change'
        ? [/CASH/, /TENDER/, /\bTOTAL\b/, /ROUNDING/, /PAYMENT/, /BALANCE/]
        : [/PA[IL]D/, /APPROVAL/, /CREDIT/, /DEBIT/, /RECEIVED/, /P[AR]YMENT/]
  const near =
    term === 'refund'
      ? [
          /\bREF[UV]N[DO0]/,
          /(?:^|[^A-Z])RE\s*F\s*U\s*N\s*D/,
          /[RE]EFUN|EFUND|REFUN|REFUNDA/,
          /NON[ -]?REF/,
        ]
      : term === 'change'
        ? [
            /\bCH[A4]N[G6][E3]/,
            /(?:^|[^A-Z])CH\s*A\s*N\s*G\s*E/,
            /\b(?:CHAN[G6]|[CO0]HANGE|HANGE|CHNGE|CHANE|CHANGF|CHAMGE|CHAHGE)\b/,
            /(?:CHANG|HANGE)[^A-Z]{0,7}\d/,
          ]
        : [/\bPA[IL1]D\b/, /(?:^|[^A-Z])P\s*A\s*I\s*D\b/, /\bP[A4][I1L][DO0]\b/, /\bAM(?:OUN)?T\s+PA/]
  const grams: number[] = []
  for (let size = 3; size <= token.length; size++)
    for (let i = 0; i <= token.length - size; i++) {
      grams.push(Number(compact.includes(token.slice(i, i + size))))
    }
  return [
    1,
    Number(start.test(text)),
    Number(start.test(cleaned)),
    ...near.map((re) => Number(re.test(text))),
    ...grams,
    ...context.map((re) => Number(re.test(cleaned))),
  ]
}
