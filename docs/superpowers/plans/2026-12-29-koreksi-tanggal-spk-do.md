# Koreksi Tanggal SPK dan DO: Implementation Plan

**Goal:** Supervisor dan Admin membetulkan tanggal SPK/DO bulan berjalan tanpa membatalkan DO.

**Architecture:** `App\Services\StageDateCorrection` menggeser `stage_histories.created_at` dan mengisi `recorded_at` bila kosong. `DoCorrection` memakainya untuk transaksi DO; endpoint baru memakainya untuk SPK. Tanpa migration.

**Spec:** [2026-12-29-koreksi-tanggal-spk-do-design.md](../specs/2026-12-29-koreksi-tanggal-spk-do-design.md)

## Global Constraints

- Kalender Asia/Jakarta, timestamp UTC. Tanpa package atau migration baru. UI berbahasa Indonesia.
- Dikerjakan langsung di satu sesi, satu PR di akhir.

## Review Focus

- Baris Hot Prospect dengan id lebih besar dari SPK pada waktu yang sama: SPK tetap terhitung (Task 1).
- Form dibuka 31 Desember dan disimpan 1 Januari: ditolak, tidak ada yang berubah (Task 1).
- SPK digeser ke hari DO yang jam-nya lebih awal: urutan tetap SPK lalu DO (Task 1).
- Batalkan DO sesudah koreksi tanggal tetap membuka coaching (Task 1).
- Kasus pemicu: batal, mundur ke Hot Prospect, SPK dan DO hari ini, lalu koreksi keduanya (Task 1 dan 3).

## Task 1: Server

- Create `app/Services/StageDateCorrection.php`: `form(DealTransaction): ?array` dan `apply(DealTransaction, array $input): array{before, after, changes}`.
- Modify `DealTransaction::currentSpkEvent(): ?StageHistory`, `DoCorrection` (`spk_date`, `do_date`, versi memuat tanggal), `DealTransactionPolicy::correctSpkDate`, `CustomerController::correctSpkDate`, route `transactions.correct-spk-date`, `TransactionController::show`, `TransactionTimeline`.
- Test `tests/Feature/Pipeline/StageDateCorrectionTest.php`.

## Task 2: Form

- Create `stage-date-fields.tsx` dan `correct-spk-date-form.tsx`; modify `correct-do-form.tsx`, `stage-form.tsx`, `transaction-detail-modal.tsx`, `types/history.ts`, `transaction-detail.ts` (`stageChoice` tidak lagi jatuh ke pilihan pertama).

## Task 3: Uji browser dan dokumen

- Create `tests/Browser/correct-stage-dates.js`, daftarkan di `run-isolated.ps1`.
- PRD PIP-01 dan PIP-07, ADR 015, knowledge, memory, manifest, manual Supervisor dan Admin.
