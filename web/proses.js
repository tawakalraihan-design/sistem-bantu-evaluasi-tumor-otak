"use strict";

/* =========================================================
   MODE PRESENTASI · ALUR PROSES 1–10
   Pola diadaptasi dari aplikasi EMG Squat Lab: satu tab per proses,
   panel gelap "PROSES N" dengan sub-langkah, grafik di kiri,
   kartu penjelasan di kanan, dan kotak hijau "Yang saya jelaskan"
   berisi naskah presenter serta langkah berikutnya.
   Memakai fungsi bantu dari app.js (esc, num, pct, ico, api, route, $, $$).
   ========================================================= */

const TIM = [
  { id: "RA", nama: "Raihan Achmad Tawakkal", nrp: "5049241046", peran: "Aplikasi, ekstraksi fitur, midline shift", warna: "var(--alat)" },
  { id: "TR", nama: "Tabina Rachmalia Anjani", nrp: "5049241059", peran: "Data MRI, praproses, segmentasi", warna: "var(--penting)" },
  { id: "RO", nama: "Raissa Omar Zhafif", nrp: "5049241069", peran: "Klasifikasi dan evaluasi model", warna: "var(--accent)" },
];
const timOf = (id) => TIM.find((t) => t.id === id);

const ISTILAH = {
  "MRI": "Magnetic Resonance Imaging: pencitraan dengan medan magnet, tanpa radiasi pengion.",
  "T1c": "Sekuens T1 setelah pemberian kontras gadolinium. Bagian tumor yang aktif tampak terang.",
  "FLAIR": "Fluid-Attenuated Inversion Recovery: sinyal cairan ditekan sehingga edema tampak terang.",
  "NIfTI": "Format berkas volume 3D untuk riset neuroimaging (.nii / .nii.gz).",
  "voxel": "Piksel 3D. Ukurannya (mm) disebut spacing.",
  "RAS": "Arah sumbu standar: x ke kanan pasien, y ke depan (anterior), z ke atas (superior).",
  "z-score": "Nilai intensitas dikurangi median otak lalu dibagi sebaran (IQR/1,349). Satuan: berapa kali sebaran dari nilai tengah.",
  "segmentasi": "Memberi label pada setiap voxel: otak, tumor, atau edema.",
  "edema": "Pembengkakan jaringan otak di sekitar tumor, terang pada FLAIR/T2.",
  "lesi": "Satu area tumor yang terpisah dari area tumor lain.",
  "connected components": "Metode memisahkan kelompok voxel yang saling bersentuhan menjadi lesi-lesi terpisah.",
  "distance transform": "Peta jarak setiap voxel ke tepi otak terdekat, dalam mm.",
  "midline shift": "Pergeseran struktur garis tengah otak akibat desakan massa, dalam mm.",
  "falx": "Lipatan selaput otak (dura) di garis tengah, pemisah belahan otak kiri dan kanan.",
  "septum pellucidum": "Sekat tipis di antara dua ventrikel lateral.",
  "sella": "Cekungan tulang di dasar tengkorak, tempat kelenjar hipofisis.",
  "HistGradientBoosting": "Kumpulan pohon keputusan yang dibangun bertahap; dapat menerima nilai kosong.",
  "probabilitas": "Peluang (0–100%) yang diberikan model untuk tiap kelas.",
  "occlusion": "Cara menjelaskan model: satu fitur diganti nilai tengah, lalu dilihat perubahan peluangnya.",
  "leave-one-source-out": "Evaluasi dengan satu dataset (sumber) dijadikan data uji, sisanya data latih.",
};
const T = (w, label) => `<span class="term" tabindex="0" title="${esc(ISTILAH[w] || "")}">${esc(label || w)}</span>`;

/* ---------- grafik SVG ---------- */
const C = { otak: "#9aa6b2", tumor: "var(--alat)", edema: "var(--penting)", accent: "var(--accent)", grid: "var(--border)", text: "var(--text-3)" };

function svgHist({ edges, series, vlines = [], xlabel = "", sqrt = false, height = 260 }) {
  const W = 640, H = height, L = 44, R = 12, Tp = 14, B = 40;
  const n = edges.length - 1;
  const tot = Array.from({ length: n }, (_, i) => series.reduce((a, s) => a + (s.counts[i] || 0), 0));
  const f = sqrt ? Math.sqrt : (x) => x;
  const ymax = Math.max(1, ...tot.map(f));
  const x0 = edges[0], x1 = edges[n];
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => H - B - (f(v) / ymax) * (H - Tp - B);
  let g = "";
  for (let k = 0; k <= 4; k++) { const yy = Tp + (k * (H - Tp - B)) / 4; g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="${C.grid}" stroke-width="1"/>`; }
  for (let i = 0; i < n; i++) {
    let base = 0;
    for (const s of series) {
      const c = s.counts[i] || 0;
      if (!c) continue;
      const y0 = Y(base), y1 = Y(base + c);
      g += `<rect x="${X(edges[i]) + 0.5}" y="${y1}" width="${Math.max(X(edges[i + 1]) - X(edges[i]) - 1, 0.5)}" height="${Math.max(y0 - y1, 0.5)}" fill="${s.color}"/>`;
      base += c;
    }
  }
  const ticks = 6;
  for (let k = 0; k <= ticks; k++) { const v = x0 + (k * (x1 - x0)) / ticks; g += `<text x="${X(v)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="${C.text}">${num(v, Math.abs(x1 - x0) < 30 ? 1 : 0)}</text>`; }
  for (const v of vlines) {
    if (v.x < x0 || v.x > x1) continue;
    g += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${Tp - 4}" y2="${H - B}" stroke="${v.color || "var(--text)"}" stroke-width="2" stroke-dasharray="5 4"/>
      <text x="${X(v.x) + 6}" y="${Tp + 10}" font-size="12" font-weight="700" fill="${v.color || "var(--text)"}">${esc(v.label)}</text>`;
  }
  g += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="${C.text}">${esc(xlabel)}</text>
    <text x="12" y="${(Tp + H - B) / 2}" font-size="11" fill="${C.text}" transform="rotate(-90 12 ${(Tp + H - B) / 2})" text-anchor="middle">jumlah voxel${sqrt ? " (skala akar)" : ""}</text>`;
  const legend = series.filter((s) => s.label).map((s) => `<span class="legend"><i class="sw" style="background:${s.color}"></i> ${esc(s.label)}</span>`).join("");
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg>${legend ? `<div class="legend-row">${legend}</div>` : ""}</div>`;
}

function svgBars(items, { max, fmt = (v) => pct(v), unit = "" } = {}) {
  const mx = max ?? Math.max(1e-9, ...items.map((i) => i.value));
  return `<div class="bars">${items.map((i) => `<div class="bar-row${i.top ? " top" : ""}"><span class="bl">${esc(i.label)}</span>
    <div class="bt"><i style="width:${Math.max(0, Math.min(1, i.value / mx)) * 100}%;background:${i.color || "var(--penting)"}"></i>${i.mark != null ? `<b class="bmark" style="left:${(i.mark / mx) * 100}%"></b>` : ""}</div>
    <span class="bv">${fmt(i.value)}${unit}</span></div>`).join("")}</div>`;
}

function svgDiverging(rows) {
  const mx = Math.max(0.05, ...rows.map((r) => Math.abs(r.delta)));
  return `<div class="bars">${rows.map((r) => {
    const w = (Math.abs(r.delta) / mx) * 50;
    return `<div class="bar-row div"><span class="bl">${esc(r.label)}</span><div class="bt mid"><i style="width:${w}%;${r.delta >= 0 ? "left:50%;background:var(--inti)" : "right:50%;background:var(--alat)"}"></i></div><span class="bv">${r.kosong ? "–" : (r.delta >= 0 ? "+" : "") + Math.round(r.delta * 100) + "%"}</span></div>`;
  }).join("")}</div>`;
}

/* rentang fitur tiap kelas (p10–p90, kotak p25–p75, median) + garis nilai kasus */
function svgRange(fiturLabel, satuan, stats, value, names) {
  const kelas = Object.keys(stats).filter((k) => stats[k]);
  if (!kelas.length) return "";
  const all = kelas.flatMap((k) => stats[k]).concat(value != null ? [value] : []);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1e-9) hi = lo + 1;
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const W = 560, rowH = 30, L = 150, R = 16, H = kelas.length * rowH + 34;
  const X = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const col = { glioblastoma: "#7b61ff", meningioma: "#0b8a7d", hipofisis: "#d9480f", metastasis: "#3b6fd8" };
  let g = "";
  kelas.forEach((k, i) => {
    const [p10, p25, p50, p75, p90] = stats[k];
    const y = 14 + i * rowH + rowH / 2;
    g += `<text x="${L - 10}" y="${y + 4}" text-anchor="end" font-size="12" fill="var(--text-2)">${esc(names[k] || k)}</text>
      <line x1="${X(p10)}" x2="${X(p90)}" y1="${y}" y2="${y}" stroke="${col[k]}" stroke-width="2"/>
      <rect x="${X(p25)}" y="${y - 8}" width="${Math.max(X(p75) - X(p25), 2)}" height="16" rx="4" fill="${col[k]}" opacity=".28" stroke="${col[k]}"/>
      <line x1="${X(p50)}" x2="${X(p50)}" y1="${y - 8}" y2="${y + 8}" stroke="${col[k]}" stroke-width="2.5"/>`;
  });
  if (value != null) {
    g += `<line x1="${X(value)}" x2="${X(value)}" y1="6" y2="${H - 24}" stroke="var(--text)" stroke-width="2" stroke-dasharray="4 3"/>
      <text x="${Math.min(X(value) + 5, W - 90)}" y="${H - 10}" font-size="11" font-weight="700" fill="var(--text)">kasus ini: ${num(value, 2)}</text>`;
  }
  g += `<text x="${L}" y="${H - 10}" font-size="10" fill="${C.text}">${num(lo + pad, 1)}</text><text x="${W - R}" y="${H - 10}" font-size="10" fill="${C.text}" text-anchor="end">${num(hi - pad, 1)}</text>`;
  return `<div class="chart range"><div class="chart-title">${esc(fiturLabel)}${satuan ? ` <span class="muted">(${esc(satuan)})</span>` : ""}</div><svg viewBox="0 0 ${W} ${H}">${g}</svg></div>`;
}

/* skema otak: tampak atas dan samping dengan posisi lesi dan sella */
function svgLokasi(lesi, sella = [0.5, 0.56, 0.3]) {
  const box = (title, ax, ay, flipX, w = 240, h = 200) => {
    const px = (v) => 20 + (flipX ? 1 - v : v) * (w - 40);
    const py = (v) => 20 + (1 - v) * (h - 40);
    let s = `<g><text x="${w / 2}" y="14" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-2)">${title}</text>
      <ellipse cx="${w / 2}" cy="${h / 2 + 4}" rx="${(w - 40) / 2}" ry="${(h - 40) / 2}" fill="var(--surface-2)" stroke="var(--text-3)" stroke-width="1.5"/>`;
    s += `<g transform="translate(${px(sella[ax])},${py(sella[ay]) + 4})"><path d="M-6 0h12M0 -6v12" stroke="var(--accent-strong)" stroke-width="2.5"/></g>`;
    lesi.forEach((l, i) => {
      const r = Math.max(5, Math.min(16, Math.cbrt(l.volume_ml) * 4));
      s += `<circle cx="${px(l.pusat_relatif[ax])}" cy="${py(l.pusat_relatif[ay]) + 4}" r="${r}" fill="var(--alat)" opacity="${i ? 0.6 : 0.9}" stroke="#fff" stroke-width="1.5"/>
        <text x="${px(l.pusat_relatif[ax])}" y="${py(l.pusat_relatif[ay]) + 8}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${l.no}</text>`;
    });
    return s + "</g>";
  };
  return `<div class="chart"><svg viewBox="0 0 520 210">
      ${box("Tampak atas (aksial)", 0, 1, true)}
      <g transform="translate(270,0)">${box("Tampak samping (sagital)", 1, 2, true)}</g>
      <text x="22" y="200" font-size="10" fill="var(--text-3)">Ka</text><text x="228" y="200" font-size="10" fill="var(--text-3)">Ki</text>
      <text x="292" y="200" font-size="10" fill="var(--text-3)">A</text><text x="500" y="200" font-size="10" fill="var(--text-3)">P</text>
    </svg><div class="legend-row"><span class="legend"><i class="sw tumor"></i> Lesi (nomor sesuai urutan volume)</span><span class="legend"><b style="color:var(--accent-strong)">+</b> Perkiraan posisi sella</span></div></div>`;
}

function svgDuaTahap(pr, names) {
  if (!pr) return "";
  const p1 = pr.tahap1, p2 = pr.tahap2;
  const node = (x, y, w, label, val, on) => `<g><rect x="${x}" y="${y}" width="${w}" height="46" rx="10" fill="${on ? "var(--accent-soft)" : "var(--surface)"}" stroke="${on ? "var(--accent)" : "var(--border)"}" stroke-width="${on ? 2 : 1.2}"/>
    <text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--text)">${esc(label)}</text>
    <text x="${x + w / 2}" y="${y + 37}" text-anchor="middle" font-size="12" fill="var(--text-2)">${val}</text></g>`;
  const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}" fill="none" stroke="var(--text-3)" stroke-width="1.5"/>`;
  const primTop = (p1.primer || 0) >= (p1.sekunder || 0);
  const best2 = Object.entries(p2).sort((a, b) => b[1] - a[1])[0][0];
  const xs = { glioblastoma: 20, meningioma: 200, hipofisis: 380 };
  let s = node(250, 6, 160, "MRI + 11 fitur", "masukan", false);
  s += line(330, 52, 160, 92) + line(330, 52, 500, 92);
  s += node(70, 92, 180, "Tahap 1 · Primer", pct(p1.primer), primTop) + node(410, 92, 180, "Sekunder · Metastasis", pct(p1.sekunder), !primTop);
  for (const k of ["glioblastoma", "meningioma", "hipofisis"]) s += line(160, 138, xs[k] + 80, 186);
  for (const k of ["glioblastoma", "meningioma", "hipofisis"]) s += node(xs[k], 186, 160, names[k], `${pct(p2[k])} → ${pct(pr.akhir[k])}`, primTop && k === best2);
  return `<div class="chart"><svg viewBox="0 0 610 240">${s}</svg><div class="legend-row"><span class="muted">Angka tahap 2: peluang di dalam kelompok primer → peluang gabungan (dikali peluang primer).</span></div></div>`;
}

function svgMidlineKonsep(mm) {
  const shift = Math.min(18, (mm ?? 6) * 2);
  return `<div class="chart"><svg viewBox="0 0 360 300">
    <ellipse cx="180" cy="150" rx="130" ry="135" fill="var(--surface-2)" stroke="var(--text-3)" stroke-width="1.5"/>
    <line x1="180" y1="20" x2="180" y2="280" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 5"/>
    <circle cx="180" cy="26" r="6" fill="var(--accent)"/><text x="190" y="30" font-size="12" fill="var(--text-2)">falx anterior</text>
    <circle cx="180" cy="274" r="6" fill="var(--accent)"/><text x="190" y="278" font-size="12" fill="var(--text-2)">falx posterior</text>
    <ellipse cx="${180 - shift - 18}" cy="140" rx="13" ry="42" fill="#555"/><ellipse cx="${180 - shift + 18}" cy="140" rx="13" ry="42" fill="#555"/>
    <line x1="${180 - shift}" y1="105" x2="${180 - shift}" y2="175" stroke="#ffd43b" stroke-width="4"/>
    <line x1="${180 - shift}" y1="140" x2="180" y2="140" stroke="#ffd43b" stroke-width="2"/>
    <text x="${180 - shift - 4}" y="196" font-size="12" text-anchor="end" fill="var(--text)">septum</text>
    <text x="${186}" y="136" font-size="13" font-weight="700" fill="var(--text)">${mm != null ? num(mm) + " mm" : "jarak = MLS"}</text>
    <circle cx="245" cy="150" r="34" fill="var(--alat)" opacity=".8"/><text x="245" y="154" text-anchor="middle" font-size="12" fill="#fff" font-weight="700">massa</text>
  </svg></div>`;
}

function svgRAS() {
  return `<div class="chart"><svg viewBox="0 0 420 260">
    <defs><marker id="ah" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker></defs>
    <g transform="translate(150,170)" font-size="13" font-weight="700">
      <line x1="0" y1="0" x2="130" y2="0" stroke="var(--alat)" stroke-width="3" color="var(--alat)" marker-end="url(#ah)"/><text x="138" y="5" fill="var(--alat)">x → Kanan (R)</text>
      <line x1="0" y1="0" x2="-80" y2="60" stroke="var(--penting)" stroke-width="3" color="var(--penting)" marker-end="url(#ah)"/><text x="-190" y="78" fill="var(--penting)">y → Depan / Anterior (A)</text>
      <line x1="0" y1="0" x2="0" y2="-130" stroke="var(--accent)" stroke-width="3" color="var(--accent)" marker-end="url(#ah)"/><text x="8" y="-130" fill="var(--accent)">z → Atas / Superior (S)</text>
    </g>
    <ellipse cx="150" cy="120" rx="58" ry="66" fill="none" stroke="var(--text-3)" stroke-dasharray="4 4"/>
  </svg></div>`;
}

/* ---------- gambar irisan ---------- */
function irisan(r, axis, i, layers, { label = "", marks = "" } = {}) {
  const [X, Y, Z] = r.dimensi, sp = r.spacing_mm;
  const g = { aksial: [X * sp[0], Y * sp[1], ["Ka", "Ki", "A", "P"]], koronal: [X * sp[0], Z * sp[2], ["Ka", "Ki", "S", "I"]], sagital: [Y * sp[1], Z * sp[2], ["A", "P", "S", "I"]] }[axis];
  const base = `/api/cases/${encodeURIComponent(r.id)}/slice?axis=${axis}&i=${i}`;
  return `<figure class="mini"><div class="stage"><div class="stage-inner" style="aspect-ratio:${g[0]} / ${g[1]}">
      ${layers.map(([ly, op]) => `<img src="${base}&layer=${ly}" alt="" class="${ly === "t1c" || ly === "flair" || ly === "t2" ? "smooth" : ""}" style="opacity:${op}" onerror="this.style.display='none'">`).join("")}${marks}</div>
      <span class="orient o-l">${g[2][0]}</span><span class="orient o-r">${g[2][1]}</span><span class="orient o-t">${g[2][2]}</span><span class="orient o-b">${g[2][3]}</span></div>
    ${label ? `<figcaption>${label}</figcaption>` : ""}</figure>`;
}

/* ---------- isi 10 proses ---------- */
function prosesSteps(r, ms) {
  const f = r.fitur, info = r.info, p = r.prediksi || {}, pr = r.probabilitas, names = S.info?.kelas || {};
  const cen = info.pusat_lesi_terbesar || r.dimensi.map((d) => d >> 1);
  const z = cen[2];
  const hasT = (f.jumlah_lesi || 0) > 0;
  const P = r.proses || {};
  const vml = r.spacing_mm.reduce((a, b) => a * b, 1) / 1000;
  const top = p.kandidat || p.kelas;
  const seqs = [["t1c", "T1c"], ...(r.sekuens.includes("FLAIR") ? [["flair", "FLAIR"]] : []), ...(r.sekuens.includes("T2") ? [["t2", "T2"]] : [])];
  const tidakAda = (apa) => `<div class="empty">${apa} belum tersedia untuk kasus ini. Analisis ulang kasus ini dengan versi aplikasi terbaru.</div>`;
  const edSrc = P.edema_src;
  const zHist = (h, thr, judul) => svgHist({ edges: h.z.tepi, sqrt: true, xlabel: `z-score ${judul}`,
    series: [{ counts: h.z.otak, color: C.otak, label: "jaringan otak" }, { counts: h.z.tumor, color: C.tumor, label: "tumor" }, { counts: h.z.edema, color: C.edema, label: "edema" }],
    vlines: thr != null ? [{ x: thr, label: `ambang z = ${num(thr, 1)}`, color: "var(--text)" }] : [] });
  const lesiBars = (info.lesi || []).map((l, i) => ({ label: `Lesi ${l.no}`, value: l.volume_ml, color: "var(--alat)", top: i === 0 }));

  return [
    {
      no: 1, judul: "Pengantar", sub: "Judul, tim, latar belakang, dan rumusan masalah", oleh: ["RA", "TR", "RO"],
      teori: "Tumor otak dibedakan menjadi primer (berasal dari jaringan otak dan selaputnya, misalnya glioblastoma, meningioma, adenoma hipofisis) dan sekunder (metastasis dari organ lain). Ciri pencitraan seperti lokasi, jumlah lesi, dan luas edema sudah dipakai radiolog sehari-hari, sehingga cocok dijadikan fitur model yang mudah dijelaskan.",
      langkah: [
        { t: "Judul dan tim", hero: true,
          side: { title: "Proyek kelompok", text: "Prototipe sistem bantu evaluasi tumor otak pada MRI untuk mata kuliah Pembelajaran Mesin untuk Data Medis.", kv: [["Kelas", "5 (4 jenis + Lainnya)"], ["Fitur", "11 fitur klinis"], ["Model", r.model?.sumber || "–"]] },
          script: `Kami membangun sistem yang membantu dokter menilai tumor otak dari ${T("MRI")}. Sistem ini mengukur tumor, lalu memperkirakan jenisnya berdasarkan fitur yang biasa dipakai radiolog: lokasi, jumlah ${T("lesi")}, dan luas ${T("edema")}.` },
        { t: "Latar belakang",
          visual: () => `<div class="bg-grid">${[
            ["Penilaian masih manual", "Ukuran tumor, edema, dan midline shift umumnya diperkirakan visual atau diukur manual per irisan, sehingga lama dan bergantung pengamat."],
            ["Model kotak hitam", "Banyak model deep learning langsung memberi label jenis tumor tanpa menunjukkan alasan klinisnya."],
            ["Ciri klinis sudah dikenal", "Meningioma menempel dura, hipofisis di sella, metastasis sering multipel dengan edema luas, glioblastoma besar dan nekrotik."],
          ].map(([h, t]) => `<div class="card panel"><h3>${h}</h3><p class="txt">${t}</p></div>`).join("")}</div>`,
          side: { title: "Masalah", text: "Dibutuhkan sistem yang mengukur secara otomatis dan menjelaskan prediksinya dengan bahasa klinis." },
          script: "Ada tiga masalah: penilaian manual yang lama, model yang tidak bisa dijelaskan, padahal ciri klinis tiap jenis tumor sebenarnya sudah dikenal. Kami memanfaatkan ciri itu sebagai fitur." },
        { t: "Rumusan masalah",
          visual: () => `<ol class="rm">${[
            "Bagaimana mengukur tumor, edema, dan midline shift secara otomatis dari MRI?",
            "Apakah fitur lokasi, jumlah lesi, dan luas edema dapat membedakan tumor primer dan sekunder?",
            "Seberapa baik model dua tahap membedakan glioblastoma, meningioma, dan adenoma hipofisis, dan fitur apa yang paling berpengaruh?",
          ].map((t, i) => `<li><b>RM${i + 1}</b><span>${t}</span></li>`).join("")}</ol>`,
          side: { title: "Tujuan", text: "Menjawab tiga rumusan masalah melalui prototipe aplikasi yang dapat dipakai dan diuji dokter." },
          script: "Kami punya tiga rumusan masalah. Langkah 2 sampai 6 menjawab RM1 tentang pengukuran, langkah 7 dan 8 menjawab RM2 dan RM3 tentang klasifikasi, dan langkah 9 menjelaskan fitur yang berpengaruh." },
      ],
    },
    {
      no: 2, judul: "Data MRI", sub: "Sekuens, ukuran voxel, dan sebaran intensitas", oleh: ["TR"],
      teori: "MRI disimpan sebagai volume 3D. T1c memperlihatkan bagian tumor yang menyerap kontras, sedangkan FLAIR/T2 memperlihatkan edema. Dataset rujukan: BraTS 2021 (glioma), BraTS 2023 Meningioma, BraTS-METS 2023, dan dataset hipofisis Pandit dkk. 2025.",
      langkah: [
        { t: "Sekuens yang dipakai",
          visual: () => `<div class="mini-grid">${seqs.map(([k, l]) => irisan(r, "aksial", z, [[k, 1]], { label: l })).join("")}</div>`,
          side: { title: "Masukan kasus ini", text: `Format ${T("NIfTI")}. Semua sekuens harus sejajar dan berukuran sama.`, kv: [["Sekuens", r.sekuens.join(", ")], ["Dimensi", r.dimensi.join(" × ")], [T("voxel", "Ukuran voxel"), r.spacing_mm.map((s) => num(s, 1)).join(" × ") + " mm"], ["Sumber", r.sumber]] },
          script: `Kasus ini memakai ${r.sekuens.join(" dan ")}. Di ${T("T1c")} tumor yang aktif tampak terang${r.sekuens.includes("FLAIR") ? `, dan di ${T("FLAIR")} edema di sekitarnya tampak terang` : ""}. Volumenya ${r.dimensi.join(" × ")} ${T("voxel")}.` },
        { t: "Tiga arah irisan",
          visual: () => `<div class="mini-grid">${irisan(r, "aksial", cen[2], [["t1c", 1]], { label: "Aksial (atas–bawah)" })}${irisan(r, "koronal", cen[1], [["t1c", 1]], { label: "Koronal (depan–belakang)" })}${irisan(r, "sagital", cen[0], [["t1c", 1]], { label: "Sagital (samping)" })}</div>`,
          side: { title: "Konvensi tampilan", text: "Konvensi radiologi: sisi kanan pasien (Ka) tampil di kiri layar. A = depan, P = belakang, S = atas, I = bawah." },
          script: "Volume yang sama bisa dilihat dari tiga arah. Semua irisan ini memotong pusat lesi terbesar, jadi tumornya terlihat di ketiga gambar." },
        { t: "Sebaran intensitas mentah",
          visual: () => P.t1c ? svgHist({ edges: P.t1c.raw.tepi, series: [{ counts: P.t1c.raw.jumlah, color: "var(--penting)", label: "voxel di dalam otak (T1c)" }], xlabel: "intensitas T1c mentah", vlines: [{ x: P.t1c.raw.median, label: "median", color: "var(--accent-strong)" }] }) : tidakAda("Histogram"),
          side: { title: "Kenapa perlu dinormalisasi?", text: "Angka intensitas MRI tidak punya satuan tetap. Nilainya berbeda antar-pemindai dan antar-pasien, jadi tidak bisa langsung dibandingkan.", kv: P.t1c ? [["Median", num(P.t1c.raw.median, 0)], ["Sebaran (IQR/1,349)", num(P.t1c.raw.sd_iqr, 0)]] : [] },
          script: "Histogram ini menunjukkan sebaran intensitas di dalam otak. Angkanya bergantung pada pemindai, jadi di langkah berikutnya kami ubah ke skala yang sama untuk semua pasien." },
      ],
    },
    {
      no: 3, judul: "Praproses", sub: "Orientasi RAS, mask otak, normalisasi z-score", oleh: ["TR"],
      teori: "Praproses menyeragamkan data: (1) reorientasi ke RAS memakai matriks affine dari header NIfTI, (2) mask otak dengan ambang intensitas, operasi morfologi, dan komponen terbesar, (3) z-score robust: z = (I − median) / (IQR/1,349), dihitung hanya di dalam otak.",
      langkah: [
        { t: "Orientasi RAS", visual: svgRAS,
          side: { title: "Menyamakan arah", text: `Berkas MRI dari pemindai berbeda bisa tersimpan dengan arah sumbu berbeda. Semua volume diubah ke ${T("RAS")} agar kiri–kanan dan lokasi konsisten.` },
          script: `Langkah pertama praproses adalah menyamakan arah. Semua volume kami ubah ke orientasi ${T("RAS")}: x ke kanan, y ke depan, z ke atas. Tanpa ini, lesi di kanan bisa terbaca di kiri.` },
        { t: "Mask otak",
          visual: () => `<div class="mini-grid two">${irisan(r, "aksial", z, [["t1c", 1]], { label: "T1c" })}${irisan(r, "aksial", z, [["t1c", 1], ["brain", 0.45]], { label: "Mask otak (hijau)" })}</div>`,
          side: { title: "Area yang dianalisis", text: "Hanya voxel di dalam mask otak yang dipakai untuk menghitung statistik dan fitur.", kv: P.voxel ? [["Voxel otak", P.voxel.otak.toLocaleString("id-ID")], ["Volume otak", num(P.voxel.otak * vml, 0) + " mL"]] : [] },
          script: `Area hijau adalah mask otak. Semua perhitungan berikutnya hanya memakai voxel di dalam area ini${P.voxel ? `, sekitar ${num(P.voxel.otak * vml, 0)} mL` : ""}.` },
        { t: "Normalisasi z-score",
          visual: () => P.t1c ? svgHist({ edges: P.t1c.z.tepi, sqrt: true, xlabel: "z-score T1c", series: [{ counts: P.t1c.z.otak.map((c, i) => c + P.t1c.z.tumor[i] + P.t1c.z.edema[i]), color: "var(--penting)", label: "semua voxel otak" }], vlines: [{ x: 0, label: "median = 0", color: "var(--accent-strong)" }] }) : tidakAda("Histogram z-score"),
          side: { title: "Rumus", text: `${T("z-score")} = (intensitas − median otak) ÷ (IQR ÷ 1,349). Median dan IQR dipakai, bukan rata-rata dan simpangan baku, agar tidak terpengaruh tumor yang sangat terang.` },
          script: `Setelah dinormalisasi, nilai tengah otak menjadi nol. Nilai 3 artinya tiga kali sebaran di atas jaringan otak normal. Skala ini sama untuk semua pasien.` },
      ],
    },
    {
      no: 4, judul: "Segmentasi", sub: "Memisahkan tumor dan edema", oleh: ["TR"],
      teori: "Metode baseline memakai ambang z-score: wilayah abnormal = FLAIR/T2 dengan z > 1,5 (komponen besar saja, rongga diisi); tumor = T1c dengan z > 1,25 di dalam wilayah itu lalu rongganya diisi (agar inti nekrotik ikut); edema = wilayah abnormal dikurangi tumor. Tanpa FLAIR/T2, tumor = T1c dengan z > 3 dan edema tidak diukur. Ambang dipilih pada 10 kasus BraTS (MSD) dan diuji pada 10 kasus lain; hasilnya tetap perkiraan kasar. Untuk data nyata dipakai mask berlabel BraTS (1 nekrotik, 2 edema, 3/4 menyerap kontras) atau model nnU-Net.",
      langkah: [
        { t: "Ambang tumor di T1c",
          visual: () => P.t1c ? zHist(P.t1c, P.ambang?.tumor_z, "T1c") : tidakAda("Histogram"),
          side: { title: r.segmentasi.metode === "baseline" ? `Ambang z > ${num(P.ambang?.tumor_z ?? 3, 2)}` : "Mask unggahan", text: r.segmentasi.metode === "baseline" ? "Voxel tumor (oranye) berada jauh di kanan, di atas ambang. Jaringan otak normal (abu-abu) berkumpul di sekitar 0." : "Kasus ini memakai mask berlabel, jadi tidak ada ambang. Grafik menunjukkan di mana voxel tumor berada pada skala z-score.", kv: P.voxel ? [["Voxel tumor", (P.voxel.tumor || 0).toLocaleString("id-ID")]] : [] },
          script: `Di ${T("T1c")}, tumor yang menyerap kontras jauh lebih terang dari otak normal. ${r.segmentasi.metode === "baseline" ? "Kami menandai voxel dengan z-score di atas 3 sebagai tumor, lalu mengisi rongganya." : "Karena kasus ini memakai mask berlabel, grafik ini dipakai untuk memeriksa bahwa label tumor memang berada di nilai terang."}` },
        { t: "Ambang edema",
          visual: () => edSrc ? zHist(edSrc, P.ambang?.edema_z, edSrc.sekuens) : `<div class="empty">Kasus ini tidak memiliki FLAIR atau T2, sehingga edema tidak diukur. Ini wajar pada dataset hipofisis.</div>`,
          side: { title: "Edema", text: edSrc ? `Pada ${edSrc.sekuens}, edema (biru) lebih terang dari otak normal. Hanya area terang yang menempel pada tumor yang dihitung sebagai edema.` : "Tanpa FLAIR/T2, fitur edema dibiarkan kosong. Model tetap bisa bekerja karena menerima nilai kosong.", kv: P.voxel && P.voxel.edema != null ? [["Voxel edema", P.voxel.edema.toLocaleString("id-ID")]] : [] },
          script: edSrc ? `Untuk ${T("edema")} kami memakai ${edSrc.sekuens}. Area terang yang menempel pada tumor dihitung sebagai edema.` : "Kasus ini tidak punya FLAIR, jadi edema tidak diukur. Ini sesuai dengan keterbatasan dataset hipofisis." },
        { t: "Hasil segmentasi",
          visual: () => `<div class="mini-grid">${irisan(r, "aksial", cen[2], [["t1c", 1], ["label", 0.55]], { label: "Aksial" })}${irisan(r, "koronal", cen[1], [["t1c", 1], ["label", 0.55]], { label: "Koronal" })}${irisan(r, "sagital", cen[0], [["t1c", 1], ["label", 0.55]], { label: "Sagital" })}</div>
            <div class="legend-row"><span class="legend"><i class="sw tumor"></i> Tumor</span><span class="legend"><i class="sw edema"></i> Edema</span></div>`,
          side: { title: "Periksa visual", text: esc(r.segmentasi.catatan), kv: [["Metode", { baseline: "Baseline klasik", mask: "Mask unggahan", nnunet: "nnU-Net" }[r.segmentasi.metode]], ["Volume tumor", hasT ? num(f.volume_tumor_ml) + " mL" : "–"], ["Volume edema", f.volume_edema_ml != null ? num(f.volume_edema_ml) + " mL" : "tidak diukur"]] },
          script: "Ini hasil segmentasi di tiga arah. Oranye adalah tumor, biru adalah edema. Sebelum membaca angka, kami selalu memeriksa visual ini dulu, karena kalau segmentasinya salah, semua fitur ikut salah." },
      ],
    },
    {
      no: 5, judul: "Ekstraksi fitur", sub: "Jumlah lesi, ukuran, kedalaman, lokasi, edema", oleh: ["RA"],
      teori: "Lesi dipisah dengan connected components 26-tetangga (lesi < 0,05 mL diabaikan). Diameter maksimum = jarak terjauh antartitik permukaan lesi terbesar. Jarak ke permukaan otak dihitung dengan distance transform. Lokasi relatif = posisi pusat lesi dibagi ukuran kotak pembatas otak. Heterogenitas = simpangan baku/rata-rata intensitas T1c di dalam lesi.",
      langkah: [
        { t: "Jumlah dan volume lesi",
          visual: () => hasT ? `<div class="vis-split">${irisan(r, "aksial", z, [["t1c", 1], ["label", 0.6]], { label: "Lesi terbesar" })}<div>${svgBars(lesiBars, { fmt: (v) => num(v, 2), unit: " mL" })}</div></div>` : `<div class="empty">Tidak ada lesi terdeteksi.</div>`,
          side: { title: `${T("connected components", "Connected components")}`, text: "Voxel tumor yang saling bersentuhan dikelompokkan menjadi satu lesi.", kv: [["Jumlah lesi", num(f.jumlah_lesi, 0)], ["Volume total", hasT ? num(f.volume_tumor_ml) + " mL" : "–"], ["Diameter maksimum", hasT ? num(f.diameter_maks_mm) + " mm" : "–"]] },
          script: `Kasus ini punya ${num(f.jumlah_lesi, 0)} ${T("lesi")} dengan volume total ${hasT ? num(f.volume_tumor_ml) : 0} mL. Lesi multipel lebih sering ditemukan pada metastasis.` },
        { t: "Jarak ke permukaan otak",
          visual: () => `<div class="mini-grid two">${irisan(r, "aksial", z, [["depth", 1]], { label: "Peta kedalaman (gelap = tepi, kuning = dalam)" })}${irisan(r, "aksial", z, [["depth", 1], ["label", 0.75]], { label: "Peta kedalaman + tumor" })}</div>`,
          side: { title: T("distance transform", "Distance transform"), text: "Setiap voxel diberi nilai jarak ke tepi otak terdekat. Tumor yang menempel selaput otak punya jarak mendekati 0, ciri khas meningioma.", kv: [["Jarak minimum", hasT ? num(f.kedalaman_min_mm) + " mm" : "–"], ["Kontak selaput otak", info.kontak_dura ? "Ya" : "Tidak"], ["Kedalaman rata-rata lesi", hasT ? num(f.kedalaman_rerata_mm) + " mm" : "–"]] },
          script: `Warna gelap di tepi berarti dekat permukaan otak. Lesi terbesar berjarak ${hasT ? num(f.kedalaman_min_mm) : "–"} mm dari permukaan, jadi ${info.kontak_dura ? "menempel ke selaput otak, ciri yang mengarah ke meningioma" : "berada di dalam jaringan otak (intra-aksial)"}.` },
        { t: "Lokasi relatif",
          visual: () => hasT ? svgLokasi(info.lesi) : `<div class="empty">Tidak ada lesi.</div>`,
          side: { title: "Lokasi (perkiraan)", text: esc(info.wilayah), kv: [["Jarak ke sella", hasT ? num(f.jarak_sella, 2) : "–"], ["Jarak ke garis tengah", hasT ? num(f.jarak_garis_tengah, 2) : "–"]] },
          script: `Posisi lesi dibandingkan dengan ukuran otak. Tanda tambah adalah perkiraan posisi ${T("sella")}. Jarak ke sella mendekati nol adalah ciri adenoma hipofisis. Lesi kasus ini berada di ${esc(info.wilayah.toLowerCase())}.` },
        { t: "Edema dan heterogenitas",
          visual: () => hasT ? svgBars([{ label: "Tumor", value: f.volume_tumor_ml, color: "var(--alat)" }, { label: "Edema", value: f.volume_edema_ml || 0, color: "var(--penting)" }], { fmt: (v) => num(v, 1), unit: " mL" }) + svgBars([{ label: "Heterogenitas T1c", value: f.heterogenitas_t1c || 0, color: "#7b61ff" }], { max: 1, fmt: (v) => num(v, 2) }) : `<div class="empty">Tidak ada lesi.</div>`,
          side: { title: "Dua fitur terakhir", text: "Rasio edema/tumor tinggi sering pada metastasis. Heterogenitas tinggi (intensitas tidak seragam karena nekrosis) sering pada glioblastoma.", kv: [["Rasio edema/tumor", f.rasio_edema != null ? num(f.rasio_edema, 2) : "tidak diukur"], ["Heterogenitas T1c", f.heterogenitas_t1c != null ? num(f.heterogenitas_t1c, 2) : "–"]] },
          script: `Volume ${T("edema")} ${f.volume_edema_ml != null ? `${num(f.volume_edema_ml)} mL, atau ${num(f.rasio_edema, 2)} kali volume tumor` : "tidak diukur"}. Heterogenitasnya ${num(f.heterogenitas_t1c, 2)}. Sebelas fitur ini yang masuk ke model.` },
      ],
    },
    {
      no: 6, judul: "Midline shift", sub: "Pergeseran garis tengah dari tiga landmark", oleh: ["RA"],
      teori: "Midline shift diukur pada irisan aksial setinggi foramen Monro: jarak tegak lurus septum pellucidum terhadap garis yang menghubungkan titik falx anterior dan posterior. Nilai > 5 mm umumnya dianggap bermakna klinis.",
      langkah: [
        { t: "Konsep pengukuran", visual: () => svgMidlineKonsep(r.midline?.mm),
          side: { title: "Tiga landmark", text: `Garis ${T("falx")} anterior–posterior adalah garis tengah ideal. ${T("septum pellucidum", "Septum pellucidum")} yang terdorong massa menjauh dari garis itu.` },
          script: `Massa tumor bisa mendorong struktur tengah otak ke sisi lain. Kami mengukur jarak tegak lurus septum ke garis ${T("falx")}. Jarak itulah ${T("midline shift")}.` },
        { t: "Hasil pengukuran",
          visual: () => {
            if (!r.midline) return `<div class="empty">Midline shift belum diukur untuk kasus ini. Buka <a class="btn sm" href="#/kasus/${esc(r.id)}">halaman hasil</a>, lalu klik <b>Ukur</b> dan klik tiga titik.</div>`;
            const [X, Y] = r.dimensi, m = r.midline;
            const d = [m.anterior, m.posterior, m.septum].map((pt) => [X - 1 - pt[0] + 0.5, Y - 1 - pt[1] + 0.5]);
            const [a, b, s] = d, abx = b[0] - a[0], aby = b[1] - a[1];
            const t = ((s[0] - a[0]) * abx + (s[1] - a[1]) * aby) / (abx * abx + aby * aby);
            const marks = `<svg viewBox="0 0 ${X} ${Y}" preserveAspectRatio="none"><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#2fc1b0" stroke-width="0.6" stroke-dasharray="2 1.5"/><line x1="${s[0]}" y1="${s[1]}" x2="${a[0] + t * abx}" y2="${a[1] + t * aby}" stroke="#ffd43b" stroke-width="0.8"/>${d.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="1.4" fill="${i < 2 ? "#2fc1b0" : "#ffd43b"}" stroke="#000" stroke-width="0.3"/>`).join("")}</svg>`;
            return irisan(r, "aksial", m.irisan_z, [["t1c", 1], ["label", 0.35]], { label: `Irisan aksial ${m.irisan_z + 1}`, marks });
          },
          side: { title: "Hasil", text: r.midline ? `Septum bergeser ${num(r.midline.mm)} mm ke ${r.midline.arah}.` : "Belum diukur. Fitur ini kosong dan model tetap bekerja.", kv: r.midline ? [["Midline shift", num(r.midline.mm) + " mm"], ["Arah", r.midline.arah], ["Panjang garis falx", num(r.midline.panjang_falx_mm) + " mm"]] : [] },
          script: r.midline ? `Pada kasus ini septum bergeser ${num(r.midline.mm)} mm ke ${r.midline.arah}, menjauhi massa. Nilai ini ikut menjadi fitur model.` : "Pengukuran ini dilakukan manual dengan tiga klik di halaman hasil, lalu nilainya otomatis ikut menjadi fitur model." },
      ],
    },
    {
      no: 7, judul: "Klasifikasi tahap 1", sub: "Tumor primer atau sekunder", oleh: ["RO"],
      teori: "Model memakai dua tahap HistGradientBoosting. Tahap 1 membedakan primer dan sekunder (metastasis). Tahap 2 hanya dilatih pada tumor primer. Peluang akhir: P(metastasis) = P(sekunder); P(jenis primer) = P(primer) × P(jenis | primer). Model dapat bekerja dengan fitur kosong (NaN).",
      langkah: [
        { t: "Alur dua tahap", visual: () => pr ? svgDuaTahap(pr, names) : `<div class="empty">Tidak ada prediksi.</div>`,
          side: { title: "Kenapa dua tahap?", text: "Pertanyaan klinis pertama biasanya: tumor ini berasal dari otak atau kiriman dari organ lain? Baru setelah itu jenis tumor primernya.", kv: [["Algoritma", T("HistGradientBoosting")], ["Sumber model", r.model?.sumber || "–"]] },
          script: `Model kami bekerja dua tahap, mengikuti cara berpikir dokter. Tahap 1 menentukan primer atau sekunder. Kalau primer, tahap 2 menentukan jenisnya.` },
        { t: "Primer atau sekunder",
          visual: () => pr ? svgBars([{ label: "Primer", value: pr.tahap1.primer || 0, color: "var(--accent)", top: (pr.tahap1.primer || 0) >= 0.5 }, { label: "Sekunder (metastasis)", value: pr.tahap1.sekunder || 0, color: "var(--penting)", top: (pr.tahap1.sekunder || 0) > 0.5 }], { max: 1 }) : "",
          side: { title: "Hasil tahap 1", text: pr ? `Model memberi ${T("probabilitas")} ${pct(pr.tahap1.primer)} untuk tumor primer.` : "–" },
          script: pr ? `Untuk kasus ini, peluang tumor primer ${pct(pr.tahap1.primer)} dan sekunder ${pct(pr.tahap1.sekunder)}.` : "" },
      ],
    },
    {
      no: 8, judul: "Klasifikasi tahap 2", sub: "Jenis tumor primer dan hasil gabungan", oleh: ["RO"],
      teori: "Bila peluang tertinggi pada hasil gabungan berada di bawah ambang keyakinan (bawaan 60%), kasus dimasukkan ke kelas Lainnya / perlu telaah, sehingga model tidak memaksakan jawaban pada kasus yang tidak khas.",
      langkah: [
        { t: "Jenis tumor primer",
          visual: () => pr ? svgBars(Object.entries(pr.tahap2).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({ label: names[k] || k, value: v, color: "var(--accent)", top: i === 0 })), { max: 1 }) : "",
          side: { title: "Di dalam kelompok primer", text: "Peluang ini dihitung dengan anggapan tumornya primer." },
          script: pr ? `Kalau dianggap primer, model paling condong ke ${names[Object.entries(pr.tahap2).sort((a, b) => b[1] - a[1])[0][0]]}.` : "" },
        { t: "Hasil gabungan",
          visual: () => pr ? svgBars(Object.entries(pr.akhir).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: names[k] || k, value: v, color: k === top ? "var(--accent)" : "var(--penting)", top: k === top, mark: S.info?.pengaturan?.ambang_keyakinan })), { max: 1 }) + `<p class="muted" style="font-size:.85rem">Garis tegak = ambang keyakinan ${pct(S.info?.pengaturan?.ambang_keyakinan)}.</p>` : "",
          side: { title: "Prediksi akhir", text: esc(p.alasan || "Peluang tertinggi berada di atas ambang keyakinan."), kv: [["Kelas", p.nama || "–"], ["Keyakinan", p.keyakinan != null ? pct(p.keyakinan) : "–"]] },
          script: `Setelah digabung, prediksi akhirnya ${esc(p.nama || "–")} dengan keyakinan ${p.keyakinan != null ? pct(p.keyakinan) : "–"}. Kalau keyakinannya di bawah ambang, sistem menyatakan perlu telaah, bukan memaksakan jawaban.` },
      ],
    },
    {
      no: 9, judul: "Penjelasan fitur", sub: "Fitur mana yang mendukung prediksi", oleh: ["RO"],
      teori: "Penjelasan memakai occlusion: tiap fitur diganti nilai tengah data latih, lalu dihitung perubahan peluang kelas teratas. Grafik sebaran menunjukkan rentang nilai fitur tiap kelas pada data latih (garis = persentil 10–90, kotak = 25–75, garis tebal = median).",
      langkah: [
        { t: "Kontribusi tiap fitur",
          visual: () => (r.kontribusi || []).length ? svgDiverging(r.kontribusi.slice(0, 11)) : `<div class="empty">Tidak ada fitur yang dinilai.</div>`,
          side: { title: T("occlusion", "Occlusion"), text: "Hijau ke kanan = fitur itu menaikkan peluang prediksi. Oranye ke kiri = menurunkan.", kv: (r.kontribusi || []).filter((k) => !k.kosong).slice(0, 3).map((k) => [k.label, (k.delta >= 0 ? "+" : "") + Math.round(k.delta * 100) + "%"]) },
          script: (r.kontribusi || []).length ? `Fitur yang paling berpengaruh untuk kasus ini adalah ${r.kontribusi.filter((k) => !k.kosong).slice(0, 2).map((k) => k.label.toLowerCase()).join(" dan ")}. Jadi dokter bisa melihat alasan prediksinya, bukan hanya labelnya.` : "" },
        { t: "Posisi kasus di antara kelas",
          visual: () => ms?.persentil ? `<div class="range-grid">${(r.kontribusi || []).filter((k) => !k.kosong).slice(0, 4).map((k) => svgRange(k.label, k.satuan, Object.fromEntries(Object.entries(ms.persentil).map(([c, v]) => [c, v[k.fitur]])), k.nilai, names)).join("")}</div>` : `<div class="empty">Statistik data latih tidak tersedia untuk model ini.</div>`,
          side: { title: "Membaca grafik", text: "Garis putus-putus adalah nilai kasus ini. Kelas yang kotaknya dilewati garis itu adalah kelas yang paling cocok untuk fitur tersebut.", kv: [["Data latih", r.model?.sumber === "demo-sintetis" ? "fitur sintetis (demo)" : "data nyata"]] },
          script: "Grafik ini membandingkan nilai kasus kami dengan sebaran tiap kelas di data latih. Terlihat di kelas mana kasus ini paling cocok untuk setiap fitur." },
      ],
    },
    {
      no: 10, judul: "Kesimpulan", sub: "Ringkasan kasus dan jawaban rumusan masalah", oleh: ["RA", "TR", "RO"],
      teori: "Prototipe menunjukkan seluruh alur dapat berjalan otomatis dan dapat dijelaskan. Evaluasi akurasi dilakukan pada data BraTS dan hipofisis dengan validasi silang dan leave-one-source-out.",
      langkah: [
        { t: "Ringkasan kasus",
          visual: () => `<div class="sum-grid">${[
            ["Perkiraan jenis", p.nama || "–", p.keyakinan != null ? `keyakinan ${pct(p.keyakinan)}` : ""],
            ["Jumlah lesi", num(f.jumlah_lesi, 0), info.lesi.length > 1 ? "multipel" : "tunggal"],
            ["Volume tumor", hasT ? num(f.volume_tumor_ml) + " mL" : "–", hasT ? `diameter ${num(f.diameter_maks_mm)} mm` : ""],
            ["Edema", f.volume_edema_ml != null ? num(f.volume_edema_ml) + " mL" : "tidak diukur", f.rasio_edema != null ? `rasio ${num(f.rasio_edema, 2)}` : ""],
            ["Lokasi", info.wilayah, info.kontak_dura ? "menempel selaput otak" : ""],
            ["Midline shift", r.midline ? num(r.midline.mm) + " mm" : "belum diukur", r.midline ? "ke " + r.midline.arah : ""],
          ].map(([a, b, c]) => `<div class="card measure"><span>${a}</span><b style="font-size:1.15rem">${esc(b)}</b><em>${esc(c)}</em></div>`).join("")}</div>`,
          side: { title: "Satu kalimat", text: esc(r.ringkasan || "") },
          script: `Sebagai ringkasan, kasus ini diperkirakan ${esc(p.nama || "–")}. ${esc(r.ringkasan || "")}` },
        { t: "Jawaban rumusan masalah",
          visual: () => `<ol class="rm">${[
            ["RM1", "Pengukuran tumor, edema, jumlah lesi, dan lokasi berjalan otomatis dari MRI; midline shift diukur dengan tiga klik."],
            ["RM2", "Fitur jumlah lesi, rasio edema, dan kedalaman lesi menjadi pembeda utama primer dan sekunder. [Angka akurasi diisi setelah eksperimen pada data BraTS.]"],
            ["RM3", "Jarak ke sella, kontak selaput otak, dan heterogenitas membedakan jenis tumor primer. [Akurasi per kelas dan hasil leave-one-source-out diisi setelah eksperimen.]"],
          ].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join("")}</ol>`,
          side: { title: "Langkah lanjut", text: "Latih model pada data BraTS dan hipofisis, evaluasi leave-one-source-out, uji dengan dokter narasumber, lalu pasang segmentasi nnU-Net." },
          script: "Untuk RM1, seluruh pengukuran sudah otomatis. Untuk RM2 dan RM3, fitur yang kami pilih terbukti dipakai model, dan angka akurasinya akan kami laporkan setelah pelatihan pada data BraTS selesai." },
      ],
    },
  ];
}

/* ---------- halaman ---------- */
route(/^proses$/, (v) => {
  if (!S.cases.length) {
    v.innerHTML = `<div class="page"><div class="section-head"><div><h1>Mode Presentasi</h1></div></div><div class="empty">Belum ada kasus. Analisis satu kasus dulu, misalnya <a class="btn primary sm" href="#/analisis#contoh">data contoh</a>, lalu kembali ke sini.</div></div>`;
    return;
  }
  location.replace("#/proses/" + S.cases[0].id + "/1");
});

route(/^proses\/([^/]+)\/(\d+)$/, async (v, id, noStr) => {
  v.innerHTML = `<div class="page"><div class="progress-line"><i></i></div></div>`;
  let r, ms;
  try {
    [r, ms] = await Promise.all([api("/api/cases/" + encodeURIComponent(id)), api("/api/model-stats").catch(() => null)]);
  } catch (e) { v.innerHTML = `<div class="page"><div class="empty">${esc(e.message)}</div></div>`; return; }
  const steps = prosesSteps(r, ms);
  let no = Math.min(Math.max(+noStr || 1, 1), steps.length);
  let sub = 0, teori = false;
  const go = (n, s = 0) => { no = n; sub = s; history.replaceState(null, "", `#/proses/${encodeURIComponent(r.id)}/${no}`); draw(); v.scrollTo({ top: 0 }); };
  const next = () => { const st = steps[no - 1]; if (sub < st.langkah.length - 1) { sub++; draw(); } else if (no < steps.length) go(no + 1); };
  const prev = () => { if (sub > 0) { sub--; draw(); } else if (no > 1) go(no - 1, steps[no - 2].langkah.length - 1); };

  const avatar = (ids) => ids.map((i) => { const t = timOf(i); return `<span class="av" style="background:${t.warna}" title="${esc(t.nama)}">${t.id}</span>`; }).join("");
  const draw = () => {
    const st = steps[no - 1], L = st.langkah[sub];
    const nxt = sub < st.langkah.length - 1 ? `Langkah ${sub + 2}: ${st.langkah[sub + 1].t}` : no < steps.length ? `Proses ${no + 1}: ${steps[no].judul}` : "Selesai";
    const hero = L.hero ? `<section class="pr-hero"><div><span class="eyebrow">Pembelajaran Mesin untuk Data Medis · Kelompok</span>
        <h1>Klasifikasi Jenis Tumor Otak pada MRI Berbasis Machine Learning</h1>
        <p>Pendekatan fitur lokasi, jumlah lesi, dan luas edema, dengan klasifikasi dua tahap dan penjelasan fitur.</p>
        <p class="meta">Dosen pengampu: <b>Alfandino Rasyid, S.Tr.T., M.Tr.T.</b> · Narasumber klinis: <b>dr. Jovian Philip Swatan, Sp.N, M.Sc</b><br>Teknologi Kedokteran · Institut Teknologi Sepuluh Nopember · 2026</p></div>
        ${irisan(r, "aksial", z0(r), [["t1c", 1], ["label", 0.55]])}</section>
      <div class="team-grid">${TIM.map((t) => `<div class="card team" style="--c:${t.warna}"><span class="av lg" style="background:${t.warna}">${t.id}</span><div><b>${esc(t.nama)}</b><small>NRP ${t.nrp}</small><span class="chip" style="align-self:flex-start">${esc(t.peran)}</span>
        <div class="chips">${steps.filter((s) => s.oleh.includes(t.id) && s.oleh.length === 1).map((s) => `<button class="chip filter-chip" data-go="${s.no}">${s.no}. ${esc(s.judul)}</button>`).join("")}</div></div></div>`).join("")}</div>` : "";
    v.innerHTML = `<div class="page proses">
      <nav class="pr-steps no-print">${steps.map((s) => `<button class="${s.no === no ? "on" : ""}" data-go="${s.no}"><span class="n">${s.no}</span><span><b>${esc(s.judul)}</b><small>${s.oleh.length > 1 ? "Semua" : esc(timOf(s.oleh[0]).nama.split(" ")[0])}</small></span></button>`).join("")}</nav>
      <section class="card pr-head">
        <span class="pr-no">${no}</span>
        <div class="info"><h1>Langkah ${no} dari ${steps.length} · ${esc(st.judul)}</h1><p>${esc(st.sub)}</p>
          <div class="chips"><span class="chip">${esc(r.nama)}</span><span class="chip">${esc(r.prediksi?.nama || "")}</span></div></div>
        <div class="pr-tools no-print">${avatar(st.oleh)}
          <select id="prCase" title="Ganti kasus">${S.cases.map((c) => `<option value="${esc(c.id)}"${c.id === r.id ? " selected" : ""}>${esc(c.nama)}</option>`).join("")}</select>
          <button class="btn sm${teori ? " primary" : ""}" id="prTeori">Dasar teori</button><button class="btn sm" id="prIstilah">? Istilah</button></div>
      </section>
      ${teori ? `<div class="card panel pr-teori"><h3>Dasar teori · Proses ${no}</h3><p class="txt">${esc(st.teori)}</p></div>` : ""}
      ${hero}
      <section class="pr-panel">
        <div class="pr-panel-head"><span class="pr-tag">PROSES<b>${no}</b></span><div><h2>${esc(L.t)}</h2><p>${esc(st.sub)}</p></div><div class="right">${avatar(st.oleh)}</div></div>
        <div class="pr-subs">${st.langkah.map((x, i) => `<button class="${i === sub ? "on" : i < sub ? "done" : ""}" data-sub="${i}"><span class="n">${i < sub ? "✓" : i + 1}</span>${esc(x.t)}${i === sub + 1 ? '<em>berikutnya</em>' : ""}</button>`).join("")}</div>
        ${L.hero ? "" : `<div class="pr-body"><div class="pr-vis">${L.visual ? L.visual() : ""}</div>
          <aside class="pr-side"><small>LANGKAH ${sub + 1} DARI ${st.langkah.length}</small><h3>${L.side.title}</h3><p>${L.side.text}</p>
            ${(L.side.kv || []).length ? `<dl class="kv">${L.side.kv.map(([a, b]) => `<dt>${a}</dt><dd>${typeof b === "string" && b.includes("<span") ? b : esc(b)}</dd>`).join("")}</dl>` : ""}</aside></div>`}
      </section>
      <section class="pr-say">
        <div class="pr-say-head">${ico("guide")}<b>YANG SAYA JELASKAN</b><span class="prog">${esc(st.oleh.map((i) => timOf(i).nama.split(" ")[0]).join(", "))} · langkah ${sub + 1}</span></div>
        <p>${L.script}</p>
        <div class="pr-say-foot"><span class="nx">BERIKUTNYA ▸</span><span>${esc(nxt)}. Tekan <b>Maju ▶</b> atau tombol <kbd>→</kbd>.</span>
          <div class="right"><button class="btn sm" id="prPrev"${no === 1 && sub === 0 ? " disabled" : ""}>◀ Mundur</button><button class="btn primary sm" id="prNext"${no === steps.length && sub === st.langkah.length - 1 ? " disabled" : ""}>Maju ▶</button></div></div>
      </section>
    </div>`;
  };
  const z0 = (rr) => (rr.info.pusat_lesi_terbesar || rr.dimensi.map((d) => d >> 1))[2];

  v.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (g) { go(+g.dataset.go); return; }
    const s = e.target.closest("[data-sub]"); if (s) { sub = +s.dataset.sub; draw(); return; }
    if (e.target.closest("#prNext")) return next();
    if (e.target.closest("#prPrev")) return prev();
    if (e.target.closest("#prTeori")) { teori = !teori; draw(); return; }
    if (e.target.closest("#prIstilah")) return showIstilah();
  });
  v.addEventListener("change", (e) => { if (e.target.id === "prCase") location.hash = `#/proses/${e.target.value}/${no}`; });
  const onKey = (e) => {
    if (!document.body.contains(v)) { document.removeEventListener("keydown", onKey); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || !$("#modal").hidden) return;
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    if (e.key === "ArrowLeft" && !e.altKey) { e.preventDefault(); prev(); }
  };
  document.addEventListener("keydown", onKey);
  draw();
});

function showIstilah() {
  const m = $("#modal");
  m.innerHTML = `<div class="card modal wide" role="dialog" aria-modal="true"><h2>Istilah</h2>
    <dl class="kv glos">${Object.entries(ISTILAH).map(([k, d]) => `<dt>${esc(k)}</dt><dd>${esc(d)}</dd>`).join("")}</dl>
    <div class="acts"><button class="btn primary" data-a="1">Tutup</button></div></div>`;
  m.hidden = false;
  m.onclick = (e) => { if (e.target === m || e.target.closest("[data-a]")) { m.hidden = true; m.innerHTML = ""; } };
}

/* grafik sebaran juga dipakai di halaman hasil kasus */
window.prosesCharts = { svgRange, svgDiverging, svgBars };
