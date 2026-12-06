// Logika murni Blocade di papan 9x9. Dua varian gol:
// - "center": balapan ke sel tengah (mahkota), 2 atau 4 pemain.
// - "cross": balapan menyeberang ke sisi lawan (gaya Quoridor), 2 pemain.
// Giliran pemain: gerakkan pion 1 langkah ATAU pasang 1 blokade (dinding
// sepanjang 2 sel). Blokade tidak boleh menutup semua jalan pemain mana
// pun menuju golnya (dicek BFS).

export const SIZE = 9;
export const GOAL = { x: 4, y: 4 };
export const WALLS_PER_PLAYER = 10;

export interface Pos {
  x: number;
  y: number;
}

export type Orient = "h" | "v";
export type GoalMode = "center" | "cross";

export interface Wall {
  x: number;
  y: number;
  o: Orient;
  by?: number;
}

export interface PlayerState {
  pos: Pos;
  wallsLeft: number;
}

export interface BlocadeState {
  players: PlayerState[];
  walls: Wall[];
  turn: number;
  winner: number | null;
  goalMode: GoalMode;
}

const STARTS: Pos[] = [
  { x: 4, y: 8 },
  { x: 4, y: 0 },
  { x: 0, y: 4 },
  { x: 8, y: 4 },
];

export function createState(
  playerCount: 2 | 4,
  goalMode: GoalMode,
): BlocadeState {
  return {
    players: STARTS.slice(0, playerCount).map((pos) => ({
      pos: { ...pos },
      wallsLeft: WALLS_PER_PLAYER,
    })),
    walls: [],
    turn: 0,
    winner: null,
    goalMode,
  };
}

export function isGoalCell(pi: number, pos: Pos, goalMode: GoalMode): boolean {
  if (goalMode === "center") return pos.x === GOAL.x && pos.y === GOAL.y;
  const s = STARTS[pi] ?? STARTS[0]!;
  if (s.y === SIZE - 1) return pos.y === 0;
  if (s.y === 0) return pos.y === SIZE - 1;
  if (s.x === 0) return pos.x === SIZE - 1;
  return pos.x === 0;
}

function sameWall(a: Wall, b: Wall): boolean {
  return a.x === b.x && a.y === b.y && a.o === b.o;
}

// Apakah sisi antara sel (x,y) dan tetangganya ke arah (dx,dy) terhalang
// blokade? Dinding h di (wx,wy) menutup sisi bawah sel (wx,wy) dan
// (wx+1,wy). Dinding v di (wx,wy) menutup sisi kanan sel (wx,wy) dan
// (wx,wy+1).
export function edgeBlocked(
  walls: Wall[],
  x: number,
  y: number,
  dx: number,
  dy: number,
): boolean {
  for (const w of walls) {
    if (dy === 1) {
      if (w.o === "h" && w.y === y && (w.x === x || w.x === x - 1)) return true;
    } else if (dy === -1) {
      if (w.o === "h" && w.y === y - 1 && (w.x === x || w.x === x - 1))
        return true;
    } else if (dx === 1) {
      if (w.o === "v" && w.x === x && (w.y === y || w.y === y - 1)) return true;
    } else if (dx === -1) {
      if (w.o === "v" && w.x === x - 1 && (w.y === y || w.y === y - 1))
        return true;
    }
  }
  return false;
}

const DIRS: Pos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function inBoard(x: number, y: number): boolean {
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE;
}

// Jarak BFS dari pos ke gol pemain pi; -1 bila tidak ada jalan.
export function distanceToGoal(
  walls: Wall[],
  pos: Pos,
  pi: number,
  goalMode: GoalMode,
): number {
  if (isGoalCell(pi, pos, goalMode)) return 0;
  const seen = new Set<string>([`${pos.x},${pos.y}`]);
  let frontier: Pos[] = [{ ...pos }];
  let dist = 0;
  while (frontier.length) {
    dist++;
    const next: Pos[] = [];
    for (const c of frontier) {
      for (const d of DIRS) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        if (!inBoard(nx, ny)) continue;
        if (edgeBlocked(walls, c.x, c.y, d.x, d.y)) continue;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        if (isGoalCell(pi, { x: nx, y: ny }, goalMode)) return dist;
        seen.add(key);
        next.push({ x: nx, y: ny });
      }
    }
    frontier = next;
  }
  return -1;
}

export function hasPath(
  walls: Wall[],
  pos: Pos,
  pi: number,
  goalMode: GoalMode,
): boolean {
  return distanceToGoal(walls, pos, pi, goalMode) >= 0;
}

// Langkah pion yang legal untuk pemain pi, termasuk lompatan lurus
// melewati lawan dan langkah diagonal bila lompatan terhalang.
export function legalMoves(state: BlocadeState, pi: number): Pos[] {
  const me = (state.players[pi] ?? state.players[0]!).pos;
  const occupied = new Set(
    state.players
      .filter((_, i) => i !== pi)
      .map((p) => `${p.pos.x},${p.pos.y}`),
  );
  const moves: Pos[] = [];
  for (const d of DIRS) {
    const nx = me.x + d.x;
    const ny = me.y + d.y;
    if (!inBoard(nx, ny)) continue;
    if (edgeBlocked(state.walls, me.x, me.y, d.x, d.y)) continue;
    if (!occupied.has(`${nx},${ny}`)) {
      moves.push({ x: nx, y: ny });
      continue;
    }
    const jx = nx + d.x;
    const jy = ny + d.y;
    if (
      inBoard(jx, jy) &&
      !edgeBlocked(state.walls, nx, ny, d.x, d.y) &&
      !occupied.has(`${jx},${jy}`)
    ) {
      moves.push({ x: jx, y: jy });
      continue;
    }
    const sides: Pos[] =
      d.x !== 0
        ? [
            { x: 0, y: 1 },
            { x: 0, y: -1 },
          ]
        : [
            { x: 1, y: 0 },
            { x: -1, y: 0 },
          ];
    for (const s of sides) {
      const tx = nx + s.x;
      const ty = ny + s.y;
      if (!inBoard(tx, ty)) continue;
      if (edgeBlocked(state.walls, nx, ny, s.x, s.y)) continue;
      if (occupied.has(`${tx},${ty}`)) continue;
      moves.push({ x: tx, y: ty });
    }
  }
  return moves;
}

// Apakah blokade w boleh dipasang: di dalam papan, tidak tumpang tindih
// atau menyilang blokade lain, dan semua pemain tetap punya jalan ke
// golnya masing-masing.
export function wallLegal(state: BlocadeState, w: Wall): boolean {
  if (w.x < 0 || w.x > SIZE - 2 || w.y < 0 || w.y > SIZE - 2) return false;
  for (const e of state.walls) {
    if (sameWall(e, w)) return false;
    if (e.o !== w.o && e.x === w.x && e.y === w.y) return false;
    if (e.o === w.o) {
      if (w.o === "h" && e.y === w.y && Math.abs(e.x - w.x) === 1) return false;
      if (w.o === "v" && e.x === w.x && Math.abs(e.y - w.y) === 1) return false;
    }
  }
  const next = [...state.walls, w];
  return state.players.every((p, i) =>
    hasPath(next, p.pos, i, state.goalMode),
  );
}

// Apakah pemain pi punya aksi apa pun giliran ini: langkah pion legal,
// atau blokade legal bila stoknya masih ada. Pion bisa terkepung total
// oleh pion lawan di koridor sempit walau jalan BFS masih ada, jadi
// keadaan tanpa aksi itu nyata dan harus bisa dilewati gilirannya.
export function hasAnyAction(state: BlocadeState, pi: number): boolean {
  if (legalMoves(state, pi).length > 0) return true;
  if ((state.players[pi]?.wallsLeft ?? 0) <= 0) return false;
  for (let x = 0; x < SIZE - 1; x++) {
    for (let y = 0; y < SIZE - 1; y++) {
      if (wallLegal(state, { x, y, o: "h" })) return true;
      if (wallLegal(state, { x, y, o: "v" })) return true;
    }
  }
  return false;
}

export function applyMove(state: BlocadeState, to: Pos): BlocadeState {
  const players = state.players.map((p, i) =>
    i === state.turn ? { ...p, pos: { ...to } } : p,
  );
  const winner = isGoalCell(state.turn, to, state.goalMode)
    ? state.turn
    : state.winner;
  return {
    ...state,
    players,
    winner,
    turn:
      winner === null ? (state.turn + 1) % state.players.length : state.turn,
  };
}

export function applyWall(state: BlocadeState, w: Wall): BlocadeState {
  const players = state.players.map((p, i) =>
    i === state.turn ? { ...p, wallsLeft: p.wallsLeft - 1 } : p,
  );
  return {
    ...state,
    players,
    walls: [...state.walls, { ...w, by: state.turn }],
    turn: (state.turn + 1) % state.players.length,
  };
}

export type BotAction =
  | { kind: "move"; to: Pos }
  | { kind: "wall"; wall: Wall };

export type BotLevel = "mudah" | "normal" | "sulit";

// Skor posisi dari sudut pandang pemain pi: jarak lawan terdekat
// dikurangi jarak sendiri. Makin besar makin menguntungkan pi.
function scoreFor(state: BlocadeState, pi: number): number {
  const d = state.players.map((p, i) =>
    distanceToGoal(state.walls, p.pos, i, state.goalMode),
  );
  const mine = d[pi] ?? 99;
  const opp = Math.min(...d.filter((_, i) => i !== pi));
  return opp - mine;
}

function allActions(state: BlocadeState, nearOnly: boolean): BotAction[] {
  const pi = state.turn;
  const actions: BotAction[] = legalMoves(state, pi).map((to) => ({
    kind: "move" as const,
    to,
  }));
  if ((state.players[pi]?.wallsLeft ?? 0) > 0) {
    for (let x = 0; x < SIZE - 1; x++) {
      for (let y = 0; y < SIZE - 1; y++) {
        if (nearOnly) {
          const near = state.players.some(
            (p) => Math.abs(p.pos.x - x) <= 2 && Math.abs(p.pos.y - y) <= 2,
          );
          if (!near) continue;
        }
        for (const o of ["h", "v"] as Orient[]) {
          const w = { x, y, o };
          if (wallLegal(state, w)) actions.push({ kind: "wall", wall: w });
        }
      }
    }
  }
  return actions;
}

function applyAction(state: BlocadeState, a: BotAction): BlocadeState {
  return a.kind === "move" ? applyMove(state, a.to) : applyWall(state, a.wall);
}

// Bot bertingkat ala tangga bot Blocade asli:
// - mudah: heuristik 1 langkah + banyak acak, kadang langkah asal.
// - normal: heuristik 1 langkah, blokade hanya bila jelas lebih baik.
// - sulit: 2 lapis, menimbang balasan terbaik lawan sesudah aksinya.
export function botAction(
  state: BlocadeState,
  level: BotLevel = "normal",
): BotAction {
  const pi = state.turn;
  const actions = allActions(state, level === "sulit");
  const fallback: BotAction = {
    kind: "move",
    to: (state.players[pi] ?? state.players[0]!).pos,
  };
  if (!actions.length) return fallback;

  if (level === "mudah" && Math.random() < 0.3) {
    return actions[Math.floor(Math.random() * actions.length)] ?? fallback;
  }

  // Sulit: saring dulu dengan skor 1 lapis, evaluasi balasan lawan
  // hanya untuk 10 kandidat terbaik supaya tetap ringan di HP.
  let pool = actions;
  if (level === "sulit") {
    pool = actions
      .map((a) => ({ a, s: scoreFor(applyAction(state, a), pi) }))
      .sort((p, q) => q.s - p.s)
      .slice(0, 10)
      .map((p) => p.a);
  }

  let best: BotAction = fallback;
  let bestScore = -Infinity;
  for (const a of pool) {
    const next = applyAction(state, a);
    let sc = scoreFor(next, pi);
    if (next.winner === pi) sc += 100;
    if (level === "sulit" && next.winner === null) {
      // Lawan membalas dengan aksi terbaiknya; nilai posisi ini dari
      // skor pi sesudah balasan itu.
      let worst = Infinity;
      for (const reply of allActions(next, true)) {
        const after = applyAction(next, reply);
        const v = after.winner === pi ? 100 : scoreFor(after, pi);
        if (v < worst) worst = v;
      }
      sc = worst;
    }
    sc += Math.random() * (level === "mudah" ? 1.2 : 0.01);
    const wallPenalty = a.kind === "wall" && level !== "sulit" ? 0.5 : 0;
    if (sc - wallPenalty > bestScore) {
      bestScore = sc - wallPenalty;
      best = a;
    }
  }
  return best;
}
