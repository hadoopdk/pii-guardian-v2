(() => {
  const SITE_CONFIGS = {
    "chatgpt.com": {
      name: "ChatGPT",
      inputSelector: "#prompt-textarea, textarea[data-id], div[contenteditable='true']",
      submitSelector: "button[data-testid='send-button'], button[aria-label='Send prompt']",
      messageSelector: "div[data-message-author-role='user']",
      responseSelector: "div[data-message-author-role='assistant']",
    },
    "chat.openai.com": {
      name: "ChatGPT",
      inputSelector: "#prompt-textarea, textarea",
      submitSelector: "button[data-testid='send-button']",
      messageSelector: "div[data-message-author-role='user']",
      responseSelector: "div[data-message-author-role='assistant']",
    },
    "gemini.google.com": {
      name: "Gemini",
      inputSelector: "div.ql-editor, rich-textarea div[contenteditable='true'], textarea",
      submitSelector: "button.send-button, button[aria-label='Send message']",
      messageSelector: ".query-content, .user-query",
      responseSelector: ".response-content, .model-response",
    },
    "claude.ai": {
      name: "Claude",
      inputSelector: "div[contenteditable='true'].ProseMirror, div[contenteditable='true']",
      submitSelector: "button[aria-label='Send Message']",
      messageSelector: "div[data-is-streaming] .font-user-message, .font-user-message",
      responseSelector: ".font-claude-message, [data-is-streaming]",
    },
    "copilot.microsoft.com": {
      name: "Copilot",
      inputSelector: "textarea#searchbox, textarea, div[contenteditable='true']",
      submitSelector: "button[aria-label='Submit']",
      messageSelector: ".user-message",
      responseSelector: ".assistant-message, .response",
    },
    "poe.com": {
      name: "Poe",
      inputSelector: "textarea.GrowingTextArea_textArea__ZWQbP, textarea",
      submitSelector: "button.ChatMessageSendButton_sendButton__dBjTt",
      messageSelector: ".Message_humanMessage__FyCSx",
      responseSelector: ".Message_botMessage__aYDfR",
    },
    "perplexity.ai": {
      name: "Perplexity",
      inputSelector: "textarea",
      submitSelector: "button[aria-label='Submit']",
      messageSelector: ".prose.dark\\:prose-invert",
      responseSelector: ".prose",
    },
  };

  let siteConfig = null;
  let warningBanner = null;
  let reviewPanel = null;
  let isMonitoring = true;
  let settings = {};
  let currentPlaceholderMap = {};
  let allPlaceholderMaps = {};
  let ignoredValues = new Set();
  let dismissedUntil = 0;

  function getSiteConfig() {
    const host = window.location.hostname.replace("www.", "");
    for (const [domain, config] of Object.entries(SITE_CONFIGS)) {
      if (host.includes(domain.replace("www.", ""))) return config;
    }
    return null;
  }

  async function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(
        {
          enabledTypes: Object.keys(PIIDetector.PII_TYPES),
          showWarnings: true,
          blockOnCritical: false,
          autoRemindInterval: 24,
          removalMessage: "",
          customRemovalInstructions: [],
          monitoringEnabled: true,
          anonymizeMode: "review",
          autoAnonymize: false,
          restoreResponses: true,
        },
        (result) => {
          settings = result;
          isMonitoring = result.monitoringEnabled;
          resolve(result);
        }
      );
    });
  }

  function createWarningBanner() {
    const banner = document.createElement("div");
    banner.id = "pii-guardian-banner";
    banner.innerHTML = `
      <div class="pii-banner-content">
        <div class="pii-banner-icon">🛡️</div>
        <div class="pii-banner-text">
          <strong>PII Guardian</strong>: <span class="pii-banner-message"></span>
        </div>
        <div class="pii-banner-actions">
          <button class="pii-banner-btn pii-btn-anonymize" title="Replace PII with safe placeholders">Anonymize</button>
          <button class="pii-banner-btn pii-btn-details">View Details</button>
          <button class="pii-banner-btn pii-btn-dismiss">✕</button>
        </div>
      </div>
      <div class="pii-banner-details" style="display:none;">
        <div class="pii-findings-list"></div>
        <button class="pii-btn-dismiss-bottom">✕ Close Alert</button>
      </div>
    `;
    document.body.appendChild(banner);

    const dismissBanner = () => {
      banner.classList.remove("pii-banner-visible");
      banner.querySelector(".pii-banner-details").style.display = "none";
      dismissedUntil = Date.now() + 5 * 60 * 1000;
    };
    banner.querySelector(".pii-btn-dismiss").addEventListener("click", dismissBanner);
    banner.querySelector(".pii-btn-dismiss-bottom").addEventListener("click", dismissBanner);
    banner.querySelector(".pii-btn-details").addEventListener("click", () => {
      const details = banner.querySelector(".pii-banner-details");
      details.style.display = details.style.display === "none" ? "block" : "none";
    });
    banner.querySelector(".pii-btn-anonymize").addEventListener("click", () => {
      anonymizeCurrentInput();
    });

    return banner;
  }

  function createReviewPanel() {
    const panel = document.createElement("div");
    panel.id = "pii-review-panel";
    panel.innerHTML = `
      <div class="pii-review-header">
        <span>🛡️ Review PII Anonymization</span>
        <button class="pii-review-close">✕</button>
      </div>
      <div class="pii-review-body">
        <div class="pii-review-preview"></div>
        <div class="pii-review-items"></div>
      </div>
      <div class="pii-review-footer">
        <button class="pii-review-btn pii-review-cancel">Cancel</button>
        <button class="pii-review-btn pii-review-apply">Apply Anonymization</button>
      </div>
    `;
    document.body.appendChild(panel);

    panel.querySelector(".pii-review-close").addEventListener("click", closeReviewPanel);
    panel.querySelector(".pii-review-cancel").addEventListener("click", closeReviewPanel);
    panel.querySelector(".pii-review-apply").addEventListener("click", applyAnonymization);

    return panel;
  }

  function closeReviewPanel() {
    if (reviewPanel) reviewPanel.classList.remove("pii-review-visible");
  }

  let pendingAnonymization = null;

  function showReviewPanel(original, anonymized, findings, placeholderMap, inputEl) {
    if (!reviewPanel) return;

    pendingAnonymization = { anonymized, placeholderMap, inputEl };

    const previewEl = reviewPanel.querySelector(".pii-review-preview");
    let highlighted = original;
    const sortedFindings = [...findings].sort((a, b) => b.position - a.position);
    for (const f of sortedFindings) {
      highlighted =
        highlighted.slice(0, f.position) +
        `<mark class="pii-highlight">${highlighted.slice(f.position, f.position + f.fullMatch.length)}</mark>` +
        highlighted.slice(f.position + f.fullMatch.length);
    }
    previewEl.innerHTML = `
      <div class="pii-preview-label">Original (PII highlighted):</div>
      <div class="pii-preview-text">${highlighted}</div>
      <div class="pii-preview-label" style="margin-top:10px;">Anonymized version:</div>
      <div class="pii-preview-text pii-preview-safe">${anonymized.replace(/\[([A-Z_]+_\d+)\]/g, '<span class="pii-placeholder-tag">[$1]</span>')}</div>
    `;

    const itemsEl = reviewPanel.querySelector(".pii-review-items");
    itemsEl.innerHTML = findings
      .map(
        (f) => `
      <label class="pii-review-item">
        <input type="checkbox" checked data-placeholder="${f.placeholder}" data-raw="${f.rawValue}" data-full="${f.fullMatch}" data-pos="${f.position}">
        <span class="pii-review-icon">${f.icon}</span>
        <span class="pii-review-type">${f.label}</span>
        <span class="pii-review-arrow">→</span>
        <span class="pii-review-placeholder">${f.placeholder}</span>
      </label>`
      )
      .join("");

    reviewPanel.classList.add("pii-review-visible");
  }

  function applyAnonymization() {
    if (!pendingAnonymization) return;

    const checkboxes = reviewPanel.querySelectorAll(".pii-review-items input[type=checkbox]");
    const unchecked = [];
    checkboxes.forEach((cb) => {
      if (!cb.checked) unchecked.push(cb.dataset.placeholder);
    });

    let textToApply = pendingAnonymization.anonymized;
    const mapToStore = { ...pendingAnonymization.placeholderMap };

    for (const ph of unchecked) {
      if (mapToStore[ph]) {
        textToApply = textToApply.replace(ph, mapToStore[ph]);
        delete mapToStore[ph];
      }
    }

    setInputText(pendingAnonymization.inputEl, textToApply);

    Object.assign(currentPlaceholderMap, mapToStore);
    Object.assign(allPlaceholderMaps, mapToStore);
    chrome.storage.local.get({ placeholderMaps: {} }, (data) => {
      Object.assign(data.placeholderMaps, mapToStore);
      chrome.storage.local.set({ placeholderMaps: data.placeholderMaps });
    });

    closeReviewPanel();
    warningBanner.classList.remove("pii-banner-visible");
    warningBanner.querySelector(".pii-banner-details").style.display = "none";
    dismissedUntil = Date.now() + 5 * 60 * 1000;

    showAnonymizedNotice(Object.keys(mapToStore).length);
    pendingAnonymization = null;
  }

  function showAnonymizedNotice(count) {
    const notice = document.createElement("div");
    notice.className = "pii-anonymized-notice";
    notice.innerHTML = `🛡️ ${count} PII item(s) anonymized with placeholders. <button class="pii-undo-btn">Undo</button> <button class="pii-notice-dismiss" style="background:none;border:none;color:white;font-size:16px;cursor:pointer;margin-left:8px;opacity:0.8;">✕</button>`;
    document.body.appendChild(notice);

    notice.querySelector(".pii-undo-btn").addEventListener("click", () => {
      undoAnonymization();
      notice.remove();
    });

    notice.querySelector(".pii-notice-dismiss").addEventListener("click", () => {
      notice.remove();
    });

    setTimeout(() => {
      notice.style.opacity = "0";
      setTimeout(() => notice.remove(), 500);
    }, 8000);
  }

  function undoAnonymization() {
    const inputs = document.querySelectorAll(siteConfig.inputSelector);
    if (inputs.length === 0) return;
    const input = inputs[0];
    const text = getInputText(input);
    const restored = PIIDetector.restore(text, currentPlaceholderMap);
    setInputText(input, restored);

    for (const key of Object.keys(currentPlaceholderMap)) {
      delete allPlaceholderMaps[key];
    }
    currentPlaceholderMap = {};
  }

  function anonymizeCurrentInput() {
    if (!siteConfig) return;
    const inputs = document.querySelectorAll(siteConfig.inputSelector);
    if (inputs.length === 0) return;
    const input = inputs[0];
    const text = getInputText(input);

    const result = PIIDetector.anonymize(text, settings.enabledTypes);
    if (result.findings.length === 0) return;

    if (settings.autoAnonymize) {
      setInputText(input, result.text);
      Object.assign(currentPlaceholderMap, result.placeholderMap);
      Object.assign(allPlaceholderMaps, result.placeholderMap);
      chrome.storage.local.get({ placeholderMaps: {} }, (data) => {
        Object.assign(data.placeholderMaps, result.placeholderMap);
        chrome.storage.local.set({ placeholderMaps: data.placeholderMaps });
      });
      warningBanner.classList.remove("pii-banner-visible");
      warningBanner.querySelector(".pii-banner-details").style.display = "none";
      dismissedUntil = Date.now() + 5 * 60 * 1000;
      showAnonymizedNotice(result.findings.length);
    } else {
      showReviewPanel(text, result.text, result.findings, result.placeholderMap, input);
    }
  }

  function showWarning(findings) {
    if (!settings.showWarnings || !warningBanner) return;
    if (Date.now() < dismissedUntil) return;

    const risk = PIIDetector.getOverallRisk(findings);
    const msgEl = warningBanner.querySelector(".pii-banner-message");
    const listEl = warningBanner.querySelector(".pii-findings-list");

    const counts = {};
    findings.forEach((f) => {
      counts[f.label] = (counts[f.label] || 0) + 1;
    });

    const summary = Object.entries(counts)
      .map(([label, count]) => `${count} ${label}${count > 1 ? "s" : ""}`)
      .join(", ");

    msgEl.textContent = `Detected ${summary} in your message!`;
    warningBanner.className = `pii-banner-visible pii-risk-${risk.level}`;

    listEl.innerHTML = findings
      .map(
        (f, i) => `
      <div class="pii-finding-item pii-severity-${f.severity}">
        <span class="pii-finding-icon">${f.icon}</span>
        <span class="pii-finding-type">${f.label}</span>
        <span class="pii-finding-value">${f.value}</span>
        <span class="pii-finding-severity">${f.severity.toUpperCase()}</span>
        <button class="pii-btn-not-pii" data-index="${i}" title="Mark as not PII">Not PII</button>
      </div>
    `
      )
      .join("");

    listEl.querySelectorAll(".pii-btn-not-pii").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.index);
        const finding = findings[idx];
        if (!finding) return;
        ignoredValues.add(finding.rawValue);
        chrome.storage.local.get({ ignoredPII: [] }, (data) => {
          const list = data.ignoredPII;
          if (!list.includes(finding.rawValue)) list.push(finding.rawValue);
          chrome.storage.local.set({ ignoredPII: list });
        });
        const remaining = findings.filter((f) => !ignoredValues.has(f.rawValue));
        if (remaining.length > 0) {
          showWarning(remaining);
        } else {
          warningBanner.classList.remove("pii-banner-visible");
        }
      });
    });
  }

  function getInputText(el) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      return el.value;
    }
    return el.innerText || el.textContent || "";
  }

  function setInputText(el, text) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype, "value"
      )?.set || Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, "value"
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      el.focus();
      el.innerText = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function scanInput(el) {
    if (!isMonitoring) return;

    const text = getInputText(el);
    if (!text || text.length < 3) {
      if (warningBanner) warningBanner.classList.remove("pii-banner-visible");
      return;
    }

    let findings = PIIDetector.detect(text);
    findings = findings.filter((f) => settings.enabledTypes?.includes(f.type));
    findings = findings.filter((f) => !ignoredValues.has(f.rawValue));

    if (findings.length > 0) {
      showWarning(findings);
      storePIIFindings(findings);
      // Trigger AI analysis (async, non-blocking)
      triggerAIAnalysis(text);
    } else if (warningBanner) {
      warningBanner.classList.remove("pii-banner-visible");
    }
  }

  function handlePaste(e) {
    if (!isMonitoring) return;

    const pastedText = e.clipboardData?.getData("text/plain");
    if (!pastedText || pastedText.length < 3) return;

    let findings = PIIDetector.detect(pastedText);
    findings = findings.filter((f) => settings.enabledTypes?.includes(f.type));

    if (findings.length === 0) return;

    storePIIFindings(findings);

    if (settings.autoAnonymize) {
      e.preventDefault();
      const result = PIIDetector.anonymize(pastedText, settings.enabledTypes);
      const input = e.target;

      if (input.tagName === "TEXTAREA" || input.tagName === "INPUT") {
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const before = input.value.slice(0, start);
        const after = input.value.slice(end);
        setInputText(input, before + result.text + after);
      } else {
        document.execCommand("insertText", false, result.text);
      }

      Object.assign(currentPlaceholderMap, result.placeholderMap);
      Object.assign(allPlaceholderMaps, result.placeholderMap);
      chrome.storage.local.get({ placeholderMaps: {} }, (data) => {
        Object.assign(data.placeholderMaps, result.placeholderMap);
        chrome.storage.local.set({ placeholderMaps: data.placeholderMaps });
      });

      showAnonymizedNotice(result.findings.length);
    } else {
      showWarning(findings);
    }
  }

  async function storePIIFindings(findings) {
    const siteName = siteConfig?.name || window.location.hostname;
    const records = findings.map((f) => ({
      ...f,
      site: siteName,
      url: window.location.href,
      timestamp: Date.now(),
    }));

    chrome.storage.local.get({ piiHistory: [] }, (data) => {
      const history = data.piiHistory;
      history.push(...records);
      if (history.length > 1000) history.splice(0, history.length - 1000);
      chrome.storage.local.set({ piiHistory: history });
    });

    chrome.runtime.sendMessage({
      type: "PII_DETECTED",
      findings: records,
      site: siteName,
    });
  }

  function observeInputs() {
    if (!siteConfig) return;

    let debounceTimer = null;

    const handleInput = (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        scanInput(e.target);
      }, 500);
    };

    const attachListeners = () => {
      const inputs = document.querySelectorAll(siteConfig.inputSelector);
      inputs.forEach((input) => {
        if (input.dataset.piiGuardianAttached) return;
        input.dataset.piiGuardianAttached = "true";
        input.addEventListener("input", handleInput);
        input.addEventListener("keyup", handleInput);
        input.addEventListener("paste", handlePaste);
      });
    };

    attachListeners();

    const observer = new MutationObserver(() => {
      attachListeners();
      if (settings.restoreResponses) restorePlaceholdersInResponses();
      scanResponsesForPII();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        const inputs = document.querySelectorAll(siteConfig.inputSelector);
        inputs.forEach((input) => scanInput(input));
      }
    });
  }

  function restorePlaceholdersInResponses() {
    if (Object.keys(allPlaceholderMaps).length === 0) return;

    const responses = getResponseElements();
    responses.forEach((resp) => {
      if (resp.dataset.piiRestored) return;

      const text = resp.innerText || resp.textContent || "";
      const hasPlaceholder = Object.keys(allPlaceholderMaps).some((ph) => text.includes(ph));
      if (!hasPlaceholder) return;

      resp.dataset.piiRestored = "true";

      const walker = document.createTreeWalker(resp, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) textNodes.push(node);

      for (const textNode of textNodes) {
        let content = textNode.textContent;
        let changed = false;

        for (const [placeholder, original] of Object.entries(allPlaceholderMaps)) {
          if (content.includes(placeholder)) {
            content = content.split(placeholder).join(original);
            changed = true;
          }
        }

        if (changed) {
          const span = document.createElement("span");
          span.innerHTML = content.replace(
            new RegExp(
              Object.values(allPlaceholderMaps)
                .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
                .join("|"),
              "g"
            ),
            (match) => `<span class="pii-restored-value" title="Restored by PII Guardian">${match}</span>`
          );
          textNode.parentNode.replaceChild(span, textNode);
        }
      }
    });
  }

  function getResponseElements() {
    const elements = [];

    if (siteConfig?.responseSelector) {
      const bySelector = document.querySelectorAll(siteConfig.responseSelector);
      if (bySelector.length > 0) {
        elements.push(...bySelector);
        return elements;
      }
    }

    const botNames = ["ChatGPT", "Claude", "Gemini", "Copilot", "Assistant", "Poe", "Perplexity"];
    const headings = document.querySelectorAll("h1, h2, h3, h4, h5, h6, span.sr-only");
    for (const h of headings) {
      const text = h.textContent || "";
      const isBotHeading = botNames.some((name) => text.includes(name + " said"));
      if (!isBotHeading) continue;

      let container = h.parentElement?.parentElement;
      if (container && !elements.includes(container)) {
        elements.push(container);
      }
    }

    return elements;
  }

  function scanResponsesForPII() {
    if (!isMonitoring) return;

    const responses = getResponseElements();
    responses.forEach((resp) => {
      if (resp.dataset.piiResponseScanned) return;

      const text = resp.innerText || resp.textContent || "";
      if (!text || text.length < 5) return;

      let findings = PIIDetector.detect(text);
      findings = findings.filter((f) => settings.enabledTypes?.includes(f.type));
      if (findings.length === 0) return;

      resp.dataset.piiResponseScanned = "true";

      storePIIFindings(findings);

      const walker = document.createTreeWalker(resp, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let tn;
      while ((tn = walker.nextNode())) textNodes.push(tn);

      const rawValues = findings.map((f) => f.rawValue);
      const uniqueValues = [...new Set(rawValues)];
      if (uniqueValues.length === 0) return;

      const escapedPattern = uniqueValues
        .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|");
      const piiRegex = new RegExp(`(${escapedPattern})`, "g");

      for (const textNode of textNodes) {
        const original = textNode.textContent;
        if (!original) continue;

        const testRegex = new RegExp(escapedPattern);
        if (!testRegex.test(original)) continue;

        const span = document.createElement("span");
        span.innerHTML = original.replace(
          new RegExp(`(${escapedPattern})`, "g"),
          (match) => {
            const f = findings.find((fi) => fi.rawValue === match);
            const label = f ? f.label : "PII";
            return `<span class="pii-response-leak" style="text-decoration: underline wavy red; background: rgba(255,0,0,0.15); padding: 1px 2px; border-radius: 2px;" title="⚠️ ${label} detected in response by PII Guardian">${match}</span>`;
          }
        );
        textNode.parentNode.replaceChild(span, textNode);
      }

      showResponsePIIWarning(findings);
    });
  }

  let responseWarningShown = false;
  function showResponsePIIWarning(findings) {
    if (responseWarningShown) return;
    responseWarningShown = true;
    setTimeout(() => { responseWarningShown = false; }, 10000);

    const counts = {};
    findings.forEach((f) => { counts[f.label] = (counts[f.label] || 0) + 1; });
    const summary = Object.entries(counts)
      .map(([label, count]) => `${count} <strong style="color:#ffdd00; font-weight:700;">${label}${count > 1 ? "s" : ""}</strong>`)
      .join(", ");

    const notice = document.createElement("div");
    notice.className = "pii-response-warning-notice";
    notice.innerHTML = `
      <span>⚠️ The AI response contains your <strong style="color:#ffdd00; font-weight:700;">PII</strong>: ${summary}.</span>
      <span style="font-size:12px; margin-left:8px;">Consider sending a removal request.</span>
      <button class="pii-response-warn-dismiss">✕</button>
    `;
    document.body.appendChild(notice);

    notice.querySelector(".pii-response-warn-dismiss").addEventListener("click", () => {
      notice.remove();
    });

    setTimeout(() => {
      notice.style.opacity = "0";
      setTimeout(() => notice.remove(), 500);
    }, 15000);
  }

  function getUserMessageElements() {
    const elements = [];

    if (siteConfig?.messageSelector) {
      const bySelector = document.querySelectorAll(siteConfig.messageSelector);
      if (bySelector.length > 0) {
        elements.push(...bySelector);
        return elements;
      }
    }

    const headings = document.querySelectorAll("h1, h2, h3, h4, h5, h6, span.sr-only");
    for (const h of headings) {
      const text = h.textContent || "";
      if (text.includes("You said")) {
        let container = h.parentElement?.parentElement;
        if (container && !elements.includes(container)) {
          elements.push(container);
        }
      }
    }

    return elements;
  }

  function scanExistingMessages() {
    if (!siteConfig || !isMonitoring) return;

    const messages = getUserMessageElements();
    messages.forEach((msg) => {
      if (msg.dataset.piiScanned) return;
      msg.dataset.piiScanned = "true";
      const text = msg.innerText || msg.textContent || "";
      let findings = PIIDetector.detect(text);
      findings = findings.filter((f) => settings.enabledTypes?.includes(f.type));
      if (findings.length > 0) {
        storePIIFindings(findings);
        msg.style.outline = "2px solid #ff6b35";
        msg.title = `PII Guardian: Found ${findings.length} PII item(s)`;
      }
    });
  }

  // --- AI Streaming Panel ---
  let aiStreamPanel = null;

  function createAIStreamPanel() {
    const panel = document.createElement("div");
    panel.id = "pii-ai-stream-panel";
    panel.innerHTML = `
      <div class="pii-ai-header">
        <span class="pii-ai-title">🤖 AI Analysis <span class="pii-ai-model-badge"></span></span>
        <button class="pii-ai-close">✕</button>
      </div>
      <div class="pii-ai-stream-output"></div>
      <div class="pii-ai-result" style="display:none;">
        <div class="pii-ai-findings"></div>
        <div class="pii-ai-meta"></div>
      </div>
    `;
    document.body.appendChild(panel);
    panel.querySelector(".pii-ai-close").addEventListener("click", () => {
      panel.classList.remove("pii-ai-visible");
    });
    return panel;
  }

  function showAIStreamPanel(model) {
    if (!aiStreamPanel) aiStreamPanel = createAIStreamPanel();
    aiStreamPanel.querySelector(".pii-ai-model-badge").textContent = model === "gemini" ? "Gemini Flash" : "Claude Haiku";
    aiStreamPanel.querySelector(".pii-ai-stream-output").textContent = "";
    aiStreamPanel.querySelector(".pii-ai-result").style.display = "none";
    aiStreamPanel.classList.add("pii-ai-visible");
  }

  function updateAIStream(full) {
    if (!aiStreamPanel) return;
    aiStreamPanel.querySelector(".pii-ai-stream-output").textContent = full;
  }

  function showAIResult(result) {
    if (!aiStreamPanel) return;
    const resultEl = aiStreamPanel.querySelector(".pii-ai-result");
    const findingsEl = aiStreamPanel.querySelector(".pii-ai-findings");
    const metaEl = aiStreamPanel.querySelector(".pii-ai-meta");

    if (result.valid && result.parsed) {
      const p = result.parsed;
      findingsEl.innerHTML = p.findings.length === 0
        ? `<div class="pii-ai-safe">✅ No PII detected</div>`
        : p.findings.map(f => `
            <div class="pii-ai-finding pii-risk-${f.risk_level}">
              <span class="pii-ai-type">${f.type}</span>
              <span class="pii-ai-value">${f.value}</span>
              <span class="pii-ai-conf">${Math.round(f.confidence * 100)}%</span>
              <span class="pii-ai-risk">${f.risk_level}</span>
            </div>`).join("");
      findingsEl.innerHTML += `<div class="pii-ai-recommendation">💡 ${p.recommendation}</div>`;
    } else {
      findingsEl.innerHTML = `<div class="pii-ai-error">⚠️ Validation failed: ${result.validationError}</div>`;
    }

    metaEl.innerHTML = `
      <span>⏱ ${result.latency}ms</span>
      <span>💰 $${result.cost.toFixed(6)}</span>
      <span>${result.inputTokens}↑ ${result.outputTokens}↓ tokens</span>
      ${result.valid ? '<span class="pii-valid">✓ Valid JSON</span>' : '<span class="pii-invalid">✗ Invalid JSON</span>'}
    `;
    resultEl.style.display = "block";
    aiStreamPanel.querySelector(".pii-ai-stream-output").style.display = "none";
  }

  async function triggerAIAnalysis(text) {
    const s = await new Promise(r => chrome.storage.sync.get({ aiModel: "gemini" }, r));
    const model = s.aiModel;
    if (model === "regex") return; // regex only mode

    showAIStreamPanel(model);

    chrome.runtime.sendMessage({
      type: "ANALYZE_WITH_AI",
      text,
      model,
    }, (response) => {
      if (chrome.runtime.lastError || !response) return;
      if (response.error) {
        if (aiStreamPanel) {
          aiStreamPanel.querySelector(".pii-ai-stream-output").textContent = "Error: " + response.error;
        }
        return;
      }
      showAIResult(response.result);
    });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "SCAN_PAGE") {
      scanExistingMessages();
      sendResponse({ status: "scanned" });
    }
    if (msg.type === "INJECT_REMOVAL_REQUEST") {
      injectRemovalMessage(msg.message);
      sendResponse({ status: "injected" });
    }
    if (msg.type === "TOGGLE_MONITORING") {
      isMonitoring = msg.enabled;
      if (warningBanner) {
        warningBanner.style.display = isMonitoring ? "" : "none";
      }
      sendResponse({ status: isMonitoring ? "enabled" : "disabled" });
    }
    if (msg.type === "GET_PLACEHOLDER_MAP") {
      sendResponse({ map: allPlaceholderMaps });
    }
    // Streaming chunk from background
    if (msg.type === "AI_STREAM_CHUNK") {
      updateAIStream(msg.full);
    }
    return true;
  });

  function injectRemovalMessage(message) {
    if (!siteConfig) return;
    const inputs = document.querySelectorAll(siteConfig.inputSelector);
    if (inputs.length === 0) return;
    setInputText(inputs[0], message);
  }

  async function init() {
    siteConfig = getSiteConfig();
    if (!siteConfig) return;

    await loadSettings();

    chrome.storage.local.get({ placeholderMaps: {}, ignoredPII: [] }, (data) => {
      allPlaceholderMaps = data.placeholderMaps || {};
      ignoredValues = new Set(data.ignoredPII || []);
    });

    warningBanner = createWarningBanner();
    reviewPanel = createReviewPanel();
    observeInputs();

    setTimeout(scanExistingMessages, 2000);
    setTimeout(scanResponsesForPII, 3000);
    setTimeout(restorePlaceholdersInResponses, 3500);

    chrome.storage.onChanged.addListener((changes) => {
      if (changes.monitoringEnabled) {
        isMonitoring = changes.monitoringEnabled.newValue;
      }
      loadSettings();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
