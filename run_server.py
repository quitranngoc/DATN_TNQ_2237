import sys
import uvicorn

if __name__ == "__main__":
    print("=" * 60)
    print("🌱 Đang khởi chạy máy chủ FastAPI cho HOA NÔNG SEEDLINGS...")
    print("📍 Trang web bán hàng:   http://127.0.0.1:8000")
    print("📑 Tài liệu API Swagger: http://127.0.0.1:8000/docs")
    print("📚 Tài liệu API ReDoc:   http://127.0.0.1:8000/redoc")
    print("=" * 60)
    
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
