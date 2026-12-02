import os
from contextlib import contextmanager
from typing import Dict, Any
import pymysql
from pymysql.cursors import DictCursor
from dotenv import load_dotenv

# Tải biến môi trường từ file .env ở thư mục gốc dự án (ưu tiên .env hơn biến môi trường OS cũ)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "19052004")
DB_NAME = os.getenv("DB_NAME", "hoanong_erd_1")


def get_connection():
    """Tạo kết nối mới tới cơ sở dữ liệu MySQL (mặc định hoanong_erd_1)."""
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
        connect_timeout=5,
    )


@contextmanager
def db_cursor(commit: bool = False):
    """Context manager quản lý connection/cursor và tự động commit hoặc rollback."""
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            yield cursor
        if commit:
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def test_connection() -> Dict[str, Any]:
    """Kiểm tra trạng thái kết nối tới cơ sở dữ liệu MySQL hiện tại."""
    try:
        with db_cursor() as cur:
            cur.execute("SELECT DATABASE() AS db_name, VERSION() AS version")
            info = cur.fetchone()
            cur.execute("SELECT COUNT(*) AS total FROM GiongCayTrong")
            prod_count = cur.fetchone()["total"]
        return {
            "connected": True,
            "database": info["db_name"],
            "mysqlVersion": info["version"],
            "productsCount": prod_count,
        }
    except Exception as exc:
        return {
            "connected": False,
            "database": DB_NAME,
            "error": str(exc),
        }
