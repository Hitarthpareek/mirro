# Mirro — System Architecture

> Complete architectural overview of **Mirro**, a real-time collaborative whiteboard with CRDT sync, offline-first caching, workspaces, comments/mentions/SSE notifications, version history, export/templates, voice-to-stickies, and an AI Facilitator powered by Gemini + BullMQ + Redis.

---

## 1. High-Level Architecture

In production (Render), Mirro runs as a **single web service** on one port (`PORT`), serving the built React frontend, REST API, live SSE streams, Hocuspocus WebSockets (`/ws`), and embedded BullMQ AI worker from the same origin.

```mermaid
flowchart TB
  subgraph Client["Browser (mirro-client — React 19 + Vite + Konva + Yjs)"]
    UI["HeroUI + Tailwind v4 UI<br/>(Workspaces, Boards, Modals, Panels)"]
    Canvas["Plain Konva.js Canvas<br/>(Viewport Culling + LOD + Active Drag Layer)"]
    YDoc["Local Y.Doc + Y.UndoManager<br/>(Awareness ~15 Hz)"]
    IDB["y-indexeddb<br/>(Offline Persistence)"]
    Store["Zustand Stores<br/>(Auth, Notifications)"]
  end

  subgraph Server["Single Node Service (mirro-server — Express 5 + Hocuspocus v4)"]
    Static["Static SPA Server<br/>(mirro-client/dist + fallback)"]
    API["REST API (/api/*)<br/>(Auth, Workspaces, Boards, Comments, AI, Eval*)"]
    WS["Hocuspocus v4 WS (/ws)<br/>(Auth hook + Yjs sync + DirectConnection)"]
    SSE["SSE Hub (/api/notifications/stream)<br/>(notification, unread_count, ai_job)"]
    Worker["BullMQ AI Worker<br/>(START_AI_WORKER=true or standalone)"]
  end

  subgraph Data["External Services"]
    PG[("PostgreSQL (Prisma v7)<br/>Users, Workspaces, Boards, Updates,<br/>Snapshots, Comments, AI Jobs")]
    Redis[("Redis (Upstash REST + TCP)<br/>AI Cache, BullMQ Queue, Pub/Sub")]
    Gemini["Google Gemini REST API<br/>(Structured JSON Output)"]
    SMTP["SMTP (Nodemailer)<br/>(Password Resets)"]
  end

  UI --> Store
  UI --> Canvas
  Canvas <--> YDoc
  YDoc <--> IDB
  YDoc <-->|"wss://<host>/ws"| WS
  Store <-->|"HTTPS /api/*"| API
  Store <--|"SSE (fetch stream)"| SSE
  API --> PG
  API --> SMTP
  API --> Redis
  WS --> PG
  Worker --> Redis
  Worker --> PG
  Worker --> Gemini
  Worker -->|"Pub/Sub: ai-job-events"| SSE
```

*\*`/api/eval/*` and `/api/boards/:boardId/objects` are mounted only when `ENABLE_EVAL_HOOKS=true`.*

---

## 2. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`mirro-client`)** | React 19, Vite 8, Tailwind CSS v4, HeroUI v3 (`@heroui/react`), `lucide-react`, React Router v7, Zustand v5 |
| **Canvas & Realtime (Client)** | Plain `konva` (not `react-konva`), `yjs`, `@hocuspocus/provider` v4, `y-indexeddb`, `jspdf` (lazy-loaded), Web Speech API |
| **Backend (`mirro-server`)** | Node.js (CommonJS, v24), Express 5, `ws` (`noServer: true`), `@hocuspocus/server` v4, `yjs`, Prisma v7 (`@prisma/adapter-pg`, `prisma-client-js`) |
| **Auth & Email** | JWT access tokens (`15m`), opaque hashed refresh tokens (`HttpOnly` cookie, `30d`), `bcryptjs`, `nodemailer` |
| **Queue, Cache & AI** | Upstash Redis (`@upstash/redis` REST + `ioredis` TCP TLS), BullMQ (`ai-jobs` queue), Redis Pub/Sub (`ai-job-events`), Google Gemini REST API |
| **Database** | PostgreSQL (local in dev, Supabase in production) |

---

## 3. Repository Structure

```text
Mirro/
├── render.yaml                       # Single-service Render Blueprint
├── architecture.md                   # This document
├── mirro-server/
│   ├── index.js                      # Root Express + Hocuspocus /ws + static SPA + AI bridge
│   ├── prisma/schema.prisma          # PostgreSQL schema (Prisma v7)
│   ├── prisma7.config.ts             # Prisma 7 CLI config
│   ├── lib/
│   │   ├── prisma.js                 # PrismaClient + PrismaPg adapter
│   │   └── redis.js                  # Upstash REST cache helpers
│   ├── shared/                       # Shared AppError & Express error middleware
│   └── modules/                      # Modular backend (no module-level index.js)
│       ├── auth/                     # JWT auth, sessions, profile, password reset
│       ├── workspaces/               # Workspace CRUD, board linking, access control
│       ├── boards/                   # Board CRUD, sharing, version history (save/list/restore)
│       ├── realtime/                 # Hocuspocus v4 WS server, auth hook, persistence & compaction
│       ├── comments/                 # Threaded comments, @mentions, resolve, soft delete
│       ├── notifications/            # Persistent notifications + in-memory SSE hub
│       ├── ai/                       # BullMQ queue, worker, Gemini client, planners, DAG layout
│       └── eval/                     # Test hooks (strictly gated by ENABLE_EVAL_HOOKS=true)
└── mirro-client/
    └── src/
        ├── api/                      # authApi, boardsApi, workspacesApi, commentsApi, notificationsApi, aiApi
        ├── store/                    # Zustand stores (useAuthStore, useNotificationsStore)
        ├── routes/                   # ProtectedRoute, GuestRoute
        ├── ui/                       # Reusable HeroUI wrappers (Avatar, ConfirmDialog, StatusChip, form/)
        ├── utils/                    # notificationFormat.js
        ├── pages/                    # Auth pages, WorkspacesPage, WorkspaceDetailPage, BoardsPage, BoardPage, ProfilePage
        └── components/               # Matching component folders per page + shared/
            └── board/
                ├── BoardCanvas.jsx   # Konva stage, Yjs sync, editing, culling, LOD, presence, offline
                ├── BoardToolbar.jsx  # Memoized floating toolbar (tools, shapes, voice, undo/redo, zoom)
                ├── canvas/           # konvaShapes, geometry, objectDefaults, exportBoard, templates,
                │                     # applyAiPlan, presence, offlineCache, commentPins, voiceStickies
                ├── AiPanel.jsx       # Summarize, Cluster, Text-to-diagram, Critique, Undo AI job
                ├── CommentsPanel.jsx # Threaded comments + @mention autocomplete
                ├── CommentPinsOverlay.jsx
                ├── RemoteCursors.jsx
                ├── PresenceAvatars.jsx
                ├── ShareBoardModal.jsx
                ├── VersionHistoryModal.jsx
                ├── ExportBoardModal.jsx
                ├── TemplatesModal.jsx
                └── VoiceStickyModal.jsx
```

---

## 4. Database Schema (PostgreSQL + Prisma v7)

Canvas objects are **not** stored in an SQL table — all objects live inside **Yjs documents**, persisted as binary deltas (`board_updates`) and compacted snapshots (`board_snapshots`).

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ workspaces : creates
  users ||--o{ workspace_access : "member of"
  workspaces ||--o{ workspace_access : grants
  workspaces ||--o{ workspace_boards : contains
  boards ||--o{ workspace_boards : "linked in"
  users ||--o{ boards : owns
  users ||--o{ board_members : "shared with"
  boards ||--o{ board_members : grants
  boards ||--o{ share_links : has
  boards ||--o{ board_updates : logs
  boards ||--o{ board_snapshots : snapshots
  boards ||--o{ comments : has
  comments ||--o{ comments : replies
  comments ||--o{ comment_mentions : tags
  users ||--o{ notifications : receives
  boards ||--o{ ai_jobs : runs
```

| Table | Purpose |
| :--- | :--- |
| `users`, `sessions` | Accounts and hashed opaque refresh sessions (`tokenHash`, `revokedAt`, `expiresAt`). |
| `workspaces`, `workspace_access`, `workspace_boards` | Team workspaces, user access roles (`OWNER`, `EDITOR`, `VIEWER`), and board links (removing a link never deletes the board). |
| `boards`, `board_members`, `share_links` | Boards (`deletedAt` soft delete), direct member roles (`EDITOR`, `COMMENTER`, `VIEWER`), and share-link schema (ready for future use). |
| `board_updates` | Append-only binary Yjs updates (`origin`: `client \| rest \| ai \| restore`). |
| `board_snapshots` | Binary Yjs state snapshots (`kind`: `COMPACTION \| VERSION \| RESTORE`) tracking `lastUpdateId`. |
| `comments`, `comment_mentions` | Threaded object comments (1-level replies, `resolvedAt`, `deletedAt`) and free canvas pins encoded as `objectId = "pin:<x>:<y>"`. |
| `notifications` | Persistent notifications (`MENTION`, `COMMENT_REPLY`, `BOARD_SHARED`, `AI_JOB_COMPLETED`, `AI_JOB_FAILED`). |
| `ai_jobs` | Async AI job state, progress (`0–100`), input, result plan/comment IDs, `appliedAt`, and `undoneAt`. |

---

## 5. Authentication & Authorization (RBAC)

- **JWT + Rotating Refresh Sessions:**
  - Short-lived `Authorization: Bearer <accessToken>` (`15m`, held in JS memory).
  - Rotating opaque refresh token stored as SHA-256 hash in `sessions` and sent via `HttpOnly` cookie (`path: /api/auth`, `sameSite: 'lax'`, `secure` in production).
  - Single-use password reset tokens signed with an HMAC key bound to the user's current `passwordHash`.
- **Single Access Helpers:**
  - **`getWorkspaceAccess(workspaceId, userId, allowedRoles?)`** — validates UUID, existence, and role from `workspace_access`.
  - **`getBoardAccess(boardId, userId, allowedRoles?)`** — single source of truth used by every board, realtime, comment, version, AI, and eval route:
    1. `board.ownerId === userId` → **`OWNER`**
    2. Else existing `board_members` row → **`EDITOR` | `COMMENTER` | `VIEWER`** (preserved verbatim)
    3. Else linked inside a non-deleted workspace where `userId` has `workspace_access` → **`VIEWER`** (default inherited view access)
    4. Else → **`403 Forbidden`**

| Action | `OWNER` | `EDITOR` | `COMMENTER` | `VIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| Open board, view history, export PNG/SVG/PDF | ✅ | ✅ | ✅ | ✅ |
| Broadcast live cursor & select shapes | ✅ | ✅ | ✅ | ✅ |
| Comment, reply, resolve, place canvas pins | ✅ | ✅ | ✅ | ❌ |
| Edit canvas, undo/redo, templates, voice stickies | ✅ | ✅ | ❌ | ❌ |
| Run / undo AI jobs, save / restore versions | ✅ | ✅ | ❌ | ❌ |
| Rename/delete board, manage `board_members` | ✅ | ❌ | ❌ | ❌ |

---

## 6. Realtime Sync, Offline, Compaction & Version History

- **Hocuspocus v4 over `/ws`:**
  - Attached directly to Express's `httpServer` via `ws` (`noServer: true`) on path `/ws`.
  - `onAuthenticate` verifies JWT + `getBoardAccess` and marks `VIEWER`/`COMMENTER` connections `connectionConfig.readOnly = true`.
  - Direct server mutations (REST eval hooks, AI undo, version restore) go through `server.hocuspocus.openDirectConnection(...)`, so connected browsers receive updates live and persist with the proper `origin`.
- **Persistence & Atomic Compaction:**
  - Loading a board applies the latest `board_snapshots` row (`ORDER BY lastUpdateId DESC, createdAt DESC`) plus all `board_updates` with `id > lastUpdateId`.
  - Every `SNAPSHOT_UPDATE_THRESHOLD` (default `100`) updates triggers `compactBoard` inside a single `prisma.$transaction` guarded by `pg_try_advisory_xact_lock` (prevents races across processes/instances). It writes a `COMPACTION` snapshot, prunes compacted `board_updates`, and retains only the latest `2` `COMPACTION` rows (**never** touching `VERSION` or `RESTORE`).
- **Version History & Live Restore:**
  - Save writes a named `VERSION` snapshot.
  - Restore saves a `RESTORE` safety backup first, decodes the target snapshot into a temp `Y.Doc`, and applies an **explicit object/field CRDT diff** via `openDirectConnection` (`origin: 'restore'`) so every connected browser reverts live with no reload.
- **Offline & Reconnect:**
  - Each board attaches `y-indexeddb` (`mirro-board:<boardId>`) to the shared `Y.Doc` (cleared on logout).
  - Edits made offline merge cleanly via Yjs CRDT on reconnect; expired JWTs auto-refresh once and re-authenticate.
- **Presence & Awareness:**
  - Ephemeral Yjs Awareness broadcasts user name, avatar, color, `cursor` (throttled to ~15 Hz / `67 ms`), and `selectedIds` for **all** roles with zero DB writes.

---

## 7. Canvas Rendering & 2,000-Object Optimizations

- Plain **`konva`** (imperative, outside React state) across 3 layers:
  1. `objectLayer` — resting shapes (culled via pure-math `dataBoxes` + `rAF`).
  2. `activeLayer` — currently dragged shape(s) so dragging never repaints 2,000 static nodes.
  3. `overlayLayer` — remote selections, read-only selection box, `Konva.Transformer`, marquee box.
- **60 FPS Optimizations:**
  - Flat offset shadow `Rect` on stickies (no Canvas2D `shadowBlur`), `perfectDrawEnabled: false`, `shadowForStrokeEnabled: false`, `listening: false` on inner decorative text/shadow nodes.
  - `Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2)`.
  - `objectLayer.listening(false)` & `overlayLayer.listening(false)` during stage panning.
  - Zero React re-renders during pan (`panOverlayRef` translates cursors/comment pins via GPU `translate3d`, committing `viewport` state once on `dragend`).
  - Zoomed-out **LOD** (`scale < 0.35` hides inner text labels & standalone plain text; forced visible during PNG/PDF export).
  - **`O(1)` incremental `observeDeep`** updating only changed object IDs instead of scanning all 2,000 `Y.Map`s; skips redundant `Konva.Text` re-wraps when text/size/font are unchanged.
  - `BoardToolbar` wrapped in `React.memo`; `objectBoxes` React state filtered to commented objects only.
- **Editing, Export, Templates & Voice:**
  - Multi-select, marquee, group drag, `Konva.Transformer` resize, inline text edit, frames, orthogonal/straight connectors, per-user `Y.UndoManager` tracking only `LOCAL_ORIGIN`.
  - **Export:** PNG (`stage.toDataURL`, clamped 2× scale + white backdrop), true vector SVG serializer, PDF (lazy-loaded `jspdf`). Supports **Whole board** and **Current view**.
  - **Templates:** **Sprint Retrospective** (4 columns / 16 items) and **User Journey Map** (5 connected stages × 4 swimlanes / 35 items), inserted in one `LOCAL_ORIGIN` transaction + auto-fit.
  - **Voice to Sticky Notes:** Browser Web Speech API (`isFinal` chunks joined by `\n`), auto-splitting on pauses, spoken phrases (`next note` / `new sticky`), and punctuation.

---

## 8. Comments, Mentions & Live SSE Notifications

- Comments attach either to a Yjs object ID (`objectId`) or a free canvas coordinate (`pin:<x>:<y>`).
- Mentions are validated against board owner + `board_members`, skipping self-mentions.
- `notifications.service.js` writes a DB row and pushes live `notification` / `unread_count` events over SSE (`fetch()` streaming with `Authorization: Bearer` header, keeping JWTs out of URLs, auto-refresh on `401`, `25s` heartbeat).
- `CommentPinsOverlay.jsx` displays constant-size HTML pins with hover threads, inline reply, and resolve.

---

## 9. AI Facilitator (Gemini + BullMQ + Redis)

- **Workflow:** `POST /api/boards/:boardId/ai/jobs` creates an `ai_jobs` row (`QUEUED`) and enqueues onto BullMQ `ai-jobs` (Redis TCP). The worker updates progress (`15% → 45% → 85% → 100%`), invalidates `ai:jobs:<boardId>` cache (`@upstash/redis`, 15s TTL), and publishes live `ai_job` updates over Redis Pub/Sub (`ai-job-events`) → Express SSE.
- **4 Supported Features (`AiJobType`):**
  1. **`SUMMARIZE`** — adds an `AI Summary` frame & sticky beside existing board content.
  2. **`CLUSTER_STICKIES`** — groups stickies into 2–6 colored thematic frames.
  3. **`GENERATE_DIAGRAM`** — Gemini returns strictly ordered disjoint **`lanes`**, fused shape+label **`nodes`** (with optional `subtitle`), **`edges`**, and **`notes`**. `layout.util.js` renders uniform non-overlapping lane frames, exact ellipse-curve ports, orthogonal elbow/corridor-routed connectors, and white-pill edge labels, then auto-fits the viewport.
  4. **`CRITIQUE`** — infers arrow topology & frame containment and writes real `Comment` rows anchored to flagged `objectId`s (`severity`, `category`, `title`).
- **Gemini JSON Reliability:** `llm.service.js` filters out `thought: true` parts, sets `maxOutputTokens: 4096`, uses strict `responseSchema` for diagram & critique jobs, and extracts JSON cleanly from fenced/prose wrappers.
- **Undo:** Canvas-mutating plans apply in one `LOCAL_ORIGIN` transaction (`Ctrl+Z` reverts for everyone), plus a server-side **Undo AI job** fallback (`origin: 'ai'`). Undoing a `CRITIQUE` job soft-deletes its created `commentIds`.

---

## 10. Environment Variables

No secrets are stored in git. See `mirro-server/.env.example` and `render.yaml` for the full list:

| Group | Variables |
| :--- | :--- |
| **Server** | `PORT`, `HOCUSPOCUS_PORT` (standalone test mode), `NODE_ENV`, `CLIENT_URL`, `SNAPSHOT_UPDATE_THRESHOLD`, `ENABLE_EVAL_HOOKS` |
| **Database** | `DATABASE_URL` |
| **Auth** | `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_RESET_SECRET`, `JWT_RESET_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_DAYS`, `BCRYPT_SALT_ROUNDS` |
| **SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` |
| **Redis** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_URL` |
| **AI** | `START_AI_WORKER`, `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` |
| **Frontend (optional)** | `VITE_API_URL` (defaults to `/api` in prod), `VITE_WS_URL` (defaults to `wss://<host>/ws` in prod) |

---

## 11. Deployment (Render Single Service)

- **Build command:** `npm --prefix mirro-client install --include=dev && npm --prefix mirro-client run build && npm --prefix mirro-server install --include=dev && cd mirro-server && npx prisma generate`
- **Start command:** `npm --prefix mirro-server start`
- **Health check:** `GET /health`
- **Database schema:** Push once to production Postgres (`npx prisma db push` or run SQL generated from `prisma/schema.prisma`).
- **Horizontal scaling path:** Multiple instances require adding `@hocuspocus/extension-redis` (skipping `source === 'redis'` in `onChange`) and a Redis Pub/Sub bridge for `notification` / `unread_count` SSE events (PostgreSQL compaction advisory locks, BullMQ, and `ai-job-events` Pub/Sub are already multi-instance safe).
