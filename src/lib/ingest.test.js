import { describe, expect, it } from 'vitest'
import { checkPayload, localStamp, planIngest, windowOf } from './ingest'

describe('localStamp', () => {
  it('keeps the local date and time as written (Shortcuts ISO 8601)', () => {
    expect(localStamp('2026-11-28T18:05:42-06:00')).toBe('2026-11-28T18:05')
    expect(localStamp('2026-11-28 07:31')).toBe('2026-11-28T07:31')
    expect(localStamp('Nov 28, 2026 at 6:00 PM')).toBeNull()
    expect(localStamp('2026-02-30T10:00')).toBeNull()
    expect(localStamp(null)).toBeNull()
  })
})

describe('checkPayload', () => {
  it('keeps valid workouts and weigh-ins and counts the rest', () => {
    const checked = checkPayload({
      workouts: [
        {
          start: '2026-11-28T18:00:00-06:00',
          end: '2026-11-28T19:02:10-06:00',
          name: ' Strength ',
        },
        { start: '2026-11-28T20:00', end: '2026-11-28T19:00' }, // ends before it starts
        { start: '2026-11-27T08:00', end: '2026-11-28T09:00' }, // left running: kept, trimmed to 1h
      ],
      weights: [
        { at: '2026-11-28T07:31:00-06:00', lb: 174.6 },
        { at: '2026-11-27T07:30', kg: 80.1 },
        { at: '2026-11-26T07:30', lb: 5 }, // not a real body weight
        { at: 'yesterday', kg: 80 },
      ],
    })
    expect(checked.workouts).toEqual([
      { start: '2026-11-27T08:00', end: '2026-11-27T09:00' },
      { start: '2026-11-28T18:00', end: '2026-11-28T19:02', name: 'Strength' },
    ])
    expect(checked.weights).toEqual([
      { at: '2026-11-28T07:31', kg: 79.2 },
      { at: '2026-11-27T07:30', kg: 80.1 },
    ])
    expect(checked.rejected).toBe(3)
  })

  it('refuses something that is not a payload', () => {
    expect(() => checkPayload(null)).toThrow()
    expect(() => checkPayload([])).toThrow()
    expect(() => checkPayload({ workouts: 'x' })).toThrow(/lists/)
    expect(() => checkPayload({ weights: Array(501).fill({}) })).toThrow(/at most/)
  })
})

describe('text lines (the Shortcut format)', () => {
  it('reads workouts and weigh-ins from lines, units and names included', () => {
    const checked = checkPayload({
      lines: [
        'workout,2026-12-08T18:00:00-06:00,2026-12-08T19:05:00-06:00,Traditional Strength Training',
        'weight,2026-12-08T07:31:00-06:00,174.6,lb',
        'weight,2026-12-07T07:30:00-06:00,80.1,kg',
        '',
        'workout,2026-12-07T18:00:00-06:00,2026-12-07T18:45:00-06:00,Run, easy',
        'something else',
      ].join('\n'),
    })
    expect(checked.workouts).toEqual([
      { start: '2026-12-07T18:00', end: '2026-12-07T18:45', name: 'Run, easy' },
      { start: '2026-12-08T18:00', end: '2026-12-08T19:05', name: 'Traditional Strength Training' },
    ])
    expect(checked.weights).toEqual([
      { at: '2026-12-08T07:31', kg: 79.2 },
      { at: '2026-12-07T07:30', kg: 80.1 },
    ])
    expect(checked.rejected).toBe(1)
  })

  it('merges pieces of one workout (several Active Energy samples) but not separate ones', () => {
    const checked = checkPayload({
      lines: [
        'workout,2026-12-08T18:00:00-06:00,2026-12-08T18:30:00-06:00,Strong',
        'workout,2026-12-08T18:30:00-06:00,2026-12-08T18:55:00-06:00,Strong',
        'workout,2026-12-08T19:02:00-06:00,2026-12-08T19:10:00-06:00,Strong', // 7 min gap
        'workout,2026-12-09T07:00:00-06:00,2026-12-09T07:45:00-06:00,Strong', // next morning
      ].join('\n'),
    })
    expect(checked.workouts).toEqual([
      { start: '2026-12-08T18:00', end: '2026-12-08T19:10', name: 'Strong' },
      { start: '2026-12-09T07:00', end: '2026-12-09T07:45', name: 'Strong' },
    ])
  })

  it('accepts "workouts," / "weights," and a value with its unit attached', () => {
    const checked = checkPayload({
      lines:
        'workouts,2026-12-08T18:00:00-06:00,2026-12-08T19:00:00-06:00\nweights,2026-12-08T07:31:00-06:00,174.6 lb,lb',
    })
    expect(checked.workouts).toEqual([{ start: '2026-12-08T18:00', end: '2026-12-08T19:00' }])
    expect(checked.weights).toEqual([{ at: '2026-12-08T07:31', kg: 79.2 }])
  })

  it('treats a weight with no unit as lb', () => {
    expect(checkPayload({ lines: 'weight,2026-12-08T07:31,174.6' }).weights).toEqual([
      { at: '2026-12-08T07:31', kg: 79.2 },
    ])
  })
})

describe('planIngest', () => {
  const checked = checkPayload({
    workouts: [
      { start: '2026-11-28T18:02', end: '2026-11-28T19:00' }, // same as the Strong import at 18:00
      { start: '2026-11-29T09:00', end: '2026-11-29T09:40', name: 'Run' },
      { start: '2026-11-29T09:03', end: '2026-11-29T09:40' }, // repeat inside the payload
    ],
    weights: [
      { at: '2026-11-28T07:31', lb: 174.6 },
      { at: '2026-11-29T07:30', lb: 174.2 },
      { at: '2026-11-29T07:30', lb: 174.2 },
    ],
  })

  it('skips what is already there and repeats within the payload', () => {
    const plan = planIngest(checked, {
      workouts: [{ started_at: '2026-11-28T18:00:00' }],
      weights: [{ at: '2026-11-28T07:31:00' }],
    })
    expect(plan.workouts).toEqual([
      {
        id: 'health-2026-11-29T09:00',
        started_at: '2026-11-29T09:00',
        ended_at: '2026-11-29T09:40',
        source: 'health',
        external_id: 'health-2026-11-29T09:00',
        details: { name: 'Run' },
      },
    ])
    expect(plan.weights).toEqual([
      { id: 'health-2026-11-29T07:30', at: '2026-11-29T07:30', kg: 79.02 },
    ])
  })

  it('loads existing rows only around the times sent', () => {
    expect(windowOf(checked)).toEqual({ from: '2026-11-27T07:31', to: '2026-11-30T09:40' })
    expect(windowOf({ workouts: [], weights: [] })).toBeNull()
  })
})
