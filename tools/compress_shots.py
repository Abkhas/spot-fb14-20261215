# Compresses the captured screenshots under the competition's 256 KiB limit.
# The images keep their size (long side <= 1280, short side >= 480); only the PNG
# colour depth and palette shrink, the least lossy setting that fits is kept.
# Usage: python tools/compress_shots.py <dir>
import sys
from pathlib import Path

from PIL import Image

LIMIT = 256 * 1024
out = Path(sys.argv[1] if len(sys.argv) > 1 else "out/shots")

for path in sorted(out.glob("*.png")):
    if path.stat().st_size <= LIMIT:
        print(f"{path.name}: {path.stat().st_size} bytes, already under the limit")
        continue
    image = Image.open(path).convert("RGB")
    best = None
    for colors in (256, 192, 128, 96, 64):
        quantized = image.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        attempt = path.with_suffix(".try.png")
        quantized.save(attempt, optimize=True)
        if attempt.stat().st_size <= LIMIT:
            best = (colors, attempt)
            break
        attempt.unlink()
    if best is None:
        raise SystemExit(f"{path.name}: cannot get under {LIMIT} bytes without losing size")
    best[1].replace(path)
    print(f"{path.name}: {path.stat().st_size} bytes at {best[0]} colours")
