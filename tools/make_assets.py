import base64, io, json, sys
import numpy as np
from PIL import Image
from skimage import measure

SRC = sys.argv[1]
OUT = sys.argv[2]

def blue_alpha(img):
    a = np.asarray(img.convert("RGB")).astype(float)
    r = a[..., 0]
    alpha = np.clip((255 - r) / 214.0, 0, 1)
    return alpha

# Lockup: alpha mask PNG (recolor via CSS mask)
lock = Image.open(f"{SRC}/crop_lockup.png")
al = blue_alpha(lock)
rgba = np.zeros((*al.shape, 4), dtype=np.uint8)
rgba[..., 3] = (al * 255).astype(np.uint8)
buf = io.BytesIO()
Image.fromarray(rgba).save(buf, "PNG", optimize=True)
lockup_uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

# Mark: trace to SVG path
mark = Image.open(f"{SRC}/crop_mark.png")
scale = 6
big = mark.resize((mark.width * scale, mark.height * scale), Image.LANCZOS)
alpha = blue_alpha(big)
alpha = np.pad(alpha, 2)
contours = measure.find_contours(alpha, 0.5)
paths = []
for c in contours:
    if len(c) < 40:
        continue
    poly = measure.approximate_polygon(c, tolerance=1.2)
    pts = [(x / scale, y / scale) for y, x in poly]
    d = "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in pts) + "Z"
    paths.append(d)
w, h = mark.width + 4 / scale, mark.height + 4 / scale
svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}">'
    f'<path fill="currentColor" fill-rule="evenodd" d="{" ".join(paths)}"/></svg>'
)
with open(f"{OUT}/logomark.svg", "w") as f:
    f.write(svg)
with open(f"{OUT}/assets.json", "w") as f:
    json.dump({"lockup": lockup_uri, "lockup_w": lock.width, "lockup_h": lock.height,
               "mark_paths": " ".join(paths), "mark_vb": f"0 0 {w:.1f} {h:.1f}",
               "shapes": len(paths)}, f)
print("shapes:", len(paths), "svg bytes:", len(svg), "lockup bytes:", len(lockup_uri))
