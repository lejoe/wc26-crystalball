import { Fragment, useEffect, useMemo } from 'react'
import { flagOf } from '../data/groups'
import { MATCH_BY_ID } from '../data/bracket'
import { resolveBracket } from '../bracketResolve'
import { gdOf, pointsOf } from '../standings'
import { useStore } from '../store'
import { useNow } from '../utils/datetime'
import {
  ROUND_LABEL,
  THIRD_ADVANCE,
  journeyTone,
  realGroupRows,
  realThirds,
  teamJourney,
  thirdOutcome,
  type Journey,
} from '../teamJourney'
import { MatchCard } from './Bracket'
import type { GroupLetter } from '../types'

const ORDINAL = ['', 'Winners', 'Runners-up', 'Finished 3rd', 'Finished 4th']

function chipLabel(j: Journey): string {
  switch (j.status) {
    case 'alive': {
      const round = j.currentId !== null ? MATCH_BY_ID[j.currentId].round : null
      if (!round) return 'Through'
      return round === 'F' ? 'In the Final' : `Through to the ${ROUND_LABEL[round]}`
    }
    case 'champion':
      return 'World Champions'
    case 'runner-up':
      return 'Runners-up'
    case 'third':
      return 'Third place'
    case 'fourth':
      return 'Fourth place'
    case 'ko-out':
      return `Eliminated — ${ROUND_LABEL[j.elimRound ?? 'R32']}`
    case 'third-race':
      return 'In the balance — best-third race'
    case 'group-out':
      return 'Out — Group stage'
  }
}

/** Group-recap subline under the header, e.g. "Winners of Group C". */
function recapLine(j: Journey): string {
  const place = ORDINAL[j.rank] ?? `Finished ${j.rank}th`
  const inGroup = j.rank <= 2 ? `of Group ${j.group}` : `in Group ${j.group}`
  if (j.rank === 3 && j.thirdRank !== null) {
    if (j.status === 'third-race') return `${place} ${inGroup} — waiting on the best-third race`
    return j.thirdRank <= THIRD_ADVANCE
      ? `${place} ${inGroup} — through as a best third`
      : `${place} ${inGroup} — missed the best-third cut`
  }
  return `${place} ${inGroup}`
}

const fmtGd = (gd: number) => (gd > 0 ? `+${gd}` : `${gd}`)

/** The final group table, real results, with the journey's team highlighted. */
function FinalGroupTable({ j }: { j: Journey }) {
  const rows = realGroupRows(j.group)
  const third = thirdOutcome(j.group)
  const statusOf = (pos: number) => (pos <= 2 ? 'through' : pos === 3 ? third : 'out')
  return (
    <table className="standings">
      <thead>
        <tr>
          <th className="qcol" aria-hidden="true"></th>
          <th className="team-col">Team</th>
          <th>P</th>
          <th>W</th>
          <th>D</th>
          <th>L</th>
          <th>GF</th>
          <th>GA</th>
          <th>GD</th>
          <th>Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const s = r.standing
          return (
            <tr key={s.team} className={`q-${statusOf(r.position)}${s.team === j.team ? ' row-focus' : ''}`}>
              <td className="qcol" aria-hidden="true"></td>
              <td className="team-col">
                <div className="team-cell">
                  <span className="flag">{flagOf(s.team)}</span>
                  <span className="name" title={s.team}>{s.team}</span>
                </div>
              </td>
              <td className="derived">{s.played}</td>
              <td className="derived">{s.won}</td>
              <td className="derived">{s.drawn}</td>
              <td className="derived">{s.lost}</td>
              <td className="derived">{s.goalsFor}</td>
              <td className="derived">{s.goalsAgainst}</td>
              <td className="derived">{fmtGd(gdOf(s))}</td>
              <td className="pts">{pointsOf(s)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Best-third ranking with the cut line, for 3rds out of (or still in) the race. */
function ThirdRaceTable({ focus }: { focus: string }) {
  const rows = realThirds()
  return (
    <table className="standings third-standings">
      <thead>
        <tr>
          <th className="qcol" aria-hidden="true"></th>
          <th className="team-col">Group · 3rd place</th>
          <th>P</th>
          <th>GF</th>
          <th>GA</th>
          <th>GD</th>
          <th>Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const s = r.standing
          return (
            <Fragment key={r.group}>
              <tr
                className={`q-${r.rank <= THIRD_ADVANCE ? 'through' : 'out'}${s.team === focus ? ' row-focus' : ''}`}
              >
                <td className="qcol" aria-hidden="true"></td>
                <td className="team-col">
                  <div className="team-cell">
                    <span className="third-grp">{r.group}</span>
                    <span className="flag">{flagOf(s.team)}</span>
                    <span className="name" title={s.team}>{s.team}</span>
                  </div>
                </td>
                <td className="derived">{s.played}</td>
                <td className="derived">{s.goalsFor}</td>
                <td className="derived">{s.goalsAgainst}</td>
                <td className="derived">{fmtGd(gdOf(s))}</td>
                <td className="pts">{pointsOf(s)}</td>
              </tr>
              {r.rank === THIRD_ADVANCE && rows.length > THIRD_ADVANCE && (
                <tr className="cut-row" aria-hidden="true">
                  <td colSpan={7}>
                    <div className="cut-line">Top 8 advance</div>
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * A team's tournament journey once its group is finished: final group recap on
 * top, knockout results so far, and a stage-aware mini-bracket of what's next.
 * The mini-bracket shares the main bracket's cards, so kickoffs, candidate
 * popovers, and click-to-predict behave identically.
 */
export function JourneyModal({
  team,
  group,
  onClose,
}: {
  team: string
  group: GroupLetter
  onClose: () => void
}) {
  const state = useStore()
  const now = useNow()
  const views = useMemo(
    () => resolveBracket(state),
    [state.predictions, state.predScores, state.bracketPredictions],
  )
  const j = teamJourney(team, group)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!j) return null

  // Knockout results already visible as a window card don't get a recap line.
  const recapKo = j.played.filter((p) => !j.windowIds.includes(p.id))
  const showThirdRace = j.status === 'third-race' || (j.status === 'group-out' && j.rank === 3)

  return (
    <div className="an2-overlay" onClick={onClose} role="presentation">
      <div
        className="an2-modal an2-modal--journey"
        role="dialog"
        aria-modal="true"
        aria-label={`${team} tournament journey`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="an2-head">
          <span className="flag">{flagOf(team)}</span>
          <span className="an2-team">{team}</span>
          <span className={`an2-tone-chip tone-${journeyTone(j)}`}>{chipLabel(j)}</span>
          <button type="button" className="an2-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="an2-body jr-body">
          <section>
            <div className="jr-sec-title">Group stage — finished</div>
            <div className="jr-recap">{recapLine(j)}</div>
            <FinalGroupTable j={j} />
          </section>

          {showThirdRace && (
            <section>
              <div className="jr-sec-title">Best third-placed teams</div>
              <ThirdRaceTable focus={team} />
            </section>
          )}

          {recapKo.length > 0 && (
            <section>
              <div className="jr-sec-title">Knockout path</div>
              <div className="jr-ko-list">
                {recapKo.map((p) => (
                  <div className={`jr-ko ${p.won ? 'won' : 'lost'}`} key={p.id}>
                    <span className="jr-ko-round">{p.round}</span>
                    <span className="jr-ko-res">{p.won ? 'Won' : 'Lost'}</span>
                    <span className="jr-ko-score">
                      {p.goalsFor}–{p.goalsAgainst}
                      {p.pensFor !== undefined ? ` (${p.pensFor}–${p.pensAgainst} pens)` : p.aet ? ' a.e.t.' : ''}
                    </span>
                    {p.opponent && (
                      <span className="jr-ko-opp">
                        vs <span className="flag">{flagOf(p.opponent)}</span> {p.opponent}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {j.windowIds.length > 0 && (
            <section>
              <div className="jr-sec-title">
                {j.status === 'alive' ? 'The road ahead' : 'Where the bracket went'}
              </div>
              <div className="jr-bracket">
                {j.windowIds.map((id) => (
                  <div className="jr-step" key={id}>
                    <div className="jr-step-label">{ROUND_LABEL[MATCH_BY_ID[id].round]}</div>
                    <MatchCard matchView={views[id]} popSide="bottom" now={now} focusTeam={team} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
