import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAreaPriority,
  calculatePredictiveRequestUrgency,
  classifyResourceStockStatus,
  computePopulationDensityPerSqKm,
  computeQuickStats,
  computeRecommendedActions,
  computeSupplyCorridors,
  detectReliefGaps,
  generateAllocationRecommendations,
  normalizeSettingsThresholds,
  runStrategySimulation,
  scorePendingRequests,
  validateInventoryDelta,
} from './calculations';
import {
  DEFAULT_SETTINGS,
  DEMO_AREAS,
  DEMO_DISASTERS,
  DEMO_REFERENCE_TIME,
  DEMO_REQUESTS,
  DEMO_RESOURCES,
  DEMO_WAREHOUSES,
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

test('computeQuickStats aggregates active disasters, pending requests, and utilization rate accurately', () => {
  const dis1Requests = DEMO_REQUESTS.filter((r) => r.disasterId === 'DIS-001');
  const stats = computeQuickStats(DEMO_DISASTERS, dis1Requests, DEMO_RESOURCES);

  assert.equal(stats.disasters.total, 3);
  assert.equal(stats.disasters.active, 1);
  assert.equal(stats.disasters.monitoring, 1);
  assert.equal(stats.disasters.closed, 1);
  assert.equal(stats.disasters.activeRatePct, 33.3);

  assert.equal(stats.requests.total, 15);
  assert.equal(stats.requests.pendingReview, 1);
  assert.equal(stats.requests.approvedUnallocated, 2);
  assert.equal(stats.requests.pendingTotal, 3);
  assert.equal(stats.requests.partiallyAllocated, 7);
  assert.equal(stats.requests.inProgress, 3);
  assert.equal(stats.requests.delivered, 2);
  assert.equal(stats.requests.pendingSharePct, 20);

  assert.equal(stats.utilization.available, 8699);
  assert.equal(stats.utilization.allocated, 3597);
  assert.equal(stats.utilization.reserved, 467);
  assert.equal(stats.utilization.utilizationRatePct, 29.3);
});

test('computeQuickStats handles empty datasets without NaN or division by zero', () => {
  const emptyStats = computeQuickStats([], [], []);

  assert.equal(emptyStats.disasters.activeRatePct, 0);
  assert.equal(emptyStats.requests.pendingSharePct, 0);
  assert.equal(emptyStats.requests.fulfillmentPct, 100);
  assert.equal(emptyStats.utilization.utilizationRatePct, 0);
  assert.equal(emptyStats.utilization.committedSharePct, 0);
});

test('normalizeSettingsThresholds enforces monotonic ordering and guards NaN', () => {
  const normalized = normalizeSettingsThresholds(
    { criticalMin: 55, highMin: 70, moderateMin: 68 },
    DEFAULT_SETTINGS.thresholds
  );
  assert.equal(normalized.criticalMin, 55);
  assert.equal(normalized.highMin, 50);
  assert.equal(normalized.moderateMin, 45);

  const nanSafe = normalizeSettingsThresholds(
    { criticalMin: Number.NaN, highMin: Number.NaN, moderateMin: Number.NaN },
    DEFAULT_SETTINGS.thresholds
  );
  assert.deepEqual(nanSafe, DEFAULT_SETTINGS.thresholds);
});

test('computeSupplyCorridors maps depots to affected areas and flags transit status', () => {
  const dis1Areas = DEMO_AREAS.filter((a) => a.disasterId === 'DIS-001');
  const dis1Reqs = DEMO_REQUESTS.filter((r) => r.disasterId === 'DIS-001');
  const corridors = computeSupplyCorridors(
    dis1Areas,
    dis1Reqs,
    DEMO_RESOURCES,
    DEMO_WAREHOUSES
  );

  assert.ok(corridors.length > 0);
  assert.ok(corridors.some((c) => c.status === 'Active Transit'));
  for (const c of corridors) {
    assert.ok(c.distanceUnits >= 0);
    assert.ok(c.allocatedUnits >= 0 && c.pendingUnits >= 0);
  }

  assert.deepEqual(computeSupplyCorridors([], dis1Reqs, DEMO_RESOURCES, DEMO_WAREHOUSES), []);
});

test('computePopulationDensityPerSqKm computes explicit density and safe fallback without NaN', () => {
  const urbanWard = DEMO_AREAS.find((a) => a.id === 'AREA-002')!;
  assert.equal(computePopulationDensityPerSqKm(urbanWard), 11429);

  const withoutArea = { ...urbanWard, areaSqKm: undefined };
  const fallbackDensity = computePopulationDensityPerSqKm(withoutArea);
  assert.ok(Number.isFinite(fallbackDensity) && fallbackDensity > 0);

  const zeroPop = { ...urbanWard, population: 0, areaSqKm: 0 };
  assert.equal(computePopulationDensityPerSqKm(zeroPop), 0);
});

test('calculatePredictiveRequestUrgency reflects real-time severity and population density changes', () => {
  const disaster = DEMO_DISASTERS.find((d) => d.id === 'DIS-001')!;
  const areas = DEMO_AREAS.filter((a) => a.disasterId === 'DIS-001');
  const targetArea = areas.find((a) => a.id === 'AREA-005')!;
  const pendingReq = DEMO_REQUESTS.find((r) => r.id === 'REQ-009')!;

  const baseline = calculatePredictiveRequestUrgency(
    pendingReq,
    targetArea,
    areas,
    disaster,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  // Higher real-time severity + denser population footprint must raise predictive score
  const higherSevArea = { ...targetArea, severityScore: 98, areaSqKm: 1.5 };
  const escalated = calculatePredictiveRequestUrgency(
    pendingReq,
    higherSevArea,
    areas.map((a) => (a.id === higherSevArea.id ? higherSevArea : a)),
    disaster,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(baseline.score >= 0 && baseline.score <= 100);
  assert.ok(escalated.score > baseline.score, `Expected ${escalated.score} > ${baseline.score}`);
  assert.ok(escalated.densityPerSqKm > baseline.densityPerSqKm);
  assert.ok(escalated.projectedScore24h >= escalated.score && escalated.projectedScore24h <= 100);
});

test('scorePendingRequests filters out Delivered/Rejected requests, sorts descending, and detects escalation mismatch', () => {
  const disaster = DEMO_DISASTERS.find((d) => d.id === 'DIS-001')!;
  const areas = DEMO_AREAS.filter((a) => a.disasterId === 'DIS-001');
  // REQ-012 has declared urgency 'Moderate' at Godavari Camp North; boost area severity to trigger mismatch
  const boostedAreas = areas.map((a) =>
    a.id === 'AREA-006'
      ? { ...a, severityScore: 94, shelterShortage: 92, areaSqKm: 1.2, population: 24000, affectedPopulation: 21000 }
      : a
  );
  const dis1Reqs = DEMO_REQUESTS.filter((r) => r.disasterId === 'DIS-001');
  const scored = scorePendingRequests(
    'DIS-001',
    boostedAreas,
    dis1Reqs,
    disaster,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(scored.length > 0);
  // Delivered REQ-003 and REQ-014 must not be included
  assert.equal(scored.some((s) => s.requestId === 'REQ-003' || s.requestId === 'REQ-014'), false);

  for (let i = 1; i < scored.length; i++) {
    assert.ok(
      scored[i - 1].score >= scored[i].score,
      `Expected descending predictive scores: ${scored[i - 1].score} >= ${scored[i].score}`
    );
  }

  const escalatedModerate = scored.find((s) => s.requestId === 'REQ-012');
  assert.ok(escalatedModerate);
  assert.equal(escalatedModerate.urgencyMismatch, true);
});

test('classifyResourceStockStatus categorizes Adequate, Low Stock, Critical Stock, and Out of Stock', () => {
  const base = DEMO_RESOURCES[0]; // threshold 600
  assert.equal(classifyResourceStockStatus({ ...base, quantityAvailable: 800 }), 'Adequate');
  assert.equal(classifyResourceStockStatus({ ...base, quantityAvailable: 600 }), 'Low Stock');
  assert.equal(classifyResourceStockStatus({ ...base, quantityAvailable: 300 }), 'Critical Stock');
  assert.equal(classifyResourceStockStatus({ ...base, quantityAvailable: 0 }), 'Out of Stock');
});

test('detectReliefGaps classifies 6 gap categories and computes resource constraints when inventory supplied', () => {
  const depletedResources = DEMO_RESOURCES.map((r) =>
    r.id === 'RES-SHELTER' ? { ...r, quantityAvailable: 10 } : r
  );
  const gaps = detectReliefGaps(
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME,
    depletedResources
  );

  assert.ok(gaps.length > 0);
  const satpuraWater = gaps.find((g) => g.requestId === 'REQ-007');
  assert.ok(satpuraWater);
  assert.equal(satpuraWater.gapCategory, 'Neglect Gap');
  assert.ok(satpuraWater.recommendedAction.length > 0);

  // REQ-012 is shelter at Godavari Camp North where RES-SHELTER has only 10 available vs 55 unallocated
  const shelterGap = gaps.find((g) => g.requestId === 'REQ-012');
  assert.ok(shelterGap);
  assert.ok(
    shelterGap.gapCategory === 'Resource Gap' ||
      shelterGap.secondaryCategories.includes('Resource Gap')
  );
});

test('computeRecommendedActions deduplicates IDs, ranks Critical before Moderate, and detects delivery tracking', () => {
  const actions = computeRecommendedActions(
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    DEMO_RESOURCES,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME
  );

  assert.ok(actions.length > 0);
  const ids = actions.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'Recommended actions must be deduplicated');

  const sevRank: Record<string, number> = { Critical: 4, High: 3, Moderate: 2, Low: 1 };
  for (let i = 1; i < actions.length; i++) {
    assert.ok(sevRank[actions[i - 1].severity] >= sevRank[actions[i].severity]);
  }
  assert.ok(actions.some((a) => a.actionLabel === 'Track Delivery'));
  assert.ok(actions.some((a) => a.actionLabel === 'View Area'));
});

test('runStrategySimulation scales demand under demandMultiplier without mutating source requests', () => {
  const baselineStock = {
    Water: 1500,
    Food: 1500,
    Medical: 150,
    Shelter: 200,
    Clothing: 400,
    Hygiene: 400,
    Rescue: 14,
    Other: 0,
  };
  const beforeSnapshot = JSON.stringify(DEMO_REQUESTS);
  const baseSim = runStrategySimulation(
    'fairrelief',
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    baselineStock,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME,
    1
  );
  const surgeSim = runStrategySimulation(
    'fairrelief',
    'DIS-001',
    DEMO_AREAS,
    DEMO_REQUESTS,
    baselineStock,
    DEFAULT_SETTINGS,
    DEMO_REFERENCE_TIME,
    1.5
  );

  assert.equal(JSON.stringify(DEMO_REQUESTS), beforeSnapshot);
  assert.ok(surgeSim.totalDemand > baseSim.totalDemand);
  assert.ok(surgeSim.remainingShortage >= baseSim.remainingShortage);
});




