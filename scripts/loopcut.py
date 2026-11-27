#!/usr/bin/env python3
"""loopcut.py — find (and optionally apply) the best seamless loop window of a clip.

Usage:
  loopcut.py <in.mp4> [--apply <out.mp4>] [--step N] [--min-frames N] [--max-frames N]

Why this exists
---------------
Forcing the first and last frame to be identical (kf2v `--last-frame` with the same
image) makes wan3.0-video snap back to frame 0 in the final 1-2 frames instead of
returning there naturally. Adjacent-frame difference at that point spikes to several
times the surrounding motion, which the eye sees as "the clip flashes once at the
end". Frame-0 alignment looking fine is NOT enough -- that flash is inside the clip,
just before the loop.

Fix: generate a natural, evenly paced clip WITHOUT `--last-frame`, then cut a window
[a, a+P-1] whose last frame matches frame a as closely as an ordinary frame-to-frame
change would. `seam = mad(last, first)`; a window is good when `seam` is no larger
than the largest consecutive-frame difference *inside* the window (so the join is
masked by the clip's own motion). Windows that still contain a forced "snap" step
are rejected outright.

Analysis is done at two resolutions: a coarse pass (64px) for the O(N^2) window
search, and a finer pass (240px) for the consecutive-diff / snap detection, because
down-scaling hides the 1-2 frame snap (it makes the spike look like ordinary motion).

With `--apply` the window is re-encoded at visually-lossless quality (crf 10) so the
later `scripts/keyout.sh` keying step loses nothing.
"""
import subprocess
import statistics
import sys

SEARCH_WH = 64    # coarse resolution for the O(N^2) seam search
ANALYZE_WH = 240  # finer resolution for consecutive-diff + snap detection


def load(path, wh):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={wh}:{wh},format=gray",
         "-f", "rawvideo", "-"], capture_output=True).stdout
    sz = wh * wh
    return [raw[i:i + sz] for i in range(0, len(raw) - sz + 1, sz)]


def mad(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    path = sys.argv[1]
    apply_out = None
    step, min_p, max_p = 1, 45, 240
    if "--apply" in sys.argv:
        apply_out = sys.argv[sys.argv.index("--apply") + 1]
    if "--step" in sys.argv:
        step = int(sys.argv[sys.argv.index("--step") + 1])
    if "--min-frames" in sys.argv:
        min_p = int(sys.argv[sys.argv.index("--min-frames") + 1])
    if "--max-frames" in sys.argv:
        max_p = int(sys.argv[sys.argv.index("--max-frames") + 1])

    coarse = load(path, SEARCH_WH)
    fine = load(path, ANALYZE_WH)
    n = min(len(coarse), len(fine))
    if n < min_p + 2:
        print(f"{path}: only {n} frames, shorter than --min-frames {min_p}")
        sys.exit(1)

    cons_f = [mad(fine[i], fine[i + 1]) for i in range(n - 1)]
    med_f = statistics.median(cons_f)

    # A forced "snap" is a lone step that stands far above its own neighbourhood
    # (unlike real fast motion, which is a smooth peak with elevated neighbours).
    # Observed: snap ratio ~7x with a step of ~1.9, real motion peaks <=~3.2x, so a
    # 4.5x neighbourhood ratio plus a small absolute floor separates them cleanly.
    # The absolute multiple of the median is NOT usable here: the snap can be only
    # ~2.8x the median, right where normal fast motion also sits.
    def nb_med(i, r=8):
        lo = max(0, i - r)
        vals = cons_f[lo:i] + cons_f[i + 1:i + 1 + r]
        return statistics.median(vals) if vals else 0.0

    spike = [cons_f[i] > 4.5 * nb_med(i) and cons_f[i] > 1.0
             for i in range(len(cons_f))]

    cons_c = [mad(coarse[i], coarse[i + 1]) for i in range(n - 1)]

    best = None  # (score, P, a)
    for p in range(min_p, min(max_p, n - 1) + 1, step):
        for a in range(0, n - p, step):
            if any(spike[a:a + p]):  # window still contains a snap -> unusable
                continue
            seam_c = mad(coarse[a + p - 1], coarse[a])
            internal_c = max(cons_c[a:a + p])
            score = seam_c + 2.0 * max(0.0, seam_c - internal_c)
            if best is None or score < best[0]:
                best = (score, p, a)
    if best is None:
        print(f"{path}: no window free of snap steps; try a smaller --min-frames")
        sys.exit(1)

    _, p, a = best
    seam_f = mad(fine[a + p - 1], fine[a])
    internal_f = max(cons_f[a:a + p])
    spikes = [i for i, s in enumerate(spike) if s]

    print(f"{path.split('/')[-1]}: N={n} frames, median consecutive diff = {med_f:.2f} "
          f"(@{ANALYZE_WH}px)")
    if spikes:
        print(f"  forced snap step(s) excluded: f{spikes[0]}..f{spikes[-1] + 1} "
              f"(steps {spikes})")
    print(f"  best loop window: f{a}..f{a + p - 1}  ({p} frames = {p / 30:.2f}s)")
    print(f"  seam (last -> first)             = {seam_f:.2f}  ({seam_f / med_f:.2f}x median)")
    print(f"  max consecutive diff inside clip = {internal_f:.2f}  ({internal_f / med_f:.2f}x median)")
    if seam_f <= internal_f * 1.05:
        print("  => OK: the join is no bigger than the clip's own fastest frame change.")
    else:
        print("  => note: join exceeds internal max; consider a cross-dissolve fallback.")

    if apply_out:
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", path,
             "-vf", f"trim=start_frame={a}:end_frame={a + p},setpts=PTS-STARTPTS",
             "-c:v", "libx264", "-crf", "10", "-preset", "slow",
             "-pix_fmt", "yuv420p", "-an", apply_out],
            check=True)
        print(f"  wrote {apply_out} ({p} frames = {p / 30:.2f}s)")


main()
