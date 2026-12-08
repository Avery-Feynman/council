# Social pulse relay

A tiny Cloudflare Worker that lets The Council pull public Reddit, YouTube and TikTok posts through **Monid's free social API**.

Why it's needed: Monid's API doesn't accept calls from browser apps, so the relay sits in between. It keeps your Monid key on Cloudflare, never on your phone. It also only answers The Council's web address, and only when your relay password is included. By default it only allows Monid's free `/free/…` endpoints, so it can't spend your Monid credit.

Cloudflare's free plan is plenty. Free Monid limits: 50 calls an hour and 200 a day across Reddit, YouTube and TikTok. One Social pulse uses up to 3 calls, one per platform.

## Setup (about 15 minutes, works on a phone)

### 1. Get a Monid key
1. Open **app.monid.ai** and sign up.
2. Go to **Access → API keys**, create a key, and copy it (`monid_live_…`).

### 2. Make a relay password
In The Council, open ⚙ → **Social pulse** → **Relay password** and tap **New**. That makes a strong password and copies it. Keep it handy for step 4.

### 3. Deploy the relay on Cloudflare
1. Open **dash.cloudflare.com** and sign up (free).
2. Go to **Compute (Workers) → Workers & Pages → Create**. Exact menu names can differ slightly.
3. Choose **Import a repository**, connect GitHub, and pick **Avery-Feynman/council**.
4. Set the **root directory** (or path) to `relay`, keep the defaults, and deploy.

   If importing isn't offered, choose **Start with Hello World**, deploy it, tap **Edit code**, replace everything with the contents of `relay/worker.js`, and deploy again.
5. Copy the Worker's address, for example `https://council-social.<your-name>.workers.dev`.

### 4. Add the secrets
In the Worker, go to **Settings → Variables and Secrets** and add two variables, choosing type **Secret** for both:
- `MONID_KEY`: your Monid key from step 1.
- `RELAY_TOKEN`: the password from step 2.

Then deploy again so the secrets take effect.

### 5. Connect the app
1. In The Council, open ⚙ → **Social pulse**.
2. Paste the Worker address into **Relay address**. The password field should already hold the one from step 2.
3. Tap **Test relay**. You should see "Relay works and Monid accepted the key ✓".
4. Close Settings and turn on the **Social** chip next to Web.

## Using it
With **Social** on, every message you send first pulls a handful of recent public posts about it from Reddit, YouTube and TikTok. Those posts are shown in the room with links, and every member reads them before answering, in Chat or Council. Turn the chip off when you don't need it, to save your daily limit.

## If something goes wrong
- **"Wrong or missing relay token":** the password in the app and `RELAY_TOKEN` don't match.
- **"Monid rejected MONID_KEY":** recopy the key from app.monid.ai.
- **"free limit reached for now (429)":** wait for the hourly or daily reset at 00:00 UTC.
- **"This origin is not allowed":** you're opening the app from a different address. Add it to `ALLOWED_ORIGINS` in `wrangler.toml`, or as a plain variable in Cloudflare.
