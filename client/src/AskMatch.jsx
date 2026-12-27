import { useState } from "react";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";


export default function AskMatch() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

  
  async function askQuestion(e) {
    e.preventDefault();
    if (!question.trim()) return;
     const token = localStorage.getItem("token");
    if (!token) {
      setAnswer("Please log in to ask the AI.");
      return;
    }

    setLoading(true);
    setAnswer("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/demo/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ question })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setAnswer(data.error || data.message || "Please log in to ask the AI.");
      } else {
        setAnswer(data.answer);
      }
    } catch {
      setAnswer("Could not connect to the server.");
    }

    setLoading(false);
  }

  return (
    <section className="ask-match" style={{ flexDirection: "column", alignItems: "stretch", gap: "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div className="ask-icon">🤖</div>
          <div className="ask-content">
            <span>AI MATCH ASSISTANT</span>
            <h2>Ask the Match</h2>
            <p>
              Curious about the match? Ask questions and get answers from live match statistics.
            </p>
          </div>
        </div>

        <form onSubmit={askQuestion} style={{ display: "flex", gap: "0.5rem", flex: 1, minWidth: "260px" }}>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., What is the current score?"
            style={{ flex: 1, padding: "0.75rem 1rem", borderRadius: "8px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
          />
          <button type="submit" className="ask-btn" disabled={loading}>
            {loading ? "Thinking..." : "Ask AI"} <span>→</span>
          </button>
        </form>
      </div>

      {answer && (
        <div style={{ background: "rgba(15, 23, 42, 0.85)", padding: "1rem 1.25rem", borderRadius: "10px", borderLeft: "4px solid #22c55e", color: "#f8fafc", lineHeight: 1.5 }}>
          <strong>✨ Krikbuzz AI:</strong> {answer}
        </div>
      )}
    </section>
  );
}
