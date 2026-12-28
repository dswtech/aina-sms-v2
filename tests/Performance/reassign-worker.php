<?php

use App\Models\Customer;
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
$db = DB::connection();
if (! $app->environment('testing') || $db->getDriverName() !== 'pgsql'
    || $db->getConfig('host') !== '127.0.0.1' || $db->getConfig('username') !== 'g13_runner'
    || $db->getDatabaseName() !== 'aina_g13_reassign') {
    throw new RuntimeException('Expected the dedicated G13 reassign race database.');
}

[$worker, $customerId, $salesId] = array_slice($argv, 1);
$db->selectOne("select set_config('application_name', ?, false)", [$worker]);
Customer::query()->findOrFail($customerId)->assignTo(User::query()->findOrFail($salesId));
