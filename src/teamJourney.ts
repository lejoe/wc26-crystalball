import { MATCHES, MATCH_BY_ID } from './data/bracket'
import { BRACKET_RESULTS, type BracketResult } from './data/bracketResults'
import { GROUPS, GROUP_LETTERS } from './data/groups'
import { effectiveH2H } from './h2h'
import { resolveBracket, type MatchView } from './bracketResolve'
import {
  groupRealComplete,
  groupStandings,
  rankGroup,
  rankThirdPlace,
  type RankedRow,
  type ThirdPlaceRow,
} from './standings'
import type { GroupLetter, Round, Side, StatusTone } from './types'

/** Best thirds that advance to the Round of 32. */
export const THIRD_ADVANCE = 8

export const ROUND_LABEL: Record<Round, string> = {
  R32: 'Round of 32',
  R16: 'Round of 16',
  QF: 'Quarter-finals',
  SF: 'Semi-finals',
  '3P': 'Third-place play-off',
  F: 'Final',
}

const ROUND_ORDER: Round[] = ['R32', 'R16', 'QF', 'SF', '3P', 'F']

/** matchId → the match its winner advances to (the Final feeds nothing). */
export const WINNER_FEED: Record<number, number> = {}
/** matchId → the match its loser drops into (semi-finals → third-place play-off). */
export const LOSER_FEED: Record<number, number> = {}
for (const m of MATCHES) {
  for (const src of [m.a, m.b]) {
    if (src.kind === 'winner') WINNER_FEED[src.match] = m.id
    else if (src.kind === 'loser') LOSER_FEED[src.match] = m.id
  }
}

/** Up to `count` matches downstream of `matchId` along the winner's path. */
export function forwardChain(matchId: number, count: number): number[] {
  const out: number[] = []
  let id = matchId
  while (out.length < count) {
    const next = WINNER_FEED[id]
    if (next === undefined) break
    out.push(next)
    id = next
  }
  return out
}

/** The earliest knockout round with a match still to be played (real results). */
export function tournamentRound(results: Record<number, BracketResult> = BRACKET_RESULTS): Round {
  for (const round of ROUND_ORDER) {
    if (MATCHES.some((m) => m.round === round && !(m.id in results))) return round
  }
  return 'F'
}

// Everything below is derived from REAL results only (no predictions), so it is
// computed once per page load: the resolved bracket, final group rankings, and
// the best-third ranking.
const REAL = (() => {
  const views = resolveBracket({ predictions: {}, predScores: {}, bracketPredictions: {} })
  const h2h = effectiveH2H({}, {})
  const groups = {} as Record<GroupLetter, ReturnType<typeof groupStandings>>
  const ranked = {} as Record<GroupLetter, RankedRow[]>
  for (const g of GROUP_LETTERS) {
    groups[g] = groupStandings(g, {})
    ranked[g] = rankGroup(groups[g], h2h)
  }
  const thirds = rankThirdPlace(groups, h2h)
  const allComplete = GROUP_LETTERS.every(groupRealComplete)
  return { views, ranked, thirds, allComplete }
})()

/** Final real-results ranking of a group (positions 1–4). */
export function realGroupRows(group: GroupLetter): RankedRow[] {
  return REAL.ranked[group]
}

/** Real-results best-third ranking across all groups with a determinable 3rd. */
export function realThirds(): ThirdPlaceRow[] {
  return REAL.thirds
}

/** Group-outcome tone of a group's 3rd-placed team: qualified, racing, or out. */
export function thirdOutcome(group: GroupLetter): 'through' | 'balance' | 'out' {
  if (!REAL.allComplete) return 'balance'
  const row = REAL.thirds.find((t) => t.group === group)
  return row && row.rank <= THIRD_ADVANCE ? 'through' : 'out'
}

function sideOf(view: MatchView | undefined, team: string): Side | null {
  if (!view) return null
  if (view.a.team === team) return 'a'
  if (view.b.team === team) return 'b'
  return null
}

/** One completed knockout match, oriented to the journey's team. */
export type PlayedKo = {
  id: number
  round: Round
  opponent: string | null
  goalsFor: number
  goalsAgainst: number
  pensFor?: number
  pensAgainst?: number
  aet: boolean
  won: boolean
}

export type JourneyStatus =
  | 'alive' // in the bracket with a match still to play
  | 'group-out' // eliminated in the group phase (4th, or a 3rd below the cut)
  | 'third-race' // finished 3rd, best-third qualification still undecided
  | 'ko-out' // eliminated in the knockouts
  | 'champion'
  | 'runner-up'
  | 'third' // won the third-place play-off
  | 'fourth' // lost the third-place play-off

export type Journey = {
  team: string
  group: GroupLetter
  /** Final real group position (1–4). */
  rank: number
  /** Real best-third rank, only for teams that finished 3rd. */
  thirdRank: number | null
  status: JourneyStatus
  /** Completed knockout matches, in bracket order. */
  played: PlayedKo[]
  /** The pending knockout match the team is in, if any. */
  currentId: number | null
  /** Matches to show as the stage-aware mini-bracket, in bracket order. */
  windowIds: number[]
  /** Round of the knockout defeat, for ko-out teams. */
  elimRound: Round | null
}

function playedKo(id: number, side: Side, result: BracketResult): PlayedKo {
  const gf = side === 'a' ? result.hs : result.as
  const ga = side === 'a' ? result.as : result.hs
  const pf = result.pens ? (side === 'a' ? result.pens.a : result.pens.b) : undefined
  const pa = result.pens ? (side === 'a' ? result.pens.b : result.pens.a) : undefined
  const won = gf !== ga ? gf > ga : pf !== undefined && pa !== undefined && pf > pa
  const view = REAL.views[id]
  const other = side === 'a' ? view.b : view.a
  return {
    id,
    round: MATCH_BY_ID[id].round,
    opponent: other.team,
    goalsFor: gf,
    goalsAgainst: ga,
    pensFor: pf,
    pensAgainst: pa,
    aet: !!result.aet,
    won,
  }
}

/**
 * A team's tournament journey once its group is finished: final group placement,
 * knockout path so far, and the stage-aware window of matches to show next.
 * Real results only — the caller renders the window from prediction-aware views.
 *
 * Window rules: an alive team at the Round of 32 sees its match + 2 rounds; from
 * the Round of 16 on, its match + 1. An eliminated team sees the round it went
 * out in + where its conqueror goes next (+2 while the tournament is still at
 * the Round of 32). A semi-final loser's next match is the third-place play-off.
 *
 * Returns null while the group still has unplayed matches.
 */
export function teamJourney(team: string, group: GroupLetter): Journey | null {
  if (!groupRealComplete(group)) return null
  const row = REAL.ranked[group].find((r) => r.standing.team === team)
  if (!row) return null
  const rank = row.position
  const thirdRank = rank === 3 ? (REAL.thirds.find((t) => t.group === group)?.rank ?? null) : null

  const base = { team, group, rank, thirdRank, played: [] as PlayedKo[], currentId: null, elimRound: null }

  if (rank === 3 && !REAL.allComplete) {
    return { ...base, status: 'third-race', windowIds: [] }
  }
  const qualified = rank <= 2 || (rank === 3 && thirdRank !== null && thirdRank <= THIRD_ADVANCE)
  if (!qualified) {
    return { ...base, status: 'group-out', windowIds: [] }
  }

  // Walk the team's real knockout path: its matches appear in the real-only
  // resolved bracket exactly as far as results carry it, plus the pending match
  // it has already been fed into (including a semi-final loser's play-off).
  const played: PlayedKo[] = []
  let currentId: number | null = null
  let elim: { id: number; round: Round } | null = null
  for (const m of MATCHES) {
    const side = sideOf(REAL.views[m.id], team)
    if (!side) continue
    const result = BRACKET_RESULTS[m.id]
    if (!result) {
      currentId = m.id
      break
    }
    const p = playedKo(m.id, side, result)
    played.push(p)
    if (!p.won) elim = { id: m.id, round: m.round }
  }

  if (elim) {
    if (elim.round === 'F') {
      return { ...base, played, status: 'runner-up', windowIds: [elim.id], elimRound: 'F' }
    }
    if (elim.round === '3P') {
      const sf = played.find((p) => p.round === 'SF')
      return { ...base, played, status: 'fourth', windowIds: sf ? [sf.id, elim.id] : [elim.id], elimRound: 'SF' }
    }
    if (elim.round === 'SF') {
      // Still has (or already played) the third-place play-off.
      const bronze = played.find((p) => p.round === '3P')
      const playoff = LOSER_FEED[elim.id]
      return {
        ...base,
        played,
        currentId: bronze ? null : currentId,
        status: bronze ? 'third' : 'ko-out',
        windowIds: playoff !== undefined ? [elim.id, playoff] : [elim.id],
        elimRound: 'SF',
      }
    }
    const extra = tournamentRound() === 'R32' ? 2 : 1
    return { ...base, played, status: 'ko-out', windowIds: [elim.id, ...forwardChain(elim.id, extra)], elimRound: elim.round }
  }

  const last = played[played.length - 1]
  if (last?.round === 'F' && last.won) {
    return { ...base, played, status: 'champion', windowIds: [last.id] }
  }

  // Alive. A qualified team whose entry slot is not resolvable (a genuine
  // unbroken tie in the final table) has no window — just the group recap.
  if (currentId === null) return { ...base, played, status: 'alive', windowIds: [] }
  const extra = MATCH_BY_ID[currentId].round === 'R32' ? 2 : 1
  return {
    ...base,
    played,
    currentId,
    status: 'alive',
    windowIds: [currentId, ...forwardChain(currentId, extra)],
  }
}

/** Row-affordance tone for a finished-group team: alive, racing, or done. */
export function journeyTone(j: Journey): StatusTone {
  switch (j.status) {
    case 'alive':
    case 'champion':
      return 'through'
    case 'third-race':
      return 'in-balance'
    default:
      return 'out'
  }
}

/**
 * Per-team journey tones for a finished group, or null while it is still
 * playing. Groups in the pre-round-3 analysis window keep the scenario modal;
 * this map takes over from the moment the last group match is scored.
 */
export function journeyTones(group: GroupLetter): Map<string, StatusTone> | null {
  if (!groupRealComplete(group)) return null
  const out = new Map<string, StatusTone>()
  for (const team of GROUPS[group]) {
    const j = teamJourney(team, group)
    if (j) out.set(team, journeyTone(j))
  }
  return out
}
