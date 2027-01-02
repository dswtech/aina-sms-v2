# Knowledge — Domain Sales Dealer

| Item | Keterangan |
|---|---|
| Dokumen | Glosarium dan katalog domain |
| Versi | v1.0 |
| Tanggal | 28 Oktober 2026 |
| Audiens | Agent, product, engineering, dan QA |
| Status | Berlaku |
| Sumber kanonik kebutuhan | [`PRD.md`](PRD.md) |

Dokumen ini menjelaskan bahasa bersama. Aturan produk tetap berada di PRD.

## Peran

| Istilah | Arti |
|---|---|
| Admin | Pengelola akun, struktur dealer, role, tim, dan penempatan pengguna. |
| Branch Manager | Pimpinan cabang yang membaca kinerja, forecast, dan laporan lintas tim tanpa mengubah transaksi. |
| Supervisor | Pemimpin satu atau lebih tim sales yang mengatur target, pembagian lead, monitoring, dan coaching. |
| Sales | Anggota tim yang mencatat dan memperbarui lead/transaksi miliknya. |

Hierarki kewenangan: `Admin → Branch Manager → Supervisor → Sales`.

## Istilah penjualan

| Istilah | Arti |
|---|---|
| Lead | Calon pelanggan yang baru tercatat dan belum cukup terverifikasi untuk dinilai peluangnya. |
| Prospect | Lead yang sudah dihubungi dan sedang melalui follow-up awal. |
| Hot Prospect | Prospect dengan minat dan langkah berikutnya yang konkret, misalnya test drive atau pembahasan pembelian. |
| SPK | Surat Pemesanan Kendaraan; komitmen pemesanan yang memenuhi bukti dan ketentuan dealer. |
| DO | Tahap yang menandai realisasi penjualan setelah PO, DP, dan Unit dikonfirmasi. |
| Tanggal kejadian | Hari sebuah tahap benar-benar terjadi (`stage_histories.created_at`); dipakai laporan, target, dan poin. Aturan pengisiannya di PIP-01. |
| Waktu input | Saat perubahan tahap disimpan di aplikasi (`stage_histories.recorded_at`; kosong berarti sama dengan tanggal kejadian). |
| Bulan terbuka | Bulan yang tanggal SPK dan DO-nya masih boleh diisi, dikoreksi, atau dibatalkan. Batasnya di PIP-01. |
| Koreksi DO | Memperbaiki data DO yang salah input tanpa membatalkan DO; berbeda dari Batalkan DO. Aturannya di PIP-07. |
| Koreksi tanggal SPK | Memperbaiki tanggal kejadian SPK yang belum DO; tanggal SPK dan DO pada transaksi DO dikoreksi lewat Koreksi DO. Aturannya di PIP-01. |
| Delivery | Tahap lama setelah DO untuk konfirmasi pengiriman; dihapus, DO kini tahap akhir ([ADR 010](adr/ADR-010-remove-delivery-stage.md)). |
| Lost | Peluang penjualan berakhir tanpa transaksi dan wajib memiliki alasan yang dapat dievaluasi. |
| Stagnant lead | Lead yang tidak memiliki aktivitas dalam ambang waktu yang ditetapkan produk. |
| Pipeline | Urutan tahap yang menunjukkan perjalanan calon pelanggan menuju penjualan atau lost. |

## Customer dan Buku Pelanggan

| Istilah | Arti |
|---|---|
| Customer | Identitas orang atau badan yang dapat mempunyai nol, satu, atau beberapa transaksi sepanjang hubungannya dengan dealer. |
| Transaksi | Satu peluang penjualan untuk Customer tertentu; bukan salinan identitas Customer. |
| Buku Pelanggan Saya | Phonebook kerja berisi Customer yang sedang ditugaskan kepada Sales, dilengkapi konteks hubungan dan tindak lanjut. |
| Customer assignment | Penugasan pengelolaan Customer kepada Sales. Data tetap milik dealer dan riwayat penugasan tidak dihapus saat berpindah. |
| Kontak terakhir | Aktivitas komunikasi terakhir yang tercatat dan dapat dilihat pengguna sesuai kewenangannya. |
| Next follow-up | Waktu dan rencana tindakan berikutnya untuk Customer atau transaksi. |
| Contact preference | Pilihan kanal yang diizinkan atau ditolak Customer, termasuk opt-out. |
| Repeat order | Peluang transaksi baru dari Customer yang pernah membeli. |
| Referral | Calon pelanggan baru yang diperkenalkan oleh Customer lain; identitas kedua pihak tetap dicatat terpisah. |

Buku Pelanggan bukan sinkronisasi kontak pribadi. Nomor pelanggan tidak diekspor massal atau disalin otomatis ke phonebook perangkat pada MVP.

## Target dan forecasting

| Istilah | Arti |
|---|---|
| Target | Jumlah penjualan yang ingin dicapai pada periode tertentu. Target management adalah sasaran resmi cabang untuk tim; target personal adalah sasaran kerja masing-masing Sales. |
| Realisasi | Penjualan yang sudah tercatat sebagai DO sah pada periode laporan. |
| Forecast | Perkiraan hasil akhir berdasarkan transaksi aktif dan peluang tahapnya. |
| Estimasi bulan closing | Bulan yang diperkirakan untuk mencapai DO. |
| Weighted pipeline | Cara menghitung forecast dengan mengalikan setiap transaksi dengan bobot peluang tahapnya. |
| Markup target | Persentase tambahan yang ditetapkan SPV di atas target management. |
| Benchmark tim | Sasaran operasional tim setelah target management ditambah markup. |
| Alokasi tersimpan | Pembagian target personal yang terikat pada rencana tim dan bulan asalnya. |
| Alokasi aktif | Bagian alokasi tersimpan yang penerimanya masih aktif dalam tim. |
| Gap | Selisih antara target dan forecast atau realisasi. |
| Conversion rate | Persentase transaksi dalam kohort Akuisisi yang sudah mencapai DO sah. |

Bobot forecast belum ditetapkan. Nilai final harus diputuskan Product Owner bersama pihak operasional dealer dan kemudian dicatat di PRD.

## Conversation dan coaching

| Istilah | Arti |
|---|---|
| Conversation timeline | Urutan komentar dan aktivitas sistem di dalam satu transaksi. |
| Coaching comment | Arahan Supervisor kepada Sales yang terkait dengan transaksi tertentu. |
| System event | Catatan otomatis, misalnya perubahan tahap atau penugasan Sales. |
| Comment revision | Versi sebelumnya dari komentar yang diedit dalam jendela koreksi. |
| Percakapan coaching | Satu transaksi yang mempunyai komentar; statusnya Perlu dibalas, Menunggu, atau Selesai. |
| Giliran | Pihak (Sales atau Supervisor) yang tidak menulis komentar terakhir. |
| In-app notification | Pemberitahuan di dalam aplikasi yang mempunyai status belum dibaca atau sudah dibaca. |

Conversation coaching hanya dibaca oleh Sales terkait, Supervisor terkait, dan Admin untuk audit. Branch Manager tidak membaca isi coaching.

## Analisis penjualan

| Istilah | Arti |
|---|---|
| Analisis Sumber | Perbandingan jumlah, porsi, dan perjalanan transaksi berdasarkan asal lead. |
| Analisis Model | Perbandingan hasil pipeline berdasarkan model kendaraan. |
| Master kendaraan | Daftar jenis kendaraan (mis. MPV, SUV) dan model di bawahnya milik dealer, dengan kisaran harga opsional; diisi Admin di Pengaturan Dealer dan dipilih Sales, wajib terisi saat SPK. |
| Mode Akuisisi | Filter berdasarkan tanggal lead dibuat; cocok untuk membaca conversion satu kelompok lead. |
| Mode Pencapaian | Filter berdasarkan tanggal kejadian tahap; cocok untuk membaca jumlah event pada periode, bukan conversion antar-kohort. |
| Porsi | Persentase kontribusi suatu kategori terhadap total pada filter yang sama. |
| Drilldown | Daftar transaksi sumber yang membentuk satu angka analisis. |
| Area | Dimensi lokasi Customer yang memerlukan data lokasi terstruktur sebelum dianalisis. |
| FOA | Kecamatan FOA dealer (bawaan seluruh Kabupaten Bandung Barat), diatur Admin di Pengaturan Dealer → Area & PMA. Atasan menilai dealer dari porsi DO yang berasal dari FOA; makin dekat 100% makin baik. Identifier kode dan data: `dealer_foa_districts`, `is_foa`, audit `dealer.foa_updated`, route `area-foa`. |
| PMA | Primary Market Area; kab/kota yang masih boleh digarap dealer (bawaan Kota Bandung, Kab. Bandung, Kab. Bandung Barat, Kota Cimahi, Kab. Purwakarta, Kab. Cianjur, Kab. Subang), diatur Admin di Area & PMA. FOA berada di dalam PMA; DO di kab/kota lain atau Kota Lain masuk luar PMA. Identifier: `dealer_pma_regions`, `is_pma`, audit `dealer.pma_updated`, route `area-pma`. Antara 17 dan 20 November 2026 label "PMA" sempat dipakai untuk kecamatan FOA. |
| MSCP | Market Share Credit Portion; analisis porsi pembiayaan. Dipenuhi oleh porsi per leasing pada Analisis Pembiayaan; pemilik menutup kebutuhan ini pada 9 November 2026 dan tidak ada konsep MSCP terpisah. |

## Poin Sales

| Istilah | Arti |
|---|---|
| Poin | Nilai satu DO terealisasi menurut model kendaraannya (poin dasar di Master Kendaraan), difoto pada baris DO saat DO dicatat. Ukuran grading Sales di samping unit, bukan pengganti unit. |
| Kategori | Jenjang Sales: Trainee, Silver, Gold, Platinum. Menentukan target poin bulanan; ditetapkan Admin dengan bulan mulai berlaku dan punya riwayat. |
| Rule set | Satu set aturan kategori dan Fleet milik dealer dengan bulan mulai berlaku; bulan dinilai memakai rule set terakhir yang mulai berlaku pada atau sebelum bulan itu. |
| Fleet | Pembelian 3 unit atau lebih oleh `customer_id` yang sama dalam satu bulan; tiap DO-nya dinilai poin Fleet, bukan poin modelnya. Dihitung saat rekap, lintas Sales. |
| Pita | Tingkat capaian poin terhadap target kategori: di bawah 100%, ≥100%, ≥110%, ≥120%. |
| Mulai karier | Tanggal poin mulai dipakai untuk keputusan karier (1 Desember 2026); fase ini hanya menyimpan dan menampilkannya. |
| Masa evaluasi | Rentang bulan (3 untuk Trainee, 6 untuk lainnya) tempat poin Sales dijumlahkan dan dibandingkan dengan batas kategorinya. Dimulai pada bulan mulai kategori, paling awal Mulai karier; masa berikutnya langsung menyambung selama kategori tidak berubah. |
| Perpanjangan | Satu bulan tambahan pada masa evaluasi bila poinnya di bawah batas tetap; setelah itu poin total dibandingkan dengan batas "setelah perpanjangan" dan tidak diperpanjang lagi. |
| Rekomendasi kategori | Usulan sistem di akhir masa (naik, tetap, perpanjang, turun, atau Freelance/keluar) atau setelah 2 bulan berturut-turut tanpa penjualan. Hanya saran untuk Admin; kategori berubah hanya bila Admin menetapkannya. |

## Log Audit

| Istilah | Arti |
|---|---|
| Log Audit | Halaman Admin yang menampilkan siapa mengubah apa beserta nilai sebelum dan sesudahnya (IAM-10). Dibaca dari `audit_logs`, `stage_histories`, `sales_target_revisions`, dan `team_target_revisions` lewat `AuditLogFeed` dan `AuditLogPresenter`. |
| Nilai saat pindah tahap | Data pelanggan dan transaksi yang ikut berubah saat tahap dipindah: audit `transaction.stage_fields_changed`, ditampilkan di dalam perpindahan tahapnya lewat `context.stage_history_id`. Kunci milik pelanggan berawalan `customer.`. |
| DO terkait | DO yang poinnya terkunci di angka selain poin model sekarang (`stage_histories.sales_points`). Tampil pada perubahan poin terakhir model itu; belum tentu salah, karena poin memang dikunci saat DO dicatat. |
| Tanpa pelaku | Perubahan yang dibuat di luar aplikasi, misalnya perbaikan langsung di database (`audit_logs.actor_id` kosong). |

## Prinsip akses data

- Hak akses ditentukan server berdasarkan user yang login dan relasinya terhadap dealer, tim, serta transaksi.
- Client tidak menentukan sendiri dealer, tim, atau cakupan data yang boleh dibaca.
- Admin memiliki cakupan administrasi dealer, bukan hak untuk melihat password pengguna.
- Branch Manager membaca hasil dan laporan lintas tim, tetapi tidak mengubah lead atau conversation.
- Supervisor bekerja hanya pada tim yang ditugaskan.
- Sales bekerja hanya pada lead/transaksi miliknya atau yang resmi ditugaskan kepadanya.
