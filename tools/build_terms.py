"""Build terms/index.html from src/terms.md (the app's terms, as SSI sent them).

    python3 tools/build_terms.py .

Needs pandoc. Edit src/terms.md, never the built page.
"""
import os, re, subprocess, sys

root = sys.argv[1] if len(sys.argv) > 1 else "."
md = open(os.path.join(root, "src", "terms.md")).read()
md = md.replace("Effective date: \\[November 20, 2026\\]", "Effective date: November 20, 2026")
md = md.replace("handles *r*efunds", "handles refunds")  # stray italic in the Word file
body = subprocess.run(["pandoc", "-f", "markdown", "-t", "html5", "--no-highlight"], input=md, capture_output=True, text=True, check=True).stdout

title = re.search(r"<h3[^>]*>(.*?)</h3>", body, re.S).group(1)
title = re.sub(r"\s+", " ", title).strip()
body = re.sub(r"<h3[^>]*>.*?</h3>\s*", "", body, count=1, flags=re.S)
eff = re.search(r"<p>(Effective date:.*?)</p>", body, re.S).group(1)
body = re.sub(r"<p>Effective date:.*?</p>\s*", "", body, count=1, flags=re.S)
body = re.sub(r"<h4 id=\"([^\"]+)\">", r'<h2 id="\1">', body).replace("</h4>", "</h2>")
# italic one-line subheads become h3
body = re.sub(r"<p><em>([^<]+)</em></p>", r"<h3>\1</h3>", body)
body = re.sub(r"<p><em>([^<]*)</em>([^<]*)</p>", lambda m: "<h3>" + m.group(1) + m.group(2) + "</h3>", body)
body = re.sub(r"<p><em>(Both reports):</em></p>", r"<h3>\1</h3>", body)
body = re.sub(r"<table[^>]*>", '<div class="tw"><table class="stack">', body).replace("</table>", "</table></div>")
body = re.sub(r"\s*<colgroup>.*?</colgroup>", "", body, flags=re.S)
body = re.sub(r"(detoxme@silentspring\.org)(?![^<]*</a>)", r'<a href="mailto:\1">\1</a>', body)
body = body.replace("www.branyirb.com/concerns-about-research", '<a href="https://www.branyirb.com/concerns-about-research">www.branyirb.com/concerns-about-research</a>')
body = re.sub(r'<a\s+href="https://silentspring', '<a href="https://silentspring', body)
lockup = open(os.path.join(root, "src", "lockup.svg")).read().strip()
lockup = lockup.replace("<svg ", '<svg role="img" aria-label="Detox Me" ', 1)

page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Terms and Conditions | Detox Me</title>
<meta name="description" content="Terms and conditions for the paid features of the Detox Me app from Silent Spring Institute: My Personal Care Report and My Environment Report.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700;6..12,800&display=swap" rel="stylesheet">
<style>
:root{{--azure:#2962ff;--navy:#0e2b5c;--ink:#0b1a36;--muted:#4c5a78;--paper:#eef1f6;--line:#d8deea;--font:"Nunito Sans","Avenir Next",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}}
*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:#fff;color:var(--ink);font:400 17px/1.6 var(--font);-webkit-text-size-adjust:100%;overflow-x:clip}}
a{{color:var(--azure);text-underline-offset:3px}}
:focus-visible{{outline:3px solid var(--azure);outline-offset:2px}}
.wrap{{max-width:820px;margin:0 auto;padding:0 20px}}
header{{background:var(--navy);color:#fff;padding:28px 0 44px}}
.top{{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}}
.top svg{{width:180px;height:auto;display:block}}
.top a{{color:#fff;font-weight:700;font-size:15px;min-height:44px;display:inline-flex;align-items:center}}
h1{{font-size:clamp(32px,6vw,48px);line-height:1.08;margin:44px 0 0;font-weight:800;max-width:16em}}
.eff{{margin:14px 0 0;color:#c9d6f5;font-size:16px}}
main{{padding:12px 0 72px}}
h2{{font-size:24px;line-height:1.2;font-weight:800;margin:44px 0 10px;scroll-margin-top:16px}}
h3{{font-size:18px;font-weight:800;margin:26px 0 6px}}
p,li{{max-width:68ch}}
ul{{padding-left:1.2em}}li{{margin:6px 0}}li p{{margin:0}}
.tw{{margin:18px 0;border:1px solid var(--line);border-radius:12px;overflow:hidden}}
table{{width:100%;border-collapse:collapse;font-size:15px;line-height:1.45}}
th{{background:var(--paper);text-align:left;font-weight:800;padding:12px 14px;vertical-align:bottom}}
td{{padding:12px 14px;border-top:1px solid var(--line);vertical-align:top}}
footer{{background:var(--paper);padding:28px 0;color:var(--muted);font-size:15px}}
footer p{{margin:0}}
@media(max-width:640px){{.stack thead{{display:none}}.stack tr{{display:grid;padding:10px 0;border-top:1px solid var(--line)}}.stack tr:first-child{{border-top:0}}.stack td{{display:flow-root;border:0;padding:3px 14px;padding-inline-start:calc(7.5em + 14px)}}.stack td::before{{content:attr(data-l);float:inline-start;width:7em;margin-inline-start:-7.5em;font-weight:800;color:var(--muted)}}.stack td:empty{{display:none}}}}
</style>
</head>
<body>
<header>
<div class="wrap">
<div class="top"><a href="../" aria-label="Detox Me home">{lockup}</a><a href="../">Back to Detox Me</a></div>
<h1>{title}</h1>
<p class="eff">{eff}</p>
</div>
</header>
<main class="wrap">
{body}
</main>
<footer><div class="wrap"><p>© 2026 Silent Spring Institute · <a href="mailto:detoxme@silentspring.org">detoxme@silentspring.org</a></p></div></footer>
<script>
for(const t of document.querySelectorAll("table.stack")){{const h=[...t.querySelectorAll("thead th")].map(th=>th.textContent.trim());for(const r of t.querySelectorAll("tbody tr"))[...r.cells].forEach((c,i)=>c.dataset.l=h[i]||"")}}
</script>
</body>
</html>
"""
os.makedirs(os.path.join(root, "terms"), exist_ok=True)
open(os.path.join(root, "terms", "index.html"), "w").write(page)
print("wrote terms/index.html")
