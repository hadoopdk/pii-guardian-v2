# Privacy Policy — PII Guardian

**Last updated:** December 12, 2026

## Overview

PII Guardian is a Chrome extension that detects and protects personal information (PII) when you use AI chatbot websites. Your privacy is our top priority.

## Data Collection

**PII Guardian does not collect, transmit, or share any user data.** All processing happens entirely within your browser.

Specifically:

- **No data is sent to external servers.** The extension has no backend server and makes no network requests.
- **No analytics or tracking.** We do not use any analytics, telemetry, or tracking tools.
- **No personal information is stored remotely.** All data remains in your browser's local storage.

## Data Stored Locally

The extension stores the following data locally in your browser using Chrome's `storage.local` API:

- **User preferences** — Settings such as sensitivity level, auto-anonymize toggle, and notification preferences.
- **Placeholder mappings** — Mappings between detected PII and generated placeholders (e.g., `[EMAIL_1]`) to enable reversible anonymization within a session.
- **Detection history** — A local log of detected PII types (not the actual values) for the privacy dashboard.
- **Ignored values** — Values you have marked as "Not PII" to reduce false positives.

This data never leaves your browser and is cleared when you uninstall the extension.

## Permissions

The extension requests the following permissions:

| Permission | Purpose |
|---|---|
| **activeTab** | Access the current AI chatbot tab to scan input for PII and display warning banners. |
| **storage** | Persist user preferences, placeholder mappings, and detection history locally. |
| **alarms** | Manage timed dismissal of warning notifications. |
| **notifications** | Alert users when PII is detected in their input. |
| **Host permissions** | Run content scripts on supported AI chatbot sites only (ChatGPT, Claude, Gemini, Copilot, Poe, Perplexity, HuggingChat). |

## Supported Sites

The extension only runs on the following AI chatbot websites:

- ChatGPT (chatgpt.com, chat.openai.com)
- Claude (claude.ai)
- Google Gemini (gemini.google.com)
- Microsoft Copilot (copilot.microsoft.com)
- Poe (poe.com)
- Perplexity (perplexity.ai)
- HuggingChat (huggingface.co/chat)

The extension does not activate on any other websites.

## Third-Party Services

PII Guardian does not integrate with or send data to any third-party services.

## Changes to This Policy

We may update this privacy policy from time to time. Any changes will be reflected in the "Last updated" date above.

## Contact

If you have questions about this privacy policy, please open an issue on our [GitHub repository](https://github.com/hadoopdk/pii-guardian-extension/issues).
