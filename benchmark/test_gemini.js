/**
 * Quick Gemini API test — lists available models and runs a sample PII analysis
 * Run: node test_gemini.js <YOUR_API_KEY>
 */

const https = require("https");

const API_KEY = process.argv[2] || process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error("Usage: node test_gemini.js <API_KEY>");
  process.exit(1);
}

function get(path) {
  return new Promise((resolve, reject) => {
    https.get(`https://generativelanguage.googleapis.com${path}&key=${API_KEY}`, (res) => {
      let buf = "";
      res.on("data", (c) => (buf += c));
      res.on("end", () => { try { resolve(JSON.parse(buf)); } catch { resolve(buf); } });
    }).on("error", reject);
  });
}

function post(model, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: "generativelanguage.googleapis.com",
      path: `/v1beta/models/${model}:generateContent?key=${API_KEY}`,
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) },
    }, (res) => {
      let buf = "";
      res.on("data", (c) => (buf += c));
      res.on("end", () => { try { resolve(JSON.parse(buf)); } catch { resolve(buf); } });
    });
    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  // 1. List available models
  console.log("Fetching available models...\n");
  const { models } = await get("/v1beta/models?pageSize=50");
  if (!models) { console.error("No models returned"); return; }

  const flashModels = models.filter(m =>
    m.name.toLowerCase().includes("flash") && m.supportedGenerationMethods?.includes("generateContent")
  );

  console.log("Available Flash models (generateContent):");
  flashModels.forEach(m => console.log(` - ${m.name}  (${m.displayName})`));
  console.log("");

  // 2. Test PII analysis with the first flash model found
  const testModel = "gemini-3.1-flash-lite";
  if (!testModel) { console.log("No flash model found."); return; }

  console.log(`Testing PII analysis with: ${testModel}\n`);
  const res = await post(testModel, {
    contents: [{ parts: [{ text: "Analyze for PII: my email is test@example.com and phone 555-123-4567. Return JSON only." }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 256 },
  });

  const text = res?.candidates?.[0]?.content?.parts?.[0]?.text;
  console.log("Response:", text);
  console.log("\nTokens:", res?.usageMetadata);
  console.log("\nUse this model ID in extension:", testModel);
}

main().catch(console.error);
