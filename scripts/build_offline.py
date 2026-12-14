"""Membuat versi offline satu berkas HTML (tanpa Python, tanpa internet).

Antarmuka yang sama (web/) digabung dengan mesin analisis JavaScript (offline/engine.js),
penghubung API (offline/adapter.js), model klasifikasi (offline/model.json), data contoh
phantom, dan panduan. Hasilnya satu berkas yang cukup dibuka dengan klik dua kali di
Chrome, Edge, atau Firefox.

Pemakaian:
    python scripts/export_model_js.py     # bila model berubah
    python scripts/build_offline.py       # -> offline/Evaluasi-Tumor-Otak-offline.html
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import __version__  # noqa: E402

WEB, OFF = ROOT / "web", ROOT / "offline"
OUT = OFF / "Evaluasi-Tumor-Otak-offline.html"
SAMPLES = ["contoh-glioblastoma", "contoh-meningioma", "contoh-metastasis", "contoh-hipofisis"]


def sub(text: str, old: str, new: str, name: str, count: int | None = None) -> str:
    n = text.count(old)
    if n == 0 or (count is not None and n != count):
        raise SystemExit(f"Pola untuk {name} tidak ditemukan ({n}x): {old[:60]!r}. Perbarui build_offline.py.")
    return text.replace(old, new)


def js_safe(text: str) -> str:
    return text.replace("</script", "<\\/script").replace("<!--", "<\\!--")


def main():
    html = (WEB / "index.html").read_text("utf-8")
    css = (WEB / "styles.css").read_text("utf-8")
    app = (WEB / "app.js").read_text("utf-8")
    proses = (WEB / "proses.js").read_text("utf-8")

    # Gambar irisan dibuat di browser: src diganti data-api-src, lalu diisi oleh adapter.js
    app = sub(app, 'src="${base}', 'data-api-src="${base}', "irisan app.js", 2)
    app = sub(app, 'src="/api/cases/', 'data-api-src="/api/cases/', "thumbnail app.js", 2)
    proses = sub(proses, 'src="${base}', 'data-api-src="${base}', "irisan proses.js", 1)
    app = sub(app, '${S.info?.nibabel ? "nibabel terpasang."',
              '${S.info?.offline ? "Pembaca NIfTI-1 bawaan browser (.nii dan .nii.gz)." : S.info?.nibabel ? "nibabel terpasang."',
              "teks pembaca NIfTI", 1)
    app = sub(app, "Hasil analisis tersimpan di sini. Folder ini tidak ikut diunggah ke GitHub (.gitignore).",
              "Versi offline: kasus tersimpan di browser ini saja, tidak dikirim ke mana pun.", "teks folder data", 1)

    model = (OFF / "model.json").read_text("utf-8")
    samples = {}
    for s in SAMPLES:
        d = ROOT / "sample_data" / s
        samples[s] = {k: base64.b64encode((d / f"{k}.nii.gz").read_bytes()).decode()
                      for k in ("t1c", "flair", "label") if (d / f"{k}.nii.gz").exists()}
    panduan = (ROOT / "docs" / "PANDUAN-PENGGUNAAN.md").read_text("utf-8")
    panduan = ("> [!NOTE]\n> Anda memakai **versi offline**: cukup buka berkas HTML ini di browser, tanpa Python dan "
               "tanpa internet. Kasus tersimpan di browser ini. Untuk segmentasi nnU-Net, pakai versi Python (`run.bat`).\n\n"
               + panduan)

    data = (f"window.OFFLINE_MODEL={model};\n"
            f"window.OFFLINE_SAMPLES={json.dumps(samples)};\n"
            f"window.OFFLINE_PANDUAN={json.dumps(panduan, ensure_ascii=False)};\n")
    scripts = "\n".join(f"<script>\n{js_safe(t)}\n</script>" for t in (
        data, (OFF / "engine.js").read_text("utf-8"), (OFF / "adapter.js").read_text("utf-8"), app, proses))

    html = sub(html, '<link rel="stylesheet" href="styles.css">', f"<style>\n{css}\n</style>", "stylesheet", 1)
    html = sub(html, '<script src="app.js"></script>\n<script src="proses.js"></script>', scripts, "script", 1)
    html = sub(html, "<title>Evaluasi Tumor Otak</title>", f"<title>Evaluasi Tumor Otak (offline {__version__})</title>", "judul", 1)
    OUT.write_text(html, "utf-8")
    print(f"Versi offline dibuat: {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
