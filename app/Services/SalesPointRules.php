<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

final class SalesPointRules
{
    /** SK points per catalog model name; models missing here (Veloz, Vios, Camry, Hiace) stay 0. */
    public const SK_VEHICLE_POINTS = [
        'Avanza' => 15, 'Agya' => 10, 'Rush' => 15, 'Yaris' => 20, 'Yaris Cross' => 20, 'Raize' => 15,
        'Hilux Single Cab' => 20, 'Hilux Double Cab' => 20, 'Hilux Rangga' => 15,
        'Corolla Altis' => 15, 'Corolla Cross' => 15, 'Innova Zenix' => 15, 'Fortuner' => 25,
        'Calya' => 10, 'Voxy' => 25, 'Alphard' => 25,
    ];

    public const DEFAULT_CATEGORIES = [
        'trainee' => ['monthly_target' => 20, 'evaluation_months' => 3, 'promote_minimum' => 60, 'stay_minimum' => null, 'extended_minimum' => 80],
        'silver' => ['monthly_target' => 30, 'evaluation_months' => 6, 'promote_minimum' => 181, 'stay_minimum' => 160, 'extended_minimum' => 160],
        'gold' => ['monthly_target' => 45, 'evaluation_months' => 6, 'promote_minimum' => 271, 'stay_minimum' => 225, 'extended_minimum' => 225],
        'platinum' => ['monthly_target' => 65, 'evaluation_months' => 6, 'promote_minimum' => null, 'stay_minimum' => 360, 'extended_minimum' => 360],
    ];

    /** @param string $effectiveMonth Y-m, Asia/Jakarta */
    public static function initialize(int $dealerId, string $effectiveMonth): void
    {
        DB::table('sales_point_rule_sets')->insertOrIgnore([
            'dealer_id' => $dealerId, 'effective_month' => $effectiveMonth.'-01',
            'categories' => json_encode(self::DEFAULT_CATEGORIES), 'fleet_points' => 15, 'fleet_min_units' => 3,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    /** Latest rule set effective on or before the month (Y-m), or null. */
    public static function for(int $dealerId, string $month): ?\stdClass
    {
        $row = DB::table('sales_point_rule_sets')->where('dealer_id', $dealerId)
            ->where('effective_month', '<=', $month.'-01')->orderByDesc('effective_month')->first();
        if ($row !== null) {
            $row->categories = json_decode($row->categories, true);
        }

        return $row;
    }

    /** Points of the dealer's model by case-insensitive name, inactive models included; 0 when unknown. */
    public static function modelPoints(int $dealerId, ?string $vehicleModel): int
    {
        return (int) DB::table('vehicle_models')->where('dealer_id', $dealerId)
            ->whereRaw('lower(name) = ?', [mb_strtolower((string) $vehicleModel)])->value('sales_points');
    }

    /** Fills DO rows that have no points yet from the dealer's vehicle master (0 when the model is unknown). */
    public static function backfillDoPoints(): void
    {
        DB::table('stage_histories')->where('to_stage', 'do')->whereNull('sales_points')->orderBy('id')->chunkById(500, function ($rows): void {
            foreach ($rows as $row) {
                $deal = DB::table('deal_transactions')->where('id', $row->deal_transaction_id)->first(['dealer_id', 'vehicle_model']);
                $points = $deal === null ? 0 : self::modelPoints($deal->dealer_id, $deal->vehicle_model);
                DB::table('stage_histories')->where('id', $row->id)->update(['sales_points' => $points]);
            }
        });
    }
}
