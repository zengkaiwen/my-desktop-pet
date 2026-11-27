import { invoke } from "@tauri-apps/api/core";

/**
 * Shared reminder state for both Animapet windows.
 *
 * The pet window (`main.ts`) and the reminder settings window (`settings.ts`)
 * read and write the same JSON document through the Rust backend
 * (`get_settings` / `set_settings`), which persists it in the app config dir and
 * broadcasts `animapet://settings-changed` so the other window can refresh.
 */

export type ReminderKind = "sedentary" | "water" | "lunch" | "offWork";

export interface ReminderSettings {
  sedentary: { enabled: boolean; intervalMin: number };
  water: { enabled: boolean; goal: number };
  lunch: { enabled: boolean; time: string };
  offWork: { enabled: boolean; time: string };
}

export interface WaterState {
  date: string;
  cups: number;
}

export interface FiredState {
  date: string;
  lunch: boolean;
  offWork: boolean;
}

export interface SettingsState {
  reminders: ReminderSettings;
  water: WaterState;
  fired: FiredState;
}

/** Emitted by the backend every time the settings document is written. */
export const EVENT_SETTINGS = "animapet://settings-changed";

export const DEFAULT_REMINDERS: ReminderSettings = {
  sedentary: { enabled: false, intervalMin: 120 },
  water: { enabled: false, goal: 8 },
  lunch: { enabled: false, time: "12:00" },
  offWork: { enabled: false, time: "18:00" },
};

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function clampInt(raw: string, lo: number, hi: number, fallback: number): number {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/** Fill in defaults and drop counters left over from a previous day. */
function normalize(raw: Partial<SettingsState>): SettingsState {
  const rem: Partial<ReminderSettings> = raw.reminders ?? {};
  const day = today();
  const water = raw.water;
  const fired = raw.fired;
  return {
    reminders: {
      sedentary: { ...DEFAULT_REMINDERS.sedentary, ...rem.sedentary },
      water: { ...DEFAULT_REMINDERS.water, ...rem.water },
      lunch: { ...DEFAULT_REMINDERS.lunch, ...rem.lunch },
      offWork: { ...DEFAULT_REMINDERS.offWork, ...rem.offWork },
    },
    water:
      water && water.date === day && Number.isFinite(water.cups)
        ? { date: day, cups: water.cups }
        : { date: day, cups: 0 },
    fired:
      fired && fired.date === day
        ? { date: day, lunch: !!fired.lunch, offWork: !!fired.offWork }
        : { date: day, lunch: false, offWork: false },
  };
}

export async function loadSettings(): Promise<SettingsState> {
  let raw: Partial<SettingsState> = {};
  try {
    raw = JSON.parse(await invoke<string>("get_settings")) as Partial<SettingsState>;
  } catch {
    raw = {};
  }
  return normalize(raw);
}

export async function saveSettings(state: SettingsState): Promise<void> {
  await invoke("set_settings", { json: JSON.stringify(state) });
}
