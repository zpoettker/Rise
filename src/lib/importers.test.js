import { describe, expect, it } from 'vitest'
import {
  mergeWeights,
  mergeWorkouts,
  parseCsv,
  parseScaleCsv,
  parseScaleTime,
  parseStrongCsv,
  parseStrongDuration,
} from './importers'
import { createInitialState } from './logins'
import { setDayWorkouts } from './workouts'
import { fromRows, toRows } from './sync'

const SCALE = `Time,Weight,BMI,Body Fat,Fat-Free Body Weight
"11/28/2026, 12:46 PM",174.6lb,24.4,16.6%,145.5lb
"11/27/2026, 11:12 AM",176.7lb,24.7,--,--
"03/31/2026, 9:58 AM",177.2lb,24.8,17.1%,146.8lb
"03/31/2026, 9:58 AM",175.9lb,24.6,16.8%,146.2lb
"02/14/2026, 10:46 AM",--,23.3,--,--
`

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,RPE
2023-08-30 17:45:59,"Chest",30m,"Cable Crossover",1,13.5,10.0,0,0.0,
2023-08-30 17:45:59,"Chest",30m,"Cable Crossover",2,13.5,10.0,0,0.0,
2023-08-30 17:45:59,"Chest",30m,"Chest Dip",1,0,8.0,0,0.0,
2023-08-30 17:45:59,"Chest",30m,"Cable Crossover",1,18.0,12.0,0,0.0,
2023-09-02 18:16:34,"Back",19h 21m,"Pull Up",1,0,6.0,0,0.0,
2023-09-02 18:16:34,"Back",19h 21m,"Pull Up",2,0,5.0,0,0.0,
2024-08-21 16:08:43,"Afternoon Workout",28m,"Lat Pulldown (Cable)",1,105.0,12.0,0,0.0,9
2025-01-22 19:18:56,"Evening Workout",44m,"Running",1,0,0.0,1.0,720.0,
`

describe('parseCsv', () => {
  it('handles quoted cells with commas and doubled quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ])
  })
})

describe('scale import', () => {
  it('reads weigh-ins in kg, oldest first, one per minute, skipping blanks', () => {
    const list = parseScaleCsv(SCALE)
    expect(list.map((w) => w.at)).toEqual([
      '2026-03-31T09:58',
      '2026-11-27T11:12',
      '2026-11-28T12:46',
    ])
    expect(list[0].kg).toBeCloseTo(177.2 / 2.20462262, 2)
    expect(list[2].kg).toBeCloseTo(79.2, 1)
  })

  it('refuses a file without the right columns', () => {
    expect(() => parseScaleCsv('Date,Steps\n1,2')).toThrow(/scale export/)
  })

  it('reads times with the special spaces phones use, and other layouts', () => {
    const nb = '\u202f' // narrow no-break space before AM/PM (iOS exports)
    const text = `Time,Weight\n"11/28/2026, 12:46${nb}PM",174.6\u00a0lb\n"11/27/2026 9:05:10 am",80.1 kg\n2026-11-26 07:30:00,175.7lb\n`
    expect(parseScaleCsv(text).map((w) => [w.at, Math.round(w.kg * 10) / 10])).toEqual([
      ['2026-11-26T07:30', 79.7],
      ['2026-11-27T09:05', 80.1],
      ['2026-11-28T12:46', 79.2],
    ])
    expect(parseScaleTime('11/28/2026, 12:05 AM').getHours()).toBe(0)
    expect(parseScaleTime('02/30/2026, 9:00 AM')).toBeNull()
  })

  it('adds only weigh-ins Rise does not have', () => {
    const state = createInitialState()
    state.weights = [{ id: 'mine', at: '2026-11-28T12:46', kg: 79.2 }]
    const result = mergeWeights(state, parseScaleCsv(SCALE))
    expect(result).toMatchObject({ added: 2, skipped: 1 })
    expect(result.state.weights.map((w) => w.at)).toEqual([
      '2026-03-31T09:58',
      '2026-11-27T11:12',
      '2026-11-28T12:46',
    ])
  })
})

describe('Strong import', () => {
  it('reads durations', () => {
    expect(parseStrongDuration('1h 56m')).toBe(116)
    expect(parseStrongDuration('30m')).toBe(30)
    expect(parseStrongDuration('94h')).toBe(94 * 60)
    expect(parseStrongDuration('47s')).toBeCloseTo(0.78, 1)
  })

  it('groups sets into workouts with their exercises', () => {
    const [chest, back, lat, run] = parseStrongCsv(STRONG)
    expect(chest).toMatchObject({
      id: 'strong-2023-08-30T17:45',
      start: '2023-08-30T17:45',
      end: '2023-08-30T18:15',
      source: 'strong',
    })
    expect(chest.details.name).toBe('Chest')
    expect(chest.details.exercises.map((e) => [e.name, e.sets.length])).toEqual([
      ['Cable Crossover', 2],
      ['Chest Dip', 1],
      ['Cable Crossover', 1],
    ])
    // a timer left running (19h) becomes ~3 min a set (at least 20 min)
    expect(back.end).toBe('2023-09-02T18:36')
    expect(lat.details.exercises[0].sets[0]).toEqual({
      weight: 105,
      reps: 12,
      distance: 0,
      seconds: 0,
      rpe: 9,
    })
    expect(run.details.exercises[0].sets[0]).toMatchObject({ distance: 1, seconds: 720 })
  })

  it('refuses a file without the right columns', () => {
    expect(() => parseStrongCsv('Time,Weight\n1,2')).toThrow(/Strong export/)
  })

  it('never adds the same workout twice, or over one logged at the same time', () => {
    const state = createInitialState()
    state.workouts = [{ id: 'hand', start: '2024-08-21T16:08', end: '2024-08-21T16:40' }]
    const once = mergeWorkouts(state, parseStrongCsv(STRONG))
    expect(once).toMatchObject({ added: 3, skipped: 1 })
    const twice = mergeWorkouts(once.state, parseStrongCsv(STRONG))
    expect(twice).toMatchObject({ added: 0, skipped: 4 })
  })

  it('keeps the sets through syncing and editing the day', () => {
    const state = mergeWorkouts(createInitialState(), parseStrongCsv(STRONG)).state
    const back = fromRows(toRows(state))
    expect(back.workouts[0]).toEqual(state.workouts[0])
    const edited = setDayWorkouts(state, '2023-08-30', [
      { id: 'strong-2023-08-30T17:45', start: '17:30', end: '18:20' },
    ])
    const chest = edited.workouts.find((w) => w.id === 'strong-2023-08-30T17:45')
    expect(chest).toMatchObject({ start: '2023-08-30T17:30', source: 'strong' })
    expect(chest.details.name).toBe('Chest')
  })
})
