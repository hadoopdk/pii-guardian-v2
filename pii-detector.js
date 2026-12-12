const PIIDetector = (() => {
  const PII_TYPES = {
    EMAIL: {
      label: "Email Address",
      icon: "📧",
      severity: "high",
      pattern: /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Z|a-z]{2,}\b/g,
    },
    PHONE: {
      label: "Phone Number",
      icon: "📱",
      severity: "high",
      pattern:
        /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b|(?:\+?\d{1,3}[-.\s]?)?\d{5}[-.\s]?\d{5}\b|(?:\+?\d{1,3}[-.\s]?)?\d{4}[-.\s]?\d{3}[-.\s]?\d{3}\b|\b\d{10,12}\b/g,
    },
    SSN: {
      label: "Social Security Number",
      icon: "🔴",
      severity: "critical",
      pattern: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g,
      validate: (match) => {
        const digits = match.replace(/[-.\s]/g, "");
        if (digits.length !== 9) return false;
        const area = parseInt(digits.substring(0, 3));
        return area !== 0 && area !== 666 && area < 900;
      },
    },
    CREDIT_CARD: {
      label: "Credit Card Number",
      icon: "💳",
      severity: "critical",
      pattern: /\b(?:\d[ -]*?){13,19}\b/g,
      validate: (match) => {
        const digits = match.replace(/[- ]/g, "");
        if (digits.length < 13 || digits.length > 19) return false;
        let sum = 0;
        let alternate = false;
        for (let i = digits.length - 1; i >= 0; i--) {
          let n = parseInt(digits[i]);
          if (alternate) {
            n *= 2;
            if (n > 9) n -= 9;
          }
          sum += n;
          alternate = !alternate;
        }
        return sum % 10 === 0;
      },
    },
    ADDRESS: {
      label: "Physical Address",
      icon: "🏠",
      severity: "medium",
      pattern:
        /\b\d{1,5}\s+(?:[A-Za-z]+\s){1,4}(?:St(?:reet)?|Ave(?:nue)?|Blvd|Boulevard|Dr(?:ive)?|Ln|Lane|Rd|Road|Way|Ct|Court|Pl(?:ace)?|Cir(?:cle)?|Pkwy|Parkway)\b\.?(?:\s*(?:#|Apt|Suite|Unit|Ste)\.?\s*\d+[A-Za-z]?)?\s*,?\s*[A-Za-z\s]+,?\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?/gi,
    },
    DATE_OF_BIRTH: {
      label: "Date of Birth",
      icon: "🎂",
      severity: "medium",
      pattern:
        /\b(?:(?:born|dob|birthday|date of birth|birth date)[\s:]*)?(?:(?:0?[1-9]|1[0-2])[\/\-.](?:0?[1-9]|[12]\d|3[01])[\/\-.](?:19|20)\d{2}|(?:19|20)\d{2}[\/\-.](?:0?[1-9]|1[0-2])[\/\-.](?:0?[1-9]|[12]\d|3[01]))\b/gi,
    },
    PASSPORT: {
      label: "Passport Number",
      icon: "🛂",
      severity: "critical",
      pattern: /\b(?:passport[\s#:]*)?[A-Z]\d{8}\b/gi,
    },
    IP_ADDRESS: {
      label: "IP Address",
      icon: "🌐",
      severity: "low",
      pattern:
        /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
    },
    DRIVERS_LICENSE: {
      label: "Driver's License",
      icon: "🪪",
      severity: "critical",
      pattern:
        /\b(?:driver'?s?\s*(?:license|licence|lic)[\s#:]*)?[A-Z]\d{3}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/gi,
    },
    BANK_ACCOUNT: {
      label: "Bank Account Number",
      icon: "🏦",
      severity: "critical",
      pattern:
        /\b(?:account|acct|a\/c)[\s#:]*\d{8,17}\b|\b(?:routing|aba)[\s#:]*\d{9}\b/gi,
    },
    FULL_NAME: {
      label: "Full Name",
      icon: "👤",
      severity: "low",
      pattern:
        /\b(?:(?:my|i'?m|name(?:\s+is)?)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g,
      extractGroup: 1,
    },
    MEDICAL_ID: {
      label: "Medical/Insurance ID",
      icon: "🏥",
      severity: "high",
      pattern:
        /\b(?:medical|health|insurance|policy|member)[\s]*(?:id|number|#|no)[\s:]*[A-Z0-9]{6,20}\b/gi,
    },
  };

  function detect(text) {
    const findings = [];

    for (const [type, config] of Object.entries(PII_TYPES)) {
      const regex = new RegExp(config.pattern.source, config.pattern.flags);
      let match;

      while ((match = regex.exec(text)) !== null) {
        const value = config.extractGroup
          ? match[config.extractGroup]
          : match[0];
        if (!value) continue;
        if (config.validate && !config.validate(value)) continue;

        findings.push({
          type,
          label: config.label,
          icon: config.icon,
          severity: config.severity,
          value: maskValue(value, type),
          rawValue: value,
          rawLength: value.length,
          position: match.index,
          matchEnd: match.index + match[0].length,
          fullMatch: match[0],
          timestamp: Date.now(),
        });
      }
    }

    return findings;
  }

  const placeholderCounters = {};

  function resetCounters() {
    for (const key of Object.keys(placeholderCounters)) {
      delete placeholderCounters[key];
    }
  }

  function anonymize(text, enabledTypes) {
    let findings = detect(text);
    if (enabledTypes) {
      findings = findings.filter((f) => enabledTypes.includes(f.type));
    }
    if (findings.length === 0) return { text, findings: [], placeholderMap: {} };

    findings.sort((a, b) => b.position - a.position);

    const seen = new Map();
    const placeholderMap = {};
    let anonymized = text;

    for (const f of findings) {
      let placeholder;
      if (seen.has(f.rawValue)) {
        placeholder = seen.get(f.rawValue);
      } else {
        placeholderCounters[f.type] = (placeholderCounters[f.type] || 0) + 1;
        placeholder = `[${f.type}_${placeholderCounters[f.type]}]`;
        seen.set(f.rawValue, placeholder);
        placeholderMap[placeholder] = f.rawValue;
      }
      f.placeholder = placeholder;
      anonymized =
        anonymized.slice(0, f.position) +
        placeholder +
        anonymized.slice(f.position + f.fullMatch.length);
    }

    return { text: anonymized, findings, placeholderMap };
  }

  function restore(text, placeholderMap) {
    let restored = text;
    for (const [placeholder, original] of Object.entries(placeholderMap)) {
      const escaped = placeholder.replace(/[[\]]/g, "\\$&");
      restored = restored.replace(new RegExp(escaped, "g"), original);
    }
    return restored;
  }

  function maskValue(value, type) {
    if (type === "EMAIL") {
      const [local, domain] = value.split("@");
      return local[0] + "***@" + domain;
    }
    if (type === "PHONE") {
      return value.slice(0, 3) + "****" + value.slice(-2);
    }
    if (type === "SSN") {
      return "***-**-" + value.slice(-4);
    }
    if (type === "CREDIT_CARD") {
      return "****-****-****-" + value.replace(/[- ]/g, "").slice(-4);
    }
    if (value.length > 6) {
      return value.slice(0, 3) + "***" + value.slice(-2);
    }
    return value[0] + "***";
  }

  function getSeverityScore(severity) {
    const scores = { critical: 4, high: 3, medium: 2, low: 1 };
    return scores[severity] || 0;
  }

  function getOverallRisk(findings) {
    if (findings.length === 0) return { level: "safe", score: 0 };
    const maxSeverity = Math.max(
      ...findings.map((f) => getSeverityScore(f.severity))
    );
    const count = findings.length;
    const score = Math.min(maxSeverity * 25 + count * 5, 100);

    if (score >= 75) return { level: "critical", score };
    if (score >= 50) return { level: "high", score };
    if (score >= 25) return { level: "medium", score };
    return { level: "low", score };
  }

  return { detect, anonymize, restore, resetCounters, PII_TYPES, getOverallRisk, getSeverityScore };
})();

if (typeof module !== "undefined") {
  module.exports = PIIDetector;
}
