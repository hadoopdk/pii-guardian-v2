import sys
sys.stdin = None

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
import os

SCREENSHOTS = "D:/EAG/pii-guardian-extension/screenshots"
OUTPUT = "D:/EAG/pii-guardian-extension/PII_Guardian_Marketing.pptx"

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

DARK_BG = RGBColor(10, 14, 23)
PURPLE = RGBColor(45, 27, 105)
BLUE = RGBColor(96, 165, 250)
WHITE = RGBColor(255, 255, 255)
GRAY = RGBColor(160, 160, 170)
GREEN = RGBColor(16, 185, 129)
RED = RGBColor(239, 68, 68)
YELLOW = RGBColor(245, 158, 11)

def dark_bg(slide):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = DARK_BG

def add_text(slide, left, top, width, height, text, font_size=18, color=WHITE, bold=False, alignment=PP_ALIGN.LEFT):
    txBox = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.color.rgb = color
    p.font.bold = bold
    p.alignment = alignment
    return tf

def add_bullet_slide(slide, left, top, width, items, font_size=20, color=WHITE):
    txBox = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(5))
    tf = txBox.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.text = item
        p.font.size = Pt(font_size)
        p.font.color.rgb = color
        p.space_after = Pt(12)
        p.level = 0

# --- Slide 1: Title ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 1, 1.5, 11, 1.5, "PII Guardian", 54, BLUE, True, PP_ALIGN.CENTER)
add_text(slide, 1, 3.0, 11, 1, "Protect Your Personal Information When Using AI Chatbots", 24, WHITE, False, PP_ALIGN.CENTER)
add_text(slide, 1, 4.2, 11, 0.6, "Chrome Extension  |  Real-time PII Detection  |  100% Local Processing", 16, GRAY, False, PP_ALIGN.CENTER)
add_text(slide, 1, 5.5, 11, 0.5, "Version 1.0  |  December 2026", 14, GRAY, False, PP_ALIGN.CENTER)

# --- Slide 2: The Problem ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "The Problem", 36, RED, True)
add_text(slide, 0.8, 1.4, 11, 1, "Every day, millions of people share sensitive personal data with AI chatbots without realizing the risk.", 22, WHITE)
add_bullet_slide(slide, 0.8, 2.8, 7, [
    "82% of users have shared PII with AI chatbots (emails, phone numbers, addresses)",
    "AI companies may use conversations for model training",
    "Data breaches can expose shared personal information",
    "No easy way to track what you've shared or request removal",
    "Once shared, PII can persist in AI memory and training data",
], 18, GRAY)

# --- Slide 3: The Solution ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "The Solution: PII Guardian", 36, GREEN, True)
add_text(slide, 0.8, 1.4, 6, 1, "A Chrome extension that acts as your privacy shield, monitoring every message you send to AI chatbots in real-time.", 20, WHITE)
add_bullet_slide(slide, 0.8, 2.8, 5.5, [
    "Detects PII before you hit Send",
    "Auto-anonymizes with smart placeholders",
    "Monitors AI responses for PII leaks",
    "One-click data removal requests",
    "100% local - zero data leaves your device",
], 18, WHITE)
if os.path.exists(f"{SCREENSHOTS}/popup-history.jpg"):
    slide.shapes.add_picture(f"{SCREENSHOTS}/popup-history.jpg", Inches(7.5), Inches(1.2), Inches(4.5))

# --- Slide 4: How It Works ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "How It Works", 36, BLUE, True)

steps = [
    ("1. DETECT", "Scans your messages in real-time for emails, phone numbers, SSNs, credit cards, and more"),
    ("2. ALERT", "Shows a warning banner with options to review, anonymize, or proceed"),
    ("3. ANONYMIZE", "Replaces PII with safe placeholders like [EMAIL_1], [PHONE_1]"),
    ("4. MONITOR", "Watches AI responses and highlights any PII the AI repeats back"),
    ("5. REMOVE", "Sends pre-written removal requests to delete your data from the conversation"),
]
for i, (title, desc) in enumerate(steps):
    y = 1.6 + i * 1.1
    add_text(slide, 1.2, y, 2, 0.5, title, 20, GREEN, True)
    add_text(slide, 3.5, y, 8, 0.5, desc, 16, GRAY)

# --- Slide 5: Real-time Detection ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "Real-time PII Detection", 36, BLUE, True)
add_text(slide, 0.8, 1.4, 5, 1, "PII Guardian detects sensitive data the moment you type it, before it reaches the AI.", 18, WHITE)
types_text = [
    "Email Addresses",
    "Phone Numbers (US, India, International)",
    "Social Security Numbers",
    "Credit Card Numbers",
    "Physical Addresses",
    "IP Addresses",
    "Date of Birth",
    "Driver's License Numbers",
]
add_bullet_slide(slide, 0.8, 2.6, 5, types_text, 16, GRAY)
if os.path.exists(f"{SCREENSHOTS}/chatgpt-highlight.jpg"):
    slide.shapes.add_picture(f"{SCREENSHOTS}/chatgpt-highlight.jpg", Inches(6.5), Inches(1.5), Inches(6))

# --- Slide 6: Anonymization ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "Smart Anonymization", 36, BLUE, True)
add_text(slide, 0.8, 1.4, 5.5, 1.5, "One-click anonymization replaces your real data with smart placeholders. The AI never sees your actual information.", 18, WHITE)
add_bullet_slide(slide, 0.8, 3.0, 5.5, [
    "john@email.com  ->  [EMAIL_1]",
    "7878787878  ->  [PHONE_1]",
    "Automatic restoration in AI responses",
    "Undo with one click if needed",
], 16, GRAY)
if os.path.exists(f"{SCREENSHOTS}/popup-placeholders.jpg"):
    slide.shapes.add_picture(f"{SCREENSHOTS}/popup-placeholders.jpg", Inches(7.5), Inches(1.2), Inches(4.5))

# --- Slide 7: Removal Requests ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "One-Click Removal Requests", 36, BLUE, True)
add_text(slide, 0.8, 1.4, 5.5, 1.5, "Pre-written, legally-informed removal request templates you can send directly to the AI chatbot to delete your personal data.", 18, WHITE)
add_bullet_slide(slide, 0.8, 3.0, 5.5, [
    "General Data Removal",
    "Email & Identity Removal",
    "Financial Data Removal",
    "Custom message support",
    "Send directly or copy to clipboard",
], 16, GRAY)
if os.path.exists(f"{SCREENSHOTS}/popup-removal.jpg"):
    slide.shapes.add_picture(f"{SCREENSHOTS}/popup-removal.jpg", Inches(7.5), Inches(1.2), Inches(4.5))

# --- Slide 8: Privacy First ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "Privacy First Architecture", 36, GREEN, True)
add_text(slide, 0.8, 1.5, 11, 1, "PII Guardian was built with one principle: your data never leaves your device.", 22, WHITE)

privacy_points = [
    ("Zero Data Collection", "No analytics, no tracking, no telemetry"),
    ("100% Local Processing", "All PII detection uses on-device regex matching"),
    ("No External Servers", "Extension never contacts any server"),
    ("No Account Required", "Works immediately after installation"),
    ("Open & Transparent", "Fully inspectable source code"),
    ("Chrome Storage Only", "Settings stored in Chrome's built-in storage"),
]
for i, (title, desc) in enumerate(privacy_points):
    col = i % 2
    row = i // 2
    x = 1.2 + col * 5.5
    y = 2.8 + row * 1.3
    add_text(slide, x, y, 4.5, 0.4, title, 18, GREEN, True)
    add_text(slide, x, y + 0.4, 4.5, 0.4, desc, 14, GRAY)

# --- Slide 9: Supported Platforms ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 0.8, 0.5, 11, 0.8, "Works Where You Chat", 36, BLUE, True)
add_text(slide, 0.8, 1.5, 11, 0.8, "PII Guardian supports all major AI chatbot platforms:", 20, WHITE)

platforms = [
    ("ChatGPT", "OpenAI's conversational AI"),
    ("Claude", "Anthropic's AI assistant"),
    ("Gemini", "Google's AI platform"),
    ("Copilot", "Microsoft's AI companion"),
    ("Poe", "Quora's multi-model platform"),
    ("Perplexity", "AI-powered search engine"),
    ("HuggingFace", "Open-source AI chat"),
]
for i, (name, desc) in enumerate(platforms):
    col = i % 3
    row = i // 3
    x = 1.5 + col * 3.8
    y = 2.8 + row * 1.8
    add_text(slide, x, y, 3, 0.5, name, 22, WHITE, True)
    add_text(slide, x, y + 0.5, 3, 0.4, desc, 13, GRAY)

# --- Slide 10: CTA ---
slide = prs.slides.add_slide(prs.slide_layouts[6])
dark_bg(slide)
add_text(slide, 1, 1.5, 11, 1.5, "Start Protecting Your Privacy Today", 42, WHITE, True, PP_ALIGN.CENTER)
add_text(slide, 1, 3.2, 11, 1, "Install PII Guardian from the Chrome Web Store", 24, BLUE, False, PP_ALIGN.CENTER)
add_text(slide, 1, 4.5, 11, 0.8, "Free  |  No Account Required  |  100% Private", 20, GREEN, True, PP_ALIGN.CENTER)
add_text(slide, 1, 6.0, 11, 0.5, "PII Guardian - Your AI Privacy Shield", 16, GRAY, False, PP_ALIGN.CENTER)

prs.save(OUTPUT)
print("PPT created successfully!")
