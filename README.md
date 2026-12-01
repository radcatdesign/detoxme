# Detox Me soft-launch page

The coming-soon landing page for the new Detox Me app from Silent Spring Institute. Designed and built by RADCAT.

Open `index.html` in a browser to view it. It's a single self-contained file: images, logos and scripts are inlined, and the only outside requests are Google Fonts (Nunito Sans) and GSAP from jsDelivr.

## Edit and rebuild

Work in `src/`, then rebuild:

```
python3 tools/build.py .
```

That writes two files:

- `index.html`: the standalone page (commit this one)
- `dist/index.html`: the same page without the `<html>`/`<head>` wrapper, for publishing as a Claude artifact (ignored by git)

## What's where

- `src/index.template.html`: markup, styles and page scripts. Placeholders like `{{IMG_HERO}}`, `{{PRESS:cnn|CNN}}` and `{{TEAM:slug|XX}}` are filled in at build time.
- `src/anm.js`: the Annnimate motion components (GSAP), inlined at build. Local changes are marked `DM:`.
- `src/img/`: photos. Any `name.jpg` here is available as `{{IMG_NAME}}`.
- `src/img/press/`: "As featured in" logos.
- `src/img/team/`: researcher headshots, named by their silentspring.org profile slug. Missing ones fall back to initials.
- `src/assets.json`: the Detox Me lockup and mark, made by `tools/make_assets.py`.

## Before launch

Turn on **Review notes** in the top bar to see every open item on the page. The main ones:

- The notify form posts nowhere yet. Set `notifyEndpoint` in the `CONFIG` block near the bottom of `src/index.template.html`.
- The film player needs `sizzleSrc`, captions and a poster in the same block.
- The kit photo in the gifting section is an AI placeholder render. Replace `src/img/kit.jpg` with a real photo of the kit.
- Copy marked as RADCAT drafts needs SSI and IRB sign-off.
- Researcher headshots still need to be pulled from silentspring.org.
- Fill in the IRB name and protocol number in the footer.
