import { useEffect, useState } from "react";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function InningsSummary() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  async function fetchSummary() {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/demo/summary`
      );

      if (!response.ok) {
        throw new Error("Summary not available");
      }

      const data = await response.json();
      setSummary(data.summary);
    } catch {
      console.log("Summary not ready yet");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSummary();

    const interval = setInterval(fetchSummary, 5000);

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <p>Loading innings summary...</p>;
  }

  if (!summary) {
    return (
      <div className="summary-card">
        <h3>✨ AI Innings Summary</h3>
        <p>Summary will appear when the innings ends.</p>
      </div>
    );
  }

  const highlights = Array.isArray(summary)
    ? summary
    : summary.split("\n").filter((line) => line.trim());

  return (
    <div className="summary-card">
      <h3>✨ AI Innings Summary</h3>

      {highlights.slice(0, 3).map((highlight, index) => (
        <p key={index}>{highlight}</p>
      ))}
    </div>
  );
}

export default InningsSummary;
