import { useState } from 'react'
import { download } from '../pack'
import { feedback, fields, keys, publicFeedback, type Field } from './feedback'

function PublicCopy({ text }: { text: string }) {
  const [message, setMessage] = useState('')
  return (
    <>
      <p>
        Only the choices below will be copied. Review them before posting. Your GitHub username and
        comment will be public.
      </p>
      <p style={{ whiteSpace: 'pre-line' }}>{text}</p>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setMessage('Copied. Nothing has been posted.')
          } catch {
            setMessage('Select and copy the text above manually.')
          }
        }}
      >
        Copy public text
      </button>
      <p role="status">{message}</p>
    </>
  )
}

export default function PilotFeedback() {
  const [answers, setAnswers] = useState<Partial<Record<Field, string>>>({})
  const [share, setShare] = useState(false)
  const [saved, setSaved] = useState(false)
  const row = feedback(answers)
  function change(next: Partial<Record<Field, string>>) {
    setAnswers(next)
    setShare(false)
    setSaved(false)
  }
  return (
    <section className="pilot-feedback panel" aria-labelledby="pilot-feedback-title">
      <h2 id="pilot-feedback-title">Would this work for your team?</h2>
      <p>
        Optional feedback. You can report a poor fit, a problem or no attempt. Choose practice if you are
        testing for the project. No signup, personal details or commitment required.
      </p>
      <p>
        Answers stay in this tab until you clear them or leave. Nothing is sent automatically. A private
        file contains only the selected codes and format version.
      </p>
      <fieldset>
        <legend>Review experience</legend>
        {keys.map((k) => (
          <label key={k}>
            {fields[k].question}
            <select
              value={answers[k] ?? ''}
              onChange={(e) => change({ ...answers, [k]: e.target.value })}
            >
              <option value="">Choose an answer</option>
              {Object.entries(fields[k].choices).map(([code, label]) => (
                <option value={code} key={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      <p>
        {row
          ? 'All choices recorded locally. Save only if you want to keep a copy.'
          : 'Choose one answer per question to enable export.'}
      </p>
      <div className="batch-tools">
        <button
          type="button"
          disabled={!row}
          onClick={() => {
            if (row) {
              download(row, 'mirage-pilot.json')
              setSaved(true)
            }
          }}
        >
          Save private JSON
        </button>
        <button type="button" onClick={() => change({})}>
          Clear answers
        </button>
      </div>
      {saved && <p role="status">Download requested. Share privately only with an agreed reviewer.</p>}
      <label>
        <input
          type="checkbox"
          disabled={!row}
          checked={share}
          onChange={(e) => setShare(e.target.checked)}
        />{' '}
        Prepare a public comment from my answers
      </label>
      {share && row && <PublicCopy text={publicFeedback(row)} />}
      <p>
        <a
          className="outside"
          href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar/issues/1"
          rel="noreferrer"
          target="_blank"
        >
          Open public discussion on GitHub ↗
        </a>
      </p>
      <p>Posts and usernames are public. Do not attach response files, receipts or account details.</p>
    </section>
  )
}
