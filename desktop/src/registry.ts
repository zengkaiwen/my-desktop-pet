import { invoke } from "@tauri-apps/api/core";

import type { ClipSource } from "./player";

/**
 * Animapet - the runtime action registry.
 *
 * Which actions exist is no longer hard-coded: the backend hands the front-end
 * one flat list of every imported action pack (`get_registry`). Importing or
 * removing a pack emits `animapet://registry-changed` so both windows can
 * re-pull it. See `docs/action-pack-design.md`.
 */

/** Where an action fires from; mirrors the Rust `trigger` field. */
export type Trigger = "boot" | "click" | "idle" | "timed" | "manual";

/** One playable action, mirroring `packs::Entry` in Rust. */
export interface Entry {
  /** `"<packId>.<actionId>"`; stable identity used by the tray menu. */
  key: string;
  packId: string;
  packName: string;
  species?: string;
  actionId: string;
  name: string;
  trigger: Trigger;
  looping: boolean;
  weight?: number;
  at?: string[];
  source: ClipSource;
}

/** Emitted by the backend whenever the set of installed packs changes. */
export const EVENT_REGISTRY = "animapet://registry-changed";

/** Fetch the full registry (every imported pack). */
export function getRegistry(): Promise<Entry[]> {
  return invoke<Entry[]>("get_registry");
}
