# -*- coding: utf-8 -*-
"""احراز هویت و مدیریت دسترسی کاربران مجاز."""
from .textutil import normalize_phone


class AuthService:
    def __init__(self, db):
        self.db = db

    def bootstrap(self, config):
        """ساخت مدیر اولیه از روی متغیرهای محیطی (فقط یک‌بار)."""
        if config.bootstrap_admin_chat_id and config.bootstrap_admin_phone:
            phone = normalize_phone(config.bootstrap_admin_phone)
            existing = self.db.get_user_by_chat(config.bootstrap_admin_chat_id)
            if not existing:
                self.db.upsert_user(
                    chat_id=config.bootstrap_admin_chat_id,
                    phone=phone,
                    full_name=config.bootstrap_admin_name,
                    role="admin",
                    verified=True,
                )
                self.db.audit(config.bootstrap_admin_chat_id, "bootstrap_admin", f"phone={phone}")
                return True
        return False

    def get_authorized_user(self, chat_id):
        """کاربر مجاز و فعال یا None."""
        user = self.db.get_user_by_chat(chat_id)
        if user and user.get("is_active") and user.get("verified_at"):
            return user
        return None

    def verify_by_contact(self, chat_id, phone, full_name=""):
        """تطبیق شماره موبایل ارسال‌شده با لیست مجاز. خروجی: کاربر یا None."""
        phone = normalize_phone(phone)
        if not phone:
            return None
        user = self.db.get_user_by_phone(phone)
        if not user:
            return None
        # اتصال chat_id به رکورد کاربر (به‌روزرسانی نام در صورت نیاز)
        self.db.upsert_user(
            chat_id=chat_id, phone=phone,
            full_name=full_name or user.get("full_name") or "",
            role=user.get("role") or "employee", verified=True,
        )
        # اگر رکورد قبلی با chat_id متفاوت بود، chat_id جدید را هم معتبر کن
        return self.db.get_user_by_chat(chat_id)

    def is_admin(self, user):
        return bool(user and user.get("role") == "admin")

    def admins(self):
        return [u for u in self.db.list_users() if u.get("role") == "admin" and u.get("is_active") and u.get("verified_at")]
