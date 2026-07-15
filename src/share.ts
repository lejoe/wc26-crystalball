import { FIXTURES, resultKey } from './data/fixtures'
import { MATCHES } from './data/bracket'
import { BRACKET_RESULTS } from './data/bracketResults'
import { GROUP_LETTERS } from './data/groups'
import type { AppState, GroupLetter, Outcome, PredScore, Side } from './types'

/**
 * Shareable-link codec (issue #36). Predictions are encoded positionally
 * against the canonical order — groups A–L × their fixtures, then the 32
 * knockout matches in MATCHES order — so keys are never stored, only one
 * value per slot:
 *   group slot:   `-` unset · `h`/`d`/`a` outcome · `s` + hs + as (base36 digits)
 *   bracket slot: `-` unset · `a`/`b`
 * Payload = `1:` version tag + group slots + `.` + bracket slots, with the
 * trailing unset run of each section trimmed. Every character is in the
 * base64url alphabet (plus the `.` separator), so the token is hash-fragment
 * safe as-is: `#p=1:…`. A full set stays under ~260 characters.
 */

const VERSION_TAG = '1:'
const MAX_SCORE = 35 // largest single base36 digit

const OUTCOME_TO_CHAR: Record<Outcome, string> = { home: 'h', draw: 'd', away: 'a' }
const CHAR_TO_OUTCOME: Record<string, Outcome> = { h: 'home', d: 'draw', a: 'away' }

/** Canonical group-slot order: A–L, each group's fixtures by index. */
const GROUP_SLOTS: [GroupLetter, number][] = GROUP_LETTERS.flatMap((g) =>
  FIXTURES[g].map((_, i) => [g, i] as [GroupLetter, number]),
)

const trimTail = (slots: string) => slots.replace(/-+$/, '')

export function encodeShare(state: AppState): string {
  let groups = ''
  for (const [g, i] of GROUP_SLOTS) {
    const key = resultKey(g, i)
    const score = state.predScores[key]
    const outcome = state.predictions[key]
    if (score && score.hs >= 0 && score.hs <= MAX_SCORE && score.as >= 0 && score.as <= MAX_SCORE) {
      groups += 's' + score.hs.toString(36) + score.as.toString(36)
    } else if (outcome) {
      groups += OUTCOME_TO_CHAR[outcome]
    } else {
      groups += '-'
    }
  }
  let bracket = ''
  for (const m of MATCHES) bracket += state.bracketPredictions[m.id] ?? '-'
  return VERSION_TAG + trimTail(groups) + '.' + trimTail(bracket)
}

/**
 * Injectable "is this match still undecided?" checks. Real results always win:
 * decode silently drops any pick for a match already decided. Defaults read the
 * live data; tests pass their own predicates so they don't rot as results land.
 */
export type OpenChecks = {
  isGroupMatchOpen?: (group: GroupLetter, index: number) => boolean
  isBracketMatchOpen?: (matchId: number) => boolean
}

const defaultGroupOpen = (g: GroupLetter, i: number) => {
  const f = FIXTURES[g][i]
  return f.hs === null || f.as === null
}
const defaultBracketOpen = (id: number) => !(id in BRACKET_RESULTS)

const parseBase36Digit = (c: string | undefined): number | null =>
  c !== undefined && /^[0-9a-z]$/.test(c) ? parseInt(c, 36) : null

/** Decode a payload back into picks, or null if malformed / wrong version. */
export function decodeShare(payload: string, open: OpenChecks = {}): AppState | null {
  const isGroupOpen = open.isGroupMatchOpen ?? defaultGroupOpen
  const isBracketOpen = open.isBracketMatchOpen ?? defaultBracketOpen

  if (!payload.startsWith(VERSION_TAG)) return null
  const body = payload.slice(VERSION_TAG.length)
  const dot = body.indexOf('.')
  if (dot === -1) return null
  const groupTok = body.slice(0, dot)
  const bracketTok = body.slice(dot + 1)

  const predictions: Record<string, Outcome> = {}
  const predScores: Record<string, PredScore> = {}
  let slot = 0
  for (let i = 0; i < groupTok.length; slot++) {
    if (slot >= GROUP_SLOTS.length) return null
    const [g, index] = GROUP_SLOTS[slot]
    const c = groupTok[i]
    if (c === '-') {
      i += 1
    } else if (c in CHAR_TO_OUTCOME) {
      if (isGroupOpen(g, index)) predictions[resultKey(g, index)] = CHAR_TO_OUTCOME[c]
      i += 1
    } else if (c === 's') {
      const hs = parseBase36Digit(groupTok[i + 1])
      const as = parseBase36Digit(groupTok[i + 2])
      if (hs === null || as === null) return null
      if (isGroupOpen(g, index)) predScores[resultKey(g, index)] = { hs, as }
      i += 3
    } else {
      return null
    }
  }

  const bracketPredictions: Record<number, Side> = {}
  if (bracketTok.length > MATCHES.length) return null
  for (let i = 0; i < bracketTok.length; i++) {
    const c = bracketTok[i]
    if (c === '-') continue
    if (c !== 'a' && c !== 'b') return null
    const id = MATCHES[i].id
    if (isBracketOpen(id)) bracketPredictions[id] = c
  }

  return { predictions, predScores, bracketPredictions }
}

export function hasAnyPicks(s: AppState): boolean {
  return (
    Object.keys(s.predictions).length > 0 ||
    Object.keys(s.predScores).length > 0 ||
    Object.keys(s.bracketPredictions).length > 0
  )
}

export function buildShareUrl(state: AppState): string {
  return `${location.origin}${location.pathname}#p=${encodeShare(state)}`
}

/**
 * Read a `#p=` payload from the current URL and strip it immediately (so a
 * refresh doesn't re-import). Returns the decoded picks, or null when there is
 * no payload, it is malformed, or every pick was overtaken by real results.
 */
export function consumeSharedLink(): AppState | null {
  const m = /^#p=(.+)$/.exec(location.hash)
  if (!m) return null
  history.replaceState(null, '', location.pathname + location.search)
  const decoded = decodeShare(m[1])
  return decoded && hasAnyPicks(decoded) ? decoded : null
}
