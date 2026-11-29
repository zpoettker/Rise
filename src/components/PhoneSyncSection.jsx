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

// The steps to build the Shortcut and its automations on the iPhone
function ShortcutGuide() {
  const step = 'pl-1'
  const code = 'rounded bg-white px-1 py-0.5 font-mono text-[11px] text-ink'
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-white/60 p-4 text-xs text-ink-soft">
      <p className="text-sm font-bold text-ink">On your iPhone, in the Shortcuts app</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li className={step}>
          New shortcut named <b className="text-ink">Rise Sync</b>.
        </li>
        <li className={step}>
          <b className="text-ink">Find Health Samples</b>: type <i>Workouts</i>, Start Date{' '}
          <i>is in the last 3 days</i>. Then <b className="text-ink">Repeat with Each</b> sample:
          make a <b className="text-ink">Dictionary</b> with <span className={code}>start</span> and{' '}
          <span className={code}>end</span> (the sample&apos;s Start and End Date, through{' '}
          <b className="text-ink">Format Date</b> set to <i>ISO 8601</i>) and{' '}
          <span className={code}>name</span> (its workout type), and{' '}
          <b className="text-ink">Add to Variable</b> <span className={code}>Workouts</span>.
        </li>
        <li className={step}>
          <b className="text-ink">Find Health Samples</b>: type <i>Weight</i>, last 3 days. Repeat
          with each: a Dictionary with <span className={code}>at</span> (Start Date, ISO 8601) and{' '}
          <span className={code}>lb</span> (its value; use <span className={code}>kg</span> if your
          Health app shows kg); Add to Variable <span className={code}>Weights</span>.
        </li>
        <li className={step}>
          <b className="text-ink">Get Contents of URL</b>: the <i>Send to</i> address above, Method{' '}
          <i>POST</i>, Header <span className={code}>Authorization</span> ={' '}
          <span className={code}>Bearer </span> followed by your token, Request Body <i>JSON</i>{' '}
          with <span className={code}>workouts</span> = Workouts and{' '}
          <span className={code}>weights</span> = Weights.
        </li>
        <li className={step}>
          Optional: <b className="text-ink">Show Notification</b> with the result, to see it working
          at first.
        </li>
      </ol>
      <p className="text-sm font-bold text-ink">Then make it automatic (Automation tab)</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <b className="text-ink">App → Strong → Is Closed</b> → Run Immediately → Rise Sync
        </li>
        <li>
          <b className="text-ink">App → your scale&apos;s app → Is Closed</b> → Run Immediately →
          Rise Sync
        </li>
        <li>
          <b className="text-ink">Time of Day</b> (e.g. 9 PM, daily) → Run Immediately → Rise Sync,
          as a backup
        </li>
      </ul>
      <p>
        Sending the same days again is fine: Rise skips anything it already has, including workouts
        you imported from Strong.
      </p>
    </div>
  )
}
