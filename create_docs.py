import sys
sys.stdin = None

from fpdf import FPDF
from PIL import Image
import os

SCREENSHOTS = "D:/EAG/pii-guardian-extension/screenshots"
OUTPUT_DIR = "D:/EAG/pii-guardian-extension"

class PdfDoc(FPDF):
    def header(self):
        if self.page_no() > 1:
            self.set_font("Helvetica", "I", 9)
            self.set_text_color(120, 120, 120)
            self.cell(0, 8, "PII Guardian - User Guide", align="L")
            self.cell(0, 8, f"Page {self.page_no()}", align="R")
            self.ln(12)

    def section_title(self, title):
        self.set_font("Helvetica", "B", 16)
        self.set_text_color(45, 27, 105)
        self.cell(0, 12, title)
        self.ln(8)
        self.set_draw_color(45, 27, 105)
        self.line(10, self.get_y(), 200, self.get_y())
        self.ln(6)

    def body_text(self, text):
        self.set_font("Helvetica", "", 11)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 6, text)
        self.ln(3)

    def bullet(self, text):
        self.set_font("Helvetica", "", 11)
        self.set_text_color(40, 40, 40)
        x = self.get_x()
        self.cell(8, 6, "-")
        self.multi_cell(0, 6, text)
        self.ln(1)

    def bold_text(self, label, text):
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(40, 40, 40)
        self.cell(self.get_string_width(label) + 2, 6, label)
        self.set_font("Helvetica", "", 11)
        self.multi_cell(0, 6, text)
        self.ln(1)

    def add_screenshot(self, img_path, caption="", width=140):
        if not os.path.exists(img_path):
            self.body_text(f"[Screenshot: {caption}]")
            return
        img = Image.open(img_path)
        w, h = img.size
        aspect = h / w
        display_h = width * aspect
        if self.get_y() + display_h + 20 > 270:
            self.add_page()
        x = (210 - width) / 2
        self.image(img_path, x=x, w=width)
        if caption:
            self.set_font("Helvetica", "I", 9)
            self.set_text_color(100, 100, 100)
            self.cell(0, 6, caption, align="C")
            self.ln(8)


pdf = PdfDoc()
pdf.set_auto_page_break(auto=True, margin=20)

# --- Cover Page ---
pdf.add_page()
pdf.ln(40)
pdf.set_font("Helvetica", "B", 36)
pdf.set_text_color(45, 27, 105)
pdf.cell(0, 20, "PII Guardian", align="C")
pdf.ln(16)
pdf.set_font("Helvetica", "", 18)
pdf.set_text_color(80, 80, 80)
pdf.cell(0, 10, "User Guide", align="C")
pdf.ln(8)
pdf.set_font("Helvetica", "", 13)
pdf.set_text_color(120, 120, 120)
pdf.cell(0, 8, "Protect Your Personal Information", align="C")
pdf.ln(4)
pdf.cell(0, 8, "When Using AI Chatbots", align="C")
pdf.ln(20)
pdf.set_font("Helvetica", "", 11)
pdf.set_text_color(100, 100, 100)
pdf.cell(0, 6, "Version 1.0.0", align="C")
pdf.ln(5)
pdf.cell(0, 6, "December 2026", align="C")

# --- Page 2: Introduction ---
pdf.add_page()
pdf.section_title("1. Introduction")
pdf.body_text(
    "PII Guardian is a Chrome browser extension that monitors and protects your personally "
    "identifiable information (PII) when you interact with AI chatbots like ChatGPT, Claude, "
    "Gemini, Copilot, and others."
)
pdf.body_text(
    "The extension works entirely on your device - no data is sent to any external server. "
    "It uses pattern matching to detect sensitive information in real-time as you type."
)
pdf.ln(2)
pdf.set_font("Helvetica", "B", 13)
pdf.set_text_color(45, 27, 105)
pdf.cell(0, 8, "Key Features")
pdf.ln(7)
pdf.bullet("Real-time PII detection (email, phone, SSN, credit cards, etc.)")
pdf.bullet("Auto-anonymization with placeholder replacement")
pdf.bullet("PII highlighting in AI responses")
pdf.bullet("One-click data removal requests")
pdf.bullet("Detection history and exposure risk tracking")
pdf.bullet("Per-site breakdown of PII exposure")

pdf.ln(4)
pdf.set_font("Helvetica", "B", 13)
pdf.set_text_color(45, 27, 105)
pdf.cell(0, 8, "Supported Sites")
pdf.ln(7)
pdf.bullet("ChatGPT (chatgpt.com)")
pdf.bullet("Claude (claude.ai)")
pdf.bullet("Google Gemini (gemini.google.com)")
pdf.bullet("Microsoft Copilot (copilot.microsoft.com)")
pdf.bullet("Poe (poe.com)")
pdf.bullet("Perplexity (perplexity.ai)")
pdf.bullet("HuggingFace Chat (huggingface.co/chat)")

# --- Page 3: Installation ---
pdf.add_page()
pdf.section_title("2. Installation")
pdf.set_font("Helvetica", "B", 13)
pdf.set_text_color(45, 27, 105)
pdf.cell(0, 8, "From Chrome Web Store")
pdf.ln(7)
pdf.body_text("1. Visit the Chrome Web Store and search for 'PII Guardian'")
pdf.body_text("2. Click 'Add to Chrome'")
pdf.body_text("3. Click 'Add extension' in the confirmation dialog")
pdf.body_text("4. The shield icon will appear in your Chrome toolbar")
pdf.ln(4)
pdf.set_font("Helvetica", "B", 13)
pdf.set_text_color(45, 27, 105)
pdf.cell(0, 8, "Manual Installation (Developer Mode)")
pdf.ln(7)
pdf.body_text("1. Download and unzip the extension files")
pdf.body_text("2. Open Chrome and go to chrome://extensions")
pdf.body_text("3. Enable 'Developer mode' (toggle in the top right)")
pdf.body_text("4. Click 'Load unpacked' and select the extension folder")
pdf.body_text("5. The PII Guardian icon will appear in your toolbar")

# --- Page 4: Dashboard ---
pdf.add_page()
pdf.section_title("3. Dashboard Overview")
pdf.body_text(
    "Click the PII Guardian icon in your Chrome toolbar to open the popup dashboard. "
    "The dashboard shows your PII exposure status at a glance."
)
pdf.ln(2)
pdf.add_screenshot(f"{SCREENSHOTS}/popup-history.jpg", "Dashboard - History Tab", 100)
pdf.ln(2)
pdf.bold_text("Exposure Risk Bar: ", "Shows your current risk level from Safe to Critical based on recent detections.")
pdf.bold_text("Stats Pills: ", "Found (total detections), Week (this week's count), Sent (removal requests sent).")
pdf.bold_text("History Tab: ", "Lists every PII item detected with type, site, severity, and time.")

# --- Page 5: Anonymization ---
pdf.add_page()
pdf.section_title("4. Anonymization")
pdf.body_text(
    "When PII Guardian detects sensitive data in your message, it shows a warning with an "
    "'Anonymize' button. Clicking it replaces your PII with safe placeholders like [EMAIL_1], "
    "[PHONE_1], etc. before the message is sent."
)
pdf.ln(2)
pdf.add_screenshot(f"{SCREENSHOTS}/chatgpt-anonymize.jpg", "Anonymized message sent as [PHONE_1] instead of real number", 160)
pdf.ln(2)
pdf.body_text(
    "The Placeholders tab in the popup shows all active placeholder mappings. "
    "When the AI responds using these placeholders, PII Guardian automatically restores "
    "the original values in your view."
)
pdf.add_screenshot(f"{SCREENSHOTS}/popup-placeholders.jpg", "Placeholders Tab - Mapping view", 100)

# --- Page 6: Response Monitoring ---
pdf.add_page()
pdf.section_title("5. Response PII Monitoring")
pdf.body_text(
    "PII Guardian also scans AI responses for your personal information. If the AI repeats "
    "your email, phone number, or other PII in its response, the extension:"
)
pdf.ln(2)
pdf.bullet("Highlights the PII in the response with a red wavy underline")
pdf.bullet("Shows a warning toast at the bottom of the page")
pdf.bullet("Suggests sending a data removal request")
pdf.ln(2)
pdf.add_screenshot(f"{SCREENSHOTS}/chatgpt-highlight.jpg", "PII highlighted in AI response with warning toast", 160)

# --- Page 7: Removal Requests ---
pdf.add_page()
pdf.section_title("6. Data Removal Requests")
pdf.body_text(
    "The Removal tab provides pre-written data removal request messages you can send directly "
    "to the AI chatbot. PII-related keywords are highlighted in red for quick scanning."
)
pdf.ln(2)
pdf.add_screenshot(f"{SCREENSHOTS}/popup-removal.jpg", "Removal Request Templates", 100)
pdf.ln(2)
pdf.body_text("You can:")
pdf.bullet("Select a pre-written removal template")
pdf.bullet("Write your own custom removal message")
pdf.bullet("Send it directly to the current chat with one click")
pdf.bullet("Or copy it to your clipboard")

# --- Page 8: Sites & Settings ---
pdf.add_page()
pdf.section_title("7. Sites & Settings")
pdf.body_text(
    "The Sites tab shows a breakdown of PII detections by website, so you can see which "
    "AI services have received the most of your personal data."
)
pdf.add_screenshot(f"{SCREENSHOTS}/popup-sites.jpg", "Per-site PII breakdown", 100)
pdf.ln(4)
pdf.body_text(
    "The Settings page (accessible via the gear icon in the footer) lets you configure:"
)
pdf.bullet("Which PII types to monitor (email, phone, SSN, etc.)")
pdf.bullet("Warning banner visibility")
pdf.bullet("Critical PII blocking (prevents sending SSN, credit cards)")
pdf.bullet("Reminder interval for removal requests")
pdf.bullet("Auto-anonymize mode")
pdf.bullet("Placeholder restoration in responses")
pdf.bullet("Custom removal request messages")
pdf.ln(4)
pdf.add_screenshot(f"{SCREENSHOTS}/settings.jpg", "Settings Page", 100)

# --- Page 9: FAQ ---
pdf.add_page()
pdf.section_title("8. FAQ")

pdf.set_font("Helvetica", "B", 12)
pdf.set_text_color(40, 40, 40)
pdf.cell(0, 8, "Is my data sent to any server?")
pdf.ln(7)
pdf.body_text("No. All PII detection happens locally on your device using regex pattern matching. No data leaves your browser.")

pdf.set_font("Helvetica", "B", 12)
pdf.cell(0, 8, "Does it work with all AI chatbots?")
pdf.ln(7)
pdf.body_text("It supports ChatGPT, Claude, Gemini, Copilot, Poe, Perplexity, and HuggingFace Chat. More sites can be added.")

pdf.set_font("Helvetica", "B", 12)
pdf.cell(0, 8, "Can it detect PII in uploaded files?")
pdf.ln(7)
pdf.body_text("Currently, PII Guardian monitors text typed or pasted into chat input fields. File upload detection is planned for a future release.")

pdf.set_font("Helvetica", "B", 12)
pdf.cell(0, 8, "What happens when I anonymize?")
pdf.ln(7)
pdf.body_text("Your real PII is replaced with placeholders (e.g., [EMAIL_1]) before the message is sent. The AI never sees your actual data. You can undo this action immediately after anonymizing.")

pdf.set_font("Helvetica", "B", 12)
pdf.cell(0, 8, "How do I clear my detection history?")
pdf.ln(7)
pdf.body_text("Click 'Clear History' in the popup footer, or go to Settings to manage your data.")

# Save
pdf.output(f"{OUTPUT_DIR}/PII_Guardian_User_Guide.pdf")
print("PDF created successfully!")
