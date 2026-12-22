import { describe, expect, it } from 'vitest'
import {
  addCustomCount,
  countLevel,
  getCustomDays,
  getCustomStats,
  getCustomWeeks,
  isCustomDoneToday,
  toggleCustomDay,
  toggleCustomSlip,
} from './custom'
import { readCustom, readCustomCounts, readCustomLog } from './customConfig'
import { createBackup, createInitialState, parseBackup, readEnabledTrackers } from './logins'

// Nov 2026: Mon 9 … Sun 15, Mon 16 … Sun 22
const at = (d) => new Date(2026, 10, d, 12)

function withCustom(custom, days) {
  const state = createInitialState()
  state.settings.custom = {
    name: 'Reading',
    icon: 'book',
    color: 'violet',
    goal: 'daily',
    perWeek: 3,
    perDay: 1,
    since: null,
    ...custom,
  }
  for (const d of days) state.customLog[`2026-11-${String(d).padStart(2, '0')}`] = true
  return state
}

describe('custom tracker: every day', () => {
  it('marks done, missed and pending days from the first check-off', () => {
    const state = withCustom({}, [16, 17, 19])
    expect(getCustomDays(state, at(1), at(20)).map((d) => d.status)).toEqual([
      'hit',
      'hit',
      'missed',
      'hit',
      'pending',
    ])
  })

  it('counts streaks in days and the rate over the range', () => {
    const state = withCustom({}, [14, 15, 16, 18, 19])
    const stats = getCustomStats(state, 'all', at(20))
    // today (20th) isn't done yet but doesn't break the run of 18–19
    expect(stats).toMatchObject({
      currentStreak: 2,
      bestStreak: 3,
      hits: 5,
      decided: 6,
      totalDays: 5,
    })
  })
})

describe('custom tracker: days a week', () => {
  it('shades done days by their week and leaves the rest as rest days', () => {
    const state = withCustom({ goal: 'weekly', perWeek: 2 }, [9, 11, 13, 16])
    const days = getCustomDays(state, at(9), at(17))
    expect(days[0]).toMatchObject({ status: 'hit', level: 5, weekDays: 3 })
    expect(days[1].status).toBe('rest')
    expect(days.at(-1).status).toBe('pending')
    expect(getCustomWeeks(state, at(9), at(17)).map((w) => [w.days, w.status])).toEqual([
      [3, 'hit'],
      [1, 'pending'],
    ])
    expect(getCustomStats(state, 'all', at(17))).toMatchObject({ currentStreak: 1, thisWeek: 1 })
  })
})

describe('custom tracker: break a habit', () => {
  // counting from Nov 14; slipped on the 17th
  const habit = () => {
    const state = withCustom({ goal: 'quit', since: '2026-11-14' }, [])
    state.customSlips = { '2026-11-17': true }
    return state
  }

  it('counts every day since the start as on track unless it was a slip', () => {
    const days = getCustomDays(habit(), at(1), at(20))
    expect(days.map((d) => d.status)).toEqual(['hit', 'hit', 'hit', 'missed', 'hit', 'hit', 'hit'])
  })

  it('counts the streak since the last slip, today included', () => {
    const stats = getCustomStats(habit(), 'all', at(20))
    expect(stats).toMatchObject({
      currentStreak: 3,
      bestStreak: 3,
      hits: 6,
      misses: 1,
      totalDays: 6,
    })
  })

  it('marks and clears a slip, and today counts as done unless slipped', () => {
    const slipped = toggleCustomSlip(habit(), '2026-11-20')
    expect(isCustomDoneToday(habit(), '2026-11-20')).toBe(true)
    expect(isCustomDoneToday(slipped, '2026-11-20')).toBe(false)
    expect(getCustomStats(slipped, 'all', at(20)).currentStreak).toBe(0)
    expect(toggleCustomSlip(slipped, '2026-11-20').customSlips).toEqual({ '2026-11-17': true })
  })

  it('round-trips through a backup', () => {
    const state = habit()
    const restored = parseBackup(JSON.stringify(createBackup(state)))
    expect(restored.settings.custom).toMatchObject({ goal: 'quit', since: '2026-11-14' })
    expect(restored.customSlips).toEqual({ '2026-11-17': true })
  })
})

describe('setup and saving', () => {
  it('toggles a day on and off', () => {
    const state = withCustom({}, [])
    const on = toggleCustomDay(state, '2026-11-20')
    expect(on.customLog).toEqual({ '2026-11-20': true })
    expect(toggleCustomDay(on, '2026-11-20').customLog).toEqual({})
  })

  it('checks the setup and log from a save', () => {
    expect(readCustom({ custom: { name: '  ' } })).toBeNull()
    expect(
      readCustom({
        custom: { name: ' Reading ', icon: 'nope', color: 'blue', goal: 'x', perWeek: 9 },
      }),
    ).toEqual({
      name: 'Reading',
      icon: 'star',
      color: 'violet',
      goal: 'daily',
      perWeek: 3,
      perDay: 1,
      since: null,
    })
    expect(readCustomLog({ '2026-11-01': true, bad: true, '2026-11-02': 'yes' })).toEqual({
      '2026-11-01': true,
    })
  })

  it('only shows the custom tab while there is one', () => {
    expect(readEnabledTrackers({ enabledTrackers: ['work', 'custom'] })).toEqual(['work'])
    const custom = { name: 'Reading' }
    expect(readEnabledTrackers({ custom, enabledTrackers: ['work', 'custom'] })).toEqual([
      'work',
      'custom',
    ])
    expect(readEnabledTrackers({ custom })).toEqual(['morning', 'workout', 'work', 'custom'])
  })

  it('round-trips through a backup', () => {
    const state = withCustom({ goal: 'weekly', perWeek: 4, color: 'teal' }, [16, 17])
    state.settings.enabledTrackers = ['morning', 'custom']
    const restored = parseBackup(JSON.stringify(createBackup(state)))
    expect(restored.settings.custom).toEqual(state.settings.custom)
    expect(restored.settings.enabledTrackers).toEqual(['morning', 'custom'])
    expect(restored.customLog).toEqual(state.customLog)
  })
})

describe('count goal', () => {
  const counting = (perDay, counts) => {
    const state = withCustom({ goal: 'count', perDay }, [])
    state.customCounts = Object.fromEntries(
      Object.entries(counts).map(([d, n]) => [`2026-11-${String(d).padStart(2, '0')}`, n]),
    )
    return state
  }

  it('counts up and down, clearing a day at zero', () => {
    let state = counting(1, {})
    state = addCustomCount(addCustomCount(state, '2026-11-16', 1), '2026-11-16', 1)
    expect(state.customCounts).toEqual({ '2026-11-16': 2 })
    state = addCustomCount(addCustomCount(state, '2026-11-16', -1), '2026-11-16', -5)
    expect(state.customCounts).toEqual({})
  })

  it('grades days against the daily goal, shaded by the count', () => {
    const state = counting(4, { 16: 4, 17: 1, 19: 8 })
    const days = getCustomDays(state, at(16), at(20))
    expect(days.map((d) => [d.date.slice(8), d.status, d.level])).toEqual([
      ['16', 'hit', 3],
      ['17', 'partial', 1],
      ['18', 'missed', undefined],
      ['19', 'hit', 5],
      ['20', 'pending', undefined],
    ])
    expect(isCustomDoneToday(state, '2026-11-19')).toBe(true)
    expect(isCustomDoneToday(state, '2026-11-17')).toBe(false)
  })

  it('totals everything counted, with streaks of days on goal', () => {
    const stats = getCustomStats(counting(1, { 16: 3, 17: 2, 18: 1 }), 'all', at(18))
    expect(stats).toMatchObject({ totalCount: 6, todayCount: 1, totalDays: 3, currentStreak: 3 })
  })

  it('shades by how far past the goal', () => {
    expect([1, 2, 3, 4, 6, 8].map((n) => countLevel(n, 4))).toEqual([1, 2, 2, 3, 4, 5])
    expect([1, 2].map((n) => countLevel(n, 1))).toEqual([3, 5])
  })

  it('reads only whole positive counts, and keeps them through a backup', () => {
    expect(
      readCustomCounts({ '2026-11-16': 3, '2026-11-17': 0, '2026-11-18': 1.5, bad: 2 }),
    ).toEqual({
      '2026-11-16': 3,
    })
    const state = counting(5, { 16: 7 })
    const back = parseBackup(JSON.stringify(createBackup(state)))
    expect(back.customCounts).toEqual({ '2026-11-16': 7 })
    expect(back.settings.custom).toMatchObject({ goal: 'count', perDay: 5 })
  })
})
