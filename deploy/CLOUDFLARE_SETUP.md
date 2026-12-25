# Cloudflare Free Deployment (No Credit Card Required)

Zero-cost, 24/7, zero-sleep architecture:
1. **Frontend + Stockfish 19 Lite WASM (`~1.6 MB` multi-threaded)**: Deployed statically on **Cloudflare Pages** (`NEXT_EXPORT=true`, `COOP`/`COEP` headers in `web/frontend/public/_headers`).
2. **Real-Time Multiplayer (`/ws` clocks, matchmaking, private rooms)**: Deployed on **Cloudflare Workers + SQLite Durable Objects** (`cloudflare-ws/`).

---

## Step 1 — Deploy the Multiplayer WebSocket Worker (`$0`, No Card)

```bash
cd cloudflare-ws
npm install
npx wrangler login        # opens browser to your free Cloudflare account
npx wrangler deploy
```

Copy the printed URL, e.g.:
```
https://grandmaster-club-ws.YOUR_SUBDOMAIN.workers.dev
```

---

## Step 2 — Deploy Frontend on Cloudflare Pages (`$0`, No Card)

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select **`BrijeshJagad/chess-app`**.
3. Configure Build Settings:
   - **Root directory**: `web`
   - **Build command**: `npm run build`
   - **Build output directory**: `frontend/out`
4. Add Environment Variables:
   - `NODE_VERSION` = `22`
   - `NEXT_EXPORT` = `true`
   - `NEXT_PUBLIC_ENGINE_MODE` = `wasm`
   - `NEXT_PUBLIC_WS_URL` = `wss://grandmaster-club-ws.YOUR_SUBDOMAIN.workers.dev/ws`
   - `NEXT_PUBLIC_API_URL` = `https://grandmaster-club-ws.YOUR_SUBDOMAIN.workers.dev`
5. Click **Save and Deploy**!

Your app is live 24/7 with:
- Real-time multiplayer clocks (`1|0`, `1|1`, `2|1`, `3|0`, `3|2`, `5|0`, `5|3`, `10|0`, `10|1`, `15|0`, `15|10`, `1|5`, `30|0`, Custom)
- Multi-threaded **Stockfish 19 Lite WASM** (`1.62 MB`, cached locally in every visitor's browser)
- All **16 bots** (`250`–`3550` + `MAX`), **24 board themes**, and **22 SVG piece sets**
- Zero cold starts, zero sleep, **\$0 forever**, **no credit card required**.
