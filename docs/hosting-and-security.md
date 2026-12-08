# Room Zero Hosting & Security Guide

Room Zero's backend (`server/`) is already deployed over HTTPS at `https://room-zero-fx3a.onrender.com` with MongoDB Atlas hosting the database and Vercel (`https://room-zero-five.vercel.app`) serving the web client. Both the web app and the upcoming Android app share this single Node API and MongoDB database.

---

## 1. Always-On Hosting Options (Why Render Freetier Pauses Reminders)

Because all 7 reminder, Telegram coaching, Calendar, Treasury, Motivation, and ring-alert schedulers run inside the Node server (`setInterval` in `server/src/server.js`), the Node server **must stay running 24/7** so notifications arrive even when your phone or browser is closed (Requirement M6).

| Option | Approx Monthly Cost | 24/7 Always On? | Trade-offs |
| --- | --- | --- | --- |
| **Render Web Service (Free)** | \$0 | **No** (sleeps after 15 min idle) | Background reminders and Telegram bot polling stop whenever the instance sleeps. Fine only for temporary testing. |
| **Render Starter (Recommended)** | ~\$7/month | **Yes** | Zero migration work from your current `room-zero-fx3a.onrender.com` setup. All schedulers stay live 24/7. Upgrade directly inside Render Dashboard -> Settings -> Instance Type. |
| **Railway (Hobby)** | ~\$5/month (usage-based) | **Yes** | Usage-based pricing with persistent container runtime; requires moving your Render env vars over. |
| **Fly.io** | ~\$3 to \$5/month | **Yes** (with auto-stop disabled) | Low cost per VM, but requires Dockerfile / `flyctl` CLI setup. |
| **MongoDB Atlas (M0)** | \$0 | **Yes** | Managed TLS database already connected cleanly (`MONGODB_URI`). |

---

## 2. Exact Steps to Make Your Current Render Backend Always-On

1. Open **Render Dashboard** -> select your `Room-Zero` web service (`room-zero-fx3a`).
2. Go to **Settings -> Instance Type** and select **Starter** (\$7/month) instead of Free.
3. Confirm **Settings -> Build & Start**:
   - Root Directory / Start Command runs `npm start` inside `server/`.
   - **Health Check Path:** `/api/v1/health` (or `/health`).
4. Confirm **Environment Variables** in Render include:
   - `NODE_ENV=production`
   - `MONGODB_URI` (Atlas TLS connection string)
   - `JWT_SECRET` (minimum 32-char random hex)
   - `CLIENT_URL=https://room-zero-five.vercel.app`
   - `APP_BASE_URL=https://room-zero-five.vercel.app`
   - `DEFAULT_TZ=Africa/Porto-Novo`
   - `TREASURY_ENCRYPTION_KEY` (64-char hex AES-256-GCM key)
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_MODE`, `TELEGRAM_SCHEDULER_ENABLED`
   - `MOBILE_ACCESS_TOKEN_TTL=15m`, `MOBILE_REFRESH_TOKEN_DAYS=30`
   - Optional: `EXPO_ACCESS_TOKEN` (if using Enhanced Push Security in EAS), `PUSH_DRY_RUN=false`
5. Verify online health from your phone or browser: `https://room-zero-fx3a.onrender.com/api/v1/health` should return `status: "operational"` and `database: "connected"`.

---

## 3. Security Rules Enforced by Code

- **No Secrets in Git or Client Bundles:** `.env` files are git-ignored; `server/src/config/env.js` exits on boot if required secrets are missing. Neither `client/` nor `mobile/` ever receives `TELEGRAM_BOT_TOKEN`, `MONGODB_URI`, `JWT_SECRET`, or `TREASURY_ENCRYPTION_KEY`.
- **Safe Logging:** Request logging (`morgan` method/URL/status/timing only) never logs request bodies, `Authorization` headers, cookies, or decrypted Treasury amounts/notes.
- **Transport & Headers:** Production enforces HTTPS redirect (`trust proxy`), Helmet security headers, `mongo-sanitize`, strict Zod input validation, and route-level rate limiting (`authLimiter`, `apiLimiter`, `treasuryWriteLimiter`).
- **Mobile Auth Separation:** Web continues using `httpOnly` cookies while Android uses short-lived Bearer access tokens + SHA-256 hashed rotating refresh tokens stored in Android hardware-backed Secure Store, supporting single-device logout and "log out all devices".
