import { useState, useRef, type CSSProperties } from 'react'
import './objects.css'

const plates = [
  ['Purchase', 100],
  ['Approved', 40],
  ['Returned', 25],
  ['Still due', 15],
] as const

const clamp = (angle: number) => Math.max(-42, Math.min(42, angle))

export function Stack() {
  const [turn, setTurn] = useState(16)
  const drag = useRef<{ id: number; start: number; angle: number } | null>(null)
  return (
    <div
      className="ml-object ml-stack"
      role="slider"
      aria-label="Rotate refund layers"
      aria-valuemin={-42}
      aria-valuemax={42}
      aria-valuenow={Math.round(turn)}
      aria-valuetext={Math.round(turn) + ' degrees'}
      aria-description="100 XLM purchase. 40 XLM approved, 25 XLM returned and 15 XLM still due."
      tabIndex={0}
      onKeyDown={(event) => {
        const actions: Record<string, number> = {
          ArrowRight: turn + 6,
          ArrowLeft: turn - 6,
          ArrowUp: turn + 6,
          ArrowDown: turn - 6,
          Home: -42,
          End: 42,
        }
        if (!Object.hasOwn(actions, event.key)) return
        event.preventDefault()
        setTurn(clamp(actions[event.key]))
      }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        drag.current = { id: event.pointerId, start: event.clientX, angle: turn }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const origin = drag.current
        if (origin?.id !== event.pointerId) return
        setTurn(
          clamp(origin.angle - (110 * (event.clientX - origin.start)) / event.currentTarget.clientWidth),
        )
      }}
      onLostPointerCapture={() => {
        drag.current = null
      }}
    >
      <div className="ml-optical-model" aria-hidden="true">
        <div className="ml-stage">
          <div
            className="ml-stack-axis"
            data-view={turn >= 0 ? 'right' : 'left'}
            style={{ '--turn': turn + 'deg' } as CSSProperties}
          >
            {plates.map(([name]) => (
              <div key={name} className="ml-slab">
                <i className="ml-bevel" />
                <i className="ml-bevel" />
                <i className="ml-bevel" />
              </div>
            ))}
            <div className="ml-orbit" />
          </div>
        </div>
        <div className="ml-billboards">
          {plates.map(([name, value]) => (
            <div key={name}>
              {name} <span>{value} XLM</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Matrix() {
  return (
    <div
      className="ml-object ml-matrix"
      role="img"
      aria-label="Each tile represents one XLM. Of the 40 approved, 25 reached the buyer and 15 are still due."
    >
      <div className="ml-stage" aria-hidden="true">
        <div className="ml-tiles">
          {Array.from({ length: 40 }, (_, i) => (
            <div key={i} className={i < 25 ? 'ml-tile ml-lit' : 'ml-tile'}>
              <i />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
