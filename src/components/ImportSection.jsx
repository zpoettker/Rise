import { format, parseISO } from 'date-fns'
import { useRef, useState } from 'react'
import { mergeWeights, mergeWorkouts, parseScaleCsv, parseStrongCsv } from '../lib/importers'
import { Button } from './ui/Button'

const SOURCES = {
  strong: {
    button: 'Strong workouts',
    hint: 'Strong → Settings → Export Strong Data',
    parse: parseStrongCsv,
    merge: mergeWorkouts,
    when: (item) => item.start,
    one: 'workout',
    many: 'workouts',
  },
  scale: {
    button: 'Scale weigh-ins',
    hint: 'Your scale app’s CSV export (Time and Weight columns)',
    parse: parseScaleCsv,
    merge: mergeWeights,
    when: (item) => item.at,
    one: 'weigh-in',
    many: 'weigh-ins',
  },
}

const day = (stamp) => format(parseISO(stamp), 'MMM d, yyyy')
const count = (n, src) => `${n} ${n === 1 ? src.one : src.many}`

// Import buttons at the bottom of the Workout settings: a Strong CSV export
// (workouts with their exercises and sets) or a smart scale's CSV of
// weigh-ins. Picking a file shows what's in it and how much is new; "Add"
// merges it into your data right away (nothing already in Rise is changed or
// duplicated). `onImport(update)` gets a state updater.
export function ImportSection({ state, onImport }) {
  const fileInput = useRef(null)
  const [kind, setKind] = useState(null) // which button picked the file
  const [found, setFound] = useState(null) // { kind, list, added }
  const [message, setMessage] = useState(null) // { error?, text }

  const pick = (next) => {
    setKind(next)
    setMessage(null)
    fileInput.current.click()
  }

  const handleFile = async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    try {
      const src = SOURCES[kind]
      const list = src.parse(await file.text())
      if (!list.length) throw new Error(`No ${src.many} found in that file.`)
      setFound({ kind, list, added: src.merge(state, list).added })
    } catch (error) {
      setFound(null)
      setMessage({ error: true, text: error.message })
    }
  }

  const add = () => {
    const src = SOURCES[found.kind]
    onImport((s) => src.merge(s, found.list).state)
    setMessage({ text: `Added ${count(found.added, src)}.` })
    setFound(null)
  }

  const src = found && SOURCES[found.kind]

  return (
    <section className="space-y-3 border-t border-line p-6">
      <div>
        <h3 className="text-sm font-semibold text-ink-soft">Import data</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Bring in history from other apps. It&apos;s added to what you have; nothing is duplicated.
        </p>
      </div>

      {found ? (
        <div className="space-y-3 rounded-2xl border border-line bg-white/70 p-4" role="status">
          <p className="text-sm">
            Found <span className="font-bold">{count(found.list.length, src)}</span> from{' '}
            {day(src.when(found.list[0]))} to {day(src.when(found.list.at(-1)))}.{' '}
            {found.added === found.list.length
              ? 'All of them are new.'
              : found.added === 0
                ? 'You already have all of them.'
                : `${found.added} ${found.added === 1 ? 'is' : 'are'} new; the rest are already in Rise.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFound(null)}>
              Cancel
            </Button>
            <Button onClick={add} disabled={found.added === 0}>
              Add {count(found.added, src)}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(SOURCES).map(([id, source]) => (
            <button
              key={id}
              type="button"
              onClick={() => pick(id)}
              className="rounded-2xl border border-line bg-white/60 px-4 py-3 text-left transition-colors hover:border-accent-300 hover:bg-accent-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500"
            >
              <span className="block text-sm font-bold text-ink">{source.button}</span>
              <span className="block text-xs text-ink-soft">{source.hint}</span>
            </button>
          ))}
        </div>
      )}

      <input
        ref={fileInput}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFile}
        className="hidden"
      />
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`text-xs font-bold ${message.error ? 'text-ink' : 'text-accent-700'}`}
        >
          {message.text}
        </p>
      )}
    </section>
  )
}
