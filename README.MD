🏏 KrikbuzzLive

KrikbuzzLive is a real-time T20 cricket match centre built with the MERN stack, Socket.IO, Redis Pub/Sub, and Google Gemini. It simulates an always-live 2-innings India vs. Australia T20 match with sequenced ball-by-ball streaming, reconnect replay, over-by-over fan predictions, a live leaderboard, moderated fan chat, and grounded AI match insights.

✨ Key Features

• Always-Live 2-Innings T20 Simulator: Generates realistic ball probabilities every 3 seconds with a 20.0-over cap per innings. Once India completes the 1st innings, Australia chases the target in the 2nd innings with live equation updates before looping into a fresh match.
• Real-Time WebSocket Feed & Reconnect Replay: Streams sequenced deliveries over Socket.IO (/ws). Clients track their last received ball sequence (since) and automatically replay missed deliveries from MongoDB in strict order upon reconnecting.
• Horizontal Scaling with Redis Pub/Sub: Uses @socket.io/redis-adapter backed by Upstash Redis so live ball and chat events broadcast seamlessly across multiple backend instances without duplicate simulators.
• JWT Authentication & Role Enforcement: Supports fan registration and login with bcryptjs password hashing, JWT bearer verification (401), and server-side admin role checks (403) on simulator controls.
• Over Predictions & Live Leaderboard: Fans submit run-bucket predictions (0-5, 6-10, 11+) before an over starts (10 pts exact, 3 pts adjacent). Predictions lock once the first ball of the over is bowled (409 Conflict), and duplicate picks per user/over are blocked at the database index level.
• Moderated & Rate-Limited Fan Chat: Persists chat messages in MongoDB, broadcasts updates in real time, enforces a 5-messages-per-10-seconds sliding rate limit (429), and uses fail-closed Gemini moderation (422 on abusive messages, 503 if moderation is unavailable).
• Grounded AI Match Assistant, Commentary & Innings Summary:
	• Ask the Match: Answers fan questions using real match stats computed from MongoDB while declining questions about untracked player statistics rather than fabricating numbers.
	• Non-Blocking Commentary: Generates live Gemini commentary asynchronously on boundaries and wickets without delaying the 3-second delivery feed.
	• AI Innings Summary: Produces 3 concise highlights whenever an innings concludes.

🛠️ Tech Stack

• Frontend: React 19, Vite, Socket.IO Client, Custom CSS
• Backend: Node.js, Express, Socket.IO, Redis Adapter (@socket.io/redis-adapter), jsonwebtoken, bcryptjs
• Database & Cache: MongoDB (Mongoose), Upstash Redis
• AI Runtime: Google Gemini SDK (@google/genai — gemini-3.5-flash-lite)

🚀 Local Setup & Running the Project


Prerequisites

• Node.js (v18 or higher)
• MongoDB (local instance or MongoDB Atlas URI)
• Upstash Redis URL
• Google AI Studio Gemini API Key

1. Start the Backend Server


--> cd server
--> npm install
--> cp .env.example .env
--> npm run dev

The API and Socket.IO (/ws) server start on http://localhost:5000.

2. Start the Frontend Client


--> cd client
--> npm install
--> npm run dev

Open http://localhost:5173 in your browser.

3. Run Automated Verification & Load Tests


--> cd server
--> node test.js


🔐 Environment Variables (server/.env)



| Variable         | Required | Description                                                   | Example |
| :---             | :---     | :--- | :---                                                   |
| `PORT`           | Yes      | Port for Express and Socket.IO                                | `5000` |
| `MONGO_URI`      | Yes      | MongoDB connection string                                     | `mongodb://127.0.0.1:27017/krikbuzz` |
| `JWT_SECRET`     | Yes      | Secret key used to sign JWT tokens                            | `replace_with_a_secure_secret` |
| `GEMINI_API_KEY` | Yes      | Google AI Studio API key                                      | `AIzaSy...` |
| `REDIS_URL`      | Optional | Upstash Redis TCP URL for multi-node Socket.IO                | `rediss://default:...@...upstash.io:6379` |
| `RUN_SIMULATOR`  | Optional | Set to `false` on secondary instances to avoid duplicate balls | `true` |



🧪 Demo Credentials

• Email: varshini@example.com
• Password: test123456

• Email: Aarthy@example.com
• Password: test123456

• Email: pooja@example.com
• Password: test123456

📋 Implemented Features & Known Limitations

• Implemented: Full 2-innings T20 simulation loop, MongoDB state recovery across restarts, /ws room broadcasting and since-based replay, Redis Pub/Sub multi-instance adapter, JWT auth & RBAC, compound-indexed over predictions, live leaderboard, rate-limited & AI-moderated chat, browser wicket notifications, non-blocking boundary/wicket commentary, grounded Ask Match Q&A, and 3-highlight innings summaries.

• Known Limitations:
	• The match engine simulates team-level deliveries rather than individual batsman or bowler scorecards; Ask the Match explicitly informs users when individual player statistics are requested.
	• Browser wicket alerts use the Web Notifications API while the tab is open rather than background Web Push service workers.

🤖 AI Tools Used During Development

• Google Gemini (gemini-3.5-flash-lite): Integrated directly into the backend runtime (server/aiHelper.js) to power live boundary/wicket commentary, chat toxicity classification, innings summaries, and grounded match Q&A.

• AI Coding Assistants: Used responsibly during development to brainstorm edge cases, verify API contracts, structure documentation, and debug WebSocket replay and database aggregation logic. All generated code was reviewed, customized, and verified locally using MongoDB Compass, browser testing, and the automated server/test.js suite.