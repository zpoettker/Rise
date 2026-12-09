// Checking and de-duplicating data sent from the iPhone (an Apple Shortcut
// reading Health, or a similar app) before the server saves it. Pure, so it's
// tested here and used by api/ingest.js.
//
// Payload (JSON):
//   {
//     "workouts": [{ "start": "2026-11-28T18:00:00-06:00", "end": "…", "name": "Strength" }],
//     "weights":  [{ "at": "2026-11-28T07:31:00-06:00", "lb": 174.6 }]   // or "kg"
//   }
// or, easier to build in Shortcuts, plain text lines in one JSON field:
//   { "lines": "workout,2026-11-28T18:00:00-06:00,2026-11-28T19:02:00-06:00,Strength
//               weight,2026-11-28T07:31:00-06:00,174.6,lb" }
// (workout,start,end,name — the name may contain commas; weight,at,value,unit
// with unit lb or kg, lb when left out). Workouts come from the Actions app's
// Find Workout (Apple's Find Health Samples can't read workouts). Overlapping
// or back-to-back pieces of one workout are merged here as a safety net.
// Times should be the phone's local time (ISO 8601 from Shortcuts' Format
// Date). Rise keeps local wall-clock times, so the date and time are taken as
// written and any offset is ignored.

export const MAX_ITEMS = 500 // per list, per request
// a workout longer than this was left running (e.g. until the next one): it's
// kept, with its length trimmed to TRIMMED_MINUTES so totals stay sensible
const MAX_REAL_MINUTES = 4 * 60
const TRIMMED_MINUTES = 60
const MATCH_MINUTES = 5 // a workout starting this close to one already there is the same workout
const LB_PER_KG = 2.20462262
const MIN_KG = 20
const MAX_KG = 400

// '2026-11-28T18:00:00-06:00' / '2026-11-28 18:00' → '2026-11-28T18:00', or null
export function localStamp(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value ?? '').trim())
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number)
  const date = new Date(y, mo - 1, d, h, mi)
  const real =
    date.getFullYear() === y &&
    date.getMonth() === mo - 1 &&
    date.getDate() === d &&
    h < 24 &&
    mi < 60
  return real ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : null
}

// minutes since 1970 for a local stamp (only used to compare stamps)
const minutesOf = (stamp) => Date.parse(`${stamp}:00Z`) / 60000

// a local stamp moved by some minutes (worked out in UTC so it's exact)
const shiftStamp = (stamp, minutes) =>
  new Date((minutesOf(stamp) + minutes) * 60000).toISOString().slice(0, 16)

// The payload checked: { workouts: [{ start, end, name? }], weights: [{ at, kg }],
// rejected: n }. Throws for a payload that isn't an object or is too big.
export function checkPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Send a JSON object with "workouts" and/or "weights".')
  }
  const fromLines = typeof body.lines === 'string' ? parseLines(body.lines) : null
  const workoutsIn = [...(body.workouts ?? []), ...(fromLines?.workouts ?? [])]
  const weightsIn = [...(body.weights ?? []), ...(fromLines?.weights ?? [])]
  if (!Array.isArray(body.workouts ?? []) || !Array.isArray(body.weights ?? [])) {
    throw new Error('"workouts" and "weights" must be lists.')
  }
  if (workoutsIn.length > MAX_ITEMS || weightsIn.length > MAX_ITEMS) {
    throw new Error(`Send at most ${MAX_ITEMS} workouts and ${MAX_ITEMS} weigh-ins at a time.`)
  }

  let rejected = 0
  const workouts = []
  for (const item of workoutsIn) {
    const start = localStamp(item?.start)
    let end = localStamp(item?.end)
    const length = start && end ? minutesOf(end) - minutesOf(start) : 0
    if (!start || !end || length <= 0) {
      rejected++
      continue
    }
    if (length > MAX_REAL_MINUTES) end = shiftStamp(start, TRIMMED_MINUTES)
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : ''
    workouts.push(name ? { start, end, name } : { start, end })
  }

  const weights = []
  for (const item of weightsIn) {
    const at = localStamp(item?.at)
    const kg =
      Number.isFinite(Number(item?.kg)) && item?.kg !== '' && item?.kg != null
        ? Number(item.kg)
        : Number(item?.lb) / LB_PER_KG
    if (!at || !(kg >= MIN_KG && kg <= MAX_KG)) {
      rejected++
      continue
    }
    weights.push({ at, kg: Math.round(kg * 100) / 100 })
  }
  return { workouts: mergeWorkouts(workouts), weights, rejected }
}

// Workout pieces that overlap or are within MERGE_GAP minutes of each other
// become one workout (e.g. the same workout reported twice, or split in two).
// Real workouts are hours apart, so they never merge. The first
// piece's name is kept.
const MERGE_GAP = 10
export function mergeWorkouts(list) {
  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start))
  const merged = []
  for (const w of sorted) {
    const last = merged.at(-1)
    if (last && minutesOf(w.start) <= minutesOf(last.end) + MERGE_GAP) {
      if (w.end > last.end) last.end = w.end
      if (!last.name && w.name) last.name = w.name
    } else {
      merged.push({ ...w })
    }
  }
  return merged
}

// The text-lines format as { workouts, weights } in the JSON shape (lines that
// aren't a workout or weight are left for the checks to reject)
export function parseLines(text) {
  const workouts = []
  const weights = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const pieces = line.split(',')
    const [kind, ...cells] = pieces.map((c) => c.trim())
    if (/^workouts?$/i.test(kind)) {
      const [start, end] = cells
      // the name is everything after the end time, commas and all
      workouts.push({ start, end, name: pieces.slice(3).join(',').trim() })
    } else if (/^weights?$/i.test(kind)) {
      const [at, value, unit] = cells
      const number = Number(String(value ?? '').replace(/[^\d.]/g, ''))
      weights.push(/kg/i.test(unit ?? value ?? '') ? { at, kg: number } : { at, lb: number })
    } else {
      workouts.push({}) // counted as rejected
    }
  }
  return { workouts, weights }
}

// The time window to load existing rows for (so de-duplicating doesn't need
// the whole history): a day either side of what was sent, or null
export function windowOf({ workouts, weights }) {
  const stamps = [...workouts.flatMap((w) => [w.start, w.end]), ...weights.map((w) => w.at)].sort()
  if (!stamps.length) return null
  return { from: shiftStamp(stamps[0], -24 * 60), to: shiftStamp(stamps.at(-1), 24 * 60) }
}

// The rows to insert, leaving out what's already there:
//   a workout starting within 5 minutes of an existing one (e.g. imported
//   from Strong's CSV), or of one earlier in the same payload
//   a weigh-in at the same minute as an existing one
// `existing` = { workouts: [{ started_at }], weights: [{ at }] } from the
// database (timestamps as Postgres sends them).
export function planIngest(checked, existing) {
  const starts = existing.workouts.map((w) => minutesOf(String(w.started_at).slice(0, 16)))
  const workouts = []
  for (const w of checked.workouts) {
    const t = minutesOf(w.start)
    if (starts.some((s) => Math.abs(s - t) <= MATCH_MINUTES)) continue
    starts.push(t)
    workouts.push({
      id: `health-${w.start}`,
      started_at: w.start,
      ended_at: w.end,
      source: 'health',
      external_id: `health-${w.start}`,
      details: w.name ? { name: w.name } : null,
    })
  }

  const ats = new Set(existing.weights.map((w) => String(w.at).slice(0, 16)))
  const weights = []
  for (const w of checked.weights) {
    if (ats.has(w.at)) continue
    ats.add(w.at)
    weights.push({ id: `health-${w.at}`, at: w.at, kg: w.kg })
  }
  return { workouts, weights }
}
