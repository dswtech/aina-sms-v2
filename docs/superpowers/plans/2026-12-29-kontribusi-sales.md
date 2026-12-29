# Kontribusi Sales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tab Kontribusi Sales di `/targets` dan `/team-performance` membandingkan porsi DO dengan porsi target personal setiap Sales, per tim dan per bulan.

**Architecture:** `TargetHistory::contribution` memangkas hasil `TargetHistory::build` satu bulan menjadi DO dan target personal per Sales. `DashboardController` mengirim `contribution` sebagai ganti `dashboard` bila `?view=contribution`. Porsi, urutan, dan kalimat ringkasan dihitung helper murni di frontend.

**Tech Stack:** Laravel, Pest, React/Inertia, TypeScript, node test runner, Playwright CLI.

**Spec:** [2026-12-29-kontribusi-sales-design.md](../specs/2026-12-29-kontribusi-sales-design.md)

## Global Constraints

- Branch `feat/sales-contribution` di worktree sendiri; satu PR di akhir. Commit tanpa trailer Claude; stage dengan path persis.
- Tanpa package, migration, atau route baru.
- `contribution` tidak pernah memuat target management, benchmark, atau persentasenya (ORG-06).
- Teks penjelasan, ringkasan, dan keadaan kosong disalin dari spec.
- Isi tab pertama, Beranda, serta tab lama di Capaian Sales dan Analisis tidak berubah.
- `config/releases.php` dan nomor versi manual dikerjakan di PR rilis, seperti rilis sebelumnya.

## Review Focus

1. Pindah tab dengan panah keyboard: fokus tetap di tab yang dipilih setelah halaman dimuat (Task 2).
2. Target personal desimal (4,5): porsi dihitung dari nilai desimal dan tampil "4,5" (Task 2).
3. Total target tim nol walaupun semua terisi: "–" tanpa catatan belum lengkap (Task 2).
4. Nama Sales panjang di layar 390 px: halaman tidak bergeser ke samping (Task 2).
5. DO 1 Desember 00.30 WIB: masuk Desember (Task 1).

---

### Task 1: Laporan kontribusi di server

**Files:** Modify `app/Services/TargetHistory.php`, `app/Http/Controllers/DashboardController.php`. Test `tests/Feature/Reports/SalesContributionTest.php`.

**Produces:** prop Inertia `contribution`:
`{ period: 'YYYY-MM-01', teams: [{ id, name, is_active, sales: [{ id, name, units: int, target: int|float|null, expected: bool }] }] }`

- [ ] Test gagal: DO dan target per tim; Sales pindah tim muncul di kedua tim; mantan anggota `expected=false`; target kosong `null` dan nol `0`; DO dibatalkan tidak dihitung; batas bulan Jakarta; tim tanpa DO; total unit per tim sama dengan `TeamPerformance` `realization_units`.
- [ ] Test gagal: Supervisor hanya timnya; Admin membuka `/targets?view=contribution` dan JSON-nya hanya berisi kunci di atas, tanpa `dashboard`; Branch Manager lewat `/team-performance?view=contribution`; Sales 403; `view=lain` ditolak; tanpa `view` halaman tetap mengirim `dashboard`.
- [ ] Jalankan `php artisan test tests/Feature/Reports/SalesContributionTest.php`: gagal.
- [ ] Implementasi `TargetHistory::contribution(User $actor, string $month): array` dan pilihan `view` (`in:performance,contribution`) untuk aksi `targets` dan `teams` saja.
- [ ] Jalankan lagi: lulus. Commit `feat(targets): report sales contribution per team`.

### Task 2: Tab, kartu, dan grafik

**Files:** Create `resources/js/lib/sales-contribution.ts`, `resources/js/components/sales-contribution.tsx`, `resources/js/components/reporting-tabs.tsx`, `tests/Frontend/sales-contribution.test.mjs`, `tests/Browser/sales-contribution.js`. Modify `resources/js/pages/targets/index.tsx`, `resources/js/pages/team-performance/index.tsx`, `resources/js/pages/dashboard.tsx` (prop `tabbed`: tanpa header, menjadi tabpanel), `resources/js/components/team-performance.tsx` (`PeriodPicker` membawa `view`), `tests/Browser/run-isolated.ps1`.

**Produces:**
- `contribution(team): { rows, total, missing }`; baris mendapat `doShare: number|null` dan `targetShare: number|null` (persen, belum dibulatkan), urut DO lalu nama.
- `contributionSummary(team): string | null`
- `<ReportingTabs title period view />` dan `<SalesContribution report />`

- [ ] Unit test gagal: contoh spec (33/28/17/11/11/0 dan 27/14/14/9/9/9, ringkasan "Andi dan Budi menyumbang 11 dari 18 DO (61%). Porsi target mereka 41%."), satu penyumbang, posisi kedua seri, target belum lengkap, mantan anggota tidak dihitung kurang, target desimal, total target nol, tanpa DO, dan tim kurang dari 3 Sales.
- [ ] Implementasi helper; `pnpm run test:frontend` lulus.
- [ ] Implementasi komponen dan kedua halaman. Skala batang dari `chartMaximum` semua tim.
- [ ] Skrip browser terhadap fixture: pindah tab klik dan panah (fokus, bulan tetap), ganti bulan (tab tetap), isi kartu, tidak ada tab untuk Beranda, 390 px tanpa geser samping, terang dan gelap, tanpa error halaman.
- [ ] Commit `feat(targets): add sales contribution tab`.

### Task 3: Dokumen dan pemeriksaan penuh

- [ ] PRD DSH-02 menyebut tab dan aturan porsi; manual Supervisor bab 11; `docs/agents/memory.md`; manifest.
- [ ] `composer ci:check`, `pnpm run build`, dan skrip browser yang menyentuh Target, Kinerja Tim, dan Beranda lulus.
- [ ] Commit `docs(targets): document sales contribution tab`.
