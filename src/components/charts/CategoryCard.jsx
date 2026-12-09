import { startOfWeek } from 'date-fns'
import { useState } from 'react'
import { toDateKey } from '../../lib/logins'
import { formatDuration, rangeStart } from '../../lib/stats'
import { getCategoryBreakdown, workStart } from '../../lib/work'
import { Card, CardLabel } from '../ui/Card'
import { SegmentedControl } from '../ui/SegmentedControl'

// Where the work time went, by category: one stacked bar plus a row per
// category with its time and share. Covers today, this week or the selected
// range. The only place besides the week timeline that shows category colours.
export function CategoryCard({ state, today, now, range, rangeLabel }) {
  const [period, setPeriod] = useState('week')
  const todayKey = toDateKey(today)
  const fromKey = {
    today: todayKey,
    week: toDateKey(startOfWeek(today, { weekStartsOn: 1 })),
    range: toDateKey(rangeStart(range, workStart(state), today)),
  }[period]
  const { total, categories } = getCategoryBreakdown(state, fromKey, todayKey, now)

  const options = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This week' },
    { value: 'range', label: rangeLabel },
  ]

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <CardLabel>By category</CardLabel>
          <h2 className="mt-1 text-2xl font-semibold tabular-nums">
            {total ? formatDuration(total) : 'Nothing yet'}
          </h2>
        </div>
        <SegmentedControl
          label="Category period"
          options={options}
          value={period}
          onChange={setPeriod}
        />
      </div>

      {total > 0 && (
        <>
          <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {categories.map((c) => (
              <span
                key={c.id ?? 'none'}
                className="h-full min-w-1 shadow-[inset_0_2px_0_rgb(255_255_255/0.25)] transition-[flex-grow] duration-500"
                style={{ flexGrow: c.minutes, backgroundColor: c.color }}
              />
            ))}
          </div>

          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {categories.map((c) => (
              <li key={c.id ?? 'none'} className="space-y-1.5">
                <div className="flex items-baseline gap-2 text-sm">
                  <span
                    className="size-2.5 shrink-0 self-center rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{c.name}</span>
                  <span className="font-bold text-ink tabular-nums">
                    {formatDuration(c.minutes)}
                  </span>
                  <span className="w-10 text-right text-ink-soft tabular-nums">
                    {Math.round(c.share * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-empty">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${c.share * 100}%`, backgroundColor: c.color }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {total === 0 && (
        <p className="text-sm text-ink-soft">
          No work logged{' '}
          {period === 'today' ? 'today' : period === 'week' ? 'this week' : 'in this range'}.
        </p>
      )}
    </Card>
  )
}
