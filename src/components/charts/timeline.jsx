import { format, parseISO } from 'date-fns'
import { formatDuration } from '../../lib/stats'
import { timeLabel } from '../../lib/timeline'

// Shared pieces of the week timeline: the read-only card and the edit popup
// both draw the same grid of days against a time-of-day axis.

const LABEL_EVERY = 120 // minutes between hour labels
// blocks are filled with their category's colour (block.color)

// "9 AM", "12 PM"; minutes past 24:00 wrap to the next morning
function hourLabel(minute) {
  const h = Math.floor(minute / 60) % 24
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
}

// The grid: hour labels on top, then one row per day with its blocks, the
// day's total and a goal check. Read-only rows show a tooltip on hover
// (`onHoverBlock`); while editing, rows take `onPress` (empty space) and
// blocks become draggable through `onGrab`. `focus` highlights a day.
export function TimelineGrid({
  rows,
  from,
  to,
  now,
  focus,
  trackRef,
  editing,
  selected,
  dragId,
  onPress,
  onGrab,
  onHoverBlock,
  onLeaveBlock,
}) {
  const span = to - from
  const at = (minute) => `${((minute - from) / span) * 100}%`
  const ticks = []
  for (let m = Math.ceil(from / LABEL_EVERY) * LABEL_EVERY; m <= to; m += LABEL_EVERY) ticks.push(m)

  return (
    <div>
      {/* the day / total columns: narrower on phones (see the rows) */}
      <div className="flex gap-2 sm:gap-3">
        <span className="w-8 shrink-0 sm:w-14" />
        <div className="relative h-4 flex-1 text-[11px] font-semibold text-ink-soft">
          {ticks.map((m) => (
            <span
              key={m}
              className={`absolute whitespace-nowrap ${m === from ? '' : m === to ? '-translate-x-full' : '-translate-x-1/2'} ${
                // phones only have room for every other label
                m !== to && ((m - ticks[0]) % (LABEL_EVERY * 2) || to - m < LABEL_EVERY * 2)
                  ? 'max-sm:hidden'
                  : ''
              }`}
              style={{ left: at(m) }}
            >
              {hourLabel(m)}
            </span>
          ))}
        </div>
        <span className="w-12 shrink-0 sm:w-24" />
      </div>

      <div className={`mt-1 space-y-1.5 ${editing ? 'select-none' : ''}`}>
        {rows.map((day) => {
          const focused = day.date === focus
          return (
            <div
              key={day.date}
              // phones: a narrow day column ("Mon" over "21") and a short total
              // (green once on goal, no check) so the track keeps its width
              className={`flex items-center gap-2 rounded-xl py-1 sm:gap-3 ${
                focused ? 'bg-accent-100 ring-2 ring-accent-300' : day.today ? 'bg-accent-50' : ''
              }`}
            >
              <span
                className={`w-8 shrink-0 text-center text-[11px] leading-tight font-bold sm:w-14 sm:pl-2 sm:text-left sm:text-xs ${
                  focused || day.today ? 'text-accent-700' : 'text-ink-soft'
                }`}
              >
                <span className="max-sm:block">{format(parseISO(day.date), 'EEE')}</span>{' '}
                <span className="max-sm:block">{format(parseISO(day.date), 'd')}</span>
              </span>

              <div
                ref={trackRef ? (el) => trackRef(day.date, el) : undefined}
                onPointerDown={onPress ? (e) => onPress(e, day) : undefined}
                className={`relative h-7 min-w-0 flex-1 rounded-md ${day.future ? 'bg-empty/40' : 'bg-empty/70'} ${
                  editing && day.editable ? 'cursor-copy touch-none' : ''
                }`}
              >
                {ticks.map((m) => (
                  <span
                    key={m}
                    className="absolute inset-y-0 w-px bg-white/80"
                    style={{ left: at(m) }}
                  />
                ))}
                {day.blocks.map((block, i) =>
                  editing && !block.running ? (
                    <EditableBlock
                      key={block.id}
                      block={block}
                      at={at}
                      span={span}
                      selected={selected === block.id}
                      dragging={dragId === block.id}
                      onGrab={onGrab}
                    />
                  ) : (
                    <span
                      key={block.id ?? i}
                      onMouseEnter={onHoverBlock ? (e) => onHoverBlock(e, day, block) : undefined}
                      onMouseLeave={onLeaveBlock}
                      className={`absolute inset-y-0.5 min-w-1 origin-left rounded-[4px] shadow-[inset_0_2px_0_rgb(255_255_255/0.25)] transition-[filter] ${
                        block.running
                          ? 'animate-glow'
                          : `animate-slide ${editing ? '' : 'hover:brightness-90'}`
                      }`}
                      style={{
                        left: at(block.start),
                        width: `${(block.minutes / span) * 100}%`,
                        backgroundColor: block.color,
                      }}
                    />
                  ),
                )}
                {day.today && now != null && now >= from && now <= to && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-1 w-0.5 rounded-full bg-accent-700"
                    style={{ left: at(now) }}
                  />
                )}
              </div>

              <span className="flex w-12 shrink-0 items-center justify-end gap-1.5 text-xs whitespace-nowrap tabular-nums sm:w-24 sm:pr-2 sm:text-sm">
                <span
                  className={
                    day.minutes
                      ? `font-bold ${day.met ? 'text-accent-700 sm:text-ink' : 'text-ink'}`
                      : 'text-ink-soft'
                  }
                >
                  {day.future && !day.minutes ? '–' : formatDuration(day.minutes)}
                </span>
                {day.met && day.minutes > 0 && (
                  <span className="max-sm:hidden">
                    <GoalCheck />
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// The categories' colours: `categories` is [{ id, name, color }]
export function BlockLegend({ categories }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-soft">
      {categories.map((c) => (
        <span key={c.id ?? 'none'} className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-[3px]" style={{ backgroundColor: c.color }} /> {c.name}
        </span>
      ))}
    </div>
  )
}

function GoalCheck() {
  return (
    <span
      className="grid size-4 place-items-center rounded-full bg-accent-700 text-white"
      aria-label="Goal met"
    >
      <svg
        viewBox="0 0 16 16"
        className="size-2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        aria-hidden="true"
      >
        <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

// A block while editing: grab the middle to move it, the edges to resize it.
// The selected one shows its times above it.
function EditableBlock({ block, at, span, selected, dragging, onGrab }) {
  return (
    <div
      onPointerDown={(e) => onGrab(e, block, 'move')}
      className={`group absolute inset-y-0.5 rounded-[4px] shadow-[inset_0_2px_0_rgb(255_255_255/0.25)] ${dragging ? 'cursor-grabbing' : 'cursor-grab'} ${
        selected ? 'z-10 ring-2 ring-accent-700 ring-offset-1 ring-offset-white' : ''
      } ${block.invalid ? 'opacity-50' : ''}`}
      style={{
        left: at(block.start),
        width: `${(block.minutes / span) * 100}%`,
        backgroundColor: block.color,
      }}
    >
      {['left', 'right'].map((side) => (
        <span
          key={side}
          onPointerDown={(e) => onGrab(e, block, side)}
          className={`absolute inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} grid w-2 cursor-ew-resize place-items-center`}
        >
          <span
            className={`h-3 w-0.5 rounded-full bg-white/90 ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          />
        </span>
      ))}
      {selected && (
        <span className="pointer-events-none absolute -top-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] font-bold text-white shadow-soft">
          {timeLabel(block.start)} – {timeLabel(block.end)} · {formatDuration(block.minutes)}
          {block.invalid && ' · overlaps'}
        </span>
      )}
    </div>
  )
}

export function PencilIcon({ className = 'size-[18px]' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}
