import base64, json, os, re, sys
root = sys.argv[1]
a = json.load(open(f"{root}/src/assets.json"))
s = open(f"{root}/src/index.template.html").read()
# The lockup comes from Figma as vector (src/lockup.svg); assets.json keeps the old raster as a fallback.
if os.path.exists(f"{root}/src/lockup.svg"):
    svg = open(f"{root}/src/lockup.svg").read()
    vb = re.search(r'viewBox="([^"]+)"', svg).group(1).split()
    a["lockup"] = "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()
    a["lockup_w"], a["lockup_h"] = vb[2], vb[3]
for k, v in {"LOCKUP": a["lockup"], "LOCKUP_W": str(a["lockup_w"]), "LOCKUP_H": str(a["lockup_h"]),
             "MARK_PATHS": a["mark_paths"], "MARK_VB": a["mark_vb"]}.items():
    s = s.replace("{{" + k + "}}", v)
import base64, glob, os
for f in glob.glob(f"{root}/src/img/*.jpg") + glob.glob(f"{root}/src/img/*.png") + glob.glob(f"{root}/src/img/*.webp"):
    key = "IMG_" + os.path.splitext(os.path.basename(f))[0].upper()
    mime = {".png": "image/png", ".webp": "image/webp"}.get(os.path.splitext(f)[1], "image/jpeg")
    s = s.replace("{{" + key + "}}", f"data:{mime};base64," + base64.b64encode(open(f, "rb").read()).decode())
import re, math
def logo_ratio(f):
    if f.endswith(".svg"):
        vb = re.search(r'viewBox="([^"]+)"', open(f).read()).group(1).split()
        return float(vb[2]) / float(vb[3])
    from PIL import Image
    w, h = Image.open(f).size
    return w / h
def press(m):
    slug, name = m.group(1), m.group(2)
    for ext, mime in (("svg", "image/svg+xml"), ("png", "image/png")):
        f = f"{root}/src/img/press/{slug}.{ext}"
        if os.path.exists(f):
            # Same visual area for every mark: wide wordmarks run shorter, compact marks taller.
            boost = {"oprah-daily": 1.18}.get(slug, 1)  # thin script reads small
            h = round(min(40, max(15, boost * math.sqrt(2600 / logo_ratio(f)))))
            return (f'<img src="data:{mime};base64,{base64.b64encode(open(f, "rb").read()).decode()}" '
                    f'alt="{name}" style="--logo-h: {h}px" loading="lazy">')
    return f'<span class="press-name">{name}</span>'
s = re.sub(r"\{\{FILE:([\w.-]+)\}\}", lambda m: open(f"{root}/src/{m.group(1)}").read(), s)
def team(m):
    slug, initials, remote = m.group(1), m.group(2), m.group(3)
    for ext, mime in (("jpg", "image/jpeg"), ("png", "image/png")):
        f = f"{root}/src/img/team/{slug}.{ext}"
        if os.path.exists(f):
            return f'<img class="person-img" src="data:{mime};base64,{base64.b64encode(open(f, "rb").read()).decode()}" alt="" width="56" height="56" loading="lazy">'
    if remote:
        # Headshot straight from silentspring.org; falls back to initials if it can't load.
        return (f'<img class="person-img" src="{remote}" alt="" width="56" height="56" loading="lazy" referrerpolicy="no-referrer" '
                f'data-initials="{initials}" onerror="var s=document.createElement(\'span\');s.className=\'person-photo\';s.setAttribute(\'aria-hidden\',\'true\');s.textContent=this.dataset.initials;this.replaceWith(s)">')
    return f'<span class="person-photo" aria-hidden="true">{initials}</span>'
s = re.sub(r"\{\{TEAM:([a-z0-9-]+)\|([A-Z]{2})(?:\|([^}]+))?\}\}", team, s)
s = re.sub(r"\{\{PRESS:([a-z0-9-]+)\|([^}]+)\}\}", press, s)
assert "{{" not in s
# Review notes live in the source only.
s = re.sub(r'\s+data-note="[^"]*"', "", s)
os.makedirs(f"{root}/dist", exist_ok=True)
# Claude artifact copy: the page inside the viewer's own base document, in the exact shape the
# artifact host uses, so a republish replaces it instead of nesting a second <html>.
ARTIFACT_SHELL = ('<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
    'html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}'
    'img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>\n')
open(f"{root}/dist/index.html", "w").write(ARTIFACT_SHELL + s + "\n</body></html>\n")
# Standalone page at the repo root: opens directly in a browser and works on GitHub Pages.
open(f"{root}/index.html", "w").write(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + s + "</body></html>")
print("built", len(s), "bytes")
