<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\SalesPoints;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Monthly sales points. Every role reaches it; SalesPoints scopes the rows to the actor. */
class SalesPointsController extends Controller
{
    public function index(Request $request, SalesPoints $points): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        $current = now('Asia/Jakarta')->format('Y-m');
        $month = $request->validate(['month' => ['sometimes', 'required', 'date_format:Y-m', 'before_or_equal:'.$current]])['month'] ?? $current;

        return Inertia::render('sales-points/index', ['report' => $points->month($actor, $month), 'currentMonth' => $current]);
    }
}
