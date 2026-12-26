// A compact feature vector keeps receipt text out of the trained weights and benchmark logs.
// Character fragments tolerate a single missing, split or misread glyph in a scan.
export const terms = ['refund', 'change', 'paid'] as const
export type Term = (typeof terms)[number]
// OCR can substitute one glyph in a short thermal-print heading. Recover a
// keyword only near a policy phrase or a checkout amount. The canonical form
// feeds the feature vector. It never reaches the printed claim or order parser.
function nearbyGlyphs(raw: string, term: Term) {
  if (term === 'refund') {
    return raw.replace(
      /\b(?:[A-Z0-9]EFUND|R[A-Z0-9]FUND|RE[A-Z0-9]UND|REF[A-Z0-9]ND|REFU[A-Z0-9]D|REFUN[A-Z0-9])[A-Z]{0,6}\b/g,
      (word: string, i: number) => {
        if (word.startsWith('REFUND') || /^(?:DEFUND|REFIND|REFUNNEL)/.test(word)) return word
        const surrounding = raw.slice(Math.max(0, i - 60), i + word.length + 60)
        return /\b(?:NON|RETURN\w*|EXCHANGE\w*|GOODS|ITEMS|SOLD|STRICTLY|POLICY|CASH|NO|PURCHASE)\b/.test(
          surrounding,
        )
          ? 'REFUND'
          : word
      },
    )
  }
  if (term === 'change') {
    return raw.replace(
      /\b(?:[A-Z0-9]HANGE|C[A-Z0-9]ANGE|CH[A-Z0-9]NGE|CHA[A-Z0-9]GE|CHAN[A-Z0-9]E|CHANG[A-Z0-9])\b/g,
      (word: string, i: number) => {
        if (/^(?:CHARGE|CHANCE|CHANGE|CHANGS)$/.test(word)) return word
        const amount = raw.slice(i + word.length, i + word.length + 25)
        return /^[ \t:*=.-]{0,7}(?:[A-Z$]{1,3}[ \t]{0,3})?[0-9]{1,7}[.,][0-9]{2}\b/.test(amount)
          ? 'CHANGE'
          : word
      },
    )
  }
  return raw
}
export function features(input: string, term: Term) {
  const raw = nearbyGlyphs(input.slice(0, 100000).normalize('NFKC').toUpperCase(), term)
  // Exclude whole words where the same substring would change the meaning.
  const text =
    term === 'change'
      ? raw.replace(
          /\b(?:exchanges?|exchangeable|chances?|changes|changs|changed|unchanged|orang(?:es?)?|ranges?|strange|arrange(?:ment)?s?)\b/gi,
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
