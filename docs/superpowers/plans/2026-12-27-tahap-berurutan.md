# Tahap Berurutan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transaksi hanya boleh maju satu tahap setiap kali, agar capaian per tahap akurat.

**Architecture:** `DealTransaction::transitionTo` menolak loncatan di dalam kunci baris; semua perpindahan maju dari aplikasi lewat sana. Form Ubah tahap menyaring pilihan dengan helper murni di `transaction-detail.ts`.

**Tech Stack:** Laravel, Pest, React/Inertia, TypeScript, node test runner, Playwright CLI.

**Spec:** [2026-12-27-tahap-berurutan-design.md](../specs/2026-12-27-tahap-berurutan-design.md)

## Global Constraints

- Urutan: Lead → Prospect → Hot Prospect → SPK → DO. Berlaku untuk semua peran, termasuk Admin.
- Pesan: "Tahap harus berurutan. Tahap berikutnya: Prospect." (label mengikuti tahap berikutnya).
- "DO hanya dapat dicatat dari tahap SPK." tidak berubah.
- Mundur bebas dengan alasan; Lost dari semua tahap aktif; Batalkan DO kembali ke SPK.
- Tanpa migration, package baru, atau perubahan riwayat lama.
- Test yang meloncat diubah mengikuti urutan, tanpa jalan pintas di kode aplikasi.
- Commit Conventional Commits tanpa trailer Claude; stage file dengan path persis.

## Review Focus

1. Form lama yang tertinggal mengirim loncatan lewat HTTP: ditolak, data pelanggan di payload tidak tersimpan (Task 1).
2. SPK mundur ke Lead lalu langsung ke SPK lagi: ditolak, harus naik satu per satu (Task 1).
3. Transaksi lama di SPK tanpa riwayat Prospect: tetap bisa DO (Task 1).
4. Admin mencoba meloncat: ditolak sama seperti Sales (Task 1).
5. Pengguna di Hot Prospect tidak melihat DO, dan di Lead tidak melihat SPK (Task 2).

---

### Task 1: Aturan server

**Files:**
- Modify: `app/Models/DealTransaction.php` (`transitionTo`, setelah pemeriksaan catatan mundur)
- Modify: `docs/agents/PRD.md` (PIP-01 dan baris "Kewajiban per tahap tujuan")
- Test: `tests/Feature/Pipeline/StageTransitionTest.php`
- Test yang disesuaikan: `tests/Feature/Customer/CustomerProfileStageTest.php`, `tests/Feature/AnalyticsTest.php`, `tests/Feature/Reports/FinancingAndAreaReportTest.php`

**Interfaces:**
- Consumes: `PipelineStage::openRank(): ?int`, `PipelineStage::label(): string`.
- Produces: `InvalidArgumentException` dengan pesan di Global Constraints; `CustomerController::updateStage` sudah mengubahnya menjadi error `to_stage`.

- [ ] **Step 1: Tulis test gagal di `StageTransitionTest.php`**

Helper `sequentialDeal(PipelineStage $stage): array` membuat dealer, Sales, pelanggan factory yang ditugaskan ke Sales, dan transaksi (model, warna, ownership, pembiayaan cash terisi), lalu mengembalikan `[$deal, $sales]`.

```php
it('rejects a skipped stage and names the next one', function (PipelineStage $from, PipelineStage $to, string $next) {
    [$deal, $sales] = sequentialDeal($from);
    expect(fn () => $deal->transitionTo($to, $sales, null, ['booking_fee_confirmed' => true]))
        ->toThrow(InvalidArgumentException::class, "Tahap harus berurutan. Tahap berikutnya: $next.")
        ->and($deal->fresh()->current_stage)->toBe($from)
        ->and($deal->stageHistories()->count())->toBe(0);
})->with([
    [PipelineStage::Lead, PipelineStage::HotProspect, 'Prospect'],
    [PipelineStage::Lead, PipelineStage::Spk, 'Prospect'],
    [PipelineStage::Prospect, PipelineStage::Spk, 'Hot Prospect'],
]);
```

Test lain, dengan assertion:
- `it('walks every stage in order up to DO')`: empat `transitionTo` berurutan; `to_stage` di riwayat = `prospect, hot_prospect, spk, do`.
- `it('climbs one stage at a time again after moving back')`: SPK → Lead dengan alasan berhasil; Lead → SPK melempar pesan "Tahap berikutnya: Prospect."
- `it('allows Lost from every open stage')`: dataset empat tahap; tahap akhir Lost.
- `it('lets an SPK deal that skipped stages before the rule reach DO')`: transaksi dibuat di SPK tanpa riwayat; DO berhasil.
- `it('rejects a skipped stage over HTTP without saving profile data')`: dataset Sales dan Admin; pelanggan tanpa `occupation`; PATCH `transactions.stage` ke `spk` dengan booking fee dan `customer.occupation = farmer`; `assertSessionHasErrors(['to_stage' => 'Tahap harus berurutan. Tahap berikutnya: Prospect.'])`; `occupation` tetap null.

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `php artisan test --compact tests/Feature/Pipeline/StageTransitionTest.php`
Expected: FAIL pada test loncatan, naik lagi, dan HTTP; test lain lulus.

- [ ] **Step 3: Tambahkan aturan di `transitionTo`**

Tolak bila `$toStage->openRank()` tidak null dan lebih besar dari `openRank()` tahap asal + 1. Label tahap berikutnya adalah case `PipelineStage` dengan rank asal + 1. Letaknya sebelum profil pelanggan disentuh. DO dan Lost mempunyai rank null, jadi pemeriksaannya tidak berubah.

- [ ] **Step 4: Sesuaikan enam test yang meloncat**

Daftar ini hasil menjalankan seluruh suite dengan aturan percobaan (883 test, hanya enam gagal).
- `CustomerProfileStageTest`: empat test SPK mulai dari `PipelineStage::HotProspect` lewat parameter ketiga `profileDeal`. Yang pertama berganti nama menjadi `asks for kecamatan and occupation before SPK`, dan tahap setelah ditolak menjadi `HotProspect`.
- `AnalyticsTest`, `hides conversion in achievement mode...`: `current_stage` awal `HotProspect`.
- `FinancingAndAreaReportTest`, `scopes the financing report...`: tambah `rMove` ke `HotProspect` pada `2026-11-09 04:00:00`.

- [ ] **Step 5: Perbarui PRD**

- PIP-01, kalimat tambahan: "Transaksi maju satu tahap setiap kali (Lead, Prospect, Hot Prospect, SPK, DO) dan tidak boleh meloncat; mundur boleh ke tahap aktif mana pun dengan alasan, dan Lost boleh dari semua tahap aktif."
- Ganti "Pemindahan tahap bebas arah sehingga Lead dapat langsung ke SPK dan tetap terkena kedua kelompok kewajiban." dengan "Urutan tahap mengikuti PIP-01."

- [ ] **Step 6: Verifikasi dan commit**

Jalankan bersamaan: `php artisan test --compact --parallel`, `composer types:check`, `vendor/bin/pint --test`.
Expected: semuanya lulus, tiga test dilewati seperti sebelumnya.
Commit: `feat(pipeline): require stages to advance in order`

---

### Task 2: Form, skrip browser, dan manual

**Files:**
- Modify: `resources/js/lib/transaction-detail.ts`, `resources/js/components/transaction-detail/stage-form.tsx`
- Modify: `public/manual/sales.html` (bagian 8, langkah "Pilih Tahap baru")
- Modify: `tests/Browser/transaction-stage-save.js`, `tests/Browser/acceptance-flow.js`, `tests/Browser/transaction-detail-workspace.js`
- Modify: `docs/agents/memory.md`
- Test: `tests/Frontend/transaction-detail.test.mjs`

**Interfaces:**
- Consumes: aturan dan pesan Task 1.
- Produces: `canMoveTo(from: string, to: string): boolean`, diekspor dari `transaction-detail.ts`.

- [ ] **Step 1: Tulis test gagal**

```js
test('a stage moves one step forward, any step back, or to Lost', () => {
    const all = ['lead', 'prospect', 'hot_prospect', 'spk', 'do', 'lost'];
    const from = (stage) => all.filter((to) => canMoveTo(stage, to));
    assert.deepEqual(from('lead'), ['prospect', 'lost']);
    assert.deepEqual(from('prospect'), ['lead', 'hot_prospect', 'lost']);
    assert.deepEqual(from('hot_prospect'), ['lead', 'prospect', 'spk', 'lost']);
    assert.deepEqual(from('spk'), ['lead', 'prospect', 'hot_prospect', 'do', 'lost']);
    assert.deepEqual(from('do'), []);
    assert.deepEqual(from('lost'), []);
});
```

Run: `pnpm run test:frontend`. Expected: FAIL, `canMoveTo` belum diekspor.

- [ ] **Step 2: Implementasi**

`canMoveTo` memakai `OPEN_STAGES` dan `stageDirection`. Di `stage-form.tsx`, filter `choices` menjadi `canMoveTo(detail.current_stage, item.value)` dan tetap mensyaratkan `detail.can_record_do` untuk `do`. Pilihan awal tetap tahap berikutnya. Jalankan ulang test: PASS.

- [ ] **Step 3: Ubah skrip browser mengikuti urutan**

- `transaction-stage-save.js`: simpan Prospect lalu Hot Prospect lebih dahulu. Periksa bahwa dari Lead pilihan `spk` tidak ada. Validasi booking fee dan uji offline berjalan dari Hot Prospect, jadi teks tahap yang ditunggu di sana menjadi "Hot Prospect". Mundur ke Lead di akhir tetap.
- `acceptance-flow.js`: tambah `changeStage('hot_prospect')` di antara Prospect dan SPK.
- `transaction-detail-workspace.js`: pilih `prospect`, bukan `spk`; fixture pelanggannya harus tanpa alamat agar pesan "Lengkapi data pelanggan untuk tahap ini" muncul (kosongkan `address` di `seed-isolated.php` bila terisi).

- [ ] **Step 4: Perbarui manual**

Tambahkan pada langkah "Pilih Tahap baru": "Tahap maju satu per satu: Lead, Prospect, Hot Prospect, SPK, lalu DO. Mundur boleh lebih dari satu tahap, dan Lost dapat dipilih dari tahap mana pun sebelum DO." Nomor versi manual naik bersama entri rilis, seperti PR #230.

- [ ] **Step 5: Verifikasi**

1. Bersamaan: `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`, `php artisan test --compact --parallel`, `composer types:check`, `vendor/bin/pint --test`.
2. `pnpm run build`, dengan `public/hot` tidak aktif.
3. Semua 29 skrip browser dalam empat kelompok bersamaan, memakai salinan sementara `run-isolated.ps1` dengan daftar skrip terbagi. Tiap kelompok mempunyai database, port, dan sesi sendiri; urutan di dalam kelompok mengikuti daftar asli. Salinan dihapus sesudahnya. Kegagalan diulang sendiri dengan runner asli sebelum disimpulkan.

Expected: semuanya lulus.

- [ ] **Step 6: Catat dan commit**

Tambahkan keadaan dan bukti di `docs/agents/memory.md`.
Commit: `feat(pipeline): offer only the next stage in the stage form`
