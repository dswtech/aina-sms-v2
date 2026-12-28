<?php

use App\Enums\ActivityType;
use App\Enums\LostReason;
use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => legacyVehicleMaster());

uses(RefreshDatabase::class);

it('renders Buku Pelanggan Saya for sales with only their assigned customers', function () {
    $dealer = Dealer::factory()->create();
    $salesMe = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $salesOther = User::factory()->sales()->create(['dealer_id' => $dealer->id]);

    $custMe = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Pelanggan Saya']);
    $custMe->assignTo($salesMe);

    $custOther = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Pelanggan Lain']);
    $custOther->assignTo($salesOther);

    $this->actingAs($salesMe)
        ->get(route('customers.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('customers/index')
            ->has('customers.data', 1)
            ->where('customers.data.0.name', 'Pelanggan Saya')
            ->has('counts')
        );
});

it('filters customers by search query (name or phone)', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);

    $custA = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Hendra Gunawan', 'phone' => '081211112222']);
    $custA->assignTo($sales);

    $custB = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Bambang Wijaya', 'phone' => '081399998888']);
    $custB->assignTo($sales);

    $this->actingAs($sales)
        ->get(route('customers.index', ['search' => 'Hendra']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('customers.data', 1)
            ->where('customers.data.0.name', 'Hendra Gunawan')
        );

    $this->actingAs($sales)
        ->get(route('customers.index', ['search' => '081399998888']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('customers.data', 1)
            ->where('customers.data.0.name', 'Bambang Wijaya')
        );
});

it('finds a customer by part of the phone typed with a leading 0', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Hendra Gunawan', 'phone' => '081211112222'])->assignTo($sales);
    Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Bambang Wijaya', 'phone' => '081399998888'])->assignTo($sales);

    $this->actingAs($sales)
        ->get(route('customers.index', ['search' => '0813 9999']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('customers.data', 1)
            ->where('customers.data.0.name', 'Bambang Wijaya')
        );
});

it('creates a new lead with customer, transaction, and initial assignment in one transaction', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);

    $response = $this->actingAs($sales)
        ->post(route('customers.store'), [
            'name' => 'Doni Kusuma',
            'gender' => 'L',
            'phone' => '081234567890',
            'email' => 'doni@example.com',
            'vehicle_model' => 'Stargazer Prime',
            'source' => 'walk_in',
            'estimated_value' => 320000000,
            'notes' => 'Minat warna hitam transmisi IVT',
        ]);

    $response->assertRedirect(route('customers.index'));

    $customer = Customer::query()->where('phone', '+6281234567890')->first();
    expect($customer)->not->toBeNull()
        ->and($customer->name)->toBe('Doni Kusuma')
        ->and($customer->assignedSales?->id)->toBe($sales->id)
        ->and($customer->transactions()->count())->toBe(1)
        ->and($customer->transactions()->first()->vehicle_model)->toBe('Stargazer Prime')
        ->and($customer->transactions()->first()->current_stage)->toBe(PipelineStage::Lead);
});

it('logs activity for a customer and updates timestamps', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);

    $deal = DealTransaction::create([
        'dealer_id' => $dealer->id,
        'customer_id' => $customer->id,
        'sales_id' => $sales->id,
        'vehicle_model' => 'Creta',
        'current_stage' => PipelineStage::Prospect,
    ]);

    $response = $this->actingAs($sales)
        ->post(route('customers.activities.store', $customer), [
            'deal_transaction_id' => $deal->id,
            'type' => 'call',
            'notes' => 'Telepon pengenalan promo diskon akhir bulan',
        ]);

    $response->assertRedirect();

    expect($customer->fresh()->activities()->count())->toBe(1)
        ->and($customer->fresh()->last_contact_at)->not->toBeNull()
        ->and($deal->fresh()->last_activity_at)->not->toBeNull();
});

it('schedules next follow up for a customer', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);

    $tomorrow = now()->addDay()->format('Y-m-d H:i:s');

    $response = $this->actingAs($sales)
        ->post(route('customers.follow-ups.store', $customer), [
            'scheduled_at' => $tomorrow,
            'plan_notes' => 'Konfirmasi test drive Sabtu pagi',
        ]);

    $response->assertRedirect();

    expect($customer->fresh()->nextFollowUp)->not->toBeNull()
        ->and($customer->fresh()->nextFollowUp->plan_notes)->toBe('Konfirmasi test drive Sabtu pagi');
});

it('updates deal stage with audit and validation', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);

    $deal = DealTransaction::create([
        'dealer_id' => $dealer->id,
        'customer_id' => $customer->id,
        'sales_id' => $sales->id,
        'vehicle_model' => 'Ioniq 5',
        'current_stage' => PipelineStage::Prospect,
    ]);

    // Advance to Hot Prospect
    $this->actingAs($sales)
        ->patch(route('transactions.stage', $deal), [
            'to_stage' => 'hot_prospect',
            'notes' => 'Pelanggan sudah test drive dan puas',
        ])
        ->assertRedirect();

    expect($deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect);

    foreach ([[], ['booking_fee_confirmed' => false]] as $confirmation) {
        $this->patch(route('transactions.stage', $deal), ['to_stage' => 'spk', ...$confirmation])
            ->assertSessionHasErrors(['booking_fee_confirmed']);
    }
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect)
        ->and($deal->stageHistories()->count())->toBe(1);

    // Transition to Lost requires lost_reason
    $this->actingAs($sales)
        ->patch(route('transactions.stage', $deal), [
            'to_stage' => 'lost',
        ])
        ->assertSessionHasErrors(['lost_reason']);

    // Valid transition to Lost
    $this->actingAs($sales)
        ->patch(route('transactions.stage', $deal), [
            'to_stage' => 'lost',
            'lost_reason' => 'competitor',
            'lost_notes' => 'Beralih ke merek lain',
        ])
        ->assertRedirect();

    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Lost)
        ->and($deal->fresh()->lost_reason)->toBe(LostReason::Competitor);
});

it('sorts the customer list by name and ignores unknown sort columns', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);

    foreach (['Cempaka Sari', 'Ananda Putra', 'Bima Sakti'] as $name) {
        $customer = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => $name]);
        $customer->assignTo($sales);
    }

    $this->actingAs($sales)
        ->get(route('customers.index', ['sort' => 'name', 'direction' => 'asc']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('customers.data.0.name', 'Ananda Putra')
            ->where('customers.data.1.name', 'Bima Sakti')
            ->where('customers.data.2.name', 'Cempaka Sari')
            ->where('filters.sort', 'name')
            ->where('filters.direction', 'asc')
        );

    $this->actingAs($sales)
        ->get(route('customers.index', ['sort' => 'phone', 'direction' => 'asc']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('filters.sort', 'updated_at'));
});

it('exposes stage history and recent activities for the transaction detail view', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Detail Pelanggan']);
    $customer->assignTo($sales);

    $deal = DealTransaction::create([
        'dealer_id' => $dealer->id,
        'customer_id' => $customer->id,
        'sales_id' => $sales->id,
        'vehicle_model' => 'Creta',
        'current_stage' => PipelineStage::Lead,
    ]);

    $deal->transitionTo(PipelineStage::Prospect, $sales, 'Sudah dihubungi');
    $customer->logActivity($sales, ActivityType::Whatsapp, 'Kirim brosur digital', $deal);

    $this->actingAs($sales)
        ->getJson(route('customers.history', $customer))
        ->assertOk()
        ->assertJsonCount(2, 'timeline.data')
        ->assertJsonFragment(['kind' => 'stage', 'label' => 'Lead → Prospect'])
        ->assertJsonCount(1, 'activities.data')
        ->assertJsonPath('activities.data.0.type', 'whatsapp')
        ->assertJsonPath('activities.data.0.notes', 'Kirim brosur digital');
});

it('finds customers by name regardless of letter case (PostgreSQL LIKE is case-sensitive)', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    Customer::factory()->create(['dealer_id' => $dealer->id, 'name' => 'Budi Santoso'])->assignTo($sales);

    $this->actingAs($sales)->get(route('customers.index', ['search' => 'budi']))
        ->assertInertia(fn (Assert $page) => $page->has('customers.data', 1)->where('customers.data.0.name', 'Budi Santoso'));
});

it('gives Buku Pelanggan what the shared detail modal needs for the stage form', function () {
    $sales = User::factory()->sales()->create();

    $this->actingAs($sales)->get(route('customers.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('stages', fn (Assert $stages) => $stages->each(fn (Assert $stage) => $stage->has('value')->has('label')))
            ->has('lostReasons')
            ->has('leasings')
        );
});

it('refuses a follow-up on a closed transaction but still allows one without a transaction', function (PipelineStage $stage) {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);
    $deal = DealTransaction::create([
        'dealer_id' => $dealer->id, 'customer_id' => $customer->id, 'sales_id' => $sales->id,
        'vehicle_model' => 'Avanza', 'current_stage' => $stage,
    ]);
    $plan = ['scheduled_at' => now()->addDay()->format('Y-m-d H:i:s'), 'plan_notes' => 'Telepon ulang'];

    $this->actingAs($sales)->post(route('customers.follow-ups.store', $customer), [...$plan, 'deal_transaction_id' => $deal->id])
        ->assertSessionHasErrors(['deal_transaction_id' => 'Transaksi sudah selesai, follow-up tidak dapat dijadwalkan.']);
    expect($customer->followUps()->count())->toBe(0);

    $this->post(route('customers.follow-ups.store', $customer), $plan)->assertSessionHasNoErrors();
    expect($customer->followUps()->sole()->deal_transaction_id)->toBeNull();
})->with([PipelineStage::Do, PipelineStage::Lost]);

it('ignores a search that is not text', function () {
    $this->actingAs(User::factory()->admin()->create(['dealer_id' => Dealer::factory()]))->get('/customers?search[]=x')->assertOk();
});
