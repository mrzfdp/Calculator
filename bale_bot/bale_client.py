# -*- coding: utf-8 -*-
"""کلاینت API بازوی بله (Bale Bot API) — فقط با کتابخانه استاندارد."""
import html
import json
import urllib.error
import urllib.request

MAX_TEXT_LEN = 3500  # سقف پیام بله 4096 کاراکتر است؛ با حاشیه امن می‌فرستیم


def esc(text) -> str:
    """فرار HTML برای parse_mode=HTML"""
    return html.escape(str(text or ""), quote=False)


def inline_keyboard(rows):
    return {"inline_keyboard": [[{"text": t, "callback_data": d} for t, d in row] for row in rows]}


def reply_keyboard(rows, resize=True):
    return {"keyboard": [[{"text": t} for t in row] for row in rows], "resize_keyboard": resize}


def contact_keyboard(text="📱 ارسال شماره موبایل"):
    return {"keyboard": [[{"text": text, "request_contact": True}]], "resize_keyboard": True, "one_time_keyboard": True}


REMOVE_KEYBOARD = {"remove_keyboard": True}


class BaleClient:
    def __init__(self, token, api_base="https://tapi.bale.ai", timeout=30):
        self.token = token
        self.api_base = api_base.rstrip("/")
        self.timeout = timeout

    def _call(self, method, payload=None):
        url = f"{self.api_base}/bot{self.token}/{method}"
        data = json.dumps(payload or {}, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Bale API {method} HTTP {e.code}: {body[:500]}") from e

    # ---------- پیام ----------
    def send_message(self, chat_id, text, reply_markup=None, parse_mode="HTML"):
        """ارسال پیام؛ متن بلند به‌صورت خودکار تکه‌تکه می‌شود."""
        text = str(text or "")
        chunks = [text[i:i + MAX_TEXT_LEN] for i in range(0, len(text), MAX_TEXT_LEN)] or [""]
        result = None
        for i, chunk in enumerate(chunks):
            payload = {"chat_id": chat_id, "text": chunk, "parse_mode": parse_mode}
            if i == 0 and reply_markup is not None:
                payload["reply_markup"] = reply_markup
            result = self._call("sendMessage", payload)
        return result

    def edit_message_text(self, chat_id, message_id, text, reply_markup=None):
        payload = {"chat_id": chat_id, "message_id": message_id, "text": text[:MAX_TEXT_LEN], "parse_mode": "HTML"}
        if reply_markup is not None:
            payload["reply_markup"] = reply_markup
        return self._call("editMessageText", payload)

    def answer_callback_query(self, callback_query_id, text="", show_alert=False):
        return self._call("answerCallbackQuery", {
            "callback_query_id": callback_query_id, "text": text[:200], "show_alert": show_alert,
        })

    def forward_message(self, from_chat_id, from_message_id, to_chat_id):
        return self._call("forwardMessage", {
            "chat_id": to_chat_id, "from_chat_id": from_chat_id, "message_id": from_message_id,
        })

    # ---------- آپدیت‌ها / وب‌هوک ----------
    def get_updates(self, offset=None, timeout=25, limit=100):
        payload = {"timeout": timeout, "limit": limit}
        if offset is not None:
            payload["offset"] = offset
        return self._call("getUpdates", payload)

    def set_webhook(self, url):
        return self._call("setWebhook", {"url": url})

    def delete_webhook(self):
        return self._call("deleteWebhook", {})

    def get_webhook_info(self):
        return self._call("getWebhookInfo", {})

    def get_me(self):
        return self._call("getMe", {})

    # ---------- فایل ----------
    def get_file(self, file_id):
        """دریافت مسیر فایل از سرور بله."""
        return self._call("getFile", {"file_id": file_id})

    def download_file(self, file_path):
        """دانلود بایت‌های فایل از https://tapi.bale.ai/file/bot<token>/<path>"""
        url = f"{self.api_base}/file/bot{self.token}/{file_path}"
        with urllib.request.urlopen(url, timeout=self.timeout) as resp:
            return resp.read()
