import threading
import time
from datetime import datetime
from typing import Optional, Set, Tuple

from backend.services.article_rss_service import rss_news_service


class RssAutoScheduler:
    """
    Bộ lập lịch nhẹ chạy nền trong tiến trình FastAPI (không cần Redis/APScheduler ngoài).
    Tự động kích hoạt Luồng 1 (RSS Tin tức) theo các khung giờ cấu hình (mặc định: 7h, 12h, 17h).
    """

    def __init__(self) -> None:
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._executed_slots: Set[Tuple[str, int]] = set()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, name="HoaNongRssScheduler", daemon=True)
        self._thread.start()
        print("[RSS Scheduler] Đã khởi động lịch tự động quét tin tức (mặc định 07:00, 12:00, 17:00).")

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2)

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                now = datetime.now()
                cfg = rss_news_service.get_config()
                if cfg.get("tuDongQuetTin"):
                    hours = cfg.get("gioQuetTuDong") or [7, 12, 17]
                    slot = (now.strftime("%Y-%m-%d"), now.hour)
                    # Chỉ kích hoạt trong 5 phút đầu của mỗi khung giờ mục tiêu (VD 07:00–07:05)
                    if now.hour in hours and now.minute < 5 and slot not in self._executed_slots:
                        self._executed_slots.add(slot)
                        # Giới hạn bộ nhớ set slot cũ
                        if len(self._executed_slots) > 30:
                            self._executed_slots = {slot}
                        print(f"[RSS Scheduler] Kích hoạt quét RSS tự động lúc {now.strftime('%d/%m/%Y %H:%M')}...")
                        rss_news_service.run_rss_pipeline(trigger="TuDong")
            except Exception as exc:
                print(f"[RSS Scheduler] Lỗi kiểm tra chu kỳ: {exc}")

            self._stop_event.wait(30)


rss_scheduler = RssAutoScheduler()
