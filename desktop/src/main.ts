import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { Stage, prefetchSource, forgetPack, type ClipSource } from "./player";
import { EVENT_REGISTRY, getRegistry, type Entry } from "./registry";
import {
  EVENT_SETTINGS,
  loadSettings,
  pad2,
  saveSettings,
  today,
  type ReminderKind,
  type SettingsState,
} from "./store";

/**
 * Animapet - desktop pet front-end.
 *
 * Renders pre-rendered transparent clips (720x720 HEVC video with an alpha
 * channel) inside a frameless, always-on-top, transparent window. Which
 * actions exist comes from the backend registry (`get_registry`), so packs can
 * be imported/removed at runtime without a recompile.
 *
 * Interaction
 *  - drag the pet            -> move the window
 *  - single click            -> no-op (clicking never triggers an action)
 *  - right click             -> disabled: the pet window has no context menu
 *  - tray icon menu          -> size / action / action packs / click-through /
 *                               reminder settings (separate window) / quit
 *
 * Reminder settings live in their own window (`settings.html`, opened from the
 * tray); both windows share one settings document through the Rust backend.
 *
 * Every clip is a seamless loop (first frame == last frame), so once an action
 * is picked it stays on screen and simply keeps looping until another is picked.
 */

const win = getCurrentWindow();

/** Cross-fade duration; must stay in sync with `.stage` transition in styles.css. */
const FADE_MS = 420;

/** The three fixed pet sizes offered by the tray menu. */
const SIZES = [160, 220, 300] as const;
const DEFAULT_SIZE = 220;
const SIZE_KEY = "animapet.size";
const DRAG_THRESHOLD = 4;

const pet = document.getElementById("pet")!;
/** Two stacked layers; the inactive one fades in while the active one fades out. */
const stages: [Stage, Stage] = [
  new Stage(document.getElementById("stage-a")!),
  new Stage(document.getElementById("stage-b")!),
];
const hud = document.getElementById("hud")!;
const bubble = document.getElementById("bubble")!;
const bubbleText = document.getElementById("bubble-text")!;
const bubbleActions = document.getElementById("bubble-actions")!;

// ---------------------------------------------------------------- state ----

let size = readStoredSize();
let active = 0; // index of the currently visible layer
let currentSource: ClipSource | null = null; // clip source currently on screen
let registry: Entry[] = []; // every playable action, from the backend
let pinnedKey: string | null = null; // user-picked action ("<packId>.<actionId>")

// --------------------------------------------------------------- helpers ---

/** Snap an arbitrary value to the closest of the three allowed sizes. */
function snapSize(v: number): number {
  return SIZES.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), SIZES[0]);
}

function readStoredSize(): number {
  const raw = Number.parseInt(localStorage.getItem(SIZE_KEY) ?? "", 10);
  return Number.isFinite(raw) ? snapSize(raw) : DEFAULT_SIZE;
}

let hudTimer: number | undefined;
function showHud(text: string): void {
  // The bubble and the HUD both live at the top edge; the bubble wins.
  if (bubbleVisible()) return;
  hud.textContent = text;
  hud.classList.add("show");
  if (hudTimer !== undefined) window.clearTimeout(hudTimer);
  hudTimer = window.setTimeout(() => hud.classList.remove("show"), 900);
}

// ------------------------------------------------------------------ size ---

let queuedSize: number | null = null;
let resizing = false;

async function applySize(next: number, persist = true): Promise<void> {
  size = snapSize(Math.round(next));
  if (persist) localStorage.setItem(SIZE_KEY, String(size));
  showHud(`${size} px`);

  // Keep the tray check marks in sync (also covers the boot size).
  void emit("animapet://size", size);

  if (resizing) {
    queuedSize = size;
    return;
  }

  resizing = true;
  try {
    let target: number | null = size;
    while (target !== null) {
      queuedSize = null;
      await win.setSize(new LogicalSize(target, target));
      target = queuedSize;
    }
  } catch (err) {
    console.error("setSize failed", err);
  } finally {
    resizing = false;
  }
}

// ------------------------------------------------------------- animation ---

function entryByKey(key: string): Entry | undefined {
  return registry.find((e) => e.key === key);
}

/** The default idle action: the first one whose trigger is `idle`. */
function idleEntry(): Entry | undefined {
  return registry.find((e) => e.trigger === "idle") ?? registry[0];
}

/** Two sources address the same clip (same pack, same file). */
function sameSource(a: ClipSource | null, b: ClipSource | null): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && a.file === b.file && a.packId === b.packId;
}

/**
 * Show a clip, cross-fading from whatever is on screen.
 *
 * The new clip is decoded into the hidden layer and only faded in once its
 * first frame is painted, so a switch never flashes an empty pet. The two
 * layers alternate, and the hidden one is unloaded after the fade to stop a
 * third clip from decoding in the background.
 */
function showSource(source: ClipSource): void {
  if (sameSource(source, currentSource)) return;
  currentSource = source;

  const nextIdx = 1 - active;
  const next = stages[nextIdx];
  const prev = stages[active];

  let revealed = false;
  const reveal = (): void => {
    // `currentSource` moved on: a newer switch already owns the cross-fade.
    if (revealed || !sameSource(source, currentSource)) return;
    revealed = true;
    window.clearTimeout(guard);
    next.setVisible(true);
    prev.setVisible(false);
    active = nextIdx;
    window.setTimeout(() => {
      if (stages[1 - active] === prev) prev.unload();
    }, FADE_MS + 60);
  };

  // Never stall a switch if the first frame is unexpectedly slow.
  const guard = window.setTimeout(reveal, 400);
  void next.load(source).then(reveal);
}

/** Show the current action: the pinned one, or the default idle. */
function goIdle(): void {
  const entry = (pinnedKey ? entryByKey(pinnedKey) : undefined) ?? idleEntry();
  if (entry) showSource(entry.source);
}

/** Switch to a menu action; it becomes the loop the pet stays on. */
function runAction(key: string): void {
  const entry = entryByKey(key);
  if (!entry) return;
  pinnedKey = key;
  showSource(entry.source);
  showHud(entry.name);
}

// ------------------------------------------------------------ interaction --

let pressX = 0;
let pressY = 0;
let pressed = false;
let dragged = false;
let dragging = false;

// The pet window has no menus: swallow the webview context menu entirely.
window.addEventListener("contextmenu", (e) => e.preventDefault());

pet.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  pressX = e.screenX;
  pressY = e.screenY;
  pressed = true;
  dragged = false;
});

window.addEventListener("mousemove", async (e) => {
  if (!pressed || dragged || dragging) return;
  if (
    Math.abs(e.screenX - pressX) > DRAG_THRESHOLD ||
    Math.abs(e.screenY - pressY) > DRAG_THRESHOLD
  ) {
    dragged = true;
    dragging = true;
    pressed = false;
    pet.classList.add("dragging");
    try {
      await win.startDragging();
    } catch (err) {
      console.error("startDragging failed", err);
    }
    pet.classList.remove("dragging");
    dragging = false;
  }
});

window.addEventListener("mouseup", () => {
  pressed = false;
  dragged = false;
});

// ---------------------------------------------------------- menu bridge ----

type MenuCommand =
  | { type: "size"; value: string | number }
  | { type: "action"; value: string }
  | { type: "passthrough"; value: boolean };

void listen<MenuCommand>("animapet://command", (event) => {
  const cmd = event.payload;
  switch (cmd.type) {
    case "size":
      void applySize(Number(cmd.value));
      break;
    case "action":
      runAction(String(cmd.value));
      break;
    case "passthrough":
      showHud(cmd.value ? "鼠标穿透：开" : "鼠标穿透：关");
      break;
  }
});

// ------------------------------------------------------------- reminders ---

/** Water nudges repeat on this cadence while the daily goal is unmet. */
const WATER_INTERVAL_MS = 60 * 60 * 1000;
/** "稍后提醒" pushes a reminder back by this much. */
const SNOOZE_MS = 15 * 60 * 1000;
/** How often the reminder clock is checked. */
const TICK_MS = 30 * 1000;

/** Shared reminder state (also edited by the settings window). */
let state: SettingsState;

function saveState(): void {
  void saveSettings(state);
}

/** Reset per-day counters when the calendar day rolls over. */
function rollover(): void {
  const day = today();
  let dirty = false;
  if (state.water.date !== day) {
    state.water = { date: day, cups: 0 };
    dirty = true;
  }
  if (state.fired.date !== day) {
    state.fired = { date: day, lunch: false, offWork: false };
    dirty = true;
  }
  if (dirty) saveState();
}

let nextSedentaryAt = Infinity;
let nextWaterAt = Infinity;
const snoozeAt: Partial<Record<ReminderKind, number>> = {};

/** Re-arm the interval timers relative to "now" (boot / settings change). */
function armTimers(): void {
  const now = Date.now();
  const r = state.reminders;
  nextSedentaryAt = r.sedentary.enabled ? now + r.sedentary.intervalMin * 60_000 : Infinity;
  nextWaterAt = r.water.enabled ? now + WATER_INTERVAL_MS : Infinity;
}

// --------------------------------------------------------------- bubble ----

interface BubbleAction {
  label: string;
  onClick: () => void;
}

let bubbleTimer: number | undefined;
let bubbleHideTimer: number | undefined;

/** Is a reminder bubble currently on screen? */
function bubbleVisible(): boolean {
  return bubble.classList.contains("show");
}

function showBubble(opts: { text: string; actions?: BubbleAction[]; autoHideMs?: number }): void {
  hud.classList.remove("show");
  bubbleText.textContent = opts.text;

  const actions = opts.actions ?? [];
  bubbleActions.replaceChildren(
    ...actions.map((a) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = a.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        a.onClick();
      });
      return btn;
    }),
  );
  bubbleActions.classList.toggle("empty", actions.length === 0);

  if (bubbleHideTimer !== undefined) window.clearTimeout(bubbleHideTimer);
  bubble.classList.remove("hidden");
  void bubble.offsetWidth; // flush layout so the fade-in transition actually runs
  bubble.classList.add("show");

  if (bubbleTimer !== undefined) window.clearTimeout(bubbleTimer);
  const ttl = opts.autoHideMs ?? 10_000;
  if (ttl > 0) bubbleTimer = window.setTimeout(dismissBubble, ttl);
}

function dismissBubble(): void {
  if (bubbleTimer !== undefined) {
    window.clearTimeout(bubbleTimer);
    bubbleTimer = undefined;
  }
  bubble.classList.remove("show");
  if (bubbleHideTimer !== undefined) window.clearTimeout(bubbleHideTimer);
  bubbleHideTimer = window.setTimeout(() => {
    if (!bubble.classList.contains("show")) bubble.classList.add("hidden");
  }, 200);
}

// ------------------------------------------------------- reminder firing ---

function addCup(): void {
  rollover();
  state.water.cups += 1;
  saveState();
}

function fireWaterBubble(): void {
  const render = (): void => {
    const goal = state.reminders.water.goal;
    const cups = state.water.cups;
    showBubble({
      text:
        cups >= goal
          ? `今日喝水达标啦 ${cups}/${goal} 杯，真棒～`
          : `记得喝水哦，今天 ${cups}/${goal} 杯`,
      actions: [
        {
          label: "＋1 杯",
          onClick: () => {
            addCup();
            render();
          },
        },
        { label: "知道了", onClick: dismissBubble },
      ],
      autoHideMs: 20_000,
    });
  };
  render();
}

function fire(kind: ReminderKind): void {
  switch (kind) {
    case "sedentary":
      showBubble({
        text: "坐太久啦，起来活动一下～",
        actions: [
          { label: "起来走走", onClick: dismissBubble },
          {
            label: "稍后提醒",
            onClick: () => {
              snoozeAt.sedentary = Date.now() + SNOOZE_MS;
              dismissBubble();
            },
          },
        ],
      });
      break;
    case "water":
      fireWaterBubble();
      break;
    case "lunch":
      showBubble({
        text: `午饭时间到啦（${state.reminders.lunch.time}），去吃饭吧～`,
        actions: [
          { label: "好，去吃饭", onClick: dismissBubble },
          {
            label: "稍后提醒",
            onClick: () => {
              snoozeAt.lunch = Date.now() + SNOOZE_MS;
              dismissBubble();
            },
          },
        ],
      });
      break;
    case "offWork":
      showBubble({
        text: "下班时间到啦，今天辛苦啦！",
        actions: [{ label: "知道啦", onClick: dismissBubble }],
      });
      break;
  }
}

function tick(): void {
  rollover();

  const now = Date.now();
  const clock = `${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}`;
  const r = state.reminders;

  // Wall-clock reminders fire once per day at their configured minute.
  if (r.lunch.enabled && !state.fired.lunch && clock === r.lunch.time) {
    state.fired.lunch = true;
    saveState();
    fire("lunch");
  }
  if (r.offWork.enabled && !state.fired.offWork && clock === r.offWork.time) {
    state.fired.offWork = true;
    saveState();
    fire("offWork");
  }

  // Interval reminders.
  if (r.sedentary.enabled && now >= nextSedentaryAt) {
    nextSedentaryAt = now + r.sedentary.intervalMin * 60_000;
    fire("sedentary");
  }
  if (r.water.enabled && now >= nextWaterAt && state.water.cups < r.water.goal) {
    nextWaterAt = now + WATER_INTERVAL_MS;
    fire("water");
  }

  // Snoozed reminders.
  for (const kind of ["sedentary", "water", "lunch", "offWork"] as ReminderKind[]) {
    const at = snoozeAt[kind];
    if (at !== undefined && now >= at) {
      delete snoozeAt[kind];
      fire(kind);
    }
  }
}

function startReminders(): void {
  armTimers();
  window.setInterval(tick, TICK_MS);
  tick();
}

/** Reload the shared state after the settings window wrote it. */
async function onSettingsChanged(): Promise<void> {
  const next = await loadSettings();
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  const remindersChanged = JSON.stringify(next.reminders) !== JSON.stringify(state.reminders);
  state = next;
  if (remindersChanged) armTimers();
}

// -------------------------------------------------------------- registry ---

/** Re-pull the action registry and warm every clip so switches feel instant. */
async function refreshRegistry(): Promise<void> {
  registry = await getRegistry();
  if (pinnedKey && !entryByKey(pinnedKey)) pinnedKey = null;
  await Promise.all(registry.map((e) => prefetchSource(e.source)));
}

/** A pack was imported or removed: refresh the list and the current clip. */
async function onRegistryChanged(): Promise<void> {
  const before = registry;
  let next: Entry[];
  try {
    next = await getRegistry();
  } catch (err) {
    console.error("registry refresh failed", err);
    return;
  }

  // Drop cached clips of packs that are no longer installed.
  const livePacks = new Set(next.map((e) => e.source.packId));
  for (const e of before) {
    const id = e.source.packId;
    if (!livePacks.has(id)) forgetPack(id);
  }

  registry = next;
  if (pinnedKey && !entryByKey(pinnedKey)) pinnedKey = null;
  void Promise.all(registry.map((e) => prefetchSource(e.source)));
  goIdle(); // re-resolve the on-screen action against the new registry
}

// ------------------------------------------------------------------ boot ---

async function boot(): Promise<void> {
  state = await loadSettings();
  await listen(EVENT_SETTINGS, () => void onSettingsChanged());
  await listen(EVENT_REGISTRY, () => void onRegistryChanged());

  try {
    await applySize(size, false);
    await refreshRegistry();
    goIdle();
  } catch (err) {
    console.error("boot failed", err);
  }
  startReminders();
}

void boot();
