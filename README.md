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

## The Detox Me assistant

The "Ask Detox Me" button opens a chat that answers questions about the app, the study and Silent Spring Institute, and links to resources. It never gives medical advice: questions about symptoms, treatment, test results, pregnancy, children's health or emergencies get a fixed reply pointing to a doctor, 911 or Poison Control, and never reach a model.

How it answers depends on where the page runs:

- **On a deployed site with `api/assistant.js`** (Vercel): Claude answers from `src/assistant-kb.json`. Set `ANTHROPIC_API_KEY` in the Vercel project settings to turn it on. `ASSISTANT_MODEL` overrides the default model (`claude-haiku-5-5`).
- **Inside Claude** (the artifact link): Claude answers using the viewer's own Claude account, after they allow it.
- **Anywhere else** (GitHub Pages, a plain file, or before the key is set): it matches the question to the closest FAQ answer.

To change what it says, edit `src/assistant-kb.json` and rebuild.

## Before launch

Open items are marked with `data-note` attributes in `src/index.template.html` (stripped from the built page). The main ones:

- The notify form posts nowhere yet. Set `notifyEndpoint` in the `CONFIG` block near the bottom of `src/index.template.html`.
- The hero film needs `sizzleSrc` and captions in the same block. Until then the play button says the film is coming soon, and the poster is the hero photo.
- The kit photo in the gifting section is an AI placeholder render. Replace `src/img/kit.jpg` with a real photo of the kit.
- Copy marked as RADCAT drafts needs SSI and IRB sign-off.
- Researcher headshots still need to be pulled from silentspring.org.
- Fill in the IRB name and protocol number in the footer.
