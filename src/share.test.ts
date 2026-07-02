import { describe, expect, it } from 'vitest'
import { decodeShare, encodeShare, hasAnyPicks, type OpenChecks } from './share'
import type { AppState } from './types'

const empty = (): AppState => ({ predictions: {}, predScores: {}, bracketPredictions: {} })

// Everything undecided — round-trip tests must not rot as real results land.
const ALL_OPEN: OpenChecks = {
  isGroupMatchOpen: () => true,
  isBracketMatchOpen: () => true,
}

describe('encodeShare', () => {
  it('encodes an empty state as just the version tag and separator', () => {
    expect(encodeShare(empty())).toBe('1:.')
  })

  it('encodes slots positionally, trimming trailing unset runs', () => {
    const state = empty()
    state.predictions['B:2'] = 'home' // slot 8 (A:0–5, B:0–2)
    expect(encodeShare(state)).toBe('1:--------h.')

    const bracketOnly = empty()
    bracketOnly.bracketPredictions[73] = 'a' // first bracket slot
    expect(encodeShare(bracketOnly)).toBe('1:.a')
  })

  it('encodes exact scores as s + two base36 digits', () => {
    const state = empty()
    state.predScores['A:0'] = { hs: 2, as: 10 }
    expect(encodeShare(state)).toBe('1:s2a.')
  })

  it('lets an exact score supersede an outcome on the same slot', () => {
    const state = empty()
    state.predictions['A:0'] = 'home'
    state.predScores['A:0'] = { hs: 1, as: 0 }
    expect(encodeShare(state)).toBe('1:s10.')
  })
})

describe('decodeShare round-trip', () => {
  it('recovers a mixed prediction set', () => {
    const state = empty()
    state.predictions['A:1'] = 'draw'
    state.predictions['L:5'] = 'away'
    state.predScores['C:3'] = { hs: 3, as: 1 }
    state.bracketPredictions[73] = 'a'
    state.bracketPredictions[104] = 'b'
    expect(decodeShare(encodeShare(state), ALL_OPEN)).toEqual(state)
  })

  it('recovers a full prediction set (all 72 group slots + 32 bracket slots)', () => {
    const state = empty()
    const letters = 'ABCDEFGHIJKL'
    for (const g of letters) {
      for (let i = 0; i < 6; i++) {
        if (i % 2 === 0) state.predScores[`${g}:${i}`] = { hs: i, as: 5 - i }
        else state.predictions[`${g}:${i}`] = (['home', 'draw', 'away'] as const)[i % 3]
      }
    }
    for (let id = 73; id <= 104; id++) state.bracketPredictions[id] = id % 2 ? 'a' : 'b'
    const payload = encodeShare(state)
    expect(payload.length).toBeLessThan(300)
    expect(decodeShare(payload, ALL_OPEN)).toEqual(state)
  })
})

describe('decodeShare validation', () => {
  it.each([
    ['garbage', 'nonsense'],
    ['wrong version', '2:h.'],
    ['missing separator', '1:hhh'],
    ['unknown group char', '1:x.'],
    ['truncated score', '1:s1.'],
    ['invalid score digit', '1:s1H.'],
    ['too many group slots', `1:${'h'.repeat(73)}.`],
    ['unknown bracket char', '1:.x'],
    ['too many bracket slots', `1:.${'a'.repeat(33)}`],
  ])('rejects %s', (_label, payload) => {
    expect(decodeShare(payload, ALL_OPEN)).toBeNull()
  })

  it('accepts an empty payload as an empty set', () => {
    const decoded = decodeShare('1:.', ALL_OPEN)
    expect(decoded).toEqual(empty())
    expect(hasAnyPicks(decoded!)).toBe(false)
  })
})

describe('decodeShare vs real results', () => {
  it('silently drops picks for decided matches, keeping open ones', () => {
    const state = empty()
    state.predictions['A:0'] = 'home'
    state.predScores['A:1'] = { hs: 2, as: 2 }
    state.bracketPredictions[73] = 'a'
    state.bracketPredictions[104] = 'b'
    const decoded = decodeShare(encodeShare(state), {
      isGroupMatchOpen: (g, i) => g === 'A' && i === 1,
      isBracketMatchOpen: (id) => id === 104,
    })
    expect(decoded).toEqual({
      predictions: {},
      predScores: { 'A:1': { hs: 2, as: 2 } },
      bracketPredictions: { 104: 'b' },
    })
  })

  it('drops decided matches with the default live-data checks', () => {
    // Group A fixture 0 and bracket match 73 have real results (they can only
    // ever accrue, so this assertion is stable as the tournament progresses).
    const state = empty()
    state.predictions['A:0'] = 'home'
    state.bracketPredictions[73] = 'a'
    const decoded = decodeShare(encodeShare(state))
    expect(decoded).toEqual(empty())
  })
})
