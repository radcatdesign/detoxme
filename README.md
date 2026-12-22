# Detox Me soft-launch page

The coming-soon landing page for the new Detox Me app from Silent Spring Institute. Designed and built by RADCAT.

Open `index.html` in a browser to view it. It's a single self-contained file: images, logos and scripts are inlined, and the only outside requests are Google Fonts (Nunito Sans), GSAP from jsDelivr and, when deployed, the assistant's `/api/assistant`.

## Edit and rebuild

Work in `src/`, then rebuild:

```
python3 tools/build.py .
```

That writes two files:

- `index.html`: the standalone page (commit this one)
- `dist/index.html`: the same page in the Claude artifact viewer's base document, for publishing as an artifact (ignored by git)

## Hosting

The page is hosted at https://detoxme-launchpad.vercel.app/landing/ from the [detoxme-launchpad](https://github.com/radcatdesign/detoxme-launchpad) repo. After a rebuild, copy it over and push that repo:

```
python3 tools/sync_launchpad.py . ../detoxme-launchpad
```

## What's where

- `src/index.template.html`: markup, styles and page scripts. Placeholders like `{{IMG_HERO}}`, `{{PRESS:cnn|CNN}}` and `{{TEAM:slug|XX}}` are filled in at build time.
- `src/anm.js`: the Annnimate motion components (GSAP), inlined at build. Local changes are marked `DM:`.
- `src/img/`: photos. Any `name.jpg` here is available as `{{IMG_NAME}}`.
- `src/img/press/`: "As featured in" logos.
- `src/img/team/`: researcher headshots, named by their silentspring.org profile slug. Missing ones fall back to initials.
- `src/lockup.svg`: the Detox Me lockup, exported as vector from the Figma Landing Page file. `src/assets.json` holds the mark and an older raster lockup, made by `tools/make_assets.py`.
- `src/assistant-kb.json`: everything the Detox Me assistant knows and says: answers, suggested questions, the rules it follows and the health-question guard.
- `api/assistant.js`: optional AI backend for the assistant (see below).

## Payments

Per SSI (Dec 9), nothing is bought on the website: the kit, the Personal Care Report and gifts are all handled in the Detox Me app, so every card points to the App Store and Google Play. The Stripe checkout and gift emails were taken off the page. `api/checkout.js`, `api/stripe-webhook.js` and `api/_lib/stripe.js` are still in the repo, unused, in case web checkout comes back.

## Newsletter

The "Stay connected" form at the bottom (and the header button that jumps to it) signs people up for Silent Spring's newsletter. Until SSI shares a form endpoint from its email platform, Sign up opens https://silentspring.org/sign-up in a new tab. To post emails straight to SSI's list, set `notifyEndpoint` in the `CONFIG` block near the bottom of `src/index.template.html`.

## The Detox Me assistant

The "Ask Detox Me" button opens a chat that answers questions about the app, the study and Silent Spring Institute, and links to resources. It never gives medical advice: questions about symptoms, treatment, test results, pregnancy, children's health or emergencies get a fixed reply pointing to a doctor, 911 or Poison Control, and never reach a model.

How it answers depends on where the page runs:

- **On a deployed site with `api/assistant.js`** (Vercel): Claude answers from `src/assistant-kb.json`. Set `ANTHROPIC_API_KEY` in the Vercel project settings to turn it on. `ASSISTANT_MODEL` overrides the default model (`claude-haiku-5-5`).
- **Inside Claude** (the artifact link): Claude answers using the viewer's own Claude account, after they allow it.
- **Anywhere else** (GitHub Pages, a plain file, or before the key is set): it matches the question to the closest FAQ answer.

To change what it says, edit `src/assistant-kb.json` and rebuild.

## Review comments

Press C (or tap the Comment pill, bottom left) to comment on any part of the page.

- In the Claude viewer, comments go into the artifact's own comment threads.
- On https://detoxme.vercel.app/ (this repo), comments are saved by `api/comments.js` in a Vercel Blob store connected to the `detoxme` project, and show as numbered pins while comment mode is on. Anyone with the link can comment, reply and resolve. Names are remembered in the browser.
- The pill only appears once the store is connected (Vercel sets `BLOB_READ_WRITE_TOKEN`). Set `COMMENTS_OFF=1` to switch commenting off, for example before the page goes public. If the store was made public instead of private, also set `COMMENTS_BLOB_ACCESS=public`.
- `GET /api/comments` returns every open thread as JSON.

## Explainer shot list

The shot list for the explainer film is at https://detoxme.vercel.app/explainer/ for client review, with the same Comment pill and C shortcut. It isn't linked from the landing page and asks search engines not to index it.

- `explainer/board.js` draws the page from data: the newest version saved through `api/board.js`, or `explainer/default.json` until one is saved. Shot times are worked out from durations, so moving a shot or changing a duration retimes everything after it.
- **Editing:** open `/explainer/?edit=<key>` once in a browser to unlock it there, then press E or tap Edit (bottom right). Text edits in place; shots move with Drag or Up and Down (the Script only view is the quickest place to rearrange); shots and sections can be added, duplicated and deleted; frames come from `explainer/frames/`. Changes save on their own. Undo and redo work while editing, and History brings back any saved version, or the original.
- **The edit key** is never stored in the repo: `api/board.js` keeps only its SHA-256. To change the key, set `BOARD_EDIT_KEY_SHA256` in Vercel to the new key's SHA-256 and redeploy.
- Every save is a new file in the Blob store (`boards/explainer/`), so nothing is overwritten.
- Comments are saved with the page's path, so shot list comments only show on `/explainer/` and landing page comments only on `/`. The comment tool's code is in `explainer/comments.js` and `explainer/comments.css`, copied from the landing page's; a change to one belongs in the other. Comments are off while editing.
- **Rewrite ideas:** in edit mode each text field gets a ✦ Rewrite button (on hover, or while you're in the field). It sends the text, the shot around it and the whole voiceover script to `api/rewrite.js`, which asks Claude for four alternatives; click one to swap it in. Chips (Shorter, Warmer and so on) or a typed direction steer it, and More ideas asks for different ones. The prompt and the copy rules it follows (no outcome promises, no fear, no other brands, no new claims, no em dashes) are in `api/_lib/rewrite-prompt.js`. It needs one of: `ANTHROPIC_API_KEY` in Vercel (model `REWRITE_MODEL`, default `claude-sonnet-5-5`), or Vercel AI Gateway credit on the team, which it reaches with the deployment's own OIDC token (model `REWRITE_GATEWAY_MODEL`, default `anthropic/claude-sonnet-5.5`). Only someone with the edit key can use it.
- New frames: add the JPEG (960 x 540) to `explainer/frames/` and its name to `FRAMES` in `explainer/board.js`.

## Terms page

The footer's Terms link opens `terms/` (relative, so it works at `/` here and at `/landing/` on the launchpad), the app's paid-feature terms as SSI sent them (Dec 22, from the app's terms for app review). Edit `src/terms.md` and rebuild the page with `python3 tools/build_terms.py .` (needs pandoc). The Word file had the effective date in brackets; the page shows it without them.

## QR scan tracking

The printed rack cards carry QR codes that point at `https://detoxmeapp.org/?c=<code>`:

| Code | Printed piece |
|---|---|
| `rc-a` | Rack card A (app) |
| `rc-d` | Rack card D (Exposure Project) |

- `vercel.json` sends any visit to `/?c=<code>` to `api/scan.js`. That saves one small file per scan in the project's Blob store (`scans/<code>/<day>/...`) and sends the visitor on to the page with UTM tags (`utm_source=rack_card&utm_medium=qr&utm_content=option_a`), so sign-ups and analytics carry the same source.
- See the counts at `/scans` (a table, by piece and by day in Eastern time) or `/scans?format=json`.
- Nothing about the visitor is kept: no IP address, no location, no cookie. Only the code, the time and iOS / Android / other.
- To track a new printed piece, add a line to `PIECES` in `api/scan.js` and make its QR code point at `/?c=<new-code>`. Codes not in the list are still counted.
- Counting only works on the domain that serves this project. The QR codes use `detoxmeapp.org`, so that domain has to point here.
- Codes starting with `test` are counted apart and left out of the total.

## Before launch

Open items are marked with `data-note` attributes in `src/index.template.html` (stripped from the built page). The main ones:

- The newsletter form hands off to silentspring.org/sign-up until `notifyEndpoint` is set (see Newsletter).
- The gift card photo is still the AI kit render. Swap in a photo of the real mailer and insert.
- The hero film needs `sizzleSrc` and captions in the same block. Until then the play button says the film is coming soon, and the poster is the hero photo.
- Copy marked as RADCAT drafts needs SSI and IRB sign-off.
- Turn review comments off (`COMMENTS_OFF=1`) on any public deployment.
