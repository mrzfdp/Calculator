"""
پیکربندی و لایهٔ مقاوم فراخوانی مدل — ایجنت هژی

۱. اسم هیچ مدلی داخل کد نیست؛ همه از فایل .env می‌آیند.
   انویدیا مدل‌ها را سریع بازنشسته می‌کند. با عوض کردن یک خط در .env
   می‌توان مدل را عوض کرد، بدون دست زدن به کد.

۲. فراخوانی مدل هیچ‌وقت برنامه را نمی‌کشد. اگر خطای ۴۲۹ (ریت‌لیمیت) بیاید،
   صبر می‌کند و دوباره امتحان می‌کند. اگر مدل نشد، می‌رود سراغ مدل بعدی
   زنجیره. اگر هیچ‌کدام جواب ندادند None برمی‌گرداند تا ایجنت مسیر امن را برود.
"""

import os
import random
import time
from functools import lru_cache

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

load_dotenv()

API_KEY = os.getenv("NVIDIA_API_KEY", "").strip()
BASE_URL = os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1")
EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-m3")


def _chain(primary_var: str, fallback_var: str) -> list[str]:
    raw = [os.getenv(primary_var, "")] + os.getenv(fallback_var, "").split(",")
    return [m.strip() for m in raw if m.strip()]


GEN_CHAIN = _chain("GEN_MODEL", "GEN_FALLBACKS")      # مدل بزرگ، فقط برای جواب نهایی
FAST_CHAIN = _chain("FAST_MODEL", "FAST_FALLBACKS")  # مدل کوچک، برای مستقل‌سازی/داوری/بازنویسی

CHROMA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chroma_db")
COLLECTION = "hozhi_scripts"

FAST_TIMEOUT = 30   # مدل سریع باید سریع شکست بخورد تا زود سراغ جایگزین برویم
GEN_TIMEOUT = 90    # مدل بزرگ فرصت بیشتری می‌گیرد چون جواب طولانی می‌سازد

# بعد از خطای ۴۲۹: دو بار صبر (حدود ۴ و ۸ ثانیه) و دوباره امتحان. یعنی جمعاً سه تلاش.
RETRY_WAITS = (4, 8)


def check_config() -> None:
    if not API_KEY:
        raise SystemExit("NVIDIA_API_KEY در فایل .env پیدا نشد. فایل .env.example را کپی و کلیدت را وارد کن.")
    if not GEN_CHAIN or not FAST_CHAIN:
        raise SystemExit("GEN_MODEL و FAST_MODEL باید در فایل .env تنظیم شوند.")


@lru_cache(maxsize=None)
def _llm(model_id: str, temperature: float, timeout: int) -> ChatOpenAI:
    return ChatOpenAI(
        model=model_id,
        base_url=BASE_URL,
        api_key=API_KEY,
        temperature=temperature,
        timeout=timeout,
        max_retries=0,  # تلاش مجدد را خودمان مدیریت می‌کنیم
    )


def _is_rate_limit(err: Exception) -> bool:
    msg = str(err)
    return "429" in msg or "Too Many Requests" in msg


def call(prompt: str, fast: bool = False, temperature: float = 0.0, log: list | None = None) -> str | None:
    """
    یک فراخوانی مقاوم به مدل.
    اول مدل اصلی زنجیره؛ با خطای ۴۲۹ صبر و تلاش مجدد؛ بعد مدل بعدی.
    اگر هیچ مدلی جواب نداد، None برمی‌گرداند (نه خطا).
    """
    chain = FAST_CHAIN if fast else GEN_CHAIN
    timeout = FAST_TIMEOUT if fast else GEN_TIMEOUT

    for model_id in chain:
        for attempt in range(len(RETRY_WAITS) + 1):
            try:
                out = _llm(model_id, temperature, timeout).invoke(prompt).content
                out = (out if isinstance(out, str) else str(out or "")).strip()
                if not out:
                    raise ValueError("جواب خالی")
                if log is not None:
                    log.append(f"مدل {model_id}")
                return out
            except Exception as e:  # noqa: BLE001 - هر خطا فقط به مدل بعدی منتقل می‌شود
                if _is_rate_limit(e) and attempt < len(RETRY_WAITS):
                    time.sleep(RETRY_WAITS[attempt] + random.uniform(0, 1.5))
                    continue
                if log is not None:
                    log.append(f"{model_id} جواب نداد ({type(e).__name__}) — مدل بعدی")
                break

    if log is not None:
        log.append("هیچ مدلی جواب نداد — مسیر امن")
    return None


@lru_cache(maxsize=1)
def embedder():
    """امبدینگ لوکال و چندزبانه. بدون ریت‌لیمیت و بدون تاریخ انقضا."""
    from langchain_huggingface import HuggingFaceEmbeddings

    return HuggingFaceEmbeddings(
        model_name=EMBED_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )
