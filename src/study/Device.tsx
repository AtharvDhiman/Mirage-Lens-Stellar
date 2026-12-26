import { useEffect, useRef, useState } from 'react'
import { download } from '../download'
import { decode } from '../scan/images'
import { recognize } from '../scan/reader'
import { rows } from '../scan/claims'
import './study.css'
import './device.css'

type Outcome = 'Not tried' | 'Running' | 'Passed' | 'Review'
type Reading = { portrait: Outcome; landscape: Outcome }
const initial: Reading = { portrait: 'Not tried', landscape: 'Not tried' }
const token = JSON.stringify({ schema: 'mirage-file-check-v1', example: true }, null, 2)
export default function Device() {
  const [reading, setReading] = useState<Reading>(initial)
  const [input, setInput] = useState('Not tried')
  const [ocr, setOcr] = useState<Outcome>('Not tried')
  const [file, setFile] = useState<Outcome>('Not tried')
  const [message, setMessage] = useState('')
  const [active, setActive] = useState(false)
  const running = useRef<AbortController | null>(null)
  const sample = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!active) return
    function check() {
      if (!controls.current) return
      const width = document.documentElement.clientWidth
      const direction = matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape'
      const buttons = controls.current.querySelectorAll('a,button,label')
      const fit =
        document.documentElement.scrollWidth <= width &&
        Array.from(buttons).every((b) => {
          const r = b.getBoundingClientRect()
          return r.width >= 44 && r.height >= 44 && r.left >= -1 && r.right <= width + 1
        })
      setReading((old) => ({ ...old, [direction]: fit ? 'Passed' : 'Review' }))
    }
    const observer = new ResizeObserver(check)
    observer.observe(controls.current!)
    window.addEventListener('resize', check)
    check()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', check)
    }
  }, [active])
  useEffect(() => () => running.current?.abort(), [])
  async function start() {
    const run = new AbortController()
    running.current = run
    setActive(true)
    setOcr('Running')
    setMessage('Opening the included receipt…')
    const timer = window.setTimeout(() => run.abort(), 90000)
    try {
      const r = await fetch(import.meta.env.BASE_URL + 'receipt.png', {
        signal: run.signal,
        credentials: 'omit',
        redirect: 'error',
      })
      if (!r.ok) throw Error()
      const canvas = await decode(new File([await r.blob()], 'example.png', { type: 'image/png' }), 0)
      const result = await recognize(canvas, run.signal, () => {})
      if (
        !rows(result.page).some(
          ({ claim }) => claim.amount === '40' && claim.asset === 'XLM' && claim.status === 'Paid',
        )
      )
        throw Error()
      if (running.current === run) {
        setOcr('Passed')
        setMessage('Sample read locally. Now rotate the screen and try the controls.')
      }
    } catch {
      if (running.current === run) {
        setOcr('Review')
        setMessage('Could not read the sample. Check connectivity or retry.')
      }
    } finally {
      clearTimeout(timer)
      if (running.current === run) running.current = null
    }
  }
  function clear() {
    running.current?.abort()
    running.current = null
    setReading(initial)
    setActive(false)
    setInput('Not tried')
    setOcr('Not tried')
    setFile('Not tried')
    setMessage('')
  }
  function save(obj: unknown, name: string) {
    try {
      download(obj, name)
      setMessage('Check your downloads. Nothing was submitted.')
    } catch {
      setMessage('Download unavailable. Check the browser settings.')
    }
  }
  const results = { ...reading, ocr, input, file }
  return (
    <section ref={controls} className="study device">
      <small className="kicker">Stellar Testnet · Local check</small>
      <h1>Test this device</h1>
      <p>
        Use the fictional receipt to check the reader, touch controls and saving files. Results stay in
        this tab. No wallet, real receipt or sign-in needed.
      </p>
      {!active ? (
        <button className="primary" onClick={() => void start()}>
          Start device check
        </button>
      ) : (
        <>
          <div className="study-result" data-testid="device-panel">
            <h2>1 · Check both orientations</h2>
            <p>
              Rotate between portrait and landscape. This checks page width and the size of these
              controls. Turn off rotation lock if needed.
            </p>
            <dl>
              {Object.entries({
                Portrait: reading.portrait,
                Landscape: reading.landscape,
                'Sample OCR': ocr,
                'Input method': input,
                'File round trip': file,
              }).map(([key, val]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
            </dl>
            <h2>2 · Try the button</h2>
            <button
              ref={sample}
              onPointerDown={(e) => {
                sample.current?.setAttribute('data-pointer', e.pointerType)
              }}
              onClick={(e) =>
                setInput(
                  e.detail === 0
                    ? 'Keyboard or assistive'
                    : sample.current?.dataset.pointer === 'touch'
                      ? 'Touch'
                      : 'Pointer',
                )
              }
            >
              Tap or activate
            </button>
            <h2>3 · Test a file</h2>
            <p>
              Download the test file and select it again below. The browser checks its content locally.
              Choose only the file you just saved.
            </p>
            <button onClick={() => save(JSON.parse(token), 'mirage-check.json')}>Save test file</button>
            <label className="device-upload">
              Open test file
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (!f) return
                  try {
                    setFile(f.size === token.length && (await f.text()) === token ? 'Passed' : 'Review')
                  } catch {
                    setFile('Review')
                  }
                }}
              />
            </label>
            <p role="status">{message}</p>
            <small>
              Screen shape and touch input cannot prove this is physical hardware. The report contains
              only the five results shown above and a format version.
            </small>
            <button
              disabled={ocr === 'Running'}
              onClick={() => save({ schema: 'mirage-device-v1', ...results }, 'mirage-device.json')}
            >
              Save device report
            </button>
            <button onClick={clear}>Clear and restart</button>
          </div>
        </>
      )}
      <a className="action" href="#/study">
        Volunteer for a separate task
      </a>
    </section>
  )
}
