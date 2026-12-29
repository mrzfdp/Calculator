# -*- coding: utf-8 -*-
"""تست‌های هسته بازو: پردازش متن، دسته‌بندی، KB، احراز هویت، مکالمه."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from bale_bot import textutil, classifier, kb, auth, db as dbmod, config
from bale_bot.bale_client import esc, inline_keyboard


class FakeClient:
    """کلاینت بله جعلی برای تست — پیام‌ها را ضبط می‌کند."""
    def __init__(self):
        self.sent = []
        self.answered = []
    def send_message(self, chat_id, text, reply_markup=None, parse_mode="HTML"):
        self.sent.append({"chat_id": chat_id, "text": text})
        return {"ok": True}
    def answer_callback_query(self, qid, text="", show_alert=False):
        self.answered.append({"id": qid, "text": text})


class TestTextUtil(unittest.TestCase):
    def test_to_en_digits(self):
        self.assertEqual(textutil.to_en_digits("۱۲۳۴۵"), "12345")
        self.assertEqual(textutil.to_en_digits("٤٥٦"), "456")

    def test_normalize_fa(self):
        self.assertEqual(textutil.normalize_fa("می‌کنیم"), "می کنیم")
        self.assertIn("یک", textutil.normalize_fa("یك"))
        # اعراب حذف شود
        self.assertEqual(textutil.normalize_fa("کتابَ"), "کتاب")

    def test_extract_amounts(self):
        res = textutil.extract_amounts("مبلغ ۵ میلیون تومان و ۲۰۰ هزار ریال پرداخت شد")
        self.assertTrue(res)
        # ۵ میلیون تومان = ۵۰۰۰۰۰۰
        self.assertIn(5_000_000, [a["value_toman"] for a in res])

    def test_extract_dates(self):
        self.assertEqual(textutil.extract_dates("گزارش مربوط به 1403/01/15 است"), ["1403/01/15"])

    def test_extract_phones(self):
        self.assertEqual(textutil.extract_phones("تماس: 09123456789"), ["09123456789"])

    def test_normalize_phone(self):
        self.assertEqual(textutil.normalize_phone("+989123456789"), "09123456789")
        self.assertEqual(textutil.normalize_phone("۰۹۱۲۳۴۵۶۷۸۹"), "09123456789")


class TestClassifier(unittest.TestCase):
    def test_classify_categories(self):
        self.assertEqual(classifier.classify("گزارش فروش ماهانه به مشتری ارسال شد")[0], "فروش")
        self.assertEqual(classifier.classify("موجودی نقد و چک‌های بانکی بررسی شد")[0], "نقدینگی")
        self.assertEqual(classifier.classify("پروژه تحویل کارفرما با تأخیر مواجه شد")[0], "پروژه‌ها")
        self.assertEqual(classifier.classify("حقوق کارکنان پرداخت شد")[0], "پرداخت‌ها")
        self.assertEqual(classifier.classify("طلب مشتری وصول گردید")[0], "دریافت‌ها")

    def test_classify_fallback(self):
        self.assertEqual(classifier.classify("سلام و احوالپرسی روزگار")[0], "سایر")

    def test_extract_key_info(self):
        info = classifier.extract_key_info("خرید ۳ میلیون تومان تجهیزات در 1403/02/01")
        self.assertTrue(info["amounts"])
        self.assertEqual(info["dates"], ["1403/02/01"])


class TestKnowledgeBase(unittest.TestCase):
    def setUp(self):
        self.db = dbmod.Database(":memory:")
        self.kb = kb.KnowledgeBase(self.db)

    def test_add_and_retrieve(self):
        self.kb.add_document("مرخصی", "درخواست مرخصی باید ۳ روز قبل ثبت شود و توسط مدیر واحد تأیید گردد. مرخصی استحقاقی سالانه ۲۶ روز است.")
        self.kb.add_document("خرید", "خریدهای بالای ۱۰۰ میلیون تومان نیاز به تأیید مدیرعامل دارد.")
        res = self.kb.retrieve("مرخصی چطور ثبت می‌شود")
        self.assertTrue(res)
        self.assertIn("مرخصی", res[0]["text"])
        self.assertGreater(res[0]["score"], 0)

    def test_retrieve_empty(self):
        self.assertEqual(self.kb.retrieve("سؤال نامرتبط کاملاً"), [])

    def test_qa_memory_jaccard(self):
        self.db.add_qa("مرخصی چند روز است", "مرخصی استحقاقی ۲۶ روز سالانه است.")
        found = self.kb.find_approved_answer("مرخصی چند روزه است", threshold=0.30)
        self.assertIsNotNone(found)
        found2 = self.kb.find_approved_answer("هوا چطوره", threshold=0.30)
        self.assertIsNone(found2)


class TestAuth(unittest.TestCase):
    def setUp(self):
        self.db = dbmod.Database(":memory:")
        self.auth = auth.AuthService(self.db)
        # ثبت کاربر مجاز با شماره
        self.db.upsert_user(chat_id=999, phone="09123456789", full_name="کارمند آزمایشی", role="employee", verified=False)

    def test_verify_by_contact(self):
        u = self.auth.verify_by_contact(555, "۰۹۱۲۳۴۵۶۷۸۹", "کارمند")
        self.assertIsNotNone(u)
        self.assertEqual(u["chat_id"], 555)
        self.assertTrue(u["verified_at"])

    def test_reject_unknown_phone(self):
        self.assertIsNone(self.auth.verify_by_contact(777, "09876543210", "غریبه"))

    def test_bootstrap_admin(self):
        cfg = config.Config(bootstrap_admin_chat_id=111, bootstrap_admin_phone="09000000000", bootstrap_admin_name="مدیر")
        self.assertTrue(self.auth.bootstrap(cfg))
        admin = self.auth.get_authorized_user(111)
        self.assertIsNotNone(admin)
        self.assertTrue(self.auth.is_admin(admin))


class TestBotFlow(unittest.TestCase):
    def setUp(self):
        self.db = dbmod.Database(":memory:")
        self.client = FakeClient()
        cfg = config.Config(bootstrap_admin_chat_id=1, bootstrap_admin_phone="09000000000", bootstrap_admin_name="مدیر")
        cfg.rate_limit_seconds = 0  # غیرفعال‌سازی محدودیت نرخ در تست
        self.auth = auth.AuthService(self.db)
        self.auth.bootstrap(cfg)
        from bale_bot.handlers import BotHandler
        self.handler = BotHandler(self.db, self.client, cfg, self.auth)

    def _msg(self, chat_id, text=None, contact=None, document=None):
        msg = {"chat": {"id": chat_id}}
        if text is not None:
            msg["text"] = text
        if contact is not None:
            msg["contact"] = contact
        if document is not None:
            msg["document"] = document
        return msg

    def test_unauthorized_needs_contact(self):
        self.handler.handle_message(self._msg(42, "سلام"))
        self.assertIn("شماره موبایل", self.client.sent[-1]["text"])

    def test_authorized_can_ask(self):
        self.handler.handle_update({"message": self._msg(1, None, contact={"phone_number": "09000000000", "first_name": "مدیر"})})
        self.client.sent.clear()
        # سؤالی که پاسخ ندارد -> ارجاع به مدیر
        self.handler.handle_message(self._msg(1, "چطور سیستم احراز هویت دو مرحله‌ای فعال شود؟"))
        self.assertTrue(any("برای مدیر ارسال شد" in s["text"] for s in self.client.sent))

    def test_teach_and_remember(self):
        self.handler.handle_update({"message": self._msg(1, None, contact={"phone_number": "09000000000", "first_name": "مدیر"})})
        self.client.sent.clear()
        self.handler.handle_message(self._msg(1, "آموزش: قوانین مرخصی\nمرخصی سالانه ۳۰ روز است و باید از طریق پنل درخواست شود."))
        self.assertTrue(any("به پایگاه دانش اضافه شد" in s["text"] for s in self.client.sent))
        self.client.sent.clear()
        # حالا کارمند همین را می‌پرسد -> پاسخ مستند بدون حدس
        self.db.upsert_user(chat_id=2, phone="09111111111", full_name="کارمند", role="employee", verified=True)
        self.handler.handle_message(self._msg(2, "مرخصی سالانه چند روز است؟"))
        self.assertTrue(any("۳۰ روز" in s["text"] or "پایگاه دانش" in s["text"] for s in self.client.sent))

    def test_report_flow(self):
        self.handler.handle_update({"message": self._msg(2, None, contact={"phone_number": "09111111111", "first_name": "کارمند"})})
        self.db.upsert_user(chat_id=2, phone="09111111111", full_name="کارمند", role="employee", verified=True)
        self.client.sent.clear()
        self.handler.handle_message(self._msg(2, "گزارش: امروز ۳ میلیون تومان خرید تجهیزات انجام دادم."))
        # باید دسته خرید تشخیص داده شود و پیش‌نویس بسازد
        self.assertTrue(any("پیش‌نویس گزارش" in s["text"] for s in self.client.sent))
        reports = self.db.list_reports(user_id=self.db.get_user_by_chat(2)["id"])
        # هنوز ثبت نهایی نشده
        self.assertEqual(len(reports), 0)

    def test_escalation_answer_updates_kb(self):
        # کارمند سؤال بی‌پاسخ می‌پرسد
        self.handler.handle_update({"message": self._msg(2, None, contact={"phone_number": "09111111111", "first_name": "کارمند"})})
        self.db.upsert_user(chat_id=2, phone="09111111111", full_name="کارمند", role="employee", verified=True)
        self.client.sent.clear()
        self.handler.handle_message(self._msg(2, "سؤال: سقف مجاز خرید بدون تأیید چقدر است؟"))
        esc = self.db.list_escalations(status="open")[0]
        # مدیر روی دکمه «پاسخ» می‌زند و متن پاسخ را می‌فرستد
        self.client.sent.clear()
        self.handler.handle_callback({"id": 99, "data": f"esc:answer:{esc['id']}", "message": {"chat": {"id": 1}}})
        self.handler.handle_message(self._msg(1, "سقف خرید بدون تأیید ۵۰ میلیون تومان است."))
        # حالا باید در حافظه QA ثبت شده باشد
        self.assertIsNotNone(self.handler.kb.find_approved_answer("سقف خرید بدون تایید چقدر است", threshold=0.30))


class TestBaleClientUtils(unittest.TestCase):
    def test_esc(self):
        self.assertEqual(esc("<b>&"), "&lt;b&gt;&amp;")
    def test_inline_keyboard(self):
        kb = inline_keyboard([[("تایید", "ok")]])
        self.assertEqual(kb["inline_keyboard"][0][0]["text"], "تایید")
        self.assertEqual(kb["inline_keyboard"][0][0]["callback_data"], "ok")


if __name__ == "__main__":
    unittest.main(verbosity=2)
