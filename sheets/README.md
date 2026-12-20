# Lontar Papua • Google Sheets

Cabang ini mengganti akses produk, pesanan, rincian dan notifikasi. Supabase tetap menyediakan Auth, profiles dan Storage. Panduan ini menggantikan bagian transaksi README-DATABASE.md. Untuk situs yang sudah memakai Supabase, jangan jalankan ulang seed.sql.

## 1. Pasang di Google Sheets

Gunakan spreadsheet privat yang sudah disiapkan. Pertahankan nama tab dan header. Hanya pemilik tepercaya yang boleh menjadi editor karena editor bisa mengubah kode yang terikat pada spreadsheet.

1. Buka **Ekstensi → Apps Script** dari spreadsheet. Ganti kode awal dengan seluruh isi [Code.gs](Code.gs). Simpan.
2. Klik **Services (+) → Google Sheets API → Add** (v4, nama Sheets). Bila memakai proyek Google Cloud sendiri, aktifkan juga Google Sheets API di proyek itu.
3. Pilih fungsi **setup**, jalankan dan berikan izin. Buka **Project Settings → Script properties** dan salin nilai SHEETS_SECRET langsung ke pengaturan Vercel. Jangan kirim ke chat, simpan di sel, atau unggah ke repo.
4. Pilih **Deploy → New deployment → Web app**. Jalankan sebagai pemilik (Me), akses **Anyone** untuk panggilan server tanpa login Google. Spreadsheet tetap Restricted. Kode menolak permintaan tanpa rahasia. Jika organisasi melarang akses ini, hentikan pemasangan dan konsultasikan dengan admin Workspace.
5. Salin URL deployment yang berakhir /exec. Untuk revisi berikutnya gunakan Manage deployments → Edit → New version.

## 2. Siapkan Vercel

Di proyek lontarpapua, buka Settings → Environment Variables. Batasi rahasia ke deployment tepercaya. Jangan beri akses spreadsheet produksi ke preview dari kode pihak lain.

| Variabel | Nilai |
|---|---|
| SHEETS_URL | URL /exec dari langkah 4 |
| SHEETS_SECRET | Nilai dari Script properties |
| SUPABASE_PUBLIC_KEY | Nilai sb_publishable_… dari SUPABASE_ANON_KEY di index.html tanpa tanda kutip. Jangan gunakan service_role. |

Gunakan preview cabang google-sheets-database dengan spreadsheet uji terpisah (salin spreadsheet, jalankan setup dan deploy dari salinan). Redeploy setelah memasang variabel. Jangan menggabungkan cabang sebelum pengujian selesai.

## 3. Uji dan pindahkan data

- Jalankan node sheets/test.cjs dan node sheets/test-api.cjs dengan Node 22+. Keduanya simulasi tanpa kredensial.
- Periksa empat produk, login, pesan satu Original lewat COD di preview. Dengan harga contoh, total Rp90.000 dan stok 15 menjadi 14. Periksa orders dan order_items, lalu ubah status dari admin. Akun kedua tidak boleh melihat pesanan pertama. Pastikan foto dapat dimuat. Periksa harga, stok, kontak dan rekening toko sebelum berjualan.
- Untuk produksi, cadangkan data dan hentikan transaksi di sistem lama, termasuk dari tab lama yang masih terbuka. Cegah akses tulis ke tabel transaksi lama dan RPC place_order lewat pengaturan izin Supabase sebelum cutover. Pertahankan Auth, profiles dan Storage. Jangan hapus data lama.
- Jika Supabase berisi data, jalankan [snapshot.sql](snapshot.sql) di SQL Editor Supabase. Salin isi JSON satu sel hasil tanpa header. Di Apps Script produksi jalankan **importSnapshot** dan tempel JSON di dialog spreadsheet. Data mengandung alamat pribadi. Jangan masukkan JSON ke GitHub, log atau chat. Impor hanya untuk dataset kecil, pada lembar awal sebelum mengubah produk atau menerima pesanan. Produk sumber menggantikan contoh bila ada. Cocokkan jumlah baris, ID, stok, total dan relasi detail sebelum membuka toko. Bila hasil terpotong atau terlalu besar untuk dialog, jangan lanjutkan cutover.
- Jika semua tabel lama kosong, lewati impor dan sesuaikan empat produk contoh. ID awal mengikuti urutan seed, bukan hasil pembacaan transaksi aktif.
- Isi variabel Production untuk spreadsheet asli. Setelah verifikasi, gabungkan cabang, deploy dan cek katalog serta riwayat. Jika gagal, hentikan penulisan dan rekonsiliasi transaksi baru sebelum kembali ke deployment lama.

## Operasional

Kelola stok dan status lewat panel admin. Jangan menyortir atau menyunting tab secara manual saat menerima pesanan. LockService mengatur permintaan skrip, bukan perubahan manual. Checkout memeriksa harga, memakai ongkir Rp15.000 dan menulis perubahan dalam satu Sheets batchUpdate. ID permintaan disimpan per tab browser untuk percobaan ulang. Keranjang lama tidak dipakai kembali. Pembaruan berkala setiap 90 detik saat halaman aktif, serta saat tab ditampilkan lagi. Perubahan status dilakukan oleh admin. Pembayaran tidak diverifikasi otomatis.

Untuk volume kecil. Pantau kuota Apps Script dan Sheets, batasi trafik /api/lontar melalui Vercel Firewall, dan cadangkan spreadsheet. Kode membaca seluruh tab terkait untuk setiap permintaan. Jika lalu lintas meningkat, evaluasi latensi dan kapasitas sebelum menambah pengguna.
