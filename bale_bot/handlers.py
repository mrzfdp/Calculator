# -*- coding: utf-8 -*-
"""مسیریاب پیام‌ها و ماشین وضعیت مکالمه بازو."""
import json
import time
import urllib.request

from .bale_client import contact_keyboard, esc, inline_keyboard, reply_keyboard, REMOVE_KEYBOARD
from .classifier import classify, extract_key_info
from .kb import KnowledgeBase
from .llm import get_provider
from .reports import daily_report, weekly_report
from .textutil import normalize_phone

HELP_EMPLOYEE = (
    "🤖 <b>دستیار هوشمند سازمانی</b>\n\n"
    "▸ هر سؤال خود را همین‌جا بنویسید تا بر اساس دستورالعمل‌های شرکت پاسخ بدهم.\n"
    "▸ برای ثبت گزارش کاری: دستور <code>/report</code> را بزنید یا متن را با «گزارش:» شروع کنید.\n"
    "▸ گزارش‌های من: <code>/myreports</code>\n"
    "▸ لغو حالت جاری: <code>/cancel</code>\n\n"
    "🔒 گزارش‌های شما فقط برای خودتان و مدیران قابل مشاهده است."
)

HELP_ADMIN = (
    "🤖 <b>دستیار هوشمند سازمانی — پنل مدیر</b>\n\n"
    "▸ سؤال: هر متن آزاد\n"
    "▸ آموزش دانش: <code>/teach</code> یا شروع متن با «آموزش:» یا ارسال فایل متنی\n"
    "▸ سؤالات بی‌پاسخ: <code>/pending</code>\n"
    "▸ گزارش تجمیعی: <code>/daily</code> و <code>/weekly</code>\n"
    "▸ کاربران: <code>/users</code> — افزودن: <code>/adduser &lt;chat_id&gt; &lt;phone&gt; &lt;نام&gt;</code>\n"
    "▸ وضعیت دانش: <code>/kb</code> — آمار: <code>/stats</code>\n"
    "▸ گزارش من: <code>/myreports</code>\n"
    "▸ لغو حالت جاری: <code>/cancel</code>"
)


class BotHandler:
    def __init__(self, db, client, config, auth):
        self.db = db
        self.client = client
        self.config = config
        self.auth = auth
        self.kb = KnowledgeBase(db)
        self.llm = get_provider(config)
        self._last_seen = {}

    # ---------- ابزار ----------
    def _send(self, chat_id, text, reply_markup=None):
        try:
            return self.client.send_message(chat_id, text, reply_markup=reply_markup)
        except Exception as e:  # خطای شبکه بله نباید بازو را متوقف کند
            print(f"[handler] send_message failed: {e}")
            return None

    def _main_menu(self, user):
        if self.auth.is_admin(user):
            return reply_keyboard([["📊 گزارش تجمیعی", "❓ سؤالات بی‌پاسخ"], ["📝 گزارش من", "ℹ️ راهنما"]])
        return reply_keyboard([["📝 ثبت گزارش", "📁 گزارش‌های من"], ["ℹ️ راهنما"]])

    def _emit_event(self, event_type, payload):
        """ثبت رویداد در اوت‌باکس و ارسال اختیاری به وب‌هوک CRM/حسابداری (فاز آینده)."""
        oid = self.db.outbox_add(event_type, payload)
        url = self.config.crm_webhook_url
        if not url:
            return
        try:
            req = urllib.request.Request(
                url, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                headers={"Content-Type": "application/json", "X-Webhook-Token": self.config.crm_webhook_token},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                if 200 <= resp.status < 300:
                    self.db.outbox_mark(oid, "sent")
        except Exception as e:
            print(f"[handler] CRM webhook failed: {e}")

    def _rate_limited(self, chat_id):
        now = time.time()
        last = self._last_seen.get(chat_id, 0)
        if now - last < self.config.rate_limit_seconds:
            return True
        self._last_seen[chat_id] = now
        return False

    # ---------- نقطه ورود ----------
    def handle_update(self, update):
        if not isinstance(update, dict):
            return
        if "callback_query" in update:
            self.handle_callback(update["callback_query"])
        elif "message" in update:
            self.handle_message(update["message"])

    def handle_message(self, message):
        chat = message.get("chat") or {}
        chat_id = chat.get("id")
        if chat_id is None:
            return
        if self._rate_limited(chat_id):
            return

        # ۱) پیام تماس (ارسال شماره موبایل)
        if "contact" in message:
            contact = message["contact"]
            user = self.auth.verify_by_contact(chat_id, contact.get("phone_number", ""), contact.get("first_name", ""))
            if user:
                self.db.audit(chat_id, "verified", f"phone={user.get('phone')}")
                self._send(chat_id, f"✅ احراز هویت انجام شد. خوش آمدید، <b>{esc(user.get('full_name'))}</b>!\n\n" + (HELP_ADMIN if self.auth.is_admin(user) else HELP_EMPLOYEE),
                           reply_markup=self._main_menu(user))
            else:
                self._send(chat_id, "⛔ این شماره موبایل در لیست کاربران مجاز شرکت نیست. لطفاً با مدیر سیستم تماس بگیرید.")
            return

        # ۲) فایل
        if "document" in message:
            self.handle_document(message)
            return

        text = (message.get("text") or "").strip()
        if not text:
            return

        # ۳) احراز هویت
        user = self.auth.get_authorized_user(chat_id)
        if not user:
            self._send(chat_id,
                       "🔐 برای استفاده از بازوی سازمانی باید شماره موبایل تأییدشده شرکت را ارسال کنید.\nروی دکمه زیر بزنید:",
                       reply_markup=contact_keyboard())
            return

        # ۴) وضعیت‌های مکالمه (چندمرحله‌ای)
        conv = self.db.get_conversation(chat_id)
        state, data = conv["state"], conv["data"]
        if state == "report_input":
            self._draft_report(chat_id, user, text)
            return
        if state == "report_edit_input":
            self._draft_report(chat_id, user, text, edit_report_id=data.get("report_id"))
            return
        if state == "teach_input":
            self._teach_from_text(chat_id, user, text)
            return
        if state == "answer_esc":
            self._answer_escalation(chat_id, user, text, data.get("esc_id"))
            return

        # ۵) دستورها و پیشوندها
        if text.startswith("/"):
            self.handle_command(chat_id, user, text)
            return
        if text.startswith("گزارش:") or text.startswith("گزارش :"):
            self._draft_report(chat_id, user, text.split(":", 1)[1].strip())
            return
        if text.startswith("آموزش:") or text.startswith("آموزش :"):
            if not self.auth.is_admin(user):
                self._send(chat_id, "⛔ فقط مدیر می‌تواند دانش سازمانی را به‌روزرسانی کند.")
                return
            self._teach_from_text(chat_id, user, text.split(":", 1)[1].strip())
            return
        if text.startswith("سؤال:") or text.startswith("سوال:"):
            self.ask_question(chat_id, user, text.split(":", 1)[1].strip())
            return

        # ۶) دکمه‌های منوی اصلی
        if text == "📝 ثبت گزارش":
            self.db.set_conversation(chat_id, "report_input")
            self._send(chat_id, "📝 متن گزارش کاری خود را بنویسید (زبان طبیعی، بدون فرم):")
            return
        if text == "📁 گزارش‌های من" or text == "📝 گزارش من":
            self.show_my_reports(chat_id, user)
            return
        if text == "ℹ️ راهنما":
            self._send(chat_id, HELP_ADMIN if self.auth.is_admin(user) else HELP_EMPLOYEE, reply_markup=self._main_menu(user))
            return
        if text == "📊 گزارش تجمیعی" and self.auth.is_admin(user):
            self._send(chat_id, daily_report(self.db))
            return
        if text == "❓ سؤالات بی‌پاسخ" and self.auth.is_admin(user):
            self.show_pending(chat_id)
            return

        # ۷) متن آزاد = سؤال از دستیار SOP
        self.ask_question(chat_id, user, text)

    # ---------- دستورها ----------
    def handle_command(self, chat_id, user, text):
        parts = text.split(None, 1)
        cmd = parts[0].split("@")[0].lower()
        arg = parts[1].strip() if len(parts) > 1 else ""
        is_admin = self.auth.is_admin(user)

        if cmd in ("/start", "/help"):
            self._send(chat_id, HELP_ADMIN if is_admin else HELP_EMPLOYEE, reply_markup=self._main_menu(user))
        elif cmd == "/cancel":
            self.db.clear_conversation(chat_id)
            self._send(chat_id, "↩️ حالت جاری لغو شد.")
        elif cmd == "/report":
            self.db.set_conversation(chat_id, "report_input")
            self._send(chat_id, "📝 متن گزارش کاری خود را بنویسید:")
        elif cmd == "/myreports":
            self.show_my_reports(chat_id, user)
        elif cmd == "/ask":
            if arg:
                self.ask_question(chat_id, user, arg)
            else:
                self._send(chat_id, "سؤال خود را بعد از دستور بنویسید؛ مثلاً: <code>/ask مرخصی چگونه ثبت می‌شود؟</code>")
        elif cmd == "/teach":
            if not is_admin:
                self._send(chat_id, "⛔ فقط مدیر می‌تواند دانش سازمانی را به‌روزرسانی کند.")
                return
            self.db.set_conversation(chat_id, "teach_input")
            self._send(chat_id, "🎓 متن آموزشی را بفرستید.\nخط اول = عنوان سند، بقیه = متن دستورالعمل.\nیا یک فایل متنی (.txt/.md) ارسال کنید.\nبرای لغو: <code>/cancel</code>")
        elif cmd == "/pending":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            self.show_pending(chat_id)
        elif cmd == "/daily":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            self._send(chat_id, daily_report(self.db))
        elif cmd == "/weekly":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            self._send(chat_id, weekly_report(self.db))
        elif cmd == "/users":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            users = self.db.list_users()
            lines = ["👥 <b>کاربران مجاز</b>:"]
            for u in users:
                role = "مدیر" if u.get("role") == "admin" else "کارمند"
                lines.append(f"• {esc(u.get('full_name') or '—')} — {esc(u.get('phone') or '—')} — {role} — chat_id: <code>{u.get('chat_id')}</code>")
            lines.append("\nافزودن کاربر: <code>/adduser &lt;chat_id&gt; &lt;phone&gt; &lt;نام&gt;</code>")
            self._send(chat_id, "\n".join(lines))
        elif cmd == "/adduser":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            p = arg.split()
            if len(p) < 3:
                self._send(chat_id, "فرمت درست: <code>/adduser &lt;chat_id&gt; &lt;شماره موبایل&gt; &lt;نام و نام خانوادگی&gt;</code>")
                return
            try:
                new_chat_id = int(p[0])
            except ValueError:
                self._send(chat_id, "chat_id باید عدد باشد.")
                return
            phone = normalize_phone(p[1])
            name = " ".join(p[2:])
            self.db.upsert_user(chat_id=new_chat_id, phone=phone, full_name=name, role="employee", verified=False)
            self.db.audit(chat_id, "add_user", f"chat_id={new_chat_id} phone={phone} name={name}")
            self._send(chat_id, f"✅ کاربر «{esc(name)}» با شماره {esc(phone)} اضافه شد. او باید یک‌بار شماره‌اش را از طریق دکمه «ارسال شماره موبایل» تأیید کند.")
        elif cmd == "/kb":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            stats = self.db.kb_stats()
            docs = self.db.list_documents()
            lines = [f"📚 <b>پایگاه دانش:</b> {stats['documents']} سند، {stats['chunks']} تکه، {stats['qa_cache']} پاسخ تأییدشده", ""]
            for d in docs[:20]:
                lines.append(f"• {esc(d['title'])} ({d.get('chunk_count', 0)} تکه)")
            self._send(chat_id, "\n".join(lines))
        elif cmd == "/stats":
            if not is_admin:
                self._send(chat_id, "⛔ این دستور مخصوص مدیر است.")
                return
            users = self.db.list_users()
            reports = self.db.list_reports(limit=10000)
            esc_open = len(self.db.list_escalations(status="open"))
            self._send(chat_id,
                       f"📈 <b>آمار سیستم</b>\n👥 کاربران: {len(users)}\n"
                       f"📝 گزارش‌ها: {len(reports)}\n❓ سؤالات بی‌پاسخ باز: {esc_open}\n"
                       f"🤖 موتور پاسخ: {'مدل زبانی' if self.config.llm_enabled else 'استخراجی (بدون LLM)'}")
        else:
            self._send(chat_id, "دستور شناخته نشد. برای راهنما <code>/help</code> را بزنید.")

    # ---------- دستیار SOP ----------
    def ask_question(self, chat_id, user, question):
        if not question:
            return
        # الف) پاسخ تأییدشده قبلی مدیر؟
        approved = self.kb.find_approved_answer(question, threshold=self.config.qa_score_threshold)
        if approved:
            self.db.bump_qa_hit(approved["qa"]["id"])
            self._send(chat_id, f"✅ <b>پاسخ تأییدشده مدیر:</b>\n\n{esc(approved['qa']['answer'])}")
            return
        # ب) جست‌وجو در پایگاه دانش
        contexts = self.kb.retrieve(question, top_k=self.config.kb_top_k)
        if contexts and contexts[0]["score"] >= self.config.kb_score_threshold:
            try:
                answer = self.llm.generate(question, contexts)
            except Exception as e:
                print(f"[handler] LLM failed, fallback extractive: {e}")
                from .llm import ExtractiveProvider
                answer = ExtractiveProvider().generate(question, contexts)
            sources = "، ".join(sorted({c["doc_title"] for c in contexts}))
            self._send(chat_id, f"{esc(answer)}\n\n📎 منبع: {esc(sources)}")
            return
        # ج) پاسخ نیست -> ارجاع به مدیر (بدون حدس)
        esc_id = self.db.add_escalation(user.get("id"), chat_id, question)
        self.db.audit(chat_id, "escalation_created", f"esc_id={esc_id}")
        self._send(chat_id, "🤔 در دستورالعمل‌های فعلی پاسخ این سؤال پیدا نشد و حدس نمی‌زنم.\nسؤال شما برای مدیر ارسال شد؛ به‌محض پاسخ، همین‌جا اطلاع‌رسانی می‌کنم.")
        kb = inline_keyboard([[("✍️ پاسخ", f"esc:answer:{esc_id}"), ("بستن", f"esc:close:{esc_id}")]])
        for admin in self.auth.admins():
            self._send(admin["chat_id"],
                       f"❓ <b>سؤال بی‌پاسخ #{esc_id}</b> از {esc(user.get('full_name') or chat_id)}:\n\n{esc(question)}",
                       reply_markup=kb)

    # ---------- گزارش کارکنان ----------
    def _draft_report(self, chat_id, user, body, edit_report_id=None):
        if not body:
            self._send(chat_id, "متن گزارش خالی است؛ دوباره بنویسید.")
            return
        category, _scores = classify(body)
        info = extract_key_info(body)
        title = info["summary"][:80]
        draft = {"body": body, "category": category, "title": title,
                 "amounts": info["amounts"], "entities": info, "edit_report_id": edit_report_id}
        self.db.set_conversation(chat_id, "report_confirm", draft)
        amounts_txt = ""
        if info["amounts"]:
            total = sum(a["value_toman"] for a in info["amounts"])
            amounts_txt = f"\n💰 مبالغ استخراج‌شده: {total:,} تومان"
        kb = inline_keyboard([[("✅ ثبت نهایی", "rpt:confirm"), ("✏️ اصلاح متن", "rpt:edit")],
                              [("❌ لغو", "rpt:cancel")]])
        self._send(chat_id,
                   f"📝 <b>پیش‌نویس گزارش</b>\n🏷 دسته: <b>{esc(category)}</b>{amounts_txt}\n\n{esc(body[:600])}\n\nدر صورت تأیید، «ثبت نهایی» را بزنید.",
                   reply_markup=kb)

    def _save_report(self, chat_id, user, draft):
        report_id = self.db.add_report(
            user_id=user.get("id"), chat_id=chat_id, category=draft["category"],
            title=draft["title"], body=draft["body"], amounts=draft["amounts"], entities=draft["entities"],
        )
        self.db.clear_conversation(chat_id)
        self.db.audit(chat_id, "report_created", f"report_id={report_id} category={draft['category']}")
        self._emit_event("report.created", {"report_id": report_id, "chat_id": chat_id, "category": draft["category"]})
        self._send(chat_id, f"✅ گزارش شما با شماره <b>#{report_id}</b> در دسته «{esc(draft['category'])}» ثبت شد.\nپیگیری و اصلاح از طریق <code>/myreports</code> امکان‌پذیر است.")

    def show_my_reports(self, chat_id, user):
        reports = self.db.list_reports(user_id=user.get("id"), limit=10)
        if not reports:
            self._send(chat_id, "📭 هنوز گزارشی ثبت نکرده‌اید. برای ثبت: <code>/report</code>")
            return
        lines = ["📁 <b>گزارش‌های من:</b>"]
        rows = []
        for r in reports:
            lines.append(f"• #{r['id']} — {esc(r['category'])} — {esc(r['title'][:50])} — <i>{esc(r['status'])}</i>")
            rows.append([(f"مشاهده #{r['id']}", f"rep:view:{r['id']}"), (f"اصلاح #{r['id']}", f"rep:edit:{r['id']}")])
            rows.append([(f"پیگیری #{r['id']}", f"rep:follow:{r['id']}"), (f"حذف #{r['id']}", f"rep:del:{r['id']}")])
        self._send(chat_id, "\n".join(lines), reply_markup=inline_keyboard(rows))

    # ---------- آموزش دانش ----------
    def _teach_from_text(self, chat_id, user, text):
        if not text:
            self._send(chat_id, "متن خالی است.")
            return
        lines = text.split("\n", 1)
        title = lines[0].strip()[:120] or "سند بدون عنوان"
        body = lines[1].strip() if len(lines) > 1 else text
        try:
            doc_id = self.kb.add_document(title=title, text=body, created_by=user.get("id"), source_type="text")
        except ValueError as e:
            self._send(chat_id, f"⛔ {esc(str(e))}")
            return
        self.db.clear_conversation(chat_id)
        self.db.audit(chat_id, "kb_added", f"doc_id={doc_id} title={title}")
        self._send(chat_id, f"✅ سند «{esc(title)}» به پایگاه دانش اضافه شد (#{doc_id}). از این پس دستیار بر اساس آن پاسخ می‌دهد.")

    def handle_document(self, message):
        chat_id = (message.get("chat") or {}).get("id")
        user = self.auth.get_authorized_user(chat_id) if chat_id else None
        if not user:
            self._send(chat_id, "🔐 ابتدا باید احراز هویت شوید.")
            return
        if not self.auth.is_admin(user):
            self._send(chat_id, "⛔ فقط مدیر می‌تواند فایل آموزشی بارگذاری کند.")
            return
        doc = message.get("document") or {}
        file_id, filename = doc.get("file_id"), doc.get("file_name") or "file"
        try:
            file_info = self.client.get_file(file_id)
            raw = self.client.download_file(file_info["result"]["file_path"])
        except Exception as e:
            self._send(chat_id, f"⛔ دانلود فایل ناموفق بود: {esc(str(e)[:200])}")
            return
        text = self._extract_text_from_file(raw, filename)
        if text is None:
            self._send(chat_id, "⛔ فرمت فایل پشتیبانی نمی‌شود. فایل متنی (.txt/.md) بفرستید یا متن را مستقیم بنویسید.")
            return
        try:
            doc_id = self.kb.add_document(title=filename, text=text, created_by=user.get("id"),
                                          source_type="file", filename=filename)
        except ValueError as e:
            self._send(chat_id, f"⛔ {esc(str(e))}")
            return
        self.db.clear_conversation(chat_id)
        self.db.audit(chat_id, "kb_file_added", f"doc_id={doc_id} filename={filename}")
        self._send(chat_id, f"✅ فایل «{esc(filename)}» خوانده و به پایگاه دانش اضافه شد (#{doc_id}).")

    @staticmethod
    def _extract_text_from_file(raw: bytes, filename: str):
        lower = filename.lower()
        if lower.endswith((".txt", ".md", ".csv", ".log")):
            for enc in ("utf-8", "utf-8-sig", "cp1256"):
                try:
                    return raw.decode(enc)
                except UnicodeDecodeError:
                    continue
            return raw.decode("utf-8", errors="ignore")
        if lower.endswith(".pdf"):
            try:
                from pypdf import PdfReader  # اختیاری
            except ImportError:
                try:
                    from PyPDF2 import PdfReader  # noqa
                except ImportError:
                    return None
            import io
            reader = PdfReader(io.BytesIO(raw))
            return "\n".join((p.extract_text() or "") for p in reader.pages)
        return None

    # ---------- سؤالات بی‌پاسخ ----------
    def show_pending(self, chat_id):
        items = self.db.list_escalations(status="open")
        if not items:
            self._send(chat_id, "✅ سؤال بی‌پاسخی وجود ندارد.")
            return
        lines = [f"❓ <b>سؤالات بی‌پاسخ ({len(items)}):</b>"]
        rows = []
        for e in items[:10]:
            lines.append(f"• #{e['id']} — {esc(e['question'][:80])}")
            rows.append([(f"پاسخ #{e['id']}", f"esc:answer:{e['id']}"), (f"بستن #{e['id']}", f"esc:close:{e['id']}")])
        self._send(chat_id, "\n".join(lines), reply_markup=inline_keyboard(rows))

    def _answer_escalation(self, chat_id, user, answer, esc_id):
        if not esc_id or not answer:
            self._send(chat_id, "پاسخ خالی است.")
            return
        esc_row = self.db.get_escalation(esc_id)
        if not esc_row:
            self._send(chat_id, "این سؤال پیدا نشد.")
            return
        self.db.answer_escalation(esc_id, answer, user.get("id"))
        # به‌روزرسانی خودکار دانش: پاسخ تأییدشده هم در حافظه QA و هم در KB ذخیره می‌شود
        self.db.add_qa(esc_row["question"], answer, created_by=user.get("id"))
        try:
            self.kb.add_document(
                title=f"پاسخ تأییدشده مدیر: {esc_row['question'][:60]}",
                text=f"سؤال: {esc_row['question']}\nپاسخ: {answer}",
                created_by=user.get("id"), source_type="text",
            )
        except ValueError:
            pass
        self.db.clear_conversation(chat_id)
        self.db.audit(chat_id, "escalation_answered", f"esc_id={esc_id}")
        self._emit_event("escalation.answered", {"esc_id": esc_id, "chat_id": esc_row["chat_id"]})
        self._send(esc_row["chat_id"], f"💬 <b>پاسخ مدیر به سؤال شما:</b>\n\n{esc(answer)}")
        self._send(chat_id, f"✅ پاسخ سؤال #{esc_id} ارسال شد و به‌صورت خودکار به دانش سازمانی اضافه شد؛ در سؤالات مشابه آینده استفاده می‌شود.")

    # ---------- دکمه‌ها (Callback) ----------
    def handle_callback(self, query):
        qid = query.get("id")
        data = query.get("data") or ""
        msg = query.get("message") or {}
        chat_id = (msg.get("chat") or {}).get("id")
        user = self.auth.get_authorized_user(chat_id) if chat_id else None
        if not user:
            self._answer_cb(qid, "ابتدا احراز هویت شوید.")
            return
        conv = self.db.get_conversation(chat_id)
        state, draft = conv["state"], conv["data"]

        if data == "rpt:confirm":
            if state == "report_confirm":
                edit_id = draft.get("edit_report_id")
                if edit_id:
                    self.db.update_report(edit_id, category=draft["category"], title=draft["title"],
                                          body=draft["body"], status="اصلاح‌شده",
                                          amounts_json=json.dumps(draft["amounts"], ensure_ascii=False),
                                          entities_json=json.dumps(draft["entities"], ensure_ascii=False))
                    self.db.clear_conversation(chat_id)
                    self._send(chat_id, f"✅ گزارش #{edit_id} اصلاح و ذخیره شد.")
                else:
                    self._save_report(chat_id, user, draft)
            self._answer_cb(qid, "انجام شد.")
            return
        if data == "rpt:edit":
            if state == "report_confirm":
                self.db.set_conversation(chat_id, "report_edit_input", {"report_id": draft.get("edit_report_id")})
                self._send(chat_id, "✏️ متن اصلاح‌شده گزارش را بفرستید:")
            self._answer_cb(qid)
            return
        if data == "rpt:cancel":
            self.db.clear_conversation(chat_id)
            self._send(chat_id, "↩️ پیش‌نویس گزارش لغو شد.")
            self._answer_cb(qid)
            return
        if data.startswith("rep:"):
            self._handle_report_callback(qid, chat_id, user, data)
            return
        if data.startswith("esc:"):
            if not self.auth.is_admin(user):
                self._answer_cb(qid, "فقط مدیر")
                return
            parts = data.split(":")
            if len(parts) == 3 and parts[1] == "answer":
                esc_id = int(parts[2])
                self.db.set_conversation(chat_id, "answer_esc", {"esc_id": esc_id})
                self._send(chat_id, f"✍️ پاسخ سؤال #{esc_id} را بنویسید (پس از ارسال، خودکار به دانش سازمانی اضافه می‌شود):")
            elif len(parts) == 3 and parts[1] == "close":
                self.db.close_escalation(int(parts[2]))
                self._send(chat_id, f"سؤال #{parts[2]} بسته شد.")
            self._answer_cb(qid)
            return
        self._answer_cb(qid)

    def _handle_report_callback(self, qid, chat_id, user, data):
        parts = data.split(":")
        if len(parts) != 3:
            self._answer_cb(qid)
            return
        action, report_id = parts[1], int(parts[2])
        report = self.db.get_report(report_id)
        if not report:
            self._answer_cb(qid, "گزارش پیدا نشد.")
            return
        # محرمانگی: کارمند فقط گزارش خودش را می‌بیند؛ مدیر همه را
        if not self.auth.is_admin(user) and report.get("user_id") != user.get("id"):
            self._answer_cb(qid, "دسترسی ندارید.")
            return
        if action == "view":
            amounts = ""
            try:
                total = sum(a.get("value_toman", 0) for a in json.loads(report.get("amounts_json") or "[]"))
                if total:
                    amounts = f"\n💰 مجموع مبالغ: {total:,} تومان"
            except (json.JSONDecodeError, TypeError):
                pass
            self._send(chat_id, f"📄 <b>گزارش #{report_id}</b>\n🏷 {esc(report['category'])} — {esc(report['status'])}{amounts}\n\n{esc(report['body'])}")
        elif action == "edit":
            self.db.set_conversation(chat_id, "report_edit_input", {"report_id": report_id})
            self._send(chat_id, f"✏️ متن جدید گزارش #{report_id} را بفرستید:")
        elif action == "follow":
            self.db.update_report(report_id, status="در حال پیگیری")
            self._send(chat_id, f"🔎 وضعیت گزارش #{report_id} به «در حال پیگیری» تغییر کرد.")
        elif action == "del":
            self.db.delete_report(report_id)
            self._send(chat_id, f"🗑 گزارش #{report_id} حذف شد.")
        self._answer_cb(qid)

    def _answer_cb(self, qid, text=""):
        try:
            self.client.answer_callback_query(qid, text)
        except Exception:
            pass
