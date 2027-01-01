import asyncio
import json
import threading
import time
from typing import Iterable, List, Optional, Set, Tuple, Union


class RealtimeEventBus:
    """
    Bộ phát sự kiện thời gian thực nhẹ (in-process) dùng Server-Sent Events (SSE).
    Hỗ trợ gọi publish() an toàn từ cả route đồng bộ (threadpool) lẫn async middleware.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: Set[Tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()
        self._seq: int = 0

    def subscribe(self) -> Tuple[asyncio.AbstractEventLoop, asyncio.Queue]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue = asyncio.Queue(maxsize=64)
        sub = (loop, queue)
        with self._lock:
            self._subscribers.add(sub)
        return sub

    def unsubscribe(self, sub: Tuple[asyncio.AbstractEventLoop, asyncio.Queue]) -> None:
        with self._lock:
            self._subscribers.discard(sub)

    @staticmethod
    def _enqueue_latest(queue: asyncio.Queue, item: Optional[str]) -> None:
        try:
            queue.put_nowait(item)
        except asyncio.QueueFull:
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
            try:
                queue.put_nowait(item)
            except asyncio.QueueFull:
                pass

    def publish(self, topics: Union[str, Iterable[str]], source: str = "") -> int:
        if isinstance(topics, str):
            topic_list: List[str] = [topics]
        else:
            topic_list = sorted({str(t).strip() for t in topics if str(t).strip()})
        if not topic_list:
            return 0

        with self._lock:
            self._seq += 1
            seq = self._seq
            subs = list(self._subscribers)

        if not subs:
            return 0

        payload = json.dumps(
            {
                "seq": seq,
                "topics": topic_list,
                "source": source,
                "ts": int(time.time() * 1000),
            },
            ensure_ascii=False,
        )

        delivered = 0
        for loop, queue in subs:
            if loop.is_closed():
                self.unsubscribe((loop, queue))
                continue
            try:
                loop.call_soon_threadsafe(self._enqueue_latest, queue, payload)
                delivered += 1
            except RuntimeError:
                self.unsubscribe((loop, queue))
        return delivered

    def shutdown(self) -> None:
        with self._lock:
            subs = list(self._subscribers)
            self._subscribers.clear()
        for loop, queue in subs:
            if not loop.is_closed():
                try:
                    loop.call_soon_threadsafe(self._enqueue_latest, queue, None)
                except RuntimeError:
                    pass


realtime_bus = RealtimeEventBus()
