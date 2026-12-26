import { prepareReplay } from './replays'
import raw from '../evidence/testnet/bundle.json'

export default prepareReplay(JSON.stringify(raw))
