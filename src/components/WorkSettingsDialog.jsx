import { useState } from 'react'
import { useWorkGoal } from '../hooks/useWorkGoal'
import {
  activeCategories,
  CATEGORY_COLORS,
  COLOR_KEYS,
  MAX_CATEGORIES,
  MAX_CATEGORY_NAME,
  NONE,
  nextColor,
  setWorkCategories,
} from '../lib/categories'
import { updateSettings } from '../lib/logins'
import { setWorkGoal } from '../lib/work'
import { Button } from './ui/Button'
import { Dialog, DialogTitle } from './ui/Dialog'
import { TrashIcon } from './ui/TrashIcon'
import { WorkGoalFields } from './WorkGoalDialog'

// The gear on the Work tab: the daily goal (a change starts next Monday or
// today, earlier days keep their goal), whether weekends are tracked and the
// categories work can be tagged with. `onSave` gets a state updater.
export function WorkSettingsDialog({ settings, today, onSave, onClose }) {
  const goal = useWorkGoal(settings, today)
  const [weekends, setWeekends] = useState(settings.workWeekends)
  const [categories, setCategories] = useState(() => activeCategories(settings))
  const categoriesValid = categories.every((c) => c.name.trim())
  const valid = goal.valid && categoriesValid

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!valid) return
    onSave((s) => {
      const next = setWorkCategories(updateSettings(s, { workWeekends: weekends }), categories)
      return goal.changed ? setWorkGoal(next, goal.minutes, goal.from) : next
    })
  }

  return (
    <Dialog onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        <DialogTitle label="Settings">Your work goal</DialogTitle>

        <WorkGoalFields settings={settings} goal={goal} label="Daily goal (hours)" />

        <label className="flex cursor-pointer items-start gap-3 border-t border-line pt-5">
          <input
            type="checkbox"
            checked={weekends}
            onChange={(e) => setWeekends(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-accent-500"
          />
          <span>
            <span className="block text-sm font-semibold text-ink">Track weekends</span>
            <span className="block text-xs text-ink-soft">
              {weekends
                ? 'Saturdays and Sundays have a goal like any other day.'
                : 'Weekends are skipped: they have no goal and are never missed.'}
            </span>
          </span>
        </label>

        <CategoriesField categories={categories} onChange={setCategories} />

        <p className="text-xs text-ink-soft">
          Your name, day start, tabs and backups are in the All tab's settings.
        </p>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!valid}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

// Add, rename, recolour and remove categories. Removing one keeps the time
// already logged under it (it just leaves the picker).
function CategoriesField({ categories, onChange }) {
  const [picking, setPicking] = useState(null) // id whose colours are open
  const update = (id, change) =>
    onChange(categories.map((c) => (c.id === id ? { ...c, ...change } : c)))
  const add = () => {
    const id = `c-${crypto.randomUUID().slice(0, 8)}`
    onChange([...categories, { id, name: '', color: nextColor(categories) }])
  }

  return (
    <fieldset className="space-y-2 border-t border-line pt-5">
      <legend className="sr-only">Categories</legend>
      <div>
        <span className="block text-sm font-semibold text-ink">Categories</span>
        <span className="block text-xs text-ink-soft">
          Pick one next to Start to colour that time on the week timeline. Goals count all of it.
        </span>
      </div>

      <ul className="space-y-1.5">
        <li className="flex items-center gap-2.5 px-1 py-1 text-sm text-ink-soft">
          <span className="size-6 shrink-0 rounded-full" style={{ backgroundColor: NONE.color }} />
          {NONE.name}
          <span className="text-xs">(untagged time)</span>
        </li>
        {categories.map((c) => (
          <li key={c.id} className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label={`Colour for ${c.name || 'this category'}`}
                aria-expanded={picking === c.id}
                onClick={() => setPicking(picking === c.id ? null : c.id)}
                className="size-6 shrink-0 rounded-full ring-offset-2 ring-offset-cream transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500"
                style={{ backgroundColor: CATEGORY_COLORS[c.color] }}
              />
              <input
                type="text"
                value={c.name}
                maxLength={MAX_CATEGORY_NAME}
                autoFocus={!c.name}
                placeholder="Name"
                aria-label="Category name"
                onChange={(e) => update(c.id, { name: e.target.value })}
                className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-sm font-semibold focus:border-accent-400 focus:outline-none focus:ring-4 focus:ring-accent-200/60"
              />
              <button
                type="button"
                aria-label={`Remove ${c.name || 'this category'}`}
                title="Remove"
                onClick={() => onChange(categories.filter((x) => x.id !== c.id))}
                className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-accent-100 hover:text-ink"
              >
                <TrashIcon className="size-4" />
              </button>
            </div>
            {picking === c.id && (
              <div className="ml-8 flex flex-wrap gap-2 pb-1">
                {COLOR_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={key}
                    title={key}
                    aria-pressed={c.color === key}
                    onClick={() => {
                      update(c.id, { color: key })
                      setPicking(null)
                    }}
                    className={`size-6 rounded-full transition-transform hover:scale-110 ${
                      c.color === key ? 'ring-2 ring-ink ring-offset-2 ring-offset-cream' : ''
                    }`}
                    style={{ backgroundColor: CATEGORY_COLORS[key] }}
                  />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {categories.length < MAX_CATEGORIES && (
        <button
          type="button"
          onClick={add}
          className="rounded-full px-1 text-sm font-bold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:decoration-accent-500"
        >
          + Add category
        </button>
      )}
    </fieldset>
  )
}
