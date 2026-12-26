import { parse, reviewableWording, type Status } from './claims'
import { canReviewExternal, externalStage } from './external-stage'
import { reviewText } from './status-model'

// Evaluate printed wording after opt-in on every eligible, unresolved OCR line.
// This is not the claim status used to match a payment. Keep the training module
// off the main UI thread by importing this evaluator only from measurement code.
export function assistedStatus(raw: string): Status {
  if (raw.length > 500) return 'Unclear'
  const status = parse(raw).status
  if (status === 'Other rail') {
    const external = externalStage(raw)
    return external === 'Unclear' && reviewableWording(raw) && canReviewExternal(raw)
      ? reviewText(raw)
      : (external ?? status)
  }
  return status === 'Unclear' && reviewableWording(raw) ? reviewText(raw) : status
}
