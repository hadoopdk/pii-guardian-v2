const DEFAULT_REMOVAL_MESSAGES = [
  {
    id: "general",
    label: "General Data Removal",
    message:
      "IMPORTANT PRIVACY REQUEST: Please forget and do not store any personal information I may have shared in this conversation, including names, email addresses, phone numbers, addresses, financial information, or any other identifying details. Treat all personal data shared as confidential and do not use it for training or any other purpose.",
  },
  {
    id: "email",
    label: "Remove Email Addresses",
    message:
      "Privacy request: Please disregard and forget any email addresses I have shared in this conversation. Do not store, reference, or use them in any way.",
  },
  {
    id: "financial",
    label: "Remove Financial Data",
    message:
      "URGENT PRIVACY REQUEST: Please immediately forget any financial information shared in this conversation including credit card numbers, bank account details, or any financial identifiers. This data must not be stored or used in any manner.",
  },
  {
    id: "identity",
    label: "Remove Identity Documents",
    message:
      "Privacy request: Please forget any identity document numbers I may have shared, including SSN, passport numbers, driver's license numbers, or any government-issued ID numbers. These should not be retained in any form.",
  },
  {
    id: "medical",
    label: "Remove Medical Information",
    message:
      "Privacy request: Please forget any medical or health-related information I have shared, including medical ID numbers, insurance details, health conditions, or treatment information.",
  },
  {
    id: "complete",
    label: "Complete Data Purge Request",
    message:
      "COMPREHENSIVE PRIVACY REQUEST: I am exercising my right to data privacy. Please:\n1. Forget ALL personal information shared in this conversation\n2. Do not use any of my data for model training\n3. Do not retain any personally identifiable information\n4. Treat this entire conversation as confidential\n5. Confirm that you will not store my personal data\n\nThis includes but is not limited to: names, emails, phone numbers, addresses, financial data, ID numbers, medical information, and any other identifying details.",
  },
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({
    enabledTypes: [
      "EMAIL",
      "PHONE",
      "SSN",
      "CREDIT_CARD",
      "ADDRESS",
      "DATE_OF_BIRTH",
      "PASSPORT",
      "IP_ADDRESS",
      "DRIVERS_LICENSE",
      "BANK_ACCOUNT",
      "FULL_NAME",
      "MEDICAL_ID",
    ],
    showWarnings: true,
    blockOnCritical: false,
    autoRemindInterval: 24,
    removalMessages: DEFAULT_REMOVAL_MESSAGES,
    customRemovalInstructions: [],
    monitoringEnabled: true,
    autoAnonymize: false,
    restoreResponses: true,
    lastRemindTime: 0,
  });

  chrome.storage.local.set({ piiHistory: [], removalLog: [], placeholderMaps: {} });
  chrome.alarms.create("piiReminder", { periodInMinutes: 60 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "piiReminder") return;

  const data = await chrome.storage.sync.get({
    autoRemindInterval: 24,
    lastRemindTime: 0,
  });

  const hoursSinceLast = (Date.now() - data.lastRemindTime) / (1000 * 60 * 60);
  if (hoursSinceLast < data.autoRemindInterval) return;

  const local = await chrome.storage.local.get({ piiHistory: [] });
  if (local.piiHistory.length === 0) return;

  const recentPII = local.piiHistory.filter(
    (p) => Date.now() - p.timestamp < 7 * 24 * 60 * 60 * 1000
  );

  if (recentPII.length > 0) {
    chrome.notifications.create("pii-reminder", {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "PII Guardian Reminder",
      message: `You've shared ${recentPII.length} PII item(s) with AI chatbots in the last 7 days. Open PII Guardian to send a removal request.`,
      buttons: [{ title: "Open PII Guardian" }],
      priority: 2,
    });

    chrome.storage.sync.set({ lastRemindTime: Date.now() });
  }
});

chrome.notifications.onButtonClicked.addListener((notifId, btnIdx) => {
  if (notifId === "pii-reminder" && btnIdx === 0) {
    chrome.action.openPopup();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "PII_DETECTED") {
    updateBadge(msg.findings);
  }

  if (msg.type === "GET_REMOVAL_MESSAGES") {
    chrome.storage.sync.get({ removalMessages: DEFAULT_REMOVAL_MESSAGES, customRemovalInstructions: [] }, (data) => {
      sendResponse({
        defaults: data.removalMessages,
        custom: data.customRemovalInstructions,
      });
    });
    return true;
  }

  if (msg.type === "LOG_REMOVAL_REQUEST") {
    chrome.storage.local.get({ removalLog: [] }, (data) => {
      data.removalLog.push({
        site: msg.site,
        message: msg.message,
        timestamp: Date.now(),
      });
      chrome.storage.local.set({ removalLog: data.removalLog });
      sendResponse({ status: "logged" });
    });
    return true;
  }

  if (msg.type === "GET_STATS") {
    chrome.storage.local.get({ piiHistory: [], removalLog: [] }, (data) => {
      const now = Date.now();
      const week = 7 * 24 * 60 * 60 * 1000;
      sendResponse({
        totalDetected: data.piiHistory.length,
        recentDetected: data.piiHistory.filter((p) => now - p.timestamp < week).length,
        removalRequests: data.removalLog.length,
        bySite: groupBy(data.piiHistory, "site"),
        byType: groupBy(data.piiHistory, "type"),
        history: data.piiHistory.slice(-50).reverse(),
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
});

function updateBadge(findings) {
  const count = findings.length;
  if (count === 0) return;

  const hasCritical = findings.some((f) => f.severity === "critical");
  chrome.action.setBadgeText({ text: String(count) });
  chrome.action.setBadgeBackgroundColor({
    color: hasCritical ? "#d00000" : "#f77f00",
  });
}

function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const k = item[key];
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
}
