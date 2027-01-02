<?php

namespace App\Http\Controllers;

use App\Models\DealTransaction;
use App\Models\User;
use App\Support\AuditRecorder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ClosingMonthController extends Controller
{
    public function update(Request $request, DealTransaction $transaction): RedirectResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        DB::transaction(function () use ($request, $transaction, $actor): void {
            $locked = DealTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail();
            $this->authorize('update', $locked);
            $validated = $request->validate(['expected_closing_month' => ['present', 'nullable', 'date_format:Y-m']]);
            $before = $locked->getAttributes();
            $locked->update(['expected_closing_month' => isset($validated['expected_closing_month']) ? $validated['expected_closing_month'].'-01' : null]);
            if ($locked->wasChanged()) {
                AuditRecorder::record($actor, 'transaction.metadata_updated', $locked->customer, $before, $locked->getAttributes());
            }
        });

        return back();
    }
}
