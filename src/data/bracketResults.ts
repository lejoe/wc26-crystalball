/**
 * Real knockout results, keyed by matchId (73–104).
 * `hs` = score of the team in slot **a**, `as` = score of the team in slot **b**
 * (oriented to the bracket slots, not raw home/away). A real result supersedes
 * the user's path-based pick for that match in `resolveBracket`. Empty until the
 * knockout stage starts. Mirrors the group-stage real-over-prediction priority.
 *
 * `hs`/`as` hold the score after extra time (ET goals included). A knockout can't
 * end level, so for a shootout the 120' score is the (level) `hs`/`as` and `pens`
 * records the shootout, slot-oriented the same way (`pens.a` = slot a's shootout
 * score). Set `aet: true` when the match reached extra time (penalties imply it).
 * The advancing side is derived (see `resolveBracket`), never hand-picked.
 *   - Regulation: `{ hs: 1, as: 0 }`
 *   - Decided in ET: `{ hs: 3, as: 2, aet: true }`
 *   - Shootout: `{ hs: 2, as: 2, aet: true, pens: { a: 4, b: 3 } }`
 */
export type BracketResult = {
  hs: number
  as: number
  aet?: boolean
  pens?: { a: number; b: number }
}

export const BRACKET_RESULTS: Record<number, BracketResult> = {
  // R32 #73 — South Africa (A2, slot a) 0–1 Canada (B2, slot b)
  73: { hs: 0, as: 1 },
  // R32 #74 — Germany (E1, slot a) 1–1 Paraguay (T74/D3, slot b), Paraguay win 4–3 on pens
  74: { hs: 1, as: 1, aet: true, pens: { a: 3, b: 4 } },
  // R32 #75 — Netherlands (F1, slot a) 1–1 Morocco (C2, slot b), Morocco win 3–2 on pens
  75: { hs: 1, as: 1, aet: true, pens: { a: 2, b: 3 } },
  // R32 #76 — Brazil (C1, slot a) 2–1 Japan (F2, slot b)
  76: { hs: 2, as: 1 },
  // R32 #77 — France (I1, slot a) 3–0 Sweden (F3/T77, slot b)
  77: { hs: 3, as: 0 },
  // R32 #78 — Côte d'Ivoire (E2, slot a) 1–2 Norway (I2, slot b)
  78: { hs: 1, as: 2 },
  // R32 #79 — Mexico (A1, slot a) 2–0 Ecuador (E3/T79, slot b)
  79: { hs: 2, as: 0 },
  // R32 #80 — England (L1, slot a) 2–1 Congo DR (K3/T80, slot b)
  80: { hs: 2, as: 1 },
  // R32 #81 — United States (D1, slot a) 2–0 Bosnia and Herzegovina (B3/T81, slot b)
  81: { hs: 2, as: 0 },
  // R32 #82 — Belgium (G1, slot a) 3–2 Senegal (I3/T82, slot b) after extra time
  82: { hs: 3, as: 2, aet: true },
  // R32 #83 — Portugal (K2, slot a) 2–1 Croatia (L2, slot b)
  83: { hs: 2, as: 1 },
  // R32 #84 — Spain (H1, slot a) 3–0 Austria (J2, slot b)
  84: { hs: 3, as: 0 },
  // R32 #85 — Switzerland (B1, slot a) 2–0 Algeria (J3/T85, slot b)
  85: { hs: 2, as: 0 },
  // R32 #86 — Argentina (J1, slot a) 3–2 Cabo Verde (H2, slot b) after extra time
  86: { hs: 3, as: 2, aet: true },
  // R32 #87 — Colombia (K1, slot a) 1–0 Ghana (L3/T87, slot b)
  87: { hs: 1, as: 0 },
  // R32 #88 — Australia (D2, slot a) 1–1 Egypt (G2, slot b), Egypt win 4–2 on pens
  88: { hs: 1, as: 1, aet: true, pens: { a: 2, b: 4 } },
  // R16 #89 — Paraguay (W74, slot a) 0–1 France (W77, slot b)
  89: { hs: 0, as: 1 },
  // R16 #90 — Canada (W73, slot a) 0–3 Morocco (W75, slot b)
  90: { hs: 0, as: 3 },
  // R16 #91 — Brazil (W76, slot a) 1–2 Norway (W78, slot b) after extra time
  91: { hs: 1, as: 2, aet: true },
  // R16 #92 — Mexico (W79, slot a) 2–3 England (W80, slot b) after extra time
  92: { hs: 2, as: 3, aet: true },
  // R16 #93 — Portugal (W83, slot a) 0–1 Spain (W84, slot b)
  93: { hs: 0, as: 1 },
  // R16 #94 — United States (W81, slot a) 1–4 Belgium (W82, slot b)
  94: { hs: 1, as: 4 },
  // R16 #95 — Argentina (W86, slot a) 3–2 Egypt (W88, slot b)
  95: { hs: 3, as: 2 },
  // R16 #96 — Switzerland (W85, slot a) 0–0 Colombia (W87, slot b), Switzerland win 4–3 on pens
  96: { hs: 0, as: 0, aet: true, pens: { a: 4, b: 3 } },
  // QF #97 — France (W89, slot a) 2–0 Morocco (W90, slot b)
  97: { hs: 2, as: 0 },
}
