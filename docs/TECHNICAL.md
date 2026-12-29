# مستند فنی — بازوی هوشمند سازمانی بله

نسخه ۱٫۰ — تحویل سورس‌کد و مستندات به کارفرما

---

## ۱. معماری کلی

```
                    ┌──────────────────────────┐
  کارکنان/مدیر ────▶ │  پیام‌رسان بله            │
                    └─────────┬────────────────┘
                              │ (getUpdates / webhook)
                    ┌─────────▼────────────────┐
                    │  BaleClient (bale_client)│  HTTP به tapi.bale.ai
                    └─────────┬────────────────┘
                    ┌─────────▼────────────────┐
                    │  BotHandler (handlers)   │  مسیریابی + ماشین وضعیت
                    ├──▶ AuthService (auth)    │  نقش/مجوز
                    ├──▶ KnowledgeBase (kb)    │  TF-IDF + حافظه QA
                    ├──▶ Classifier            │  دسته‌بندی + استخراج
                    ├──▶ AnswerProvider (llm)  │  استخراجی یا LLM
                    └──▶ Database (db)         │  SQLite (WAL)
                    ┌──────────────────────────┐
                    │  HTTP Server (server)    │  /webhook + /admin + /api/admin/*
                    │  Scheduler               │  گزارش روزانه/هفتگی خودکار
                    └──────────────────────────┘
```

- **حالت Polling (پیش‌فرض):** حلقه `getUpdates` با long-polling؛ نیازی به IP عمومی/دامنه/SSL ندارد و برای شروع سریع توصیه می‌شود.
- **حالت Webhook:** برای بار بالا؛ بله POST آپدیت را به `/webhook/<WEBHOOK_SECRET>` می‌فرستد و هر آپدیت در یک thread پردازش می‌شود.

## ۲. ماژول‌ها

| فایل | مسئولیت | نکات کلیدی |
|---|---|---|
| `config.py` | خواندن پیکربندی از env | همه مقادیر با پیش‌فرض امن |
| `textutil.py` | نرمال‌سازی فارسی، توکن، استخراج | تبدیل ارقام ۰-۹، ي→ی، ك→ک، حذف اعراب، ZWNJ→فاصله |
| `db.py` | SQLite با قفل thread | جدول‌ها: users، knowledge_docs/chunks، qa_cache، reports، escalations، conversations، settings، audit_log، outbox |
| `kb.py` | چانک‌سازی (۹۰۰ کاراکتر با هم‌پوشانی ۱۵۰) و بازیابی | TF-IDF + cosine؛ حافظه QA با Jaccard + قاعده پوشش کامل |
| `classifier.py` | دسته‌بندی قاعده‌محور | ۱۰ دسته با کلیدواژه‌های چندکلمه‌ای وزن‌دار؛ استخراج مبالغ با واحدهای «هزار/میلیون/میلیارد + تومان/ریال» |
| `llm.py` | دو ارائه‌دهنده پاسخ | Extractive (پیش‌فرض) و OpenAI-compatible با پرامپت grounded و temperature=0.1 |
| `handlers.py` | مغز بازو (~۷۰۰ خط) | دستورها، حالت‌های مکالمه (report_input/report_confirm/report_edit_input/teach_input/answer_esc)، callback query، rate-limit |
| `reports.py` | تجمیع | گروه‌بندی دسته‌ای + جمع مبالغ + نمونه گزارش‌ها |
| `server.py` | HTTP + پنل + زمان‌بند | ThreadingHTTPServer، API با توکن ادمین، ارسال خودکار روزانه/هفتگی (de-dup با settings) |
| `auth.py` | احراز هویت | تطبیق شماره contact بله با لیست مجاز؛ bootstrap مدیر از env |

## ۳. اسکیمای دیتابیس (SQLite)

- `users(id, chat_id UNIQUE, phone, full_name, role, is_active, verified_at, created_at)`
- `knowledge_docs(id, title, source_type, filename, content_hash, created_by, is_active, created_at)`
- `knowledge_chunks(id, doc_id→docs, chunk_index, text)`
- `qa_cache(id, question, answer, created_by, hits, is_active, created_at)` — حافظه پاسخ‌های تأییدشده
- `reports(id, user_id, chat_id, category, title, body, amounts_json, entities_json, status, created_at, updated_at)`
  - status: «ثبت‌شده» / «در حال پیگیری» / «اصلاح‌شده» / «بسته‌شده»
- `escalations(id, user_id, chat_id, question, status, answer, answered_by, answered_at)`
- `conversations(chat_id PK, state, state_data_json, updated_at)` — ماشین وضعیت هر گفت‌وگو
- `settings(key PK, value)` — زمان‌بندی و آستانه‌ها (قابل تغییر از پنل در زمان اجرا)
- `audit_log(id, actor_chat_id, action, details, created_at)`
- `outbox(id, event_type, payload_json, status)` — صف رویدادها برای CRM آینده

> برای مهاجرت به PostgreSQL در آینده فقط `db.py` باید تغییر کند؛ بقیه ماژول‌ها از API همین کلاس استفاده می‌کنند.

## ۴. جریان‌های اصلی

### ۴.۱ پرسش و پاسخ (SOP)
```
سؤال کارمند
  ├─ مطابقت با حافظه QA (Jaccard ≥ QA_SCORE_THRESHOLD)؟ → پاسخ تأییدشده + bump hits
  ├─ بازیابی KB (TF-IDF top-k, بالاترین امتیاز ≥ KB_SCORE_THRESHOLD)؟
  │     → generate با LLM (یا استخراجی) + ذکر منبع
  └─ هیچ‌کدام → ثبت escalation + اطلاع به کارمند («حدس نمی‌زنم»)
        + ارسال سؤال با دکمه «✍️ پاسخ / بستن» به همه مدیران
```
پاسخ مدیر → ذخیره در `qa_cache` **و** ایجاد سند دانش «پاسخ تأییدشده مدیر: ...» → اطلاع‌رسانی به کارمند. **به‌روزرسانی خودکار دانش بدون هیچ اقدام دستی.**

### ۴.۲ ثبت گزارش
```
/report یا «گزارش: ...» → state=report_input
متن → دسته‌بندی + استخراج مبالغ/تاریخ/شماره → پیش‌نویس + دکمه‌ها
  ✅ ثبت نهایی → INSERT reports + audit + event(outbox) «report.created»
  ✏️ اصلاح متن → state=report_edit_input
  ❌ لغو → پاک‌سازی state
پس از ثبت: /myreports → مشاهده / پیگیری(وضعیت) / اصلاح / حذف — فقط مالک یا مدیر
```

### ۴.۳ احراز هویت
```
پیام contact از بله → normalize شماره → جست‌وجو در users با phone
  ├─ موجود → اتصال chat_id + verified_at → پیام خوش‌آمد + منو
  └─ نه → «شماره در لیست مجاز نیست» (بدون افشای هیچ اطلاعاتی)
```

## ۵. API پنل مدیریتی

همه مسیرهای `/api/admin/*` با هدر `X-Admin-Token` یا `Authorization: Bearer <token>` یا `?token=` احراز می‌شوند (`ADMIN_PANEL_TOKEN`).

| متد | مسیر | کار |
|---|---|---|
| GET | `/api/admin/stats` | آمار کلی برای KPI |
| GET/POST | `/api/admin/users` | لیست / افزودن کاربر |
| DELETE | `/api/admin/users/{id}` | حذف کاربر |
| GET/POST | `/api/admin/docs` | لیست / افزودن سند دانش |
| DELETE | `/api/admin/docs/{id}` | حذف سند |
| GET/DELETE | `/api/admin/qa` , `/qa/{id}` | پاسخ‌های تأییدشده |
| GET | `/api/admin/escalations[?status=]` | سؤالات بی‌پاسخ |
| POST | `/api/admin/escalations/{id}/close` | بستن |
| GET | `/api/admin/reports[?category=]` | گزارش‌های کارکنان |
| GET/POST | `/api/admin/settings` | زمان‌بندی و آستانه‌ها |
| POST | `/webhook[/secret]` | آپدیت بله |
| GET | `/health` | سلامت سرویس |

## ۶. آستانه‌ها و تنظیم‌ها

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `KB_SCORE_THRESHOLD` | 0.12 | حداقل شباهت cosine برای پذیرش تکه دانش |
| `QA_SCORE_THRESHOLD` | 0.30 | حداقل Jaccard برای استفاده از پاسخ تأییدشده |
| `KB_TOP_K` | 4 | تعداد تکه‌های ارسالی به موتور پاسخ |
| `DAILY_REPORT_TIME` | 18:00 | ارسال خودکار گزارش روزانه به مدیران |
| `WEEKLY_REPORT_DAY/TIME` | 5 / 18:00 | روز هفتگی (0=دوشنبه…6=یکشنبه) و ساعت |
| `RATE_LIMIT_SECONDS` | 1.0 | ضداسپم ساده به‌ازای هر chat_id |

مقادیر زمان‌بندی/آستانه پس از اجرا از پنل (تب تنظیمات) یا با دستور مدیر قابل تغییرند و در جدول `settings` ذخیره می‌شوند (اولویت با جدول).

## ۷. پردازش متن فارسی — جزئیات

- **نرمال‌سازی:** یکسان‌سازی ي/ك، حذف اعراب (\u064B-\u0652) و تطویل، ZWNJ→فاصله، ارقام فارسی/عربی→انگلیسی، lowercase لاتین.
- **مبالغ:** الگوی «عدد + [هزار|میلیون|میلیارد] + [تومان|ریال]»؛ ریال تقسیم بر ۱۰ به تومان؛ همه مبالغ در گزارش به تومان ذخیره و در تجمیع جمع می‌شوند. فرمت خروجی: میلیارد/میلیون با جداکننده.
- **دسته‌بندی:** امتیاز = تعداد وقوع × وزن (عبارت چندکلمه‌ای ×۲)؛ دسته با بیشترین امتیاز؛ نبود امتیاز → «سایر».
- **تکه‌سازی دانش:** پاراگراف‌ها تا ۹۰۰ کاراکتر + هم‌پوشانی ۱۵۰ کاراکتری برای حفظ زمینه مرزی.

## ۸. امنیت

1. **Least-privilege API:** هر درخواست پنل توکن می‌خواهد؛ مسیر وب‌هوک با secret قابل پیش‌بینی نیست.
2. **ایزوله‌سازی داده:** گزارش‌ها با `user_id` چک می‌شوند در همه کوئری‌های callback.
3. **بدون افشای اطلاعات:** پیام رد احراز هویت جزئیات نمی‌دهد؛ ارورهای بله فقط لاگ سرور می‌شوند.
4. **Audit trail:** کاربران اضافه‌شده، اسناد، گزارش‌ها، پاسخ‌ها همگی با actor ثبت می‌شوند.
5. **LLM اختیاری:** در حالت استخراجی هیچ داده‌ای از سرور خارج نمی‌شود؛ در حالت LLM فقط تکه‌های مرتبط دانش به API ارسال می‌شود (کلید در env، هرگز در کد).

## ۹. اشکال‌زدایی (Troubleshooting)

| نشانه | علت/راه‌حل |
|---|---|
| `⛔ BALE_BOT_TOKEN تنظیم نشده` | `.env` ساخته نشده یا نام متغیر غلط |
| بازو پیام نمی‌دهد در polling | قبلاً `setWebhook` تنظیم شده → `deleteWebhook` بزنید یا حالت webhook را اجرا کنید |
| `401` از پنل | توکن پنل اشتباه است یا `ADMIN_PANEL_TOKEN` خالی است |
| پاسخ «در دستورالعمل‌ها نیست» همیشه | آستانه را کم کنید (`KB_SCORE_THRESHOLD`) یا دانش آموزش دهید (`/teach`) |
| گزارش خودکار نیامده | ساعت سرور را چک کنید؛ dedup روزانه با `settings.last_daily_sent` است |
| فایل PDF خوانده نشد | `pip install pypdf` |

## ۱۰. نقشه راه پیشنهادی نسخه‌های بعد

1. **فاز ۲ — اتصال CRM/حسابداری:** مصرف‌کننده webhook رویدادها یا واردکننده مستقیم DB.
2. **فاز ۳ — داشبورد نموداری** در پنل (روند گزارش‌ها به‌تفکیک دسته).
3. **فاز ۴ — جست‌وجوی معنایی:** جایگزینی TF-IDF با embedding محلی (مثلاً مدل‌های چندزبانه سبک) بدون تغییر interface `kb.retrieve`.
4. **فاز ۵ — چندمستأجری (multi-company):** افزودن `company_id` به جداول و توکن per-company.
