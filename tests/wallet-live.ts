/**
 * Explicit read-only live exercise for the browser's transaction preparation code.
 * Wallet identity is simulated. No signer or submission functions are available.
 */
import { DEMO, NETWORK, XLM, formatAmount, readOrder } from '../src/chain'
import { prepare, type Intent, type Wallet } from '../src/wallet/flow'
import { newId } from '../src/wallet/ledger'

const order = await readOrder(DEMO)
if (order.asset !== XLM || order.approved <= order.paid)
  throw Error('The partial XLM example no longer has an outstanding approval.')
function forbidden(): never {
  throw Error('Wallet actions are forbidden in the read-only exercise.')
}
function peer(address: string): Wallet {
  return {
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: NETWORK }),
    getAddress: async () => ({ address }),
    isConnected: forbidden,
    requestAccess: forbidden,
    signTransaction: forbidden,
  }
}
const actions: Intent[] = [
  {
    action: 'buy',
    key: newId(),
    sender: order.buyer,
    target: order.merchant,
    asset: XLM,
    amount: 10000000n,
  },
  {
    action: 'pay_part',
    key: newId(),
    sender: order.merchant,
    target: order.buyer,
    asset: XLM,
    amount: order.approved - order.paid,
    order,
  },
]
for (const intent of actions) {
  const checked = await prepare(peer(intent.sender), intent)
  console.log(
    'Unsigned Testnet simulation',
    intent.action,
    '· ledger',
    checked.ledger,
    '· maximum fee',
    formatAmount(checked.fee),
    'XLM · nothing submitted',
  )
}
