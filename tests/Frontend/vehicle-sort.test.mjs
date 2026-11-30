import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortVehicleModels } from '../../resources/js/lib/vehicle-sort.ts';

const models = [
    { name: 'A', price_min: 300, price_max: null, sales_points: 2 },
    { name: 'B', price_min: null, price_max: 500, sales_points: 5 },
    { name: 'C', price_min: 100, price_max: 900, sales_points: 2 },
];
const names = (sort) => sortVehicleModels(models, sort).map((m) => m.name);

test('vehicle models sort by price and points with empty prices last', () => {
    assert.deepEqual(names('name'), ['A', 'B', 'C']);
    assert.deepEqual(names('price_min_asc'), ['C', 'A', 'B']);
    assert.deepEqual(names('price_min_desc'), ['A', 'C', 'B']);
    assert.deepEqual(names('price_max_asc'), ['B', 'C', 'A']);
    assert.deepEqual(names('price_max_desc'), ['C', 'B', 'A']);
    assert.deepEqual(names('points_desc'), ['B', 'A', 'C']);
    assert.deepEqual(names('points_asc'), ['A', 'C', 'B']);
    assert.deepEqual(
        models.map((m) => m.name),
        ['A', 'B', 'C'],
    );
});
