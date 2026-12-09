// Work categories: optional tags on work sessions (school, coding…). They only
// colour the week timeline and the "By category" card; goals, streaks and the
// rest of the Work tab count all time together.
//
// settings.workCategories = [{ id, name, color, archived? }]
//   color: a key of CATEGORY_COLORS
//   archived: removed from the picker, but older sessions keep their colour
// A session's `category` is one of those ids; none (or an unknown id) is None.

export const MAX_CATEGORIES = 8
export const MAX_CATEGORY_NAME = 20

// Colours picked to sit next to the Work tab's leaf green
export const CATEGORY_COLORS = {
  blue: '#4f74c8',
  gold: '#d9a21b',
  teal: '#1c9a92',
  plum: '#8f5bb0',
  coral: '#df6c4f',
  rose: '#d35c84',
  sand: '#b38a52',
  slate: '#6c7a89',
}
export const COLOR_KEYS = Object.keys(CATEGORY_COLORS)

// Untagged time: the Work tab's own green
export const NONE = { id: null, name: 'None', color: '#409d34' }

export const DEFAULT_CATEGORIES = [
  { id: 'school', name: 'School', color: 'blue' },
  { id: 'work', name: 'Work', color: 'gold' },
  { id: 'trading', name: 'Trading', color: 'teal' },
  { id: 'coding', name: 'Coding', color: 'plum' },
  { id: 'misc', name: 'Misc', color: 'slate' },
]

// The category list from saved settings or a backup: valid entries only,
// ids unique, at most MAX_CATEGORIES still in use. Missing means the defaults.
export function readWorkCategories(saved) {
  const list = saved?.workCategories
  if (!Array.isArray(list)) return DEFAULT_CATEGORIES
  const seen = new Set()
  const out = []
  let active = 0
  for (const c of list) {
    if (!c || typeof c.id !== 'string' || !c.id || seen.has(c.id)) continue
    if (typeof c.name !== 'string' || !c.name.trim()) continue
    if (!c.archived && active >= MAX_CATEGORIES) continue
    seen.add(c.id)
    const category = {
      id: c.id,
      name: c.name.trim().slice(0, MAX_CATEGORY_NAME),
      color: COLOR_KEYS.includes(c.color) ? c.color : 'slate',
    }
    if (c.archived) category.archived = true
    else active++
    out.push(category)
  }
  return out
}

// The categories you can pick (not archived)
export const activeCategories = (settings) =>
  (settings.workCategories ?? []).filter((c) => !c.archived)

// A session's category as { id, name, color: hex }; None when untagged or unknown
export function categoryOf(settings, id) {
  const found = id && (settings.workCategories ?? []).find((c) => c.id === id)
  return found ? { id: found.id, name: found.name, color: CATEGORY_COLORS[found.color] } : NONE
}

export const categoryColor = (settings, id) => categoryOf(settings, id).color

// What a legend lists: None, every category you can pick, and any archived
// one that `usedIds` still contains
export function legendCategories(settings, usedIds = []) {
  const used = new Set(usedIds)
  const shown = (settings.workCategories ?? []).filter((c) => !c.archived || used.has(c.id))
  return [NONE, ...shown.map((c) => categoryOf(settings, c.id))]
}

// A new category's colour: the first one not in use yet
export function nextColor(list) {
  return COLOR_KEYS.find((key) => !list.some((c) => c.color === key)) ?? COLOR_KEYS[0]
}

// Saves the edited list of categories you can pick (`active`, in order). One
// you removed is archived if any session still uses it (so that time keeps its
// colour and name) and dropped otherwise; archived ones stay archived.
export function setWorkCategories(state, active) {
  const kept = active.map(({ id, name, color }) => ({ id, name: name.trim(), color }))
  const keptIds = new Set(kept.map((c) => c.id))
  const used = new Set(state.workSessions.map((s) => s.category).filter(Boolean))
  const archived = (state.settings.workCategories ?? [])
    .filter((c) => !keptIds.has(c.id) && (c.archived || used.has(c.id)))
    .map((c) => ({ ...c, archived: true }))
  return { ...state, settings: { ...state.settings, workCategories: [...kept, ...archived] } }
}
