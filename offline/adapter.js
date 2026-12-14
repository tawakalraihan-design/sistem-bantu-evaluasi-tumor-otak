/* Penghubung versi offline: menjawab permintaan /api/... dari antarmuka (web/app.js,
 * web/proses.js) dengan EvalEngine di browser, sehingga antarmuka yang sama dapat
 * dipakai tanpa server Python. Kasus disimpan di IndexedDB browser ini.
 *
 * Data yang disisipkan saat build (scripts/build_offline.py):
 *   window.OFFLINE_MODEL    model klasifikasi (offline/model.json)
 *   window.OFFLINE_SAMPLES  data contoh phantom, base64 per berkas
 *   window.OFFLINE_PANDUAN  isi docs/PANDUAN-PENGGUNAAN.md
 */
(function () {
  "use strict";
  const E = window.EvalEngine;
  const model = E.makeModel(window.OFFLINE_MODEL);
  const SAMPLES = window.OFFLINE_SAMPLES || {};
  const SAMPLE_DESC = {
    "contoh-glioblastoma": "Satu lesi besar intra-aksial dengan inti nekrotik dan edema luas",
    "contoh-meningioma": "Satu lesi berbatas tegas menempel pada selaput otak, edema ringan",
    "contoh-metastasis": "Tiga lesi kecil di daerah perifer dengan edema yang luas",
    "contoh-hipofisis": "Lesi kecil di daerah sella, tanpa sekuens FLAIR",
  };

  /* ---------------- penyimpanan (IndexedDB) ---------------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const rq = indexedDB.open("evaltumor-offline", 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore("hasil"); rq.result.createObjectStore("volume"); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(new Error("Penyimpanan browser tidak dapat dibuka. Hindari mode penyamaran (incognito)."));
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      const rq = fn(s);
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = () => rej(t.error || new Error("Gagal menyimpan ke browser."));
    });
  }
  const getR = (id) => tx("hasil", "readonly", (s) => s.get(id));
  const putR = (r) => tx("hasil", "readwrite", (s) => s.put(r, r.id));
  const allR = () => tx("hasil", "readonly", (s) => s.getAll());
  const volCache = new Map();
  async function getV(id) {
    if (volCache.has(id)) return volCache.get(id);
    const v = await tx("volume", "readonly", (s) => s.get(id));
    if (v) { volCache.set(id, v); if (volCache.size > 6) volCache.delete(volCache.keys().next().value); }
    return v;
  }
  const putV = (id, v) => { volCache.set(id, v); return tx("volume", "readwrite", (s) => s.put(v, id)); };
  async function delCase(id) {
    volCache.delete(id);
    await tx("hasil", "readwrite", (s) => s.delete(id));
    await tx("volume", "readwrite", (s) => s.delete(id));
  }

  const settings = () => {
    let a = 0.6;
    try { const v = parseFloat(localStorage.getItem("offline_ambang")); if (Number.isFinite(v)) a = v; } catch (e) { /* abaikan */ }
    return { ambang_keyakinan: a };
  };

  /* ---------------- jawaban API ---------------- */
  class ApiError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
  const b64buf = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
  const idle = () => new Promise((r) => setTimeout(r, 40)); // beri waktu garis progres tampil

  async function saveNew({ result, volumes }) { await putV(result.id, volumes); await putR(result); return result; }

  const routes = [
    ["GET", /^\/api\/info$/, async () => ({
      versi: E.VERSI,
      model: { sumber: model.sumber, keterangan: model.keterangan },
      nibabel: false, nnunet: false, offline: true,
      folder_data: "Penyimpanan browser ini (IndexedDB). Hapus data situs di browser = semua kasus terhapus.",
      fitur: E.FEATURES.map((k) => ({ id: k, label: E.FEATURE_INFO[k][0], satuan: E.FEATURE_INFO[k][1], penjelasan: E.FEATURE_INFO[k][2] })),
      kelas: E.NAMA_KELAS, pengaturan: settings(), disclaimer: E.DISCLAIMER,
    })],
    ["GET", /^\/api\/samples$/, async () => Object.keys(SAMPLE_DESC).map((id) => ({
      id, keterangan: SAMPLE_DESC[id], ada: !!(SAMPLES[id] && SAMPLES[id].t1c),
      sekuens: ["T1c"].concat(SAMPLES[id] && SAMPLES[id].flair ? ["FLAIR"] : []),
    }))],
    ["POST", /^\/api\/analyze-sample$/, async (m, body) => {
      const s = SAMPLES[body.id];
      if (!s || !s.t1c) throw new ApiError("Data contoh tidak ditemukan.", 404);
      await idle();
      const nama = body.id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      return saveNew(await E.analyze(model, {
        t1c: b64buf(s.t1c), flair: s.flair ? b64buf(s.flair) : null, mask: body.mode === "mask" ? b64buf(s.label) : null,
        mode: body.mode || "baseline", konvensi: "brats", nama, sumber: "data contoh (phantom sintetis)", ambang: settings().ambang_keyakinan,
      }));
    }],
    ["POST", /^\/api\/analyze$/, async (m, body, fd) => {
      const files = {};
      for (const k of ["t1c", "flair", "t2", "mask"]) {
        const f = fd.get(k);
        if (!f || !f.name) continue;
        const n = f.name.toLowerCase();
        if (!n.endsWith(".nii") && !n.endsWith(".nii.gz")) throw new ApiError(`Berkas ${k.toUpperCase()} harus berformat .nii atau .nii.gz.`);
        files[k] = await f.arrayBuffer();
      }
      if (!files.t1c) throw new ApiError("Berkas T1 dengan kontras (T1c) wajib diunggah.");
      await idle();
      return saveNew(await E.analyze(model, {
        ...files, mode: fd.get("mode") || "baseline", konvensi: fd.get("konvensi") || "brats",
        nama: String(fd.get("nama") || "Kasus tanpa nama").trim().slice(0, 80), catatan: String(fd.get("catatan") || "").slice(0, 4000),
        ambang: settings().ambang_keyakinan,
      }));
    }],
    ["GET", /^\/api\/cases$/, async () => (await allR()).sort((a, b) => (a.id < b.id ? 1 : -1)).map((r) => ({
      id: r.id, nama: r.nama, dibuat: r.dibuat, segmentasi: r.segmentasi, prediksi: r.prediksi, ringkasan: r.ringkasan,
      pusat: (r.info || {}).pusat_lesi_terbesar || null,
    }))],
    ["GET", /^\/api\/cases\/([^/]+)$/, async (m) => { const r = await getR(m[1]); if (!r) throw new ApiError("Kasus tidak ditemukan.", 404); return r; }],
    ["DELETE", /^\/api\/cases\/([^/]+)$/, async (m) => { await delCase(m[1]); return { ok: true }; }],
    ["POST", /^\/api\/cases\/([^/]+)\/midline$/, async (m, b) => {
      const r = await getR(m[1]);
      if (!r) throw new ApiError("Kasus tidak ditemukan.", 404);
      const ml = E.shiftMm(b.anterior, b.posterior, b.septum, r.spacing_mm.slice(0, 2));
      Object.assign(ml, { irisan_z: Math.trunc(b.z), anterior: b.anterior.map(Number), posterior: b.posterior.map(Number), septum: b.septum.map(Number) });
      r.midline = ml; r.fitur.midline_shift_mm = ml.mm;
      E.classify(model, r, settings().ambang_keyakinan);
      await putR(r); return r;
    }],
    ["DELETE", /^\/api\/cases\/([^/]+)\/midline$/, async (m) => {
      const r = await getR(m[1]);
      if (!r) throw new ApiError("Kasus tidak ditemukan.", 404);
      r.midline = null; r.fitur.midline_shift_mm = null;
      E.classify(model, r, settings().ambang_keyakinan);
      await putR(r); return r;
    }],
    ["POST", /^\/api\/cases\/([^/]+)\/notes$/, async (m, b) => {
      const r = await getR(m[1]);
      if (!r) throw new ApiError("Kasus tidak ditemukan.", 404);
      r.catatan = String(b.catatan || "").slice(0, 4000);
      if (b.nama && String(b.nama).trim()) r.nama = String(b.nama).trim().slice(0, 80);
      await putR(r); return r;
    }],
    ["GET", /^\/api\/model-stats$/, async () => ({ sumber: model.sumber, persentil: model.persentil, fitur: E.FEATURES,
      kelas: ["glioblastoma", "meningioma", "hipofisis", "metastasis"] })],
    ["GET", /^\/api\/settings$/, async () => settings()],
    ["POST", /^\/api\/settings$/, async (m, b) => {
      if ("ambang_keyakinan" in b) {
        const a = Math.min(Math.max(parseFloat(b.ambang_keyakinan), 0.3), 0.95);
        try { localStorage.setItem("offline_ambang", String(a)); } catch (e) { /* abaikan */ }
        for (const r of await allR()) { E.classify(model, r, a); await putR(r); }
      }
      return settings();
    }],
  ];

  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = async function (input, opt = {}) {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("/api/")) return origFetch(input, opt);
    const path = url.split("?")[0], method = (opt.method || "GET").toUpperCase();
    if (path === "/api/panduan") return new Response(window.OFFLINE_PANDUAN || "# Panduan\n\nPanduan tidak tersedia.", { headers: { "Content-Type": "text/markdown" } });
    try {
      for (const [mt, re, fn] of routes) {
        const m = path.match(re);
        if (!m || mt !== method) continue;
        let body = {}, fd = null;
        if (opt.body instanceof FormData) fd = opt.body;
        else if (typeof opt.body === "string") body = JSON.parse(opt.body);
        return json(await fn(m.map((x, i) => (i ? decodeURIComponent(x) : x)), body, fd));
      }
      throw new ApiError("Alamat tidak dikenal: " + path, 404);
    } catch (e) {
      console.error(e);
      return json({ error: (e.status ? "" : "Analisis gagal: ") + e.message }, e.status || 400);
    }
  };

  /* ---------------- gambar irisan: <img data-api-src="/api/cases/<id>/slice?..."> ---------------- */
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  const imgCache = new Map();
  async function sliceURL(u) {
    if (imgCache.has(u)) return imgCache.get(u);
    const m = u.match(/^\/api\/cases\/([^/]+)\/slice\?(.*)$/);
    if (!m) throw new Error("bukan irisan");
    const q = new URLSearchParams(m[2]);
    const v = await getV(decodeURIComponent(m[1]));
    if (!v) throw new Error("volume tidak ada");
    const raw = q.get("i");
    const idx = raw !== null && /^-?\d+$/.test(raw) ? parseInt(raw, 10) : null;
    const { W, H, data } = E.rgba(v, q.get("axis") || "aksial", idx, q.get("layer") || "t1c");
    canvas.width = W; canvas.height = H;
    ctx.putImageData(new ImageData(data, W, H), 0, 0);
    const url = canvas.toDataURL("image/png");
    imgCache.set(u, url);
    if (imgCache.size > 400) imgCache.delete(imgCache.keys().next().value);
    return url;
  }
  function fill(img) {
    const u = img.getAttribute("data-api-src");
    if (!u || img.dataset.apiDone === u) return;
    img.dataset.apiDone = u;
    sliceURL(u).then((url) => { if (img.getAttribute("data-api-src") === u) img.src = url; })
      .catch(() => { img.style.display = "none"; });
  }
  const scan = (rootEl) => { if (rootEl.querySelectorAll) rootEl.querySelectorAll("img[data-api-src]").forEach(fill); };
  new MutationObserver((muts) => {
    for (const mu of muts) {
      if (mu.type === "attributes") fill(mu.target);
      else mu.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches("img[data-api-src]")) fill(n); scan(n); } });
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-api-src"] });

  /* ---------------- ekspor JSON/CSV ---------------- */
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  document.addEventListener("click", async (e) => {
    const a = e.target.closest && e.target.closest('a[href^="/api/cases/"]');
    if (!a) return;
    const m = a.getAttribute("href").match(/^\/api\/cases\/([^/]+)\/export\.(json|csv)$/);
    if (!m) return;
    e.preventDefault();
    const r = await getR(decodeURIComponent(m[1]));
    if (!r) return;
    if (m[2] === "json") return download(r.id + ".json", JSON.stringify(r, null, 2), "application/json");
    const esc = (v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const p = r.prediksi || {};
    const head = ["id", "nama", "prediksi", "keyakinan", ...E.FEATURES];
    const row = [r.id, r.nama, p.nama, p.keyakinan, ...E.FEATURES.map((k) => r.fitur[k])];
    download(r.id + ".csv", head.map(esc).join(",") + "\r\n" + row.map(esc).join(",") + "\r\n", "text/csv");
  }, true);
})();
