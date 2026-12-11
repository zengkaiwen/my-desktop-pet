/**
 * 小宠 - transparent clip playback.
 *
 * Every clip is a 720x720 video carrying a real alpha channel (HEVC `.mov`,
 * yuva420p). Playback is delegated to a native <video> element so decoding runs
 * on the GPU/VideoToolbox - painting decoded WebP frames by hand on a canvas was
 * what made the pet stutter.
 *
 * Every clip comes from an imported action pack, which lives in the app data
 * dir outside `frontendDist`; its bytes are read over IPC.
 *
 * The in-app scheme does not implement HTTP Range requests, so a <video>
 * pointed straight at it cannot reliably seek or loop. Each clip is therefore
 * read once into a Blob and played from a `blob:` URL, which is fully seekable.
 */

import { invoke } from "@tauri-apps/api/core";

/** Where a clip's bytes come from; mirrors `packs::Source` in Rust. */
export interface ClipSource {
  /** Always `"pack"` (read over IPC from the app data dir). */
  kind: "pack";
  /** Path relative to the pack dir. */
  file: string;
  packId: string;
}

/** Stable cache key for a source; also identifies a clip in logs. */
function sourceKey(source: ClipSource): string {
  return `pack:${source.packId}:${source.file}`;
}

/**
 * MIME type for a clip file. WKWebView refuses a `blob:` whose type is empty
 * (`MEDIA_ERR_SRC_NOT_SUPPORTED`), so the Blob has to carry the right type —
 * the built-in path got it for free from the asset protocol's Content-Type.
 */
function mimeFor(file: string): string {
  const ext = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  switch (ext) {
    case "mov":
      return "video/quicktime";
    case "webm":
      return "video/webm";
    case "mp4":
    case "m4v":
      return "video/mp4";
    default:
      return "video/quicktime";
  }
}

/** Resolved object URL per source key, so a clip is only read once. */
const blobs = new Map<string, Promise<string>>();

function readBlob(source: ClipSource): Promise<Blob> {
  return invoke<ArrayBuffer>("read_action_asset", {
    packId: source.packId,
    file: source.file,
  }).then((buf) => new Blob([buf], { type: mimeFor(source.file) }));
}

function clipSrc(source: ClipSource): Promise<string> {
  const key = sourceKey(source);
  let pending = blobs.get(key);
  if (!pending) {
    pending = readBlob(source)
      .then((blob) => URL.createObjectURL(blob))
      .catch((err: unknown) => {
        blobs.delete(key); // let a later switch retry
        console.error(`clip fetch failed: ${key}`, err);
        return source.file; // last resort: let the element try the raw path
      });
    blobs.set(key, pending);
  }
  return pending;
}

/** Drop cached clips that came from `packId` (used when a pack is re-imported). */
export function forgetPack(packId: string): void {
  const prefix = `pack:${packId}:`;
  for (const key of [...blobs.keys()]) {
    if (key.startsWith(prefix)) blobs.delete(key);
  }
}

/** Warm the blob cache for a clip so the first switch is instant. */
export function prefetchSource(source: ClipSource): Promise<void> {
  return clipSrc(source).then(() => undefined);
}

/**
 * One stacked playback layer. The active layer fades in while the previous one
 * fades out (see `.stage` in styles.css).
 */
export class Stage {
  private readonly root: HTMLElement;
  private readonly video: HTMLVideoElement;
  /** Bumped on every load/unload so stale async work can bail out. */
  private token = 0;

  constructor(root: HTMLElement) {
    const video = document.createElement("video");
    video.className = "clip";
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = "auto";
    video.autoplay = false;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("disablepictureinpicture", "");
    root.append(video);
    this.root = root;
    this.video = video;
  }

  setVisible(on: boolean): void {
    this.root.classList.toggle("on", on);
  }

  /** Load `source` and start playing; resolves once the first frame is decodable. */
  async load(source: ClipSource): Promise<void> {
    this.token += 1;
    const token = this.token;

    const src = await clipSrc(source);
    if (token !== this.token) return;

    const video = this.video;
    const ready = new Promise<void>((resolve) => {
      const done = (): void => resolve();
      video.addEventListener("loadeddata", done, { once: true });
      video.addEventListener("error", done, { once: true });
      window.setTimeout(done, 700); // never stall a switch on a slow first frame
    });

    video.src = src;
    video.load();
    await ready;
    if (token !== this.token) return;

    try {
      await video.play();
    } catch (err) {
      console.error(`clip play failed: ${sourceKey(source)}`, err);
    }
  }

  unload(): void {
    this.token += 1;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
  }
}
