/* Mesin analisis versi offline (tanpa Python).
 *
 * Berkas ini menggantikan server Python (evaltumor/server.py) di dalam browser:
 * membaca NIfTI, segmentasi, ekstraksi fitur, midline shift, klasifikasi dua tahap,
 * dan penyimpanan kasus (IndexedDB). Setiap fungsi mengikuti modul Python dengan
 * nama yang sama, sehingga hasilnya sama atau sangat dekat.
 *
 * Volume disimpan sebagai array datar dengan indeks i = x + nx * (y + ny * z),
 * orientasi RAS (x: kiri->kanan, y: belakang->depan, z: bawah->atas).
 */
(function (root) {
  "use strict";

  const VERSI = "0.4.0-offline";
  const DISCLAIMER = "Hasil ini berasal dari prototipe penelitian dan bukan diagnosis. Keputusan klinis tetap pada dokter yang berwenang.";

  /* =========================== utilitas angka =========================== */
  function sortedCopy(arr) { const s = Float64Array.from(arr); s.sort(); return s; }
  // np.percentile metode linear pada array yang sudah terurut
  function pct(sorted, q) {
    const n = sorted.length;
    if (!n) return NaN;
    const pos = (n - 1) * q / 100, lo = Math.floor(pos), hi = Math.min(lo + 1, n - 1);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function pick(img, mask) {
    let n = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) n++;
    const out = new Float32Array(n);
    let k = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) out[k++] = img[i];
    return out;
  }
  function histogram(vals, lo, hi, bins) {
    const c = new Array(bins).fill(0), w = (hi - lo) / bins;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!(v >= lo && v <= hi)) continue;
      let b = w > 0 ? Math.floor((v - lo) / w) : 0;
      if (b >= bins) b = bins - 1;
      c[b]++;
    }
    const e = [];
    for (let i = 0; i <= bins; i++) e.push(lo + (hi - lo) * i / bins);
    return [c, e];
  }
  const round = (v, d) => { const f = Math.pow(10, d); return Math.round(v * f) / f; };
  const count = (m) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i]) n++; return n; };

  /* =========================== NIfTI =========================== */
  async function gunzip(buf) {
    const u8 = new Uint8Array(buf);
    if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
    const ds = new DecompressionStream("gzip");
    return await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
  }

  function parseNifti(ab) {
    if (ab.byteLength < 348) throw new Error("Berkas terlalu kecil untuk NIfTI.");
    const dv = new DataView(ab);
    let le = true;
    if (dv.getInt32(0, true) !== 348) {
      if (dv.getInt32(0, false) !== 348) throw new Error("Bukan berkas NIfTI-1 (sizeof_hdr bukan 348).");
      le = false;
    }
    const i16 = (o) => dv.getInt16(o, le), f32 = (o) => dv.getFloat32(o, le);
    const dim = []; for (let k = 0; k < 8; k++) dim.push(i16(40 + 2 * k));
    const datatype = i16(70);
    const pixdim = []; for (let k = 0; k < 8; k++) pixdim.push(f32(76 + 4 * k));
    const voxOffset = Math.trunc(f32(108));
    const slope = f32(112), inter = f32(116);
    const qcode = i16(252), scode = i16(254);
    const [qb, qc, qd, qx, qy, qz] = [256, 260, 264, 268, 272, 276].map(f32);
    const srow = []; for (let k = 0; k < 12; k++) srow.push(f32(280 + 4 * k));
    const ndim = dim[0];
    let shape = dim.slice(1, 1 + ndim);
    if (ndim > 3) {
      if (shape.slice(3).some((s) => s > 1)) throw new Error("Volume 4D belum didukung. Pilih satu sekuens per berkas.");
      shape = shape.slice(0, 3);
    }
    while (shape.length < 3) shape.push(1);
    const n = shape[0] * shape[1] * shape[2];
    const reader = {
      2: [1, (o) => dv.getUint8(o)], 4: [2, (o) => dv.getInt16(o, le)], 8: [4, (o) => dv.getInt32(o, le)],
      16: [4, (o) => dv.getFloat32(o, le)], 64: [8, (o) => dv.getFloat64(o, le)], 256: [1, (o) => dv.getInt8(o)],
      512: [2, (o) => dv.getUint16(o, le)], 768: [4, (o) => dv.getUint32(o, le)],
    }[datatype];
    if (!reader) throw new Error(`Tipe data NIfTI ${datatype} belum didukung.`);
    const [size, get] = reader;
    if (voxOffset + n * size > ab.byteLength) throw new Error("Berkas NIfTI terpotong (ukuran data kurang).");
    const data = new Float32Array(n);
    const scale = slope !== 0 && Number.isFinite(slope) && (slope !== 1 || inter !== 0);
    for (let i = 0, o = voxOffset; i < n; i++, o += size) {
      let v = get(o);
      if (scale) v = v * slope + inter;
      data[i] = Number.isFinite(v) ? v : 0;
    }
    let aff;
    if (scode > 0) {
      aff = [srow.slice(0, 4), srow.slice(4, 8), srow.slice(8, 12), [0, 0, 0, 1]];
    } else if (qcode > 0) {
      const qfac = pixdim[0] < 0 ? -1 : 1;
      let a = 1 - (qb * qb + qc * qc + qd * qd);
      a = a > 1e-7 ? Math.sqrt(a) : 0;
      const b = qb, c = qc, d = qd;
      const r = [
        [a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)],
        [2 * (b * c + a * d), a * a + c * c - b * b - d * d, 2 * (c * d - a * b)],
        [2 * (b * d - a * c), 2 * (c * d + a * b), a * a + d * d - c * c - b * b],
      ];
      const z = [pixdim[1], pixdim[2], pixdim[3] * qfac];
      aff = [0, 1, 2].map((w) => [r[w][0] * z[0], r[w][1] * z[1], r[w][2] * z[2], [qx, qy, qz][w]]);
      aff.push([0, 0, 0, 1]);
    } else {
      aff = [[pixdim[1] || 1, 0, 0, 0], [0, pixdim[2] || 1, 0, 0], [0, 0, pixdim[3] || 1, 0], [0, 0, 0, 1]];
    }
    return { data, dims: shape, aff };
  }

  // Setara nifti.to_ras di Python
  function toRAS(vol) {
    const { data, dims, aff } = vol;
    const cand = [];
    for (let v = 0; v < 3; v++) for (let w = 0; w < 3; w++) cand.push([Math.abs(aff[w][v]), v, w]);
    cand.sort((p, q) => (q[0] - p[0]) || (q[1] - p[1]) || (q[2] - p[2]));
    const perm = [0, 0, 0], flips = [false, false, false], usedW = new Set(), usedV = new Set();
    for (const [, v, w] of cand) {
      if (usedV.has(v) || usedW.has(w)) continue;
      perm[w] = v; flips[w] = aff[w][v] < 0; usedV.add(v); usedW.add(w);
    }
    const od = [dims[perm[0]], dims[perm[1]], dims[perm[2]]];
    const na = aff.map((row) => [row[perm[0]], row[perm[1]], row[perm[2]], row[3]]);
    for (let w = 0; w < 3; w++) if (flips[w]) {
      for (let r = 0; r < 4; r++) { na[r][3] += na[r][w] * (od[w] - 1); na[r][w] = -na[r][w]; }
    }
    const sStride = [1, dims[0], dims[0] * dims[1]];
    const out = new Float32Array(data.length);
    const c = [0, 0, 0];
    let i = 0;
    for (c[2] = 0; c[2] < od[2]; c[2]++) for (c[1] = 0; c[1] < od[1]; c[1]++) for (c[0] = 0; c[0] < od[0]; c[0]++) {
      let s = 0;
      for (let w = 0; w < 3; w++) s += (flips[w] ? od[w] - 1 - c[w] : c[w]) * sStride[perm[w]];
      out[i++] = data[s];
    }
    const spacing = [0, 1, 2].map((k) => Math.hypot(na[0][k], na[1][k], na[2][k]));
    return { data: out, dims: od, spacing, aff: na };
  }

  async function loadNifti(buf) { return toRAS(parseNifti(await gunzip(buf))); }

  /* =========================== morfologi =========================== */
  // Struktur bawaan scipy: tetangga 6 (silang). Voxel di luar volume dianggap 0.
  function erode(m, d, it = 1) {
    const [nx, ny, nz] = d, sy = nx, sz = nx * ny;
    let a = m;
    for (let t = 0; t < it; t++) {
      const o = new Uint8Array(a.length);
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = x + sy * y + sz * z;
        if (!a[i]) continue;
        if (x === 0 || x === nx - 1 || y === 0 || y === ny - 1 || z === 0 || z === nz - 1) continue;
        if (a[i - 1] && a[i + 1] && a[i - sy] && a[i + sy] && a[i - sz] && a[i + sz]) o[i] = 1;
      }
      a = o;
    }
    return a;
  }
  function dilate(m, d, it = 1) {
    const [nx, ny, nz] = d, sy = nx, sz = nx * ny;
    let a = m;
    for (let t = 0; t < it; t++) {
      const o = new Uint8Array(a.length);
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = x + sy * y + sz * z;
        if (a[i] || (x > 0 && a[i - 1]) || (x < nx - 1 && a[i + 1]) || (y > 0 && a[i - sy]) ||
            (y < ny - 1 && a[i + sy]) || (z > 0 && a[i - sz]) || (z < nz - 1 && a[i + sz])) o[i] = 1;
      }
      a = o;
    }
    return a;
  }
  const opening = (m, d, it = 1) => dilate(erode(m, d, it), d, it);
  const closing = (m, d, it = 1) => erode(dilate(m, d, it), d, it);

  function neighbours(full) {
    const off = [];
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const s = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (s === 0 || (!full && s > 1)) continue;
      off.push([dx, dy, dz]);
    }
    return off;
  }
  // ndi.label: full=false -> 6 tetangga, full=true -> 26 tetangga
  function label(m, d, full = false) {
    const [nx, ny, nz] = d, sz = nx * ny;
    const lab = new Int32Array(m.length), off = neighbours(full);
    const stack = new Int32Array(m.length);
    let n = 0;
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || lab[s]) continue;
      n++;
      let top = 0;
      stack[top++] = s; lab[s] = n;
      while (top) {
        const i = stack[--top];
        const x = i % nx, y = ((i - x) / nx) % ny, z = Math.floor(i / sz);
        for (const [dx, dy, dz] of off) {
          const X = x + dx, Y = y + dy, Z = z + dz;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
          const j = X + nx * Y + sz * Z;
          if (m[j] && !lab[j]) { lab[j] = n; stack[top++] = j; }
        }
      }
    }
    return { lab, n };
  }
  function fillHoles(m, d) {
    const [nx, ny, nz] = d, sz = nx * ny;
    const reach = new Uint8Array(m.length), stack = new Int32Array(m.length);
    let top = 0;
    const push = (j) => { if (!m[j] && !reach[j]) { reach[j] = 1; stack[top++] = j; } };
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) push(x + nx * y + sz * z);
    }
    while (top) {
      const i = stack[--top];
      const x = i % nx, y = ((i - x) / nx) % ny, z = Math.floor(i / sz);
      if (x > 0) push(i - 1); if (x < nx - 1) push(i + 1);
      if (y > 0) push(i - nx); if (y < ny - 1) push(i + nx);
      if (z > 0) push(i - sz); if (z < nz - 1) push(i + sz);
    }
    const o = new Uint8Array(m.length);
    for (let i = 0; i < m.length; i++) o[i] = m[i] || !reach[i] ? 1 : 0;
    return o;
  }
  function largestComponent(m, d) {
    const { lab, n } = label(m, d, false);
    if (!n) return m;
    const sizes = new Int32Array(n + 1);
    for (let i = 0; i < lab.length; i++) sizes[lab[i]]++;
    let best = 1;
    for (let k = 2; k <= n; k++) if (sizes[k] > sizes[best]) best = k;
    const o = new Uint8Array(m.length);
    for (let i = 0; i < lab.length; i++) o[i] = lab[i] === best ? 1 : 0;
    return o;
  }

  // ndi.distance_transform_edt(m, sampling): jarak (mm) ke voxel 0 terdekat
  function edt(m, d, sp) {
    const [nx, ny, nz] = d, N = m.length, INF = 1e20;
    const f = new Float64Array(N);
    for (let i = 0; i < N; i++) f[i] = m[i] ? INF : 0;
    const maxn = Math.max(nx, ny, nz);
    const g = new Float64Array(maxn), out = new Float64Array(maxn), v = new Int32Array(maxn), zz = new Float64Array(maxn + 1);
    function pass(n, stride, start, w) {
      const w2 = w * w;
      let k = -1;
      for (let q = 0; q < n; q++) g[q] = f[start + q * stride];
      for (let q = 0; q < n; q++) {
        if (g[q] >= INF) continue;
        if (k < 0) { k = 0; v[0] = q; zz[0] = -Infinity; zz[1] = Infinity; continue; }
        for (;;) {
          const p = v[k];
          const s = ((g[q] + w2 * q * q) - (g[p] + w2 * p * p)) / (2 * w2 * (q - p));
          if (s <= zz[k]) {
            k--;
            if (k < 0) { k = 0; v[0] = q; zz[0] = -Infinity; zz[1] = Infinity; break; }
            continue;
          }
          k++; v[k] = q; zz[k] = s; zz[k + 1] = Infinity; break;
        }
      }
      if (k < 0) { for (let q = 0; q < n; q++) out[q] = INF; }
      else {
        let j = 0;
        for (let q = 0; q < n; q++) {
          while (zz[j + 1] < q) j++;
          const p = v[j];
          out[q] = w2 * (q - p) * (q - p) + g[p];
        }
      }
      for (let q = 0; q < n; q++) f[start + q * stride] = out[q];
    }
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) pass(nx, 1, nx * (y + ny * z), sp[0]);
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) pass(ny, nx, x + nx * ny * z, sp[1]);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) pass(nz, nx * ny, x + nx * y, sp[2]);
    const o = new Float32Array(N);
    for (let i = 0; i < N; i++) o[i] = Math.sqrt(f[i]);
    return o;
  }

  /* =========================== segmentasi =========================== */
  function otsu(values) {
    let lo = Infinity, hi = -Infinity;
    for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const [hist, edges] = histogram(values, lo, hi, 256);
    const centers = hist.map((_, i) => (edges[i] + edges[i + 1]) / 2);
    let w0 = 0, s0 = 0, best = -1, arg = 0;
    const tot = hist.reduce((a, b) => a + b, 0), mt = hist.reduce((a, h, i) => a + h * centers[i], 0);
    for (let i = 0; i < 255; i++) {
      w0 += hist[i]; s0 += hist[i] * centers[i];
      const w1 = tot - w0, m0 = s0 / Math.max(w0, 1e-9), m1 = (mt - s0) / Math.max(w1, 1e-9);
      const b = w0 * w1 * (m0 - m1) * (m0 - m1);
      if (b > best) { best = b; arg = i; }
    }
    return centers[arg];
  }

  function brainMask(img, d) {
    let nz = 0, zero = 0;
    for (let i = 0; i < img.length; i++) { if (img[i] > 0) nz++; else zero++; }
    if (!nz) return new Uint8Array(img.length);
    let thr;
    if (zero / img.length > 0.2) {
      const pos = new Float32Array(nz); let k = 0;
      for (let i = 0; i < img.length; i++) if (img[i] > 0) pos[k++] = img[i];
      thr = 0.05 * pct(sortedCopy(pos), 99);
    } else thr = otsu(img);
    let m = new Uint8Array(img.length);
    for (let i = 0; i < img.length; i++) m[i] = img[i] > thr ? 1 : 0;
    m = opening(m, d, 1);
    m = largestComponent(m, d);
    m = closing(m, d, 2);
    return fillHoles(m, d);
  }

  function robustStats(img, brain) {
    const s = sortedCopy(pick(img, brain));
    const med = pct(s, 50), sd = Math.max((pct(s, 75) - pct(s, 25)) / 1.349, 1e-6);
    return { med, sd, sorted: s };
  }

  function boundingBoxes(lab, n, d) {
    const [nx, ny] = d, bb = [];
    for (let k = 0; k <= n; k++) bb.push([Infinity, Infinity, Infinity, -1, -1, -1]);
    for (let i = 0; i < lab.length; i++) {
      const k = lab[i];
      if (!k) continue;
      const x = i % nx, y = ((i - x) / nx) % ny, z = Math.floor(i / (nx * ny)), b = bb[k];
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z;
      if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z;
    }
    return bb;
  }

  // Sama dengan segmentation._abnormal_region: wilayah hiperintens FLAIR/T2 (tumor + edema)
  function abnormalRegion(flair, brain, d, zE, voxelMl, minMl, frac) {
    const N = flair.length, sf = robustStats(flair, brain);
    let w = new Uint8Array(N);
    for (let i = 0; i < N; i++) w[i] = brain[i] && (flair[i] - sf.med) / sf.sd > zE ? 1 : 0;
    w = opening(w, d, 1);
    const { lab, n } = label(w, d, false);
    if (n) {
      const sizes = new Int32Array(n + 1);
      for (let i = 0; i < N; i++) sizes[lab[i]]++;
      let mx = 0;
      for (let k = 1; k <= n; k++) if (sizes[k] > mx) mx = sizes[k];
      const keep = new Uint8Array(n + 1);
      for (let k = 1; k <= n; k++) keep[k] = sizes[k] >= frac * mx && sizes[k] * voxelMl >= minMl ? 1 : 0;
      for (let i = 0; i < N; i++) w[i] = keep[lab[i]];
    }
    w = fillHoles(w, d);
    for (let i = 0; i < N; i++) if (!brain[i]) w[i] = 0;
    return w;
  }

  function baseline(t1c, flair, d, spacing, zT = null, zE = 1.5, minMl = 0.05, minRegionMl = 1.0, regionFrac = 0.25) {
    const N = t1c.length;
    const brain = brainMask(t1c, d);
    const voxelMl = spacing[0] * spacing[1] * spacing[2] / 1000;
    if (zT == null) zT = flair ? 1.25 : 3.0;
    const region = flair ? abnormalRegion(flair, brain, d, zE, voxelMl, minRegionMl, regionFrac) : null;
    const near = region ? dilate(region, d, 2) : null;
    const st = robustStats(t1c, brain);
    let enh = new Uint8Array(N);
    for (let i = 0; i < N; i++) enh[i] = brain[i] && (!near || near[i]) && (t1c[i] - st.med) / st.sd > zT ? 1 : 0;
    enh = opening(enh, d, 1);
    const { lab, n } = label(enh, d, true);
    const bb = boundingBoxes(lab, n, d), sizes = new Int32Array(n + 1);
    for (let i = 0; i < N; i++) sizes[lab[i]]++;
    const tumor = new Uint8Array(N);
    const [nx, ny, nz] = d, pad = 3;
    for (let k = 1; k <= n; k++) {
      if (sizes[k] * voxelMl < minMl) continue;
      const b = bb[k];
      const x0 = Math.max(b[0] - pad, 0), y0 = Math.max(b[1] - pad, 0), z0 = Math.max(b[2] - pad, 0);
      const x1 = Math.min(b[3] + 1 + pad, nx), y1 = Math.min(b[4] + 1 + pad, ny), z1 = Math.min(b[5] + 1 + pad, nz);
      const bd = [x1 - x0, y1 - y0, z1 - z0];
      let comp = new Uint8Array(bd[0] * bd[1] * bd[2]);
      for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (lab[x + nx * (y + ny * z)] === k) comp[(x - x0) + bd[0] * ((y - y0) + bd[1] * (z - z0))] = 1;
      }
      comp = fillHoles(closing(comp, bd, 2), bd);
      for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (comp[(x - x0) + bd[0] * ((y - y0) + bd[1] * (z - z0))]) tumor[x + nx * (y + ny * z)] = 1;
      }
    }
    for (let i = 0; i < N; i++) if (!brain[i]) tumor[i] = 0;
    let edema = null;
    let note = "Segmentasi baseline klasik (ambang intensitas). Perkiraan kasar, bukan pengganti segmentasi ahli atau model terlatih.";
    if (region) {
      edema = new Uint8Array(N);
      for (let i = 0; i < N; i++) edema[i] = region[i] && !tumor[i] ? 1 : 0;
    } else note += " Edema tidak diukur karena FLAIR/T2 tidak tersedia.";
    return { brain, tumor, edema, method: "baseline", note, ambang: { tumor_z: zT, edema_z: flair ? zE : null } };
  }

  function fromMask(mask, t1c, d, convention = "brats") {
    const N = t1c.length, tumor = new Uint8Array(N);
    let edema = new Uint8Array(N), anyE = false;
    for (let i = 0; i < N; i++) {
      const v = Math.round(mask[i]);
      if (convention === "brats") {
        if (v === 1 || v === 3 || v === 4) tumor[i] = 1;
        else if (v === 2) { edema[i] = 1; anyE = true; }
      } else if (v > 0) tumor[i] = 1;
    }
    if (!anyE) edema = null;
    const brain = brainMask(t1c, d);
    for (let i = 0; i < N; i++) if (tumor[i] || (edema && edema[i])) brain[i] = 1;
    let note = `Mask dari berkas yang diunggah (konvensi ${convention === "brats" ? "BraTS" : "biner"}).`;
    if (!edema) note += " Label edema tidak ditemukan pada mask.";
    return { brain, tumor, edema, method: "mask", note, ambang: null };
  }

  /* =========================== fitur =========================== */
  const FEATURES = ["jumlah_lesi", "volume_tumor_ml", "diameter_maks_mm", "volume_edema_ml", "rasio_edema",
    "kedalaman_min_mm", "kedalaman_rerata_mm", "jarak_sella", "jarak_garis_tengah", "heterogenitas_t1c", "midline_shift_mm"];
  const FEATURE_INFO = {
    jumlah_lesi: ["Jumlah lesi", "", "Banyaknya tumor terpisah. Metastasis sering multipel."],
    volume_tumor_ml: ["Volume tumor", "mL", "Total volume semua lesi (inti nekrotik + bagian menyerap kontras)."],
    diameter_maks_mm: ["Diameter maksimum", "mm", "Jarak terpanjang pada lesi terbesar."],
    volume_edema_ml: ["Volume edema", "mL", "Area hiperintens FLAIR/T2 di sekitar tumor."],
    rasio_edema: ["Rasio edema/tumor", "", "Volume edema dibagi volume tumor. Hipotesis: lebih besar pada metastasis."],
    kedalaman_min_mm: ["Jarak ke permukaan otak", "mm", "Jarak terdekat lesi terbesar ke tepi otak. Mendekati 0 berarti menempel pada selaput otak (ciri meningioma)."],
    kedalaman_rerata_mm: ["Kedalaman rata-rata lesi", "mm", "Rata-rata kedalaman pusat tiap lesi. Lesi perifer (dekat korteks) sering pada metastasis."],
    jarak_sella: ["Jarak ke daerah sella", "relatif", "Jarak pusat lesi terbesar ke perkiraan posisi sella (0 = tepat di sella)."],
    jarak_garis_tengah: ["Jarak ke garis tengah", "relatif", "0 = di garis tengah, 1 = di tepi lateral otak."],
    heterogenitas_t1c: ["Heterogenitas T1c", "", "Koefisien variasi intensitas T1c di dalam lesi. Tinggi bila ada nekrosis (ciri glioblastoma)."],
    midline_shift_mm: ["Midline shift", "mm", "Jarak septum pellucidum ke garis falx anterior-posterior, diukur pada irisan aksial."],
  };
  const SELLA_REL = [0.5, 0.56, 0.30];

  function lesions(tumor, d, voxelMl, minMl = 0.05) {
    const { lab, n } = label(tumor, d, true);
    const sizes = new Int32Array(n + 1);
    for (let i = 0; i < lab.length; i++) sizes[lab[i]]++;
    const ids = [];
    for (let k = 1; k <= n; k++) if (sizes[k] * voxelMl >= minMl) ids.push(k);
    ids.sort((a, b) => sizes[b] - sizes[a]);
    return { lab, ids, sizes };
  }

  function regionLabel(rel, sella) {
    const [x, y, z] = rel;
    if (sella < 0.12) return "Daerah sella / suprasellar";
    if (z < 0.32 && y < 0.42) return "Infratentorial (fossa posterior)";
    const side = x > 0.55 ? "kanan" : x < 0.45 ? "kiri" : "garis tengah";
    const lobe = y > 0.62 ? "frontal" : y < 0.35 ? "oksipital" : z < 0.45 ? "temporal" : "parietal";
    return `Supratentorial ${side}, sekitar lobus ${lobe}`;
  }

  function maxDiameter(comp, d, sp) {
    const surf = erode(comp, d, 1);
    const [nx, ny] = d, pts = [];
    for (let i = 0; i < comp.length; i++) if (comp[i] && !surf[i]) {
      const x = i % nx, y = ((i - x) / nx) % ny, z = Math.floor(i / (nx * ny));
      pts.push(x * sp[0], y * sp[1], z * sp[2]);
    }
    let n = pts.length / 3;
    if (n < 2) return Math.max(...sp);
    let P = pts;
    if (n > 6000) {
      const step = n / 6000; P = [];
      for (let k = 0; k < 6000; k++) { const j = Math.floor(k * step) * 3; P.push(pts[j], pts[j + 1], pts[j + 2]); }
      n = 6000;
    }
    let best = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const dx = P[3 * a] - P[3 * b], dy = P[3 * a + 1] - P[3 * b + 1], dz = P[3 * a + 2] - P[3 * b + 2];
      const q = dx * dx + dy * dy + dz * dz;
      if (q > best) best = q;
    }
    return Math.sqrt(best);
  }

  function extract(seg, t1c, d, sp) {
    const voxelMl = sp[0] * sp[1] * sp[2] / 1000, N = t1c.length, [nx, ny] = d;
    const L = lesions(seg.tumor, d, voxelMl);
    const f = {}; FEATURES.forEach((k) => (f[k] = NaN));
    const info = { lesi: [], wilayah: "Tidak ada tumor terdeteksi", kontak_dura: false };
    f.jumlah_lesi = L.ids.length;
    if (seg.edema) f.volume_edema_ml = count(seg.edema) * voxelMl;
    if (!L.ids.length) return { fitur: f, info };
    const keep = new Uint8Array(L.sizes.length);
    L.ids.forEach((k) => (keep[k] = 1));
    const all = new Uint8Array(N);
    let nTum = 0;
    for (let i = 0; i < N; i++) if (keep[L.lab[i]]) { all[i] = 1; nTum++; }
    f.volume_tumor_ml = nTum * voxelMl;
    if (seg.edema && f.volume_tumor_ml > 0) f.rasio_edema = f.volume_edema_ml / f.volume_tumor_ml;
    const bm = new Uint8Array(N);
    for (let i = 0; i < N; i++) bm[i] = seg.brain[i] || all[i] ? 1 : 0;
    const depth = edt(bm, d, sp);
    const lo = [Infinity, Infinity, Infinity], hi = [-1, -1, -1];
    for (let i = 0; i < N; i++) if (seg.brain[i]) {
      const c = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))];
      for (let a = 0; a < 3; a++) { if (c[a] < lo[a]) lo[a] = c[a]; if (c[a] > hi[a]) hi[a] = c[a]; }
    }
    const span = [0, 1, 2].map((a) => Math.max(hi[a] - lo[a], 1));
    // pusat massa, jarak minimum, dan statistik T1c per lesi
    const idx = new Int32Array(L.sizes.length).fill(-1);
    L.ids.forEach((k, j) => (idx[k] = j));
    const acc = L.ids.map(() => ({ sx: 0, sy: 0, sz: 0, n: 0, dmin: Infinity, s1: 0, s2: 0 }));
    for (let i = 0; i < N; i++) {
      const j = idx[L.lab[i]];
      if (j < 0) continue;
      const a = acc[j], x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      a.sx += x; a.sy += y; a.sz += z; a.n++;
      if (depth[i] < a.dmin) a.dmin = depth[i];
      if (j === 0) { a.s1 += t1c[i]; a.s2 += t1c[i] * t1c[i]; }
    }
    const depths = [];
    acc.forEach((a, j) => {
      const cen = [a.sx / a.n, a.sy / a.n, a.sz / a.n];
      const rel = cen.map((c, k) => (c - lo[k]) / span[k]);
      const ci = cen.map((c, k) => Math.min(Math.max(Math.round(c), 0), d[k] - 1));
      depths.push(depth[ci[0] + nx * (ci[1] + ny * ci[2])]);
      info.lesi.push({ no: j + 1, volume_ml: round(a.n * voxelMl, 2), pusat_voxel: cen.map(Math.round),
        pusat_relatif: rel.map((v) => round(v, 3)), jarak_permukaan_mm: round(a.dmin, 1) });
    });
    const big = acc[0];
    const cen = [big.sx / big.n, big.sy / big.n, big.sz / big.n];
    const rel = cen.map((c, k) => (c - lo[k]) / span[k]);
    const bigMask = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (L.lab[i] === L.ids[0]) bigMask[i] = 1;
    f.diameter_maks_mm = maxDiameter(bigMask, d, sp);
    f.kedalaman_min_mm = big.dmin;
    f.kedalaman_rerata_mm = depths.reduce((a, b) => a + b, 0) / depths.length;
    f.jarak_sella = Math.hypot(rel[0] - SELLA_REL[0], rel[1] - SELLA_REL[1], rel[2] - SELLA_REL[2]);
    f.jarak_garis_tengah = Math.min(Math.abs(rel[0] - 0.5) * 2, 1);
    const mu = big.s1 / big.n, sd = Math.sqrt(Math.max(big.s2 / big.n - mu * mu, 0));
    f.heterogenitas_t1c = mu > 0 ? sd / mu : NaN;
    info.wilayah = regionLabel(rel, f.jarak_sella);
    info.kontak_dura = f.kedalaman_min_mm <= 2 * Math.max(...sp);
    info.pusat_lesi_terbesar = cen.map(Math.round);
    return { fitur: f, info };
  }
  const toJsonable = (f) => Object.fromEntries(FEATURES.map((k) => [k, Number.isFinite(f[k]) ? round(f[k], 4) : null]));

  /* =========================== midline =========================== */
  function shiftMm(anterior, posterior, septum, sxy) {
    const [sx, sy] = sxy;
    const a = [anterior[0] * sx, anterior[1] * sy], p = [posterior[0] * sx, posterior[1] * sy], s = [septum[0] * sx, septum[1] * sy];
    const ap = [p[0] - a[0], p[1] - a[1]], len = Math.hypot(ap[0], ap[1]);
    if (len < 1e-6) throw new Error("Titik anterior dan posterior falx tidak boleh sama.");
    const sa = [s[0] - a[0], s[1] - a[1]];
    const dist = Math.abs(ap[0] * sa[1] - ap[1] * sa[0]) / len;
    const t = (sa[0] * ap[0] + sa[1] * ap[1]) / (len * len);
    const foot = a[0] + t * ap[0];
    const side = s[0] > foot ? "kanan" : s[0] < foot ? "kiri" : "tidak bergeser";
    return { mm: round(dist, 2), arah: side, panjang_falx_mm: round(len, 1) };
  }

  /* =========================== klasifikasi =========================== */
  const PRIMER = ["glioblastoma", "meningioma", "hipofisis"];
  const NAMA_KELAS = { glioblastoma: "Glioblastoma", meningioma: "Meningioma", hipofisis: "Adenoma hipofisis",
    metastasis: "Metastasis", lainnya: "Lainnya / perlu telaah" };

  function treeValue(t, x) {
    let n = 0;
    while (!t.leaf[n]) {
      const v = x[t.f[n]];
      n = Number.isNaN(v) ? (t.m[n] ? t.l[n] : t.r[n]) : (v <= t.t[n] ? t.l[n] : t.r[n]);
    }
    return t.v[n];
  }
  function hgbProba(st, x) {
    const raw = st.baseline.slice();
    for (const it of st.iterasi) for (let k = 0; k < it.length; k++) raw[k] += treeValue(it[k], x);
    let p;
    if (raw.length === 1) { const s = 1 / (1 + Math.exp(-raw[0])); p = [1 - s, s]; }
    else { const mx = Math.max(...raw), e = raw.map((r) => Math.exp(r - mx)), tot = e.reduce((a, b) => a + b, 0); p = e.map((v) => v / tot); }
    return Object.fromEntries(st.kelas.map((c, i) => [c, p[i]]));
  }
  function makeModel(M) {
    const med = M.median.map((v) => (v == null ? NaN : v));
    const proba = (x) => {
      const p1 = hgbProba(M.tahap1, x), p2 = hgbProba(M.tahap2, x);
      const akhir = { metastasis: p1.sekunder || 0 };
      for (const k of PRIMER) akhir[k] = (p1.primer || 0) * (p2[k] || 0);
      return { tahap1: p1, tahap2: p2, akhir };
    };
    const explain = (x, target) => {
      const base = proba(x).akhir[target], res = [];
      FEATURES.forEach((name, i) => {
        if (!Number.isFinite(x[i])) { res.push({ fitur: name, nilai: null, delta: 0, kosong: true }); return; }
        const x2 = x.slice(); x2[i] = med[i];
        res.push({ fitur: name, nilai: x[i], delta: base - proba(x2).akhir[target], kosong: false });
      });
      res.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      res.forEach((r) => { const [l, u, desc] = FEATURE_INFO[r.fitur]; Object.assign(r, { label: l, satuan: u, penjelasan: desc }); });
      return res;
    };
    const predict = (feat, threshold = 0.6) => {
      const x = FEATURES.map((k) => (feat[k] == null ? NaN : +feat[k]));
      if (!Number.isFinite(x[0]) || x[0] < 1) {
        return { kelas: "tidak-ada-tumor", nama: "Tidak ada tumor terdeteksi", keyakinan: null, probabilitas: null,
          kontribusi: [], alasan: "Segmentasi tidak menemukan lesi." };
      }
      const pr = proba(x), ak = pr.akhir;
      const best = Object.keys(ak).reduce((a, b) => (ak[b] > ak[a] ? b : a));
      const conf = ak[best], kelas = conf >= threshold ? best : "lainnya";
      const persen = (v) => Math.round(v * 100) + "%";
      return { kelas, nama: NAMA_KELAS[kelas], kandidat: best, keyakinan: conf, probabilitas: pr,
        kontribusi: explain(x, best),
        alasan: kelas !== "lainnya" ? "" : `Keyakinan tertinggi (${NAMA_KELAS[best]}, ${persen(conf)}) di bawah ambang ${persen(threshold)}.` };
    };
    return { sumber: M.sumber, keterangan: M.keterangan, persentil: M.persentil, predict };
  }

  /* =========================== alur satu kasus =========================== */
  function toUint8(img, brain) {
    let v = pick(img, brain);
    if (!v.length) { const pos = img.filter((x) => x > 0); v = pos; }
    let lo = 0, hi = 1;
    if (v.length) { const s = sortedCopy(v); lo = pct(s, 0.5); hi = pct(s, 99.5); }
    const r = Math.max(hi - lo, 1e-6), out = new Uint8Array(img.length);
    for (let i = 0; i < img.length; i++) out[i] = Math.trunc(Math.min(Math.max((img[i] - lo) / r, 0), 1) * 255);
    return out;
  }
  function prosesData(img, seg, name) {
    const b = seg.brain, v = pick(img, b);
    if (!v.length) return {};
    const s = sortedCopy(v);
    const lo = pct(s, 0.2), hi = pct(s, 99.8);
    const [raw, eRaw] = histogram(v, lo, hi, 60);
    const med = pct(s, 50), sd = Math.max((pct(s, 75) - pct(s, 25)) / 1.349, 1e-6);
    const zb = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) zb[i] = (v[i] - med) / sd;
    const zlo = -4, zhi = Math.max(8, pct(sortedCopy(zb), 99.9));
    const o = [], t = [], e = [];
    for (let i = 0; i < img.length; i++) {
      if (!b[i]) continue;
      const z = (img[i] - med) / sd;
      if (seg.tumor[i]) t.push(z); else if (seg.edema && seg.edema[i]) e.push(z); else o.push(z);
    }
    const [cO, eZ] = histogram(o, zlo, zhi, 60);
    return {
      sekuens: name,
      raw: { tepi: eRaw.map((x) => round(x, 2)), jumlah: raw, median: round(med, 2), sd_iqr: round(sd, 2) },
      z: { tepi: eZ.map((x) => round(x, 3)), otak: cO, tumor: histogram(t, zlo, zhi, 60)[0], edema: histogram(e, zlo, zhi, 60)[0] },
    };
  }
  function summarize(f, info) {
    const n = Math.trunc(f.jumlah_lesi || 0);
    if (!n) return "Tidak ada lesi yang terdeteksi.";
    const dd = (v) => v.toFixed(1).replace(".", ",");
    let s = `${n} lesi, volume total ${dd(f.volume_tumor_ml)} mL, ${info.wilayah.toLowerCase()}`;
    if (f.volume_edema_ml != null) s += `, edema ${dd(f.volume_edema_ml)} mL`;
    return s + ".";
  }

  function classify(model, r, threshold) {
    const pred = model.predict(r.fitur, threshold);
    r.prediksi = {};
    for (const k of ["kelas", "nama", "keyakinan", "alasan"]) if (k in pred) r.prediksi[k] = pred[k];
    if ("kandidat" in pred) r.prediksi.kandidat = pred.kandidat;
    r.probabilitas = pred.probabilitas;
    r.kontribusi = pred.kontribusi;
    r.model = { sumber: model.sumber, keterangan: model.keterangan };
    r.ringkasan = summarize(r.fitur, r.info);
    return r;
  }

  function newId(name) {
    const base = (name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "kasus";
    const t = new Date(), p = (v) => String(v).padStart(2, "0");
    const hex = Math.floor(Math.random() * 65536).toString(16).padStart(4, "0");
    return `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}${p(t.getSeconds())}-${base}-${hex}`;
  }
  function isoNow() {
    const t = new Date(), p = (v) => String(v).padStart(2, "0");
    return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}:${p(t.getSeconds())}`;
  }

  // Menganalisis satu kasus dari ArrayBuffer berkas NIfTI. Mengembalikan {result, volumes}.
  async function analyze(model, opts) {
    const t0 = Date.now();
    const t1c = await loadNifti(opts.t1c);
    const flair = opts.flair ? await loadNifti(opts.flair) : null;
    const t2 = opts.t2 ? await loadNifti(opts.t2) : null;
    const same = (v) => v.dims.every((s, i) => s === t1c.dims[i]);
    for (const [lbl, v] of [["FLAIR", flair], ["T2", t2]]) {
      if (v && !same(v)) throw new Error(`Ukuran ${lbl} (${v.dims.join(", ")}) berbeda dengan T1c (${t1c.dims.join(", ")}). Sejajarkan (registrasi) dulu, misalnya dengan 3D Slicer.`);
    }
    const edemaSrc = flair || t2;
    const d = t1c.dims, sp = t1c.spacing;
    let seg;
    if (opts.mode === "mask") {
      if (!opts.mask) throw new Error("Mode 'mask' membutuhkan berkas mask.");
      const m = await loadNifti(opts.mask);
      if (!same(m)) throw new Error(`Ukuran mask (${m.dims.join(", ")}) tidak sama dengan T1c (${d.join(", ")}).`);
      seg = fromMask(m.data, t1c.data, d, opts.konvensi || "brats");
    } else if (opts.mode === "nnunet") {
      throw new Error("nnU-Net tidak tersedia di versi offline. Pakai aplikasi Python.");
    } else {
      seg = baseline(t1c.data, edemaSrc ? edemaSrc.data : null, d, sp);
    }
    const ext = extract(seg, t1c.data, d, sp);
    const id = newId(opts.nama || "kasus");
    const N = t1c.data.length, lab = new Uint8Array(N);
    for (let i = 0; i < N; i++) lab[i] = seg.tumor[i] ? 1 : seg.edema && seg.edema[i] ? 2 : 0;
    const vols = { dims: d, spacing: sp, t1c: toUint8(t1c.data, seg.brain), label: lab, brain: seg.brain };
    const proses = {
      t1c: prosesData(t1c.data, seg, "T1c"),
      voxel: { otak: count(seg.brain), tumor: count(seg.tumor), edema: seg.edema ? count(seg.edema) : null },
      ambang: seg.ambang,
    };
    if (edemaSrc) proses.edema_src = prosesData(edemaSrc.data, seg, flair ? "FLAIR" : "T2");
    if (flair) vols.flair = toUint8(flair.data, seg.brain);
    if (t2) vols.t2 = toUint8(t2.data, seg.brain);
    const r = {
      id, nama: opts.nama || id, dibuat: isoNow(), sumber: opts.sumber || "unggahan",
      sekuens: ["T1c"].concat(flair ? ["FLAIR"] : [], t2 ? ["T2"] : []),
      dimensi: d.slice(), spacing_mm: sp.map((s) => round(s, 4)),
      segmentasi: { metode: seg.method, catatan: seg.note },
      fitur: toJsonable(ext.fitur), info: ext.info, midline: null, proses,
      catatan: opts.catatan || "", disclaimer: DISCLAIMER,
    };
    classify(model, r, opts.ambang ?? 0.6);
    r.durasi_detik = round((Date.now() - t0) / 1000, 2);
    return { result: r, volumes: vols };
  }

  /* =========================== gambar irisan =========================== */
  const AXES = { aksial: 2, koronal: 1, sagital: 0 };
  const COLORS = { 1: [217, 72, 15], 2: [59, 111, 216] };
  const STOPS = [[20, 30, 60], [11, 138, 125], [130, 200, 120], [255, 220, 90]];
  function plane(vols, axis, index, src) {
    const [nx, ny, nz] = vols.dims, ax = AXES[axis];
    const n = vols.dims[ax];
    const i = Math.min(Math.max(index, 0), n - 1);
    let W, H, at;
    if (ax === 2) { W = nx; H = ny; at = (r, c) => (nx - 1 - c) + nx * ((ny - 1 - r) + ny * i); }
    else if (ax === 1) { W = nx; H = nz; at = (r, c) => (nx - 1 - c) + nx * (i + ny * (nz - 1 - r)); }
    else { W = ny; H = nz; at = (r, c) => i + nx * ((ny - 1 - c) + ny * (nz - 1 - r)); }
    const out = new (src instanceof Float32Array ? Float32Array : Uint8Array)(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) out[r * W + c] = src[at(r, c)];
    return { W, H, px: out };
  }
  function rgba(vols, axis, index, layer) {
    const ax = AXES[axis];
    if (ax === undefined) throw new Error("Sumbu tidak dikenal.");
    if (index === null || index === undefined || Number.isNaN(index)) index = Math.floor(vols.dims[ax] / 2);
    let src = vols[layer];
    if (layer === "depth") {
      if (!vols._depth) { vols._depth = edt(vols.brain, vols.dims, vols.spacing); vols._depthMax = vols._depth.reduce((a, b) => (b > a ? b : a), 0); }
      src = vols._depth;
    }
    if (!src) throw new Error("Layer tidak tersedia.");
    const { W, H, px } = plane(vols, axis, index, src);
    const out = new Uint8ClampedArray(W * H * 4);
    for (let k = 0; k < W * H; k++) {
      const v = px[k], o = 4 * k;
      if (layer === "label") { const c = COLORS[v]; if (c) { out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255; } }
      else if (layer === "brain") { if (v) { out[o] = 47; out[o + 1] = 193; out[o + 2] = 176; out[o + 3] = 255; } }
      else if (layer === "depth") {
        if (v > 0) {
          let t = Math.min(Math.max(v / Math.max(vols._depthMax, 1e-6), 0), 1) * (STOPS.length - 1);
          const j = Math.min(Math.trunc(t), STOPS.length - 2), f = t - j;
          for (let q = 0; q < 3; q++) out[o + q] = Math.trunc(STOPS[j][q] * (1 - f) + STOPS[j + 1][q] * f);
          out[o + 3] = 255;
        }
      } else { out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255; }
    }
    return { W, H, data: out };
  }

  const ENGINE = { VERSI, DISCLAIMER, FEATURES, FEATURE_INFO, NAMA_KELAS, AXES, parseNifti, toRAS, loadNifti, gunzip,
    brainMask, baseline, fromMask, extract, edt, label, erode, dilate, fillHoles, shiftMm, makeModel, classify,
    analyze, rgba, toJsonable, summarize, newId };
  if (typeof module !== "undefined" && module.exports) module.exports = ENGINE;
  root.EvalEngine = ENGINE;
})(typeof window !== "undefined" ? window : globalThis);
