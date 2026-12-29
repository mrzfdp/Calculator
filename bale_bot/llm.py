# -*- coding: utf-8 -*-
"""ارائه‌دهندگان پاسخ‌گویی (LLM).

- حالت پیش‌فرض (بدون کلید): پاسخ استخراجی — بهترین تکه‌های KB با ذکر منبع.
- حالت LLM: فراخوانی API سازگار با OpenAI (/chat/completions) با پرامپتِ مبتنی بر
  زمینه (grounded)؛ مدل فقط مجاز است از متن‌های داده‌شده استفاده کند و در صورت
  نبود اطلاعات صریحاً بگوید — هرگز حدس نمی‌زند.
"""
import json
import urllib.request

SYSTEM_PROMPT = (
    "تو دستیار هوشمند سازمانی هستی. فقط و فقط بر اساس «زمینه» (متن‌های دستورالعمل شرکت) "
    "پاسخ بده. اگر پاسخ در زمینه نیست، دقیقاً بگو: «در دستورالعمل‌های فعلی پاسخ این سؤال "
    "وجود ندارد.» هرگز حدس نزن، عدد یا رویه‌ای از خودت نساز. پاسخ فارسی، کوتاه، مستند "
    "و با ذکر نام سند منبع باشد."
)


class ExtractiveProvider:
    name = "extractive"

    def generate(self, question, contexts):
        parts = ["بر اساس دستورالعمل‌های سازمانی:"]
        for i, ctx in enumerate(contexts, 1):
            parts.append(f"\n{i}) از سند «{ctx['doc_title']}»:\n{ctx['text'].strip()}")
        return "\n".join(parts)


class OpenAICompatibleProvider:
    name = "llm"

    def __init__(self, api_base, api_key, model, timeout=60):
        self.api_base = api_base.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    def generate(self, question, contexts):
        context_text = "\n\n---\n\n".join(
            f"[سند: {c['doc_title']}]\n{c['text']}" for c in contexts
        )
        user_prompt = f"سؤال کارمند:\n{question}\n\nزمینه (دستورالعمل‌های سازمان):\n{context_text}\n\nپاسخ مستند بده."
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,
        }
        req = urllib.request.Request(
            f"{self.api_base}/chat/completions",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data["choices"][0]["message"]["content"].strip()


def get_provider(config):
    if config.llm_enabled:
        return OpenAICompatibleProvider(config.llm_api_base, config.llm_api_key, config.llm_model, config.llm_timeout)
    return ExtractiveProvider()
