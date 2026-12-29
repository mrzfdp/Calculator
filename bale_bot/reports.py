# -*- coding: utf-8 -*-
"""گزارش‌های تجمیعی روزانه/هفتگی برای مدیرعامل."""
import json
from collections import defaultdict
from datetime import date, timedelta

from .bale_client import esc


def _fmt_amount(total_toman: int) -> str:
    if total_toman >= 1_000_000_000:
        return f"{total_toman / 1_000_000_000:,.2f} میلیارد تومان"
    if total_toman >= 1_000_000:
        return f"{total_toman / 1_000_000:,.1f} میلیون تومان"
    return f"{total_toman:,} تومان"


def build_aggregate(db, since: date, until: date, title: str) -> str:
    reports = db.list_reports(since=since.isoformat(), until=until.isoformat(), limit=1000)
    lines = [f"📊 <b>{esc(title)}</b>", f"📅 از {since.isoformat()} تا {until.isoformat()}", ""]
    if not reports:
        lines.append("در این بازه گزارشی ثبت نشده است.")
        return "\n".join(lines)

    by_cat = defaultdict(list)
    for r in reports:
        by_cat[r["category"] or "سایر"].append(r)

    lines.append(f"مجموع گزارش‌ها: <b>{len(reports)}</b>")
    lines.append("")
    for cat, items in sorted(by_cat.items(), key=lambda kv: -len(kv[1])):
        total = 0
        for r in items:
            try:
                for a in json.loads(r.get("amounts_json") or "[]"):
                    total += int(a.get("value_toman") or 0)
            except (json.JSONDecodeError, TypeError):
                pass
        lines.append(f"▸ <b>{esc(cat)}</b>: {len(items)} گزارش" + (f" — مجموع مبالغ: {_fmt_amount(total)}" if total else ""))
        for r in items[:5]:
            user = db.get_user_by_chat(r["chat_id"]) or {}
            name = user.get("full_name") or f"کاربر {r['chat_id']}"
            lines.append(f"   • {esc(r['title'] or r['body'][:60])} — {esc(name)}")
        if len(items) > 5:
            lines.append(f"   • … و {len(items) - 5} گزارش دیگر")
    return "\n".join(lines)


def daily_report(db, today=None):
    today = today or date.today()
    return build_aggregate(db, today, today, "گزارش تجمیعی روزانه")


def weekly_report(db, today=None):
    today = today or date.today()
    since = today - timedelta(days=6)
    return build_aggregate(db, since, today, "گزارش تجمیعی هفتگی")
