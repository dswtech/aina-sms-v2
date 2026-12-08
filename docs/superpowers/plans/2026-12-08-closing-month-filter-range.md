# Rentang Bulan Filter Estimasi Closing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengubah daftar opsi bulan pada dropdown **Estimasi closing** di halaman `/transactions` agar menampilkan 3 bulan ke belakang, bulan berjalan, dan 6 bulan ke depan (`Asia/Jakarta`), serta memverifikasi filter bulan lampau di backend.

**Architecture:** Logika pembangkit daftar bulan diekstrak menjadi helper murni `closingMonthOptions` di `resources/js/lib/transaction-labels.ts` agar dapat diuji unit dengan `node:test`, lalu dipakai di `resources/js/pages/transactions/index.tsx`. Backend (`TransactionController::filtered` dan `DealTransaction::scopeClosingIn`) sudah mendukung `closing_month=YYYY-MM` untuk bulan lampau pada transaksi terbuka, sehingga cukup dikunci dengan feature test dan dokumentasi agent.

**Tech Stack:** React 19 + TypeScript (Inertia), `node --experimental-strip-types --test`, Laravel 12 / Pest PHP, Vite+ (`vp check`), `tsc --noEmit`.

**Spec:** [docs/superpowers/specs/2026-12-08-closing-month-filter-range-design.md](../specs/2026-12-08-closing-month-filter-range-design.md)

## Global Constraints

- Rentang opsi bulan pada dropdown **Estimasi closing**: 3 bulan ke belakang, bulan berjalan, dan 6 bulan ke depan (`-3..+6`, total 10 bulan) berdasarkan tanggal `Asia/Jakarta`.
- Opsi `Semua bulan` (`""`) dan `Belum diisi` (`"missing"`) tetap dipertahankan; `selected` selain `""` dan `"missing"` yang berada di luar rentang tetap disertakan tanpa duplikasi dan terurut menaik.
- Tidak mengubah logika `DealTransaction::scopeClosingIn`, `TransactionController::filtered`, atau `TeamPerformance`.
- Jangan commit atau push langsung ke `main`; kerjakan di branch non-default (`feat/closing-month-filter-range`).

## Review Focus

- **Lintas tahun (Januari/Desember):** Saat bulan berjalan Januari (`2026-01`), `-3` harus menghasilkan `2025-10` dan `+6` menghasilkan `2026-07` tanpa lompatan bulan UTC.
- **Nilai khusus `missing` dan string kosong:** `closingMonth = 'missing'` atau `''` tidak boleh ikut dimasukkan ke array `YYYY-MM`.
- **Bulan dari URL di luar rentang `-3..+6`:** Misalnya `closing_month=2025-06` atau bulan yang sudah ada di rentang (`2026-11`) tidak boleh hilang dan tidak boleh duplikat.
- **Transaksi tertutup (DO/Lost) di bulan lampau:** Filter `closing_month` pada bulan lampau hanya boleh mengembalikan transaksi aktif (bukan DO/Lost) yang `expected_closing_month`-nya jatuh di bulan tersebut.

---

### Task 1: Helper murni `closingMonthOptions` dan unit test frontend

**Files:**
- Modify: `resources/js/lib/transaction-labels.ts`
- Create: `tests/Frontend/closing-month-options.test.mjs`

**Interfaces:**
- Produces: `export function closingMonthOptions(selected?: string, now?: Date): string[]` di `resources/js/lib/transaction-labels.ts`

- [ ] **Step 1: Buat branch non-default dan tulis failing test**

Buat branch `feat/closing-month-filter-range`, lalu buat `tests/Frontend/closing-month-options.test.mjs`:

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingMonthOptions } from '../../resources/js/lib/transaction-labels.ts';

test('closingMonthOptions returns 3 past months, current month, and 6 future months in Asia/Jakarta', () => {
    const dec = new Date('2026-12-08T06:00:00Z'); // 13:00 WIB
    assert.deepEqual(closingMonthOptions('', dec), [
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
        '2027-01',
        '2027-02',
        '2027-03',
        '2027-04',
        '2027-05',
        '2027-06',
    ]);
});

test('closingMonthOptions crosses year boundary cleanly and respects Jakarta midnight', () => {
    // 2026-01-31 18:00 UTC is already 2026-02-01 01:00 WIB
    const febJakarta = new Date('2026-01-31T18:00:00Z');
    assert.deepEqual(closingMonthOptions(undefined, febJakarta), [
        '2025-11',
        '2025-12',
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
        '2026-08',
    ]);
});

test('closingMonthOptions ignores missing, deduplicates in-range, and appends out-of-range sorted', () => {
    const dec = new Date('2026-12-08T06:00:00Z');
    assert.equal(closingMonthOptions('missing', dec).includes('missing'), false);
    assert.equal(closingMonthOptions('2026-10', dec).length, 10);
    const withOld = closingMonthOptions('2026-01', dec);
    assert.equal(withOld[0], '2026-01');
    assert.equal(withOld.length, 11);
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `node --experimental-strip-types --test tests/Frontend/closing-month-options.test.mjs`
Expected: FAIL karena `closingMonthOptions` belum diekspor dari `resources/js/lib/transaction-labels.ts`.

- [ ] **Step 3: Implementasikan `closingMonthOptions` di `resources/js/lib/transaction-labels.ts`**

Tambahkan fungsi `export const closingMonthOptions = (selected = '', now = new Date()): string[] => { ... }` yang mem-parse tahun/bulan `now` pada zona `Asia/Jakarta`, menghasilkan offset `i` dari `-3` hingga `6` (`Array.from({ length: 10 }, (_, idx) => idx - 3)`), menambahkan `selected` jika tidak kosong dan bukan `'missing'`, lalu mengembalikan `[...new Set(months)].sort()`.

- [ ] **Step 4: Jalankan unit test frontend**

Run: `node --experimental-strip-types --test tests/Frontend/closing-month-options.test.mjs`
Expected: PASS (3/3).

- [ ] **Step 5: Commit Task 1**

```bash
git add resources/js/lib/transaction-labels.ts tests/Frontend/closing-month-options.test.mjs
git commit -m "feat(transactions): add closingMonthOptions helper with 3-month lookback"
```

---

### Task 2: Pakai `closingMonthOptions` di halaman Transaksi, verifikasi backend, dan perbarui dokumen

**Files:**
- Modify: `resources/js/pages/transactions/index.tsx:17-25,202-218`
- Modify: `tests/Feature/TeamPerformanceTest.php`
- Modify: `docs/agents/README.md`
- Modify: `docs/agents/memory.md`

**Interfaces:**
- Consumes: `closingMonthOptions(selected?: string, now?: Date): string[]` dari `@/lib/transaction-labels`

- [ ] **Step 1: Tulis failing/verification test di `tests/Feature/TeamPerformanceTest.php`**

Tambahkan assertion pada test filter `closing_month` yang sudah ada (atau test baru `test('transaction closing_month filter returns open deals in past months and excludes closed deals', ...)`) yang membuat transaksi aktif berestimasi bulan lalu (`now('Asia/Jakarta')->subMonth()->format('Y-m-01')`), transaksi DO berestimasi bulan lalu, dan transaksi aktif bulan ini, lalu memeriksa `GET /transactions?closing_month=<bulan_lalu>&date_from=&date_to=` hanya mengembalikan transaksi aktif bulan lalu tersebut.

- [ ] **Step 2: Ubah `resources/js/pages/transactions/index.tsx` memakai `closingMonthOptions`**

Impor `closingMonthOptions as buildClosingMonthOptions` (atau `closingMonthOptions`) dari `@/lib/transaction-labels` dan ganti IIFE di baris 203–218 menjadi `const closingMonthOptions = buildClosingMonthOptions(closingMonth);`.

- [ ] **Step 3: Jalankan pemeriksaan penuh frontend dan backend yang tersedia**

Run:
- `pnpm run test:frontend` -> Expected: seluruh test lulus.
- `pnpm run types:check` -> Expected: keluar 0 tanpa error.
- `pnpm run check` -> Expected: keluar 0 tanpa error/warning.
- `php artisan test --filter=TeamPerformanceTest` (jika PHP lokal mendukung; jika terblokir versi PHP lokal, catat di `memory.md` sesuai aturan proyek).

- [ ] **Step 4: Daftarkan spec dan plan di `docs/agents/README.md` dan catat di `docs/agents/memory.md`**

Tambahkan entri untuk `docs/superpowers/specs/2026-12-08-closing-month-filter-range-design.md` dan `docs/superpowers/plans/2026-12-08-closing-month-filter-range.md` di tabel Manifest `docs/agents/README.md`, serta catat ringkasan perubahan & hasil verifikasi di `docs/agents/memory.md`.

- [ ] **Step 5: Commit Task 2**

```bash
git add resources/js/pages/transactions/index.tsx tests/Feature/TeamPerformanceTest.php docs/agents/README.md docs/agents/memory.md docs/superpowers/specs/2026-12-08-closing-month-filter-range-design.md docs/superpowers/plans/2026-12-08-closing-month-filter-range.md
git commit -m "feat(transactions): show 3 past and 6 future months in closing filter"
```
