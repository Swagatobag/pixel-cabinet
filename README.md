# PIXEL CABINET — HTML5 Retro Arcade

Six polished, viral HTML5 retro arcade games built with pure **HTML5 Canvas**, **Vanilla CSS**, and a procedural **Web Audio 8-bit chiptune synthesizer** — zero frameworks, zero build step, instant load on Vercel.

![PIXEL CABINET Hero](assets/arcade-hero.jpg)

## Included Games

| Cabinet | Genre | Viral Twist |
| :--- | :--- | :--- |
| **SNAKE: OVERDRIVE** | Action / Reflex | Hold `Space`/`Shift` for 2× boost, golden timed apples, combo bar, and Portal Walls mode |
| **ASTEROID DRIFT** | Vector Shooter | Splitting asteroids, hunter UFO saucers, rapid-fire mode, and emergency Shield Warp (`Shift`) |
| **BRICK BREAKER: BLITZ** | Arcade Action | 5 handcrafted stages, TNT chain explosions, armored bricks, multiball, wide paddle, laser & fireball powerups |
| **CHROME FLAP: SKYWARD** | One-Button Reflex | Dynamic dusk-to-night sky cycle, bonus coin rings, fair forgiving hitbox, and Bronze–Platinum medals |
| **TETRA STACK: 84** | Puzzle Strategy | 10×20 stacker with ghost preview, Hold piece (`C`), Next 3 queue, wall kicks, lock delay & Tetra bonuses |
| **STAR INVADERS** | Classic Shooter | Animated pixel aliens, destructible bunkers, mystery red motherships, and escalating synth march tempo |

## Features

- **Zero-Coin Instant Play**: No login, no backend, no build failures.
- **Live Attract-Mode Thumbnails**: Every cabinet card animates smoothly in real time on the hub.
- **Procedural 8-bit Sound Engine**: Pure Web Audio API SFX (coin chime, jump, laser, brick smash, line clear, game over) with persistent mute toggle.
- **CRT Scanline Toggle**: Switch between authentic warm phosphor scanlines and crisp flat display.
- **Desktop + Mobile Ready**: Full keyboard controls, mouse/pointer support (Breakout paddle & Chrome Flap tap), and responsive on-screen touch D-pad/buttons.
- **Viral Score Sharing**: One-click **"Copy Challenge"** creates a shareable score card with a deep link (`#play=<game>`) straight into that cabinet.
- **Persistent High Score Vault**: Tracks personal bests, play counts, total cabinet score, and recent runs in `localStorage`.

## Run Locally

```bash
# Using Python (built-in)
python3 -m http.server 3000

# Or using Node
npm run dev
```

Open `http://localhost:3000` in your browser.

## Deploy on Vercel (`vercel.app`)

Because this is a pure static HTML5 site with `vercel.json` preconfigured, deploying takes under 60 seconds:

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Import this repository (`pixel-cabinet`).
3. Leave all settings at their defaults:
   - **Framework Preset**: `Other`
   - **Build Command**: *(empty)*
   - **Output Directory**: *(empty / root)*
4. Click **Deploy** — your arcade goes live on `https://<your-project>.vercel.app`.

### Or deploy via Vercel CLI

```bash
npm i -g vercel
vercel --prod
```

## Deep Links

Share any specific game directly by appending `#play=<id>`:
- `#play=snake`
- `#play=asteroids`
- `#play=breakout`
- `#play=flappy`
- `#play=tetris`
- `#play=invaders`

## License

MIT — fork it, remix it, add your own cabinets, and ship it.

## SDK & Ad Monetization

This repo ships with a ready-to-configure monetization & embedding layer (`sdk.html`):

- **`js/config.js`**: Single-file toggle between `'mock'` preview ads, `'adsense'`, `'h5games'` (Google `adBreak`), `'crazygames'`, and `'poki'`.
- **`js/sdk.js`** (`window.PixelCabinetSDK`): Lifecycle event bus (`gameStart`, `scoreUpdate`, `gameOver`, `rewardClaimed`, `adStart`, `adEnd`), GA4 `dataLayer` forwarding, CrazyGames/Poki portal auto-adapter, and iframe `postMessage` bridge.
- **`js/ads.js`** (`ArcadeAdManager`):
  - Zero-CLS **Hub Banner** ad slot (`data-ad-slot="hubBanner"`)
  - Frequency-capped **Interstitial** ads between retries (every 3rd game over / 60s cooldown)
  - **Rewarded Ads** (**2× Score · Watch Ad**) button on the Game Over overlay
  - Persistent **Ad & Storage Consent** banner
- **`ads.txt`**: Root template ready for your AdSense Publisher ID (`pub-XXXXXXXXXXXXXXXX`).
- **Embed Mode**: Append `?embed=1&game=snake` (optional `&crt=0` or `&ads=0`) to embed any single cabinet inside an `<iframe>`.
