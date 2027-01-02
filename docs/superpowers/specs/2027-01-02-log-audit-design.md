# Desain: Log Audit untuk Admin

Status: menunggu persetujuan pemilik, 2 Januari 2027. Menambah requirement IAM-10 di [PRD](../../agents/PRD.md); batas ORG-06 tetap berlaku.

## Tujuan

Admin dapat menelusuri penyebab angka yang janggal tanpa memeriksa database: siapa mengubah apa, kapan, dari nilai apa ke nilai apa, dan transaksi mana yang terkait.

Contoh pemicunya: poin Hiace berubah 0 → 20 → 22. Jejaknya ada di `audit_logs`, tetapi hanya terbaca lewat database. DO yang sudah terkunci tetap 0, dan itu juga harus terlihat.

Gagal bila: Admin masih perlu bantuan teknis untuk kasus seperti itu, angka target management bocor ke Admin, atau halaman menampilkan nama kolom dan ID mentah.

## Keputusan pemilik

- Pendekatan satu halaman Log Audit, dengan tampilan sesuai mockup 2 Januari 2027.
- Dipakai Admin untuk mencari transaksi atau pengaturan yang menyebabkan suatu kondisi.

## Pendekatan

1. **Satu halaman Log Audit (dipilih).** Menjawab semua jenis perubahan, juga saat penyebabnya belum diketahui. Daftarnya panjang, jadi perlu filter.
2. Tombol Riwayat di tiap data. Dekat dengan konteks, tetapi Admin harus sudah tahu data yang dicurigai dan banyak halaman berubah.
3. Telusur dari angka poin. Paling cepat untuk poin, tidak berguna untuk perubahan lain.

## Halaman

- Menu **Log Audit** untuk Admin saja, `GET /audit-log`, hanya baca. Tidak ada ubah, hapus, kembalikan, atau export.
- Hanya data dealer Admin itu. Role lain ditolak server, termasuk saat "login sebagai".
- Terbaru di atas, dikelompokkan per hari Asia/Jakarta, 25 baris per halaman.
- Filter: pencarian, rentang tanggal (awalnya 30 hari terakhir), pelaku (termasuk "Tanpa pelaku"), dan jenis: Transaksi, Pelanggan, Kendaraan, Poin Sales, Target, Akun, Tim, Pengaturan Dealer. Filter tersimpan di URL.
- Undangan dan "login sebagai" masuk jenis Akun; penempatan masuk Tim; percakapan coaching yang ditandai selesai atau dibuka lagi masuk Transaksi, tanpa isi komentar.
- Pencarian mencocokkan nama pelanggan, model kendaraan, nama pengguna atau tim yang diubah, dan alasan. Huruf besar/kecil tidak dibedakan.
- Satu baris memuat jam, objek, ringkasan perubahan, pelaku, dan jenis. Bila lebih dari satu nilai berubah, ringkasan menyebut jumlahnya. Baris dibuka untuk tabel Data / Sebelum / Sesudah dan alasan.
- Tautan **Buka transaksi** bila transaksinya masih ada. Transaksi terhapus menampilkan keterangan "Transaksi sudah dihapus".
- Ponsel: susunan yang sama satu kolom, panel filter awalnya terlipat, target sentuh 44px. Keadaan kosong menyebut bahwa filter tidak menemukan perubahan.

## Sumber data

| Sumber | Isi |
|---|---|
| `audit_logs` | Semua aksi yang sudah dicatat, termasuk perbaikan langsung di database |
| `stage_histories` | Perpindahan tahap dan pembatalan DO. Baris Lead awal dilewati karena sudah ada di audit `transaction.created` |
| `sales_target_revisions` | Target personal lama |
| `team_target_revisions` | Perubahan rencana target tim |

Keempatnya digabung saat dibaca, seperti `TransactionTimeline`. Data lama langsung tampil dan tidak ada migration.

Waktu perpindahan tahap memakai waktu input (`recorded_at`, atau `created_at` bila kosong), karena halaman ini menjawab kapan orang melakukannya. Bila tanggal kejadiannya berbeda hari, tanggal itu tampil di rincian.

## Aturan isi

- Hanya nilai yang berubah yang tampil. Kolom teknis (`id`, `updated_at`, `last_activity_at`, dan sejenisnya) tidak tampil.
- Nama kolom memakai label aplikasi. ID leasing, wilayah, Sales, dan tim ditampilkan sebagai nama. Bila datanya sudah tidak ada, tampil "Tidak ditemukan".
- Aksi atau bentuk data yang tidak dikenal tetap tampil dengan label umum dan tidak membuat halaman gagal. Nilai sensitif tetap `[REDACTED]`.
- `actor_id` kosong tampil sebagai "Tanpa pelaku". Alasannya tampil bila dicatat.
- **Target tim:** angka management, markup, benchmark, nilai rupiah target tim, serta selisihnya tidak dikirim ke browser. Admin melihat bahwa target tim diubah, oleh siapa dan kapan, serta alokasi personal per Sales yang berubah.

## DO terkait perubahan poin mobil

- Hanya pada perubahan poin terakhir dari suatu model.
- Menampilkan DO sah model itu yang poin terkuncinya berbeda dari poin model sekarang: tanggal DO, pelanggan, Sales, poin terkunci, dan tautan transaksi. Maksimal 20 terbaru beserta jumlah seluruhnya.
- Daftar dihitung saat halaman dibuka, jadi DO yang sudah dikoreksi tidak tampil lagi.
- Poin berbeda belum tentu salah: poin memang dikunci saat DO dicatat. Halaman menuliskan hal ini di atas daftar.

## Pencatatan yang ditambah

- Saat pindah tahap, nilai lama dan baru dari data transaksi dan profil pelanggan yang ikut berubah dicatat di `audit_logs` dalam transaksi database yang sama. Di halaman, isinya menyatu dengan baris perpindahan tahapnya, bukan baris kedua.
- Menyimpan edit transaksi tanpa perubahan nilai tidak lagi membuat catatan audit.
- Perubahan sebelum rilis tidak dapat dipulihkan nilainya. Baris tahap lama hanya menampilkan tahapnya.

## Pengujian

- Hanya Admin yang dapat membuka; data dealer lain tidak tampil.
- Payload tidak memuat angka management, markup, atau benchmark.
- Filter, pencarian, batas hari Jakarta, urutan, dan halaman benar pada gabungan keempat sumber.
- Pindah tahap mencatat nilai lama dan baru; bila gagal, tidak ada audit yang tersisa.
- DO terkait poin: berbeda, sama, dibatalkan, dan transaksi terhapus.
- Aksi tidak dikenal, metadata tanpa `before`/`after`, dan pelaku kosong tetap tampil.
- Seeder demo memakai aksi dan bentuk data yang nyata agar halaman dapat dicoba.
- Uji browser desktop dan ponsel, serta query gabungan di PostgreSQL.

## Tidak masuk

- Login, export CSV, ganti password, serta perubahan nama dan email sendiri.
- Isi dan revisi komentar coaching; Admin tetap membacanya di transaksi.
- Ringkasan impor; tetap di halaman Import Data. Transaksi hasil impor tampil sebagai transaksi baru.
- Aktivitas dan follow-up; tetap di riwayat transaksi.
- Isi lengkap transaksi baru; yang tercatat hanya bahwa transaksi dibuat.
- Tombol koreksi poin DO lama, export, dan notifikasi perubahan.

## Keputusan pembangun

Usulan yang belum disebut pemilik: rentang awal 30 hari, 25 baris per halaman, daftar jenis, batas 20 DO terkait, waktu input untuk perpindahan tahap, tidak mencatat simpan tanpa perubahan, dan seluruh bagian Tidak masuk. Susunan kode dan nama kelas diserahkan kepada pembangun.
