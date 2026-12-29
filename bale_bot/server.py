# -*- coding: utf-8 -*-
"""سرور HTTP: وب‌هوک بله + پنل مدیریتی (API و رابط وب)."""
import json
import os
import threading
import time
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from .kb import KnowledgeBase
from .reports import daily_report, weekly_report

STATIC_DIR = os.path.join(os.path.dirname(__file__), "admin_static")
_STATIC_TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}


def make_handler(db, bot_handler, config, auth):
    kb = KnowledgeBase(db)

    class Handler(BaseHTTPRequestHandler):
        server_version = "BaleOrgBot/1.0"

        # ---------- ابزار ----------
        def log_message(self, fmt, *args):
            print(f"[http] {self.address_string()} {fmt % args}")

        def _json(self, code, obj):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self):
            length = int(self.headers.get("Content-Length") or 0)
            if not length:
                return {}
            try:
                return json.loads(self.rfile.read(length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                return {}

        def _admin_ok(self, query):
            token = config.admin_panel_token
            if not token:
                return False
            auth_h = self.headers.get("Authorization", "")
            if auth_h.startswith("Bearer "):
                return auth_h[7:].strip() == token
            if self.headers.get("X-Admin-Token", "").strip() == token:
                return True
            return (query.get("token") or [""])[0] == token

        def _serve_static(self, name):
            path = os.path.join(STATIC_DIR, name)
            if not os.path.isfile(path):
                self._json(404, {"error": "not found"})
                return
            ext = os.path.splitext(name)[1]
            with open(path, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", _STATIC_TYPES.get(ext, "application/octet-stream"))
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        # ---------- GET ----------
        def do_GET(self):
            parsed = urlparse(self.path)
            path, query = parsed.path, parse_qs(parsed.query)
            if path == "/health":
                return self._json(200, {"status": "ok"})
            if path in ("/admin", "/admin/"):
                return self._serve_static("index.html")
            if path.startswith("/admin/"):
                return self._serve_static(os.path.basename(path))
            if path.startswith("/api/admin/"):
                if not self._admin_ok(query):
                    return self._json(401, {"error": "unauthorized"})
                return self._admin_get(path, query)
            self._json(404, {"error": "not found"})

        def _admin_get(self, path, query):
            if path == "/api/admin/stats":
                return self._json(200, {
                    "kb": db.kb_stats(),
                    "users": len(db.list_users()),
                    "reports": len(db.list_reports(limit=100000)),
                    "open_escalations": len(db.list_escalations(status="open")),
                    "llm_enabled": config.llm_enabled,
                })
            if path == "/api/admin/users":
                return self._json(200, {"users": db.list_users()})
            if path == "/api/admin/docs":
                return self._json(200, {"docs": db.list_documents()})
            if path == "/api/admin/qa":
                return self._json(200, {"qa": db.list_qa()})
            if path == "/api/admin/escalations":
                status = (query.get("status") or [None])[0]
                return self._json(200, {"escalations": db.list_escalations(status=status)})
            if path == "/api/admin/reports":
                category = (query.get("category") or [None])[0]
                return self._json(200, {"reports": db.list_reports(category=category, limit=300)})
            if path == "/api/admin/settings":
                keys = ["daily_report_time", "weekly_report_day", "weekly_report_time",
                        "kb_score_threshold", "qa_score_threshold"]
                return self._json(200, {"settings": {k: db.get_setting(k, "") for k in keys}})
            self._json(404, {"error": "not found"})

        # ---------- POST / DELETE ----------
        def do_POST(self):
            parsed = urlparse(self.path)
            path, query = parsed.path, parse_qs(parsed.query)
            if path == "/webhook" or path.startswith("/webhook/"):
                if config.webhook_secret and path.rstrip("/") != f"/webhook/{config.webhook_secret}":
                    return self._json(403, {"error": "bad secret"})
                update = self._read_json()
                threading.Thread(target=self._safe_handle, args=(update,), daemon=True).start()
                return self._json(200, {"ok": True})
            if path.startswith("/api/admin/"):
                if not self._admin_ok(query):
                    return self._json(401, {"error": "unauthorized"})
                return self._admin_post(path)
            self._json(404, {"error": "not found"})

        def _safe_handle(self, update):
            try:
                bot_handler.handle_update(update)
            except Exception as e:
                print(f"[server] handle_update error: {e}")

        def _admin_post(self, path):
            body = self._read_json()
            if path == "/api/admin/users":
                chat_id = int(body.get("chat_id") or 0)
                if not chat_id:
                    return self._json(400, {"error": "chat_id required"})
                user = db.upsert_user(chat_id=chat_id, phone=body.get("phone", ""),
                                      full_name=body.get("full_name", ""),
                                      role=body.get("role", "employee"), verified=False)
                db.audit(0, "panel_add_user", f"chat_id={chat_id}")
                return self._json(200, {"user": user})
            if path == "/api/admin/docs":
                title, text = (body.get("title") or "").strip(), (body.get("text") or "").strip()
                if not text:
                    return self._json(400, {"error": "text required"})
                try:
                    doc_id = kb.add_document(title=title or "سند بدون عنوان", text=text, source_type="text")
                except ValueError as e:
                    return self._json(400, {"error": str(e)})
                db.audit(0, "panel_add_doc", f"doc_id={doc_id}")
                return self._json(200, {"doc_id": doc_id})
            if path == "/api/admin/settings":
                key, value = body.get("key", ""), body.get("value", "")
                if key:
                    db.set_setting(key, value)
                return self._json(200, {"ok": True})
            if path.startswith("/api/admin/escalations/") and path.endswith("/close"):
                esc_id = int(path.split("/")[4])
                db.close_escalation(esc_id)
                return self._json(200, {"ok": True})
            self._json(404, {"error": "not found"})

        def do_DELETE(self):
            parsed = urlparse(self.path)
            path, query = parsed.path, parse_qs(parsed.query)
            if not path.startswith("/api/admin/") or not self._admin_ok(query):
                return self._json(401, {"error": "unauthorized"})
            parts = path.strip("/").split("/")
            if len(parts) == 4 and parts[2] == "users":
                db.delete_user(int(parts[3]))
                return self._json(200, {"ok": True})
            if len(parts) == 4 and parts[2] == "docs":
                db.delete_document(int(parts[3]))
                return self._json(200, {"ok": True})
            if len(parts) == 4 and parts[2] == "qa":
                db.delete_qa(int(parts[3]))
                return self._json(200, {"ok": True})
            if len(parts) == 4 and parts[2] == "reports":
                db.delete_report(int(parts[3]))
                return self._json(200, {"ok": True})
            self._json(404, {"error": "not found"})

    return Handler


def scheduler_loop(db, client, config, auth, interval=30):
    """ارسال خودکار گزارش روزانه/هفتگی به مدیران در ساعت تنظیم‌شده."""
    def _hm():
        now = time.localtime()
        return f"{now.tm_hour:02d}:{now.tm_min:02d}", now.tm_wday

    while True:
        time.sleep(interval)
        try:
            hm, weekday = _hm()
            today = date.today().isoformat()
            daily_time = db.get_setting("daily_report_time", config.daily_report_time)
            if hm == daily_time and db.get_setting("last_daily_sent", "") != today:
                text = daily_report(db)
                for admin in auth.admins():
                    client.send_message(admin["chat_id"], text)
                db.set_setting("last_daily_sent", today)
                print("[scheduler] daily report sent")
            weekly_time = db.get_setting("weekly_report_time", config.weekly_report_time)
            try:
                weekly_day = int(db.get_setting("weekly_report_day", str(config.weekly_report_day)))
            except ValueError:
                weekly_day = config.weekly_report_day
            if weekday == weekly_day and hm == weekly_time and db.get_setting("last_weekly_sent", "") != today:
                text = weekly_report(db)
                for admin in auth.admins():
                    client.send_message(admin["chat_id"], text)
                db.set_setting("last_weekly_sent", today)
                print("[scheduler] weekly report sent")
        except Exception as e:
            print(f"[scheduler] error: {e}")


def serve(db, bot_handler, config, auth):
    handler = make_handler(db, bot_handler, config, auth)
    httpd = ThreadingHTTPServer((config.host, config.port), handler)
    print(f"[server] listening on {config.host}:{config.port}")
    httpd.serve_forever()
