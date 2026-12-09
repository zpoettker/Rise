import { describe, expect, it } from 'vitest'
import {
  categoryOf,
  DEFAULT_CATEGORIES,
  legendCategories,
  MAX_CATEGORIES,
  NONE,
  nextColor,
  readWorkCategories,
  setWorkCategories,
} from './categories'
import { createBackup, createInitialState, parseBackup } from './logins'

describe('reading categories', () => {
  it('uses the defaults when missing, and keeps only valid entries', () => {
    expect(readWorkCategories({})).toBe(DEFAULT_CATEGORIES)
    expect(
      readWorkCategories({
        workCategories: [
          { id: 'a', name: '  School  ', color: 'blue' },
          { id: 'a', name: 'Duplicate', color: 'gold' },
          { id: 'b', name: '', color: 'gold' },
          { id: 'c', name: 'Odd colour', color: 'neon' },
          { id: 'd', name: 'Old', color: 'teal', archived: true },
          null,
        ],
      }),
    ).toEqual([
      { id: 'a', name: 'School', color: 'blue' },
      { id: 'c', name: 'Odd colour', color: 'slate' },
      { id: 'd', name: 'Old', color: 'teal', archived: true },
    ])
  })

  it('allows an empty list, and caps the ones in use', () => {
    expect(readWorkCategories({ workCategories: [] })).toEqual([])
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: `c${i}`,
      name: `C${i}`,
      color: 'blue',
    }))
    expect(readWorkCategories({ workCategories: many })).toHaveLength(MAX_CATEGORIES)
  })

  it('survives a backup with session categories', () => {
    const state = createInitialState()
    state.workSessions = [
      { id: 's', start: '2026-11-24T09:00', end: '2026-11-24T10:00', category: 'misc' },
    ]
    const back = parseBackup(JSON.stringify(createBackup(state)))
    expect(back.workSessions[0].category).toBe('misc')
    expect(back.settings.workCategories).toEqual(DEFAULT_CATEGORIES)
  })
})

describe('looking up categories', () => {
  const settings = {
    workCategories: [
      { id: 'a', name: 'School', color: 'blue' },
      { id: 'old', name: 'Old', color: 'rose', archived: true },
    ],
  }

  it('falls back to None for untagged or unknown ids', () => {
    expect(categoryOf(settings, 'a')).toEqual({ id: 'a', name: 'School', color: '#4f74c8' })
    expect(categoryOf(settings, null)).toBe(NONE)
    expect(categoryOf(settings, 'gone')).toBe(NONE)
  })

  it('lists archived ones in a legend only while used', () => {
    expect(legendCategories(settings).map((c) => c.name)).toEqual(['None', 'School'])
    expect(legendCategories(settings, ['old']).map((c) => c.name)).toEqual([
      'None',
      'School',
      'Old',
    ])
  })

  it('picks an unused colour for a new one', () => {
    expect(nextColor([{ color: 'blue' }, { color: 'gold' }])).toBe('teal')
  })
})

describe('saving categories', () => {
  it('archives a removed category still in use and drops an unused one', () => {
    const state = createInitialState()
    state.workSessions = [
      { id: 's', start: '2026-11-24T09:00', end: '2026-11-24T10:00', category: 'school' },
    ]
    const next = setWorkCategories(state, [
      { id: 'coding', name: ' Code ', color: 'plum' },
      { id: 'new', name: 'Reading', color: 'rose' },
    ])
    expect(next.settings.workCategories).toEqual([
      { id: 'coding', name: 'Code', color: 'plum' },
      { id: 'new', name: 'Reading', color: 'rose' },
      { id: 'school', name: 'School', color: 'blue', archived: true },
    ])
  })
})
