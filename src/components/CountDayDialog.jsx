import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { MAX_DAY_COUNT } from '../lib/customConfig'
import { Button } from './ui/Button'
import { Dialog, DialogTitle } from './ui/Dialog'

const STEP =
  'grid size-12 shrink-0 place-items-center rounded-full border border-line bg-white/70 text-2xl font-bold text-ink transition-colors hover:border-accent-300 hover:bg-accent-50 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500'

// A calendar day on a counting custom tab: set that day's count (0 clears it).
// `onSave` gets the new count.
export function CountDayDialog({ date, count, goal, name, onSave, onClose }) {
  const [value, setValue] = useState(String(count))
  const n = Math.min(MAX_DAY_COUNT, Math.max(0, Math.round(Number(value)) || 0))
  const step = (delta) => setValue(String(Math.max(0, n + delta)))

  return (
    <Dialog onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave(n)
        }}
        className="space-y-5 p-6"
      >
        <DialogTitle label={name}>{format(parseISO(date), 'EEEE, MMM d')}</DialogTitle>

        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            aria-label="One less"
            disabled={n === 0}
            onClick={() => step(-1)}
            className={STEP}
          >
            −
          </button>
          <input
            type="number"
            min={0}
            max={MAX_DAY_COUNT}
            inputMode="numeric"
            aria-label="Count"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-28 rounded-2xl border border-line bg-white px-3 py-2 text-center font-display text-4xl font-semibold tabular-nums focus:border-accent-400 focus:outline-none focus:ring-4 focus:ring-accent-200/60"
          />
          <button type="button" aria-label="One more" onClick={() => step(1)} className={STEP}>
            +
          </button>
        </div>
        <p className="text-center text-sm text-ink-soft">
          {goal > 1
            ? n >= goal
              ? `On goal (${goal} a day)`
              : `${goal - n} short of the goal of ${goal}`
            : n
              ? 'Counted'
              : 'Nothing counted'}
        </p>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Dialog>
  )
}
