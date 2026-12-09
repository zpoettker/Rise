import { format, formatDistanceToNow, parseISO } from 'date-fns'
import { useEffect, useState } from 'react'
import { createToken, INGEST_URL, listTokens, revokeToken } from '../lib/phoneSync'
import { Button } from './ui/Button'

// "Sync from iPhone" in the Workout settings: connect the phone that sends
// workouts and weigh-ins from Health (an Apple Shortcut posting to
// /api/ingest). Connecting creates a personal token, shown once with the
// address to send to and the Shortcut steps; connected devices can be
// revoked. Only for a signed-in account (not the demo).
export function PhoneSyncSection() {
  const [tokens, setTokens] = useState(null) // null while loading
  const [fresh, setFresh] = useState(null) // { token, name } just created
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)

  useEffect(() => {
    let active = true
    listTokens()
      .then((list) => active && setTokens(list))
      .catch((e) => active && (setTokens([]), setError(e.message)))
    return () => {
      active = false
    }
  }, [])

  const connect = async () => {
    setBusy(true)
    setError('')
    try {
      const created = await createToken(tokens?.length ? `iPhone ${tokens.length + 1}` : 'iPhone')
      setFresh(created)
      setGuideOpen(true)
      setTokens((list) => [...(list ?? []), { ...created, last_used_at: null }])
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id) => {
    setError('')
    try {
      await revokeToken(id)
      setTokens((list) => list.filter((t) => t.id !== id))
      if (fresh?.id === id) setFresh(null)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="space-y-3 border-t border-line p-6">
      <div>
        <h3 className="text-sm font-semibold text-ink-soft">Sync from iPhone</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Send new workouts and weigh-ins from the Health app automatically, with an Apple Shortcut.
          Anything already in Rise is skipped.
        </p>
      </div>

      {fresh && (
        <div
          className="space-y-3 rounded-2xl border border-accent-300 bg-accent-50 p-4"
          role="status"
        >
          <p className="text-sm font-bold text-ink">Your token for {fresh.name}</p>
          <p className="text-xs text-ink-soft">
            Copy it into the Shortcut now. For safety it&apos;s only shown this once; if you lose
            it, revoke it and connect again.
          </p>
          <CopyField label="Token" value={fresh.token} />
          <CopyField label="Send to" value={INGEST_URL} />
        </div>
      )}

      {tokens === null ? (
        <p className="text-xs text-ink-soft">Loading…</p>
      ) : tokens.length > 0 ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white/60">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{t.name}</span>
                <span className="block text-xs text-ink-soft">
                  Connected {format(parseISO(t.created_at), 'MMM d, yyyy')} ·{' '}
                  {t.last_used_at
                    ? `last sync ${formatDistanceToNow(parseISO(t.last_used_at), { addSuffix: true })}`
                    : 'not used yet'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => revoke(t.id)}
                className="rounded-full px-2 py-1 text-xs font-bold text-ink-soft transition-colors hover:bg-accent-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-500"
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={connect} disabled={busy || tokens === null}>
          {busy ? 'Connecting…' : tokens?.length ? 'Connect another iPhone' : 'Connect iPhone'}
        </Button>
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          aria-expanded={guideOpen}
          className="text-sm font-bold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:decoration-accent-500"
        >
          {guideOpen ? 'Hide setup steps' : 'How to set up the Shortcut'}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-ink">
          {error}
        </p>
      )}

      {guideOpen && <ShortcutGuide />}
    </section>
  )
}

// A read-only value with a Copy button
function CopyField({ label, value }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // the text can still be selected by hand
    }
  }
  return (
    <div>
      <span className="text-xs font-semibold text-ink-soft">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink select-all">
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-full bg-accent-500 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

// The steps to build the Shortcut and its automations on the iPhone (workouts
// come from the Actions app's Find Workout; Apple's Find Health Samples can't
// read workouts but can read Weight). It sends
// one text line per workout or weigh-in (simpler to build than lists of
// dictionaries): see src/lib/ingest.js for the format.
function ShortcutGuide() {
  const code = 'rounded bg-white px-1 py-0.5 font-mono text-[11px] text-ink'
  const b = 'font-bold text-ink'
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-white/60 p-4 text-xs text-ink-soft">
      <p className="text-sm font-bold text-ink">On your iPhone, in the Shortcuts app</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Tap <b className={b}>+</b> and name the shortcut <b className={b}>Rise Sync</b>.
        </li>
        <li>
          Install the free <b className={b}>Actions</b> app (by Sindre Sorhus) from the App Store:
          Apple&apos;s own Health action can&apos;t read workouts, Actions&apos; can. Then add its{' '}
          <b className={b}>Find Workout</b> action, limited to the last 3 days.
        </li>
        <li>
          Add <b className={b}>Repeat with Each</b> (it repeats over those workouts). Inside it add
          a <b className={b}>Text</b> action that reads{' '}
          <span className={code}>workout,[Start Date],[End Date],[Type]</span>: insert{' '}
          <i>Repeat Item</i> three times, tap each to pick its start date, end date and workout type
          (or leave the type out), and set both dates&apos; format to <i>ISO 8601</i> with the time
          included.
        </li>
        <li>
          Add another <b className={b}>Find Health Samples</b>: type <i>Weight</i>, last 3 days,
          then <b className={b}>Repeat with Each</b> with a Text action reading{' '}
          <span className={code}>weight,[Start Date],[Value],[Unit]</span> (date in ISO 8601 again).
        </li>
        <li>
          After both repeats, add a <b className={b}>Text</b> action with the two{' '}
          <i>Repeat Results</i> on separate lines.
        </li>
        <li>
          Add <b className={b}>Get Contents of URL</b>: the <i>Send to</i> address above. Tap the
          arrow for more: Method <i>POST</i>; add a Header{' '}
          <span className={code}>Authorization</span> with the value{' '}
          <span className={code}>Bearer </span> followed by your token; Request Body <i>JSON</i>{' '}
          with one field <span className={code}>lines</span> (Text) set to that last Text.
        </li>
        <li>
          Optional: <b className={b}>Show Notification</b> with the <i>Contents of URL</i>, to see
          what was added while you try it out.
        </li>
      </ol>
      <p className="text-sm font-bold text-ink">Then make it automatic (Automation tab)</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <b className={b}>App → Strong → Is Closed</b> → Run Immediately → Rise Sync
        </li>
        <li>
          <b className={b}>App → your scale&apos;s app → Is Closed</b> → Run Immediately → Rise Sync
        </li>
        <li>
          <b className={b}>Time of Day</b> (e.g. 9 PM, daily) → Run Immediately → Rise Sync, as a
          backup
        </li>
      </ul>
      <p>
        Sending the same days again is fine: Rise skips anything it already has, including workouts
        you imported from Strong.
      </p>
    </div>
  )
}
