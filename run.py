#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""نقطه ورود بازو: python run.py [--polling|--webhook]"""
import argparse
import threading

from bale_bot.auth import AuthService
from bale_bot.bale_client import BaleClient
from bale_bot.config import Config
from bale_bot.db import Database
from bale_bot.handlers import BotHandler
from bale_bot.server import scheduler_loop, serve


def main():
    parser = argparse.ArgumentParser(description="بازوی هوشمند سازمانی بله")
    parser.add_argument("--polling", action="store_true", help="حالت Long Polling (پیش‌فرض، بدون نیاز به دامنه)")
    parser.add_argument("--webhook", action="store_true", help="حالت وب‌هوک (نیاز به PUBLIC_BASE_URL)")
    parser.add_argument("--port", type=int, default=None)
    args = parser.parse_args()

    config = Config.from_env()
    if args.port:
        config.port = args.port
    if args.webhook:
        config.mode = "webhook"
    elif args.polling:
        config.mode = "polling"

    if not config.bale_bot_token:
        raise SystemExit("⛔ متغیر محیطی BALE_BOT_TOKEN تنظیم نشده است. فایل .env.example را ببینید.")

    db = Database(config.db_path)
    auth = AuthService(db)
    if auth.bootstrap(config):
        print("[init] مدیر اولیه ساخته شد.")
    client = BaleClient(config.bale_bot_token, config.bale_api_base)
    handler = BotHandler(db, client, config, auth)

    threading.Thread(target=scheduler_loop, args=(db, client, config, auth), daemon=True).start()

    if config.mode == "webhook":
        if not config.public_base_url:
            raise SystemExit("⛔ در حالت وب‌هوک، PUBLIC_BASE_URL لازم است.")
        secret_part = f"/{config.webhook_secret}" if config.webhook_secret else ""
        url = f"{config.public_base_url.rstrip('/')}/webhook{secret_part}"
        print(f"[init] setWebhook -> {url}")
        print(client.set_webhook(url))
        serve(db, handler, config, auth)
    else:
        print("[init] polling mode — getUpdates")
        print(client.get_me())
        offset = None
        while True:
            try:
                resp = client.get_updates(offset=offset, timeout=25)
                for update in resp.get("result", []):
                    offset = update["update_id"] + 1
                    try:
                        handler.handle_update(update)
                    except Exception as e:
                        print(f"[polling] handle error: {e}")
            except Exception as e:
                print(f"[polling] error: {e} — retry in 5s")
                import time
                time.sleep(5)


if __name__ == "__main__":
    main()
