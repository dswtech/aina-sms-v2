<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** SK thresholds per category: promote, stay, extended. */
    private const SK = [
        'trainee' => [60, null, 80],
        'silver' => [181, 160, 160],
        'gold' => [271, 225, 225],
        'platinum' => [null, 360, 360],
    ];

    private const OLD_MINIMUM = ['trainee' => 60, 'silver' => 150, 'gold' => 225, 'platinum' => 360];

    public function up(): void
    {
        $this->rewrite(function (array $c, string $category): array {
            [$promote, $stay, $extended] = self::SK[$category];
            unset($c['evaluation_minimum']);

            return $c + ['promote_minimum' => $promote, 'stay_minimum' => $stay, 'extended_minimum' => $extended];
        });
    }

    public function down(): void
    {
        $this->rewrite(function (array $c, string $category): array {
            unset($c['promote_minimum'], $c['stay_minimum'], $c['extended_minimum']);

            return $c + ['evaluation_minimum' => self::OLD_MINIMUM[$category]];
        });
    }

    private function rewrite(callable $change): void
    {
        foreach (DB::table('sales_point_rule_sets')->get(['id', 'categories']) as $row) {
            $categories = json_decode($row->categories, true);
            foreach ($categories as $category => $c) {
                $categories[$category] = $change($c, $category);
            }
            DB::table('sales_point_rule_sets')->where('id', $row->id)->update(['categories' => json_encode($categories)]);
        }
    }
};
