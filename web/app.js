"use strict";

/* =========================================================
   Sistem Bantu Evaluasi Tumor Otak pada MRI (prototipe)
   Pola antarmuka mengikuti aplikasi Teknologi Kedokteran:
   sidebar kiri, pencarian Ctrl+K, kartu, panel samping.
   ========================================================= */

const S = { info: null, cases: [], samples: [] };
const ui = { riwayatFilter: "Semua" };

/* ---------- ikon ---------- */
const ICON = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  setting: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  ruler: '<path d="m3 17 14-14 4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  download: '<path d="M12 4v12m-5-5 5 5 5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  play: '<rect x="3" y="4" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 8.5v5l4-2.5z" fill="currentColor"/><path d="M8 21h8M12 17v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  guide: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.5 8.5-2 5-5 2 2-5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
};
const ico = (n, size) => `<svg viewBox="0 0 24 24" aria-hidden="true"${size ? ` width="${size}" height="${size}"` : ""}>${ICON[n] || ""}</svg>`;

/* ---------- util ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? "–" : Number(v).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (v) => (v === null || v === undefined ? "–" : Math.round(v * 100) + "%");
const tgl = (s) => { try { return new Date(s).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return s; } };
const SEG_LABEL = { baseline: "Baseline klasik", mask: "Mask unggahan", nnunet: "nnU-Net" };

function toast(msg, err) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), err ? 7000 : 2600);
}

function confirmDialog(title, body, okLabel = "Hapus") {
  return new Promise((res) => {
    const m = $("#modal");
    m.innerHTML = `<div class="card modal" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p class="muted">${body}</p>
      <div class="acts"><button class="btn" data-a="0">Batal</button><button class="btn primary" data-a="1">${esc(okLabel)}</button></div></div>`;
    m.hidden = false;
    const done = (v) => { m.hidden = true; m.innerHTML = ""; res(v); };
    m.onclick = (e) => { const a = e.target.closest("[data-a]"); if (a) done(a.dataset.a === "1"); else if (e.target === m) done(false); };
    $("[data-a='1']", m).focus();
  });
}

/* ---------- API ---------- */
async function api(path, opt = {}) {
  const r = await fetch(path, opt);
  let d = null;
  try { d = await r.json(); } catch (e) { /* bukan JSON */ }
  if (!r.ok) throw new Error((d && d.error) || `Permintaan gagal (${r.status})`);
  return d;
}
const postJSON = (path, body, method = "POST") => api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function loadCases() { S.cases = await api("/api/cases"); }

/* ---------- pengaturan tampilan (disimpan di browser) ---------- */
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } };
function applySettings() {
  const theme = pref("tema", "sistem");
  if (theme === "sistem") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme === "gelap" ? "dark" : "light");
  document.documentElement.style.setProperty("--fs", pref("ukuranHuruf", 15) + "px");
}

/* ---------- navigasi ---------- */
function renderNav(route) {
  const items = [
    ["#/", "home", "Beranda", route === ""],
    ["#/analisis", "scan", "Analisis Baru", route.startsWith("analisis")],
    ["#/riwayat", "list", "Riwayat Kasus", route.startsWith("riwayat") || route.startsWith("kasus"), S.cases.length],
    ["#/proses", "play", "Mode Presentasi", route.startsWith("proses")],
    ["#/panduan", "book", "Panduan", route.startsWith("panduan")],
  ];
  $("#nav").innerHTML = items.map(([h, i, l, on, badge]) =>
    `<a class="nav-item${on ? " active" : ""}" href="${h}" title="${l}">${ico(i)}<span>${l}</span>${badge !== undefined ? `<span class="nav-badge">${badge}</span>` : ""}</a>`).join("");
  $("#navBottom").innerHTML = `<div class="nav-sep"></div>
    <a class="nav-item${route.startsWith("pengaturan") ? " active" : ""}" href="#/pengaturan" title="Pengaturan">${ico("setting")}<span>Pengaturan</span></a>`;
}

const routes = [];
const route = (re, fn) => routes.push([re, fn]);

function router() {
  const path = location.hash.replace(/^#\/?/, "").split("#")[0];
  renderNav(path);
  closeSearch();
  const old = $("#view");
  const view = old.cloneNode(false);
  old.replaceWith(view);
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      view.innerHTML = "";
      fn(view, ...m.slice(1).map(decodeURIComponent));
      view.scrollTop = 0;
      return;
    }
  }
  location.hash = "#/";
}

/* ---------- komponen ---------- */
function disclaimer() {
  return `<div class="disclaimer">${ico("shield")}<span>${esc(S.info?.disclaimer || "Prototipe penelitian, bukan alat diagnosis.")}</span></div>`;
}
/* ---------- kotak hijau panduan ----------
   steps: [{t: teks langkah, then: yang terjadi setelahnya, done: bool, opsional: bool}]
   Langkah "sekarang" = langkah wajib pertama yang belum selesai. */
const guideOn = () => pref("panduan", "on") !== "off";
function guideBox(id, title, steps, bab, opts = {}) {
  if (!guideOn()) return `<div data-guide="${id}"></div>`;
  const nowIdx = opts.info ? -1 : steps.findIndex((st) => !st.done && !st.opsional);
  const doneAll = !opts.info && nowIdx === -1;
  const prog = opts.info ? "" : doneAll ? "Semua langkah selesai" : `Langkah ${nowIdx + 1} dari ${steps.length}`;
  const li = steps.map((st, i) => {
    const cls = st.done ? "done" : i === nowIdx ? "now" : "";
    return `<li class="${cls}"><span class="n">${st.done ? "✓" : i + 1}</span><span><span class="t">${st.t}${st.opsional ? ' <span class="muted">(opsional)</span>' : ""}</span>${st.then ? `<span class="then">→ ${st.then}</span>` : ""}</span></li>`;
  }).join("");
  return `<div class="guide${opts.inline ? " inline" : ""} no-print" data-guide="${id}">
    <div class="guide-head">${ico("guide")}<span>${title}</span>${prog ? `<span class="prog">${prog}</span>` : ""}${opts.inline ? "" : `<button class="x" type="button" data-hide-guide title="Sembunyikan kotak panduan di semua halaman">Sembunyikan</button>`}</div>
    <ol class="guide-steps">${li}</ol>
    ${bab || opts.extra ? `<div class="guide-foot">${opts.extra || ""}${bab ? `<a data-bab="${bab}">Baca panduan lengkap: BAB ${bab}</a>` : ""}</div>` : ""}
  </div>`;
}

/* ---------- penampil Markdown sederhana untuk docs/PANDUAN-PENGGUNAAN.md ---------- */
function mdInline(src) {
  const codes = [];
  let t = esc(src).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}
function renderMd(src) {
  const L = src.replace(/\r/g, "").split("\n");
  const out = [];
  const isBlock = (l) => /^(#{1,3} |>|\||- |\d+\. )/.test(l);
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{1,3}) (.*)/))) {
      const lv = m[1].length, txt = m[2];
      const b = txt.match(/^BAB (\d+)/i), sb = txt.match(/^(\d+)\.(\d+)/);
      const id = b ? `bab-${b[1]}` : sb ? `sub-${sb[1]}-${sb[2]}` : "";
      if (lv > 1) out.push(`<h${lv}${id ? ` id="${id}"` : ""}>${mdInline(txt)}</h${lv}>`);
      i++; continue;
    }
    if (l.startsWith(">")) {
      const buf = [];
      while (i < L.length && L[i].startsWith(">")) buf.push(L[i++].replace(/^>\s?/, ""));
      let kind = "note";
      const k = buf[0].match(/^\[!(TIP|WARNING|NOTE|IMPORTANT|CAUTION)\]/);
      if (k) { kind = k[1].toLowerCase(); buf.shift(); }
      if (kind === "important" || kind === "caution") kind = "warning";
      const title = { tip: "Panduan", warning: "Perhatian", note: "Catatan" }[kind];
      out.push(`<div class="callout ${kind}"><div class="ct">${ico(kind === "tip" ? "guide" : "shield")} ${title}</div><div>${mdInline(buf.join(" "))}</div></div>`);
      continue;
    }
    if (l.startsWith("|")) {
      const rows = [];
      while (i < L.length && L[i].startsWith("|")) rows.push(L[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      out.push(`<div class="table-wrap"><table><thead><tr>${head.map((h) => `<th>${mdInline(h)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${mdInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ord = /^\d+\. /.test(l), items = [];
      while (i < L.length && /^(- |\d+\. )/.test(L[i])) items.push(L[i++].replace(/^(- |\d+\. )/, ""));
      out.push(`<${ord ? "ol" : "ul"}>${items.map((x) => `<li>${mdInline(x)}</li>`).join("")}</${ord ? "ol" : "ul"}>`);
      continue;
    }
    const buf = [];
    while (i < L.length && L[i].trim() && !isBlock(L[i])) buf.push(L[i++]);
    out.push(`<p>${mdInline(buf.join(" "))}</p>`);
  }
  return out.join("\n");
}

function predChip(p) {
  if (!p) return "";
  return `<span class="pred-chip ${esc(p.kelas)}">${esc(p.nama)}${p.keyakinan != null ? ` · ${pct(p.keyakinan)}` : ""}</span>`;
}
function caseCard(c) {
  return `<a class="card case-card" href="#/kasus/${esc(c.id)}">
    <div class="case-thumb"><img src="/api/cases/${esc(c.id)}/slice?axis=aksial&layer=t1c&i=${c.pusat ? c.pusat[2] : ""}" alt="" loading="lazy" class="smooth">
      <img class="ov" src="/api/cases/${esc(c.id)}/slice?axis=aksial&layer=label&i=${c.pusat ? c.pusat[2] : ""}" alt="" loading="lazy"></div>
    <div class="body"><h3>${esc(c.nama)}</h3>
      <div class="chips">${predChip(c.prediksi)}<span class="chip">${esc(SEG_LABEL[c.segmentasi?.metode] || "")}</span></div>
      <p class="desc">${esc(c.ringkasan || "")}</p>
      <span class="muted" style="font-size:.8rem">${esc(tgl(c.dibuat))}</span></div></a>`;
}

const ALUR = [
  ["MRI", "Masukan MRI", "T1c wajib, FLAIR/T2 opsional (.nii/.nii.gz)"],
  ["PRA", "Praproses", "Orientasi RAS, normalisasi intensitas"],
  ["SEG", "Segmentasi", "Mask tumor dan edema"],
  ["FIT", "Ekstraksi fitur", "Ukuran, edema, lokasi, jumlah lesi"],
  ["T1", "Klasifikasi tahap 1", "Tumor primer atau sekunder"],
  ["T2", "Klasifikasi tahap 2", "Glioblastoma, meningioma, hipofisis"],
  ["LAP", "Laporan", "Angka, prediksi, fitur pendukung"],
];
function alurFlow() {
  return `<div class="card flow-wrap"><div class="flow">${ALUR.map(([k, h, p], i) =>
    `${i ? `<div class="flow-arrow">${ico("arrow")}</div>` : ""}<div class="blok"><span class="bn">${String(i + 1).padStart(2, "0")} · ${k}</span><h4>${h}</h4><p>${p}</p></div>`).join("")}</div></div>`;
}

/* =========================================================
   BERANDA
   ========================================================= */
route(/^$/, (v) => {
  const jam = new Date().getHours();
  const salam = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
  const recent = S.cases.slice(0, 6);
  const model = S.info?.model || {};
  v.innerHTML = `<div class="page">
    <section class="card hero">
      <div><h1>${salam} 👋</h1>
        <p>Unggah MRI otak untuk mengukur ukuran tumor, luas edema, jumlah lesi, dan midline shift, lalu lihat perkiraan jenis tumor beserta fitur yang mendasarinya.</p>
        <div class="actions"><a class="btn primary lg" href="#/analisis">${ico("upload")} Analisis MRI baru</a><a class="btn lg" href="#/analisis#contoh">Coba data contoh</a></div></div>
      <div class="stats">
        <div class="stat"><b>${S.cases.length}</b><span>Kasus dianalisis</span></div>
        <div class="stat"><b>5</b><span>Kelas tumor</span></div>
        <div class="stat"><b>${(S.info?.fitur || []).length}</b><span>Fitur klinis</span></div>
      </div>
    </section>
    ${disclaimer()}
    ${guideBox("beranda", "Panduan · Mulai di sini", [
      { t: "Jalankan aplikasi dengan <b>run.bat</b>", then: "Halaman Beranda ini terbuka", done: true },
      { t: "Klik <b>Analisis MRI baru</b> untuk data sendiri, atau <b>Coba data contoh</b> untuk mencoba", then: "Halaman Analisis Baru terbuka", done: S.cases.length > 0 },
      { t: "Di halaman Analisis Baru, unggah MRI lalu klik <b>Jalankan analisis</b>, atau klik <b>Analisis</b> pada data contoh", then: "Halaman Hasil kasus terbuka otomatis", done: S.cases.length > 0 },
      { t: "Buka kartu di <b>Kasus terbaru</b> di bawah atau menu <b>Riwayat Kasus</b> untuk melihat hasil lagi", then: "Semua kasus tersimpan di laptop ini" },
    ], 1)}
    <div class="home-grid">
      <div class="section">
        <div class="section-head"><div><span class="feature-label">${ico("scan", 16)} Cara kerja</span><h2>Alur kerja sistem</h2></div></div>
        ${alurFlow()}
        <div class="section-head" style="margin-top:8px"><div><h2>Kasus terbaru</h2><span class="sub">${S.cases.length ? `${S.cases.length} kasus tersimpan di laptop ini` : "Belum ada kasus"}</span></div>
          <div class="right">${S.cases.length ? `<a class="btn" href="#/riwayat">Lihat semua ${S.cases.length} kasus</a>` : ""}</div></div>
        ${recent.length ? `<div class="case-grid">${recent.map(caseCard).join("")}</div>` :
          `<div class="empty">Belum ada kasus. Mulai dari <a class="btn primary sm" href="#/analisis#contoh">data contoh</a> untuk melihat cara kerja aplikasi.</div>`}
      </div>
      <aside class="section">
        <div class="section-head"><div><h2>Model yang dipakai</h2></div></div>
        <div class="card panel"><span class="chip ${model.sumber === "demo-sintetis" ? "alat" : "accent"}" style="align-self:flex-start">${model.sumber === "demo-sintetis" ? "Model demo (data sintetis)" : "Model terlatih"}</span>
          <p class="txt">${esc(model.keterangan || "")}</p><a class="btn sm" style="align-self:flex-start" href="#/panduan">Cara mengganti model</a></div>
        <div class="card panel"><h3>Kelas yang dikenali</h3>
          <ul class="steps"><li>Glioblastoma (primer)</li><li>Meningioma (primer)</li><li>Adenoma hipofisis (primer)</li><li>Metastasis (sekunder)</li><li>Lainnya, bila keyakinan di bawah ambang (${pct(S.info?.pengaturan?.ambang_keyakinan)})</li></ul></div>
      </aside>
    </div>
  </div>`;
});

/* =========================================================
   ANALISIS BARU
   ========================================================= */
const FILES = [
  ["t1c", "T1 dengan kontras (T1c)", true, "Untuk bentuk tumor dan bagian yang menyerap kontras"],
  ["flair", "FLAIR", false, "Untuk mengukur edema. Tanpa FLAIR/T2, edema tidak diukur"],
  ["t2", "T2", false, "Dipakai untuk edema bila FLAIR tidak ada"],
  ["mask", "Mask segmentasi", false, "Wajib untuk mode “Mask unggahan”"],
];

route(/^analisis$/, (v) => {
  const files = {};
  let mode = "baseline";
  const nn = S.info?.nnunet;
  v.innerHTML = `<div class="page" style="max-width:1100px">
    <div class="section-head"><div><h1>Analisis MRI baru</h1><span class="sub">Berkas diproses di laptop ini saja dan tidak dikirim ke internet.</span></div></div>
    ${disclaimer()}
    <div id="gAnalisis"></div>
    <form class="form" id="f" style="max-width:none">
      <section class="card form-card">
        <h2>1. Identitas kasus</h2>
        <div class="form-row">
          <div class="field"><label for="nama">Nama atau kode kasus</label><input id="nama" name="nama" placeholder="Contoh: BraTS-MEN-00012" maxlength="80"><span class="hint">Pakai kode anonim. Jangan menulis nama pasien.</span></div>
          <div class="field"><label for="catatan">Catatan (opsional)</label><textarea id="catatan" name="catatan" placeholder="Sumber data, sekuens, atau catatan lain"></textarea></div>
        </div>
      </section>
      <section class="card form-card">
        <h2>2. Berkas MRI</h2>
        <p class="muted">Format NIfTI (.nii atau .nii.gz). Semua sekuens harus sudah sejajar dan berukuran sama, seperti data BraTS. Data DICOM dapat diubah dulu dengan dcm2niix atau 3D Slicer.</p>
        <div class="drop-grid">${FILES.map(([k, l, req, hint]) => `
          <label class="drop" data-k="${k}"><span class="ico">${k.toUpperCase()}</span>
            <span class="txt"><b>${l} ${req ? '<span class="req">*</span>' : ""}</b><small data-name>${hint}</small></span>
            <input type="file" accept=".nii,.gz" data-k="${k}"></label>`).join("")}</div>
      </section>
      <section class="card form-card">
        <h2>3. Metode segmentasi</h2>
        <div class="radio-cards">
          <label class="radio-card on" data-mode="baseline"><b><input type="radio" name="mode" value="baseline" checked>Baseline klasik</b><small>Ambang intensitas. Cepat, tetapi hanya untuk demonstrasi alur.</small></label>
          <label class="radio-card" data-mode="mask"><b><input type="radio" name="mode" value="mask">Mask unggahan</b><small>Pakai label yang sudah ada, misalnya dari BraTS atau 3D Slicer.</small></label>
          <label class="radio-card${nn ? "" : " disabled"}" data-mode="nnunet" title="${nn ? "" : "Belum dikonfigurasi, lihat Panduan"}"><b><input type="radio" name="mode" value="nnunet"${nn ? "" : " disabled"}>nnU-Net</b><small>${nn ? "Model terlatih yang terpasang." : "Belum terpasang. Lihat Panduan › Mengganti model."}</small></label>
        </div>
        <div class="field" id="konvField" hidden style="max-width:420px"><label for="konvensi">Konvensi label mask</label>
          <select id="konvensi" name="konvensi"><option value="brats">BraTS: 1 nekrotik, 2 edema, 3/4 menyerap kontras</option><option value="biner">Biner: nilai &gt; 0 = tumor</option></select></div>
      </section>
      <div class="form-actions"><div class="progress-line" id="prog" hidden style="flex:1;align-self:center"><i></i></div>
        <div class="right"><button type="submit" class="btn primary lg" id="go">${ico("scan")} Jalankan analisis</button></div></div>
    </form>
    <section class="section" id="contoh">
      <div class="section-head"><div><h2>Data contoh</h2><span class="sub">MRI sintetis (phantom) untuk mencoba aplikasi. Bukan citra pasien.</span></div></div>
      <div class="case-grid">${S.samples.map((s) => `<div class="card panel">
        <h3>${esc(s.id.replace("contoh-", "").replace(/^./, (c) => c.toUpperCase()))}</h3>
        <p class="txt" style="font-size:.9rem">${esc(s.keterangan)}</p>
        <div class="chips">${s.sekuens.map((q) => `<span class="chip">${q}</span>`).join("")}</div>
        <div style="display:flex;gap:8px;margin-top:4px"><button class="btn primary sm" data-sample="${esc(s.id)}" data-mode="baseline"${s.ada ? "" : " disabled data-na"}>Analisis</button>
        <button class="btn sm" data-sample="${esc(s.id)}" data-mode="mask"${s.ada ? "" : " disabled data-na"}>Pakai mask asli</button></div></div>`).join("")}</div>
    </section>
  </div>`;
  if (location.hash.endsWith("#contoh")) setTimeout(() => $("#contoh", v)?.scrollIntoView({ behavior: "smooth" }), 50);

  let running = false;
  const MODE_NAMA = { baseline: "Baseline klasik", mask: "Mask unggahan", nnunet: "nnU-Net" };
  const refreshGuide = () => {
    const box = $("#gAnalisis", v);
    if (!box) return;
    const nama = ($("#nama", v)?.value || "").trim();
    const steps = [
      { t: "Isi <b>Nama atau kode kasus</b> di kotak 1, misalnya BraTS-MEN-00012", then: "Nama ini dipakai di Riwayat Kasus dan laporan", done: !!nama },
      { t: "Klik kotak <b>T1C</b> di bagian 2, lalu pilih berkas .nii atau .nii.gz", then: "Kotak T1C bergaris tegas dan menampilkan nama berkas", done: !!files.t1c },
      { t: "Unggah <b>FLAIR</b> atau <b>T2</b>", then: "Edema ikut diukur. Tanpa ini, volume edema tertulis “Tidak diukur”", done: !!(files.flair || files.t2), opsional: true },
      { t: `Pilih metode segmentasi di bagian 3 (sekarang: <b>${MODE_NAMA[mode]}</b>)`, then: mode === "baseline" ? "Baseline hanya untuk mencoba. Untuk data BraTS berlabel, pilih Mask unggahan" : "Metode terpilih ditandai kartu hijau", done: !!files.t1c },
    ];
    if (mode === "mask") steps.push({ t: "Unggah berkas <b>Mask segmentasi</b> di kotak MASK, lalu pilih konvensi label", then: "Label BraTS: 1 nekrotik, 2 edema, 3/4 menyerap kontras", done: !!files.mask });
    steps.push({ t: running ? "Sedang menganalisis… jangan tutup jendela hitam" : "Klik <b>Jalankan analisis</b> di bawah formulir", then: "Garis progres berjalan, lalu halaman Hasil kasus terbuka otomatis", done: false });
    box.outerHTML = `<div id="gAnalisis">${guideBox("analisis", "Panduan · Menjalankan analisis", steps, 3,
      { extra: `<span>Belum punya data?</span><a data-jump="contoh">Pakai data contoh</a><span class="muted">·</span>` })}</div>`;
  };
  refreshGuide();
  $("#nama", v).addEventListener("input", refreshGuide);

  v.addEventListener("change", (e) => {
    const inp = e.target.closest("input[type=file]");
    if (inp) {
      const k = inp.dataset.k, f = inp.files[0];
      const box = inp.closest(".drop");
      if (f) { files[k] = f; box.classList.add("filled"); $("[data-name]", box).textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`; }
      refreshGuide();
    }
    const r = e.target.closest("input[name=mode]");
    if (r) {
      mode = r.value;
      $$(".radio-card", v).forEach((c) => c.classList.toggle("on", c.dataset.mode === mode));
      $("#konvField", v).hidden = mode === "baseline";
      refreshGuide();
    }
  });
  $$(".drop", v).forEach((d) => {
    d.addEventListener("dragover", (e) => { e.preventDefault(); d.classList.add("over"); });
    d.addEventListener("dragleave", () => d.classList.remove("over"));
    d.addEventListener("drop", (e) => {
      e.preventDefault(); d.classList.remove("over");
      const f = e.dataTransfer.files[0];
      if (!f) return;
      files[d.dataset.k] = f; d.classList.add("filled");
      $("[data-name]", d).textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
      refreshGuide();
    });
  });

  const busy = (on) => { running = on; refreshGuide(); $("#prog", v).hidden = !on; $$("button", v).forEach((b) => { if (b.hasAttribute("data-na") || b.hasAttribute("data-hide-guide")) return; b.disabled = on; }); };
  $("#f", v).addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!files.t1c) return toast("Unggah berkas T1c terlebih dahulu.", true);
    if (mode === "mask" && !files.mask) return toast("Mode “Mask unggahan” membutuhkan berkas mask.", true);
    const fd = new FormData();
    Object.entries(files).forEach(([k, f]) => fd.append(k, f, f.name));
    fd.append("nama", $("#nama", v).value);
    fd.append("catatan", $("#catatan", v).value);
    fd.append("mode", mode);
    fd.append("konvensi", $("#konvensi", v).value);
    busy(true);
    try {
      const r = await api("/api/analyze", { method: "POST", body: fd });
      await loadCases();
      toast(`Analisis selesai dalam ${num(r.durasi_detik, 1)} detik`);
      location.hash = "#/kasus/" + r.id;
    } catch (er) { toast(er.message, true); busy(false); }
  });
  v.addEventListener("click", async (e) => {
    if (e.target.closest("[data-jump=contoh]")) { $("#contoh", v).scrollIntoView({ behavior: "smooth" }); return; }
    const b = e.target.closest("[data-sample]");
    if (!b) return;
    busy(true);
    try {
      const r = await postJSON("/api/analyze-sample", { id: b.dataset.sample, mode: b.dataset.mode });
      await loadCases();
      location.hash = "#/kasus/" + r.id;
    } catch (er) { toast(er.message, true); busy(false); }
  });
});

/* =========================================================
   DETAIL KASUS
   ========================================================= */
function measureCard(label, val, unit, sub, na) {
  return `<div class="card measure${na ? " na" : ""}"><span>${esc(label)}</span><b>${na ? "Tidak diukur" : val}${!na && unit ? `<small>${esc(unit)}</small>` : ""}</b>${sub ? `<em>${esc(sub)}</em>` : ""}</div>`;
}
function probRows(obj, names, top) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, p]) =>
    `<div class="prob${k === top ? " top" : ""}"><span>${esc(names[k] || k)}</span><div class="track"><i style="width:${(p * 100).toFixed(1)}%"></i></div><span>${pct(p)}</span></div>`).join("");
}

route(/^kasus\/([^/]+)$/, async (v, id) => {
  v.innerHTML = `<div class="page"><div class="progress-line"><i></i></div></div>`;
  let r;
  try { r = await api("/api/cases/" + encodeURIComponent(id)); } catch (e) { v.innerHTML = `<div class="page"><div class="empty">${esc(e.message)} <a class="btn sm" href="#/riwayat">Kembali</a></div></div>`; return; }

  const [X, Y, Z] = r.dimensi;
  const sp = r.spacing_mm;
  const cen = r.info.pusat_lesi_terbesar || [X >> 1, Y >> 1, Z >> 1];
  const vw = { axis: "aksial", layer: "t1c", overlay: true, opacity: 0.5, idx: { aksial: cen[2], koronal: cen[1], sagital: cen[0] }, pick: null, pts: [] };
  const GEOM = {
    aksial: { cols: X, rows: Y, w: X * sp[0], h: Y * sp[1], max: Z - 1, lab: ["Ka", "Ki", "A", "P"] },
    koronal: { cols: X, rows: Z, w: X * sp[0], h: Z * sp[2], max: Y - 1, lab: ["Ka", "Ki", "S", "I"] },
    sagital: { cols: Y, rows: Z, w: Y * sp[1], h: Z * sp[2], max: X - 1, lab: ["A", "P", "S", "I"] },
  };
  const names = S.info?.kelas || {};
  let touched = false, exported = false;
  const kasusGuide = () => {
    const f = r.fitur, p = r.prediksi || {};
    if (!((f.jumlah_lesi || 0) > 0)) {
      return guideBox("kasus", "Panduan · Tidak ada lesi terdeteksi", [
        { t: "Periksa gambar dengan menggeser <b>Irisan</b>. Bila tumor terlihat tetapi tidak berwarna oranye, segmentasi gagal", then: "Angka pengukuran kosong karena tidak ada lesi" },
        { t: "Buka <b>Analisis Baru</b> lalu ulangi dengan metode <b>Mask unggahan</b>", then: "Lesi diambil dari mask berlabel, bukan dari ambang intensitas" },
      ], 3, { info: true });
    }
    return guideBox("kasus", "Panduan · Membaca hasil", [
      { t: "Periksa segmentasi di gambar: geser <b>Irisan</b> atau ganti <b>Aksial/Koronal/Sagital</b>", then: "Oranye = tumor, biru = edema. Bila warnanya tidak pas, ulangi dengan metode Mask unggahan", done: touched },
      { t: "Baca kotak <b>Hasil pengukuran</b> di bawah gambar dan <b>Prediksi jenis tumor</b> di panel kanan", then: p.kelas === "lainnya" ? "Hasil “Lainnya”: keyakinan di bawah ambang, perlu telaah manual" : "Lingkaran di atas menunjukkan keyakinan model untuk jenis teratas", done: touched },
      { t: "Klik <b>Ukur</b> di panel Midline shift, lalu klik 3 titik di gambar", then: "Kotak Midline shift terisi dan prediksi dihitung ulang", done: !!r.midline },
      { t: "Lihat <b>Fitur yang mendasari prediksi</b> di bagian bawah", then: "Batang hijau = mendukung prediksi, oranye = melemahkan", done: !!r.midline && touched },
      { t: "Tulis telaah di <b>Catatan dokter / peneliti</b>, lalu klik <b>Simpan catatan</b>", then: "Catatan ikut di ekspor dan cetakan", done: !!(r.catatan || "").trim() },
      { t: "Klik <b>JSON</b>, <b>CSV fitur</b>, atau <b>Cetak / PDF</b> di panel Ekspor", then: "Laporan siap disimpan atau dibagikan", done: exported },
    ], 4);
  };
  const refreshKasusGuide = () => { const g = $("[data-guide=kasus]", v); if (g) g.outerHTML = kasusGuide(); };
  const touch = () => { if (!touched) { touched = true; refreshKasusGuide(); } };
  const layers = [["t1c", "T1c"], ...(r.sekuens.includes("FLAIR") ? [["flair", "FLAIR"]] : []), ...(r.sekuens.includes("T2") ? [["t2", "T2"]] : [])];

  const draw = () => {
    const f = r.fitur, p = r.prediksi || {}, pr = r.probabilitas;
    const hasTumor = (f.jumlah_lesi || 0) > 0;
    const top = p.kandidat || p.kelas;
    v.innerHTML = `<div class="page">
      <div class="breadcrumb no-print"><a href="#/riwayat">Riwayat Kasus</a> › <span>${esc(r.nama)}</span></div>
      <section class="card detail-head">
        <div class="alat-ico" style="background:var(--accent-soft);color:var(--accent-strong)">${ico("scan", 40)}</div>
        <div class="info"><h1>${esc(r.nama)}</h1>
          <div class="chips">${predChip(p)}<span class="chip">${esc(SEG_LABEL[r.segmentasi.metode])}</span>${r.sekuens.map((q) => `<span class="chip">${q}</span>`).join("")}<span class="chip">${esc(tgl(r.dibuat))}</span></div>
          <p>${esc(r.ringkasan || "")}</p></div>
        <div class="ready"><div class="ring" style="--p:${Math.round((p.keyakinan || 0) * 100)}" data-label="${p.keyakinan != null ? pct(p.keyakinan) : "–"}"></div>
          <div><small>Perkiraan jenis</small><b>${esc(p.nama || "–")}</b><small>${p.kelas === "lainnya" ? "di bawah ambang keyakinan" : "keyakinan model"}</small></div></div>
      </section>
      <div class="no-print" style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn primary" href="#/proses/${esc(r.id)}/1">${ico("play")} Presentasikan alur proses 1–10</a>
        <span class="muted" style="align-self:center;font-size:.88rem">Tampilan langkah demi langkah dengan grafik dan naskah presenter, seperti EMG Squat Lab.</span></div>
      ${disclaimer()}
      ${kasusGuide()}
      <div class="detail-grid">
        <div class="section">
          <div class="card viewer no-print" id="viewer"></div>
          <div class="section-head"><div><h2>Hasil pengukuran</h2><span class="sub">${esc(r.segmentasi.catatan)}</span></div></div>
          <div class="measure-grid">
            ${measureCard("Jumlah lesi", num(f.jumlah_lesi, 0), "", r.info.lesi.length > 1 ? "multipel" : r.info.lesi.length ? "tunggal" : "")}
            ${measureCard("Volume tumor", num(f.volume_tumor_ml), "mL", "semua lesi", !hasTumor)}
            ${measureCard("Diameter maksimum", num(f.diameter_maks_mm), "mm", "lesi terbesar", !hasTumor)}
            ${measureCard("Volume edema", num(f.volume_edema_ml), "mL", "", f.volume_edema_ml == null)}
            ${measureCard("Rasio edema/tumor", num(f.rasio_edema, 2), "", "", f.rasio_edema == null)}
            ${measureCard("Midline shift", num(f.midline_shift_mm), "mm", r.midline ? "ke " + r.midline.arah : "ukur di penampil", f.midline_shift_mm == null)}
            ${measureCard("Jarak ke permukaan otak", num(f.kedalaman_min_mm), "mm", r.info.kontak_dura ? "menempel selaput otak" : "intra-aksial", !hasTumor)}
            <div class="card measure"><span>Lokasi (perkiraan)</span><b style="font-size:1rem;line-height:1.35">${esc(r.info.wilayah)}</b></div>
          </div>
          ${r.info.lesi.length > 1 ? `<div class="card"><table class="list-table"><thead><tr><th>Lesi</th><th>Volume</th><th>Jarak ke permukaan</th><th>Pusat (voxel x, y, z)</th></tr></thead><tbody>
            ${r.info.lesi.map((l) => `<tr><td>#${l.no}</td><td>${num(l.volume_ml, 2)} mL</td><td>${num(l.jarak_permukaan_mm)} mm</td><td>${l.pusat_voxel.join(", ")}</td></tr>`).join("")}</tbody></table></div>` : ""}
          <div class="section-head"><div><h2>Fitur yang mendasari prediksi</h2><span class="sub">Perubahan peluang “${esc(names[top] || top || "–")}” bila fitur diganti nilai tengah data latih. Hijau mendukung, oranye melemahkan.</span></div></div>
          <div class="card">${(r.kontribusi || []).map((k) => {
            const w = Math.min(Math.abs(k.delta), 1) * 50;
            return `<div class="contrib${k.kosong ? " empty-f" : ""}"><div><div class="nm">${esc(k.label)} <span class="val">${k.kosong ? "· tidak tersedia" : `· ${num(k.nilai, 2)} ${esc(k.satuan)}`}</span></div><div class="ex">${esc(k.penjelasan)}</div></div>
              <div class="dbar"><i class="${k.delta >= 0 ? "pos" : "neg"}" style="width:${w}%"></i></div><span class="dv">${k.kosong ? "–" : (k.delta >= 0 ? "+" : "") + Math.round(k.delta * 100) + "%"}</span></div>`;
          }).join("") || `<div class="empty">Tidak ada lesi, jadi tidak ada fitur yang dinilai.</div>`}</div>
          <div id="rangeBox"></div>
        </div>
        <aside class="detail-side">
          <div class="card panel"><h3>Prediksi jenis tumor</h3>
            ${pr ? `<div class="stage-label">Tahap 1 · Asal tumor</div>${probRows(pr.tahap1, { primer: "Primer", sekunder: "Sekunder (metastasis)" }, Object.entries(pr.tahap1).sort((a, b) => b[1] - a[1])[0][0])}
              <div class="stage-label">Tahap 2 · Jenis tumor primer</div>${probRows(pr.tahap2, names, Object.entries(pr.tahap2).sort((a, b) => b[1] - a[1])[0][0])}
              <div class="stage-label">Gabungan</div>${probRows(pr.akhir, names, top)}
              ${p.alasan ? `<p class="muted" style="font-size:.88rem">${esc(p.alasan)}</p>` : ""}` : `<p class="txt">${esc(p.alasan || "Tidak ada prediksi.")}</p>`}
            <p class="muted" style="font-size:.8rem">Sumber model: ${esc(r.model?.sumber || "")}</p></div>
          <div class="card panel no-print"><h3>${ico("ruler", 18)} Midline shift</h3>
            ${r.midline ? `<p class="txt"><b>${num(r.midline.mm)} mm</b> ke ${esc(r.midline.arah)}, irisan aksial ${r.midline.irisan_z}.</p>` : `<p class="txt">Belum diukur.</p>`}
            <ol class="steps"><li>Pilih irisan aksial setinggi foramen Monro.</li><li>Klik “Ukur”, lalu klik berurutan: falx anterior, falx posterior, septum pellucidum.</li></ol>
            <div style="display:flex;gap:8px"><button class="btn primary sm" id="mlStart">${r.midline ? "Ukur ulang" : "Ukur"}</button>${r.midline ? `<button class="btn sm" id="mlGo">Lihat irisan</button><button class="btn sm danger" id="mlClear">Hapus</button>` : ""}</div></div>
          <div class="card panel"><h3>Catatan dokter / peneliti</h3>
            <textarea class="notes" id="notes" placeholder="Masukan, koreksi, atau keputusan setelah telaah">${esc(r.catatan || "")}</textarea>
            <button class="btn sm no-print" id="saveNotes" style="align-self:flex-start">Simpan catatan</button></div>
          <div class="card panel no-print"><h3>Ekspor</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm" href="/api/cases/${esc(r.id)}/export.json">${ico("download")} JSON</a><a class="btn sm" href="/api/cases/${esc(r.id)}/export.csv">${ico("download")} CSV fitur</a><button class="btn sm" id="print">${ico("print")} Cetak / PDF</button></div>
            <button class="btn sm danger" id="del" style="align-self:flex-start">${ico("trash")} Hapus kasus</button></div>
        </aside>
      </div>
    </div>`;
    drawViewer();
    drawRanges();
  };

  let modelStats = null;
  const drawRanges = async () => {
    const box = $("#rangeBox", v);
    if (!box || !window.prosesCharts || !(r.kontribusi || []).length) return;
    if (!modelStats) { try { modelStats = await api("/api/model-stats"); } catch (e) { return; } }
    if (!modelStats.persentil) return;
    const top = (r.kontribusi || []).filter((k) => !k.kosong).slice(0, 4);
    box.innerHTML = `<div class="section-head" style="margin-top:8px"><div><h2>Posisi kasus dibanding tiap kelas</h2><span class="sub">Rentang nilai fitur di data latih (garis 10–90%, kotak 25–75%, garis tebal median). Garis putus-putus = kasus ini.</span></div></div>
      <div class="card panel"><div class="range-grid">${top.map((k) => window.prosesCharts.svgRange(k.label, k.satuan,
        Object.fromEntries(Object.entries(modelStats.persentil).map(([c, val]) => [c, val[k.fitur]])), k.nilai, S.info?.kelas || {})).join("")}</div></div>`;
  };

  const drawViewer = () => {
    const box = $("#viewer", v);
    const g = GEOM[vw.axis];
    const i = vw.idx[vw.axis];
    const base = `/api/cases/${encodeURIComponent(r.id)}/slice?axis=${vw.axis}&i=${i}`;
    const ml = r.midline && vw.axis === "aksial" && r.midline.irisan_z === i ? r.midline : null;
    const LM = [
      ["falx anterior", "garis tengah di bagian <b>depan</b> otak (atas gambar)"],
      ["falx posterior", "garis tengah di bagian <b>belakang</b> otak (bawah gambar)"],
      ["septum pellucidum", "sekat tipis <b>di antara kedua ventrikel</b> (rongga gelap di tengah)"],
    ];
    const pickGuide = vw.pick ? `<div class="guide inline"><div class="guide-head">${ico("ruler")}<span>Mengukur midline shift</span><span class="prog">Titik ${vw.pts.length + 1} dari 3</span><button class="x" type="button" id="mlCancel">Batal</button></div>
      <ol class="guide-steps"><li class="${vw.pts.length ? "done" : "now"}"><span class="n">${vw.pts.length ? "✓" : 0}</span><span><span class="t">Geser irisan aksial sampai kedua ventrikel dan sekat di antaranya terlihat</span></span></li>
      ${LM.map(([n, d], k) => `<li class="${k < vw.pts.length ? "done" : k === vw.pts.length ? "now" : ""}"><span class="n">${k < vw.pts.length ? "✓" : k + 1}</span><span><span class="t">Klik ${n}: ${d}</span>${k === 2 ? `<span class="then">→ Setelah titik ketiga, nilai mm dihitung dan prediksi diperbarui</span>` : ""}</span></li>`).join("")}</ol></div>` : "";
    box.innerHTML = `${pickGuide}<div class="viewer-bar">
        <div class="seg">${Object.keys(GEOM).map((a) => `<button data-axis="${a}" class="${vw.axis === a ? "on" : ""}">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}</div>
        <div class="seg">${layers.map(([k, l]) => `<button data-layer="${k}" class="${vw.layer === k ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="right"><label class="toggle"><input type="checkbox" id="ov" ${vw.overlay ? "checked" : ""}> Segmentasi</label>
          <input type="range" id="op" min="0" max="1" step="0.05" value="${vw.opacity}" style="width:100px" title="Transparansi"></div></div>
      <div class="stage${vw.pick ? " picking" : ""}">
        <div class="stage-inner" style="aspect-ratio:${g.w} / ${g.h}">
          <img src="${base}&layer=${vw.layer}" alt="Irisan ${vw.axis}" class="smooth" draggable="false">
          <img src="${base}&layer=label" alt="" style="opacity:${vw.overlay ? vw.opacity : 0}" draggable="false" id="ovImg">
          <svg viewBox="0 0 ${g.cols} ${g.rows}" preserveAspectRatio="none" id="marks"></svg>
        </div>
        <span class="orient o-l">${g.lab[0]}</span><span class="orient o-r">${g.lab[1]}</span><span class="orient o-t">${g.lab[2]}</span><span class="orient o-b">${g.lab[3]}</span>
        <span class="slice-no">${vw.axis} ${i + 1}/${g.max + 1}</span>
      </div>
      <div class="slider-row"><span>Irisan</span><input type="range" id="sl" min="0" max="${g.max}" value="${i}"><span style="font-variant-numeric:tabular-nums">${i + 1}</span></div>
      <div class="legend-row"><span class="legend"><i class="sw tumor"></i> Tumor</span><span class="legend"><i class="sw edema"></i> Edema</span>
        <span class="muted" style="margin-left:auto">Gulir roda tetikus di gambar untuk berpindah irisan</span></div>`;
    drawMarks(ml);
  };

  const drawMarks = (ml) => {
    const svg = $("#marks", v);
    if (!svg) return;
    const toDisp = (pt) => [X - 1 - pt[0] + 0.5, Y - 1 - pt[1] + 0.5];
    const pts = vw.pick ? vw.pts : ml ? [ml.anterior, ml.posterior, ml.septum] : [];
    let h = "";
    const d = pts.map(toDisp);
    const colors = ["#2fc1b0", "#2fc1b0", "#ffd43b"];
    if (d.length >= 2) {
      const [a, b] = d, ex = (b[0] - a[0]) * 0.15, ey = (b[1] - a[1]) * 0.15;
      h += `<line x1="${a[0] - ex}" y1="${a[1] - ey}" x2="${b[0] + ex}" y2="${b[1] + ey}" stroke="#2fc1b0" stroke-width="0.6" stroke-dasharray="2 1.5"/>`;
      if (d.length === 3) {
        const s = d[2], abx = b[0] - a[0], aby = b[1] - a[1];
        const t = ((s[0] - a[0]) * abx + (s[1] - a[1]) * aby) / (abx * abx + aby * aby);
        h += `<line x1="${s[0]}" y1="${s[1]}" x2="${a[0] + t * abx}" y2="${a[1] + t * aby}" stroke="#ffd43b" stroke-width="0.6"/>`;
      }
    }
    d.forEach((p, i) => (h += `<circle cx="${p[0]}" cy="${p[1]}" r="1.4" fill="${colors[i]}" stroke="#000" stroke-width="0.3"/>`));
    svg.innerHTML = h;
  };

  v.addEventListener("click", async (e) => {
    const t = e.target;
    const ax = t.closest("[data-axis]"); if (ax) { touch(); vw.axis = ax.dataset.axis; if (vw.pick && vw.axis !== "aksial") { vw.pick = null; vw.pts = []; } drawViewer(); return; }
    const ly = t.closest("[data-layer]"); if (ly) { touch(); vw.layer = ly.dataset.layer; drawViewer(); return; }
    if (t.closest("#mlStart")) { vw.axis = "aksial"; vw.pick = true; vw.pts = []; drawViewer(); $("#viewer", v).scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (t.closest("#mlCancel")) { vw.pick = null; vw.pts = []; drawViewer(); return; }
    if (t.closest("#mlGo")) { vw.axis = "aksial"; vw.idx.aksial = r.midline.irisan_z; drawViewer(); $("#viewer", v).scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (t.closest("#mlClear")) { try { r = await api(`/api/cases/${encodeURIComponent(r.id)}/midline`, { method: "DELETE" }); toast("Pengukuran midline shift dihapus"); draw(); } catch (er) { toast(er.message, true); } return; }
    if (t.closest("#saveNotes")) { try { r = await postJSON(`/api/cases/${encodeURIComponent(r.id)}/notes`, { catatan: $("#notes", v).value }); toast("Catatan disimpan"); refreshKasusGuide(); } catch (er) { toast(er.message, true); } return; }
    if (t.closest("#print")) { exported = true; refreshKasusGuide(); window.print(); return; }
    if (t.closest('a[href*="/export."]')) { exported = true; setTimeout(refreshKasusGuide, 50); return; }
    if (t.closest("#del")) {
      if (!(await confirmDialog("Hapus kasus?", `“${esc(r.nama)}” beserta hasil segmentasinya akan dihapus dari laptop ini.`))) return;
      await api("/api/cases/" + encodeURIComponent(r.id), { method: "DELETE" });
      await loadCases(); toast("Kasus dihapus"); location.hash = "#/riwayat"; return;
    }
    const stage = t.closest(".stage-inner");
    if (stage && vw.pick && vw.axis === "aksial") {
      const rc = stage.getBoundingClientRect();
      const col = Math.floor(((e.clientX - rc.left) / rc.width) * X);
      const row = Math.floor(((e.clientY - rc.top) / rc.height) * Y);
      vw.pts.push([X - 1 - col, Y - 1 - row]);
      if (vw.pts.length < 3) { drawViewer(); return; }
      const [anterior, posterior, septum] = vw.pts;
      vw.pick = null; vw.pts = [];
      try {
        r = await postJSON(`/api/cases/${encodeURIComponent(r.id)}/midline`, { z: vw.idx.aksial, anterior, posterior, septum });
        toast(`Midline shift ${num(r.midline.mm)} mm. Prediksi diperbarui.`);
        draw();
      } catch (er) { toast(er.message, true); drawViewer(); }
    }
  });
  v.addEventListener("input", (e) => {
    if (e.target.id === "sl") { touch(); vw.idx[vw.axis] = +e.target.value; drawViewer(); }
    if (e.target.id === "op") { vw.opacity = +e.target.value; const o = $("#ovImg", v); if (o && vw.overlay) o.style.opacity = vw.opacity; }
  });
  v.addEventListener("change", (e) => { if (e.target.id === "ov") { vw.overlay = e.target.checked; drawViewer(); } });
  v.addEventListener("wheel", (e) => {
    if (!e.target.closest(".stage")) return;
    e.preventDefault();
    const g = GEOM[vw.axis];
    touch();
    vw.idx[vw.axis] = Math.max(0, Math.min(g.max, vw.idx[vw.axis] + (e.deltaY > 0 ? -1 : 1)));
    drawViewer();
  }, { passive: false });
  draw();
});

/* =========================================================
   RIWAYAT
   ========================================================= */
route(/^riwayat$/, (v) => {
  const kelas = ["Semua", ...new Set(S.cases.map((c) => c.prediksi?.nama).filter(Boolean))];
  const draw = () => {
    const list = S.cases.filter((c) => ui.riwayatFilter === "Semua" || c.prediksi?.nama === ui.riwayatFilter);
    v.innerHTML = `<div class="page">
      <div class="section-head"><div><h1>Riwayat Kasus</h1><span class="sub">${S.cases.length} kasus tersimpan di folder data aplikasi.</span></div>
        <div class="right"><a class="btn primary" href="#/analisis">${ico("upload")} Analisis baru</a></div></div>
      ${guideBox("riwayat", "Panduan · Riwayat kasus", [
        { t: "Klik chip filter di bawah, misalnya <b>Meningioma</b>", then: "Hanya kasus dengan prediksi itu yang tampil" },
        { t: "Klik salah satu baris tabel", then: "Halaman Hasil kasus terbuka" },
        { t: "Tekan <b>Ctrl + K</b>, ketik nama kasus, lalu tekan Enter", then: "Langsung membuka kasus dari halaman mana pun" },
      ], 6, { info: true })}
      <div class="chips">${kelas.map((k) => `<button class="chip filter-chip${ui.riwayatFilter === k ? " on" : ""}" data-f="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      ${list.length ? `<div class="card"><table class="list-table"><thead><tr><th>Kasus</th><th>Perkiraan jenis</th><th>Segmentasi</th><th>Ringkasan</th><th>Dibuat</th></tr></thead><tbody>
        ${list.map((c) => `<tr class="click" data-go="${esc(c.id)}"><td><b>${esc(c.nama)}</b></td><td>${predChip(c.prediksi)}</td><td>${esc(SEG_LABEL[c.segmentasi?.metode] || "")}</td>
          <td class="muted" style="max-width:420px">${esc(c.ringkasan || "")}</td><td class="muted" style="white-space:nowrap">${esc(tgl(c.dibuat))}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="empty">Belum ada kasus${ui.riwayatFilter !== "Semua" ? " dengan filter ini" : ""}. <a class="btn primary sm" href="#/analisis#contoh">Coba data contoh</a></div>`}
    </div>`;
  };
  v.addEventListener("click", (e) => {
    const f = e.target.closest("[data-f]"); if (f) { ui.riwayatFilter = f.dataset.f; draw(); return; }
    const g = e.target.closest("[data-go]"); if (g) location.hash = "#/kasus/" + g.dataset.go;
  });
  draw();
});

/* =========================================================
   PANDUAN & METODE
   ========================================================= */
route(/^panduan$/, async (v) => {
  const anchor = (location.hash.split("#")[2] || "");
  const model = S.info?.model || {};
  v.innerHTML = `<div class="page" style="max-width:1250px"><div class="progress-line"><i></i></div></div>`;
  let md = "";
  try { const res = await fetch("/api/panduan"); if (!res.ok) throw new Error(); md = await res.text(); }
  catch (e) { v.innerHTML = `<div class="page"><div class="banner">Berkas panduan tidak dapat dimuat. Buka docs/PANDUAN-PENGGUNAAN.md secara langsung.</div></div>`; return; }
  const html = renderMd(md);
  const babs = [...md.matchAll(/^## (BAB (\d+) .*)$/gm)].map((m) => ({ id: "bab-" + m[2], t: m[1] }));
  v.innerHTML = `<div class="page" style="max-width:1250px">
    <div class="section-head"><div><h1>Panduan Penggunaan & Metode</h1><span class="sub">Disusun per bab. Kotak hijau menunjukkan langkah berikutnya setelah satu langkah selesai.</span></div>
      <div class="right"><span class="chip ${model.sumber === "demo-sintetis" ? "alat" : "accent"}">${model.sumber === "demo-sintetis" ? "Model demo (data sintetis)" : "Model terlatih"}</span></div></div>
    <div class="guide-layout">
      <nav class="card toc"><b>Daftar isi</b>${babs.map((x) => `<a data-toc="${x.id}">${esc(x.t.replace(/^BAB (\d+) /, "BAB $1 · "))}</a>`).join("")}</nav>
      <article class="card md">${html}</article>
    </div></div>`;
  const posOf = (el) => el.getBoundingClientRect().top - v.getBoundingClientRect().top + v.scrollTop;
  const go = (id) => { const el = $("#" + id, v); if (el) v.scrollTo({ top: posOf(el) - 12, behavior: "smooth" }); };
  v.addEventListener("click", (e) => { const a = e.target.closest("[data-toc]"); if (a) go(a.dataset.toc); });
  const spy = () => {
    let cur = babs[0]?.id;
    for (const x of babs) { const el = $("#" + x.id, v); if (el && posOf(el) - 80 <= v.scrollTop) cur = x.id; }
    $$("[data-toc]", v).forEach((a) => a.classList.toggle("on", a.dataset.toc === cur));
  };
  v.addEventListener("scroll", spy, { passive: true });
  spy();
  if (anchor) setTimeout(() => go(anchor), 60);
});

/* =========================================================
   PENGATURAN
   ========================================================= */
route(/^pengaturan$/, (v) => {
  const draw = () => {
    const amb = S.info?.pengaturan?.ambang_keyakinan ?? 0.6;
    v.innerHTML = `<div class="page" style="max-width:900px">
      <h1>Pengaturan</h1>
      <section class="card">
        <div class="setting"><div class="lbl"><b>Tema</b><small>Ikuti sistem, atau pilih terang/gelap.</small></div>
          <div class="seg">${[["sistem", "Sistem"], ["terang", "Terang"], ["gelap", "Gelap"]].map(([k, l]) => `<button data-tema="${k}" class="${pref("tema", "sistem") === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <div class="setting"><div class="lbl"><b>Ukuran huruf</b><small>Untuk layar 14" dengan skala 150%, "Normal" sudah pas.</small></div>
          <div class="seg">${[[14, "Kecil"], [15, "Normal"], [16.5, "Besar"], [18, "Sangat besar"]].map(([k, l]) => `<button data-fs="${k}" class="${+pref("ukuranHuruf", 15) === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <div class="setting"><div class="lbl"><b>Kotak panduan</b><small>Kotak hijau langkah demi langkah di setiap halaman, misalnya “setelah mengunggah T1c, pilih metode segmentasi”.</small></div>
          <div class="seg">${[["on", "Tampilkan"], ["off", "Sembunyikan"]].map(([k, l]) => `<button data-panduan="${k}" class="${pref("panduan", "on") === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
      </section>
      <section class="card">
        <div class="setting"><div class="lbl"><b>Ambang keyakinan kelas “Lainnya”</b><small>Prediksi dengan keyakinan di bawah ambang ini masuk kelas Lainnya / perlu telaah. Semua kasus dihitung ulang setelah diubah.</small></div>
          <div class="seg">${[0.5, 0.6, 0.7, 0.8].map((k) => `<button data-amb="${k}" class="${Math.abs(amb - k) < 1e-6 ? "on" : ""}">${k * 100}%</button>`).join("")}</div></div>
        <div class="setting"><div class="lbl"><b>Folder data</b><small>Hasil analisis tersimpan di sini. Folder ini tidak ikut diunggah ke GitHub (.gitignore).</small><div style="margin-top:6px"><code class="path">${esc(S.info?.folder_data || "")}</code></div></div></div>
        <div class="setting"><div class="lbl"><b>Pembaca NIfTI</b><small>${S.info?.nibabel ? "nibabel terpasang." : "nibabel belum terpasang, memakai pembaca NIfTI-1 bawaan. Pasang dengan: pip install nibabel"}</small></div></div>
      </section>
      <p class="muted" style="font-size:.85rem">Sistem Bantu Evaluasi Tumor Otak v${esc(S.info?.versi || "")} · Berjalan lokal di laptopmu, tanpa internet.</p>
    </div>`;
  };
  v.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-tema]"); if (t) { setPref("tema", t.dataset.tema); applySettings(); draw(); }
    const f = e.target.closest("[data-fs]"); if (f) { setPref("ukuranHuruf", f.dataset.fs); applySettings(); draw(); }
    const g = e.target.closest("[data-panduan]"); if (g) { setPref("panduan", g.dataset.panduan); draw(); toast(g.dataset.panduan === "on" ? "Kotak panduan ditampilkan" : "Kotak panduan disembunyikan"); }
    const a = e.target.closest("[data-amb]");
    if (a) {
      try {
        S.info.pengaturan = await postJSON("/api/settings", { ambang_keyakinan: +a.dataset.amb });
        await loadCases(); toast("Ambang disimpan dan semua kasus dihitung ulang"); draw();
      } catch (er) { toast(er.message, true); }
    }
  });
  draw();
});

/* =========================================================
   PENCARIAN (Ctrl+K)
   ========================================================= */
let srSel = 0, srItems = [];
function closeSearch() { const r = $("#searchResults"); if (r) r.hidden = true; }
function runSearch(q) {
  const box = $("#searchResults");
  q = q.trim().toLowerCase();
  if (!q) { box.hidden = true; return; }
  const hit = (s) => String(s || "").toLowerCase().includes(q);
  const list = S.cases.filter((c) => hit(c.nama) || hit(c.prediksi?.nama) || hit(c.ringkasan)).slice(0, 10);
  srItems = list.map((c) => ["#/kasus/" + c.id, `${ico("scan").replace("<svg", '<svg width="20" height="20" style="color:var(--accent)"')}<b>${esc(c.nama)}</b><small>${esc(c.prediksi?.nama || "")}</small>`]);
  srSel = 0;
  box.innerHTML = !srItems.length ? `<div class="sr-empty">Tidak ada kasus untuk “${esc(q)}”</div>` :
    `<div class="sr-group">Kasus</div>` + srItems.map((it, i) => `<div class="sr-item" data-i="${i}">${it[1]}</div>`).join("");
  box.hidden = false;
  markSel();
}
function markSel() { $$(".sr-item").forEach((el) => el.classList.toggle("sel", +el.dataset.i === srSel)); }
function goSel(i) { const it = srItems[i]; if (!it) return; $("#searchInput").value = ""; closeSearch(); $("#searchInput").blur(); location.hash = it[0]; }
function initSearch() {
  const inp = $("#searchInput");
  inp.addEventListener("input", () => runSearch(inp.value));
  inp.addEventListener("focus", () => inp.value && runSearch(inp.value));
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { srSel = Math.min(srSel + 1, srItems.length - 1); markSel(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { srSel = Math.max(srSel - 1, 0); markSel(); e.preventDefault(); }
    else if (e.key === "Enter") { goSel(srSel); e.preventDefault(); }
    else if (e.key === "Escape") { inp.value = ""; closeSearch(); inp.blur(); }
  });
  $("#searchResults").addEventListener("mousedown", (e) => { const it = e.target.closest(".sr-item"); if (it) { e.preventDefault(); goSel(+it.dataset.i); } });
  inp.addEventListener("blur", () => setTimeout(closeSearch, 120));
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inp.focus(); inp.select(); }
    if (e.altKey && e.key === "ArrowLeft") history.back();
  });
}

/* ---------- mulai ---------- */
(async function start() {
  applySettings();
  try {
    [S.info, S.samples] = await Promise.all([api("/api/info"), api("/api/samples")]);
    await loadCases();
  } catch (e) {
    $("#view").innerHTML = `<div class="page"><div class="banner">Server aplikasi tidak dapat dihubungi. Jalankan <code>python -m evaltumor</code> lalu muat ulang halaman ini.</div></div>`;
    return;
  }
  initSearch();
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-hide-guide]")) {
      setPref("panduan", "off");
      $$(".guide[data-guide]").forEach((g) => g.remove());
      toast("Kotak panduan disembunyikan. Tampilkan lagi di Pengaturan › Kotak panduan.");
      return;
    }
    const bab = e.target.closest("[data-bab]");
    if (bab) location.hash = "#/panduan#bab-" + bab.dataset.bab;
  });
  window.addEventListener("hashchange", router);
  router();
})();
