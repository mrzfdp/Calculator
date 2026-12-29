"""
رابط چت گریدیو برای ایجنت هژی.

اجرا:  python app.py   → سپس آدرس http://localhost:7860 را باز کن
"""

import os

import gradio as gr

import agent
import config


def _render(result: dict) -> str:
    parts = [result["answer"]]
    if result["sources"]:
        links = []
        for s in result["sources"]:
            label = s["title"] or s["url"]
            links.append(f"- [{label}]({s['url']})" if s["url"] else f"- {label}")
        parts.append("**منبع:**\n" + "\n".join(links))
    if result["trace"]:
        steps = "\n".join(f"- {t}" for t in result["trace"])
        parts.append(f"<details><summary>مسیر ایجنت</summary>\n\n{steps}\n\n</details>")
    return "\n\n---\n\n".join(parts)


def chat(message: str, chatbot: list, pairs: list):
    if not message or not message.strip():
        return "", chatbot, pairs
    try:
        result = agent.ask(message, history=pairs)
    except Exception as e:  # noqa: BLE001 - خطا را به کاربر نشان می‌دهیم، برنامه نمی‌میرد
        result = {"answer": f"خطا: {e}", "sources": [], "trace": [], "status": "error"}
    reply = _render(result)
    chatbot = chatbot + [{"role": "user", "content": message}, {"role": "assistant", "content": reply}]
    if result["status"] == "ok":
        pairs = pairs + [(message, result["answer"])]  # حافظه: فقط جواب‌های واقعی
    return "", chatbot, pairs


def build_ui() -> gr.Blocks:
    with gr.Blocks(title="دستیار هژی") as demo:
        gr.Markdown("# دستیار هوش مصنوعی هژی\nفقط از روی ویدیوهای خودم جواب می‌دهم؛ هر جا ندانم، صادقانه می‌گویم.")
        chatbot = gr.Chatbot(type="messages", height=560)
        box = gr.Textbox(placeholder="سؤالت را بپرس...", label="سؤال")
        pairs = gr.State([])
        box.submit(chat, inputs=[box, chatbot, pairs], outputs=[box, chatbot, pairs])
    return demo


if __name__ == "__main__":
    if not config.API_KEY:
        print("هشدار: NVIDIA_API_KEY در .env نیست؛ جواب‌ها کار نمی‌کنند.")
    if not os.path.isdir(config.CHROMA_DIR):
        print("هشدار: ایندکس پیدا نشد. اول `python ingest.py` را اجرا کن.")
    build_ui().launch(server_name="0.0.0.0", server_port=7860)
