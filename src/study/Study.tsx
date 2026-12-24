import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Download, ShieldCheck } from 'lucide-react'
import { download } from '../pack'
import { answeredOutcomes, barriers, devices, schema, stoppedOutcomes, tasks } from './tasks'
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

export default function Study() {
  const [revision, reset] = useState(0)
  return <Session key={revision} reset={() => reset((n) => n + 1)} cleared={revision > 0} />
}

function Session({ reset, cleared }: { reset: () => void; cleared: boolean }) {
  const [step, setStep] = useState<Step>('welcome')
  const [taskId, setTaskId] = useState('')
  const [device, setDevice] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [started, setStarted] = useState<number>()
  const [seconds, setSeconds] = useState<number | null>(null)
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
    setSeconds(started === undefined ? null : Math.round((performance.now() - started) / 1000))
    setStep('feedback')
  }
  const response = {
    schema,
    task: taskId,
    device,
    answers,
    outcome,
    barrier,
    elapsedSeconds: seconds,
  }
  const title =
    step === 'welcome'
      ? 'Try a refund review'
      : step === 'task'
        ? task?.title
        : step === 'feedback'
          ? 'How did it go?'
          : 'Your response'
  return (
    <section className="study" aria-labelledby="study-title">
      <div className="kicker">
        <ShieldCheck aria-hidden="true" />
        {progress[step]}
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
            if (started !== undefined) finish(false)
          }}
        >
          <p>{task.prompt}</p>
          <p className="study-note">
            The example opens in a new tab. Return here to answer. Timing includes both tabs. Keep your
            wallet disconnected.
          </p>
          <a
            className={'action' + (started === undefined ? ' primary' : '')}
            href={task.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (started === undefined) setStarted(performance.now())
            }}
          >
            {started === undefined ? 'Open example' : 'Reopen example'}{' '}
            <ArrowUpRight aria-hidden="true" />
          </a>
          {started !== undefined && (
            <>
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
                Record answers <ArrowRight aria-hidden="true" />
              </button>
            </>
          )}
          <button type="button" onClick={() => finish(true)}>
            I couldn’t finish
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
          <p>Timing has stopped. These two choices help us understand where the task got difficult.</p>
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
          <button className="primary">
            Review response <ArrowRight aria-hidden="true" />
          </button>
        </form>
      )}
      {step === 'review' && task && (
        <div className="study-result">
          <h2>What the example shows</h2>
          <p>{task.debrief}</p>
          <dl>
            <div>
              <dt>
                {task.title} · {devices[device as keyof typeof devices]}
              </dt>
              <dd>
                {outcomes[outcome]} · {seconds === null ? 'Example unopened' : seconds + ' s'}
              </dd>
            </div>
            {answered &&
              task.questions.map((q) => (
                <div key={q.id}>
                  <dt>{q.label}</dt>
                  <dd>
                    {q.options[answers[q.id]] ?? 'I’m unsure'}{' '}
                    {answers[q.id] !== q.expected && <small> · Check the explanation above</small>}
                  </dd>
                </div>
              ))}
            <div>
              <dt>Biggest obstacle</dt>
              <dd>{barriers[barrier as keyof typeof barriers]}</dd>
            </div>
          </dl>
          <details>
            <summary>Preview the exact JSON</summary>
            <pre>{JSON.stringify(response, null, 2)}</pre>
          </details>
          <p className="study-note">
            Sharing is optional. The file contains only the fields above. If you share it, use a channel
            you trust.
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
        </div>
      )}
      {step !== 'welcome' && (
        <button type="button" className="study-clear" onClick={reset}>
          Discard and clear
        </button>
      )}
    </section>
  )
}
