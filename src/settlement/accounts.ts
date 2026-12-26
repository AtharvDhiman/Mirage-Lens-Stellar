import { MuxedAccount, StrKey } from '@stellar/stellar-sdk'

// Keep the full address as the routing identity. Its underlying G account
// is useful only for validating Horizon fields and rejecting self-payments
// or redemptions. Even an M address with ID zero is distinct from that G.
export function recipient(raw: string): { base: string; id?: string } | undefined {
  if (typeof raw !== 'string') return
  if (/^G[A-Z2-7]{55}$/.test(raw) && StrKey.isValidEd25519PublicKey(raw)) return { base: raw }
  if (!/^M[A-Z2-7]{68}$/.test(raw) || !StrKey.isValidMed25519PublicKey(raw)) return
  try {
    // The sequence is irrelevant for decoding a destination.
    const account = MuxedAccount.fromAddress(raw, '0')
    const id = account.id()
    if (account.accountId() !== raw) return
    return { base: account.baseAccount().accountId(), id }
  } catch {
    return
  }
}

export function destination(raw: string): string | undefined {
  return recipient(raw)?.base
}
