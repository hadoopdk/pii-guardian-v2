# PII Guardian v2 - Chrome Extension

A Chrome extension that protects your personal information when using AI chatbots. v2 adds **AI-powered detection** using Gemini Flash and Claude Haiku on top of the existing real-time regex engine.

![PII Guardian](icons/icon128.png)

## What's New in v2

- **AI-Powered Detection** — Connects to Gemini Flash or Claude Haiku for deeper, context-aware PII analysis
- **Live Streaming Log** — Watch the AI response arrive token by token in a terminal-style panel
- **Structured JSON Output** — Every AI response is validated against a strict schema
- **Auto Retry** — If the AI returns invalid JSON, the extension retries once with the error message included
- **Borderline Reasoning** — AI explains why borderline values (large numbers, codes) were or were not flagged
- **Model Benchmarks** — Compare Gemini Flash vs Claude Haiku on latency, cost, and accuracy
- **Config File** — Store API keys and model IDs in a local `config.js` (never committed to git)

## Features

| Feature | v1 | v2 |
|---------|----|----|
| Real-time regex PII detection | ✓ | ✓ |
| One-click anonymization | ✓ | ✓ |
| Response monitoring | ✓ | ✓ |
| Data removal requests | ✓ | ✓ |
| Privacy dashboard | ✓ | ✓ |
| AI-powered detection | ✗ | ✓ |
| Streaming live output | ✗ | ✓ |
| JSON schema validation + retry | ✗ | ✓ |
| Borderline case reasoning | ✗ | ✓ |
| Model benchmark table | ✗ | ✓ |

## Supported PII Types

| Type | Example | Risk |
|------|---------|------|
| Email | john@example.com | High |
| Phone | +91 9876543210 | High |
| SSN | 123-45-6789 | Critical |
| Credit Card | 4111-1111-1111-1111 | Critical |
| Address | 123 Main St | Medium |
| Full Name | John Smith | Medium |
| Bank Account | 123456789 | Critical |
| Passport | A12345678 | Critical |
| Date of Birth | 01/01/1990 | High |
| Medical ID | MED-12345 | High |
| IP Address | 192.168.1.1 | Low |

## AI Detection — How It Works

```
User types message
       ↓
Regex scan (instant) → warning banner
       ↓
AI analysis (async) → streaming log panel appears
       ↓
Token-by-token response streams in live
       ↓
JSON schema validation
  ├─ Valid → show structured findings
  └─ Invalid → retry with error message → validate again
       ↓
Show: findings, confidence, risk level, reasoning, cost
```

## Installation

### From Source (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/hadoopdk/pii-guardian-v2.git
   ```
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle top-right)
4. Click **Load unpacked** and select the cloned folder

### Add API Keys (optional — for AI detection)

Create a `config.js` file in the extension folder (already in `.gitignore`):

```js
const DEV_CONFIG = {
  geminiApiKey: "YOUR_GEMINI_KEY",   // free at aistudio.google.com/apikey
  claudeApiKey: "YOUR_CLAUDE_KEY",   // console.anthropic.com
  aiModel: "gemini",                 // "gemini" | "claude" | "regex"
  geminiModel: "gemini-3.1-flash-lite",
  claudeModel:  "claude-haiku-4-5",
};
```

Or set keys from the extension Options page. Keys are stored locally in Chrome storage and never sent anywhere except the respective AI provider.

## Benchmark Results

| Model | Avg Latency | Cost per scan | Schema Valid | Detection |
|-------|-------------|---------------|--------------|-----------|
| Gemini 3.1 Flash Lite | ~700ms | ~$0.000063 | 100% | 100% |
| Claude Haiku 4.5 | ~1200ms | ~$0.000500 | 100% | 100% |

Run your own benchmark:
```bash
cd benchmark
GEMINI_API_KEY=your_key node run_benchmark.js
```

Full results: [benchmark/RESULTS.md](benchmark/RESULTS.md)

## Demo

[![PII Guardian Demo](screenshots/chatgpt-warning.jpg)](https://youtu.be/8HRBzvhaJuo)

## Privacy

- Regex detection is fully local — no network calls
- AI detection sends only the text you typed to Google or Anthropic (same as using their products directly)
- API keys are stored in Chrome's local storage, never in the cloud
- No analytics, no tracking, no third-party servers

## Permissions

- `storage` — Save settings and PII history locally
- `alarms` — Periodic privacy reminders
- `notifications` — Alert when PII detected in AI responses
- `activeTab` — Scan the current tab
- Host permissions for `generativelanguage.googleapis.com` and `api.anthropic.com` — AI analysis only

## License

MIT License
