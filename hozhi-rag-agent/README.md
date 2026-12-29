# دستیار هوش مصنوعی هژی

ایجنت فارسی‌زبان با LangGraph که **فقط از روی دیتای خودت** جواب می‌دهد، منبع هر جواب را نشان می‌دهد، و وقتی جواب ندارد **صادقانه می‌گوید نمی‌دانم**. رایگان، لوکال، و مناسب مبتدی.

> این پروژه پیاده‌سازی آموزش ویدیویی «ساخت AI Agent رایگان با پایتون» است: https://youtu.be/yAPT4Q9vEVY

## چرا این ایجنت است، نه ورک‌فلو؟

۱. **بازیابی** از وکتور دیتابیس لوکال (Chroma).
۲. **داوری**: یک مدل کوچک و سخت‌گیر می‌گوید آیا تیکه‌ها واقعاً جواب دارند.
۳. **بازنویسی و حلقه**: اگر نداشتند، سؤال را با کلمات دیگر می‌نویسد و دوباره می‌گردد. سقف تلاش: دو بار (در کد).
۴. **اعتراف و ابزار دوم**: اگر باز هم نبود، می‌گوید بلد نیست و سراغ وب می‌رود.

## امکانات

- جواب از روی اسناد خودت، با ذکر منبع (فقط لینک‌هایی که واقعاً در داده بوده‌اند)
- حافظهٔ مکالمه (سؤال دنباله‌دار کار می‌کند)
- گاردریل امنیتی سه‌لایه در برابر پرامپت اینجکشن
- زنجیرهٔ جایگزینی مدل و تلاش مجدد با صبر نمایی روی خطای ۴۲۹ (ریت‌لیمیت)
- نمایش مسیر ایجنت (کجا گشت، چه نمره‌ای گرفت، داور چه گفت)

## ساختار

```
config.py        اتصال به مدل، زنجیرهٔ جایگزین، امبدینگ
ingest.py        ورد ← تیکه‌تیکه (۹۰۰ کاراکتر، همپوشانی ۱۵۰) ← امبدینگ ← Chroma
agent.py         گراف LangGraph با حلقه و حافظه
guard.py         گاردریل سه‌لایه
app.py           رابط چت Gradio
scripts/         فایل‌های .docx خودت
tests/           تست‌های آفلاین
.env.example     الگوی تنظیمات (کلید را در .env بگذار، نه اینجا)
```

## نصب و اجرا

```bash
cd hozhi-rag-agent
python -m venv .venv
source .venv/bin/activate          # ویندوز: .venv\Scripts\Activate.ps1
pip install -r requirements.txt

cp .env.example .env               # و NVIDIA_API_KEY را وارد کن
# فایل‌های .docx را در scripts/ بگذار (و اختیاری metadata.xlsx با ستون‌های file, title, url)

python ingest.py                   # یک بار؛ اولین بار مدل امبدینگ حدود ۲.۳ گیگ دانلود می‌شود
python app.py                      # بعد http://localhost:7860 را باز کن
```

تست‌های آفلاین (بدون کلید و اینترنت):

```bash
python -m pytest -q
```

## عوض کردن مدل

اسم همهٔ مدل‌ها در `.env` است. اگر مدلی از دسترس خارج شد، فقط همان خط را عوض کن.

## نکته‌ها

- لایهٔ رایگان انویدیا حدود ۴۰ درخواست در دقیقه دارد.
- امبدینگ لوکال روی CPU اجرا می‌شود و بعد از دانلود اول آفلاین کار می‌کند.
- گاردریل پایه است، نه کامل. یک مهاجم باهوش می‌تواند الگوهای آن را دور بزند.
- کلید API را هرگز در گیت commit نکن؛ `.env` در `.gitignore` است.

## اعتبار

ساختار و طراحی بر پایه ریپوی همراه ویدیو (`Hozhabr1365/Ai-Agent---RAG-LangGraph`، لایسنس MIT) است. کد این پوشه به صورت جداگانه نوشته شده است.

---

# Hozhi RAG Agent (English summary)

A Persian-speaking RAG agent built with LangGraph. It answers only from your own documents, cites sources, and admits when it doesn't know. Setup: `pip install -r requirements.txt`, copy `.env.example` to `.env` and add your NVIDIA key, put `.docx` files in `scripts/`, run `python ingest.py` then `python app.py`. Tests run offline with `python -m pytest -q`.
