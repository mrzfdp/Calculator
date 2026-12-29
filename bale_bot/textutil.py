# -*- coding: utf-8 -*-
"""ابزارهای پردازش متن فارسی: نرمال‌سازی، توکن‌سازی، استخراج اطلاعات کلیدی."""
import re

FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"
_TO_EN = {}
for i, d in enumerate(FA_DIGITS + AR_DIGITS):
    _TO_EN[d] = str(i % 10)


def to_en_digits(text: str) -> str:
    """تبدیل ارقام فارسی/عربی به انگلیسی."""
    return "".join(_TO_EN.get(ch, ch) for ch in text or "")


def normalize_fa(text: str) -> str:
    """نرمال‌سازی متن فارسی برای جست‌وجو و مقایسه.

    - ي -> ی ، ك -> ک ، ة -> ه
    - حذف اعراب و تطویل
    - یکسان‌سازی نیم‌فاصله (ZWNJ) به فاصله
    - تبدیل ارقام فارسی به انگلیسی
    - کوچک‌کردن حروف لاتین
    """
    if not text:
        return ""
    t = text
    t = t.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("ؤ", "و").replace("إ", "ا").replace("أ", "ا")
    # حذف اعراب (تشکیل) و تطویل
    t = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", t)
    # نیم‌فاصله و ZWJ/ZWNJ -> فاصله
    t = t.replace("\u200c", " ").replace("\u200d", " ")
    t = to_en_digits(t)
    t = t.lower()
    t = re.sub(r"\s+", " ", t).strip()
    return t


_TOKEN_RE = re.compile(r"[a-z0-9\u0600-\u06FF]+")


def tokenize(text: str):
    """توکن‌سازی پس از نرمال‌سازی. خروجی: لیست توکن‌های یکتا به ترتیب ظهور."""
    norm = normalize_fa(text)
    return _TOKEN_RE.findall(norm)


def token_set(text: str):
    return set(tokenize(text))


# ---------- استخراج اطلاعات کلیدی از گزارش‌ها ----------

_AMOUNT_RE = re.compile(
    r"(\d[\d,]*\.?\d*)\s*(میلیارد|میلیون|هزار)?\s*(تومان|ریال|تومنی|ریالی)?"
)
_UNIT_MULT = {"میلیارد": 1_000_000_000, "میلیون": 1_000_000, "هزار": 1_000}


def extract_amounts(text: str):
    """استخراج مبالغ و تبدیل همه به تومان. خروجی: لیست dict با کلیدهای value_toman و raw."""
    if not text:
        return []
    t = to_en_digits(text)
    results = []
    for m in _AMOUNT_RE.finditer(t):
        num_s, mult_s, unit_s = m.group(1), m.group(2), m.group(3)
        if not num_s or num_s in (".", ","):
            continue
        try:
            value = float(num_s.replace(",", ""))
        except ValueError:
            continue
        # فقط وقتی عدد واحد پول دارد یا ضریب دارد، مبلغ حساب می‌شود
        if not mult_s and not unit_s:
            continue
        if mult_s:
            value *= _UNIT_MULT[mult_s]
        if unit_s in ("ریال", "ریالی"):
            value /= 10.0  # ریال -> تومان
        results.append({"value_toman": int(value), "raw": m.group(0).strip()})
    return results


_DATE_RE = re.compile(r"(\d{4})[/\-](\d{1,2})[/\-](\d{1,2})")
_PHONE_RE = re.compile(r"(?:\+98|0)?9\d{9}")


def extract_dates(text: str):
    if not text:
        return []
    t = to_en_digits(text)
    return [f"{y}/{int(mo):02d}/{int(d):02d}" for y, mo, d in _DATE_RE.findall(t)]


def extract_phones(text: str):
    if not text:
        return []
    t = to_en_digits(text)
    out = []
    for p in _PHONE_RE.findall(t):
        p = p.strip()
        if p.startswith("+98"):
            p = "0" + p[3:]
        if len(p) == 11 and p.startswith("09"):
            out.append(p)
    return out


def normalize_phone(phone: str) -> str:
    """نرمال‌سازی شماره موبایل ایران به فرمت 09xxxxxxxxx"""
    if not phone:
        return ""
    p = to_en_digits(str(phone)).replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if p.startswith("+98"):
        p = "0" + p[3:]
    elif p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    return p


def summarize(text: str, max_len: int = 200) -> str:
    t = re.sub(r"\s+", " ", (text or "")).strip()
    if len(t) <= max_len:
        return t
    return t[:max_len].rstrip() + "…"
