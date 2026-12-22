# Data Pembeli Wajib DO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DO hanya bisa dicatat bila tanggal lahir, gender, dan pekerjaan terisi; Profil Pembeli mendapat grafik pekerjaan dan tidak lagi menampilkan kategori kosong.

**Architecture:** Syarat baru masuk ke `Customer::assertProfileFor`, yang sudah dipanggil `DealTransaction::transitionTo`, dan cerminannya `requiredProfileFields` di frontend; form tahap otomatis menampilkan isian yang kurang. Laporan berhenti mengirim baris `unknown`; `makeBuyerChartExports` menghitung dasar tiap grafik dan keterangannya untuk layar, PNG, dan CSV.

**Tech Stack:** Laravel 13, Pest, Inertia 3, React 19 + TypeScript, `node --test`. Tanpa dependency atau migration baru.

**Spec:** `docs/superpowers/specs/2026-12-22-data-pembeli-wajib-do-design.md`

## Global Constraints

- Branch `feat/require-buyer-data-at-do` dari `origin/main` (semula `feat/buyer-profile`, sudah di-merge lewat #222); jangan commit ke `main`. Conventional Commits, tanpa `Co-Authored-By: Claude`. Stage per path (checkout dipakai bersama).
- UI bahasa Indonesia. Tidak ada warna UI, font, atau pustaka baru.
- Tanggal lahir tetap opsional sebelum DO dan di impor CSV. Data lama tidak dipatch di sini.
- Halaman hanya menerima angka agregat, tanpa data pelanggan.
- Cek sebelum commit: tes terkait, `vendor/bin/pint --test`, `composer types:check`, `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`.

## Review Focus

- Transaksi SPK lama yang pelanggannya kosong di ketiga data: form DO meminta ketiganya dan menyimpannya sekaligus. (Task 1)
- DO ditolak karena satu data kurang: data lain yang ikut dikirim tidak tersimpan, tahap tetap SPK. (Task 1)
- Semua DO kosong untuk satu grafik: kartu menampilkan teks kosong, tanpa `NaN` di layar atau PNG. (Task 2)
- Satu data kosong hanya mengecilkan dasar grafik itu; grafik lain tetap memakai seluruh DO. (Task 2)
- Tanggal lahir setelah tanggal DO tidak masuk "<20" dan tidak masuk dasar persentase. (Task 2)

---

### Task 1: Syarat DO dan form tahap

**Files:**
- Modify: `app/Models/Customer.php` (`assertProfileFor` dan docblock), `database/factories/CustomerFactory.php`
- Modify: `resources/js/lib/customer-profile.ts` (`requiredProfileFields` dan komentarnya), `resources/js/components/customer-profile-fields.tsx`, `resources/js/components/transaction-detail/detail-properties.tsx`
- Modify: `docs/agents/PRD.md` (dua butir di "Kontrak tambahan profil pelanggan")
- Test: `tests/Feature/Pipeline/DoWorkflowTest.php`, `tests/Frontend/customer-profile.test.mjs`, `tests/Feature/Reports/BuyerProfileTest.php`, `tests/Performance/PostgresImportConcurrencyTest.php`, `tests/Browser/acceptance-flow.js`, `tests/Browser/seed-isolated.php`, `tests/Browser/do-workflow.js`

**Interfaces:**
- Produces: `requiredProfileFields('do')` → `['gender', 'birth_date', 'occupation']`; kunci error `customer.birth_date`, `customer.gender`, `customer.occupation`; `CustomerFactory` mengisi `birth_date` `'1990-01-01'`.

- [ ] **Step 1: Tulis tes gagal di `DoWorkflowTest.php`**

```php
it('requires birth date, gender, and occupation before DO and saves them with it', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id, 'birth_date' => null, 'gender' => null, 'occupation' => null]);
    $deal = DealTransaction::create(['region_code' => '32.17', 'district_code' => '32.17.08', 'dealer_id' => $dealer->id,
        'sales_id' => $sales->id, 'customer_id' => $customer->id, 'vehicle_model' => 'DO profile test', 'vehicle_color' => 'Hitam',
        'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash', 'current_stage' => PipelineStage::Spk]);
    $send = fn (array $profile) => $this->actingAs($sales)->patchJson(route('transactions.stage', $deal), ['to_stage' => 'do',
        'stage_event_id' => 0, 'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'customer' => $profile]);

    $send([])->assertUnprocessable()->assertJsonValidationErrors(['customer.gender' => 'Gender wajib diisi.',
        'customer.birth_date' => 'Tanggal lahir wajib diisi untuk tahap DO.', 'customer.occupation' => 'Pekerjaan wajib diisi untuk tahap DO.']);
    // A rejected DO keeps nothing of what came with it.
    $send(['gender' => 'P', 'occupation' => 'teacher'])->assertJsonValidationErrors('customer.birth_date')
        ->assertJsonMissingValidationErrors(['customer.gender', 'customer.occupation']);
    expect($customer->fresh()->gender)->toBeNull()->and($deal->fresh()->current_stage)->toBe(PipelineStage::Spk);

    $send(['gender' => 'P', 'occupation' => 'teacher', 'birth_date' => '1990-05-17'])->assertRedirect();
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Do)
        ->and($customer->fresh()->birth_date->toDateString())->toBe('1990-05-17')
        ->and($customer->fresh()->occupation)->toBe('teacher');
});
```

- [ ] **Step 2: Ubah tes frontend `required profile fields follow the stage`**

```js
assert.deepEqual(requiredProfileFields('do'), ['gender', 'birth_date', 'occupation']);
```

Tambahkan tes `DO asks only for what the saved profile lacks`:

```js
assert.deepEqual(missingProfileFields('do', { gender: 'L', occupation: 'farmer' }), ['birth_date']);
```

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `php artisan test --filter=DoWorkflowTest` dan `pnpm run test:frontend`
Expected: tes baru gagal (302, bukan 422; `[]`, bukan tiga field).

- [ ] **Step 4: Implementasi**

- `assertProfileFor`: gender juga diperiksa untuk `Do` (alamat tidak); pekerjaan untuk `Spk` dan `Do` dengan pesan `'Pekerjaan wajib diisi untuk tahap '.$stage->label().'.'`; tanggal lahir hanya untuk `Do`, `'Tanggal lahir wajib diisi untuk tahap DO.'`.
- `requiredProfileFields`: cabang `do` sesuai Interfaces. `stage-form.tsx` tidak perlu diubah.
- `customer-profile-fields.tsx`: label tanggal lahir menjadi `mark('birth_date', 'Tanggal lahir')`.
- `detail-properties.tsx`: `birth_date: 'DO'` di `REQUIRED_AT`; display kosong memakai `hint('birth_date', false)`, bukan `'-'`.
- `CustomerFactory`: `'birth_date' => '1990-01-01'`.

- [ ] **Step 5: Sesuaikan fixture yang mencatat DO**

- `BuyerProfileTest::buyerDo`: buat pelanggan dengan data lengkap, jalankan `transitionTo`, lalu tulis nilai uji (`birth_date`, `gender`) dengan `forceFill(...)->save()`, supaya DO lama yang kosong tetap bisa disimulasikan. Default `$born` tetap `null`.
- `PostgresImportConcurrencyTest`: sebelum `DealTransaction::create` pertama, isi pelanggan hasil impor dengan `birth_date` `1990-05-01`, `gender` `L`, `occupation` `employee`; kedua `DealTransaction::create` diberi `vehicle_color` `Hitam` dan `financing_type` `cash` (keduanya sudah wajib sejak #219 dan belum ada di fixture ini).
- `seed-isolated.php`: `$reportCustomer` diberi `birth_date` `null` hanya setelah loop `Fin Do`/`Fin Cash` selesai, supaya `do-workflow.js` menguji isian baru.
- `do-workflow.js` dan `acceptance-flow.js`, di dalam `recordDo` sebelum centang PO: bila `#stage-birth-date` ada, klik, pilih tahun `1990`, bulan `4`, hari `1990-05-01` (selector sama dengan `transaction-detail-workspace.js:43-46`, di dalam `[data-slot="popover-content"]`).

- [ ] **Step 6: PRD**

Di "Kontrak tambahan profil pelanggan": tanggal lahir opsional sampai SPK dan wajib saat DO; ganti "Tahap Lost dan DO tidak menambah kewajiban" menjadi: DO mewajibkan tanggal lahir, gender, dan pekerjaan; Lost tidak menambah kewajiban.

- [ ] **Step 7: Jalankan semua tes**

Run: `php artisan test`, `pnpm run test:frontend`, lalu cek di Global Constraints.
Expected: semua lulus. Tes DO lain yang gagal karena pelanggan tanpa data wajib diperbaiki di fixture-nya, bukan dengan melonggarkan aturan. `PostgresImportConcurrencyTest` butuh PostgreSQL `aina_g13_concurrency`; bila tidak tersedia, laporkan belum dijalankan.

- [ ] **Step 8: Commit**

`git commit -m "feat(pipeline): require buyer birth date, gender, and occupation before DO"`

---

### Task 2: Grafik pekerjaan dan tanpa kategori kosong

**Files:**
- Modify: `app/Services/TransactionReports.php` (`buyerProfile`, `ageBracket`)
- Modify: `resources/js/lib/chart-export.ts`, `resources/js/lib/chart-export-png.ts`, `resources/js/components/buyer-profile/report.tsx`
- Modify: `docs/agents/PRD.md` (ANL-11), `docs/agents/memory.md`
- Test: `tests/Feature/Reports/BuyerProfileTest.php`, `tests/Frontend/chart-export.test.mjs`

**Interfaces:**
- Consumes: `buyerDo` dari Task 1 (nilai kosong ditulis setelah DO).
- Produces: `BuyerProfileData` mendapat `occupation: BuyerRow[]`; tidak ada baris ber-`id` `unknown` di daftar mana pun; `total` tetap seluruh DO sah. `ChartExportKind` mendapat `'buyer-occupation'`. `makeBuyerChartExports` mengembalikan kunci `age | occupation | gender | payment | ownership`; `total` tiap chart = jumlah barisnya; `warning` = `Berdasarkan ${terisi} dari ${total} DO.` bila terisi < total, selain itu `undefined`. `ageCoverageWarning` dihapus.

- [ ] **Step 1: Ubah dan tambah tes Pest**

Hapus kunci `unknown` dari ekspektasi yang ada (umur: tujuh DO tetap `total` 7, jumlah baris umur 5). Tambahkan parameter `?string $occupation = 'employee'` di akhir `buyerDo`, ditulis setelah DO seperti gender, dan tes:

```php
it('counts occupations and leaves blanks out of that chart only', function () {
    buyerDo($this, '1990-05-05', occupation: 'teacher');
    buyerDo($this, '1990-05-05', occupation: null);
    buyerDo($this, '1990-05-05', gender: null);

    $report = buyerReport($this);
    expect($report['total'])->toBe(3)
        ->and(buyerCounts($report, 'occupation'))->toBe(['farmer' => 0, 'employee' => 1, 'civil-servant' => 0,
            'teacher' => 1, 'entrepreneur' => 0, 'others' => 0])
        ->and(array_column($report['occupation'], 'label'))->toBe(['Petani', 'Karyawan', 'PNS', 'Guru', 'Wiraswasta', 'Lainnya'])
        ->and(array_sum(buyerCounts($report, 'gender')))->toBe(2)
        ->and(array_sum(buyerCounts($report, 'age')))->toBe(3)
        ->and(json_encode($report))->not->toContain('unknown');
});
```

- [ ] **Step 2: Ubah tes frontend**

`buyerReport` tanpa `unknown`, dengan `occupation` berisi enam id. Hapus asersi `unknown` pada tes warna. Ganti tes `buyer exports use all DO as the base` dan `age chart warns when most birth dates are missing` dengan:

```js
test('each buyer chart is based on the DO that have its data', () => {
    const { age } = makeBuyerChartExports(buyerMeta, buyerReport(4, { '30-34': 1, '35-39': 1 }), 'donut');
    assert.equal(age.total, 2);
    assert.equal(age.rows.find((r) => r.id === '30-34').percentage, 50);
    assert.equal(age.warning, 'Berdasarkan 2 dari 4 DO.');
    assert.equal(age.shape, 'donut');
    const full = makeBuyerChartExports(buyerMeta, buyerReport(2, { '30-34': 2 }), 'bar').age;
    assert.equal(full.warning, undefined);
});

test('occupation slices get distinct colours', () => {
    const ids = ['farmer', 'employee', 'civil-servant', 'teacher', 'entrepreneur', 'others'];
    assert.equal(new Set(ids.map((id) => chartRowColor('buyer-occupation', id, 'donut'))).size, 6);
});
```

Tes `buyer charts survive an empty period` tetap, dan juga dijalankan untuk `buyerReport(4)` (ada DO, semua data kosong).

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `php artisan test --filter=BuyerProfileTest` dan `pnpm run test:frontend`
Expected: gagal pada `occupation`, `unknown`, dan `total`.

- [ ] **Step 4: Backend**

Hapus label `unknown` dari keempat daftar; callback boleh tetap mengembalikan `'unknown'`, karena `$tally` hanya membaca kunci yang berlabel. Tambah `occupation` dengan label dari `Occupation::cases()`. Perbarui docblock.

- [ ] **Step 5: Ekspor**

- Sesuai Interfaces. Judul grafik: `Pekerjaan pembeli`.
- `chartRowColor`: di cabang buyer, baris `unknown` diganti `others` → `#94a3b8`; `buyerIdColor` ditambah `farmer: 0, employee: 1, 'civil-servant': 2, teacher: 3, entrepreneur: 4`.
- Catatan PNG buyer: `Persentase dihitung dari DO sah pada rentang dan model yang dipilih, yang datanya terisi.`

- [ ] **Step 6: Halaman**

- `ChartCard` mengambil `total` dan `warning` dari `chart`; prop `total`, `warning`, dan `emptyNote` dihapus. `warning` tampil sebagai teks kecil redup di bawah judul, tanpa "Lengkapi di detail transaksi." `chart.total === 0` menampilkan `Belum ada data untuk grafik ini.` tanpa keterangan dasar.
- Hapus semua cabang `unknown` di `rowColor`, `Bars`, dan `Donut`.
- `rowColor` untuk grafik tidak berurutan: `['var(--primary)', 'var(--foreground)', tint(45), 'var(--muted-foreground)', tint(70), tint(25)][index]`.
- Ringkasan: Total DO, Umur terbanyak, Pekerjaan terbanyak. Dua yang terakhir memakai satu helper; hint `${jumlah} dari ${terisi} pembeli`, atau nilai `—` dengan hint `Belum ada data`.
- Baris atas `lg:grid-cols-2`: Umur, Pekerjaan. Baris bawah `lg:grid-cols-3`: Kepemilikan, Gender, Cara bayar.

- [ ] **Step 7: Jalankan tes dan cek tampilan**

Run: `php artisan test`, `pnpm run test:frontend`, cek di Global Constraints, `pnpm run build`.
Expected: semua lulus. Lalu buka `/analytics/buyer-profile` pada lebar 1440 dan 390, Batang dan Donat, terang dan gelap: lima kartu, tanpa kategori kosong, tidak ada label terpotong; unduh PNG dan CSV pekerjaan.

- [ ] **Step 8: Suite browser**

Run: `pwsh tests/Browser/run-isolated.ps1` (jauhkan `public/hot` selama berjalan, kembalikan sesudahnya).
Expected: semua skrip lulus, termasuk `do-workflow.js` dan `acceptance-flow.js` dengan isian tanggal lahir.

- [ ] **Step 9: Dokumen**

ANL-11: tambah pekerjaan; ganti "data kosong ditampilkan sebagai tidak diketahui" menjadi "DO yang datanya kosong tidak dihitung pada grafik itu dan jumlah dasarnya disebutkan". `memory.md`: entri baru berisi aturan DO, bukti tes, dan sisa pekerjaan patch data lama (kolom sesuai spec).

- [ ] **Step 10: Commit**

`git commit -m "feat(analytics): add buyer occupation chart and drop blank categories"`
