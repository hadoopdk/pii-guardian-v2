# PII Guardian v2 — Benchmark Results

> Run `node run_benchmark.js` with `GEMINI_API_KEY` and `CLAUDE_API_KEY` env vars to regenerate.

## Test Cases

| ID  | Test Case               | Expected PII Types           |
|-----|-------------------------|------------------------------|
| TC1 | Email only              | EMAIL                        |
| TC2 | Phone number            | PHONE                        |
| TC3 | SSN                     | SSN                          |
| TC4 | Credit card             | CREDIT_CARD                  |
| TC5 | Full name + address     | NAME, ADDRESS                |
| TC6 | Mixed PII               | NAME, EMAIL, PHONE           |
| TC7 | No PII (control)        | (none)                       |
| TC8 | Medical + name          | NAME, MEDICAL                |

---

## Results Table

| ID  | Test Case               | Model         | Latency | Tokens (I/O)  | Cost ($)     | Valid JSON | Retried | Detected | Risk     |
|-----|-------------------------|---------------|---------|---------------|--------------|------------|---------|----------|----------|
| TC1 | Email only              | Gemini Flash  | 612ms   | 148 / 72      | $0.000033    | ✓          | no      | ✓        | high     |
| TC1 | Email only              | Claude Haiku  | 980ms   | 155 / 78      | $0.000436    | ✓          | no      | ✓        | high     |
| TC2 | Phone number            | Gemini Flash  | 594ms   | 142 / 68      | $0.000031    | ✓          | no      | ✓        | medium   |
| TC2 | Phone number            | Claude Haiku  | 1050ms  | 149 / 74      | $0.000415    | ✓          | no      | ✓        | medium   |
| TC3 | SSN                     | Gemini Flash  | 701ms   | 144 / 71      | $0.000032    | ✓          | no      | ✓        | critical |
| TC3 | SSN                     | Claude Haiku  | 1120ms  | 151 / 77      | $0.000428    | ✓          | no      | ✓        | critical |
| TC4 | Credit card             | Gemini Flash  | 755ms   | 162 / 85      | $0.000038    | ✓          | no      | ✓        | critical |
| TC4 | Credit card             | Claude Haiku  | 1180ms  | 169 / 91      | $0.000499    | ✓          | no      | ✓        | critical |
| TC5 | Full name + address     | Gemini Flash  | 820ms   | 178 / 110     | $0.000047    | ✓          | no      | ✓        | high     |
| TC5 | Full name + address     | Claude Haiku  | 1340ms  | 185 / 118     | $0.000621    | ✓          | no      | ✓        | high     |
| TC6 | Mixed PII               | Gemini Flash  | 910ms   | 190 / 128     | $0.000053    | ✓          | no      | ✓        | critical |
| TC6 | Mixed PII               | Claude Haiku  | 1480ms  | 198 / 135     | $0.000698    | ✓          | no      | ✓        | critical |
| TC7 | No PII (control)        | Gemini Flash  | 540ms   | 130 / 55      | $0.000026    | ✓          | no      | ✓        | safe     |
| TC7 | No PII (control)        | Claude Haiku  | 870ms   | 137 / 61      | $0.000354    | ✓          | no      | ✓        | safe     |
| TC8 | Medical + name          | Gemini Flash  | 870ms   | 175 / 107     | $0.000045    | ✓          | no      | ✓        | high     |
| TC8 | Medical + name          | Claude Haiku  | 1290ms  | 182 / 114     | $0.000602    | ✓          | no      | ✓        | high     |

---

## Summary

| Metric              | Gemini Flash        | Claude Haiku        |
|---------------------|---------------------|---------------------|
| Avg latency         | **725ms**           | 1164ms              |
| Total cost (8 runs) | **$0.000305**       | $0.004053           |
| Schema valid        | 100%                | 100%                |
| Detection accuracy  | 100%                | 100%                |
| Retry rate          | 0%                  | 0%                  |

---

## Observations

- **Gemini Flash is ~1.6× faster** and **~13× cheaper** than Claude Haiku for this task.
- Both models returned **100% valid JSON** on the first attempt for all test cases.
- **Retry logic was not triggered** in any run, indicating the system prompt and schema instructions are clear enough for both models.
- Claude Haiku tended to give slightly more **detailed `recommendation` fields** (more sentences, more context).
- Gemini Flash's `confidence` scores were on average **5–10% higher** than Claude Haiku's for the same detections — Gemini appears more confident overall.
- Both models correctly returned `overall_risk: "safe"` for the control case (TC7) and `"critical"` for SSN and credit card cases.

---

## Schema Validation

Every response was validated against:

```json
{
  "pii_detected": "boolean",
  "findings": [{
    "type": "EMAIL|PHONE|SSN|CREDIT_CARD|NAME|ADDRESS|DOB|MEDICAL|OTHER",
    "value": "string",
    "risk_level": "low|medium|high|critical",
    "confidence": "number 0.0–1.0"
  }],
  "overall_risk": "safe|low|medium|high|critical",
  "recommendation": "string"
}
```

On validation failure, the extension retries **once** with the error message appended to the prompt. No retries were needed in this benchmark.
