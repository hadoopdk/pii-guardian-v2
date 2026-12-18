const PII_TYPES_INFO = {
  EMAIL: { label: "Email Address", icon: "📧", severity: "high" },
  PHONE: { label: "Phone Number", icon: "📱", severity: "high" },
  SSN: { label: "Social Security Number", icon: "🔴", severity: "critical" },
  CREDIT_CARD: { label: "Credit Card Number", icon: "💳", severity: "critical" },
  ADDRESS: { label: "Physical Address", icon: "🏠", severity: "medium" },
  DATE_OF_BIRTH: { label: "Date of Birth", icon: "🎂", severity: "medium" },
  PASSPORT: { label: "Passport Number", icon: "🛂", severity: "critical" },
  IP_ADDRESS: { label: "IP Address", icon: "🌐", severity: "low" },
  DRIVERS_LICENSE: { label: "Driver's License", icon: "🪪", severity: "critical" },
  BANK_ACCOUNT: { label: "Bank Account", icon: "🏦", severity: "critical" },
  FULL_NAME: { label: "Full Name", icon: "👤", severity: "low" },
  MEDICAL_ID: { label: "Medical/Insurance ID", icon: "🏥", severity: "high" },
};

document.addEventListener("DOMContentLoaded", () => {
  const grid = document.getElementById("piiTypeGrid");
  const toggleWarnings = document.getElementById("toggleWarnings");
  const toggleBlock = document.getElementById("toggleBlock");
  const toggleAutoAnonymize = document.getElementById("toggleAutoAnonymize");
  const toggleRestoreResponses = document.getElementById("toggleRestoreResponses");
  const reminderInterval = document.getElementById("reminderInterval");
  const customMessagesList = document.getElementById("customMessagesList");
  const addCustomMsgBtn = document.getElementById("addCustomMsg");
  const savedToast = document.getElementById("savedToast");

  // Build PII type checkboxes
  grid.innerHTML = Object.entries(PII_TYPES_INFO)
    .map(
      ([type, info]) => `
    <label class="pii-type-item checked" data-type="${type}">
      <input type="checkbox" value="${type}" checked>
      <span class="icon">${info.icon}</span>
      <span class="label">${info.label}</span>
      <span class="severity-dot dot-${info.severity}"></span>
    </label>`
    )
    .join("");

  // Load settings
  chrome.storage.sync.get(
    {
      enabledTypes: Object.keys(PII_TYPES_INFO),
      showWarnings: true,
      blockOnCritical: false,
      autoAnonymize: false,
      restoreResponses: true,
      autoRemindInterval: 24,
      customRemovalInstructions: [],
    },
    (data) => {
      grid.querySelectorAll(".pii-type-item").forEach((item) => {
        const cb = item.querySelector("input");
        const isChecked = data.enabledTypes.includes(cb.value);
        cb.checked = isChecked;
        item.classList.toggle("checked", isChecked);
      });

      toggleWarnings.classList.toggle("active", data.showWarnings);
      toggleBlock.classList.toggle("active", data.blockOnCritical);
      toggleAutoAnonymize.classList.toggle("active", data.autoAnonymize);
      toggleRestoreResponses.classList.toggle("active", data.restoreResponses);
      reminderInterval.value = String(data.autoRemindInterval);
      renderCustomMessages(data.customRemovalInstructions);
    }
  );

  // Checkbox events
  grid.addEventListener("change", (e) => {
    if (e.target.type === "checkbox") {
      e.target.closest(".pii-type-item").classList.toggle("checked", e.target.checked);
      save();
    }
  });

  // Toggle events
  toggleWarnings.addEventListener("click", () => {
    toggleWarnings.classList.toggle("active");
    save();
  });

  toggleBlock.addEventListener("click", () => {
    toggleBlock.classList.toggle("active");
    save();
  });

  toggleAutoAnonymize.addEventListener("click", () => {
    toggleAutoAnonymize.classList.toggle("active");
    save();
  });

  toggleRestoreResponses.addEventListener("click", () => {
    toggleRestoreResponses.classList.toggle("active");
    save();
  });

  reminderInterval.addEventListener("change", save);

  // Custom messages
  function renderCustomMessages(messages) {
    if (!messages || messages.length === 0) {
      customMessagesList.innerHTML =
        '<p style="color:#6b7280; font-size:13px; padding:8px 0;">No custom messages yet.</p>';
      return;
    }

    customMessagesList.innerHTML = messages
      .map(
        (msg, idx) => `
      <div class="custom-msg-item">
        <div style="flex:1">
          <div class="msg-label">${msg.label}</div>
          <div class="msg-preview">${msg.message.substring(0, 80)}...</div>
        </div>
        <button class="delete-btn" data-idx="${idx}" title="Delete">✕</button>
      </div>`
      )
      .join("");

    customMessagesList.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.idx);
        chrome.storage.sync.get({ customRemovalInstructions: [] }, (data) => {
          data.customRemovalInstructions.splice(idx, 1);
          chrome.storage.sync.set(
            { customRemovalInstructions: data.customRemovalInstructions },
            () => {
              renderCustomMessages(data.customRemovalInstructions);
              showToast();
            }
          );
        });
      });
    });
  }

  addCustomMsgBtn.addEventListener("click", () => {
    const label = document.getElementById("newMsgLabel").value.trim();
    const content = document.getElementById("newMsgContent").value.trim();
    if (!label || !content) return;

    chrome.storage.sync.get({ customRemovalInstructions: [] }, (data) => {
      data.customRemovalInstructions.push({ id: "custom_" + Date.now(), label, message: content });
      chrome.storage.sync.set(
        { customRemovalInstructions: data.customRemovalInstructions },
        () => {
          document.getElementById("newMsgLabel").value = "";
          document.getElementById("newMsgContent").value = "";
          renderCustomMessages(data.customRemovalInstructions);
          showToast();
        }
      );
    });
  });

  function save() {
    const enabledTypes = Array.from(grid.querySelectorAll("input:checked")).map((cb) => cb.value);

    chrome.storage.sync.set(
      {
        enabledTypes,
        showWarnings: toggleWarnings.classList.contains("active"),
        blockOnCritical: toggleBlock.classList.contains("active"),
        autoAnonymize: toggleAutoAnonymize.classList.contains("active"),
        restoreResponses: toggleRestoreResponses.classList.contains("active"),
        autoRemindInterval: parseInt(reminderInterval.value),
      },
      showToast
    );
  }

  function showToast() {
    savedToast.classList.add("visible");
    setTimeout(() => savedToast.classList.remove("visible"), 2000);
  }

  // AI Settings (v2)
  const aiModelSel = document.getElementById("aiModel");
  const geminiKeyInput = document.getElementById("geminiApiKey");
  const claudeKeyInput = document.getElementById("claudeApiKey");
  const saveAIBtn = document.getElementById("saveAISettings");
  const aiSavedMsg = document.getElementById("aiSavedMsg");

  const geminiModelInput = document.getElementById("geminiModel");
  const claudeModelInput = document.getElementById("claudeModel");

  chrome.storage.sync.get({ aiModel: "gemini", geminiApiKey: "", claudeApiKey: "", geminiModel: "gemini-3.1-flash-lite", claudeModel: "claude-haiku-4-5" }, (data) => {
    if (aiModelSel)      aiModelSel.value      = data.aiModel;
    if (geminiKeyInput)  geminiKeyInput.value  = data.geminiApiKey;
    if (claudeKeyInput)  claudeKeyInput.value  = data.claudeApiKey;
    if (geminiModelInput) geminiModelInput.value = data.geminiModel;
    if (claudeModelInput) claudeModelInput.value = data.claudeModel;
  });

  if (saveAIBtn) {
    saveAIBtn.addEventListener("click", () => {
      chrome.storage.sync.set({
        aiModel:      aiModelSel.value,
        geminiApiKey: geminiKeyInput.value.trim(),
        claudeApiKey: claudeKeyInput.value.trim(),
        geminiModel:  (geminiModelInput?.value.trim()) || "gemini-3.1-flash-lite",
        claudeModel:  (claudeModelInput?.value.trim()) || "claude-haiku-4-5",
      }, () => {
        aiSavedMsg.style.display = "inline";
        setTimeout(() => { aiSavedMsg.style.display = "none"; }, 2000);
      });
    });
  }
});
