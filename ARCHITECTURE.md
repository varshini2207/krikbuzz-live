# 🏗️ KrikbuzzLive — System Architecture

## 1. High-Level System Overview


┌───────────────────────────┐       HTTP REST (JWT)       ┌───────────────────────────┐
│      React Frontend       │ ──────────────────────────► │      Express Backend      │
│      (Vite + React)       │ ◄────────────────────────── │   (Node.js + Socket.IO)   │
│                           │     Socket.IO (/ws room)    │                           │
└───────────────────────────┘                             └──────┬─────────────┬──────┘
                                                                 │             │
                                        ┌────────────────────────┘             └────────────────────────┐
                                        ▼                                                               ▼
                          ┌───────────────────────────┐                                   ┌───────────────────────────┐
                          │   MongoDB & Redis Pub/Sub │                                   │     Google Gemini API     │
                          │  (Persistence + Multi-    │                                   │  (Commentary, Moderation, │
                          │   Instance Event Sync)    │                                   │   Grounded Ask Match)     │
                          └───────────────────────────┘                                   └───────────────────────────┘



## 2. Real-Time WebSocket & Reconnect Replay Flow

1. **Room Subscription:** 

Clients connect to `/ws?matchId=demo&since=<lastSeq>`. The server immediately joins the socket to the `matchId` room so live deliveries arriving mid-query are never missed.

2. **Database Catch-Up (`since`):** 

The server queries MongoDB (`Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 })`) and emits missed `ball` events to the reconnecting client.

3. **Client Deduplication & Ordering:**

 `client/src/useLiveMatch.js` tracks `lastSeqRef`, ignores any duplicate `seq` values, sorts incoming deliveries ascending, and updates `lastSeqRef` before every automatic reconnect attempt.

4. **Horizontal Scaling (`@socket.io/redis-adapter`):** 

When `REDIS_URL` is configured, Socket.IO binds a Redis Pub/Sub adapter so events emitted on the primary simulator node (`RUN_SIMULATOR=true`) are delivered in real time to clients connected to secondary nodes (`RUN_SIMULATOR=false`).

---

## 3. Match Simulation & State Recovery

1. **Two-Innings T20 Loop:** 
Every 3 seconds, `simulateBall()` generates a weighted T20 outcome (`0, 1, 2, 3, 4, 6, W`). Innings 1 (`INDIA`) concludes at 10 wickets or 20.0 overs (120 legal balls), setting `targetScore = runs + 1` for Innings 2 (`AUSTRALIA`). Once the chase finishes, the simulator declares a winner and starts a fresh match while keeping `seq` strictly monotonic.

2. **Crash & Restart Recovery:** 
On server startup, `mongoose.connect()` replays saved `Ball` records from MongoDB to reconstruct the active innings, score, wickets, legal balls, target, and over run count before resuming the simulator.

---

## 4. Authentication & Security Flow

1. **Password Storage & Tokens:** 
User passwords are salted and hashed with `bcryptjs` (10 rounds). Login issues a signed 24-hour JWT containing `{ id, role }`.

2. **Middleware Enforcement:** 
`authenticateToken` validates `Authorization: Bearer <token>` (`401` if missing or invalid). `requireAdmin` verifies `req.user.role === "admin"` (`403 Forbidden` for standard `fan` users) on simulator control endpoints.

---

## 5. Over Prediction & Leaderboard Pipeline

1. **Locking & Uniqueness:** 
`POST /api/matches/:id/predictions` checks that `over === currentOver && currentBall === 0` (`409 Conflict` once the over begins). A MongoDB compound unique index (`{ matchId, innings, over, userId }`) prevents duplicate submissions for the same over.

2. **Automated Scoring:** 
On the 6th legal ball of each over, `currentOverRuns` is mapped to `0-5`, `6-10`, or `11+`. Pending predictions (`actualBucket: null`) are graded—**10 points** for an exact match, **3 points** for an adjacent bucket, and **0 points** otherwise—and saved so they are never scored twice.

---

## 6. Gemini AI Integration & Safeguards

- **Non-Blocking Commentary:** 
Deliveries broadcast immediately to clients. For boundaries (`4`, `6`) and wickets, Gemini generates commentary asynchronously, updates MongoDB, and emits `commentary_update` so AI latency never slows down the 3-second match timer.

- **Fail-Closed Chat Moderation:** 
`POST /api/matches/:id/chat` enforces a per-user sliding window of 5 messages per 10 seconds (`429`) and classifies text via Gemini. Abusive messages return `422 Unprocessable Entity`; if the AI service fails or times out, the endpoint fails closed with `503 Service Unavailable`.

- **Grounded Match Q&A & Summaries:** 
`POST /api/matches/:id/ask` computes exact score, wickets, overs, run rate, target, and recent balls from MongoDB and instructs Gemini never to invent missing player statistics.
