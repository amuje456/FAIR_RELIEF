import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAreaPriority,
  detectReliefGaps,
  generateAllocationRecommendations,
  runStrategySimulation,
  validateInventoryDelta,
} from './calculations';
import {
  DEFAULT_SETTINGS,
  DEMO_AREAS,
  DEMO_REFERENCE_TIME,
  DEMO_REQUESTS,
  DEMO_RESOURCES,
} from '../data/demoData';

test('calculateAreaPriority computes normalized 0-100 score and classifies critical delta', () => {
  const deltaArea = DEMO_AREAS.find((a) => a.id === 'AREA-001')!;
  const areaReqs = DEMO_REQUESTS.filter((r) => r.areaId === deltaArea.id);
  const result = calculateAreaPriority(
    deltaArea,
    areaReqs,
    DEMO_AREAS.filter((a) => a.disasterId === 'DIS-001'),
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(result.score >= 80 && result.score <= 100, `Expected critical score >=80, got ${result.score}`);
  assert.equal(result.category, 'Critical');
  assert.ok(result.explanation.includes(deltaArea.name));
  assert.equal(result.factors.assistanceDelay, 100);
});

test('generateAllocationRecommendations never exceeds available stock or unmet demand', () => {
  const recs = generateAllocationRecommendations(
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    DEMO_RESOURCES,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(recs.length > 0);

  // Sum recommended per resource must not exceed available inventory
  const sumByResource = new Map<string, number>();
  for (const rec of recs) {
    assert.ok(rec.recommendedQuantity >= 0);
    assert.ok(
      rec.recommendedQuantity <= rec.unmetQuantity,
      `Recommended ${rec.recommendedQuantity} exceeded unmet ${rec.unmetQuantity}`
    );
    sumByResource.set(
      rec.resourceId,
      (sumByResource.get(rec.resourceId) ?? 0) + rec.recommendedQuantity
    );
  }

  for (const [resId, totalRec] of sumByResource.entries()) {
    const res = DEMO_RESOURCES.find((r) => r.id === resId)!;
    assert.ok(
      totalRec <= res.quantityAvailable,
      `Allocated ${totalRec} exceeded available ${res.quantityAvailable} for ${resId}`
    );
  }
});

test('FAIRRELIEF equity strategy improves lowest area coverage compared to greedy urgency', () => {
  const constrainedStock = {
    Water: 800,
    Food: 800,
    Medical: 60,
    Shelter: 80,
    Clothing: 200,
    Hygiene: 150,
    Rescue: 4,
    Other: 0,
  };

  const urgencySim = runStrategySimulation(
    'urgency',
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    constrainedStock,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  const fairSim = runStrategySimulation(
    'fairrelief',
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    constrainedStock,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(
    fairSim.areasCovered >= urgencySim.areasCovered,
    `Expected FAIRRELIEF (${fairSim.areasCovered}) to cover >= areas than greedy urgency (${urgencySim.areasCovered})`
  );
  assert.ok(
    fairSim.coverageVariance <= urgencySim.coverageVariance,
    `Expected FAIRRELIEF variance (${fairSim.coverageVariance}) <= greedy variance (${urgencySim.coverageVariance})`
  );
});

test('detectReliefGaps identifies zero-aid Satpura Ridge Hamlet as Critical gap', () => {
  const gaps = detectReliefGaps(
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  const satpuraGaps = gaps.filter((g) => g.areaId === 'AREA-004');
  assert.ok(satpuraGaps.length >= 2);
  assert.equal(satpuraGaps[0].gapSeverity, 'Critical');
  assert.equal(satpuraGaps[0].coveragePct, 0);
});

test('validateInventoryDelta prevents negative stock', () => {
  const fail = validateInventoryDelta(50, -51);
  assert.equal(fail.valid, false);
  assert.equal(fail.nextValue, 50);

  const pass = validateInventoryDelta(50, -50);
  assert.equal(pass.valid, true);
  assert.equal(pass.nextValue, 0);
});
