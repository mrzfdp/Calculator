# -*- coding: utf-8 -*-
"""لایه دیتابیس (SQLite) — اسکیما و عملیات CRUD."""
import json
import os
import sqlite3
import threading
from datetime import datetime, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER UNIQUE NOT NULL,
    phone TEXT DEFAULT '',
    full_name TEXT DEFAULT '',
    role TEXT DEFAULT 'employee',          -- admin | employee
    is_active INTEGER DEFAULT 1,
    verified_at TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS knowledge_docs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    source_type TEXT DEFAULT 'text',       -- text | file
    filename TEXT DEFAULT '',
    content_hash TEXT DEFAULT '',
    created_by INTEGER,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS knowledge_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id INTEGER NOT NULL REFERENCES knowledge_docs(id) ON DELETE CASCADE,
    chunk_index INTEGER DEFAULT 0,
    text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS qa_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    created_by INTEGER,
    hits INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    chat_id INTEGER NOT NULL,
    category TEXT DEFAULT 'سایر',
    title TEXT DEFAULT '',
    body TEXT NOT NULL,
    amounts_json TEXT DEFAULT '[]',
    entities_json TEXT DEFAULT '{}',
    status TEXT DEFAULT 'ثبت‌شده',          -- ثبت‌شده | در حال پیگیری | اصلاح‌شده | بسته‌شده
    created_at TEXT DEFAULT (datetime('now','localtime')),
    updated_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS escalations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    chat_id INTEGER NOT NULL,
    question TEXT NOT NULL,
    status TEXT DEFAULT 'open',            -- open | answered | closed
    answer TEXT DEFAULT '',
    answered_by INTEGER,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    answered_at TEXT
);
CREATE TABLE IF NOT EXISTS conversations (
    chat_id INTEGER PRIMARY KEY,
    state TEXT DEFAULT '',
    state_data_json TEXT DEFAULT '{}',
    updated_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_chat_id INTEGER,
    action TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    payload_json TEXT DEFAULT '{}',
    status TEXT DEFAULT 'pending',         -- pending | sent | failed
    created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_chunks_doc ON knowledge_chunks(doc_id);
CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_cat ON reports(category, created_at);
CREATE INDEX IF NOT EXISTS idx_esc_status ON escalations(status);
"""


def _now():
    return datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S")


class Database:
    def __init__(self, path: str):
        self.path = path
        self._lock = threading.Lock()
        if path != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        with self._lock:
            self.conn.executescript(SCHEMA)
            self.conn.commit()

    # ---------- ابزار ----------
    def _q(self, sql, params=()):
        with self._lock:
            cur = self.conn.execute(sql, params)
            self.conn.commit()
            return cur

    def _all(self, sql, params=()):
        with self._lock:
            return [dict(r) for r in self.conn.execute(sql, params).fetchall()]

    def _one(self, sql, params=()):
        with self._lock:
            row = self.conn.execute(sql, params).fetchone()
            return dict(row) if row else None

    # ---------- کاربران ----------
    def upsert_user(self, chat_id, phone="", full_name="", role="employee", verified=True):
        now = _now()
        self._q(
            """INSERT INTO users (chat_id, phone, full_name, role, is_active, verified_at)
               VALUES (?, ?, ?, ?, 1, ?)
               ON CONFLICT(chat_id) DO UPDATE SET
                 phone=excluded.phone, full_name=excluded.full_name,
                 role=excluded.role, verified_at=excluded.verified_at""",
            (chat_id, phone, full_name, role, now if verified else None),
        )
        return self.get_user_by_chat(chat_id)

    def get_user_by_chat(self, chat_id):
        return self._one("SELECT * FROM users WHERE chat_id=?", (chat_id,))

    def get_user_by_phone(self, phone):
        return self._one("SELECT * FROM users WHERE phone=? AND is_active=1", (phone,))

    def list_users(self):
        return self._all("SELECT * FROM users ORDER BY id")

    def update_user(self, user_id, **fields):
        allowed = {"phone", "full_name", "role", "is_active"}
        sets = ", ".join(f"{k}=?" for k in fields if k in allowed)
        if not sets:
            return
        vals = [fields[k] for k in fields if k in allowed] + [user_id]
        self._q(f"UPDATE users SET {sets} WHERE id=?", vals)

    def delete_user(self, user_id):
        self._q("DELETE FROM users WHERE id=?", (user_id,))

    # ---------- دانش (KB) ----------
    def add_document(self, title, chunks, created_by=None, source_type="text", filename="", content_hash=""):
        cur = self._q(
            """INSERT INTO knowledge_docs (title, source_type, filename, content_hash, created_by)
               VALUES (?, ?, ?, ?, ?)""",
            (title, source_type, filename, content_hash, created_by),
        )
        doc_id = cur.lastrowid
        with self._lock:
            self.conn.executemany(
                "INSERT INTO knowledge_chunks (doc_id, chunk_index, text) VALUES (?, ?, ?)",
                [(doc_id, i, c) for i, c in enumerate(chunks)],
            )
            self.conn.commit()
        return doc_id

    def list_documents(self):
        return self._all(
            """SELECT d.*, (SELECT COUNT(*) FROM knowledge_chunks c WHERE c.doc_id=d.id) AS chunk_count
               FROM knowledge_docs d ORDER BY d.id DESC"""
        )

    def get_document(self, doc_id):
        return self._one("SELECT * FROM knowledge_docs WHERE id=?", (doc_id,))

    def delete_document(self, doc_id):
        self._q("DELETE FROM knowledge_chunks WHERE doc_id=?", (doc_id,))
        self._q("DELETE FROM knowledge_docs WHERE id=?", (doc_id,))

    def all_chunks(self):
        return self._all(
            """SELECT c.id, c.doc_id, c.chunk_index, c.text, d.title AS doc_title
               FROM knowledge_chunks c JOIN knowledge_docs d ON d.id=c.doc_id
               WHERE d.is_active=1 ORDER BY c.doc_id, c.chunk_index"""
        )

    def kb_stats(self):
        docs = self._one("SELECT COUNT(*) c FROM knowledge_docs WHERE is_active=1") or {"c": 0}
        chunks = self._one("SELECT COUNT(*) c FROM knowledge_chunks") or {"c": 0}
        qa = self._one("SELECT COUNT(*) c FROM qa_cache WHERE is_active=1") or {"c": 0}
        return {"documents": docs["c"], "chunks": chunks["c"], "qa_cache": qa["c"]}

    # ---------- حافظه پاسخ‌های تأییدشده مدیر ----------
    def add_qa(self, question, answer, created_by=None):
        cur = self._q(
            "INSERT INTO qa_cache (question, answer, created_by) VALUES (?, ?, ?)",
            (question, answer, created_by),
        )
        return cur.lastrowid

    def list_qa(self):
        return self._all("SELECT * FROM qa_cache WHERE is_active=1 ORDER BY id DESC")

    def delete_qa(self, qa_id):
        self._q("UPDATE qa_cache SET is_active=0 WHERE id=?", (qa_id,))

    def bump_qa_hit(self, qa_id):
        self._q("UPDATE qa_cache SET hits=hits+1 WHERE id=?", (qa_id,))

    # ---------- گزارش‌ها ----------
    def add_report(self, user_id, chat_id, category, title, body, amounts, entities):
        cur = self._q(
            """INSERT INTO reports (user_id, chat_id, category, title, body, amounts_json, entities_json)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (user_id, chat_id, category, title, body, json.dumps(amounts, ensure_ascii=False),
             json.dumps(entities, ensure_ascii=False)),
        )
        return cur.lastrowid

    def get_report(self, report_id):
        return self._one("SELECT * FROM reports WHERE id=?", (report_id,))

    def list_reports(self, user_id=None, category=None, since=None, until=None, limit=200):
        sql = "SELECT * FROM reports WHERE 1=1"
        params = []
        if user_id is not None:
            sql += " AND user_id=?"
            params.append(user_id)
        if category:
            sql += " AND category=?"
            params.append(category)
        if since:
            sql += " AND date(created_at) >= date(?)"
            params.append(since)
        if until:
            sql += " AND date(created_at) <= date(?)"
            params.append(until)
        sql += " ORDER BY id DESC LIMIT ?"
        params.append(limit)
        return self._all(sql, params)

    def update_report(self, report_id, **fields):
        allowed = {"category", "title", "body", "status", "amounts_json", "entities_json"}
        sets = ", ".join(f"{k}=?" for k in fields if k in allowed)
        if not sets:
            return
        vals = [fields[k] for k in fields if k in allowed] + [report_id]
        self._q(f"UPDATE reports SET {sets}, updated_at=datetime('now','localtime') WHERE id=?", vals)

    def delete_report(self, report_id):
        self._q("DELETE FROM reports WHERE id=?", (report_id,))

    # ---------- ارجاع به مدیر ----------
    def add_escalation(self, user_id, chat_id, question):
        cur = self._q(
            "INSERT INTO escalations (user_id, chat_id, question) VALUES (?, ?, ?)",
            (user_id, chat_id, question),
        )
        return cur.lastrowid

    def get_escalation(self, esc_id):
        return self._one("SELECT * FROM escalations WHERE id=?", (esc_id,))

    def list_escalations(self, status=None, limit=100):
        if status:
            return self._all("SELECT * FROM escalations WHERE status=? ORDER BY id DESC LIMIT ?", (status, limit))
        return self._all("SELECT * FROM escalations ORDER BY id DESC LIMIT ?", (limit,))

    def answer_escalation(self, esc_id, answer, answered_by):
        self._q(
            """UPDATE escalations SET status='answered', answer=?, answered_by=?, answered_at=datetime('now','localtime')
               WHERE id=?""",
            (answer, answered_by, esc_id),
        )

    def close_escalation(self, esc_id):
        self._q("UPDATE escalations SET status='closed' WHERE id=?", (esc_id,))

    # ---------- مکالمه / وضعیت ----------
    def set_conversation(self, chat_id, state, data=None):
        self._q(
            """INSERT INTO conversations (chat_id, state, state_data_json, updated_at)
               VALUES (?, ?, ?, datetime('now','localtime'))
               ON CONFLICT(chat_id) DO UPDATE SET state=excluded.state,
                 state_data_json=excluded.state_data_json, updated_at=excluded.updated_at""",
            (chat_id, state, json.dumps(data or {}, ensure_ascii=False)),
        )

    def get_conversation(self, chat_id):
        row = self._one("SELECT * FROM conversations WHERE chat_id=?", (chat_id,))
        if not row:
            return {"state": "", "data": {}}
        try:
            data = json.loads(row["state_data_json"] or "{}")
        except json.JSONDecodeError:
            data = {}
        return {"state": row["state"], "data": data}

    def clear_conversation(self, chat_id):
        self.set_conversation(chat_id, "", {})

    # ---------- تنظیمات / لاگ / اوت‌باکس ----------
    def get_setting(self, key, default=""):
        row = self._one("SELECT value FROM settings WHERE key=?", (key,))
        return row["value"] if row else default

    def set_setting(self, key, value):
        self._q(
            """INSERT INTO settings (key, value) VALUES (?, ?)
               ON CONFLICT(key) DO UPDATE SET value=excluded.value""",
            (key, str(value)),
        )

    def audit(self, actor_chat_id, action, details=""):
        self._q("INSERT INTO audit_log (actor_chat_id, action, details) VALUES (?, ?, ?)",
                (actor_chat_id, action, details[:2000]))

    def outbox_add(self, event_type, payload):
        cur = self._q("INSERT INTO outbox (event_type, payload_json) VALUES (?, ?)",
                      (event_type, json.dumps(payload, ensure_ascii=False)))
        return cur.lastrowid

    def outbox_pending(self, limit=20):
        return self._all("SELECT * FROM outbox WHERE status='pending' ORDER BY id LIMIT ?", (limit,))

    def outbox_mark(self, outbox_id, status):
        self._q("UPDATE outbox SET status=? WHERE id=?", (status, outbox_id))

    def close(self):
        with self._lock:
            self.conn.close()
