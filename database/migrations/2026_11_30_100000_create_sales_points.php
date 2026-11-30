<?php

use App\Services\SalesPointRules;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicle_models', fn (Blueprint $table) => $table->unsignedSmallInteger('sales_points')->default(0));
        Schema::table('stage_histories', fn (Blueprint $table) => $table->unsignedSmallInteger('sales_points')->nullable());
        Schema::table('dealers', fn (Blueprint $table) => $table->date('sales_points_career_starts_on')->nullable());

        Schema::create('sales_point_rule_sets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('dealer_id')->constrained()->restrictOnDelete();
            $table->date('effective_month');
            $table->json('categories');
            $table->unsignedSmallInteger('fleet_points');
            $table->unsignedSmallInteger('fleet_min_units');
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['dealer_id', 'effective_month']);
        });
        Schema::create('sales_category_assignments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('dealer_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('category');
            $table->date('effective_month');
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'effective_month']);
        });

        foreach (DB::table('dealers')->pluck('id') as $dealerId) {
            SalesPointRules::initialize($dealerId, '2026-11');
            DB::table('dealers')->where('id', $dealerId)->update(['sales_points_career_starts_on' => '2026-12-01']);
            foreach (SalesPointRules::SK_VEHICLE_POINTS as $name => $points) {
                DB::table('vehicle_models')->where('dealer_id', $dealerId)->whereRaw('lower(name) = ?', [mb_strtolower($name)])->update(['sales_points' => $points]);
            }
        }
        SalesPointRules::backfillDoPoints();
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_category_assignments');
        Schema::dropIfExists('sales_point_rule_sets');
        Schema::table('dealers', fn (Blueprint $table) => $table->dropColumn('sales_points_career_starts_on'));
        Schema::table('stage_histories', fn (Blueprint $table) => $table->dropColumn('sales_points'));
        Schema::table('vehicle_models', fn (Blueprint $table) => $table->dropColumn('sales_points'));
    }
};
