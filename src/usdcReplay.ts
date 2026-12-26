import { prepareReplay } from './replays'
import raw from '../evidence/testnet/usdc.json'

export default prepareReplay(JSON.stringify(raw))
