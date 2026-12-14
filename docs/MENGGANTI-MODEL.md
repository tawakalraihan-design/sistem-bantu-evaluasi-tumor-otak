# Mengganti model demo dengan model terlatih

Model bawaan adalah **model demo** dari fitur sintetis. Untuk penelitian, ganti dengan model yang dilatih pada data berlabel.

## A. Klasifikasi dari fitur (tanpa GPU)
1. Unduh dataset berlabel, misalnya BraTS 2021 (glioma), BraTS 2023 Meningioma, BraTS-METS 2023, dan dataset hipofisis Pandit dkk. 2025. Ikuti lisensi masing-masing.
2. Ekstrak fitur per kelas ke satu CSV:
   ```bash
   python scripts/extract_features.py --input D:/data/BraTS2021_GBM --kelas glioblastoma --sumber brats2021 --output fitur.csv
   python scripts/extract_features.py --input D:/data/BraTS-MEN      --kelas meningioma   --sumber brats2023-men --output fitur.csv
   python scripts/extract_features.py --input D:/data/BraTS-METS     --kelas metastasis   --sumber brats-mets --output fitur.csv
   python scripts/extract_features.py --input D:/data/Pituitary      --kelas hipofisis    --sumber pandit2025 --output fitur.csv
   ```
   Skrip mengenali pola nama BraTS 2021 (`_t1ce`, `_flair`, `_seg`) dan 2023 (`-t1c`, `-t2f`, `-seg`). Midline shift belum ada di dataset, jadi kolomnya kosong sampai kalian menganotasi sendiri.
3. Latih dan evaluasi:
   ```bash
   python scripts/train_classifier.py --csv fitur.csv
   ```
   Skrip mencetak hasil validasi silang 5-lipatan dan, bila kolom `sumber` berisi lebih dari satu dataset, evaluasi *leave-one-source-out*. Model tersimpan di `models/model.joblib`.
4. Jalankan ulang aplikasi. Beranda akan menampilkan "Model terlatih".
5. Untuk versi offline, ekspor model lalu buat ulang berkas HTML: `python scripts/export_model_js.py` lalu `python scripts/build_offline.py`.

> Catatan: karena tiap kelas berasal dari dataset berbeda, hasil leave-one-source-out akan menunjukkan apakah model benar-benar mengenali tumor atau hanya mengenali sumber data (lihat proposal Bab 3.3).

## B. Segmentasi dengan nnU-Net (butuh GPU untuk pelatihan)
1. Latih nnU-Net v2 di Google Colab atau Kaggle mengikuti dokumentasi resmi `nnunetv2`. Gunakan label BraTS (1 nekrotik, 2 edema, 3 menyerap kontras).
2. Di komputer yang menjalankan aplikasi, pasang `pip install nnunetv2` dan salin folder hasil pelatihan (berisi `dataset.json`, `plans.json`, `fold_*`).
3. Atur variabel lingkungan sebelum menjalankan aplikasi:
   ```bat
   set EVALTUMOR_NNUNET_MODEL=D:\model\Dataset501_Tumor\nnUNetTrainer__nnUNetPlans__3d_fullres
   set EVALTUMOR_NNUNET_CHANNELS=t1c,flair
   python -m evaltumor
   ```
4. Opsi "nnU-Net" di halaman Analisis Baru akan aktif.

Jalur nnU-Net masih eksperimental dan belum diuji pada model terlatih. Laporkan lewat issue bila ada masalah.
