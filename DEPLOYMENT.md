# Room Zero - Production Deployment Guide

> **Architecture Overview**: Room Zero is a full-stack MERN adaptive cognitive training platform.
> It separates business logic into a stateless Express backend with JWT in secure `httpOnly` cookies, an event-driven MongoDB database, Groq AI inference services with deterministic rule fallbacks, and a React + Vite client.

---

## 1. Environment Variables Specification

### Server (`server/.env`)

| Variable | Description | Production Example |
| :--- | :--- | :--- |
| `PORT` | HTTP Port for Express server | `5000` (or injected by PaaS) |
| `NODE_ENV` | Environment identifier | `production` |
| `MONGODB_URI` | MongoDB Atlas cluster connection string | `mongodb+srv://<user>:<password>@cluster0.abcde.mongodb.net/room_zero?retryWrites=true&w=majority` |
| `JWT_SECRET` | Secret key for HS256 JWT signing (min 32 chars) | `generate-a-64-character-random-hex-string-for-security` |
| `CLIENT_URL` | Allowed CORS origin (Your frontend domain) | `https://roomzero.vercel.app` |
| `GROQ_API_KEY` | Groq Cloud official API key | `gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` |
| `GROQ_MODEL` | Groq model identifier | `llama-3.3-70b-versatile` |
| `DEFAULT_TZ` | Default user timezone fallback | `Africa/Lagos` |

*Security Tip*: Generate a cryptographically strong 64-character JWT secret in your terminal:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Client (`client/.env`)

| Variable | Description | Production Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Full base URL to your server's `/api/v1` prefix | `https://api.roomzero.onrender.com/api/v1` |

---

## 2. Database Setup (MongoDB Atlas)

1. Create a free M0 cluster or dedicated cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Under **Database Access**, create a database user with `readWriteAnyDatabase` privileges.
3. Under **Network Access**, add an IP Access List entry:
   - For serverless or dynamically routed PaaS (Render, Fly.io, Railway), whitelist `0.0.0.0/0` (allow access from anywhere) and rely on strong SCRAM-SHA-256 database credentials.
4. Copy your connection string into `server/.env` under `MONGODB_URI`.
5. Run the three idempotent database seeding scripts:
   ```bash
   cd server
   npm run seed:curriculum
   npm run seed:words
   npm run seed:prompts
   ```

---

## 3. Server Deployment (e.g. Render, Railway, Fly.io)

### Deploying to Render
1. Create a new **Web Service** connected to your repository.
2. Configure settings:
   - **Root Directory**: `server`
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
3. In **Environment Variables**, paste all keys from your `server/.env`.
4. Ensure `NODE_ENV` is set to `production`.
5. In **Build & Deploy** > **Post-Deploy Command** (optional):
   ```bash
   npm run seed:curriculum && npm run seed:words && npm run seed:prompts
   ```

### Deploying with Docker (Fly.io / VPS)
You can containerize the server with this standard multi-stage Dockerfile:
```dockerfile
FROM node:24-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src ./src
EXPOSE 5000
USER node
CMD ["node", "src/server.js"]
```

---

## 4. Client Deployment (e.g. Vercel, Cloudflare Pages, Netlify)

### Deploying to Vercel
1. Import the repository into [Vercel](https://vercel.com).
2. Configure project settings:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variable:
   - `VITE_API_URL`: `https://your-api-domain.com/api/v1`
4. Configure SPA route rewrites in `client/vercel.json`:
   ```json
   {
     "rewrites": [
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```

---

## 5. Security & Cookie Cross-Site Configuration

When hosting the client on one domain (e.g., `https://roomzero.vercel.app`) and the server on another (e.g., `https://roomzero-api.onrender.com`):
1. **Cookie Configuration**:
   - In `server/src/controllers/auth.controller.js`, cookies use:
     ```javascript
     sameSite: isProduction ? 'none' : 'lax',
     secure: isProduction ? true : false,
     httpOnly: true
     ```
   - Cross-site cookies **require** `sameSite: 'none'` and `secure: true` (HTTPS).
2. **CORS Configuration**:
   - `cors({ origin: env.CLIENT_URL, credentials: true })` ensures that credentials (the JWT `httpOnly` cookie) are permitted only from your designated client domain.
3. **Helmet**:
   - Security headers (HSTS, frameguard, XSS filter) are applied on every route.
4. **Rate Limiting**:
   - Authentication and session routes are rate-limited via `express-rate-limit` to prevent brute force.

---

## 6. Groq AI Inference & Resilience Fallbacks

1. Register at [console.groq.com](https://console.groq.com) and generate an API key.
2. Store the key in `GROQ_API_KEY`.
3. Set `GROQ_MODEL` to a fast, production model such as `llama-3.3-70b-versatile`.
4. **Resilience Guarantee**:
   - Both instructor feedback and French writing grading implement a 6–7 second AbortController timeout.
   - If Groq experiences an outage, high latency, or quota exhaustion, Room Zero engages its rule-based fallback system.
   - The user's drill or writing session will **never** fail or throw an HTTP 500 due to an upstream AI provider error.

---

## 7. Verification Smoke Tests

Once deployed:
1. Hit `GET /api/v1/health` on your production URL:
   - Verify `"status": "operational"`, `"database": "connected"`, and `"timezone": "Africa/Lagos"`.
2. Register an account and verify login sets the `httpOnly` cookie.
3. Check Dashboard telemetry, CS curriculum progress, Maths drills, French Spelling pronunciation, French Writing grading, and Stats analytics.
