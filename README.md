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

## Payments (Stripe) and gift emails (Resend)

"Buy now" on My Environment Report and "Send a gift" open Stripe Checkout for $449 through `api/checkout.js`. When a payment completes, Stripe calls `api/stripe-webhook.js`, which emails an enrollment code (`DM-XXXX-XXXX`) through Resend:

- **Buying for yourself:** the buyer gets the code and next steps.
- **Gift:** the recipient gets the buyer's personal message, the code and a "Claim your kit" link back to this page, which greets them with their code. The buyer gets a confirmation. The code, names, email and message are also saved on the payment in Stripe, so SSI can match codes to payments.

Inside the Claude viewer the buttons point to the live page instead, since payments only run on the hosted site.

To switch it on, add these in the Vercel project's environment variables, then redeploy:

| Variable | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | SSI's Stripe secret key. Use the `sk_test_` key until launch; the page shows "Test mode" while it's set. |
| `STRIPE_WEBHOOK_SECRET` | From the webhook endpoint you add in Stripe: URL `https://detoxme-launchpad.vercel.app/api/stripe-webhook`, event `checkout.session.completed`. |
| `RESEND_API_KEY` | From Resend. |
| `EMAIL_FROM` | Sender on a domain verified in Resend, e.g. `Detox Me <hello@yourdomain.org>`. |
| `STRIPE_PRICE_ID` | Optional. A price made in the Stripe dashboard, used instead of the built-in $449. |
| `ENROLL_URL` | Optional. Where the gift link points, once the app has a page for redeeming codes. |

Test card: `4242 4242 4242 4242`, any future date, any CVC. The app still needs to accept these codes at enrollment; that part is SSI's.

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

- The notify form posts nowhere yet. Set `notifyEndpoint` in the `CONFIG` block near the bottom of `src/index.template.html`.
- The hero film needs `sizzleSrc` and captions in the same block. Until then the play button says the film is coming soon, and the poster is the hero photo.
- The kit photo in the gifting section is an AI placeholder render. Replace `src/img/kit.jpg` with a real photo of the kit.
- Copy marked as RADCAT drafts needs SSI and IRB sign-off.
- Fill in the IRB name and protocol number in the footer.
- Turn review comments off (`COMMENTS_OFF=1`) on any public deployment.
