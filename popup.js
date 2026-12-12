document.addEventListener("DOMContentLoaded", () => {
  const tabs = document.querySelectorAll(".tab");
  const tabContents = document.querySelectorAll(".tab-content");
  const monitorToggle = document.getElementById("monitorToggle");
  const sendRemovalBtn = document.getElementById("sendRemoval");
  const copyRemovalBtn = document.getElementById("copyRemoval");
  const customMessage = document.getElementById("customMessage");
  const messagePreview = document.getElementById("messagePreview");
  const clearHistoryBtn = document.getElementById("clearHistory");

  let selectedRemovalMessage = null;
  let removalMessages = [];

  // Tab switching
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tabContents.forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
    });
  });

  // Monitor toggle
  chrome.storage.sync.get({ monitoringEnabled: true }, (data) => {
    monitorToggle.classList.toggle("active", data.monitoringEnabled);
  });

  monitorToggle.addEventListener("click", () => {
    const isActive = monitorToggle.classList.toggle("active");
    chrome.storage.sync.set({ monitoringEnabled: isActive });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: "TOGGLE_MONITORING",
          enabled: isActive,
        }).catch(() => {});
      }
    });
  });

  // Load stats
  function loadStats() {
    chrome.runtime.sendMessage({ type: "GET_STATS" }, (response) => {
      if (!response) return;

      document.getElementById("statTotal").textContent = response.totalDetected;
      document.getElementById("statRecent").textContent = response.recentDetected;
      document.getElementById("statRemovals").textContent = response.removalRequests;

      // Risk bar
      const riskScore = Math.min(response.recentDetected * 10, 100);
      const riskBar = document.getElementById("riskBar");
      const riskLevel = document.getElementById("riskLevel");

      riskBar.style.width = riskScore + "%";
      riskBar.className = "risk-bar";

      if (riskScore === 0) {
        riskBar.classList.add("risk-safe");
        riskLevel.textContent = "Safe";
      } else if (riskScore < 25) {
        riskBar.classList.add("risk-low");
        riskLevel.textContent = "Low";
      } else if (riskScore < 50) {
        riskBar.classList.add("risk-medium");
        riskLevel.textContent = "Medium";
      } else if (riskScore < 75) {
        riskBar.classList.add("risk-high");
        riskLevel.textContent = "High";
      } else {
        riskBar.classList.add("risk-critical");
        riskLevel.textContent = "Critical";
      }

      // History list
      const historyList = document.getElementById("historyList");
      if (response.history.length === 0) {
        historyList.innerHTML = `
          <div class="empty-state">
            <div class="emoji">✅</div>
            <p>No PII detected yet.<br>Your conversations are clean!</p>
          </div>`;
      } else {
        historyList.innerHTML = response.history
          .map(
            (item) => `
          <div class="history-item">
            <div class="history-icon">${item.icon || "📋"}</div>
            <div class="history-info">
              <div class="history-type">${item.label || item.type}</div>
              <div class="history-meta">${item.site} · ${item.value} · ${timeAgo(item.timestamp)}</div>
            </div>
            <span class="severity-badge severity-${item.severity}">${item.severity}</span>
          </div>`
          )
          .join("");
      }

      // Site breakdown
      const siteBreakdown = document.getElementById("siteBreakdown");
      const sites = response.bySite || {};
      if (Object.keys(sites).length === 0) {
        siteBreakdown.innerHTML = `
          <div class="empty-state">
            <div class="emoji">🌐</div>
            <p>No sites tracked yet.</p>
          </div>`;
      } else {
        const sortedSites = Object.entries(sites).sort((a, b) => b[1] - a[1]);
        siteBreakdown.innerHTML = sortedSites
          .map(
            ([site, count]) => `
          <div class="site-row">
            <span class="site-name">${site}</span>
            <span class="site-count">${count} item${count !== 1 ? "s" : ""}</span>
          </div>`
          )
          .join("");
      }
    });
  }

  // Load removal messages
  function loadRemovalMessages() {
    chrome.runtime.sendMessage({ type: "GET_REMOVAL_MESSAGES" }, (response) => {
      if (!response) return;
      removalMessages = [...(response.defaults || []), ...(response.custom || [])];

      const container = document.getElementById("removalCards");
      const piiKeywords = /\b(Data|Email|Privacy|Financial|Identity|Medical|SSN|phone|credit card|bank account|passport|driver'?s license|personal information|email addresses|phone numbers|addresses|names|ID numbers|medical|health|insurance)\b/gi;
      function highlightPII(text) {
        return text.replace(piiKeywords, '<span style="color:#ff4444; font-weight:600;">$1</span>');
      }
      container.innerHTML = removalMessages
        .map(
          (msg, idx) => `
        <div class="removal-card" data-idx="${idx}">
          <h4>${highlightPII(msg.label)}</h4>
          <p>${highlightPII(msg.message)}</p>
        </div>`
        )
        .join("");

      container.querySelectorAll(".removal-card").forEach((card) => {
        card.addEventListener("click", () => {
          container.querySelectorAll(".removal-card").forEach((c) => c.classList.remove("selected"));
          card.classList.add("selected");
          const idx = parseInt(card.dataset.idx);
          selectedRemovalMessage = removalMessages[idx].message;
          customMessage.value = "";
          updateRemovalButtons();
          messagePreview.textContent = selectedRemovalMessage;
          messagePreview.classList.add("visible");
        });
      });
    });
  }

  // Custom message
  customMessage.addEventListener("input", () => {
    if (customMessage.value.trim()) {
      selectedRemovalMessage = customMessage.value.trim();
      document.querySelectorAll(".removal-card").forEach((c) => c.classList.remove("selected"));
      messagePreview.textContent = selectedRemovalMessage;
      messagePreview.classList.add("visible");
    } else {
      const selected = document.querySelector(".removal-card.selected");
      if (!selected) {
        selectedRemovalMessage = null;
        messagePreview.classList.remove("visible");
      }
    }
    updateRemovalButtons();
  });

  function updateRemovalButtons() {
    const hasMessage = !!selectedRemovalMessage;
    sendRemovalBtn.disabled = !hasMessage;
    copyRemovalBtn.disabled = !hasMessage;
  }

  // Send removal request to current tab
  sendRemovalBtn.addEventListener("click", () => {
    if (!selectedRemovalMessage) return;

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;

      chrome.tabs.sendMessage(
        tabs[0].id,
        { type: "INJECT_REMOVAL_REQUEST", message: selectedRemovalMessage },
        (response) => {
          if (response?.status === "injected") {
            sendRemovalBtn.textContent = "✓ Sent!";
            sendRemovalBtn.style.background = "#10b981";

            chrome.runtime.sendMessage({
              type: "LOG_REMOVAL_REQUEST",
              site: new URL(tabs[0].url).hostname,
              message: selectedRemovalMessage,
            });

            setTimeout(() => {
              sendRemovalBtn.textContent = "Send to Chat";
              sendRemovalBtn.style.background = "";
            }, 2000);
          } else {
            sendRemovalBtn.textContent = "⚠ Not supported";
            sendRemovalBtn.style.background = "#d97706";
            setTimeout(() => {
              sendRemovalBtn.textContent = "Send to Chat";
              sendRemovalBtn.style.background = "";
            }, 2000);
          }
        }
      );
    });
  });

  // Copy to clipboard
  copyRemovalBtn.addEventListener("click", () => {
    if (!selectedRemovalMessage) return;
    navigator.clipboard.writeText(selectedRemovalMessage).then(() => {
      copyRemovalBtn.textContent = "✓ Copied!";
      setTimeout(() => {
        copyRemovalBtn.textContent = "Copy";
      }, 2000);
    });
  });

  // Clear history
  clearHistoryBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (confirm("Clear all PII detection history?")) {
      chrome.runtime.sendMessage({ type: "CLEAR_HISTORY" }, () => {
        loadStats();
      });
    }
  });

  // Placeholder map
  function loadPlaceholders() {
    chrome.storage.local.get({ placeholderMaps: {} }, (data) => {
      const list = document.getElementById("placeholderList");
      const clearBtn = document.getElementById("clearPlaceholders");
      const entries = Object.entries(data.placeholderMaps || {});

      if (entries.length === 0) {
        list.innerHTML = `
          <div class="empty-state">
            <div class="emoji">🔒</div>
            <p>No active placeholders.<br>Anonymize a message to see mappings here.</p>
          </div>`;
        clearBtn.style.display = "none";
      } else {
        list.innerHTML = entries
          .map(
            ([placeholder, original]) => `
          <div class="placeholder-item">
            <span class="placeholder-tag">${placeholder}</span>
            <span class="placeholder-arrow">→</span>
            <span class="placeholder-original">${maskForDisplay(original)}</span>
          </div>`
          )
          .join("");
        clearBtn.style.display = "block";
      }
    });
  }

  function maskForDisplay(value) {
    if (value.length <= 4) return "****";
    return value.slice(0, 2) + "***" + value.slice(-2);
  }

  document.getElementById("clearPlaceholders").addEventListener("click", () => {
    if (confirm("Clear all placeholder mappings? LLM responses will no longer be restored.")) {
      chrome.storage.local.set({ placeholderMaps: {} }, () => {
        loadPlaceholders();
      });
    }
  });

  // Load placeholders when switching to that tab
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.tab === "placeholders") loadPlaceholders();
    });
  });

  function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return "just now";
    if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
    if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
    return Math.floor(seconds / 86400) + "d ago";
  }

  loadStats();
  loadRemovalMessages();
});
