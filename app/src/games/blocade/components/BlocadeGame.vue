<!-- Blocade: balapan ke mahkota di tengah papan 9x9. Giliran pemain
     memilih menggerakkan pion atau memasang blokade. -->
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { useBlocadeStore, type BlocadeMode } from "../stores/blocade";
import {
  GOAL,
  distanceToGoal,
  legalMoves,
  wallLegal,
  type Wall,
} from "../lib/game";
import { setBlocadeMuted, sfxMove, sfxWall, sfxWin } from "../lib/audio";

const emit = defineEmits<{ exit: [] }>();
const store = useBlocadeStore();

const PLAYERS = [
  { name: "Biru", color: "#4a7de2" },
  { name: "Merah", color: "#ef4456" },
  { name: "Hijau", color: "#5ec94e" },
  { name: "Kuning", color: "#ffd23e" },
];

const soundOn = ref(true);
function toggleSound() {
  soundOn.value = !soundOn.value;
  setBlocadeMuted(!soundOn.value);
}

function pawnBg(color: string): string {
  return `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.6), rgba(255,255,255,0) 45%), ${color}`;
}

function distOf(i: number): number {
  const p = state.value.players[i];
  if (!p) return 0;
  return distanceToGoal(state.value.walls, p.pos, i, state.value.goalMode);
}

const MODES: { id: BlocadeMode; label: string; desc: string }[] = [
  { id: "bot2", label: "Vs Bot", desc: "Duel 2 pemain melawan bot." },
  { id: "bot4", label: "Vs Bot Berempat", desc: "4 pemain, tiga bot ikut balapan." },
  { id: "local2", label: "Main Bareng 2P", desc: "Dua pemain di perangkat yang sama." },
  { id: "local4", label: "Main Bareng 4P", desc: "Empat pemain bergantian di satu layar." },
];

const tool = ref<"move" | "wall">("move");
const hoverWall = ref<Wall | null>(null);
const wallOrient = ref<"h" | "v">("h");
const armedViaClick = ref(false);

function playerMeta(i: number) {
  return PLAYERS[i] ?? PLAYERS[0]!;
}

const state = computed(() => store.state);
const turnPlayer = computed(() => playerMeta(state.value.turn));
const turnWallsLeft = computed(
  () => state.value.players[state.value.turn]?.wallsLeft ?? 0,
);
const humanTurn = computed(
  () => !store.isBotTurn && state.value.winner === null,
);
const moves = computed(() =>
  tool.value === "move" && humanTurn.value
    ? legalMoves(state.value, state.value.turn)
    : [],
);
const hoverOk = computed(() =>
  hoverWall.value ? wallLegal(state.value, hoverWall.value) : false,
);
const canWall = computed(() => turnWallsLeft.value > 0);

function cellBg(n: number): string {
  const x = (n - 1) % 9;
  const y = Math.floor((n - 1) / 9);
  if (state.value.goalMode === "center") {
    return x === GOAL.x && y === GOAL.y ? "#3d3627" : "#2f2b25";
  }
  const four = state.value.players.length === 4;
  if (y === 0 || y === 8 || (four && (x === 0 || x === 8))) return "#3d3627";
  return "#2f2b25";
}

watch(
  () => state.value.turn,
  () => {
    tool.value = "move";
    hoverWall.value = null;
    armedViaClick.value = false;
  },
);

// Bunyi mengikuti perubahan papan: pion berpindah, blokade bertambah,
// atau ada pemenang.
watch(
  () =>
    state.value.players.map((p) => `${p.pos.x},${p.pos.y}`).join("|") +
    "#" +
    state.value.walls.length,
  (now, before) => {
    if (before === undefined || store.phase !== "playing") return;
    const beforeWalls = Number(before.split("#")[1] ?? 0);
    if (state.value.walls.length > beforeWalls) sfxWall();
    else sfxMove();
  },
);
watch(
  () => state.value.winner,
  (w) => {
    if (w !== null) sfxWin();
  },
);

const gridStyle = computed(() => {
  const tracks = Array.from({ length: 17 }, (_, i) =>
    i % 2 === 0 ? "1fr" : "12px",
  ).join(" ");
  return {
    gridTemplateColumns: tracks,
    gridTemplateRows: tracks,
  };
});

function cellArea(x: number, y: number) {
  return { gridColumn: `${2 * x + 1}`, gridRow: `${2 * y + 1}` };
}

function wallArea(w: Wall) {
  return w.o === "h"
    ? {
        gridColumn: `${2 * w.x + 1} / ${2 * w.x + 4}`,
        gridRow: `${2 * w.y + 2}`,
      }
    : {
        gridColumn: `${2 * w.x + 2}`,
        gridRow: `${2 * w.y + 1} / ${2 * w.y + 4}`,
      };
}

const crossings = computed(() => {
  const pts: { x: number; y: number }[] = [];
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      pts.push({ x, y });
    }
  }
  return pts;
});

// Pratinjau blokade mengikuti kursor di desktop. Di layar sentuh,
// ketukan pertama mengunci pratinjau dan ketukan kedua di titik yang
// sama memasang blokadenya.
function onCrossEnter(x: number, y: number) {
  if (armedViaClick.value) return;
  hoverWall.value = { x, y, o: wallOrient.value };
}

function onCrossLeave() {
  if (!armedViaClick.value) hoverWall.value = null;
}

function onCrossClick(x: number, y: number) {
  if (!humanTurn.value || !canWall.value) return;
  const w: Wall = { x, y, o: wallOrient.value };
  if (
    armedViaClick.value &&
    hoverWall.value &&
    hoverWall.value.x === x &&
    hoverWall.value.y === y &&
    hoverWall.value.o === w.o
  ) {
    store.placeWall(w);
    hoverWall.value = null;
    armedViaClick.value = false;
    return;
  }
  hoverWall.value = w;
  armedViaClick.value = true;
}

function flipOrient() {
  wallOrient.value = wallOrient.value === "h" ? "v" : "h";
  if (hoverWall.value) {
    hoverWall.value = { ...hoverWall.value, o: wallOrient.value };
  }
}

onUnmounted(() => store.toSetup());
</script>

<template>
  <div class="mx-auto flex min-h-screen w-full max-w-2xl flex-col p-4">
    <div class="flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg bg-surface-1 px-3 py-2 text-sm font-semibold text-ink shadow transition hover:-translate-y-0.5"
        @click="emit('exit')"
      >
        ← Lobby
      </button>
      <h1 class="font-display text-2xl font-bold text-ink">Blocade</h1>
      <button
        type="button"
        class="ml-auto rounded-lg bg-surface-1 px-3 py-2 text-sm font-semibold text-ink shadow transition hover:-translate-y-0.5"
        @click="toggleSound"
      >
        Suara: {{ soundOn ? "Nyala" : "Mati" }}
      </button>
    </div>

    <!-- Setup -->
    <div v-if="store.phase === 'setup'" class="mt-8 flex flex-col gap-4">
      <p class="text-sm text-muted">
        Setiap giliran, gerakkan pionmu satu langkah atau pasang blokade
        untuk memperlambat lawan. Blokade tidak boleh menutup semua jalan
        menuju gol. Stok blokade tiap pemain: 10.
      </p>
      <div class="flex gap-2">
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-semibold shadow transition"
          :class="
            store.goalChoice === 'center'
              ? 'bg-ink text-surface-1'
              : 'bg-surface-1 text-ink'
          "
          @click="store.goalChoice = 'center'"
        >
          Gol: Mahkota di Tengah
        </button>
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-semibold shadow transition"
          :class="
            store.goalChoice === 'cross'
              ? 'bg-ink text-surface-1'
              : 'bg-surface-1 text-ink'
          "
          @click="store.goalChoice = 'cross'"
        >
          Gol: Seberang ke Sisi Lawan
        </button>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-sm text-muted">Level bot:</span>
        <button
          v-for="lv in (['mudah', 'normal', 'sulit'] as const)"
          :key="lv"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold capitalize shadow transition"
          :class="
            store.botLevel === lv
              ? 'bg-ink text-surface-1'
              : 'bg-surface-1 text-ink'
          "
          @click="store.botLevel = lv"
        >
          {{ lv }}
        </button>
      </div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          v-for="m in MODES"
          :key="m.id"
          type="button"
          class="rounded-2xl bg-surface-1 p-5 text-left shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
          @click="store.start(m.id)"
        >
          <span class="block font-display text-lg font-bold text-ink">
            {{ m.label }}
          </span>
          <span class="mt-0.5 block text-sm text-muted">{{ m.desc }}</span>
        </button>
      </div>
    </div>

    <!-- Permainan -->
    <template v-else>
      <div class="mt-4 flex flex-wrap gap-2">
        <div
          v-for="(p, i) in state.players"
          :key="i"
          class="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold shadow"
          :class="
            state.turn === i && state.winner === null
              ? 'bg-surface-2 text-ink ring-2 ring-current'
              : 'bg-surface-1 text-muted'
          "
        >
          <span
            class="h-3.5 w-3.5 rounded-full"
            :style="{ background: playerMeta(i).color }"
          />
          <span class="text-ink">{{ playerMeta(i).name }}</span>
          <span>{{ distOf(i) }} langkah</span>
          <span>Blokade: {{ p.wallsLeft }}</span>
          <span v-if="state.winner === i">Menang!</span>
        </div>
      </div>

      <p class="mt-3 text-sm text-muted">
        <template v-if="state.winner !== null">
          {{ playerMeta(state.winner).name }}
          {{
            state.goalMode === "center"
              ? "mencapai mahkota dan menang."
              : "menyeberang ke sisi lawan dan menang."
          }}
        </template>
        <template v-else-if="store.isBotTurn">
          Bot {{ turnPlayer.name }} sedang berpikir...
        </template>
        <template v-else>
          Giliran {{ turnPlayer.name }}:
          {{
            tool === "move"
              ? "klik sel yang menyala untuk bergerak."
              : "ketuk titik potong untuk pratinjau, ketuk sekali lagi untuk memasang."
          }}
        </template>
      </p>

      <div class="relative mt-3 rounded-[20px] bg-[#f3ead8] p-[6px] shadow-lg">
        <div
          class="grid aspect-square w-full rounded-2xl p-2"
          :style="{ ...gridStyle, background: '#211d18' }"
        >
          <!-- Sel papan -->
          <div
            v-for="n in 81"
            :key="'c' + n"
            class="rounded-[4px]"
            :style="{
              ...cellArea((n - 1) % 9, Math.floor((n - 1) / 9)),
              background: cellBg(n),
            }"
          />
          <!-- Mahkota di sel tengah -->
          <div
            v-if="state.goalMode === 'center'"
            class="pointer-events-none flex items-center justify-center"
            :style="cellArea(GOAL.x, GOAL.y)"
          >
            <span
              class="flex h-[92%] w-[92%] items-center justify-center rounded-md shadow"
              style="background: linear-gradient(160deg, #ffc93d, #f09c0a)"
            >
              <svg viewBox="0 0 24 24" class="h-3/4 w-3/4" fill="#1c1a17">
                <path
                  d="M3 18h18l-1.5-9L14 13l-2-6-2 6-5.5-4L3 18zm0 2h18v2H3v-2z"
                />
              </svg>
            </span>
          </div>

          <!-- Blokade terpasang -->
          <div
            v-for="(w, i) in state.walls"
            :key="'w' + i"
            class="z-10 rounded-full shadow"
            :class="w.o === 'h' ? 'h-[7px] self-center' : 'w-[7px] justify-self-center'"
            :style="{
              ...wallArea(w),
              background: playerMeta(w.by ?? 0).color,
            }"
          />

          <!-- Bayangan blokade saat hover -->
          <div
            v-if="tool === 'wall' && hoverWall && humanTurn && canWall"
            class="pointer-events-none z-10 rounded-full opacity-60"
            :class="
              hoverWall.o === 'h'
                ? 'h-[7px] self-center'
                : 'w-[7px] justify-self-center'
            "
            :style="{
              ...wallArea(hoverWall),
              background: hoverOk ? '#e2e8f0' : '#ef4444',
            }"
          />

          <!-- Titik potong untuk pratinjau dan pasang blokade -->
          <template v-if="tool === 'wall' && humanTurn && canWall">
            <button
              v-for="(c, i) in crossings"
              :key="'s' + i"
              type="button"
              class="z-20 flex cursor-pointer items-center justify-center"
              :style="{
                gridColumn: `${2 * c.x + 2}`,
                gridRow: `${2 * c.y + 2}`,
              }"
              @mouseenter="onCrossEnter(c.x, c.y)"
              @mouseleave="onCrossLeave"
              @click="onCrossClick(c.x, c.y)"
            >
              <span
                class="block h-2 w-2 rounded-full bg-white/25"
              />
            </button>
          </template>

          <!-- Sorotan langkah legal -->
          <button
            v-for="(m, i) in moves"
            :key="'m' + i"
            type="button"
            class="z-20 flex cursor-pointer items-center justify-center"
            :style="cellArea(m.x, m.y)"
            @click="store.move(m)"
          >
            <span
              class="block h-[88%] w-[88%] animate-pulse rounded-md opacity-40"
              :style="{ background: turnPlayer.color }"
            />
          </button>

          <!-- Pion pemain -->
          <div
            v-for="(p, i) in state.players"
            :key="'p' + i"
            class="pointer-events-none z-30 flex items-center justify-center transition-all duration-300"
            :style="cellArea(p.pos.x, p.pos.y)"
          >
            <span
              class="block h-3/5 w-3/5 rounded-full shadow-md ring-1 ring-black/40"
              :style="{ background: pawnBg(playerMeta(i).color) }"
            />
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-semibold shadow transition"
          :class="
            tool === 'move'
              ? 'bg-ink text-surface-1'
              : 'bg-surface-1 text-ink'
          "
          @click="tool = 'move'"
        >
          Gerak
        </button>
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-semibold shadow transition disabled:opacity-40"
          :class="
            tool === 'wall'
              ? 'bg-ink text-surface-1'
              : 'bg-surface-1 text-ink'
          "
          :disabled="!canWall"
          @click="tool = 'wall'"
        >
          Pasang Blokade ({{ turnWallsLeft }})
        </button>
        <button
          v-if="tool === 'wall'"
          type="button"
          class="rounded-lg bg-surface-1 px-4 py-2 text-sm font-semibold text-ink shadow transition hover:-translate-y-0.5"
          @click="flipOrient"
        >
          Arah: {{ wallOrient === "h" ? "Mendatar" : "Tegak" }}
        </button>
        <button
          type="button"
          class="ml-auto rounded-lg bg-surface-1 px-4 py-2 text-sm font-semibold text-ink shadow transition hover:-translate-y-0.5"
          @click="store.start(store.mode)"
        >
          Ulangi
        </button>
      </div>

      <div
        v-if="state.winner !== null"
        class="mt-4 rounded-2xl bg-surface-1 p-5 text-center shadow-md"
      >
        <p class="font-display text-xl font-bold text-ink">
          {{ playerMeta(state.winner).name }} menang!
        </p>
        <p class="mt-1 text-sm text-muted">
          {{
            state.goalMode === "center"
              ? "Dia yang pertama mencapai mahkota di tengah."
              : "Dia yang pertama menyeberang ke sisi lawan."
          }}
        </p>
      </div>
    </template>
  </div>
</template>
