import { useEffect, useRef, useState } from 'react'
import { byHash, type Proof } from '../verify'
import { units, type Claim, type Ledger } from './claims'
import { XLM } from '../chain'
import type { Context } from './receipt-context'
import { compareTransaction, publicTransaction } from './reference'

export default function ReferenceCheck({
  ledger,
  operation,
  line,
}: {
  ledger: Ledger
  operation?: Context['operation']
  line: Claim
}) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [proof, setProof] = useState<Proof>()
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const hash = publicTransaction(value)
  const result = proof && compareTransaction(proof, ledger, operation)
  const mismatch =
    proof &&
    !operation &&
    (() => {
      if (line.hash && line.hash.toLowerCase() !== proof.hash) return 'Transaction reference'
      if (line.order && line.order.toLowerCase() !== proof.id) return 'Order reference'
      if (line.status === 'Paid' && proof.kind !== 'refund') return 'Printed payment status'
      if (line.status === 'Approved' && proof.kind !== 'approval') return 'Printed approval status'
      if (line.status === 'Paid' && line.address && line.address !== proof.to) return 'Recipient'
      if (
        line.amount &&
        line.asset &&
        (units(line.amount) !== proof.amount || line.asset !== (proof.asset === XLM ? 'XLM' : 'USDC'))
      )
        return 'Amount or currency'
      return ''
    })()
  const local = hash && ledger.receipts?.find((r) => r.hash === hash)
  useEffect(() => () => active.current?.abort(), [])
  function reset(input: string) {
    active.current?.abort()
    active.current = null
    setBusy(false)
    setProof(undefined)
    setError('')
    setValue(input)
  }
  async function check() {
    if (!hash || active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setProof(undefined)
    setError('')
    try {
      const found = await byHash(hash, controller.signal)
      if (!controller.signal.aborted) setProof(found)
    } catch {
      if (!controller.signal.aborted)
        setError(
          'Could not confirm a supported Testnet transaction. The reference may be outside this app or older than the available history. The order is unchanged.',
        )
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy(false)
      }
    }
  }
  return (
    <details
      className="ref-check"
      open={operation === 'Unclear'}
      onToggle={(e) => {
        if (!e.currentTarget.open) reset('')
      }}
    >
      <summary>Check a transaction link</summary>
      <p>
        Use the public link from your wallet if the screenshot is cropped. A pasted reference is compared
        locally first. Only the hash goes to Stellar RPC when you choose to check.
      </p>
      <label>
        Testnet transaction link or full hash
        <input
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={250}
          placeholder="https://stellar.expert/explorer/testnet/tx/…"
          value={value}
          onChange={(e) => reset(e.target.value)}
        />
      </label>
      <div aria-live="polite">
        {value.trim() && !hash && (
          <p>
            Enter a full 64-digit hexadecimal hash or a Stellar Expert Testnet transaction link without
            any extra text.
          </p>
        )}
        {hash && (
          <p data-testid="reference-local">
            {local
              ? 'Already in this view · ' +
                { purchase: 'Purchase', approval: 'Approval', refund: 'Installment' }[local.kind] +
                ' · ' +
                local.amount +
                ' ' +
                ledger.asset +
                ' · Ledger ' +
                local.ledger
              : 'No matching checked row in this view. The transaction may belong to a different order.'}
          </p>
        )}
      </div>
      <div className="scan-controls">
        {busy ? (
          <button type="button" onClick={() => reset(value)}>
            Cancel lookup
          </button>
        ) : (
          <button type="button" disabled={!hash} onClick={() => void check()}>
            Check transaction on Testnet
          </button>
        )}
        {value && (
          <button type="button" onClick={() => reset('')}>
            Clear reference
          </button>
        )}
      </div>
      <div role="status">
        {busy && <p>Checking the public transaction…</p>}
        {error && <p>{error}</p>}
        {proof && result && (
          <div data-testid="reference-result" data-kind={result.operation}>
            <strong>
              Testnet · {result.operation} · {result.shown}
            </strong>
            <small>
              Ledger {proof.ledger} ·{' '}
              {new Date(proof.at * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC
            </small>
            {mismatch && (
              <p>
                <strong>{mismatch} on the original OCR line differs.</strong> Check whether the printed
                line describes a different transaction or a total.
              </p>
            )}
            {result.disagreement && (
              <p>
                <strong>The printed operation differs from the transaction.</strong> Check the source and
                the link separately.
              </p>
            )}
            <p>
              {result.explanation} The lookup checks the reference you supplied. It cannot authenticate
              the image or change the totals.
            </p>
            {proof.id && (
              <a href={'#/verify/' + proof.id} target="_blank" rel="noopener noreferrer">
                Open the order in Verify
              </a>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
