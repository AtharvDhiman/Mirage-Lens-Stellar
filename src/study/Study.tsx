import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Download, ShieldCheck } from 'lucide-react'
import { download } from '../download'
import {
  answeredOutcomes,
  barriers,
  devices,
  easeRatings,
  schema,
  stoppedOutcomes,
  tasks,
} from './tasks'
import './study.css'

type Step = 'welcome' | 'task' | 'feedback' | 'review'
const progress = {
  welcome: 'Volunteer study',
  task: '1 of 3 · Public example',
  feedback: '2 of 3 · Feedback',
  review: '3 of 3 · Review',
}

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Record<string, string>
  onChange: (value: string) => void
}) {
  return (
    <label className="study-choice">
      {label}
      <select
        required
        value={value}
        onChange={(e) => {
          const code = e.currentTarget.value
          onChange(Object.hasOwn(options, code) ? code : '')
        }}
      >
        <option value="">Choose one</option>
        {Object.entries(options).map(([code, title]) => (
          <option key={code} value={code}>
            {title}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function Study({ initial }: { initial?: string }) {
  const [revision, reset] = useState(0)
  return (
    <Session
      initial={revision === 0 ? initial : undefined}
      key={revision}
      reset={() => reset((n) => n + 1)}
      cleared={revision > 0}
    />
  )
}

function Session({
  reset,
  cleared,
  initial,
}: {
  reset: () => void
  cleared: boolean
  initial?: string
}) {
  const [step, setStep] = useState<Step>('welcome')
  const [taskId, setTaskId] = useState(tasks.some((t) => t.id === initial) ? initial! : '')
  const [device, setDevice] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [practice, setPractice] = useState(false)
  const [opened, setOpened] = useState(false)
  const started = useRef<number | null>(null)
  const [seconds, setSeconds] = useState<number | null>(null)
  const [ease, setEase] = useState<number | null>(null)
  const [outcome, setOutcome] = useState('')
  const [barrier, setBarrier] = useState('')
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const task = tasks.find((t) => t.id === taskId)
  const answered = Object.keys(answers).length > 0
  const outcomes: Record<string, string> = answered ? answeredOutcomes : stoppedOutcomes
  useEffect(() => {
    if (step === 'welcome' && !cleared) return
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [step, cleared])
  function finish(skipped: boolean) {
    if (skipped) setAnswers({})
    if (practice) {
      setStep('review')
      return
    }
    setSeconds(
      started.current === null ? null : Math.round((performance.now() - started.current) / 1000),
    )
    setStep('feedback')
  }
  const response = !practice &&
    step === 'review' && {
      schema,
      task: taskId,
      device,
      answers,
      outcome,
      barrier,
      ease,
      elapsedSeconds: seconds,
    }
  const title =
    step === 'welcome'
      ? 'Try a refund review'
      : step === 'task'
        ? task?.title
        : step === 'feedback'
          ? 'How did it go?'
          : practice
            ? 'Practice results'
            : 'Your response'
  return (
    <section className="study" aria-labelledby="study-title">
      <div className="kicker">
        <ShieldCheck aria-hidden="true" />
        {practice ? 'Practice only' : progress[step]}
      </div>
      <h1 id="study-title" ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {step === 'welcome' && (
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault()
            setStep('task')
          }}
        >
          {cleared && (
            <p role="status">
              Response cleared from this tab. Any downloaded files remain on your device.
            </p>
          )}
          <p>
            Try one task with a public Testnet example. Use the example only. No wallet, personal receipt
            or sign-in needed.
          </p>
          <Choice
            label="Which task will you try?"
            options={Object.fromEntries(tasks.map((t) => [t.id, t.title]))}
            value={taskId}
            onChange={setTaskId}
          />
          <button
            type="button"
            disabled={!task}
            aria-describedby="practice-help"
            onClick={() => {
              setPractice(true)
              setStep('task')
            }}
          >
            Try a practice run <ArrowRight aria-hidden="true" />
          </button>
          <p className="study-practice" id="practice-help">
            Just exploring? Choose a task above and practice without a timer or response file.
          </p>
          <h2 className="study-join">Volunteer for a timed task</h2>
          <Choice
            label="Which device are you using?"
            options={devices}
            value={device}
            onChange={setDevice}
          />
          <p className="study-note">
            Your choices and time stay in this tab. No response is sent. Review and download it only if
            you choose. Reloading starts over.
          </p>
          <label className="study-consent">
            <input type="checkbox" required />I agree to take part and have this task timed.
          </label>
          <button className="primary">
            Start task <ArrowRight aria-hidden="true" />
          </button>
        </form>
      )}
      {step === 'task' && task && (
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault()
            if (opened) finish(false)
          }}
        >
          <p>{task.prompt}</p>
          <p className="study-note">
            The example opens in a new tab. Return here to answer.{' '}
            {practice ? 'This practice run is untimed.' : 'Timing includes both tabs.'} Keep your wallet
            disconnected.
          </p>
          <a
            className={'action' + (!opened ? ' primary' : '')}
            href={task.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!practice && started.current === null) started.current = performance.now()
              setOpened(true)
            }}
          >
            {opened ? 'Reopen example' : 'Open example'} <ArrowUpRight aria-hidden="true" />
          </a>
          {opened && (
            <>
              <details className="study-help">
                <summary>Example didn’t open?</summary>
                <p>
                  Copy the Reopen example link and open it in another tab. If you still can’t open the
                  example, choose {practice ? 'Show the explanation' : 'I couldn’t finish'} below.
                </p>
              </details>
              {task.questions.map((q) => (
                <Choice
                  key={q.id}
                  label={q.label}
                  options={{ ...q.options, unsure: 'I’m unsure' }}
                  value={answers[q.id] ?? ''}
                  onChange={(code) => setAnswers({ ...answers, [q.id]: code })}
                />
              ))}
              <button className="primary">
                {practice ? 'Check practice answers' : 'Record answers'}{' '}
                <ArrowRight aria-hidden="true" />
              </button>
            </>
          )}
          <button type="button" onClick={() => finish(true)}>
            {practice ? 'Show the explanation' : 'I couldn’t finish'}
          </button>
        </form>
      )}
      {step === 'feedback' && (
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault()
            setStep('review')
          }}
        >
          <p>
            {opened ? 'Timing has stopped.' : 'The example stayed closed.'} Tell us how the task went.
          </p>
          <Choice
            label={answered ? 'How did you answer?' : 'Why did you stop?'}
            options={outcomes}
            value={outcome}
            onChange={setOutcome}
          />
          <Choice
            label="What was the biggest obstacle?"
            options={barriers}
            value={barrier}
            onChange={setBarrier}
          />
          {opened && (
            <label className="study-choice">
              Overall, how easy was this task? (optional)
              <select
                value={ease ?? ''}
                onChange={(e) => {
                  const choice = e.currentTarget.value
                  setEase(Object.hasOwn(easeRatings, choice) ? Number(choice) : null)
                }}
              >
                <option value="">Skip rating</option>
                {Object.entries(easeRatings).map(([value, label]) => (
                  <option key={value} value={value}>
                    {value} · {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="primary">
            Review response <ArrowRight aria-hidden="true" />
          </button>
        </form>
      )}
      {step === 'review' && task && (
        <div className="study-result">
          <h2>What the example shows</h2>
          <p>{task.debrief}</p>
          {practice && (
            <p className="study-note">Practice only. No time or response file was recorded.</p>
          )}
          <dl>
            {response && (
              <div>
                <dt>
                  {task.title} · {devices[device as keyof typeof devices]}
                </dt>
                <dd>
                  {outcomes[outcome]} · {seconds === null ? 'Example unopened' : seconds + ' s'}
                </dd>
              </div>
            )}
            {answered &&
              task.questions.map((q) => (
                <div key={q.id}>
                  <dt>{q.label}</dt>
                  <dd>
                    {q.options[answers[q.id]] ?? 'I’m unsure'}{' '}
                    {answers[q.id] !== q.expected && <small>{q.guidance}</small>}
                  </dd>
                </div>
              ))}
            {response && (
              <div>
                <dt>Biggest obstacle</dt>
                <dd>{barriers[barrier as keyof typeof barriers]}</dd>
              </div>
            )}
            {response && (
              <div>
                <dt>Task ease</dt>
                <dd>{ease === null ? 'No rating' : ease + ' · ' + easeRatings[ease]}</dd>
              </div>
            )}
          </dl>
          {response && (
            <>
              <details>
                <summary>Preview the exact JSON</summary>
                <pre>{JSON.stringify(response, null, 2)}</pre>
              </details>
              <p className="study-note">
                Sharing is optional. If you agree to share feedback, use only mirage-study.json. Keep
                receipt images, order reports and CSV files private.
              </p>
              <button
                className="primary"
                type="button"
                onClick={() => {
                  try {
                    download(response, 'mirage-study.json')
                    setNotice('Check your downloads. Nothing was sent.')
                  } catch {
                    setNotice('Download unavailable. You can select the text in the JSON preview.')
                  }
                }}
              >
                <Download aria-hidden="true" />
                Download response
              </button>
              {notice && <p role="status">{notice}</p>}
            </>
          )}
        </div>
      )}
      {step === 'welcome' && (
        <a href="#/device" className="action study-clear">
          Test this device
        </a>
      )}
      {step !== 'welcome' && (
        <button type="button" className="study-clear" onClick={reset}>
          Discard and clear
        </button>
      )}
    </section>
  )
}
