# PII Guardian - Chrome Extension

A Chrome extension that protects your personal information when using AI chatbots like ChatGPT, Claude, Gemini, Copilot, Poe, and Perplexity.

![PII Guardian](icons/icon128.png)

## Features

- **Real-time PII Detection** — Detects emails, phone numbers, addresses, SSNs, credit card numbers, and more as you type
- **One-click Anonymization** — Replace sensitive data with smart placeholders like `[EMAIL_1]`, `[PHONE_1]`
- **Response Monitoring** — Scans AI responses for any PII leakage and highlights it
- **Data Removal Requests** — Generate and send removal requests directly in the chat
- **Privacy Dashboard** — Track all PII shared across sessions with risk scoring
- **Multi-platform Support** — Works with ChatGPT, Claude, Gemini, Copilot, Poe, Perplexity, and HuggingChat

## Installation

### From Source (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/hadoopdk/pii-guardian-extension.git
   ```
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in the top right)
4. Click **Load unpacked** and select the cloned folder
5. The PII Guardian icon will appear in your toolbar

## How It Works

1. **Type normally** in any supported AI chatbot
2. **PII Guardian detects** sensitive information in real-time
3. A **warning banner** appears with options to anonymize
4. Click **Anonymize** to review and replace PII with placeholders
5. The **anonymized message** is sent instead of your real data
6. **Responses are monitored** for any PII that might leak back

## Supported PII Types

| Type | Example | Placeholder |
|------|---------|-------------|
| Email | john@example.com | [EMAIL_1] |
| Phone | +91 9876543210 | [PHONE_1] |
| SSN | 123-45-6789 | [SSN_1] |
| Credit Card | 4111-1111-1111-1111 | [CC_1] |
| Address | 123 Main St | [ADDRESS_1] |
| Name | John Smith | [NAME_1] |

## Demo

[![PII Guardian Demo](screenshots/chatgpt-warning.jpg)](https://youtu.be/8HRBzvhaJuo)

## Screenshots

### PII Detection Warning
![Warning](screenshots/chatgpt-warning.jpg)

### Anonymization in Action
![Anonymize](screenshots/chatgpt-anonymize.jpg)

### Privacy Dashboard
![Dashboard](screenshots/popup-history.jpg)

### Response Monitoring
![Highlight](screenshots/chatgpt-highlight.jpg)

## Privacy

All processing happens locally in your browser. No data is sent to external servers. See [Privacy Policy](privacy-policy.html).

## Permissions

- `storage` — Save PII detection history and settings locally
- `alarms` — Schedule periodic cleanup of old data
- `notifications` — Alert when PII is detected in responses
- `activeTab` — Access the current tab to detect and anonymize PII
- Host permissions — Access supported AI chatbot websites

## License

MIT License
