import { useState, useEffect } from "react";
import "./App.css";
import useLiveMatch from "./useLiveMatch";
import ChatPanel from "./ChatPanel";
import AskMatch from "./AskMatch";
import InningsSummary from "./InningsSummary";
import WicketNotifications from "./WicketNotifications";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";


function App() {
  const { balls, score, wicketAlert } = useLiveMatch("demo");

  // Auth State
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [predictionMsg, setPredictionMsg] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentOvers = latestBall ? latestBall.over : "0.0";
  const activeInnings = score.innings || 1;

 
  const currentInningsBallsList = balls.filter(
    (b) => (b.innings || 1) === activeInnings
  );

  const [overPart, ballPart] = currentOvers.split(".").map(Number);
  const currentOverNum = Number.isFinite(overPart) ? overPart : 0;
  const currentBallNum = Number.isFinite(ballPart) ? ballPart : 0;
  const currentInningsBalls = currentOverNum * 6 + currentBallNum;

  const upcomingOver = currentBallNum === 6 ? currentOverNum + 1 : currentOverNum;
  const isOverOpen = (currentBallNum === 0 || currentBallNum === 6) && score.wickets < 10 && currentOverNum < 20;

  const runRate =
    currentInningsBalls > 0
      ? ((score.runs / currentInningsBalls) * 6).toFixed(2)
      : "0.00";

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, []);

 
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch(`${API_URL}/api/matches/demo/leaderboard`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leaderboard) {
          const demoRivals = [
            { userId: "bot-1", name: "CricketFan", points: 13 },
            { userId: "bot-2", name: "SixerKing", points: 6 }
          ];
          const merged = [...data.leaderboard, ...demoRivals].sort(
            (a, b) => b.points - a.points
          );
          setLeaderboard(merged);
        }
      })
      .catch(() => {});
  }, [user, upcomingOver, activeInnings]);

  async function handlePredict(bucket) {
    setPredictionMsg("");
    const token = localStorage.getItem("token");

    if (!token) {
      setPredictionMsg("⚠️ Please log in first to predict.");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/matches/demo/predictions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          innings: activeInnings,
          over: upcomingOver,
          bucket
        })
      });

      const data = await res.json();
      if (res.ok) {
        setPredictionMsg(`✅ Locked "${bucket}" for Innings ${activeInnings}, Over ${upcomingOver}!`);
      } else {
        setPredictionMsg(`⚠️ ${data.message || data.error || "Prediction locked"}`);
      }
    } catch {
      setPredictionMsg("⚠️ Server connection error.");
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");

    const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
    const body = isSignup ? { name, email, password } : { email, password };

    try {
      const res = await fetch(`http://localhost:5000${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json();

      if (!res.ok) {
        setAuthError(data.message || "Authentication failed");
        return;
      }

      localStorage.setItem("token", data.token);
      setUser(data.user);
      setShowAuthModal(false);
      setName("");
      setEmail("");
      setPassword("");
    } catch {
      setAuthError("Could not connect to server");
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    setUser(null);
    setLeaderboard([]);
  }

  return (
    <div className="app">
      {/* Navigation Bar */}
      <nav className="navbar">
        <a href="#live" className="logo">
          <span className="logo-icon">🏏</span>
          Krikbuzz<span className="logo-green">Live</span>
        </a>

        <div className="nav-links">
          <a href="#live" className="active-link">Live Match</a>
          <a href="#predictions">Predictions</a>
          <a href="#leaderboard">Leaderboard</a>
          <a href="#chat">Fan Zone</a>
        </div>

        {user ? (
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span style={{ color: "#22c55e", fontWeight: 600 }}>
              👤 {user.name}
            </span>
            <button className="login-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        ) : (
          <button className="login-btn" onClick={() => setShowAuthModal(true)}>
            Login / Sign Up
          </button>
        )}
      </nav>

      {/* Login / Sign Up Modal */}
      {showAuthModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000
          }}
        >
          <div
            style={{
              background: "#1e293b",
              padding: "2rem",
              borderRadius: "12px",
              width: "100%",
              maxWidth: "380px",
              color: "#fff"
            }}
          >
            <h2 style={{ marginBottom: "1rem" }}>
              {isSignup ? "Create Fan Account" : "Login to KrikbuzzLive"}
            </h2>

            {authError && (
              <p style={{ color: "#f87171", marginBottom: "0.75rem" }}>
                {authError}
              </p>
            )}

            <form
              onSubmit={handleAuthSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
            >
              {isSignup && (
                <input
                  type="text"
                  placeholder="Your Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={{ padding: "0.65rem", borderRadius: "6px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
                />
              )}
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ padding: "0.65rem", borderRadius: "6px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={{ padding: "0.65rem", borderRadius: "6px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
              />

              <button type="submit" className="login-btn" style={{ width: "100%", marginTop: "0.5rem" }}>
                {isSignup ? "Sign Up" : "Login"}
              </button>
            </form>

            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "space-between", fontSize: "0.875rem" }}>
              <button
                type="button"
                onClick={() => setIsSignup(!isSignup)}
                style={{ background: "none", border: "none", color: "#22c55e", cursor: "pointer" }}
              >
                {isSignup ? "Already have an account? Login" : "New here? Sign Up"}
              </button>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="container">
        {/* Live Match Header */}
        <div className="page-header">
          <div>
            <p className="eyebrow">YOUR HOME FOR LIVE CRICKET</p>
            <h1>Match <span>Centre</span></h1>
            <p className="page-description">Every ball. Every moment. Every fan.</p>
            <WicketNotifications />
            {wicketAlert && (
              <div style={{ marginTop: "0.75rem", padding: "0.6rem 1rem", background: "#dc2626", color: "#fff", borderRadius: "8px", fontWeight: 700 }}>
                {wicketAlert}
              </div>
            )}
          </div>

          <div className="live-badge">
            <span className="live-dot"></span>
            {score.wickets >= 10 ? "MATCH COMPLETED" : "LIVE DEMO MATCH"}
          </div>
        </div>

        {/* Scoreboard */}
        <section className="score-card" id="live">
          <div className="score-card-top">
            <span>INTERNATIONAL CRICKET</span>
            <span className="match-format">T20 DEMO MATCH</span>
          </div>

                    <div className="teams">
            <div className="team">
              <div className="team-flag">🇮🇳</div>
              <p className="team-name">INDIA</p>
              <h2 className="team-score">
                {activeInnings === 2 && score.target ? (
                  <>{score.target - 1}<span> (1st Inn)</span></>
                ) : (
                  <>{score.runs}<span>/{score.wickets}</span></>
                )}
              </h2>
              <p className="team-overs">
                {activeInnings === 2 ? "Completed" : `${currentOvers} / 20.0 Overs`}
              </p>
              <span className={activeInnings === 2 ? "waiting-label" : "batting-label"}>
                {activeInnings === 2 ? "1ST INNINGS DONE" : "● BATTING"}
              </span>
            </div>

            <div className="vs-section">
              <div className="vs-line"></div>
              <span>VS</span>
              <div className="vs-line"></div>
            </div>

            <div className="team">
              <div className="team-flag">🇦🇺</div>
              <p className="team-name">AUSTRALIA</p>
              {activeInnings === 2 ? (
                <>
                  <h2 className="team-score">
                    {score.runs}<span>/{score.wickets}</span>
                  </h2>
                  <p className="team-overs">
                    {currentOvers} / 20.0 Overs (Target {score.target})
                  </p>
                  <span className="batting-label">● CHASING</span>
                </>
              ) : (
                <>
                  <h2 className="team-score waiting">Yet to bat</h2>
                  <p className="team-overs">Target pending</p>
                  <span className="waiting-label">2ND INNINGS</span>
                </>
              )}
            </div>
          </div>

          <div className="match-status">
            <span className="status-icon">🏏</span>
            {score.resultText || "India is batting | 1st Innings"}
          </div>


          {/* Match Statistics */}
          <div className="stats">
            <div className="stat-item">
              <span className="stat-icon">⚡</span>
              <p>RUN RATE</p>
              <h3>{runRate}</h3>
            </div>

            <div className="stat-item">
              <span className="stat-icon">🎯</span>
              <p>WICKETS</p>
              <h3>{score.wickets} <span>/ 10</span></h3>
            </div>

            <div className="stat-item">
              <span className="stat-icon">⏱️</span>
              <p>OVERS</p>
              <h3>{currentOvers}</h3>
            </div>
          </div>
        </section>

        {/* AI Innings Summary Card */}
        <InningsSummary />

        {/* Dashboard */}
        <div className="dashboard">
          {/* Ball by Ball */}
          <section className="panel ball-panel">
            <div className="panel-header">
              <div>
                <span className="panel-icon">🏏</span>
                <h2>Ball by Ball</h2>
              </div>
              <span className="panel-tag">LIVE FEED</span>
            </div>

                        <div className="ball-list">
              {currentInningsBallsList.length === 0 ? (
                <p style={{ padding: "1rem", opacity: 0.7 }}>
                  Waiting for live deliveries...
                </p>
              ) : (
                currentInningsBallsList.slice(-6).reverse().map((ball) =>{
                  const isBoundary = ball.runs === 4 || ball.runs === 6;
                  const badgeClass = ball.wicket
                    ? "wicket"
                    : isBoundary
                    ? "boundary"
                    : ball.runs === 0
                    ? "dot-ball"
                    : "single";

                  const badgeText = ball.wicket
                    ? "W"
                    : ball.runs === 0
                    ? "•"
                    : ball.runs;

                  return (
                    <div
                      key={ball.seq}
                      className={`ball ${isBoundary || ball.wicket ? "highlight" : ""}`}
                    >
                      <span className="ball-number">{ball.over}</span>
                      <span className="ball-result">{ball.commentary}</span>
                      <span className={`ball-badge ${badgeClass}`}>{badgeText}</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="commentary-box">
              <div className="commentary-heading">
                <span>✨ AI COMMENTARY</span>
                <span className="ai-tag">AI POWERED</span>
              </div>
              <p>
                {latestBall
                  ? `Ball ${latestBall.over}: ${latestBall.commentary}`
                  : "Waiting for the next delivery to generate live commentary..."}
              </p>
            </div>
          </section>

          {/* Predictions */}
          <section className="panel prediction-panel" id="predictions">
            <div className="panel-header">
              <div>
                <span className="panel-icon">🎯</span>
                <h2>Over Prediction</h2>
              </div>
              <span className="panel-tag purple-tag">OVER {upcomingOver}</span>
            </div>

            <div className="prediction-banner">
              <span className="prediction-emoji">🔮</span>
              <div>
                <h3>Predict Over {upcomingOver}</h3>
                <p>How many runs will India score?</p>
              </div>
            </div>

            <div className="prediction-options">
              <button className="prediction-btn" onClick={() => handlePredict("0-5")}>
                <span>0 – 5</span>
                <small>RUNS</small>
              </button>
              <button className="prediction-btn" onClick={() => handlePredict("6-10")}>
                <span>6 – 10</span>
                <small>RUNS</small>
              </button>
              <button className="prediction-btn" onClick={() => handlePredict("11+")}>
                <span>11+</span>
                <small>RUNS</small>
              </button>
            </div>

            {predictionMsg && (
              <p style={{ marginTop: "0.75rem", fontWeight: 600, textAlign: "center", color: "#22c55e" }}>
                {predictionMsg}
              </p>
            )}

            <div className="prediction-footer">
              <span>
                {isOverOpen
                  ? `🟢 Open now! Submit before Over ${upcomingOver} starts`
                  : "🔒 Predictions lock once the over starts"}
              </span>
            </div>
          </section>

          {/* Leaderboard */}
          <section className="panel leaderboard-panel" id="leaderboard">
            <div className="panel-header">
              <div>
                <span className="panel-icon">🏆</span>
                <h2>Leaderboard</h2>
              </div>
              <span className="panel-tag gold-tag">TOP FANS</span>
            </div>

            <div className="leaderboard-banner">
              <div>
                <p>YOUR MATCH RANKING</p>
                <h3>Predict. Score. Win.</h3>
              </div>
              <span className="trophy-icon">🏆</span>
            </div>

            {leaderboard.length === 0 ? (
              <p style={{ padding: "1rem", opacity: 0.75, textAlign: "center" }}>
                {user
                  ? "No completed over predictions yet. Predict an over to score!"
                  : "Log in to view live fan rankings."}
              </p>
            ) : (
              leaderboard.map((entry, index) => {
                const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`;
                return (
                  <div
                    key={entry.userId}
                    className={`leader-row ${index === 0 ? "first-place" : ""}`}
                  >
                    <span className="rank">{medal}</span>
                    <div className="leader-avatar avatar-green">
                      {entry.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="leader-info">
                      <h4>{entry.name}</h4>
                      <p>Match Predictor</p>
                    </div>
                    <span className="points">
                      {entry.points} <small>PTS</small>
                    </span>
                  </div>
                );
              })
            )}
          </section>

          {/* Fan Zone Chat Component */}
          <ChatPanel />
        </div>

      
        <AskMatch />
      </main>

      <footer>
        <div className="footer-logo">
          🏏 Krikbuzz<span>Live</span>
        </div>
        <p>Your home for live cricket, predictions and fan moments.</p>
        <p className="copyright">© 2026 Krikbuzz Live. Built for cricket fans.</p>
      </footer>
    </div>
  );
}

export default App;




