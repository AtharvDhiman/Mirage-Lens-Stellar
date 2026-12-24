import { reviewText } from './status-model'

self.onmessage = ({ data }) => {
  self.postMessage(typeof data === 'string' ? reviewText(data) : 'Unclear')
}
