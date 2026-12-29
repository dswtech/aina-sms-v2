# Desain Singkat: Tab Kontribusi Sales

Tanggal: 29 Desember 2026
Status: Menunggu persetujuan pemilik; enam perbaikan hasil review 29 Desember 2026 sudah dimasukkan. Butir bertanda **(usulan)** belum dibahas dan perlu diperiksa.

## Tujuan

Pembaca laporan dapat melihat apakah pencapaian sebuah tim terlalu bergantung pada satu atau dua Sales, dan membandingkannya secara adil walaupun target personal berbeda.

Gagal bila: Sales dengan target kecil terlihat buruk hanya karena unitnya sedikit, atau ketergantungan tim tersembunyi karena angkanya disesuaikan dengan target.

## Keputusan pemilik

- Kegunaannya untuk melihat ketergantungan tim pada satu-dua orang, bukan peringkat.
- Porsi DO dan porsi target ditampilkan berdampingan.
- Ditempatkan di tab baru, lengkap dengan grafik.

## Pendekatan yang dipertimbangkan

1. Kolom porsi di tabel Sales. Paling kecil, tetapi Sales antar-tim bercampur dan ketergantungan harus disimpulkan sendiri.
2. **Rincian per tim (dipilih), ditempatkan di tab sendiri.** Langsung terbaca per tim tanpa memperpanjang halaman Target.
3. Tren porsi per bulan di Riwayat Target. Paling kuat untuk melihat pola, tetapi paling besar pekerjaannya. Dapat menyusul.

## Dasar hitung

Semua angka untuk satu bulan yang dipilih, zona Asia/Jakarta, dihitung per tim.

- **Porsi DO** = DO Sales di tim itu ÷ total DO tim. Tidak disesuaikan dengan target.
- **Porsi target** = target personal Sales di tim itu ÷ total target personal tim. Hanya dihitung bila semua target yang seharusnya ada sudah terisi dan totalnya lebih dari nol; selain itu porsi target seluruh tim ditulis "–" dan garisnya tidak digambar.
- Target "seharusnya ada" mengikuti penanda `expected` dari `TargetHistory`: Sales yang menjadi anggota tim pada bulan itu. Mantan anggota yang hanya mempunyai DO di tim itu tidak membuat target tim dianggap belum lengkap.
- DO mengikuti tim pada transaksinya, jadi total DO per tim sama dengan Realisasi di halaman Target. Sales yang pindah tim muncul di setiap tim tempat DO-nya tercatat.
- Yang tampil: Sales anggota tim saat ini, Sales yang mempunyai target di tim itu, dan Sales yang mempunyai DO di tim itu pada bulan tersebut.
- **(usulan)** Persentase dibulatkan ke satuan, sehingga jumlahnya bisa 99% atau 101%.

## Tampilan

```
[ Target & Kinerja ] [ Kontribusi Sales ]              Desember 2026

Tim A
Andi dan Budi menyumbang 11 dari 18 DO (61%). Porsi target mereka 41%.

■ Porsi DO    | Porsi target
                                        DO / target   Porsi DO   Porsi target
Andi    ███████████████▏█████             6 / 6          33%         27%
Budi    ███████▏█████████                 5 / 3          28%         14%
Citra   ███████▏██                        3 / 3          17%         14%
Dewi    █████▏█                           2 / 2          11%          9%
Eko     █████▏█                           2 / 2          11%          9%
Fajar        ▏                            0 / 2           0%          9%
Gita         ▏                            0 / 2           0%          9%
Hadi         ▏                            0 / 2           0%          9%
```

(Angka karangan.)

- Satu kartu per tim. Batang adalah porsi DO, garis tegak adalah porsi target, sama seperti pola realisasi dan target di Beranda. Batang melewati garis berarti Sales menyumbang di atas porsinya dalam tim, belum tentu mencapai target.
- **(usulan)** Skala batang sama untuk semua tim agar dapat dibandingkan.
- Urutan dari DO terbanyak, lalu nama.
- **(usulan)** Kalimat ringkasan hanya muncul bila tim mempunyai minimal 3 Sales dan minimal 1 DO. Isinya menyebut nama dua Sales dengan DO terbanyak:
  - Hanya satu Sales yang punya DO: "Semua 5 DO berasal dari Andi."
  - Posisi kedua seri dengan Sales lain: porsi target tidak disebut, karena pilihan namanya hanya menurut abjad.
  - Porsi target tim belum dapat dihitung: porsi target tidak disebut.
- Tidak ada label "berisiko" otomatis. Jumlah DO selalu tampil bersama persentasenya karena di awal bulan 2 DO dari satu orang sudah 100%.
- Sales yang seharusnya punya target tetapi belum diisi ditulis "Belum ada target"; yang memang tidak perlu punya ditulis "Tidak ada target". Keduanya bukan 0. Bila ada yang belum diisi, kartu tim diberi catatan "Porsi target belum lengkap: N Sales belum punya target".
- Tim tanpa DO menampilkan "Belum ada DO bulan ini" dan porsi DO "–"; porsi target tetap tampil bila lengkap.
- **(usulan)** Penjelasan singkat di atas kartu: "Porsi DO menunjukkan ketergantungan tim. Bandingkan dengan porsi target untuk menilai kontribusi secara adil. Melewati garis berarti di atas porsinya dalam tim, belum tentu mencapai target."
- Di ponsel, angka turun ke bawah batang. Angka tertulis menjadi padanan teks grafik; tab dapat dipakai dengan panah kiri/kanan.

## Akses

- Supervisor melihat tim yang dipegang, Admin semua tim. Keduanya membuka tab di `/targets`.
- **(usulan)** Branch Manager melihat semua tim lewat tab yang sama di Kinerja Tim (`/team-performance`), karena `/targets` memang tidak dapat dibuka Branch Manager.
- Sales tidak mendapat tab ini.
- Data yang dikirim hanya DO dan target personal. Target management, benchmark, dan persentase terhadapnya tidak dikirim, sehingga ORG-06 tetap berlaku untuk Admin.

## Rancangan perubahan

- Tab tersimpan di URL sebagai `?view=contribution`; bulan terpilih terbawa saat pindah tab, dan tab tetap terbuka saat bulan diganti. Untuk itu `PeriodPicker`, yang sekarang membuang isi URL lain, ikut mengirim `view` bila ada. Server hanya menghitung laporan untuk tab yang dibuka.
- `TargetHistory` sudah menghasilkan DO dan target personal per tim per Sales. Perhitungan itu dipakai ulang untuk satu bulan, lalu hanya angka yang diperlukan yang dikirim. Tidak ada rumus DO baru.
- Satu komponen baru untuk kartu dan grafik, dipakai di kedua halaman. Tombol tab beserta navigasi keyboard-nya juga satu komponen bersama untuk kedua halaman; tab lama di Capaian Sales dan Analisis tidak diubah. Tanpa package, migration, atau route baru.
- PRD DSH-02, manual, dan catatan rilis diperbarui.

## Pengujian

- Feature test: porsi per tim, target berbeda, Sales pindah tim, target kosong dan nol, mantan anggota dengan DO tanpa target, tim tanpa DO, DO dibatalkan, batas tim Supervisor, penolakan Sales, `view` tidak valid, dan Admin tidak menerima angka target management maupun benchmark.
- Rekonsiliasi: total DO per tim sama dengan Realisasi di halaman Target pada bulan yang sama.
- Unit test frontend: ringkasan (dua nama, satu penyumbang, posisi kedua seri), porsi target yang belum lengkap, pembagi nol, dan urutan.
- Browser: pindah tab dengan bulan tetap, ganti bulan dengan tab tetap, tampilan ponsel, serta mode terang dan gelap.

## Tidak masuk

Tren per bulan, ekspor PNG/CSV, porsi forecast, porsi terhadap total dealer, dan peringatan otomatis.
