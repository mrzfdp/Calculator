# -*- coding: utf-8 -*-
"""پیکربندی برنامه از روی متغیرهای محیطی (Environment Variables)."""
import os
from dataclasses import dataclass, field


def _env(name, default=""):
    return os.environ.get(name, default).strip()


def _env_int(name, default):
    try:
        return int(os.environ.get(name, str(default)))
    except ValueError:
        return default


def _env_float(name, default):
    try:
        return float(os.environ.get(name, str(default)))
    except ValueError:
        return default


def _env_bool(name, default=False):
    v = os.environ.get(name, "").strip().lower()
    if v in ("1", "true", "yes", "on"):
        return True
    if v in ("0", "false", "no", "off"):
        return False
    return default


@dataclass
class Config:
    # --- بله ---
    bale_bot_token: str = ""
    bale_api_base: str = "https://tapi.bale.ai"
    # --- حالت اجرا ---
    mode: str = "polling"  # polling | webhook
    host: str = "0.0.0.0"
    port: int = 8080
    public_base_url: str = ""  # مثلا https://example.com
    webhook_secret: str = ""
    # --- دیتابیس ---
    db_path: str = "data/bot.db"
    # --- راه‌اندازی اولیه مدیر ---
    bootstrap_admin_chat_id: int = 0
    bootstrap_admin_phone: str = ""
    bootstrap_admin_name: str = "مدیر سیستم"
    # --- پنل مدیریتی ---
    admin_panel_token: str = ""
    # --- آستانه‌های بازیابی دانش ---
    kb_score_threshold: float = 0.12
    qa_score_threshold: float = 0.30
    kb_top_k: int = 4
    # --- مدل زبانی (اختیاری) ---
    llm_api_base: str = ""       # مثلا https://api.openai.com/v1  (خالی = حالت استخراجی بدون LLM)
    llm_api_key: str = ""
    llm_model: str = ""
    llm_timeout: int = 60
    # --- گزارش‌های زمان‌بندی‌شده ---
    daily_report_time: str = "18:00"   # HH:MM به وقت سرور
    weekly_report_day: int = 5         # 0=دوشنبه ... 6=یکشنبه (پایتون weekday)
    weekly_report_time: str = "18:00"
    # --- اتصال آینده به CRM/حسابداری (اختیاری) ---
    crm_webhook_url: str = ""
    crm_webhook_token: str = ""
    # --- محدودیت نرخ ---
    rate_limit_seconds: float = 1.0

    @classmethod
    def from_env(cls):
        return cls(
            bale_bot_token=_env("BALE_BOT_TOKEN"),
            bale_api_base=_env("BALE_API_BASE", "https://tapi.bale.ai").rstrip("/"),
            mode=_env("BOT_MODE", "polling").lower(),
            host=_env("HOST", "0.0.0.0"),
            port=_env_int("PORT", 8080),
            public_base_url=_env("PUBLIC_BASE_URL"),
            webhook_secret=_env("WEBHOOK_SECRET"),
            db_path=_env("DB_PATH", "data/bot.db"),
            bootstrap_admin_chat_id=_env_int("BOOTSTRAP_ADMIN_CHAT_ID", 0),
            bootstrap_admin_phone=_env("BOOTSTRAP_ADMIN_PHONE"),
            bootstrap_admin_name=_env("BOOTSTRAP_ADMIN_NAME", "مدیر سیستم"),
            admin_panel_token=_env("ADMIN_PANEL_TOKEN"),
            kb_score_threshold=_env_float("KB_SCORE_THRESHOLD", 0.12),
            qa_score_threshold=_env_float("QA_SCORE_THRESHOLD", 0.30),
            kb_top_k=_env_int("KB_TOP_K", 4),
            llm_api_base=_env("LLM_API_BASE"),
            llm_api_key=_env("LLM_API_KEY"),
            llm_model=_env("LLM_MODEL"),
            llm_timeout=_env_int("LLM_TIMEOUT", 60),
            daily_report_time=_env("DAILY_REPORT_TIME", "18:00"),
            weekly_report_day=_env_int("WEEKLY_REPORT_DAY", 5),
            weekly_report_time=_env("WEEKLY_REPORT_TIME", "18:00"),
            crm_webhook_url=_env("CRM_WEBHOOK_URL"),
            crm_webhook_token=_env("CRM_WEBHOOK_TOKEN"),
            rate_limit_seconds=_env_float("RATE_LIMIT_SECONDS", 1.0),
        )

    @property
    def llm_enabled(self):
        return bool(self.llm_api_base and self.llm_model)
