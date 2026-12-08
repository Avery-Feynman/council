# The Council

A private chat room on your phone where you, ChatGPT, Claude, Gemini, Grok, Mistral and OpenRouter's free models talk together.

- **Chat mode.** Everyone answers in turn, and each member sees what the others said. `@Claude` asks one member. **Let them talk ↻** lets the members respond to each other without you.
- **Council mode.** A formal session in three steps:
  1. Sealed opening statements, written in parallel. No member sees the others.
  2. Cross-examination, citing each other's docket tags.
  3. A ruling from the Chair with a confidence level, consensus points, open disputes, a recorded dissent, and tappable receipts like `CLA·I`.
- **Seats.** Every seat has its own model and a charter you can edit. The defaults are Empiricist, Systems Analyst, Pragmatist, Contrarian, Historian and Ethicist. You can add, remove or re-power seats.
- **Photos and files.** Tap the paperclip to attach up to 4 photos, PDFs or text files per message. Members that can see images get the photos; text-only members are told an image was shared. PDF text is read on the phone; scanned PDFs have no text, so send photos of the pages instead.
- **Answer length.** The `Normal` chip cycles Brief → Normal → Deep, for chat replies, council statements and rulings.
- **Web research.** Turn on the `Web` chip and Gemini searches Google first, then posts a brief with sources that every member reads. It needs a Gemini key.
- **About me.** A few lines in Settings that every member reads. Keep private details out.
- **Omnibrain files.** Tap the room title → *Browse Omnibrain files* to attach up to 5 notes from your repo as background for that room.
- **Appeals.** Every ruling has *Challenge this ruling*, which runs an appeal round and a new ruling (stands / modified / overturned), and *Ask the dissenter to elaborate*.
- **Track record.** Rulings log checkable predictions. When they're due, mark them in ☰ → Track record. You get hit rate, calibration and a Brier score, overall and per member, saved to `council/track-record.md`.
- **Social pulse.** With the `Social` chip on, public Reddit, YouTube and TikTok posts about your question are pulled through your own Monid relay and shared with every member. Setup: [relay/README.md](relay/README.md).
- **Backup models.** If a free OpenRouter model or a Gemini model is unavailable, the app switches to another one and shows "via …" on the reply.
- **GitHub.** After every turn, each room is saved as Markdown to your repo (Omnibrain).
- **Privacy.** Everything stays on the phone: rooms, keys and settings. Each API key is sent only to its own company, and there is no server in between.
- **On-device seat (experimental).** A small open model can run on the phone itself through WebGPU.

## Install on your phone (about 10 minutes)

The app is a set of static files. It has to be served over https once so your phone can install it. GitHub Pages is free and you already use GitHub.

1. **Create a repo** on GitHub, for example `council`. It must be **public** for free Pages. Only the app code goes in it, never your keys.
2. **Upload these files** to the repo root with *Add file → Upload files*: `index.html`, `sw.js`, `manifest.webmanifest`, and the four `icon-*.png` files. Commit.
3. **Turn on Pages.** Go to *Settings → Pages → Build and deployment*, set Source to *Deploy from a branch*, choose `main` and `/ (root)`, and save. After a minute it's live at `https://<your-username>.github.io/council/`.
4. **Open that link on your phone and install it:**
   - **Android (Chrome):** ⋮ menu → *Add to Home screen* → *Install*.
   - **iPhone (Safari):** Share → *Add to Home Screen*.
5. **Open The Council from your home screen.** Tap ⚙ and paste your API keys:
   - OpenAI: platform.openai.com → API keys
   - Anthropic: console.anthropic.com → API keys
   - Google Gemini: aistudio.google.com → Get API key
   - xAI: console.x.ai → API keys
   - OpenRouter: openrouter.ai → Keys (free models ending in `:free`, about 50 requests a day)
   - Mistral: console.mistral.ai → API keys (API needs pay-as-you-go credits)

   Any subset works. Members without a key are skipped.

## Connect Omnibrain (GitHub auto-save)

1. On GitHub, go to *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*.
   - **Repository access:** *Only select repositories* → your Omnibrain repo.
   - **Permissions:** *Contents → Read and write*. Nothing else.
2. In the app, open ⚙ → *Save to GitHub* and fill in:
   - **Repository:** `owner/repo`
   - **Token:** the token you just created
   - **Branch:** usually `main`
   - **Folder:** `council` by default
3. Tap **Test connection**.

Each room becomes one file, such as `council/2026-12-03-solar-phasing-ab12cd.md`. It's updated after every turn, so the git history shows how the debate unfolded. Council rulings also include the verdict as a JSON block, so other agents can parse it. Attachments are saved next to it in `council/attachments/`: photos as JPEGs, documents as the extracted text.

## Notes

- **Models.** The defaults are `gpt-6.2-sol`, `claude-sonnet-5-5`, `gemini-3.8-flash` and `grok-4.7`. Tap the avatars → a seat → **List** to choose from the models your key can actually use. Providers rename models often, so this is the first thing to check if a member reports "doesn't know the model".
- **Cost.** You pay each provider for usage. A chat turn with four members costs very little. A full council session runs about nine calls and costs more. Cheaper models are a good choice for everyday chat seats.
- **On-device seat.** Turn on the "Local" seat to use it. It downloads 0.5–2 GB on first use and needs WebGPU: recent Chrome on Android, or Safari on iOS 26+. Expect it to be slow and much weaker than the cloud members.
- **Security.** Keys sit in the phone's browser storage for this site. Anything else you publish on the same `*.github.io` address can read that storage, so don't host untrusted pages there. To move devices, use *Export backup*. Keys and the token are deliberately left out of the backup.
- **Updates.** Replace `index.html` in the repo. The app picks up the new version the next time it's opened online.
