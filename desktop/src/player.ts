/**
 * Animapet - transparent clip playback.
 *
 * Every clip is a 720x720 video carrying a real alpha channel (HEVC `.mov`,
 * yuva420p). Playback is delegated to a native <video> element so decoding runs
 * on the GPU/VideoToolbox - painting decoded WebP frames by hand on a canvas was
 * what made the pet stutter.
 *
 * The assets are served over the in-app `tauri://localhost` scheme, which does
 * not implement HTTP Range requests; a <video> pointed straight at such a URL
 * cannot reliably seek or loop. Each clip is therefore fetched once into a Blob
 * and played from a `blob:` URL, which is fully seekable and needs no range.
 */

/** Deployed clip URL -> object URL holding the whole file in memory. */
const blobs = new Map<string, Promise<string>>();

function clipSrc(url: string): Promise<string> {
  let pending = blobs.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => URL.createObjectURL(blob))
      .catch((err: unknown) => {
        blobs.delete(url); // let a later switch retry
        console.error(`clip fetch failed: ${url}`, err);
        return url; // last resort: let the element try the raw URL
      });
    blobs.set(url, pending);
  }
  return pending;
}

/** Warm the blob cache for a clip so the first switch is instant. */
export function prefetch(url: string): Promise<void> {
  return clipSrc(url).then(() => undefined);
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

  /** Load `url` and start playing; resolves once the first frame is decodable. */
  async load(url: string): Promise<void> {
    this.token += 1;
    const token = this.token;

    const src = await clipSrc(url);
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
      console.error(`clip play failed: ${url}`, err);
    }
  }

  unload(): void {
    this.token += 1;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
  }
}
