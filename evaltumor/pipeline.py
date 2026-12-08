"""Alur analisis satu kasus: muat MRI -> segmentasi -> fitur -> klasifikasi -> simpan."""
from __future__ import annotations

import json
import re
import shutil
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

import numpy as np

from . import classifier, features, midline, nifti, segmentation

DISCLAIMER = ("Hasil ini berasal dari prototipe penelitian dan bukan diagnosis. "
              "Keputusan klinis tetap pada dokter yang berwenang.")


class Store:
    """Penyimpanan kasus di folder data/cases/<id>/ (result.json + volumes.npz)."""

    def __init__(self, root: Path):
        self.root = Path(root)
        self.cases = self.root / "cases"
        self.cases.mkdir(parents=True, exist_ok=True)
        self.settings_path = self.root / "settings.json"
        self._cache = {}

    # ---------- pengaturan ----------
    def settings(self) -> dict:
        s = {"ambang_keyakinan": 0.6}
        if self.settings_path.exists():
            try:
                s.update(json.loads(self.settings_path.read_text("utf-8")))
            except Exception:
                pass
        return s

    def save_settings(self, data: dict) -> dict:
        s = self.settings()
        if "ambang_keyakinan" in data:
            s["ambang_keyakinan"] = float(min(max(float(data["ambang_keyakinan"]), 0.3), 0.95))
        self.settings_path.write_text(json.dumps(s, indent=2), "utf-8")
        return s

    # ---------- kasus ----------
    def new_id(self, name: str) -> str:
        base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:30] or "kasus"
        return f"{datetime.now():%Y%m%d-%H%M%S}-{base}-{uuid.uuid4().hex[:4]}"

    def path(self, cid: str) -> Path:
        if not re.fullmatch(r"[a-z0-9\-]+", cid):
            raise KeyError(cid)
        p = self.cases / cid
        if not p.exists():
            raise KeyError(cid)
        return p

    def list(self) -> list:
        out = []
        for d in sorted(self.cases.iterdir(), reverse=True):
            f = d / "result.json"
            if f.exists():
                try:
                    r = json.loads(f.read_text("utf-8"))
                except Exception:
                    continue
                item = {k: r.get(k) for k in ("id", "nama", "dibuat", "segmentasi", "prediksi", "ringkasan")}
                item["pusat"] = (r.get("info") or {}).get("pusat_lesi_terbesar")
                out.append(item)
        return out

    def result(self, cid: str) -> dict:
        return json.loads((self.path(cid) / "result.json").read_text("utf-8"))

    def write_result(self, cid: str, r: dict):
        (self.path(cid) / "result.json").write_text(json.dumps(r, indent=2, ensure_ascii=False), "utf-8")

    def volumes(self, cid: str) -> dict:
        if cid not in self._cache:
            with np.load(self.path(cid) / "volumes.npz") as z:
                self._cache = {cid: {k: z[k] for k in z.files}}
        return self._cache[cid]

    def delete(self, cid: str):
        shutil.rmtree(self.path(cid))
        self._cache.pop(cid, None)


def _to_uint8(img: np.ndarray, brain: np.ndarray) -> np.ndarray:
    v = img[brain] if brain.any() else img[img > 0]
    lo, hi = (np.percentile(v, [0.5, 99.5]) if v.size else (0, 1))
    out = np.clip((img - lo) / max(hi - lo, 1e-6), 0, 1) * 255
    return out.astype(np.uint8)


def summarize(feat: dict, info: dict, pred: dict) -> str:
    n = int(feat.get("jumlah_lesi") or 0)
    if n == 0:
        return "Tidak ada lesi yang terdeteksi."
    d = lambda v: f"{v:.1f}".replace(".", ",")
    s = f"{n} lesi, volume total {d(feat['volume_tumor_ml'])} mL, {info['wilayah'].lower()}"
    if feat.get("volume_edema_ml") is not None:
        s += f", edema {d(feat['volume_edema_ml'])} mL"
    return s + "."


def classify(store: Store, models_dir: Path, r: dict) -> dict:
    model = classifier.load_model(models_dir)
    f = {k: (float("nan") if v is None else float(v)) for k, v in r["fitur"].items()}
    pred = model.predict(f, store.settings()["ambang_keyakinan"])
    r["prediksi"] = {k: pred[k] for k in ("kelas", "nama", "keyakinan", "alasan") if k in pred}
    if "kandidat" in pred:
        r["prediksi"]["kandidat"] = pred["kandidat"]
    r["probabilitas"] = pred["probabilitas"]
    r["kontribusi"] = pred["kontribusi"]
    r["model"] = {"sumber": model.source, "keterangan": model.description}
    r["ringkasan"] = summarize(r["fitur"], r["info"], pred)
    return r


def analyze(store: Store, models_dir: Path, *, name: str, t1c_path: Path,
            flair_path: Optional[Path] = None, t2_path: Optional[Path] = None,
            mask_path: Optional[Path] = None, mode: str = "baseline",
            convention: str = "brats", notes: str = "", source: str = "unggahan") -> dict:
    t0 = time.time()
    t1c = nifti.load(t1c_path)
    flair = nifti.load(flair_path) if flair_path else None
    t2 = nifti.load(t2_path) if t2_path else None
    for label, vol in (("FLAIR", flair), ("T2", t2)):
        if vol is not None and vol.data.shape != t1c.data.shape:
            raise ValueError(f"Ukuran {label} {vol.data.shape} berbeda dengan T1c {t1c.data.shape}. "
                             "Sejajarkan (registrasi) dulu, misalnya dengan 3D Slicer.")
    edema_src = flair if flair is not None else t2

    if mode == "mask":
        if not mask_path:
            raise ValueError("Mode 'mask' membutuhkan berkas mask.")
        mask = nifti.load(mask_path)
        seg = segmentation.from_mask(mask.data, t1c.data, convention)
    elif mode == "nnunet":
        paths = {"t1c": t1c_path, "flair": flair_path, "t2": t2_path}
        seg = segmentation.nnunet(paths, t1c.data, convention)
    else:
        seg = segmentation.baseline(t1c.data, edema_src.data if edema_src else None, t1c.spacing)

    ext = features.extract(seg, t1c.data, t1c.spacing)
    cid = store.new_id(name or "kasus")
    d = store.cases / cid
    d.mkdir(parents=True)
    label = np.zeros(t1c.data.shape, np.uint8)
    if seg.edema is not None:
        label[seg.edema] = 2
    label[seg.tumor] = 1
    vols = {"t1c": _to_uint8(t1c.data, seg.brain), "label": label}
    if flair is not None:
        vols["flair"] = _to_uint8(flair.data, seg.brain)
    if t2 is not None:
        vols["t2"] = _to_uint8(t2.data, seg.brain)
    np.savez_compressed(d / "volumes.npz", **vols)

    sekuens = ["T1c"] + (["FLAIR"] if flair is not None else []) + (["T2"] if t2 is not None else [])
    r = {
        "id": cid,
        "nama": name or cid,
        "dibuat": datetime.now().isoformat(timespec="seconds"),
        "sumber": source,
        "sekuens": sekuens,
        "dimensi": list(t1c.data.shape),
        "spacing_mm": [round(s, 4) for s in t1c.spacing],
        "segmentasi": {"metode": seg.method, "catatan": seg.note},
        "fitur": features.to_jsonable(ext["fitur"]),
        "info": ext["info"],
        "midline": None,
        "catatan": notes,
        "disclaimer": DISCLAIMER,
    }
    classify(store, models_dir, r)
    r["durasi_detik"] = round(time.time() - t0, 2)
    store.write_result(cid, r)
    return r


def set_midline(store: Store, models_dir: Path, cid: str, z: int, anterior, posterior, septum) -> dict:
    r = store.result(cid)
    sp = r["spacing_mm"]
    m = midline.shift_mm(anterior, posterior, septum, sp[:2])
    m.update({"irisan_z": int(z), "anterior": list(map(float, anterior)),
              "posterior": list(map(float, posterior)), "septum": list(map(float, septum))})
    r["midline"] = m
    r["fitur"]["midline_shift_mm"] = m["mm"]
    classify(store, models_dir, r)
    store.write_result(cid, r)
    return r


def clear_midline(store: Store, models_dir: Path, cid: str) -> dict:
    r = store.result(cid)
    r["midline"] = None
    r["fitur"]["midline_shift_mm"] = None
    classify(store, models_dir, r)
    store.write_result(cid, r)
    return r


def reclassify_all(store: Store, models_dir: Path):
    for c in store.list():
        r = store.result(c["id"])
        classify(store, models_dir, r)
        store.write_result(c["id"], r)
