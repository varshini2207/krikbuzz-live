require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const { createClient } = require("redis");
const { createAdapter } = require("@socket.io/redis-adapter");
const User = require("./models/User");
const Prediction = require("./models/Prediction");
const ChatMessage = require("./models/ChatMessage");
const {
    askGemini,
    generateBallCommentary,
    isMessageAbusive,
    generateInningsSummary
} = require("./aiHelper");
const { authenticateToken, requireAdmin } = require("./middleware/auth");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
    path: "/ws",
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 5000;

const ballSchema = new mongoose.Schema({
    matchId: { type: String, required: true },
    seq: { type: Number, required: true, unique: true },
    innings: { type: Number, default: 1 },
    battingTeam: { type: String, default: "INDIA" },
    over: String,
    runs: Number,
    wicket: Boolean,
    commentary: String,
    timestamp: { type: Date, default: Date.now }
});

const Ball = mongoose.model("Ball", ballSchema);


let sequence = 0;
let currentInnings = 1;
let currentOver = 0;
let currentBall = 0;
let currentOverRuns = 0;
let targetScore = null;
let matchResultText = "India is batting | 1st Innings";
let matchStatus = "LIVE";
let latestInningsSummary = null;
let simulator = null;
const chatRateMap = new Map();

const matchScore = {
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    innings: 1,
    battingTeam: "INDIA",
    target: null,
    resultText: "India is batting | 1st Innings"
};


io.on("connection", async (socket) => {
    const matchId = socket.handshake.query.matchId || "demo";
    const since = Number(socket.handshake.query.since || 0);

    socket.join(matchId);

    try {
        const oldBalls = await Ball.find({
            matchId,
            seq: { $gt: since }
        }).sort({ seq: 1 });

        oldBalls.forEach((ball) => {
            socket.emit("ball", {
                type: "ball",
                seq: ball.seq,
                matchId: ball.matchId,
                innings: ball.innings,
                battingTeam: ball.battingTeam,
                over: ball.over,
                runs: ball.runs,
                wicket: ball.wicket,
                commentary: ball.commentary
            });
        });

        console.log(`Connected ${matchId}; replayed ${oldBalls.length} balls after seq ${since}`);
    } catch (error) {
        console.error("Replay failed:", error.message);
    }

    socket.on("disconnect", () => {
        console.log("Client disconnected");
    });
});


function getPredictionPoints(predicted, actual) {
    const buckets = ["0-5", "6-10", "11+"];
    const predictedIndex = buckets.indexOf(predicted);
    const actualIndex = buckets.indexOf(actual);

    if (predictedIndex === -1 || actualIndex === -1) return 0;
    const difference = Math.abs(predictedIndex - actualIndex);

    if (difference === 0) return 10;
    if (difference === 1) return 3;
    return 0;
}

function getRunBucket(runs) {
    if (runs <= 5) return "0-5";
    if (runs <= 10) return "6-10";
    return "11+";
}

function getRealisticT20Outcome() {
    const roll = Math.random() * 100;
    if (roll < 32) return 0;  
    if (roll < 67) return 1;   
    if (roll < 77) return 2;   
    if (roll < 79) return 3;  
    if (roll < 91) return 4;   
    if (roll < 96) return 6;   
    return "W";                
}


const simulateBall = async () => {
    try {
        const isInnings1Over =
            currentInnings === 1 &&
            (matchScore.wickets >= 10 || matchScore.legalBalls >= 120);

        const isInnings2Over =
            currentInnings === 2 &&
            (matchScore.wickets >= 10 ||
                matchScore.legalBalls >= 120 ||
                (targetScore !== null && matchScore.runs >= targetScore));

        if (isInnings1Over) {
            targetScore = matchScore.runs + 1;
            console.log(`Innings 1 ended (${matchScore.runs}/${matchScore.wickets}). Australia needs ${targetScore} to win!`);
            currentInnings = 2;
            matchScore.runs = 0;
            matchScore.wickets = 0;
            matchScore.legalBalls = 0;
            matchScore.innings = 2;
            matchScore.battingTeam = "AUSTRALIA";
            matchScore.target = targetScore;
            matchResultText = `Australia needs ${targetScore} runs to win`;
            matchScore.resultText = matchResultText;
            currentOver = 0;
            currentBall = 0;
            currentOverRuns = 0;
        } else if (isInnings2Over) {
            console.log(`Match finished (${matchResultText}). Starting fresh T20 match...`);
            currentInnings = 1;
            targetScore = null;
            matchScore.runs = 0;
            matchScore.wickets = 0;
            matchScore.legalBalls = 0;
            matchScore.innings = 1;
            matchScore.battingTeam = "INDIA";
            matchScore.target = null;
            matchResultText = "India is batting | 1st Innings";
            matchScore.resultText = matchResultText;
            currentOver = 0;
            currentBall = 0;
            currentOverRuns = 0;
            matchStatus = "LIVE";
        }

        sequence += 1;
        matchScore.legalBalls += 1;

        currentOver = Math.floor((matchScore.legalBalls - 1) / 6);
        currentBall = ((matchScore.legalBalls - 1) % 6) + 1;

        const randomOutcome = getRealisticT20Outcome();

        let runs = 0;
        let wicket = false;
        let commentary = "";

        if (randomOutcome === "W") {
            wicket = true;
            matchScore.wickets += 1;
            commentary = `OUT! ${matchScore.battingTeam} loses wicket #${matchScore.wickets}!`;
        } else {
            runs = randomOutcome;
            matchScore.runs += runs;
            currentOverRuns += runs;
            commentary =
                runs === 4
                    ? "FOUR! Cracked through the covers!"
                    : runs === 6
                    ? "SIX! Launched deep into the stands!"
                    : runs === 0
                    ? "Dot ball. Tight line and length."
                    : `${runs} run(s) rotated nicely.`;
        }

        if (currentInnings === 1) {
            if (matchScore.wickets >= 10 || matchScore.legalBalls >= 120) {
                matchResultText = `Innings Break | India posted ${matchScore.runs}/${matchScore.wickets} (Target: ${matchScore.runs + 1})`;
            } else {
                matchResultText = "India is batting | 1st Innings";
            }
        } else {
            const runsNeeded = Math.max(0, targetScore - matchScore.runs);
            const ballsLeft = Math.max(0, 120 - matchScore.legalBalls);

            if (matchScore.runs >= targetScore) {
                matchResultText = `🏆 AUSTRALIA WON by ${10 - matchScore.wickets} wickets!`;
            } else if (matchScore.wickets >= 10 || matchScore.legalBalls >= 120) {
                const margin = targetScore - 1 - matchScore.runs;
                matchResultText = margin === 0
                    ? "🤝 MATCH TIED!"
                    : `🏆 INDIA WON by ${margin} runs!`;
            } else {
                matchResultText = `Australia need ${runsNeeded} runs from ${ballsLeft} balls`;
            }
        }
        matchScore.resultText = matchResultText;

        const overNumber = `${currentOver}.${currentBall}`;

        const newBall = await Ball.create({
            matchId: "demo",
            seq: sequence,
            innings: currentInnings,
            battingTeam: matchScore.battingTeam,
            over: overNumber,
            runs,
            wicket,
            commentary
        });

        const inningsJustEnded =
            (currentInnings === 1 && (matchScore.wickets >= 10 || matchScore.legalBalls >= 120)) ||
            (currentInnings === 2 &&
                (matchScore.wickets >= 10 ||
                    matchScore.legalBalls >= 120 ||
                    matchScore.runs >= targetScore));

        if (inningsJustEnded) {
            const totalOversStr = `${Math.floor(matchScore.legalBalls / 6)}.${matchScore.legalBalls % 6}`;
            const rr = matchScore.legalBalls > 0
                ? ((matchScore.runs / matchScore.legalBalls) * 6).toFixed(2)
                : "0.00";

            const inningsBalls = await Ball.find({ matchId: "demo" })
                .sort({ seq: -1 })
                .limit(matchScore.legalBalls);

            const boundaries = inningsBalls.filter((b) => b.runs === 4 || b.runs === 6).length;

            const inningsData = {
                team: matchScore.battingTeam,
                innings: currentInnings,
                totalRuns: matchScore.runs,
                totalWickets: matchScore.wickets,
                totalOvers: totalOversStr,
                runRate: rr,
                boundaries,
                result: matchResultText
            };

            latestInningsSummary = [
                `• ${inningsData.team} finished Innings ${inningsData.innings} at ${inningsData.totalRuns}/${inningsData.totalWickets} in ${inningsData.totalOvers} overs.`,
                                `• Scored at ${inningsData.runRate} runs per over with ${inningsData.boundaries} boundaries hit.`,
                `• Match update: ${inningsData.result}.`
            ].join("\n");

            generateInningsSummary(inningsData)
                .then((aiSummary) => {
                    if (aiSummary) latestInningsSummary = aiSummary;
                })
                .catch(() => {});
        }

        console.log(
            `Ball ${sequence} [Inn ${currentInnings}]: ${overNumber} | ${matchScore.battingTeam} ${matchScore.runs}/${matchScore.wickets}`
        );

        io.to("demo").emit("ball", {
            type: "ball",
            seq: newBall.seq,
            matchId: newBall.matchId,
            innings: newBall.innings,
            battingTeam: newBall.battingTeam,
            over: newBall.over,
            runs: newBall.runs,
            wicket: newBall.wicket,
            commentary: newBall.commentary,
            score: { ...matchScore },
            status: matchStatus
        });
/*
        if (wicket || runs === 4 || runs === 6) {
            generateBallCommentary({
                team: matchScore.battingTeam,
                over: overNumber,
                runs,
                wicket,
                score: { ...matchScore }
            })
                .then(async (aiText) => {
                    if (!aiText) return;
                    newBall.commentary = aiText;
                    await newBall.save();
                    io.to("demo").emit("commentary_update", {
                        type: "commentary_update",
                        seq: newBall.seq,
                        matchId: newBall.matchId,
                        commentary: aiText
                    });
                })
                .catch(() => {});
        }*/

        if (currentBall === 6) {
            const completedOver = currentOver;
            const actualBucket = getRunBucket(currentOverRuns);

            const predictions = await Prediction.find({
                matchId: "demo",
                innings: currentInnings,
                over: completedOver,
                actualBucket: null
            });

            for (const prediction of predictions) {
                prediction.actualBucket = actualBucket;
                prediction.points = getPredictionPoints(prediction.bucket, actualBucket);
                await prediction.save();
            }

            console.log(`Innings ${currentInnings} Over ${completedOver} completed. Runs: ${currentOverRuns}. Bucket: ${actualBucket}`);

            currentOverRuns = 0;
            currentOver += 1;
            currentBall = 0;
        }
    } catch (error) {
        console.error("Error simulating ball:", error.message);
    }
};

function startSimulator() {
    if (simulator) return;
    simulator = setInterval(simulateBall, 3000);
}


app.post("/api/auth/signup", async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email and password are required" });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({ message: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await User.create({ name, email, password: hashedPassword, role: "fan" });

        const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
        res.status(201).json({
            token,
            user: { id: user._id, name: user.name, email: user.email, role: user.role }
        });
    } catch {
        res.status(500).json({ message: "Signup failed" });
    }
});

app.post("/api/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
        res.json({
            token,
            user: { id: user._id, name: user.name, email: user.email, role: user.role }
        });
    } catch {
        res.status(500).json({ message: "Login failed" });
    }
});

app.get("/api/auth/me", authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("-password");
        if (!user) return res.status(404).json({ message: "User not found" });
        res.json({ user });
    } catch {
        res.status(500).json({ message: "Failed to fetch user" });
    }
});


app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});

app.get("/api/matches", (req, res) => {
    const runRate = matchScore.legalBalls > 0
        ? Number(((matchScore.runs / matchScore.legalBalls) * 6).toFixed(2))
        : 0;

    res.json([
        {
            id: "demo",
            name: "Krikbuzz Live Match",
            status: matchStatus,
            overs: `${Math.floor(matchScore.legalBalls / 6)}.${matchScore.legalBalls % 6}`,
            runRate,
            score: matchScore
        }
    ]);
});

app.get("/api/matches/:id/balls", async (req, res) => {
    try {
        const since = parseInt(req.query.since) || 0;
        const balls = await Ball.find({
            matchId: req.params.id,
            seq: { $gt: since }
        }).sort({ seq: 1 });

        res.json({ balls });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post("/api/matches/:id/simulate", authenticateToken, requireAdmin, (req, res) => {
    if (req.params.id !== "demo") {
        return res.status(404).json({ message: "Match not found" });
    }
    startSimulator();
    res.json({ message: "Simulator running", status: matchStatus });
});


app.post("/api/matches/:id/predictions", authenticateToken, async (req, res) => {
    try {
        const { innings = 1, over, bucket } = req.body;

        if (!Number.isInteger(innings) || (innings !== 1 && innings !== 2)) {
            return res.status(400).json({ error: "Invalid innings" });
        }

        if (!Number.isInteger(over) || over < 0 ) {
            return res.status(400).json({ error: "Invalid over number" });
        }

        if (!["0-5", "6-10", "11+"].includes(bucket)) {
            return res.status(400).json({ error: "Invalid prediction bucket" });
        }

        if (req.params.id !== "demo") {
            return res.status(404).json({ error: "Match not found" });
        }

        if (over !== currentOver || currentBall !== 0) {
            return res.status(409).json({
                error: "Prediction is locked. Submit before the over starts."
            });
        }

        const prediction = await Prediction.create({
            matchId: req.params.id,
            userId: req.user.id,
            innings,
            over,
            bucket
        });

        res.status(201).json({ message: "Prediction submitted", prediction });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "You already predicted this over" });
        }
        res.status(500).json({ message: "Prediction failed" });
    }
});

app.get("/api/matches/:id/leaderboard", authenticateToken, async (req, res) => {
    try {
        const users = await User.find({}, "name");
        const predictions = await Prediction.find({
            matchId: req.params.id,
            actualBucket: { $ne: null }
        });

        const scores = {};
        users.forEach((user) => {
            const userId = user._id.toString();
            scores[userId] = { userId, name: user.name, points: 0 };
        });

        predictions.forEach((prediction) => {
            if (!prediction.userId) return;
            const userId = prediction.userId.toString();
            if (!scores[userId]) {
                scores[userId] = { userId, name: "Fan", points: 0 };
            }
            scores[userId].points += prediction.points;
        });

        const leaderboard = Object.values(scores).sort((a, b) => b.points - a.points);
        res.json({ leaderboard });
    } catch {
        res.status(500).json({ message: "Leaderboard failed" });
    }
});


app.post("/api/matches/:id/ask", authenticateToken, async (req, res) => {
    try {
        const { question } = req.body;
        if (!question || !question.trim()) {
            return res.status(400).json({ error: "Question is required" });
        }

        const runRate =
            matchScore.legalBalls > 0
                ? (matchScore.runs / (matchScore.legalBalls / 6)).toFixed(2)
                : "0.00";

        const recentBalls = await Ball.find({ matchId: req.params.id })
            .sort({ seq: -1 })
            .limit(10);

        const matchData = {
            innings: currentInnings,
            battingTeam: matchScore.battingTeam,
            target: targetScore,
            score: matchScore.runs,
            wickets: matchScore.wickets,
            overs: `${Math.floor(matchScore.legalBalls / 6)}.${matchScore.legalBalls % 6}`,
            runRate,
            status: matchResultText,
            recentBalls
        };

        const answer = await askGemini(question, matchData);
        res.json({ answer });
    } catch (error) {
        console.error("AI Ask failed:", error.message);
        res.status(500).json({ error: "AI assistant is temporarily unavailable" });
    }
});

app.get("/api/matches/:id/summary", (req, res) => {
    res.json({
        matchId: req.params.id,
        summary: latestInningsSummary
    });
});

app.get("/api/matches/:id/chat", async (req, res) => {
    try {
        const messages = await ChatMessage.find({ matchId: req.params.id })
            .populate("userId", "name")
            .sort({ createdAt: -1 })
            .limit(50);

        res.json({ messages: messages.reverse() });
    } catch {
        res.status(500).json({ error: "Failed to load chat messages" });
    }
});

app.post("/api/matches/:id/chat", authenticateToken, async (req, res) => {
    try {
        const { text } = req.body;

        if (typeof text !== "string" || !text.trim()) {
            return res.status(400).json({ error: "Message cannot be empty" });
        }

        if (text.trim().length > 500) {
            return res.status(400).json({ error: "Message must be under 500 characters" });
        }

        const now = Date.now();
        const existingTimestamps = chatRateMap.get(req.user.id) || [];
        const userTimestamps = existingTimestamps.filter((t) => now - t < 10000);
        if (userTimestamps.length >= 5) {
            return res.status(429).json({
                error: "Rate limit exceeded (max 5 messages per 10 seconds)"
            });
        }
        userTimestamps.push(now);
        chatRateMap.set(req.user.id, userTimestamps);

               try {
            const abusive = await isMessageAbusive(text.trim());
            if (abusive) {
                return res.status(422).json({
                    error: "Message rejected by AI moderation policy"
                });
            }
        } catch (error) {
            return res.status(503).json({
                error: "AI moderation service unavailable"
            });
        }



        const message = await ChatMessage.create({
            matchId: req.params.id,
            userId: req.user.id,
            text: text.trim()
        });

        const savedMessage = await ChatMessage.findById(message._id).populate("userId", "name");
        io.to(req.params.id).emit("chat_message", savedMessage);

        res.status(201).json(savedMessage);
    } catch {
        res.status(500).json({ error: "Failed to send message" });
    }
});


app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(500).json({ error: "Internal server error" });
});


mongoose.connect(process.env.MONGO_URI)
    .then(async () => {
        console.log("MongoDB connected successfully");

        const lastBall = await Ball.findOne({ matchId: "demo" }).sort({ seq: -1 });
        sequence = lastBall ? lastBall.seq : 0;

        const allBalls = await Ball.find({ matchId: "demo" }).sort({ seq: 1 });
        let inn = 1;
        let runs = 0;
        let wickets = 0;
        let legalBalls = 0;
        let overRuns = 0;
        let target = null;

        for (const b of allBalls) {
            const inn1Done = inn === 1 && (wickets >= 10 || legalBalls >= 120);
            const inn2Done = inn === 2 && (wickets >= 10 || legalBalls >= 120 || (target !== null && runs >= target));

            if (inn1Done) {
                target = runs + 1;
                inn = 2;
                runs = 0;
                wickets = 0;
                legalBalls = 0;
                overRuns = 0;
            } else if (inn2Done) {
                inn = 1;
                target = null;
                runs = 0;
                wickets = 0;
                legalBalls = 0;
                overRuns = 0;
            }

            legalBalls += 1;
            if (b.wicket) {
                wickets += 1;
            } else {
                runs += b.runs || 0;
                overRuns += b.runs || 0;
            }
            if (legalBalls % 6 === 0) {
                overRuns = 0;
            }
        }

        currentInnings = inn;
        targetScore = target;
        matchScore.innings = inn;
        matchScore.battingTeam = inn === 1 ? "INDIA" : "AUSTRALIA";
        matchScore.target = target;
        matchScore.runs = runs;
        matchScore.wickets = wickets;
        matchScore.legalBalls = legalBalls;
        currentOver = Math.floor(legalBalls / 6);
        currentBall = legalBalls % 6;
        currentOverRuns = overRuns;
        matchResultText = inn === 1
            ? "India is batting | 1st Innings"
            : `Australia need ${Math.max(0, target - runs)} runs from ${Math.max(0, 120 - legalBalls)} balls`;
        matchScore.resultText = matchResultText;

        console.log(`Starting sequence from ${sequence} | Restored match:`, matchScore);

        if (process.env.REDIS_URL) {
            const pubClient = createClient({ url: process.env.REDIS_URL });
            const subClient = pubClient.duplicate();

            pubClient.on("error", (err) => console.error("Redis Pub Error:", err.message));
            subClient.on("error", (err) => console.error("Redis Sub Error:", err.message));

            await Promise.all([pubClient.connect(), subClient.connect()]);
            io.adapter(createAdapter(pubClient, subClient));
            console.log("Redis Pub/Sub connected");
        }

        server.listen(PORT, () => {
            console.log(`Krikbuzz backend running on port ${PORT}`);
        });

        if (process.env.RUN_SIMULATOR !== "false") {
            startSimulator();
        }
    })
    .catch((error) => {
        console.error("Startup failed:", error.message);
    });
