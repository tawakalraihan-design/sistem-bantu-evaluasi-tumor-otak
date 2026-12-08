"""Jalankan aplikasi: python -m evaltumor [--port 8000] [--no-browser]"""
import argparse
import threading
import webbrowser


def main():
    ap = argparse.ArgumentParser(description="Sistem Bantu Evaluasi Tumor Otak pada MRI")
    ap.add_argument("--host", default="127.0.0.1", help="Alamat server (bawaan 127.0.0.1, hanya komputer ini)")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--no-browser", action="store_true", help="Jangan membuka browser otomatis")
    a = ap.parse_args()

    import uvicorn
    from .server import app

    url = f"http://{a.host}:{a.port}"
    print(f"\n  Sistem Bantu Evaluasi Tumor Otak berjalan di {url}\n  Tekan Ctrl+C untuk berhenti.\n")
    if not a.no_browser:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    uvicorn.run(app, host=a.host, port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
