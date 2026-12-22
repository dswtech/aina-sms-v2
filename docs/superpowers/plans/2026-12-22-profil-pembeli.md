# Profil Pembeli Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman Analisis › Profil Pembeli: umur, gender, cara bayar, dan kepemilikan pembeli dari DO sah, sebagai batang atau donat, bisa diunduh.

**Architecture:** Satu method agregat baru di `TransactionReports`, satu action di `ReportController`, satu halaman Inertia React. Ekspor memakai `ChartExportMenu` yang ada dengan empat `kind` baru.

**Tech Stack:** Laravel 13, Pest, Inertia 3, React 19 + TypeScript, Tailwind 4, shadcn/ui, `node --test`. Tanpa dependency baru.

**Spec:** `docs/superpowers/specs/2026-12-22-profil-pembeli-design.md`

## Global Constraints

- Branch `feat/buyer-profile` dari `origin/main`; jangan commit ke `main`. Commit Conventional Commits, tanpa `Co-Authored-By: Claude`. Stage per path (checkout dipakai bersama).
- Halaman hanya menerima angka agregat, tanpa data pelanggan. Cakupan: `visibleInReportsTo`, middleware `role:supervisor,branch_manager,admin`.
- Satuan hitung: DO sah (`StageHistory::realizedDo`), bulan Asia/Jakarta. Satu DO = satu pembeli-unit.
- Persentase dari seluruh DO, termasuk yang tidak diketahui.
- Tidak ada warna UI, font, pustaka grafik, field input, atau migration baru. UI bahasa Indonesia.
- Cek sebelum commit: tes terkait, `vendor/bin/pint --test`, `composer types:check`, `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`.

## Review Focus

- Umur di hari ulang tahun: DO tepat pada ulang tahun ke-25 masuk 25–29; sehari sebelumnya 20–24. (Task 1)
- DO 30 Nov 20:00 UTC adalah 1 Des WIB, dihitung Desember. (Task 1)
- Tanggal lahir sesudah tanggal DO (salah input) masuk "Tidak diketahui", bukan "<20". (Task 1)
- Model terpilih tidak punya DO setelah periode diganti: halaman kosong, filter tetap menampilkan model itu. (Task 1)
- Nol DO atau semua nol: batang dan donat tidak menghasilkan `NaN`. (Task 2)

---

### Task 1: Agregat, rute, dan PRD

**Files:**
- Modify: `app/Services/TransactionReports.php`, `app/Http/Controllers/ReportController.php`, `routes/web.php`, `docs/agents/PRD.md` (tabel ANL)
- Create: `resources/js/pages/analytics/buyer-profile.tsx` (kerangka: judul saja)
- Test: `tests/Feature/Reports/BuyerProfileTest.php`

**Interfaces:**
- Produces: `TransactionReports::buyerProfile(User $actor, string $from, string $to, ?string $model): array`
- Rute `GET analytics/buyer-profile` (`?from&to&model`), nama `analytics.buyer-profile`, komponen `analytics/buyer-profile`, prop `report`:

```ts
type Row = { id: string; label: string; count: number };
type BuyerProfileData = {
    from: string; to: string; model: string | null;
    models: string[]; // model ber-DO pada rentang, urut abjad, plus model terpilih
    total: number;
    age: Row[]; gender: Row[]; payment: Row[]; ownership: Row[];
};
```

Semua baris selalu ada walau nol, urutan tetap:

| Daftar | `id` → `label` |
|---|---|
| age | `lt20` <20, `20-24` 20–24, `25-29`, `30-34`, `35-39`, `40-44`, `45-49`, `50-55` 50–55, `gt55` >55, `unknown` Tidak diketahui |
| gender | `L` Laki-laki, `P` Perempuan, `unknown` Tidak diketahui |
| payment | `cash` Cash, `credit` Kredit, `unknown` Belum ditentukan |
| ownership | `first_buyer` First Buyer, `additional` Additional, `trade_in` Trade In, `unknown` Belum diisi |

- [ ] **Step 1: Tambah ANL-11 ke PRD**

`| ANL-11 | **Analisis menampilkan Profil Pembeli dari DO sah: umur saat DO, gender, cara bayar, dan kepemilikan, dengan filter periode dan model.** Hanya agregat; data kosong ditampilkan sebagai tidak diketahui. | S |`

- [ ] **Step 2: Tulis tes yang gagal**

Pola `beforeEach`, `rDeal`, `rMove`, `DO_OK` dari `FinancingAndAreaReportTest.php` (beri nama helper lain agar tidak bentrok). Tes dan asersinya:

- `buckets age at the DO date`: DO `2026-11-10 03:00:00`; lahir `2001-11-10` → `25-29`; `2001-11-11` → `20-24`; `1971-11-10` (55) → `50-55`; `1970-11-10` (56) → `gt55`; `2007-01-01` → `lt20`; `null` dan `2027-01-01` → `unknown` (2). Jumlah semua baris umur = `total`.
- `splits gender payment and ownership and drops cancelled DO`: cara bayar dari `financing_snapshot` (mengubah `financing_type` deal setelah DO tidak mengubah hasil); DO yang dibatalkan tidak terhitung.
- `uses Jakarta months`: DO `2026-11-30 20:00:00` UTC ada di `2026-12`, tidak di `2026-11`.
- `filters by model`: `?model=Rush` hanya menghitung Rush; `models` berisi semua model ber-DO pada rentang; model tanpa DO → `total` 0 dan tetap ada di `models`.
- `scopes to the actor and denies sales`: supervisor hanya DO tim yang ditugaskan; Sales mendapat 403; payload tidak memuat nama pelanggan atau `birth_date`.

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `vendor/bin/pest tests/Feature/Reports/BuyerProfileTest.php` — Expected: FAIL (404).

- [ ] **Step 4: Implementasi**

`ReportController::buyerProfile` memakai `range()` yang ada; `model` divalidasi `['nullable','string','max:255']`. Service memakai `realizedDo()` privat yang ada dengan `dealTransaction.customer` di-eager-load. Umur = tahun penuh antara `birth_date` dan tanggal DO versi Asia/Jakarta, dibandingkan sebagai tanggal. Gender, tanggal lahir, kepemilikan, model dibaca dari data saat ini; cara bayar dari `financing_snapshot['type']`.

- [ ] **Step 5: Jalankan, pastikan lulus**, lalu pint dan `composer types:check`.

- [ ] **Step 6: Commit** `feat(analytics): add buyer profile aggregates` (sertakan spec dan plan ini).

### Task 2: Ekspor grafik

**Files:**
- Modify: `resources/js/lib/chart-export.ts`, `resources/js/lib/chart-export-png.ts`
- Test: `tests/Frontend/chart-export.test.mjs`

**Interfaces:**
- `ChartExportKind` += `'buyer-age' | 'buyer-gender' | 'buyer-payment' | 'buyer-ownership'`
- `ChartExportData` += `shape?: 'bar' | 'donut'`
- Produces: `makeBuyerChartExports(meta: ChartExportMeta, report: BuyerProfileData, shape: 'bar' | 'donut'): Record<'age'|'gender'|'payment'|'ownership', ChartExportData>`; tipe `BuyerProfileData` (Task 1) diekspor dari `chart-export.ts`. `meta.mode` = `'do'`, `synthetic` = false.
- Judul: `Umur pembeli`, `Gender pembeli`, `Cara bayar pembeli`, `Kepemilikan pembeli`; bila `report.model` terisi tambah ` · {model}`.

- [ ] **Step 1: Tulis tes yang gagal**

- `buyer exports use all DO as the base`: total 4, umur `30-34`=1 dan `unknown`=3 → persen 25 dan 75; `shape` diteruskan.
- `buyer title and filename carry the model`: `Umur pembeli · Avanza`; nama file diawali `umur-pembeli-avanza-realisasi-do-`.
- `buyer charts survive an empty period`: total 0 → semua `percentage` 0 dan `chartBarFraction` 0.
- `buyer age slices get distinct colours`: sembilan id umur menghasilkan sembilan warna berbeda; `unknown` = `#94a3b8`.

- [ ] **Step 2: Jalankan, pastikan gagal** — `pnpm run test:frontend`.

- [ ] **Step 3: Implementasi**

`chartBarFraction`: `buyer-*` memakai `percentage / 100`. `chartRowColor`: umur memakai gradasi biru muda ke tua menurut urutan usia (`#bfdbfe` … `#0b2f6b`, hex hanya karena kanvas); daftar lain memakai `palette` menurut posisi id; `unknown` `#94a3b8`. Di `chartPng`: `buyer-*` dengan `shape === 'donut'` menggambar donat (bukan daftar); catatan kaki `Persentase dihitung dari seluruh DO sah pada rentang dan model yang dipilih, termasuk yang tidak diketahui.`; baris jumlah berbunyi `N transaksi DO · jumlah acuan persentase`.

- [ ] **Step 4: Jalankan, pastikan lulus**, lalu `pnpm run check` dan `pnpm run types:check`.

- [ ] **Step 5: Commit** `feat(analytics): export buyer profile charts`.

### Task 3: Halaman dan menu

**Files:**
- Modify: `resources/js/pages/analytics/buyer-profile.tsx`, `resources/js/lib/navigation.ts` (setelah Mapping Area), `tests/Frontend/navigation.test.mjs`, `tests/Browser/accessibility.js` (daftar halaman)
- Create bila halaman melewati ±250 baris: `resources/js/components/buyer-profile/report.tsx`

**Interfaces:**
- Consumes: prop `report: BuyerProfileData`, `makeBuyerChartExports`, `ChartExportMenu`, `BarRow` (`components/mapping-area/bar-row.tsx`), `FilterPanel`, `MonthRangeFields`.

- [ ] **Step 1: Tes navigasi gagal dulu**: anak menu Analisis memuat `{ title: 'Profil Pembeli', href: '/analytics/buyer-profile' }` sesudah Mapping Area. Run `pnpm run test:frontend` — Expected: FAIL.

- [ ] **Step 2: Bangun halaman**

Ikuti `financing-preview/report.tsx` untuk kerangka, filter, dan `router.get` (`preserveState`, `preserveScroll`, `replace`).

- Judul `Profil Pembeli`; keterangan `Siapa yang membeli, dari DO yang sudah terealisasi.`
- Filter: rentang bulan dan model (`Semua model`). Tombol `Batang | Donat` (`aria-pressed`, state lokal, bawaan Batang) di luar panel filter.
- Ringkasan: `Total DO`; `Umur terbanyak` (kelompok dan persen **dari yang umurnya diketahui**, keterangannya menyebutkan itu; `—` bila tidak ada; seri → kelompok termuda); `Umur terisi` `X dari Y`.
- Kartu Umur di kiri; Gender, Cara bayar, Kepemilikan di kanan; satu kolom di ponsel, Umur teratas. Tiap kartu punya `ChartExportMenu`.
- Baris `unknown` dipisah garis, warna `var(--muted-foreground)`.
- Donat mengikuti SVG donat Pembiayaan dengan legenda (jumlah dan persen) dan `aria-label` berisi semua baris. Warna layar memakai token tema; umur memakai `color-mix` dari `var(--primary)` bertingkat.
- `total === 0`: `Belum ada DO pada periode ini. Pilih rentang bulan atau model lain.`
- Semua umur `unknown`: kartu Umur menulis `Tanggal lahir belum diisi. Lengkapi di detail transaksi.`

- [ ] **Step 3: Lulus** — `pnpm run test:frontend`, `pnpm run check`, `pnpm run types:check`, `pnpm run build`, Pest `BuyerProfileTest`.

- [ ] **Step 4: Lihat di browser**, data lokal/terisolasi saja: lebar 1440 dan 390, terang dan gelap, Batang dan Donat, periode kosong, unduh PNG tiap tampilan. Perbaiki yang rusak.

- [ ] **Step 5: Commit** `feat(analytics): add buyer profile page`, lalu buka PR.

Rilis ke production (entri log rilis, `notify: true`) menunggu persetujuan pemilik; perlu sebelum 29 Desember 2026.
