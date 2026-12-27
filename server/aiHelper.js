const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const MODEL = "gemini-3.1-flash-lite";


async function askGemini(question, matchData) {
  const prompt = `
You are a cricket match assistant.

Answer the user's question using only the match data provided below.

Rules:
- Never invent scores, player names, wickets, or statistics.
- If the requested information is missing (such as individual player names or top scorer), clearly say: "Individual player statistics are not available in this demo match."
- Explain the answer in simple English.
- Keep the answer short and useful.

Match Data:
${JSON.stringify(matchData)}

User Question:
${question}
`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt
    });
    return response.text;
  } catch (err) {
    console.warn("Gemini fallback used:", err.message);
    return `${matchData.battingTeam} is currently ${matchData.score}/${matchData.wickets} in ${matchData.overs} overs (Run Rate: ${matchData.runRate}). Status: ${matchData.status}.`;
  }
}


async function generateBallCommentary(ballInfo) {
  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `Write a single short, exciting 1-sentence cricket commentary line for this ball: ${JSON.stringify(ballInfo)}`
    });
    return response.text.trim();
  } catch {
    return null;
  }
}


async function isMessageAbusive(text) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `
Classify this cricket fan chat message.

Reply ONLY YES if it contains abuse, hate speech,
harassment, threats, or severe profanity.

Reply ONLY NO if it is safe.

Message:
${text}
`
  });

  const result = response.text.trim().toUpperCase();

  if (result.startsWith("YES")) return true;
  if (result.startsWith("NO")) return false;

  throw new Error("AI moderation returned an invalid response");
}


async function generateInningsSummary(matchData) {
  const prompt = `
You are a cricket match analyst.

Generate exactly 3 short highlights about the completed innings.

Rules:
- Use only the match data provided.
- Never invent player names, statistics, or events.
- Mention only facts supported by the data.
- Return exactly 3 bullet points.

Match Data:
${JSON.stringify(matchData)}
`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt
  });

  return response.text.trim();
}

module.exports = {
  askGemini,
  generateBallCommentary,
  isMessageAbusive,
  generateInningsSummary
};
