<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;

class SalesRecommendationsSummary extends Notification
{
    /** @param  non-empty-list<string>  $keys  "<user_id>|<period_end>" of each newly reported recommendation */
    public function __construct(public readonly array $keys, public readonly bool $canAssign) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toDatabase(object $notifiable): array
    {
        $count = count($this->keys);
        // Poin Sales opens on the month the newest period ended, where that evaluation is shown.
        $month = max(array_map(fn (string $key): string => explode('|', $key)[1], $this->keys));

        return [
            'kind' => 'sales_recommendation',
            'title' => 'Rekomendasi kategori Sales',
            'message' => $count.' Sales punya rekomendasi kategori baru.'.($this->canAssign ? ' Tetapkan di Kategori & Poin Sales.' : ''),
            'url' => $this->canAssign ? route('dealer-settings.sales-points', [], false) : route('sales-points.index', ['month' => $month], false),
            'count' => $count,
            'keys' => $this->keys,
        ];
    }
}
