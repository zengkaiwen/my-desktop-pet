#!/usr/bin/env bash
# 绿幕抠像 -> 透明背景视频 (720x720) + 棋盘格预览
# 用法: keyout.sh <in.mp4> <out_base> [keycolor|auto] [similarity] [blend] [--frames]
#   keycolor: 生成视频中实际背景绿色; 默认 auto = 自动取样左上角背景
#   similarity 必须落在安全区间(~0.03-0.10): 过大会把主体一起抠掉! 默认 0.08
#   说明: 本机 ffmpeg(libvpx) 无法编码 VP9/VP8 alpha, 故用 MOV 系列承载 alpha
set -euo pipefail

IN="${1:?usage: keyout.sh <in.mp4> <out_base> [keycolor|auto] [similarity] [blend] [--frames]}"
OUT="${2:?output basename}"
KEY="${3:-auto}"
SIM="${4:-0.08}"
BLEND="${5:-0.05}"
WANT_FRAMES="${6:-}"
SIZE=720

if [ "$KEY" = "auto" ]; then
  KEY="0x$(ffmpeg -v error -i "$IN" -frames:v 1 -vf "crop=60:60:0:0,scale=1:1" -f rawvideo -pix_fmt rgb24 - | xxd -p | tr 'a-f' 'A-F')"
  echo "keyout: auto-detected background key color = $KEY"
fi

mkdir -p "$(dirname "$OUT")"

# Optional watermark removal. The video backend stamps a fixed "AI生成" label in
# the bottom-right corner that `--watermark false` does not suppress. The framing
# rules guarantee that corner is empty green, so we simply fill it with the key
# colour (before chromakey) and let the keying make it transparent. Coordinates
# are expressed relative to the 720x720 output so they work at any source size.
# Enable with WM=1 for clips that actually carry the label.
WM_STEP=""
if [ "${WM:-0}" = "1" ]; then
  WM_STEP="drawbox=x=iw*582/720:y=ih*676/720:w=iw*138/720:h=ih*44/720:color=${KEY}:t=fill,"
  echo "keyout: watermark mask ON (582,676 -> 720,720 in output space)"
fi

V="${WM_STEP}chromakey=${KEY}:${SIM}:${BLEND},despill=type=green,scale=${SIZE}:${SIZE}"

# 1) HEVC + alpha —— 主产物 (macOS 原生, 体积小, 保留透明)
# -tag:v hvc1 is REQUIRED: VideoToolbox/AVFoundation refuses to decode HEVC
# tagged `hev1` (in-band parameter sets) with "decoder not found", which is
# exactly what WKWebView/Safari hit. With `hvc1` the alpha track decodes and
# renders transparent.
ffmpeg -y -loglevel error -i "$IN" -vf "${V},format=yuva420p" \
  -c:v hevc_videotoolbox -alpha_quality 0.7 -tag:v hvc1 -pix_fmt yuva420p -an "$OUT.mov"

# 2) PNG(MOV, rgba) —— 无损备份, QuickTime/NLE 可用
ffmpeg -y -loglevel error -i "$IN" -vf "${V},format=rgba" \
  -c:v png -an "$OUT.png.mov"

# 3) PNG 序列 —— 通用兜底 (可选, 任何渲染器都能逐帧播放)
if [ "$WANT_FRAMES" = "--frames" ]; then
  mkdir -p "$OUT.frames"
  ffmpeg -y -loglevel error -i "$IN" -vf "${V},format=rgba" "$OUT.frames/%04d.png"
fi

# 4) 棋盘格预览 mp4 —— 直接叠加 alpha 源 (不再重新抠像)
ffmpeg -y -loglevel error -i "$OUT.mov" -f lavfi -i \
  "color=c=gray:s=${SIZE}x${SIZE}:r=30,format=rgb24,geq=r='if(mod(floor(X/45)+floor(Y/45),2),210,150)':g='if(mod(floor(X/45)+floor(Y/45),2),210,150)':b='if(mod(floor(X/45)+floor(Y/45),2),210,150)'" \
  -filter_complex "[1:v][0:v]overlay=shortest=1,format=yuv420p" \
  -c:v libx264 -crf 18 -pix_fmt yuv420p -an "$OUT.preview.mp4"

# 5) 自检 —— 主体必须保留不透明像素 (防止 similarity 过大把主体一起抠掉)
OP=$(ffmpeg -v error -i "$OUT.mov" -frames:v 1 -f rawvideo -pix_fmt rgba - 2>/dev/null | \
  python3 -c "import sys;a=sys.stdin.buffer.read()[3::4];print(round(sum(1 for x in a if x>200)/max(1,len(a))*100,2))")
echo "keyout: opaque(subject) = ${OP}% (expect ~10-40%)"
awk -v o="$OP" 'BEGIN{ if (o+0 < 2.0) { print "keyout: ERROR subject alpha is empty -> subject was keyed out. Lower similarity." > "/dev/stderr"; exit 1 } }'

echo "done: $OUT.mov / $OUT.png.mov / $OUT.preview.mp4"
