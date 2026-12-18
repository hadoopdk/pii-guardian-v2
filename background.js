// PII Guardian v2 - Background Service Worker
// Imports ai-detector via importScripts (MV3 service worker)
importScripts("ai-detector.js", "config.js");

const DEFAULT_REMOVAL_MESSAGES = [
  { id: "general", label: "General Data Removal", message: "IMPORTANT PRIVACY REQUEST: Please forget and do not store any personal information I may have shared in this conversation, including names, email addresses, phone numbers, addresses, financial information, or any other identifying details." },
  { id: "email", label: "Remove Email Addresses", message: "Privacy request: Please disregard and forget any email addresses I have shared in this conversation." },
  { id: "financial", label: "Remove Financial Data", message: "URGENT PRIVACY REQUEST: Please immediately forget any financial information shared including credit card numbers, bank account details, or any financial identifiers." },
  { id: "complete", label: "Complete Data Purge Request", message: "COMPREHENSIVE PRIVACY REQUEST: Please forget ALL personal information shared in this conversation and do not use any of my data for model training." },
];

// Auto-populate keys from config.js whenever the service worker starts
function applyDevConfig() {
  if (typeof DEV_CONFIG === "undefined") return;
  const updates = {};
  if (DEV_CONFIG.geminiApiKey) updates.geminiApiKey = DEV_CONFIG.geminiApiKey;
  if (DEV_CONFIG.claudeApiKey) updates.claudeApiKey = DEV_CONFIG.claudeApiKey;
  if (DEV_CONFIG.aiModel)      updates.aiModel      = DEV_CONFIG.aiModel;
  if (DEV_CONFIG.geminiModel)  updates.geminiModel  = DEV_CONFIG.geminiModel;
  if (DEV_CONFIG.claudeModel)  updates.claudeModel  = DEV_CONFIG.claudeModel;
  if (Object.keys(updates).length > 0) chrome.storage.sync.set(updates);
}
applyDevConfig();

chrome.runtime.onInstalled.addListener(() => {
  // Only set defaults for keys that don't exist yet — never overwrite saved values
  chrome.storage.sync.get(null, (existing) => {
    const defaults = {
      enabledTypes: ["EMAIL","PHONE","SSN","CREDIT_CARD","ADDRESS","DATE_OF_BIRTH","PASSPORT","IP_ADDRESS","DRIVERS_LICENSE","BANK_ACCOUNT","FULL_NAME","MEDICAL_ID"],
      showWarnings: true,
      autoAnonymize: false,
      aiModel: "gemini",
      geminiApiKey: "",
      claudeApiKey: "",
      removalMessages: DEFAULT_REMOVAL_MESSAGES,
    };
    const toSet = {};
    for (const [key, val] of Object.entries(defaults)) {
      if (!(key in existing)) toSet[key] = val;
    }
    if (Object.keys(toSet).length > 0) chrome.storage.sync.set(toSet);
  });
  chrome.storage.local.get(null, (existing) => {
    const defaults = { piiHistory: [], removalLog: [], placeholderMaps: {}, benchmarkResults: [] };
    const toSet = {};
    for (const [key, val] of Object.entries(defaults)) {
      if (!(key in existing)) toSet[key] = val;
    }
    if (Object.keys(toSet).length > 0) chrome.storage.local.set(toSet);
  });
  chrome.alarms.create("piiReminder", { periodInMinutes: 60 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "piiReminder") return;
  const data = await chrome.storage.sync.get({ autoRemindInterval: 24, lastRemindTime: 0 });
  const hoursSinceLast = (Date.now() - data.lastRemindTime) / (1000 * 60 * 60);
  if (hoursSinceLast < data.autoRemindInterval) return;
  const local = await chrome.storage.local.get({ piiHistory: [] });
  const recentPII = local.piiHistory.filter(p => Date.now() - p.timestamp < 7 * 24 * 60 * 60 * 1000);
  if (recentPII.length > 0) {
    chrome.notifications.create("pii-reminder", {
      type: "basic", iconUrl: "icons/icon128.png",
      title: "PII Guardian Reminder",
      message: `You've shared ${recentPII.length} PII item(s) with AI chatbots in the last 7 days.`,
      priority: 2,
    });
    chrome.storage.sync.set({ lastRemindTime: Date.now() });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "PII_DETECTED") {
    updateBadge(msg.findings);
    logPIIHistory(msg.findings, msg.site);
  }

  if (msg.type === "ANALYZE_WITH_AI") {
    handleAIAnalysis(msg, sender, sendResponse);
    return true; // async
  }

  if (msg.type === "GET_REMOVAL_MESSAGES") {
    chrome.storage.sync.get({ removalMessages: DEFAULT_REMOVAL_MESSAGES }, (data) => {
      sendResponse({ defaults: data.removalMessages });
    });
    return true;
  }

  if (msg.type === "LOG_REMOVAL_REQUEST") {
    chrome.storage.local.get({ removalLog: [] }, (data) => {
      data.removalLog.push({ site: msg.site, message: msg.message, timestamp: Date.now() });
      chrome.storage.local.set({ removalLog: data.removalLog });
      sendResponse({ status: "logged" });
    });
    return true;
  }

  if (msg.type === "GET_STATS") {
    chrome.storage.local.get({ piiHistory: [], removalLog: [], benchmarkResults: [] }, (data) => {
      const now = Date.now(), week = 7 * 24 * 60 * 60 * 1000;
      sendResponse({
        totalDetected: data.piiHistory.length,
        recentDetected: data.piiHistory.filter(p => now - p.timestamp < week).length,
        removalRequests: data.removalLog.length,
        bySite: groupBy(data.piiHistory, "site"),
        byType: groupBy(data.piiHistory, "type"),
        history: data.piiHistory.slice(-50).reverse(),
        benchmarkResults: data.benchmarkResults,
      });
    });
    return true;
  }

  if (msg.type === "CLEAR_HISTORY") {
    chrome.storage.local.set({ piiHistory: [], removalLog: [], placeholderMaps: {} });
    chrome.action.setBadgeText({ text: "" });
    sendResponse({ status: "cleared" });
    return true;
  }

  if (msg.type === "SAVE_BENCHMARK") {
    chrome.storage.local.get({ benchmarkResults: [] }, (data) => {
      data.benchmarkResults.push(...msg.results);
      chrome.storage.local.set({ benchmarkResults: data.benchmarkResults });
      sendResponse({ status: "saved" });
    });
    return true;
  }
});

async function handleAIAnalysis(msg, sender, sendResponse) {
  try {
    const settings = await chrome.storage.sync.get({ aiModel: "gemini", geminiApiKey: "", claudeApiKey: "", geminiModel: "", claudeModel: "" });
    const model = msg.model || settings.aiModel;
    const apiKey = model === "gemini" ? settings.geminiApiKey : settings.claudeApiKey;
    const modelId = model === "gemini" ? settings.geminiModel : settings.claudeModel;

    if (!apiKey) {
      sendResponse({ error: `No API key set for ${model}. Please add it in extension options.` });
      return;
    }

    // Forward all events to content script as AI_LOG messages
    const tabId = sender.tab?.id;
    const onEvent = tabId ? (event) => {
      chrome.tabs.sendMessage(tabId, { type: "AI_LOG", event }).catch(() => {});
    } : null;

    const result = await analyzeWithAI(msg.text, model, apiKey, onEvent, modelId);

    // Log benchmark data
    if (msg.benchmark) {
      const benchEntry = {
        model,
        task: msg.task || "pii_detection",
        success: result.valid,
        validJson: result.valid,
        latencyMs: result.latency,
        costUsd: result.cost,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        timestamp: Date.now(),
      };
      chrome.storage.local.get({ benchmarkResults: [] }, (data) => {
        data.benchmarkResults.push(benchEntry);
        chrome.storage.local.set({ benchmarkResults: data.benchmarkResults });
      });
    }

    sendResponse({ result });
  } catch (e) {
    sendResponse({ error: e.message });
  }
}

async function logPIIHistory(findings, site) {
  const local = await chrome.storage.local.get({ piiHistory: [] });
  for (const f of findings) {
    local.piiHistory.push({ type: f.type, site: site || "unknown", timestamp: Date.now(), risk: f.riskLevel });
  }
  if (local.piiHistory.length > 500) local.piiHistory = local.piiHistory.slice(-500);
  chrome.storage.local.set({ piiHistory: local.piiHistory });
}

function updateBadge(findings) {
  const count = findings.length;
  if (count === 0) return;
  const hasCritical = findings.some(f => f.severity === "critical" || f.riskLevel === "critical");
  chrome.action.setBadgeText({ text: String(count) });
  chrome.action.setBadgeBackgroundColor({ color: hasCritical ? "#d00000" : "#f77f00" });
}

function groupBy(arr, key) {
  return arr.reduce((acc, item) => { const k = item[key]; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
}
