# Mirro

A real-time collaborative whiteboard with CRDT sync, offline-first caching, workspaces, comments/mentions with live SSE notifications, version history, export & templates, voice-to-sticky notes, and an AI Facilitator powered by Gemini + BullMQ + Redis.

For the full system design, ER diagram, data flows, and optimization details, see [architecture.md](./architecture.md).

---

## Features

- **Real-time collaborative canvas (Konva.js + Yjs + Hocuspocus v4)**
  - Pan, zoom, multi-select, marquee selection, group move, `Konva.Transformer` resize, delete, inline text editing, frames, and orthogonal/straight connectors.
  - Per-user undo/redo via `Y.UndoManager` (undo in one browser never reverts another user's edits).
  - Optimized for **2,000+ objects** with pure-math viewport culling, zoomed-out LOD text hiding, a dedicated active drag layer, zero-React-re-render panning, and `O(1)` incremental Yjs updates.
- **Presence & Awareness**
  - Live cursors (~15 Hz), names, avatars, and remote selection outlines for all roles (`OWNER`, `EDITOR`, `COMMENTER`, `VIEWER`).
- **Offline & Reconnect**
  - Per-board IndexedDB caching via `y-indexeddb` — edits made offline survive reloads and merge automatically on reconnect.
- **Workspaces & Role-Based Access Control**
  - Create workspaces, share access (`OWNER`, `EDITOR`, `VIEWER`), and add/remove boards without deleting them.
  - Granting workspace access automatically grants default **`VIEWER`** access to boards inside that workspace while preserving any existing higher board permissions.
  - Board sharing with `OWNER`, `EDITOR`, `COMMENTER`, and `VIEWER` roles enforced centrally by `getBoardAccess`.
- **Snapshots & Version History**
  - Atomic single-transaction compaction with per-board PostgreSQL advisory locks (`pg_try_advisory_xact_lock`).
  - Save named versions, list history, and restore any version live across all connected browsers (with automatic safety backup snapshots).
- **Comments, Mentions & Live SSE Notifications**
  - Threaded comments anchored to shapes or free canvas pins, `@mentions`, unread badge, and real-time Server-Sent Events (SSE) notifications.
- **AI Facilitator (Gemini + BullMQ + Upstash Redis)**
  - **Summarize** board items into an `AI Summary` frame.
  - **Cluster** sticky notes into thematic color-coded frames.
  - **Text to diagram** using ordered, non-overlapping lane frames, fused shape+label nodes, orthogonal/corridor-routed connectors, and pill edge labels.
  - **Critique my system design** leaving real anchored comment pins (`severity`, `category`, `title`).
  - Live job progress streamed over SSE, single-transaction `Ctrl+Z` revert, and server-side **Undo AI job** fallback.
- **Export, Templates & Voice**
  - Export **Whole board** or **Current view** to **PNG**, **SVG** (vector), and **PDF** (lazy-loaded `jspdf`).
  - Built-in **Sprint Retrospective** and **User Journey Map** templates (single `Ctrl+Z` undo).
  - **Voice to sticky notes** via the browser Web Speech API with automatic pause/line and spoken-phrase splitting.
- **Authentication**
  - JWT access tokens (`15m`), rotating hashed refresh sessions (`HttpOnly` cookie), profile management, session list/revoke, and email password resets via Nodemailer SMTP.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`mirro-client`)** | React 19, Vite 8, Tailwind CSS v4, HeroUI v3, `lucide-react`, React Router v7, Zustand v5, Konva.js, Yjs, `@hocuspocus/provider`, `y-indexeddb`, `jspdf` |
| **Backend (`mirro-server`)** | Node.js (CommonJS, v24), Express 5, `ws`, `@hocuspocus/server` v4, Yjs, Prisma v7, `bcryptjs`, `jsonwebtoken`, `nodemailer` |
| **Database** | PostgreSQL (local in dev, **Supabase** in production) |
| **Cache, Queue & Pub/Sub** | Upstash Redis (`@upstash/redis` REST + `ioredis` TCP TLS), BullMQ |
| **AI Provider** | Google Gemini REST API |

---

## Project Structure

```text
Mirro/
├── architecture.md          # Full system design & diagrams
├── render.yaml              # Single-service Render Blueprint
├── mirro-client/            # React + Vite + Konva frontend
│   └── src/
│       ├── api/             # REST & SSE API clients
│       ├── store/           # Zustand stores (auth, notifications)
│       ├── routes/          # Protected & guest route guards
│       ├── ui/              # Reusable HeroUI wrapper components
│       ├── pages/           # Workspaces, Boards, Board, Profile & Auth pages
│       └── components/      # Page-scoped UI components & Konva canvas modules
└── mirro-server/            # Express 5 + Hocuspocus v4 (/ws) + AI worker
    ├── index.js             # Single-port server entrypoint (API + WS + SSE + SPA)
    ├── lib/                 # Prisma & Upstash Redis clients
    ├── prisma/              # Prisma schema
    └── modules/             # auth, workspaces, boards, realtime, comments,
                             # notifications, ai, eval (gated)
```

---

## Local Development Setup

### Prerequisites
- Node.js **22+** (built on v24)
- PostgreSQL database (local or Supabase)
- Upstash Redis (or any Redis URL for BullMQ/PubSub)
- Google Gemini API key (for AI Facilitator features)

### 1. Backend (`mirro-server`)

```bash
cd mirro-server
npm install
cp .env.example .env
# Fill in DATABASE_URL, JWT secrets, SMTP_*, Redis, and AI_API_KEY in .env

npx prisma db push
npx prisma generate
npm run dev
```

By default the server listens on `http://localhost:3000` with Hocuspocus WebSockets attached at `ws://localhost:3000/ws`.

> To run the BullMQ AI worker in a separate terminal instead of embedded in `index.js`, set `START_AI_WORKER=false` and run `npm run worker`.

### 2. Frontend (`mirro-client`)

```bash
cd mirro-client
npm install
npm run dev
```

Opens at `http://localhost:5173`. By default in dev, API requests target `http://localhost:3000/api` and WebSockets target `ws://localhost:3000/ws` (override with `VITE_API_URL` and `VITE_WS_URL` if needed).

---

## Environment Variables (`mirro-server/.env`)

See [`mirro-server/.env.example`](./mirro-server/.env.example) for the complete template:

| Group | Variables |
| :--- | :--- |
| **Server** | `PORT`, `NODE_ENV`, `CLIENT_URL`, `SNAPSHOT_UPDATE_THRESHOLD`, `ENABLE_EVAL_HOOKS` (`false` in prod) |
| **Database** | `DATABASE_URL` |
| **Auth** | `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_RESET_SECRET`, `JWT_RESET_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_DAYS`, `BCRYPT_SALT_ROUNDS` |
| **SMTP Email** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` |
| **Redis** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_URL` |
| **AI Facilitator** | `START_AI_WORKER`, `AI_PROVIDER` (`gemini`), `AI_MODEL`, `AI_API_KEY` |

---

## Production Deployment (Render + Supabase)

Mirro is configured to deploy as a **single Render web service** (serving the built React frontend, REST API, live SSE, Hocuspocus `/ws`, and embedded AI worker on one port and origin — see [`render.yaml`](./render.yaml)):

1. **Database:** Create a **Supabase** PostgreSQL project and push the schema (`npx prisma db push` with your Supabase `DATABASE_URL`, or run the generated SQL in Supabase SQL Editor).
2. **Redis:** Configure a permanent **Upstash Redis** database (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_URL`).
3. **Render:** Deploy from the repo root using [`render.yaml`](./render.yaml) (or manually):
   - **Build command:** `npm --prefix mirro-client install --include=dev && npm --prefix mirro-client run build && npm --prefix mirro-server install --include=dev && cd mirro-server && npx prisma generate`
   - **Start command:** `npm --prefix mirro-server start`
   - **Health check path:** `/health`
4. Set `NODE_ENV=production`, `ENABLE_EVAL_HOOKS=false`, `CLIENT_URL=https://<your-app>.onrender.com`, strong JWT secrets, `DATABASE_URL`, Redis, SMTP, and `AI_API_KEY`.
