"""Server web lokal (Starlette). Hanya mendengarkan 127.0.0.1 secara bawaan."""
from __future__ import annotations

import csv
import io
import json
import os
import shutil
import tempfile
from pathlib import Path

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from . import __version__, classifier, nifti, phantom, pipeline, render, segmentation
from .features import FEATURE_INFO, FEATURES

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
MODELS = Path(os.environ.get("EVALTUMOR_MODELS", ROOT / "models"))
DATA = Path(os.environ.get("EVALTUMOR_DATA", ROOT / "data"))
SAMPLES = ROOT / "sample_data"

store = pipeline.Store(DATA)


def err(msg, code=400):
    return JSONResponse({"error": msg}, status_code=code)


async def info(request: Request):
    m = classifier.load_model(MODELS)
    return JSONResponse({
        "versi": __version__,
        "model": {"sumber": m.source, "keterangan": m.description},
        "nibabel": nifti._nib is not None,
        "nnunet": segmentation.nnunet_available(),
        "folder_data": str(DATA),
        "fitur": [{"id": k, "label": FEATURE_INFO[k][0], "satuan": FEATURE_INFO[k][1],
                   "penjelasan": FEATURE_INFO[k][2]} for k in FEATURES],
        "kelas": classifier.NAMA_KELAS,
        "pengaturan": store.settings(),
        "disclaimer": pipeline.DISCLAIMER,
    })


async def samples(request: Request):
    out = []
    for name, desc in phantom.CASES.items():
        d = SAMPLES / name
        out.append({"id": name, "keterangan": desc, "ada": (d / "t1c.nii.gz").exists(),
                    "sekuens": ["T1c"] + (["FLAIR"] if (d / "flair.nii.gz").exists() else [])})
    return JSONResponse(out)


async def analyze_sample(request: Request):
    body = await request.json()
    name = body.get("id", "")
    mode = body.get("mode", "baseline")
    d = SAMPLES / name
    if name not in phantom.CASES or not (d / "t1c.nii.gz").exists():
        return err("Data contoh tidak ditemukan. Jalankan: python scripts/make_sample_data.py", 404)
    flair = d / "flair.nii.gz"
    try:
        r = pipeline.analyze(store, MODELS, name=name.replace("-", " ").title(), t1c_path=d / "t1c.nii.gz",
                             flair_path=flair if flair.exists() else None,
                             mask_path=d / "label.nii.gz" if mode == "mask" else None, mode=mode,
                             convention="brats", source="data contoh (phantom sintetis)")
    except Exception as e:
        return err(f"Analisis gagal: {e}")
    return JSONResponse(r)


async def analyze(request: Request):
    form = await request.form()
    tmp = Path(tempfile.mkdtemp(prefix="evaltumor-"))
    try:
        paths = {}
        for key in ("t1c", "flair", "t2", "mask"):
            up = form.get(key)
            if up is None or not getattr(up, "filename", ""):
                continue
            fname = up.filename.lower()
            if not (fname.endswith(".nii") or fname.endswith(".nii.gz")):
                return err(f"Berkas {key.upper()} harus berformat .nii atau .nii.gz.")
            p = tmp / (key + (".nii.gz" if fname.endswith(".gz") else ".nii"))
            with p.open("wb") as fh:
                shutil.copyfileobj(up.file, fh)
            paths[key] = p
        if "t1c" not in paths:
            return err("Berkas T1 dengan kontras (T1c) wajib diunggah.")
        mode = form.get("mode") or "baseline"
        r = pipeline.analyze(store, MODELS, name=(form.get("nama") or "Kasus tanpa nama").strip()[:80],
                             t1c_path=paths["t1c"], flair_path=paths.get("flair"), t2_path=paths.get("t2"),
                             mask_path=paths.get("mask"), mode=mode, convention=form.get("konvensi") or "brats",
                             notes=(form.get("catatan") or "")[:4000])
        return JSONResponse(r)
    except Exception as e:
        return err(f"Analisis gagal: {e}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


async def cases(request: Request):
    return JSONResponse(store.list())


async def case(request: Request):
    cid = request.path_params["cid"]
    try:
        if request.method == "DELETE":
            store.delete(cid)
            return JSONResponse({"ok": True})
        return JSONResponse(store.result(cid))
    except KeyError:
        return err("Kasus tidak ditemukan.", 404)


async def slice_png(request: Request):
    cid = request.path_params["cid"]
    q = request.query_params
    axis = q.get("axis", "aksial")
    layer = q.get("layer", "t1c")
    if axis not in render.AXES:
        return err("Sumbu tidak dikenal.")
    try:
        vols = store.volumes(cid)
    except KeyError:
        return err("Kasus tidak ditemukan.", 404)
    if layer == "depth":
        if "brain" not in vols:
            return err("Analisis ulang kasus ini untuk melihat peta kedalaman.", 404)
        if "_depth" not in vols:
            from scipy import ndimage as ndi
            sp = store.result(cid)["spacing_mm"]
            vols["_depth"] = ndi.distance_transform_edt(vols["brain"] > 0, sampling=sp).astype("float32")
            vols["_depth_max"] = float(vols["_depth"].max())
    elif layer not in vols:
        return err("Layer tidak tersedia. Analisis ulang kasus ini dengan versi terbaru.", 404)
    ax = render.AXES[axis]
    raw = q.get("i", "")
    idx = int(raw) if raw.lstrip("-").isdigit() else vols[layer].shape[ax] // 2
    if layer == "label":
        data = render.png_label(vols[layer], axis, idx)
    elif layer == "brain":
        data = render.png_mask(vols[layer], axis, idx)
    elif layer == "depth":
        data = render.png_depth(vols["_depth"], axis, idx, vols["_depth_max"])
    else:
        data = render.png_gray(vols[layer], axis, idx)
    return Response(data, media_type="image/png", headers={"Cache-Control": "max-age=3600"})


async def set_midline(request: Request):
    cid = request.path_params["cid"]
    try:
        if request.method == "DELETE":
            return JSONResponse(pipeline.clear_midline(store, MODELS, cid))
        b = await request.json()
        r = pipeline.set_midline(store, MODELS, cid, b["z"], b["anterior"], b["posterior"], b["septum"])
        return JSONResponse(r)
    except KeyError:
        return err("Kasus tidak ditemukan.", 404)
    except Exception as e:
        return err(f"Gagal menghitung midline shift: {e}")


async def set_notes(request: Request):
    cid = request.path_params["cid"]
    try:
        b = await request.json()
        r = store.result(cid)
        r["catatan"] = str(b.get("catatan", ""))[:4000]
        if "nama" in b and str(b["nama"]).strip():
            r["nama"] = str(b["nama"]).strip()[:80]
        store.write_result(cid, r)
        return JSONResponse(r)
    except KeyError:
        return err("Kasus tidak ditemukan.", 404)


async def export(request: Request):
    cid = request.path_params["cid"]
    fmt = request.path_params["fmt"]
    try:
        r = store.result(cid)
    except KeyError:
        return err("Kasus tidak ditemukan.", 404)
    if fmt not in ("json", "csv"):
        return err("Format ekspor tidak dikenal.", 404)
    if fmt == "json":
        return Response(json.dumps(r, indent=2, ensure_ascii=False), media_type="application/json",
                        headers={"Content-Disposition": f'attachment; filename="{cid}.json"'})
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "nama", "prediksi", "keyakinan", *FEATURES])
    p = r.get("prediksi") or {}
    w.writerow([r["id"], r["nama"], p.get("nama"), p.get("keyakinan"), *[r["fitur"].get(k) for k in FEATURES]])
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{cid}.csv"'})


async def model_stats(request: Request):
    m = classifier.load_model(MODELS)
    return JSONResponse({"sumber": m.source, "persentil": getattr(m, "class_stats", None),
                         "fitur": FEATURES, "kelas": classifier.KELAS})


async def panduan(request: Request):
    f = ROOT / "docs" / "PANDUAN-PENGGUNAAN.md"
    if not f.exists():
        return err("Berkas panduan tidak ditemukan.", 404)
    return Response(f.read_text("utf-8"), media_type="text/markdown; charset=utf-8")


async def settings(request: Request):
    if request.method == "POST":
        s = store.save_settings(await request.json())
        pipeline.reclassify_all(store, MODELS)
        return JSONResponse(s)
    return JSONResponse(store.settings())


routes = [
    Route("/api/info", info),
    Route("/api/samples", samples),
    Route("/api/analyze-sample", analyze_sample, methods=["POST"]),
    Route("/api/analyze", analyze, methods=["POST"]),
    Route("/api/cases", cases),
    Route("/api/cases/{cid}", case, methods=["GET", "DELETE"]),
    Route("/api/cases/{cid}/slice", slice_png),
    Route("/api/cases/{cid}/midline", set_midline, methods=["POST", "DELETE"]),
    Route("/api/cases/{cid}/notes", set_notes, methods=["POST"]),
    Route("/api/cases/{cid}/export.{fmt:str}", export),
    Route("/api/settings", settings, methods=["GET", "POST"]),
    Route("/api/panduan", panduan),
    Route("/api/model-stats", model_stats),
    Mount("/", StaticFiles(directory=str(WEB), html=True)),
]

app = Starlette(routes=routes)
