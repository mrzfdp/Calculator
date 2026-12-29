# -*- coding: utf-8 -*-
"""پایگاه دانش سازمانی (Knowledge Base): تکه‌تکه‌کردن متن و بازیابی TF-IDF."""
import hashlib
import math
import re
from collections import Counter

from .textutil import tokenize, token_set

CHUNK_SIZE = 900
CHUNK_OVERLAP = 150


def chunk_text(text: str):
    """تقسیم متن به تکه‌های قابل جست‌وجو با هم‌پوشانی."""
    if not text:
        return []
    text = re.sub(r"\r\n?", "\n", text)
    paragraphs = [p.strip() for p in text.split("\n") if p.strip()]
    chunks, buf = [], ""
    for p in paragraphs:
        if len(buf) + len(p) + 1 <= CHUNK_SIZE:
            buf = (buf + "\n" + p) if buf else p
        else:
            if buf:
                chunks.append(buf)
            # پاراگراف خیلی بلند را به جمله‌ها بشکن
            if len(p) > CHUNK_SIZE:
                sentences = re.split(r"(?<=[.!؟?])\s+", p)
                cur = ""
                for s in sentences:
                    if len(cur) + len(s) + 1 <= CHUNK_SIZE:
                        cur = (cur + " " + s) if cur else s
                    else:
                        if cur:
                            chunks.append(cur)
                        cur = s
                buf = cur
            else:
                buf = p
    if buf:
        chunks.append(buf)
    # هم‌پوشانی: ابتدای تکه بعدی = انتهای تکه قبلی
    if len(chunks) > 1 and CHUNK_OVERLAP > 0:
        overlapped = [chunks[0]]
        for i in range(1, len(chunks)):
            tail = chunks[i - 1][-CHUNK_OVERLAP:]
            overlapped.append(tail + "\n" + chunks[i])
        chunks = overlapped
    return [c for c in chunks if c.strip()]


def content_hash(text: str) -> str:
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()[:32]


class KnowledgeBase:
    def __init__(self, db):
        self.db = db

    def add_document(self, title, text, created_by=None, source_type="text", filename=""):
        chunks = chunk_text(text)
        if not chunks:
            raise ValueError("متن خالی است یا تکه‌ای ساخته نشد.")
        return self.db.add_document(
            title=title, chunks=chunks, created_by=created_by,
            source_type=source_type, filename=filename, content_hash=content_hash(text),
        )

    def retrieve(self, query: str, top_k: int = 4):
        """بازیابی تکه‌های مرتبط با TF-IDF + شباهت کسینوسی.

        خروجی: لیست dict با کلیدهای score, text, doc_title, chunk_id — مرتب نزولی.
        """
        chunks = self.db.all_chunks()
        if not chunks:
            return []
        q_tokens = tokenize(query)
        if not q_tokens:
            return []
        q_counter = Counter(q_tokens)

        docs_tokens = []
        df = Counter()
        for ch in chunks:
            toks = tokenize(ch["text"])
            docs_tokens.append(toks)
            for t in set(toks):
                df[t] += 1
        n = len(chunks)

        def idf(term):
            return math.log((n + 1) / (df.get(term, 0) + 1)) + 1.0

        q_vec = {t: c * idf(t) for t, c in q_counter.items()}
        q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

        scored = []
        for ch, toks in zip(chunks, docs_tokens):
            if not toks:
                continue
            d_counter = Counter(toks)
            dot = sum(q_vec.get(t, 0) * (c * idf(t)) for t, c in d_counter.items())
            d_norm = math.sqrt(sum((c * idf(t)) ** 2 for t, c in d_counter.items())) or 1.0
            score = dot / (q_norm * d_norm)
            if score > 0:
                scored.append({
                    "score": round(score, 4),
                    "text": ch["text"],
                    "doc_title": ch["doc_title"],
                    "chunk_id": ch["id"],
                })
        scored.sort(key=lambda x: x["score"], reverse=True)
        return scored[:top_k]

    def find_approved_answer(self, query: str, threshold: float = 0.30):
        """جست‌وجو در پاسخ‌های تأییدشده مدیر (حافظه QA) با شباهت Jaccard روی توکن‌ها."""
        q_set = token_set(query)
        if not q_set:
            return None
        best, best_score = None, 0.0
        for qa in self.db.list_qa():
            a_set = token_set(qa["question"])
            if not a_set:
                continue
            inter = len(q_set & a_set)
            union = len(q_set | a_set)
            score = inter / union if union else 0.0
            # تقویت با پوشش: اگر همه توکن‌های سؤال کوتاه در سؤال ذخیره‌شده باشد
            if q_set and q_set.issubset(a_set):
                score = max(score, 0.85)
            if score > best_score:
                best, best_score = qa, score
        if best and best_score >= threshold:
            return {"qa": best, "score": round(best_score, 4)}
        return None
