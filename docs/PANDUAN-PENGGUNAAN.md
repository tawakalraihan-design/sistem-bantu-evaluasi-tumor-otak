# Panduan Penggunaan Sistem Bantu Evaluasi Tumor Otak

Panduan ini menjelaskan cara memakai aplikasi dari awal sampai akhir. Setiap bab berisi langkah yang berurutan. Kotak hijau **Langkah berikutnya** menunjukkan apa yang dilakukan setelah satu langkah selesai.

> [!WARNING]
> Aplikasi ini adalah prototipe penelitian, bukan alat diagnosis. Model bawaan dilatih dari data sintetis, sehingga hasil prediksinya belum bermakna secara klinis. Keputusan klinis tetap pada dokter yang berwenang.

## BAB 1 Pendahuluan

### 1.1 Tujuan aplikasi

Aplikasi ini membantu mengevaluasi tumor otak dari MRI. Aplikasi mengukur tumor dan edema, menghitung fitur klinis, lalu memperkirakan jenis tumor dalam dua tahap: tumor primer atau sekunder, kemudian jenis tumor primernya.

### 1.2 Hasil yang diperoleh

| Hasil | Keterangan |
|---|---|
| Segmentasi | Warna oranye untuk tumor dan biru untuk edema di atas gambar MRI |
| Pengukuran | Jumlah lesi, volume dan diameter tumor, volume dan rasio edema, jarak ke permukaan otak, lokasi, midline shift |
| Prediksi | Glioblastoma, meningioma, adenoma hipofisis, metastasis, atau Lainnya |
| Penjelasan | Fitur yang paling mendukung atau melemahkan prediksi |
| Laporan | Catatan telaah, ekspor JSON/CSV, dan cetak PDF |

### 1.3 Alur kerja singkat

1. Jalankan aplikasi (Bab 2).
2. Unggah MRI atau pilih data contoh (Bab 3).
3. Periksa segmentasi dan baca hasil pengukuran (Bab 4).
4. Ukur midline shift (Bab 5).
5. Tulis catatan, lalu ekspor atau cetak (Bab 6).

> [!TIP]
> **Langkah berikutnya:** baca Bab 2 untuk menjalankan aplikasi. Bila aplikasi sudah terbuka, langsung ke Bab 3.

## BAB 2 Memulai Aplikasi

### 2.1 Kebutuhan

- Windows: tidak perlu memasang Python. Bila belum ada, `run.bat` memasang Python 3.12 ke folder `tools\` di dalam folder aplikasi. macOS/Linux: Python 3.10 atau lebih baru.
- Berkas MRI format NIfTI (`.nii` atau `.nii.gz`). Tanpa data sendiri, aplikasi tetap bisa dicoba dengan data contoh.
- Internet hanya dibutuhkan saat pertama kali menjalankan aplikasi untuk memasang paket.

### 2.2 Menjalankan aplikasi

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Klik dua kali `run.bat` (Windows) atau jalankan `./run.sh` (macOS/Linux) | Jendela hitam terbuka. Pertama kali, paket dipasang selama 1–3 menit |
| 2 | Tunggu sampai muncul tulisan *berjalan di http://127.0.0.1:8000* | Browser terbuka otomatis ke halaman **Beranda** |
| 3 | Bila browser tidak terbuka, ketik `http://127.0.0.1:8000` di browser | Halaman Beranda tampil |

> [!WARNING]
> Jangan tutup jendela hitam selama aplikasi dipakai. Menutup jendela itu sama dengan mematikan aplikasi.

### 2.3 Mengenal tampilan

| Bagian | Letak | Fungsi |
|---|---|---|
| Menu **Beranda** | Kiri atas | Ringkasan, alur kerja, dan kasus terbaru |
| Menu **Analisis Baru** | Kiri | Mengunggah MRI dan menjalankan analisis |
| Menu **Riwayat Kasus** | Kiri | Daftar semua kasus yang sudah dianalisis |
| Menu **Mode Presentasi** | Kiri | Alur proses 1–10 dengan grafik dan naskah presenter (Bab 4.7) |
| Menu **Panduan** | Kiri | Panduan ini |
| Menu **Pengaturan** | Kiri bawah | Tema, ukuran huruf, ambang keyakinan, kotak panduan |
| Kotak pencarian | Atas | Mencari kasus berdasarkan nama atau jenis tumor. Pintasan: `Ctrl + K` |
| Tombol **Analisis baru** | Kanan atas | Jalan pintas ke halaman Analisis Baru |
| Kotak hijau **Panduan** | Di setiap halaman | Menunjukkan langkah yang sedang dikerjakan dan langkah berikutnya |

### 2.4 Menghentikan aplikasi

Tutup jendela hitam atau tekan `Ctrl + C` di jendela itu. Hasil analisis tetap tersimpan dan muncul lagi saat aplikasi dijalankan kembali.

> [!TIP]
> **Langkah berikutnya:** klik menu **Analisis Baru** di kiri untuk memulai analisis pertama (Bab 3).

## BAB 3 Menganalisis MRI

### 3.1 Mencoba dengan data contoh

Cara tercepat untuk mengenal aplikasi.

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Buka **Analisis Baru**, lalu gulir ke bagian **Data contoh** | Tampil empat kartu: Glioblastoma, Meningioma, Metastasis, Hipofisis |
| 2 | Klik **Analisis** pada salah satu kartu | Garis progres berjalan selama beberapa detik |
| 3 | Tunggu sampai selesai | Halaman **Hasil kasus** terbuka otomatis |

Tombol **Pakai mask asli** memakai segmentasi yang benar dari data contoh, sehingga hasilnya dapat dibandingkan dengan tombol **Analisis** yang memakai segmentasi otomatis.

> [!TIP]
> **Langkah berikutnya:** setelah halaman Hasil kasus terbuka, lanjut ke Bab 4 untuk membaca hasilnya.

### 3.2 Menyiapkan berkas sendiri

| Berkas | Wajib? | Kegunaan |
|---|---|---|
| T1 dengan kontras (T1c) | Wajib | Bentuk tumor dan bagian yang menyerap kontras |
| FLAIR | Opsional | Mengukur edema. Tanpa FLAIR atau T2, edema tidak diukur |
| T2 | Opsional | Dipakai untuk edema bila FLAIR tidak ada |
| Mask segmentasi | Opsional | Wajib bila memilih metode **Mask unggahan** |

Syarat berkas:
- Format `.nii` atau `.nii.gz`. Berkas DICOM dapat diubah dulu dengan dcm2niix atau 3D Slicer.
- Semua sekuens harus sudah sejajar dan berukuran sama, seperti data BraTS.
- Hapus identitas pasien sebelum konversi. Pakai kode kasus anonim.

### 3.3 Mengisi formulir Analisis Baru

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Isi **Nama atau kode kasus**, misalnya `BraTS-MEN-00012` | Nama ini dipakai di Riwayat Kasus dan laporan |
| 2 | Klik kotak **T1C** atau seret berkas ke kotak itu | Kotak berubah bergaris tegas dan menampilkan nama serta ukuran berkas |
| 3 | (Opsional) Unggah **FLAIR** atau **T2** | Edema akan ikut diukur |
| 4 | Pilih **metode segmentasi** (lihat 3.4) | Kartu metode yang dipilih berwarna hijau |
| 5 | Bila memilih **Mask unggahan**, unggah berkas mask dan pilih konvensi label | Pilihan konvensi muncul di bawah kartu metode |
| 6 | Klik **Jalankan analisis** | Garis progres berjalan; berkas diproses di laptop ini saja |
| 7 | Tunggu sampai selesai | Muncul pesan *Analisis selesai*, lalu halaman Hasil kasus terbuka |

### 3.4 Memilih metode segmentasi

| Metode | Kapan dipakai | Catatan |
|---|---|---|
| **Baseline klasik** | Mencoba alur aplikasi | Cepat, hanya perkiraan kasar. Butuh FLAIR/T2 untuk edema. Pada 10 kasus uji BraTS: Dice rerata tumor 0,44, edema 0,61 (lihat `docs/evaluasi/`) |
| **Mask unggahan** | Data sudah punya label, misalnya BraTS (`*-seg.nii.gz`) atau hasil 3D Slicer | Paling tepat untuk data nyata saat ini |
| **nnU-Net** | Model nnU-Net terlatih sudah dipasang | Belum aktif sebelum dipasang (lihat Bab 8) |

Konvensi label mask:
- **BraTS**: 1 = inti nekrotik, 2 = edema, 3 atau 4 = bagian yang menyerap kontras.
- **Biner**: semua nilai lebih dari 0 dianggap tumor, tanpa edema.

> [!WARNING]
> Bila muncul pesan *Ukuran FLAIR berbeda dengan T1c*, sekuens belum sejajar. Sejajarkan dulu (registrasi) di 3D Slicer, lalu unggah ulang.

> [!TIP]
> **Langkah berikutnya:** setelah halaman Hasil kasus terbuka, periksa dulu warna segmentasi di penampil gambar (Bab 4.2) sebelum membaca angka.

## BAB 4 Membaca Hasil Analisis

### 4.1 Bagian atas halaman

| Elemen | Arti |
|---|---|
| Judul | Nama atau kode kasus |
| Chip hijau | Perkiraan jenis tumor dan tingkat keyakinan |
| Chip abu-abu | Metode segmentasi, sekuens yang dipakai, dan tanggal analisis |
| Lingkaran persentase | Keyakinan model untuk jenis tumor teratas |
| Kalimat ringkasan | Jumlah lesi, volume total, lokasi, dan volume edema |

### 4.2 Penampil gambar MRI

| Kontrol | Fungsi |
|---|---|
| Tombol **Aksial / Koronal / Sagital** | Mengganti arah irisan |
| Tombol **T1c / FLAIR / T2** | Mengganti sekuens yang ditampilkan |
| Centang **Segmentasi** | Menampilkan atau menyembunyikan warna tumor dan edema |
| Slider kecil di kanan atas | Mengatur transparansi warna segmentasi |
| Slider **Irisan** atau roda tetikus di atas gambar | Berpindah irisan |
| Huruf di tepi gambar | Arah: **Ka** = kanan pasien, **Ki** = kiri, **A** = depan, **P** = belakang, **S** = atas, **I** = bawah |

Warna: **oranye** = tumor, **biru** = edema. Gambar memakai konvensi radiologi, jadi sisi kanan pasien tampil di kiri layar.

> [!WARNING]
> Bila warna oranye tidak menutupi tumor atau menutupi bagian yang bukan tumor, semua angka di bawahnya ikut salah. Ulangi analisis dengan metode **Mask unggahan**.

### 4.3 Kartu hasil pengukuran

| Kartu | Arti | Cara membaca |
|---|---|---|
| Jumlah lesi | Banyaknya tumor terpisah | Lebih dari 1 (multipel) lebih sering pada metastasis |
| Volume tumor | Total volume semua lesi, dalam mL | Mencakup inti nekrotik dan bagian yang menyerap kontras |
| Diameter maksimum | Jarak terpanjang pada lesi terbesar, dalam mm | Ukuran tumor terbesar |
| Volume edema | Volume pembengkakan di sekitar tumor, dalam mL | *Tidak diukur* bila tidak ada FLAIR/T2 |
| Rasio edema/tumor | Volume edema dibagi volume tumor | Rasio tinggi lebih sering pada metastasis |
| Midline shift | Pergeseran garis tengah otak, dalam mm | *Tidak diukur* sampai diukur manual (Bab 5) |
| Jarak ke permukaan otak | Jarak terdekat lesi terbesar ke tepi otak, dalam mm | Mendekati 0 berarti menempel ke selaput otak, ciri meningioma |
| Lokasi (perkiraan) | Wilayah otak tempat lesi terbesar | Perkiraan dari posisi relatif, bukan dari atlas otak |

Bila ada lebih dari satu lesi, tabel di bawah kartu menampilkan volume dan posisi setiap lesi.

### 4.4 Panel prediksi jenis tumor

Panel di kanan berisi tiga kelompok batang peluang:

1. **Tahap 1 · Asal tumor**: peluang tumor primer atau sekunder (metastasis).
2. **Tahap 2 · Jenis tumor primer**: peluang glioblastoma, meningioma, atau adenoma hipofisis bila tumornya primer.
3. **Gabungan**: hasil akhir. Peluang jenis primer = peluang primer × peluang jenisnya.

Batang hijau adalah kelas dengan peluang tertinggi. Bila peluang tertinggi di bawah ambang keyakinan (bawaan 60%), hasilnya menjadi **Lainnya / perlu telaah**.

### 4.5 Fitur yang mendasari prediksi

Setiap baris menunjukkan satu fitur, nilainya, dan pengaruhnya terhadap kelas teratas.

| Tampilan | Arti |
|---|---|
| Batang **hijau** ke kanan, angka `+` | Fitur ini mendukung prediksi |
| Batang **oranye** ke kiri, angka `−` | Fitur ini melemahkan prediksi |
| Baris pudar, *tidak tersedia* | Fitur tidak dapat dihitung, misalnya edema tanpa FLAIR |

Angka persen adalah perubahan peluang bila fitur itu diganti nilai tengah data latih. Ini penjelasan sederhana, bukan bukti sebab-akibat.

### 4.6 Posisi kasus dibanding tiap kelas

Di bawah daftar fitur ada grafik rentang. Setiap baris adalah satu jenis tumor: garis tipis = 10–90% data latih, kotak = 25–75%, garis tebal = median. Garis putus-putus adalah nilai kasus ini. Kelas yang kotaknya dilewati garis itu adalah kelas yang paling cocok untuk fitur tersebut.

### 4.7 Mode presentasi alur proses 1–10

Klik **Presentasikan alur proses 1–10** di atas halaman hasil, atau menu **Mode Presentasi** di kiri. Mode ini menampilkan cara kerja sistem langkah demi langkah memakai kasus yang sedang dibuka, cocok untuk presentasi kelompok.

| Bagian | Fungsi |
|---|---|
| Baris tab 1–10 | Proses: Pengantar, Data MRI, Praproses, Segmentasi, Ekstraksi fitur, Midline shift, Klasifikasi tahap 1, Klasifikasi tahap 2, Penjelasan fitur, Kesimpulan. Nama di bawahnya = presenter |
| Panel gelap **PROSES N** | Sub-langkah (lingkaran bernomor), grafik di kiri, dan kartu penjelasan berisi angka kunci di kanan |
| Kotak hijau **YANG SAYA JELASKAN** | Naskah presenter untuk sub-langkah itu, beserta langkah berikutnya |
| **Maju ▶ / ◀ Mundur** atau tombol panah `→` `←` | Berpindah sub-langkah, lalu ke proses berikutnya |
| **Dasar teori** | Menampilkan teori dan rumus singkat untuk proses itu |
| **? Istilah** | Daftar istilah. Kata bergaris titik-titik di naskah dapat diarahkan kursor untuk melihat artinya |
| Pilihan kasus | Mengganti kasus yang dipresentasikan |

> [!TIP]
> **Langkah berikutnya:** ukur midline shift agar prediksi memakai seluruh fitur (Bab 5).

## BAB 5 Mengukur Midline Shift

### 5.1 Pengertian

Midline shift adalah pergeseran struktur garis tengah otak akibat desakan massa. Nilainya adalah jarak tegak lurus **septum pellucidum** terhadap garis yang menghubungkan **falx anterior** dan **falx posterior**, diukur pada irisan aksial setinggi foramen Monro.

### 5.2 Langkah pengukuran

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Di panel **Midline shift** (kanan), klik **Ukur** | Penampil berpindah ke irisan aksial dan kursor berubah menjadi tanda tambah |
| 2 | Geser irisan sampai terlihat ventrikel lateral dan septum di antaranya | Irisan siap diukur |
| 3 | Klik titik **falx anterior** (garis tengah di bagian depan otak) | Titik hijau muncul; kotak panduan meminta titik kedua |
| 4 | Klik titik **falx posterior** (garis tengah di bagian belakang otak) | Garis putus-putus hijau menghubungkan kedua titik |
| 5 | Klik **septum pellucidum** (sekat tipis di antara kedua ventrikel) | Garis kuning tegak lurus muncul, nilai mm dihitung |
| 6 | Tunggu sebentar | Kartu Midline shift terisi, dan prediksi dihitung ulang otomatis |

Klik **Batal** untuk menghentikan pengukuran sebelum titik ketiga.

### 5.3 Melihat, mengulang, atau menghapus

- **Lihat irisan**: membuka irisan tempat pengukuran dibuat, lengkap dengan titik dan garisnya.
- **Ukur ulang**: mengganti pengukuran lama dengan yang baru.
- **Hapus**: menghapus pengukuran. Prediksi dihitung ulang tanpa midline shift.

> [!TIP]
> **Langkah berikutnya:** tulis hasil telaah di panel **Catatan dokter / peneliti**, lalu ekspor (Bab 6).

## BAB 6 Catatan, Ekspor, dan Riwayat

### 6.1 Menulis catatan

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Tulis masukan, koreksi, atau keputusan di kotak **Catatan dokter / peneliti** | — |
| 2 | Klik **Simpan catatan** | Muncul pesan *Catatan disimpan*. Catatan ikut di ekspor dan cetakan |

### 6.2 Ekspor dan cetak

| Tombol | Hasil |
|---|---|
| **JSON** | Berkas lengkap: pengukuran, prediksi, peluang, kontribusi fitur, catatan |
| **CSV fitur** | Satu baris fitur, mudah dibuka di Excel atau digabung untuk pelatihan model |
| **Cetak / PDF** | Jendela cetak browser. Pilih *Save as PDF* untuk menyimpan laporan |

### 6.3 Riwayat kasus

| Langkah | Yang dilakukan | Yang terjadi setelahnya |
|---|---|---|
| 1 | Klik menu **Riwayat Kasus** | Tabel semua kasus tampil, yang terbaru di atas |
| 2 | Klik chip filter, misalnya **Meningioma** | Hanya kasus dengan prediksi itu yang tampil |
| 3 | Klik salah satu baris | Halaman Hasil kasus terbuka |

Pencarian cepat: tekan `Ctrl + K`, ketik nama kasus atau jenis tumor, lalu tekan `Enter`.

### 6.4 Menghapus kasus

Di halaman Hasil kasus, klik **Hapus kasus**, lalu konfirmasi. Kasus dan hasil segmentasinya terhapus dari laptop dan tidak dapat dikembalikan.

## BAB 7 Pengaturan

| Pengaturan | Pilihan | Pengaruh |
|---|---|---|
| Tema | Sistem, Terang, Gelap | Warna tampilan |
| Ukuran huruf | Kecil, Normal, Besar, Sangat besar | Besar seluruh teks |
| Kotak panduan | Tampilkan, Sembunyikan | Menampilkan kotak hijau langkah demi langkah di setiap halaman |
| Ambang keyakinan | 50%, 60%, 70%, 80% | Prediksi di bawah ambang menjadi *Lainnya*. Semua kasus dihitung ulang setelah diubah |
| Folder data | Hanya ditampilkan | Tempat hasil analisis disimpan di laptop |

> [!TIP]
> Kotak hijau panduan yang disembunyikan dari halaman mana pun dapat dimunculkan lagi di **Pengaturan › Kotak panduan › Tampilkan**.

## BAB 8 Model dan Metode

### 8.1 Fitur klinis yang dihitung

| Fitur | Satuan | Penjelasan |
|---|---|---|
| Jumlah lesi | — | Banyaknya tumor terpisah. Metastasis sering multipel |
| Volume tumor | mL | Total volume semua lesi |
| Diameter maksimum | mm | Jarak terpanjang pada lesi terbesar |
| Volume edema | mL | Area hiperintens FLAIR/T2 di sekitar tumor |
| Rasio edema/tumor | — | Volume edema dibagi volume tumor |
| Jarak ke permukaan otak | mm | Mendekati 0 berarti menempel ke selaput otak |
| Kedalaman rata-rata lesi | mm | Lesi perifer sering pada metastasis |
| Jarak ke daerah sella | relatif | 0 berarti tepat di sella (hipofisis) |
| Jarak ke garis tengah | relatif | 0 di garis tengah, 1 di tepi lateral |
| Heterogenitas T1c | — | Tinggi bila ada nekrosis, ciri glioblastoma |
| Midline shift | mm | Diukur manual dengan tiga landmark |

### 8.2 Cara kerja klasifikasi

Model memakai dua tahap *HistGradientBoosting*. Tahap 1 membedakan tumor primer dan sekunder. Tahap 2 membedakan jenis tumor primer. Model dapat bekerja walaupun ada fitur yang kosong, misalnya edema tanpa FLAIR.

Model bawaan adalah **model demo** yang dilatih dari fitur sintetis. Untuk penelitian, latih ulang dari data berlabel:

1. Ekstrak fitur: `python scripts/extract_features.py --input <folder> --kelas <kelas> --sumber <dataset> --output fitur.csv`
2. Latih model: `python scripts/train_classifier.py --csv fitur.csv`
3. Jalankan ulang aplikasi. Beranda akan menampilkan *Model terlatih*.

Rincian lengkap, termasuk memasang nnU-Net, ada di `docs/MENGGANTI-MODEL.md`.

### 8.3 Keterbatasan

- Model demo belum dilatih pada data pasien.
- Segmentasi baseline hanya perkiraan kasar untuk MRI nyata (Dice rerata tumor 0,44 pada 10 kasus uji BraTS) dan bisa gagal total pada sebagian kasus; selalu periksa overlay. Tumor non-enhancing (misalnya glioma derajat rendah) cenderung terbaca sebagai edema.
- Lokasi dihitung dari posisi relatif, belum memakai atlas otak.
- Setiap kelas pada dataset rencana berasal dari sumber berbeda, sehingga model berisiko mengenali sumber data, bukan tumornya.
- Dataset hipofisis dan sebagian metastasis tidak memiliki FLAIR/T2.

### 8.4 Referensi

1. Baid U, dkk. The RSNA-ASNR-MICCAI BraTS 2021 Benchmark. arXiv:2107.02314, 2021.
2. LaBella D, dkk. BraTS 2023: Intracranial Meningioma. arXiv:2305.07642, 2023.
3. Moawad AW, dkk. BraTS-METS 2023. arXiv:2306.00838, 2023.
4. Pandit AS, dkk. Mapping Pituitary Neuroendocrine Tumors. Scientific Data 12, 2025. doi:10.1038/s41597-024-04218-8.
5. Isensee F, dkk. nnU-Net. Nature Methods 18:203–211, 2021.

## BAB 9 Pemecahan Masalah

| Masalah | Penyebab | Solusi |
|---|---|---|
| `'py' is not recognized` atau *Python was not found* | `run.bat` versi lama (0.3.0 ke bawah) | Unduh versi terbaru; `run.bat` baru memasang Python sendiri |
| *Persiapan gagal* | Internet terputus saat persiapan pertama | Sambungkan internet, jalankan `run.bat` lagi |
| Windows SmartScreen menahan `run.bat` | Berkas dari internet | Klik *More info › Run anyway* |
| Pemasangan paket gagal | Internet terputus | Sambungkan internet, jalankan `run.bat` lagi (folder `.venv` yang rusak dihapus otomatis) |
| Halaman *Server tidak dapat dihubungi* | Jendela hitam tertutup | Jalankan `run.bat` lagi, lalu muat ulang browser |
| *Berkas harus berformat .nii atau .nii.gz* | Berkas DICOM, JPG, atau PNG | Konversi ke NIfTI dengan dcm2niix atau 3D Slicer |
| *Ukuran FLAIR berbeda dengan T1c* | Sekuens belum sejajar | Registrasi di 3D Slicer |
| Volume edema *Tidak diukur* | Tidak ada FLAIR/T2, atau mask tanpa label 2 | Unggah FLAIR/T2, atau mask berlabel BraTS |
| Tidak ada lesi terdeteksi | Segmentasi baseline gagal | Pakai metode Mask unggahan |
| Port 8000 sudah dipakai | Aplikasi lain memakai port itu | Jalankan `python -m evaltumor --port 8080` |
