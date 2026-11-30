<?php

namespace App\Models;

use App\Enums\SalesCategory;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $user_id
 * @property SalesCategory $category
 * @property CarbonImmutable $effective_month
 */
#[Fillable(['dealer_id', 'user_id', 'category', 'effective_month', 'created_by_id'])]
class SalesCategoryAssignment extends Model
{
    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => SalesCategory::class,
            'effective_month' => 'date',
        ];
    }
}
