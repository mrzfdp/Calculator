# -*- coding: utf-8 -*-
"""دسته‌بندی خودکار گزارش‌ها و استخراج اطلاعات کلیدی."""
from .textutil import extract_amounts, extract_dates, extract_phones, normalize_fa, summarize

CATEGORIES = {
    "نقدینگی": ["نقدینگی", "موجودی نقد", "نقد", "چک", "سفته", "بانک", "تنخواه", "برداشت", "واریز به حساب", "گردش حساب"],
    "خرید": ["خرید", "سفارش خرید", "تامین", "تأمین", "فاکتور خرید", "کالا خرید", "استعلام قیمت", "مناقصه خرید"],
    "فروش": ["فروش", "قرارداد فروش", "مشتری", "فاکتور فروش", "پیش‌فاکتور", "پیش فاکتور", "مذاکره فروش", "ثبت سفارش مشتری"],
    "پروژه‌ها": ["پروژه", "تحویل پروژه", "پیشرفت پروژه", "فاز پروژه", "کارفرما", "پیمانکار", "گزارش پیشرفت", "ددلاین", "مهلت تحویل"],
    "دریافت‌ها": ["دریافت", "وصول", "طلب", "بدهی مشتری", "تسویه", "دریافت چک", "پرداخت مشتری", "مطالبات"],
    "پرداخت‌ها": ["پرداخت", "بدهی", "حقوق", "اجاره", "بیمه", "مالیات", "پرداخت به", "تسویه بدهی", "قبوض"],
    "منابع انسانی": ["مرخصی", "استخدام", "حضور و غیاب", "ماموریت", "اضافه‌کاری", "ارزیابی عملکرد", "آموزش پرسنل", "جذب نیرو"],
    "پشتیبانی و فنی": ["خرابی", "تعمیر", "پشتیبانی", "شبکه", "سرور", "نرم‌افزار", "سخت‌افزار", "اینترنت", "قطعی"],
    "بازاریابی": ["بازاریابی", "تبلیغات", "کمپین", "شبکه‌های اجتماعی", "اینستاگرام", "سئو", "برندینگ"],
    "سایر": [],
}

# وزن بیشتر برای عبارت‌های دقیق‌تر (چندکلمه‌ای)
_PHRASE_BOOST = 2


def classify(text: str):
    """خروجی: (دسته، امتیازها) — امتیازها dict دسته->امتیاز."""
    norm = normalize_fa(text or "")
    scores = {}
    for cat, keywords in CATEGORIES.items():
        if not keywords:
            continue
        score = 0
        for kw in keywords:
            nkw = normalize_fa(kw)
            if not nkw:
                continue
            count = norm.count(nkw)
            if count:
                weight = _PHRASE_BOOST if " " in nkw else 1
                score += count * weight
        if score:
            scores[cat] = score
    if not scores:
        return "سایر", scores
    best = max(scores, key=lambda k: scores[k])
    return best, scores


def extract_key_info(text: str):
    """استخراج مبالغ، تاریخ‌ها، شماره تماس‌ها و خلاصه."""
    return {
        "amounts": extract_amounts(text or ""),
        "dates": extract_dates(text or ""),
        "phones": extract_phones(text or ""),
        "summary": summarize(text or ""),
    }
