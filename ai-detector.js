// AI-powered PII detector with streaming, JSON schema validation, and retry logic

const PII_JSON_SCHEMA = {
  type: "object",
  required: ["pii_detected", "findings", "overall_risk", "recommendation"],
  properties: {
    pii_detected: { type: "boolean" },
    findings: {
      type: "array",
      items: {
        type: "object",
        required: ["type", "value", "risk_level", "confidence"],
        properties: {
          type: { type: "string", enum: ["EMAIL", "PHONE", "SSN", "CREDIT_CARD", "ADDRESS", "DATE_OF_BIRTH", "PASSPORT", "IP_ADDRESS", "DRIVERS_LICENSE", "BANK_ACCOUNT", "FULL_NAME", "MEDICAL_ID", "OTHER"] },
          value: { type: "string" },
          risk_level: { type: "string", enum: ["low", "medium", "high", "critical"] },
          confidence: { type: "number" }
        }
      }
    },
    overall_risk: { type: "string", enum: ["safe", "low", "medium", "high", "critical"] },
    recommendation: { type: "string" }
  }
};

const SYSTEM_PROMPT = `You are a PII (Personally Identifiable Information) detection expert.
Analyze the given text and identify any personal information.
You MUST respond with ONLY valid JSON matching this exact schema:
{
  "pii_detected": boolean,
  "findings": [
    {
      "type": "EMAIL|PHONE|SSN|CREDIT_CARD|ADDRESS|DATE_OF_BIRTH|PASSPORT|IP_ADDRESS|DRIVERS_LICENSE|BANK_ACCOUNT|FULL_NAME|MEDICAL_ID|OTHER",
      "value": "the exact PII value found",
      "risk_level": "low|medium|high|critical",
      "confidence": 0.0-1.0
    }
  ],
  "overall_risk": "safe|low|medium|high|critical",
  "recommendation": "brief actionable advice"
}
Return ONLY the JSON object. No markdown, no explanation, no code blocks.`;

function validateSchema(obj) {
  if (typeof obj.pii_detected !== "boolean") return { valid: false, error: "pii_detected must be boolean" };
  if (!Array.isArray(obj.findings)) return { valid: false, error: "findings must be array" };
  if (!["safe", "low", "medium", "high", "critical"].includes(obj.overall_risk)) return { valid: false, error: "invalid overall_risk value" };
  if (typeof obj.recommendation !== "string") return { valid: false, error: "recommendation must be string" };
  for (const f of obj.findings) {
    if (!f.type || !f.value || !f.risk_level || typeof f.confidence !== "number") {
      return { valid: false, error: `Invalid finding: ${JSON.stringify(f)}` };
    }
    if (f.confidence < 0 || f.confidence > 1) return { valid: false, error: "confidence must be 0-1" };
  }
  return { valid: true };
}

function parseJSONResponse(text) {
  // Strip markdown code blocks if present
  let clean = text.trim();
  clean = clean.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "");
  return JSON.parse(clean);
}

// --- Gemini Flash streaming ---
async function analyzeWithGemini(text, apiKey, onChunk) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:streamGenerateContent?alt=sse&key=${apiKey}`;
  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ parts: [{ text: `Analyze this text for PII:\n\n${text}` }] }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 1024,
      responseMimeType: "application/json"
    }
  };

  const start = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${err}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  let inputTokens = 0, outputTokens = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data);
        const piece = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (piece) {
          fullText += piece;
          if (onChunk) onChunk(piece, fullText);
        }
        // token usage
        if (parsed.usageMetadata) {
          inputTokens = parsed.usageMetadata.promptTokenCount || 0;
          outputTokens = parsed.usageMetadata.candidatesTokenCount || 0;
        }
      } catch (_) {}
    }
  }

  const latency = Date.now() - start;
  // Gemini Flash pricing: $0.075/1M input, $0.30/1M output tokens (as of 2025)
  const cost = (inputTokens * 0.075 + outputTokens * 0.30) / 1_000_000;

  return { text: fullText, latency, inputTokens, outputTokens, cost };
}

// --- Claude Haiku streaming ---
async function analyzeWithClaude(text, apiKey, onChunk) {
  const url = "https://api.anthropic.com/v1/messages";
  const body = {
    model: "claude-haiku-4-5",
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Analyze this text for PII:\n\n${text}` }],
    stream: true
  };

  const start = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Claude API error ${res.status}: ${err}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  let inputTokens = 0, outputTokens = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data);
        if (parsed.type === "content_block_delta") {
          const piece = parsed.delta?.text || "";
          if (piece) {
            fullText += piece;
            if (onChunk) onChunk(piece, fullText);
          }
        }
        if (parsed.type === "message_delta" && parsed.usage) {
          outputTokens = parsed.usage.output_tokens || 0;
        }
        if (parsed.type === "message_start" && parsed.message?.usage) {
          inputTokens = parsed.message.usage.input_tokens || 0;
        }
      } catch (_) {}
    }
  }

  const latency = Date.now() - start;
  // Claude Haiku pricing: $0.80/1M input, $4.00/1M output (as of 2025)
  const cost = (inputTokens * 0.80 + outputTokens * 4.00) / 1_000_000;

  return { text: fullText, latency, inputTokens, outputTokens, cost };
}

// --- Main analyze function with retry ---
async function analyzeWithAI(text, model, apiKey, onChunk) {
  const analyzeFn = model === "gemini" ? analyzeWithGemini : analyzeWithClaude;

  // First attempt
  let result = await analyzeFn(text, apiKey, onChunk);
  let parsed, validation;

  try {
    parsed = parseJSONResponse(result.text);
    validation = validateSchema(parsed);
  } catch (e) {
    validation = { valid: false, error: `JSON parse error: ${e.message}` };
  }

  // Retry once if invalid
  if (!validation.valid) {
    console.warn(`[PII Guardian] Validation failed (${validation.error}), retrying...`);
    const retryPrompt = `Your previous response was invalid. Error: ${validation.error}\n\nAnalyze this text for PII and respond with ONLY valid JSON:\n\n${text}`;
    const retryAnalyzeFn = model === "gemini"
      ? (t, k, cb) => analyzeWithGemini(t, k, cb)
      : (t, k, cb) => analyzeWithClaude(t, k, cb);

    result = await retryAnalyzeFn(retryPrompt, apiKey, onChunk);
    try {
      parsed = parseJSONResponse(result.text);
      validation = validateSchema(parsed);
    } catch (e) {
      validation = { valid: false, error: `Retry JSON parse error: ${e.message}` };
    }
  }

  return {
    ...result,
    parsed: validation.valid ? parsed : null,
    valid: validation.valid,
    validationError: validation.error || null,
    model,
    retried: !validation.valid
  };
}
