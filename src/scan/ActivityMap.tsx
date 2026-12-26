import type { Row } from './claims'
import { activityLine } from './activity'
import './activity.css'

export default function ActivityMap({
  lines,
  selected,
  onSelect,
}: {
  lines: Row[]
  selected: number
  onSelect: (index: number) => void
}) {
  const choices = lines.flatMap((line, index) => {
    const role = activityLine(line.raw)
    return role ? [{ role, index }] : []
  })
  if (!choices.length) return null
  return (
    <details className="activity-map">
      <summary>Inspect activity lines · {choices.length}</summary>
      <p>
        Choose a line to see its original pixels. Check the recipient and date beside each refund. A fee
        or subscription change may appear in the same list.
      </p>
      <ol>
        {choices.map(({ role, index }) => (
          <li key={index}>
            <button
              type="button"
              aria-pressed={selected === index}
              onClick={(e) => {
                const container = e.currentTarget.closest('.scan')
                onSelect(index)
                requestAnimationFrame(() => {
                  const target = container?.querySelector<HTMLSelectElement>(
                    'select[aria-label="Source line"]',
                  )
                  target?.focus({ preventScroll: true })
                  target?.scrollIntoView({ block: 'start' })
                })
              }}
            >
              <span>Line {index + 1}</span> {role}
            </button>
          </li>
        ))}
      </ol>
    </details>
  )
}
