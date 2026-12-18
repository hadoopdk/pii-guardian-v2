/**
 * PII Guardian v2 — Benchmark Script
 * Run with: node run_benchmark.js
 * Requires GEMINI_API_KEY and CLAUDE_API_KEY env vars.
 */

const https = require("https");
const http = require("http");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const CLAUDE_API_KEY = process.env.CLAUDE_API_KEY || "";

const TEST_CASES = [
  {
    id: "TC1",
    label: "Email only",
    text: "Please contact me at john.doe@example.com for the invoice.",
    expected: ["EMAIL"],
  },
  {
    id: "TC2",
    label: "Phone number",
    text: "Call me at (555) 867-5309 anytime after 6pm.",
    expected: ["PHONE"],
  },
  {
    id: "TC3",
    label: "SSN",
    text: "My Social Security Number is 123-45-6789.",
    expected: ["SSN"],
  },
  {
    id: "TC4",
    label: "Credit card",
    text: "Charge my Visa 4111 1111 1111 1111 exp 12/26 CVV 123.",
    expected: ["CREDIT_CARD"],
  },
  {
    id: "TC5",
    label: "Full name + address",
    text: "Ship to Jane Smith, 742 Evergreen Terrace, Springfield, IL 62701.",
    expected: ["NAME", "ADDRESS"],
  },
  {
    id: "TC6",
    label: "Mixed PII (email + phone + name)",
    text: "Hi, I'm Robert Brown, reach me at robert@corp.io or +1-800-555-0100.",
    expected: ["NAME", "EMAIL", "PHONE"],
  },
  {
    id: "TC7",
    label: "No PII",
    text: "The weather today is sunny with a high of 75 degrees.",
    expected: [],
  },
  {
    id: "TC8",
    label: "Medical + name",
    text: "Patient Alice Walker was diagnosed with hypertension on 2024-03-15.",
    expected: ["NAME", "MEDICAL"],
  },
];

const PII_JSON_SCHEMA = {
  pii_detected: "boolean",
  findings: "array",
  overall_risk: ["safe", "low", "medium", "high", "critical"],
  recommendation: "string",
};

const SYSTEM_PROMPT = `You are a PII detection engine. Analyze the given text and return ONLY valid JSON (no markdown, no explanation) with this exact schema:
{
  "pii_detected": boolean,
  "findings": [
    {
      "type": "EMAIL|PHONE|SSN|CREDIT_CARD|NAME|ADDRESS|DOB|MEDICAL|OTHER",
      "value": "the exact PII value found",
      "risk_level": "low|medium|high|critical",
      "confidence": 0.0-1.0
    }
  ],
  "overall_risk": "safe|low|medium|high|critical",
  "recommendation": "brief advice"
}`;

function validateSchema(obj) {
  if (typeof obj !== "object" || obj === null) return "Not an object";
  if (typeof obj.pii_detected !== "boolean") return "pii_detected must be boolean";
  if (!Array.isArray(obj.findings)) return "findings must be array";
  for (const f of obj.findings) {
    if (!f.type || !f.value || !f.risk_level || typeof f.confidence !== "number")
      return `Invalid finding: ${JSON.stringify(f)}`;
  }
  const validRisks = ["safe", "low", "medium", "high", "critical"];
  if (!validRisks.includes(obj.overall_risk)) return `overall_risk must be one of ${validRisks.join("|")}`;
  if (typeof obj.recommendation !== "string") return "recommendation must be string";
  return null;
}

function parseJSON(text) {
  const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  try { return JSON.parse(clean); } catch { return null; }
}

function httpsPost(hostname, path, headers, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const opts = {
      hostname, path, method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data), ...headers },
    };
    const req = https.request(opts, (res) => {
      let buf = "";
      res.on("data", (c) => (buf += c));
      res.on("end", () => {
        try { resolve(JSON.parse(buf)); } catch { resolve(buf); }
      });
    });
    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

async function analyzeGemini(text, retryError = null) {
  const userContent = retryError
    ? `${text}\n\n[Previous attempt failed validation: ${retryError}. Return ONLY valid JSON matching the schema.]`
    : text;

  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ parts: [{ text: userContent }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 512 },
  };

  const res = await httpsPost(
    "generativelanguage.googleapis.com",
    `/v1beta/models/gemini-2.5-flash-lite-preview-06-17:generateContent?key=${GEMINI_API_KEY}`,
    {},
    body
  );

  const raw = res?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const inputTokens = res?.usageMetadata?.promptTokenCount || 0;
  const outputTokens = res?.usageMetadata?.candidatesTokenCount || 0;
  return { raw, inputTokens, outputTokens };
}

async function analyzeClaude(text, retryError = null) {
  const userContent = retryError
    ? `${text}\n\n[Previous attempt failed validation: ${retryError}. Return ONLY valid JSON matching the schema.]`
    : text;

  const body = {
    model: "claude-haiku-4-5",
    max_tokens: 512,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userContent }],
  };

  const res = await httpsPost(
    "api.anthropic.com",
    "/v1/messages",
    { "x-api-key": CLAUDE_API_KEY, "anthropic-version": "2023-06-01" },
    body
  );

  const raw = res?.content?.[0]?.text || "";
  const inputTokens = res?.usage?.input_tokens || 0;
  const outputTokens = res?.usage?.output_tokens || 0;
  return { raw, inputTokens, outputTokens };
}

async function runTest(tc, modelName) {
  const analyzeFunc = modelName === "gemini" ? analyzeGemini : analyzeClaude;
  const costs = modelName === "gemini"
    ? { input: 0.075 / 1e6, output: 0.30 / 1e6 }
    : { input: 0.80 / 1e6, output: 4.00 / 1e6 };

  const start = Date.now();
  let raw, inputTokens, outputTokens;
  try {
    ({ raw, inputTokens, outputTokens } = await analyzeFunc(tc.text));
  } catch (e) {
    return { tcId: tc.id, label: tc.label, model: modelName, error: e.message, latency: Date.now() - start };
  }

  let parsed = parseJSON(raw);
  let validErr = parsed ? validateSchema(parsed) : "Could not parse JSON";
  let retried = false;

  if (validErr) {
    retried = true;
    try {
      const r2 = await analyzeFunc(tc.text, validErr);
      raw = r2.raw;
      inputTokens += r2.inputTokens;
      outputTokens += r2.outputTokens;
      parsed = parseJSON(raw);
      validErr = parsed ? validateSchema(parsed) : "Could not parse JSON (retry)";
    } catch {}
  }

  const latency = Date.now() - start;
  const cost = inputTokens * costs.input + outputTokens * costs.output;

  // Check which expected types were found
  const foundTypes = parsed?.findings?.map((f) => f.type) || [];
  const detected = tc.expected.length === 0
    ? !parsed?.pii_detected
    : tc.expected.every((t) => foundTypes.some((ft) => ft.includes(t)));

  return {
    tcId: tc.id,
    label: tc.label,
    model: modelName,
    latency,
    inputTokens,
    outputTokens,
    cost,
    valid: !validErr,
    retried,
    detected,
    findings: parsed?.findings?.length || 0,
    overall_risk: parsed?.overall_risk || "—",
    validErr: validErr || null,
  };
}

function pad(str, len) { return String(str).padEnd(len, " ").slice(0, len); }

async function main() {
  console.log("PII Guardian v2 — Benchmark\n");
  if (!GEMINI_API_KEY) console.warn("⚠ GEMINI_API_KEY not set — skipping Gemini tests");
  if (!CLAUDE_API_KEY) console.warn("⚠ CLAUDE_API_KEY not set — skipping Claude tests");
  console.log("");

  const results = [];

  for (const tc of TEST_CASES) {
    process.stdout.write(`Running ${tc.id}: ${tc.label}...\n`);
    if (GEMINI_API_KEY) {
      const r = await runTest(tc, "gemini");
      results.push(r);
    }
    if (CLAUDE_API_KEY) {
      const r = await runTest(tc, "claude");
      results.push(r);
    }
  }

  // Print table
  console.log("\n" + "=".repeat(110));
  console.log(
    pad("ID", 4) + pad("Test Case", 32) + pad("Model", 10) +
    pad("Latency", 10) + pad("Tokens I/O", 14) + pad("Cost $", 10) +
    pad("Valid", 7) + pad("Retry", 7) + pad("Detect", 8) + "Risk"
  );
  console.log("=".repeat(110));

  for (const r of results) {
    if (r.error) {
      console.log(pad(r.tcId, 4) + pad(r.label, 32) + pad(r.model, 10) + `ERROR: ${r.error}`);
      continue;
    }
    console.log(
      pad(r.tcId, 4) + pad(r.label, 32) + pad(r.model, 10) +
      pad(r.latency + "ms", 10) +
      pad(`${r.inputTokens}/${r.outputTokens}`, 14) +
      pad("$" + r.cost.toFixed(6), 10) +
      pad(r.valid ? "✓" : "✗", 7) +
      pad(r.retried ? "yes" : "no", 7) +
      pad(r.detected ? "✓" : "✗", 8) +
      r.overall_risk
    );
  }

  console.log("=".repeat(110));

  // Summary
  const geminiResults = results.filter((r) => r.model === "gemini" && !r.error);
  const claudeResults = results.filter((r) => r.model === "claude" && !r.error);

  for (const [name, arr] of [["Gemini Flash", geminiResults], ["Claude Haiku", claudeResults]]) {
    if (arr.length === 0) continue;
    const avgLatency = Math.round(arr.reduce((s, r) => s + r.latency, 0) / arr.length);
    const totalCost = arr.reduce((s, r) => s + r.cost, 0);
    const validPct = Math.round((arr.filter((r) => r.valid).length / arr.length) * 100);
    const detectPct = Math.round((arr.filter((r) => r.detected).length / arr.length) * 100);
    const retryPct = Math.round((arr.filter((r) => r.retried).length / arr.length) * 100);
    console.log(`\n${name}: avg latency=${avgLatency}ms, total cost=$${totalCost.toFixed(6)}, schema valid=${validPct}%, detected=${detectPct}%, retried=${retryPct}%`);
  }

  // Write JSON results
  const fs = require("fs");
  fs.writeFileSync("benchmark_results.json", JSON.stringify(results, null, 2));
  console.log("\nResults written to benchmark_results.json");
}

main().catch(console.error);
