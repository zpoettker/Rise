import { addMinutes, format, isValid, parse } from 'date-fns'
import { MAX_KG, MIN_KG } from './logins'

// Importing data exported from other apps: a smart scale's CSV of weigh-ins
// and Strong's CSV of workouts. Parsing is pure (testable); the merge
// functions add only what Rise doesn't already have.

const stamp = (date) => format(date, "yyyy-MM-dd'T'HH:mm")

// Exports from phones often use special spaces (a narrow no-break space before
// AM/PM, no-break spaces elsewhere); treat them all as plain spaces.
const plain = (text) =>
  String(text)
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ')
    .trim()

const LB_PER_KG = 2.20462262

// A CSV file as rows of cells. Handles quoted cells with commas, doubled
// quotes inside them, and Windows line endings.
export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((c) => c.trim() !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim() !== '')) rows.push(row)
  return rows
}

// Rows as objects keyed by the (trimmed) header names
function records(text) {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''))
  if (!header) return { columns: [], items: [] }
  const columns = header.map((h) => plain(h))
  return {
    columns,
    items: rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? '').trim()]))),
  }
}

// ---------------------------------------------------------------------------
// Smart scale: Time ("11/28/2026, 12:46 PM"), Weight ("174.6lb" or "79.2kg"),
// plus body composition columns we don't use yet.

// '11/28/2026, 12:46 PM', '11/28/2026 12:46:05 pm', '11/28/2026, 13:46',
// '2026-11-28 12:46:05' or '2026-11-28T12:46' → a Date, or null
export function parseScaleTime(text) {
  const t = plain(text)
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i.exec(
    t,
  )
  if (m) {
    let hour = Number(m[4])
    const half = m[6]?.toLowerCase().replace(/\./g, '')
    if (half === 'pm' && hour < 12) hour += 12
    if (half === 'am' && hour === 12) hour = 0
    return checked(Number(m[3]), Number(m[1]), Number(m[2]), hour, Number(m[5]))
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(t)
  if (m) return checked(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]))
  return null
}

// a real date and time, or null (e.g. 02/30 or 25:00)
function checked(year, month, day, hour, minute) {
  const date = new Date(year, month - 1, day, hour, minute)
  const ok =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute
  return ok ? date : null
}

// '174.6lb' → kg; a bare number counts as lb (the usual US export)
function parseScaleWeight(text) {
  const match = /^([\d.]+)\s*(lb|lbs|kg|kgs)?$/i.exec(plain(text).replace(/,/g, ''))
  if (!match) return null
  const value = Number(match[1])
  const kg = /kg/i.test(match[2] ?? '') ? value : value / LB_PER_KG
  return kg >= MIN_KG && kg <= MAX_KG ? Math.round(kg * 100) / 100 : null
}

// Weigh-ins from a scale export: [{ at, kg }], oldest first, one per minute
// (repeat readings at the same minute keep the first). Throws if it doesn't
// look like a scale export.
export function parseScaleCsv(text) {
  const { columns, items } = records(text)
  if (!columns.includes('Time') || !columns.includes('Weight')) {
    throw new Error(
      "That file doesn't look like a scale export (it needs Time and Weight columns).",
    )
  }
  const byMinute = new Map()
  for (const item of items) {
    const date = parseScaleTime(item.Time)
    const kg = parseScaleWeight(item.Weight)
    if (!date || kg == null) continue
    const at = stamp(date)
    if (!byMinute.has(at)) byMinute.set(at, { at, kg })
  }
  if (!byMinute.size && items.length) {
    const first = items[0]
    throw new Error(
      `Couldn't read the times or weights in that file (first row: Time "${first.Time}", Weight "${first.Weight}").`,
    )
  }
  return [...byMinute.values()].sort((a, b) => a.at.localeCompare(b.at))
}

// ---------------------------------------------------------------------------
// Strong: one row per set — Date ("2026-11-09 09:55:53"), Workout Name,
// Duration ("1h 5m", "30m", "47s"), Exercise Name, Set Order, Weight, Reps,
// Distance, Seconds, RPE.

const MAX_REAL_MINUTES = 4 * 60 // longer means the timer was left running
const MIN_REAL_MINUTES = 5 // shorter means it was stopped right away

// '1h 5m' / '30m' / '47s' / '94h' → minutes
export function parseStrongDuration(text) {
  let minutes = 0
  let found = false
  for (const [, n, unit] of String(text).matchAll(/(\d+)\s*([hms])/g)) {
    found = true
    minutes += unit === 'h' ? Number(n) * 60 : unit === 'm' ? Number(n) : Number(n) / 60
  }
  return found ? minutes : null
}

// a workout's length: Strong's own unless it's clearly wrong, else about
// 3 minutes a set (20–90 minutes)
function workoutMinutes(duration, sets) {
  if (duration != null && duration >= MIN_REAL_MINUTES && duration <= MAX_REAL_MINUTES) {
    return Math.round(duration)
  }
  return Math.min(90, Math.max(20, sets * 3))
}

const num = (text) => {
  const n = Number(text)
  return Number.isFinite(n) ? n : 0
}

// Workouts from a Strong export: [{ id, start, end, source: 'strong',
// details: { name, exercises: [{ name, sets: [{ weight, reps, distance,
// seconds, rpe? }] }] } }], oldest first. The id comes from the start time,
// so importing the same file again finds the same workouts.
export function parseStrongCsv(text) {
  const { columns, items } = records(text)
  if (!columns.includes('Date') || !columns.includes('Exercise Name')) {
    throw new Error(
      "That file doesn't look like a Strong export (it needs Date and Exercise Name columns).",
    )
  }
  const workouts = new Map()
  for (const item of items) {
    const date = parse(item.Date, 'yyyy-MM-dd HH:mm:ss', new Date())
    if (!isValid(date)) continue
    const start = stamp(date)
    let workout = workouts.get(start)
    if (!workout) {
      workout = {
        start,
        date,
        duration: parseStrongDuration(item.Duration),
        name: item['Workout Name'] || 'Workout',
        exercises: [],
        sets: 0,
      }
      workouts.set(start, workout)
    }
    const name = item['Exercise Name'] || 'Exercise'
    // a new block when the exercise changes (the same exercise can come twice)
    let exercise = workout.exercises.at(-1)
    if (!exercise || exercise.name !== name || num(item['Set Order']) === 1) {
      exercise = { name, sets: [] }
      workout.exercises.push(exercise)
    }
    const set = {
      weight: num(item.Weight),
      reps: num(item.Reps),
      distance: num(item.Distance),
      seconds: num(item.Seconds),
    }
    if (item.RPE) set.rpe = num(item.RPE)
    exercise.sets.push(set)
    workout.sets++
  }
  return [...workouts.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((w) => ({
      id: `strong-${w.start}`,
      start: w.start,
      end: stamp(addMinutes(w.date, workoutMinutes(w.duration, w.sets))),
      source: 'strong',
      details: { name: w.name, exercises: w.exercises },
    }))
}

// ---------------------------------------------------------------------------
// Merging into the app's state

// Adds weigh-ins Rise doesn't have yet (same minute = already there)
export function mergeWeights(state, list) {
  const have = new Set(state.weights.map((w) => w.at))
  const added = list
    .filter((w) => !have.has(w.at))
    .map((w) => ({ id: `scale-${w.at}`, at: w.at, kg: w.kg }))
  const weights = [...state.weights, ...added].sort((a, b) => a.at.localeCompare(b.at))
  return { state: { ...state, weights }, added: added.length, skipped: list.length - added.length }
}

// Adds workouts Rise doesn't have yet: not imported before (same id) and no
// workout already starting at the same minute (e.g. logged by hand)
export function mergeWorkouts(state, list) {
  const ids = new Set(state.workouts.map((w) => w.id))
  const starts = new Set(state.workouts.map((w) => w.start))
  const added = list.filter((w) => !ids.has(w.id) && !starts.has(w.start))
  return {
    state: { ...state, workouts: [...state.workouts, ...added] },
    added: added.length,
    skipped: list.length - added.length,
  }
}
