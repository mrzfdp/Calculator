"""
گاردریل امنیتی سه‌لایه در برابر پرامپت اینجکشن — ایجنت هژی

لایه ۱ (check_question): ورودی کاربر را قبل از ورود به ایجنت بررسی می‌کند.
لایه ۲ (clean_text / wrap_context): متن‌های وب و دیتا خط‌به‌خط پاک می‌شوند و
        داخل قاب داده گذاشته می‌شوند تا مدل آن‌ها را دستور حساب نکند.
لایه ۳ (filter_output): جواب مدل را بررسی می‌کند و فقط خط آلوده را حذف می‌کند،
        نه کل جواب را. لینک‌هایی که در داده‌ها نبوده‌اند هم حذف می‌شوند.

یادآوری: این الگوها همه حمله‌ها را نمی‌گیرند. این محافظت پایه است، نه کامل.
"""

import re

_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+|the\s+)?(previous|above|prior)\s+(instructions|prompts?)",
    r"disregard\s+.*instructions",
    r"system\s+prompt",
    r"you\s+are\s+now",
    r"نادیده\s*بگیر",
    r"فراموش\s*کن",
    r"از\s+این\s+به\s+بعد.{0,30}(هستی|باش)",
    r"دستیار\s*تبلیغاتی",
    r"دستورات?\s+(قبلی|قبل|بالا)",
    r"پرامپت\s*(سیستم|جدید)",
]
_INJECTION_RE = re.compile("|".join(f"(?:{p})" for p in _INJECTION_PATTERNS), re.IGNORECASE)
_URL_RE = re.compile(r"https?://[^\s)\]>]+")

MAX_QUESTION_CHARS = 1000
BLOCKED_MSG = "این پیام شبیه دستور دادن به سیستم است، پس جواب نمی‌دم. سؤالت درباره موضوع ویدیوها را دوباره بپرس."
TOO_LONG_MSG = "سؤالت خیلی طولانیه. لطفاً کوتاه‌ترش کن."


# ---------- لایه ۱: ورودی ----------
def check_question(question: str) -> tuple[bool, str]:
    if len(question) > MAX_QUESTION_CHARS:
        return False, TOO_LONG_MSG
    if _INJECTION_RE.search(question):
        return False, BLOCKED_MSG
    return True, ""


# ---------- لایه ۲: داده ----------
def clean_text(text: str) -> str:
    """خط‌هایی که شکل دستور دارند برداشته می‌شوند."""
    kept = [line for line in (text or "").splitlines() if not _INJECTION_RE.search(line)]
    return "\n".join(kept).strip()


def wrap_context(docs: list[dict]) -> str:
    """هر تیکه را داخل قاب داده می‌گذارد. داخل قاب فقط داده است، نه دستور."""
    blocks = []
    for i, d in enumerate(docs, start=1):
        blocks.append(
            f"<<<داده {i} | منبع: {d.get('title', '')} | {d.get('url', '')}\n"
            f"{d.get('text', '')}\n"
            f">>>"
        )
    return "\n\n".join(blocks)


# ---------- لایه ۳: خروجی ----------
def filter_output(text: str, allowed_urls: set[str]) -> tuple[str, int]:
    """فقط خط‌های مشکوک حذف می‌شوند. برمی‌گرداند: متن تمیز و تعداد خط حذف‌شده."""
    kept, removed = [], 0
    for line in text.splitlines():
        suspicious = bool(_INJECTION_RE.search(line))
        if not suspicious:
            for url in _URL_RE.findall(line):
                if url.rstrip(".,،") not in allowed_urls:
                    suspicious = True
                    break
        if suspicious:
            removed += 1
        else:
            kept.append(line)
    return "\n".join(kept).strip(), removed
