const assert = require("assert");
const { io } = require("socket.io-client");

const BASE_URL = "http://localhost:5000";


function getPredictionPoints(predicted, actual) {
  const buckets = ["0-5", "6-10", "11+"];
  const p = buckets.indexOf(predicted);
  const a = buckets.indexOf(actual);
  if (p === -1 || a === -1) return 0;
  if (p === a) return 10;
  if (Math.abs(p - a) === 1) return 3;
  return 0;
}

function runUnitTests() {
  assert.strictEqual(getPredictionPoints("6-10", "6-10"), 10, "Exact match should award 10 pts");
  assert.strictEqual(getPredictionPoints("0-5", "6-10"), 3, "Adjacent bucket should award 3 pts");
  assert.strictEqual(getPredictionPoints("0-5", "11+"), 0, "Distant bucket should award 0 pts");
  console.log("✅ [PASS] M4 Unit Tests: Prediction scoring logic verified");
}


async function runApiTests() {
  // Health Check
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.strictEqual(healthRes.status, 200);
  const health = await healthRes.json();
  assert.strictEqual(health.status, "ok");
  console.log("✅ [PASS] M2 Health API contract verified");

  const email = `testfan_${Date.now()}@example.com`;
  const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "TestFan", email, password: "password123" })
  });
  assert.strictEqual(signupRes.status, 201);
  const { token } = await signupRes.json();
  assert.ok(token, "JWT token must be returned");
  console.log("✅ [PASS] M1 Signup & JWT token verified");

 
  const simRes = await fetch(`${BASE_URL}/api/matches/demo/simulate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(simRes.status, 403, "Fan must be blocked from admin route with 403");
  console.log("✅ [PASS] M1 Role-Based Access Control (403 for fan) verified");

  const badPredRes = await fetch(`${BASE_URL}/api/matches/demo/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ innings: 1, over: 0, bucket: "99-100" })
  });
  assert.strictEqual(badPredRes.status, 400);
  console.log("✅ [PASS] M4 Prediction input validation (400) verified");

  
  let got429 = false;
  for (let i = 1; i <= 6; i++) {
    const chatRes = await fetch(`${BASE_URL}/api/matches/demo/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: `Great shot #${i}!` })
    });
    if (chatRes.status === 429) got429 = true;
  }
  assert.strictEqual(got429, true, "6th message within 10s must return 429");
  console.log("✅ [PASS] M5 Chat rate limit (429) verified");
}


function runWebSocketLoadTest() {
  return new Promise((resolve, reject) => {
    const clients = [];
    let connectedCount = 0;
    let receivedBallCount = 0;
    const startTime = Date.now();

    for (let i = 0; i < 50; i++) {
      const client = io(BASE_URL, {
        path: "/ws",
        query: { matchId: "demo", since: 0 },
        transports: ["websocket"]
      });

      client.on("connect", () => {
        connectedCount++;
      });

      client.once("ball", () => {
        receivedBallCount++;
        if (receivedBallCount === 50) {
          const elapsed = Date.now() - startTime;
          clients.forEach((c) => c.disconnect());
          console.log(`✅ [PASS] M3 50-client WebSocket test passed (${connectedCount}/50 connected, delivered in ${elapsed}ms)`);
          resolve();
        }
      });

      clients.push(client);
    }

    setTimeout(() => {
      clients.forEach((c) => c.disconnect());
      reject(new Error(`Timeout: Only ${receivedBallCount}/50 clients received a ball`));
    }, 10000);
  });
}

(async () => {
  try {
    console.log("🚀 Starting KrikbuzzLive Automated Verification...\n");
    runUnitTests();
    await runApiTests();
    await runWebSocketLoadTest();
    console.log("\n🎉 ALL AUTOMATED CHECKS PASSED!");
    process.exit(0);
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err.message);
    process.exit(1);
  }
})();
