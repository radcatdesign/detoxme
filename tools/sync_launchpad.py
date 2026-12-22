"""Copy the built page, the terms page and the assistant backend into a checkout of radcatdesign/detoxme-launchpad,
which Vercel serves at https://detoxme-launchpad.vercel.app/landing/.

    python3 tools/build.py .
    python3 tools/sync_launchpad.py . ../detoxme-launchpad

Then commit and push the launchpad repo; Vercel deploys main on every push.
"""
import os
import shutil
import sys

root, launchpad = sys.argv[1], sys.argv[2]
assert os.path.exists(os.path.join(launchpad, "index.html")), "not a launchpad checkout: " + launchpad

os.makedirs(os.path.join(launchpad, "landing"), exist_ok=True)
os.makedirs(os.path.join(launchpad, "api", "_kb"), exist_ok=True)

shutil.copyfile(os.path.join(root, "index.html"), os.path.join(launchpad, "landing", "index.html"))
os.makedirs(os.path.join(launchpad, "landing", "terms"), exist_ok=True)
shutil.copyfile(os.path.join(root, "terms", "index.html"), os.path.join(launchpad, "landing", "terms", "index.html"))
shutil.copyfile(os.path.join(root, "src", "assistant-kb.json"), os.path.join(launchpad, "api", "_kb", "assistant-kb.json"))

# Same function, reading the knowledge file from api/_kb (underscored folders are not deployed as functions).
fn = open(os.path.join(root, "api", "assistant.js")).read()
old = 'require("../src/assistant-kb.json")'
assert fn.count(old) == 1
fn = fn.replace(old, 'require("./_kb/assistant-kb.json")')
fn = fn.replace("Answers come only from src/assistant-kb.json, the same file the page uses.",
                "Answers come only from _kb/assistant-kb.json, copied from the detoxme repo by tools/sync_launchpad.py.")
open(os.path.join(launchpad, "api", "assistant.js"), "w").write(fn)

# Checkout and the Stripe webhook, plus their shared helpers.
os.makedirs(os.path.join(launchpad, "api", "_lib"), exist_ok=True)
for rel in ("checkout.js", "stripe-webhook.js", os.path.join("_lib", "stripe.js")):
    shutil.copyfile(os.path.join(root, "api", rel), os.path.join(launchpad, "api", rel))
print("synced landing/index.html, landing/terms/ and api/ (assistant, checkout, stripe-webhook)")
