import { describe, expect, it } from 'vitest'
import {
  LOSER_FEED,
  THIRD_ADVANCE,
  WINNER_FEED,
  forwardChain,
  journeyTone,
  journeyTones,
  realThirds,
  teamJourney,
  tournamentRound,
} from './teamJourney'
import { MATCHES } from './data/bracket'
import { BRACKET_RESULTS, type BracketResult } from './data/bracketResults'
import { GROUPS, GROUP_LETTERS } from './data/groups'
import { groupRealComplete } from './standings'
import { resolveBracket } from './bracketResolve'

const REAL_VIEWS = resolveBracket({ predictions: {}, predScores: {}, bracketPredictions: {} })

describe('bracket feeds', () => {
  it('every match except the 3P play-off and Final feeds a winner slot', () => {
    for (const m of MATCHES) {
      if (m.round === '3P' || m.round === 'F') expect(WINNER_FEED[m.id]).toBeUndefined()
      else expect(WINNER_FEED[m.id]).toBeGreaterThan(m.id)
    }
  })

  it('only the semi-final losers drop into the third-place play-off', () => {
    expect(LOSER_FEED).toEqual({ 101: 103, 102: 103 })
  })

  it('forwardChain follows the winner path and clamps at the Final', () => {
    expect(forwardChain(76, 2)).toEqual([91, 99])
    expect(forwardChain(101, 5)).toEqual([104])
    expect(forwardChain(104, 3)).toEqual([])
  })
})

describe('tournamentRound', () => {
  it('is R32 with no knockout results', () => {
    expect(tournamentRound({})).toBe('R32')
  })

  it('advances once every match of a round has a result', () => {
    const allR32: Record<number, BracketResult> = {}
    for (const m of MATCHES) if (m.round === 'R32') allR32[m.id] = { hs: 1, as: 0 }
    expect(tournamentRound(allR32)).toBe('R16')
  })

  it('is F when everything is played', () => {
    const all: Record<number, BracketResult> = {}
    for (const m of MATCHES) all[m.id] = { hs: 1, as: 0 }
    expect(tournamentRound(all)).toBe('F')
  })
})

// Data-driven invariants: derived from whatever real results are committed, so
// they stay valid as the daily results agent adds matches.
describe('teamJourney (current real data)', () => {
  const finished = GROUP_LETTERS.filter(groupRealComplete)

  it('exists exactly for teams of real-complete groups', () => {
    for (const g of GROUP_LETTERS) {
      for (const team of GROUPS[g]) {
        const j = teamJourney(team, g)
        if (finished.includes(g)) {
          expect(j, `${team} (${g})`).not.toBeNull()
        } else {
          expect(j).toBeNull()
        }
      }
    }
  })

  it('4th-placed teams are out in the group phase with no bracket window', () => {
    for (const g of finished) {
      const fourth = GROUPS[g].map((t) => teamJourney(t, g)!).find((j) => j.rank === 4)!
      expect(fourth.status).toBe('group-out')
      expect(fourth.windowIds).toEqual([])
      expect(journeyTone(fourth)).toBe('out')
    }
  })

  it('3rd-placed teams split on the best-third cut once all groups are done', () => {
    if (!GROUP_LETTERS.every(groupRealComplete)) return
    for (const g of finished) {
      const third = GROUPS[g].map((t) => teamJourney(t, g)!).find((j) => j.rank === 3)!
      expect(third.thirdRank).not.toBeNull()
      if (third.thirdRank! <= THIRD_ADVANCE) {
        expect(third.status).not.toBe('group-out')
      } else {
        expect(third.status).toBe('group-out')
      }
    }
    expect(realThirds().length).toBe(12)
  })

  it('alive teams open their window on their pending match', () => {
    for (const g of finished) {
      for (const team of GROUPS[g]) {
        const j = teamJourney(team, g)!
        if (j.status !== 'alive' || j.currentId === null) continue
        expect(j.windowIds[0]).toBe(j.currentId)
        expect(BRACKET_RESULTS[j.currentId]).toBeUndefined()
      }
    }
  })

  it('window matches chain along the bracket feeds', () => {
    for (const g of finished) {
      for (const team of GROUPS[g]) {
        const j = teamJourney(team, g)!
        for (let i = 0; i + 1 < j.windowIds.length; i++) {
          const cur = j.windowIds[i]
          const next = j.windowIds[i + 1]
          expect([WINNER_FEED[cur], LOSER_FEED[cur]], `${team}: ${cur} → ${next}`).toContain(next)
        }
      }
    }
  })

  it('every decided knockout match yields one ko-out (or later) loser and an advancing winner', () => {
    for (const [idStr, r] of Object.entries(BRACKET_RESULTS)) {
      const id = Number(idStr)
      const view = REAL_VIEWS[id]
      const aWins = r.hs !== r.as ? r.hs > r.as : (r.pens?.a ?? 0) > (r.pens?.b ?? 0)
      const winner = aWins ? view.a.team : view.b.team
      const loser = aWins ? view.b.team : view.a.team
      if (!winner || !loser) continue
      const wg = GROUP_LETTERS.find((g) => GROUPS[g].includes(winner))!
      const lg = GROUP_LETTERS.find((g) => GROUPS[g].includes(loser))!
      const wj = teamJourney(winner, wg)!
      const lj = teamJourney(loser, lg)!
      expect(wj.played.find((p) => p.id === id)?.won).toBe(true)
      const lp = lj.played.find((p) => p.id === id)!
      expect(lp.won).toBe(false)
      expect(['ko-out', 'runner-up', 'third', 'fourth']).toContain(lj.status)
      // The loser's window starts with (or contains) the match it went out in,
      // unless it fell in the semis and the window anchors there.
      expect(lj.windowIds).toContain(lj.played.filter((p) => !p.won).pop()!.id)
    }
  })

  it('journeyTones covers all four teams of each finished group', () => {
    for (const g of finished) {
      const tones = journeyTones(g)!
      expect([...tones.keys()].sort()).toEqual([...GROUPS[g]].sort())
    }
    for (const g of GROUP_LETTERS.filter((x) => !finished.includes(x))) {
      expect(journeyTones(g)).toBeNull()
    }
  })
})
