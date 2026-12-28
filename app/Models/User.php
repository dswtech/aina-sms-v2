<?php

namespace App\Models;

use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property int|null $dealer_id
 * @property string $public_id
 * @property string $name
 * @property string|null $username
 * @property Carbon|null $username_changed_at
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property UserRole $role
 * @property bool $is_active
 * @property int|null $supervisor_id
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['dealer_id', 'public_id', 'name', 'username', 'email', 'email_verified_at', 'password', 'role', 'is_active', 'supervisor_id'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /** After a password change: signs out every other device, "Ingat saya" cookies included. */
    public function endSessions(?string $except = null): void
    {
        $this->forceFill(['remember_token' => Str::random(60)])->save();
        // shortcut: only the database session driver, which this app runs on; revisit if SESSION_DRIVER changes.
        DB::table('sessions')->where('user_id', $this->id)->when($except !== null, fn ($query) => $query->where('id', '!=', $except))->delete();
    }

    /** Inactive accounts get no reset email; the form reply stays the same. */
    public function sendPasswordResetNotification($token): void
    {
        if ($this->is_active) {
            $this->notify(new ResetPassword($token));
        }
    }

    /**
     * @return BelongsTo<Dealer, $this>
     */
    public function dealer(): BelongsTo
    {
        return $this->belongsTo(Dealer::class);
    }

    /**
     * @return HasMany<TeamMembership, $this>
     */
    public function teamMemberships(): HasMany
    {
        return $this->hasMany(TeamMembership::class);
    }

    /**
     * @return HasMany<TeamMembership, $this>
     */
    public function activeTeamMemberships(): HasMany
    {
        return $this->teamMemberships()->whereNull('ended_at');
    }

    /**
     * @param  Builder<User>  $query
     */
    public function scopeVisibleTo(Builder $query, User $actor): void
    {
        if (! $actor->is_active || $actor->dealer_id === null) {
            $query->whereRaw('1 = 0');

            return;
        }

        $query->where('dealer_id', $actor->dealer_id);

        if (in_array($actor->role, [UserRole::Admin, UserRole::BranchManager], true)) {
            return;
        }

        if ($actor->role === UserRole::Supervisor) {
            $query->where(function (Builder $query) use ($actor): void {
                $query->whereKey($actor->id)
                    ->orWhereHas('activeTeamMemberships', function (Builder $query) use ($actor): void {
                        $query->whereIn('team_id', $actor->activeTeamMemberships()
                            ->where('role', UserRole::Supervisor)
                            ->select('team_id'));
                    });
            });

            return;
        }

        $query->whereKey($actor->id);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'username_changed_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'is_active' => 'boolean',
        ];
    }
}
