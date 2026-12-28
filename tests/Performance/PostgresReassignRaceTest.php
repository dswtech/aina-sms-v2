<?php

use App\Models\Customer;
use App\Models\CustomerAssignment;
use App\Models\Dealer;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;
use Tests\TestCase;

uses(TestCase::class);

it('leaves one active Sales when two people reassign the same customer at once', function () {
    $db = DB::connection();
    if (! app()->environment('testing') || $db->getDriverName() !== 'pgsql'
        || $db->getConfig('host') !== '127.0.0.1' || $db->getConfig('username') !== 'g13_runner'
        || $db->getDatabaseName() !== 'aina_g13_reassign'
        || $db->scalar("select to_regclass('public.migrations')") !== null) {
        throw new RuntimeException('Use an empty, dedicated G13 PostgreSQL reassign race database.');
    }
    $this->artisan('migrate', ['--force' => true])->assertSuccessful();
    $dealer = Dealer::factory()->create();
    [$old, $first, $second] = User::factory()->sales()->count(3)->create(['dealer_id' => $dealer->id])->all();
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $active = $customer->assignTo($old);

    $workers = [];
    $db->beginTransaction();
    try {
        // Both workers park behind the active assignment, or behind each other.
        CustomerAssignment::query()->whereKey($active->id)->lockForUpdate()->firstOrFail();
        foreach ([$first, $second] as $slot => $sales) {
            $worker = new Process([PHP_BINARY, __DIR__.'/reassign-worker.php', 'g13-reassign-'.$slot, (string) $customer->id, (string) $sales->id]);
            $worker->setTimeout(20);
            $worker->start();
            $workers[] = $worker;
        }
        $waiting = 0;
        $deadline = microtime(true) + 8;
        while ($waiting < 2 && microtime(true) < $deadline) {
            $db->statement('select pg_stat_clear_snapshot()');
            $waiting = (int) $db->scalar("select count(*) from pg_stat_activity where application_name like 'g13-reassign-%' and wait_event_type = 'Lock'");
            usleep(20000);
        }
        expect($waiting)->toBe(2, implode("\n", array_map(fn (Process $worker) => $worker->getOutput().$worker->getErrorOutput(), $workers)));
        $db->commit();
        foreach ($workers as $worker) {
            expect($worker->wait())->toBe(0, $worker->getErrorOutput());
        }
    } finally {
        if ($db->transactionLevel() > 0) {
            $db->rollBack();
        }
        foreach ($workers as $worker) {
            if ($worker->isRunning()) {
                $worker->stop();
            }
        }
    }

    expect($customer->assignments()->count())->toBe(3)
        ->and($customer->assignments()->whereNull('ended_at')->count())->toBe(1);
});
