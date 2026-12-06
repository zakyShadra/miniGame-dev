// Store Blocade (Pinia): fase, mode main, dan state permainan.
// Mode bot: pemain 0 (Biru) dikendalikan manusia, sisanya bot.

import { computed, ref } from "vue";
import { defineStore } from "pinia";
import {
  applyMove,
  applyWall,
  botAction,
  createState,
  hasAnyAction,
  legalMoves,
  wallLegal,
  type BlocadeState,
  type BotLevel,
  type GoalMode,
  type Pos,
  type Wall,
} from "../lib/game";

export type BlocadePhase = "setup" | "playing";
export type BlocadeMode = "bot2" | "bot4" | "local2" | "local4";

const PLAYER_COUNT: Record<BlocadeMode, 2 | 4> = {
  bot2: 2,
  bot4: 4,
  local2: 2,
  local4: 4,
};

export const useBlocadeStore = defineStore("blocade", () => {
  const phase = ref<BlocadePhase>("setup");
  const mode = ref<BlocadeMode>("bot2");
  const goalChoice = ref<GoalMode>("center");
  const botLevel = ref<BotLevel>("normal");
  const state = ref<BlocadeState>(createState(2, "center"));
  const botThinking = ref(false);
  let botTimer: ReturnType<typeof setTimeout> | null = null;

  const isBotTurn = computed(
    () =>
      phase.value === "playing" &&
      state.value.winner === null &&
      mode.value.startsWith("bot") &&
      state.value.turn !== 0,
  );

  function toSetup() {
    if (botTimer) clearTimeout(botTimer);
    botTimer = null;
    botThinking.value = false;
    phase.value = "setup";
  }

  function start(m: BlocadeMode) {
    mode.value = m;
    state.value = createState(PLAYER_COUNT[m], goalChoice.value);
    phase.value = "playing";
  }

  // Lewati giliran pemain yang tidak punya aksi apa pun (pion terkepung
  // total dan stok blokade habis), supaya permainan tidak berhenti.
  function settle() {
    let guard = 0;
    while (
      state.value.winner === null &&
      !hasAnyAction(state.value, state.value.turn) &&
      guard++ < state.value.players.length
    ) {
      state.value = {
        ...state.value,
        turn: (state.value.turn + 1) % state.value.players.length,
      };
    }
  }

  function scheduleBot() {
    if (!isBotTurn.value) return;
    botThinking.value = true;
    botTimer = setTimeout(() => {
      botThinking.value = false;
      if (!isBotTurn.value) return;
      const action = botAction(state.value, botLevel.value);
      state.value =
        action.kind === "move"
          ? applyMove(state.value, action.to)
          : applyWall(state.value, action.wall);
      settle();
      scheduleBot();
    }, 550);
  }

  function move(to: Pos) {
    if (phase.value !== "playing" || state.value.winner !== null) return;
    if (botThinking.value) return;
    const legal = legalMoves(state.value, state.value.turn);
    if (!legal.some((m) => m.x === to.x && m.y === to.y)) return;
    state.value = applyMove(state.value, to);
    settle();
    scheduleBot();
  }

  function placeWall(w: Wall) {
    if (phase.value !== "playing" || state.value.winner !== null) return;
    if (botThinking.value) return;
    if ((state.value.players[state.value.turn]?.wallsLeft ?? 0) <= 0) return;
    if (!wallLegal(state.value, w)) return;
    state.value = applyWall(state.value, w);
    settle();
    scheduleBot();
  }

  return {
    phase,
    mode,
    goalChoice,
    botLevel,
    state,
    botThinking,
    isBotTurn,
    toSetup,
    start,
    move,
    placeWall,
  };
});
