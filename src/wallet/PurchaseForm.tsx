import { ChevronRight } from 'lucide-react'
import { ISSUER, XLM, USDC } from '../chain'

type Props = {
  target: string
  setTarget: (text: string) => void
  amount: string
  setAmount: (text: string) => void
  asset: string
  setAsset: (asset: string) => void
  nonce: string
  connected: boolean
  blocked: boolean
  link: () => void
  preview: () => void
}

export default function PurchaseForm({
  target,
  setTarget,
  amount,
  setAmount,
  asset,
  setAsset,
  nonce,
  connected,
  blocked,
  link,
  preview,
}: Props) {
  return (
    <>
      <form
        className="dw-card"
        onSubmit={(e) => {
          e.preventDefault()
          preview()
        }}
      >
        <h2>Purchase details</h2>
        <label>
          Merchant account
          <input
            autoComplete="off"
            spellCheck={false}
            required
            disabled={blocked}
            value={target}
            placeholder="G… full Stellar address"
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
        <div className="dw-pair">
          <label>
            Amount
            <input
              required
              inputMode="decimal"
              disabled={blocked}
              value={amount}
              placeholder="100"
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Asset
            <select disabled={blocked} value={asset} onChange={(e) => setAsset(e.target.value)}>
              <option value={XLM}>XLM</option>
              <option value={USDC}>USDC · Circle</option>
            </select>
          </label>
        </div>
        {asset === USDC && (
          <p>
            Circle Testnet issuer<code>{ISSUER}</code>
          </p>
        )}
        <details>
          <summary>Generated purchase nonce</summary>
          <code>{nonce}</code>
        </details>
        {connected ? (
          <button type="submit" className="dw-solid" disabled={blocked}>
            Review purchase <ChevronRight />
          </button>
        ) : (
          <button type="button" onClick={link} disabled={blocked}>
            Connect wallet to review
          </button>
        )}
      </form>
      <aside className="dw-card dw-notes">
        <span className="dw-caption">Before you pay</span>
        <h2>Keep the order receipt</h2>
        <p>Both parties need funded Testnet accounts. A payment goes directly to the merchant.</p>
        <p>
          Save the order link and recipient after signing. Match them against your purchase before
          counting a refund.
        </p>
        <p>Only use a Testnet wallet. Addresses, amounts and actions will be public.</p>
      </aside>
    </>
  )
}
