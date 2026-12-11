import { invoke } from "@tauri-apps/api/core";

/**
 * 小宠 "关于" window: the app logo and the current version.
 *
 * Opened from the tray ("关于小宠").
 */

const versionEl = document.getElementById("about-version")!;

async function boot(): Promise<void> {
  try {
    const version = await invoke<string>("get_app_version");
    versionEl.textContent = `版本 ${version}`;
  } catch (err) {
    console.error("version fetch failed", err);
  }
}

void boot();
