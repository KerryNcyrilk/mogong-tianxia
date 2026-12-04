import { alive, effectiveRange, manhattan, reachable, type BoardState, type BoardUnit } from "./board.ts"
import { cellKey, GRID_COLS, GRID_ROWS, inBounds } from "./grid.ts"

/**
 * Phase 2 敵將預兆。
 *
 * 現庫沒有「重劈／火雨」這種獨立大招，敵方編制的 general 也是 null，不會放技能。
 * 敵將下一擊就是 `autoCommands` 的貪婪普攻：射程內打血量最低的我軍，否則朝最近的我軍走一格。
 * 這裡只把那一擊的可及格（最多 4 格）提前標出來：
 * - 已經在射程內：本回合敵方階段就會打，預兆 1 回合；
 * - 還要走 1 步才進射程：兩回合內可及；
 * - 還要走 2 步：三回合內可及；
 * - 更遠就不標，避免把整張棋盤塗紅。
 * 預兆不改傷害、不改 AI、不新增打斷規則。要讓敵將停手，仍只能擊破或用既有的疑兵混亂。
 */
export interface TelegraphCell {
  x: number
  y: number
}

export interface BossTelegraph {
  commanderId: string
  cells: TelegraphCell[]
  rounds: 1 | 2 | 3
  label: string
}

const LABEL: Record<1 | 2 | 3, string> = {
  1: "敵將預兆：本回合可及",
  2: "敵將預兆：兩回合內可及",
  3: "敵將預兆：三回合內可及",
}

function commanderOf(state: BoardState): BoardUnit | null {
  if (!state.bossId) return null
  const boss = state.units.find((unit) => unit.id === state.bossId && unit.hp > 0 && unit.side === "defender")
  if (!boss || (boss.confused ?? 0) > 0) return null
  return boss
}

function strikeCandidates(state: BoardState, boss: BoardUnit): BoardUnit[] {
  const range = effectiveRange(state, boss)
  return alive(state.units, "attacker")
    .filter((unit) => manhattan(boss, unit) <= range)
    .sort((a, b) => (a.hp !== b.hp ? a.hp - b.hp : a.id < b.id ? -1 : 1))
}

function pushCell(cells: TelegraphCell[], cell: TelegraphCell): void {
  if (cells.length >= 4) return
  if (!inBounds(cell.x, cell.y)) return
  if (cells.some((item) => item.x === cell.x && item.y === cell.y)) return
  cells.push({ x: cell.x, y: cell.y })
}

function nearestAttacker(boss: BoardUnit, foes: readonly BoardUnit[]): BoardUnit | null {
  let best: BoardUnit | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const foe of foes) {
    const dist = manhattan(boss, foe)
    if (dist < bestDist || (dist === bestDist && best && foe.id < best.id)) {
      best = foe
      bestDist = dist
    }
  }
  return best
}

/** 與 autoCommands 相同：在可走格裡挑離最近敵人更近的一格。 */
function greedyStep(state: BoardState, boss: BoardUnit): TelegraphCell | null {
  const foes = alive(state.units, "attacker")
  const target = nearestAttacker(boss, foes)
  if (!target) return null
  const reach = reachable(state, boss.id)
  let best: TelegraphCell | null = null
  let bestDist = manhattan(boss, target)
  for (const [key, steps] of reach) {
    if (steps === 0) continue
    const [x, y] = key.split(",").map(Number)
    if (x == null || y == null) continue
    const dist = manhattan({ x, y }, target)
    if (dist < bestDist) {
      bestDist = dist
      best = { x, y }
    }
  }
  return best
}

function withPosition(state: BoardState, id: string, cell: TelegraphCell): BoardState {
  return {
    ...state,
    units: state.units.map((unit) => (unit.id === id ? { ...unit, x: cell.x, y: cell.y } : unit)),
  }
}

function fillDanger(cells: TelegraphCell[], state: BoardState, boss: BoardUnit, prefer: BoardUnit | null): void {
  if (prefer) pushCell(cells, { x: prefer.x, y: prefer.y })
  for (const foe of strikeCandidates(state, boss)) pushCell(cells, { x: foe.x, y: foe.y })
  const range = effectiveRange(state, boss)
  const rest: TelegraphCell[] = []
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (manhattan(boss, { x, y }) > range || manhattan(boss, { x, y }) === 0) continue
      rest.push({ x, y })
    }
  }
  rest.sort((a, b) => {
    const da = prefer ? manhattan(a, prefer) : manhattan(a, boss)
    const db = prefer ? manhattan(b, prefer) : manhattan(b, boss)
    return da - db || a.y - b.y || a.x - b.x
  })
  for (const cell of rest) pushCell(cells, cell)
}

export function bossTelegraph(state: BoardState): BossTelegraph | null {
  const boss = commanderOf(state)
  if (!boss) return null
  const now = strikeCandidates(state, boss)
  if (now.length > 0) {
    const cells: TelegraphCell[] = []
    fillDanger(cells, state, boss, now[0] ?? null)
    return { commanderId: boss.id, cells, rounds: 1, label: LABEL[1] }
  }

  let sim = state
  let actor = boss
  const approach: TelegraphCell[] = []
  for (let step = 1; step <= 2; step += 1) {
    const move = greedyStep(sim, actor)
    if (!move) break
    approach.push(move)
    sim = withPosition(sim, actor.id, move)
    const moved = sim.units.find((unit) => unit.id === actor.id)
    if (!moved) break
    actor = moved
    const threats = strikeCandidates(sim, actor)
    if (threats.length > 0) {
      const rounds = (step + 1) as 2 | 3
      const cells: TelegraphCell[] = []
      const arrival = approach[approach.length - 1]
      if (arrival) pushCell(cells, arrival)
      fillDanger(cells, sim, actor, threats[0] ?? null)
      for (const cell of approach) pushCell(cells, cell)
      return { commanderId: boss.id, cells, rounds, label: LABEL[rounds] }
    }
  }
  return null
}

/** 給測試確認預兆格沒有重複、也沒有用工程 id 當文案。 */
export function telegraphCellKey(cell: TelegraphCell): string {
  return cellKey(cell.x, cell.y)
}
