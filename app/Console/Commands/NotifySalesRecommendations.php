<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\Dealer;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Notifications\SalesRecommendationsSummary;
use App\Services\SalesEvaluation;
use Illuminate\Console\Command;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;

class NotifySalesRecommendations extends Command
{
    protected $signature = 'notifications:sales-recommendations';

    protected $description = 'Notify Admins, Branch Managers and Supervisors about new Sales category recommendations';

    public function handle(): int
    {
        // data:prune removes rows after 90 days, so a recommendation still pending by then is reported again as a reminder.
        $known = DatabaseNotification::query()->where('type', SalesRecommendationsSummary::class)->get()
            ->groupBy('notifiable_id')
            ->map(fn (Collection $rows): Collection => $rows->flatMap(fn (DatabaseNotification $n): array => $n->data['keys'] ?? [])->flip());

        foreach (Dealer::query()->pluck('id') as $dealerId) {
            /** @var Collection<int, string> $pending user_id => "<user_id>|<period_end>" */
            $pending = collect(SalesEvaluation::pending($dealerId))
                ->mapWithKeys(fn (array $r): array => [$r['user_id'] => $r['user_id'].'|'.$r['latest_action']['period_end']]);
            if ($pending->isEmpty()) {
                continue;
            }

            $recipients = User::query()->where('dealer_id', $dealerId)->where('is_active', true)
                ->whereIn('role', [UserRole::Admin, UserRole::BranchManager, UserRole::Supervisor])->get();
            foreach ($recipients as $user) {
                $scope = $user->role === UserRole::Supervisor ? $pending->only($this->teamSales($user)) : $pending;
                $new = array_values($scope->reject(fn (string $key): bool => $known->get($user->id)?->has($key) ?? false)->all());
                if ($new !== []) {
                    Notification::sendNow($user, new SalesRecommendationsSummary($new, $user->role === UserRole::Admin), ['database']);
                }
            }
        }

        return self::SUCCESS;
    }

    /** @return array<int, int> Sales currently in the Supervisor's teams, the same scope as the Poin Sales page */
    private function teamSales(User $supervisor): array
    {
        return array_map(intval(...), TeamMembership::query()->whereIn('team_id', Team::query()->visibleTo($supervisor)->select('id'))
            ->whereNull('ended_at')->where('role', UserRole::Sales)->pluck('user_id')->all());
    }
}
