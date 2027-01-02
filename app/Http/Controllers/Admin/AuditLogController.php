<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogFeed;
use App\Services\AuditLogPresenter;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    public function __invoke(Request $request, AuditLogFeed $feed, AuditLogPresenter $presenter): Response
    {
        /** @var User $admin */
        $admin = $request->user();
        // Absent date keys mean the last 30 days; empty strings mean "no limit".
        $today = CarbonImmutable::now('Asia/Jakarta');
        if (! $request->has('date_from') && ! $request->has('date_to')) {
            $request->merge(['date_from' => $today->subDays(29)->toDateString(), 'date_to' => $today->toDateString()]);
        }
        $users = User::query()->where('dealer_id', $admin->dealer_id)->orderBy('name')->get(['id', 'name']);
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', ...($request->filled('date_from') ? ['after_or_equal:date_from'] : [])],
            'actor' => ['nullable', Rule::in(['none', ...$users->modelKeys()])],
            'type' => ['nullable', Rule::in(array_keys(AuditLogFeed::TYPES))],
        ]);
        $filters = ['q' => trim((string) ($validated['q'] ?? ''))];
        foreach (['date_from', 'date_to', 'actor', 'type'] as $key) {
            $filters[$key] = isset($validated[$key]) ? (string) $validated[$key] : null;
        }

        $page = $feed->paginate($admin, $filters);

        return Inertia::render('admin/audit-log/index', [
            'entries' => $page->setCollection(new Collection($presenter->present($page->getCollection(), $admin))),
            'filters' => $filters,
            'actors' => $users->map(fn (User $user): array => ['id' => $user->id, 'name' => $user->name])->all(),
            'types' => array_map(fn (string $value, array $type): array => ['value' => $value, 'label' => $type[0]], array_keys(AuditLogFeed::TYPES), AuditLogFeed::TYPES),
        ]);
    }
}
