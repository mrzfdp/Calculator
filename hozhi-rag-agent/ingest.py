"""
ساخت ایندکس: فایل‌های ورد ← تیکه‌تیکه (چانکینگ) ← امبدینگ ← کروما

اجرا:  python ingest.py
هر بار اجرا، ایندکس قبلی پاک و از نو ساخته می‌شود.
"""

import os
import sys

import openpyxl
from docx import Document
from langchain_chroma import Chroma
from langchain_core.documents import Document as LCDocument
from langchain_text_splitters import RecursiveCharacterTextSplitter

import config

BASE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS_DIR = os.path.join(BASE, "scripts")
META_PATH = os.path.join(BASE, "metadata.xlsx")

CHUNK_SIZE = 900       # حدود یک دقیقه گفتار فارسی
CHUNK_OVERLAP = 150    # ۱۵۰ کاراکتر آخر هر تیکه، اول تیکه بعدی هم هست
# از طبیعی‌ترین جا ببُر: پاراگراف، نقطه، ویرگول، فاصله؛ هرگز وسط کلمه
SEPARATORS = ["\n", ".", "؟", "!", "،", ",", " ", ""]
BATCH_SIZE = 50        # دسته‌دسته امبد کن تا حافظه یک‌جا پر نشود


def read_docx(path: str) -> str:
    doc = Document(path)
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    return "\n".join(paragraphs)


def load_metadata() -> dict[str, dict[str, str]]:
    """metadata.xlsx با ستون‌های file, title, url. برمی‌گرداند: {file: {title, url}}"""
    if not os.path.exists(META_PATH):
        print("نکته: metadata.xlsx پیدا نشد؛ عنوان از اسم فایل و لینک خالی گرفته می‌شود.")
        return {}
    wb = openpyxl.load_workbook(META_PATH, read_only=True, data_only=True)
    rows = wb.active.iter_rows(values_only=True)
    header = [str(h).strip().lower() if h is not None else "" for h in next(rows, [])]
    if "file" not in header:
        sys.exit("metadata.xlsx باید ستونی به اسم file داشته باشد.")
    col = {name: header.index(name) for name in ("file", "title", "url") if name in header}

    meta: dict[str, dict[str, str]] = {}
    for row in rows:
        if not row or row[col["file"]] is None:
            continue
        name = str(row[col["file"]]).strip()
        meta[name] = {
            "title": str(row[col["title"]]).strip() if "title" in col and row[col["title"]] else "",
            "url": str(row[col["url"]]).strip() if "url" in col and row[col["url"]] else "",
        }
    return meta


def main() -> None:
    files = sorted(
        f for f in os.listdir(SCRIPTS_DIR)
        if f.lower().endswith(".docx") and not f.startswith("~$")
    ) if os.path.isdir(SCRIPTS_DIR) else []
    if not files:
        sys.exit("هیچ فایل .docx در پوشهٔ scripts پیدا نشد. فایل‌های خودت را آنجا بگذار.")

    meta = load_metadata()
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        separators=SEPARATORS,
    )

    chunks: list[LCDocument] = []
    for name in files:
        text = read_docx(os.path.join(SCRIPTS_DIR, name))
        if not text:
            print(f"رد شد (خالی): {name}")
            continue
        info = meta.get(name, {})
        title = info.get("title") or os.path.splitext(name)[0]
        url = info.get("url", "")
        for i, piece in enumerate(splitter.split_text(text)):
            chunks.append(LCDocument(
                page_content=piece,
                metadata={"file": name, "title": title, "url": url, "chunk": i},
            ))
    print(f"{len(files)} فایل خوانده شد و {len(chunks)} تیکه ساخته شد.")

    store = Chroma(
        collection_name=config.COLLECTION,
        embedding_function=config.embedder(),
        persist_directory=config.CHROMA_DIR,
        collection_metadata={"hnsw:space": "cosine"},
    )
    store.reset_collection()  # ایندکس قدیمی پاک می‌شود تا تکراری نشود

    for start in range(0, len(chunks), BATCH_SIZE):
        batch = chunks[start:start + BATCH_SIZE]
        store.add_documents(batch)
        print(f"امبد و ذخیره شد: {min(start + BATCH_SIZE, len(chunks))}/{len(chunks)}")

    print(f"ایندکس در {config.CHROMA_DIR} ذخیره شد.")


if __name__ == "__main__":
    main()
