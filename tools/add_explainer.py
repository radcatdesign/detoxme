"""Copy the explainer shot list into explainer/ so it is served at /explainer/ with review comments.

    python3 tools/add_explainer.py <board folder> .

<board folder> holds the shot list's index.html and its frames/ folder (as built for the Claude
artifact). This copies the frames, and writes explainer/index.html with three additions: a noindex
tag, the comment styles (explainer/comments.css) and the comment pill plus its script
(explainer/comments.js). Edit those two files by hand; this script never overwrites them.
"""
import pathlib
import shutil
import sys

board = pathlib.Path(sys.argv[1])
root = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ".")
out = root / "explainer"
out.mkdir(exist_ok=True)

html = (board / "index.html").read_text(encoding="utf-8")

HEAD = (
    '<meta name="robots" content="noindex,nofollow">\n'
    '<link rel="stylesheet" href="comments.css">\n'
)
CHAT = (
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'
    '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-7.5L7 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/>'
    '<path d="M8 10h8M8 13h5"/></svg>'
)
BODY = (
    '<button class="cm-hint" id="cm-hint" type="button" aria-pressed="false" aria-keyshortcuts="C" hidden>'
    + CHAT + "<span>Comment</span><kbd>C</kbd></button>\n"
    '<div class="cm-bar" id="cm-bar" role="status" hidden><span><span class="cm-long">Click anything to leave a comment</span>'
    '<span class="cm-short">Tap to comment</span></span><span class="cm-esc"><kbd>Esc</kbd></span><button type="button">Done</button></div>\n'
    '<div class="cm-outline" id="cm-outline" aria-hidden="true" hidden></div>\n'
    '<div class="cm-toast" id="cm-toast" role="status" hidden></div>\n'
    '<script src="comments.js"></script>\n'
)

assert html.count("</head>") == 1 and html.count("</body>") == 1
html = html.replace("</head>", HEAD + "</head>").replace("</body>", BODY + "</body>")
(out / "index.html").write_text(html, encoding="utf-8")

frames = out / "frames"
if frames.exists():
    shutil.rmtree(frames)
shutil.copytree(board / "frames", frames)
print("wrote", out / "index.html", len(html), "bytes;", len(list(frames.iterdir())), "frames")
