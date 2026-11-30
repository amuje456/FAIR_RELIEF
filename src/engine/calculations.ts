import type {
  AffectedArea,
  AllocationRecommendation,
  AllocationStrategy,
  AppSettings,
  AreaSimulationResult,
  CategorySummary,
  Disaster,
  GapCategory,
  GapSeverity,
  OperationalAlert,
  PredictiveDispatchWindow,
  PredictiveRequestUrgency,
  PriorityCategory,
  PriorityFactorBreakdown,
  PriorityResult,
  PriorityThresholds,
  QuickStatsSummary,
  RecommendedActionItem,
  ReliefGapItem,
  ReliefRequest,
  ResourceCategory,
  ResourceItem,
  ResourceStockStatus,
  ResourceWarehouse,
  SeverityLevel,
  StrategySimulationResult,
  SupplyCorridor,
} from '../types/fairrelief';
import { DEMO_REFERENCE_TIME } from '../data/demoData';

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'Water',
  'Food',
  'Medical',
  'Shelter',
  'Clothing',
  'Hygiene',
  'Rescue',
  'Other',
];

export function clamp(value: number, min = 0, max = 100): number {
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function hoursBetween(earlierIso: string | null, laterIso: string): number | null {
  if (!earlierIso) return null;
  const start = new Date(earlierIso).getTime();
  const end = new Date(laterIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, (end - start) / (1000 * 60 * 60));
}

export function classifyPriority(
  score: number,
  thresholds: AppSettings['thresholds']
): PriorityCategory {
  if (score >= thresholds.criticalMin) return 'Critical';
  if (score >= thresholds.highMin) return 'High';
  if (score >= thresholds.moderateMin) return 'Moderate';
  return 'Low';
}

export function severityToNumeric(severity: SeverityLevel): number {
  switch (severity) {
    case 'Critical':
      return 92;
    case 'High':
      return 74;
    case 'Moderate':
      return 50;
    case 'Low':
      return 25;
  }
}

/**
 * Computes an explainable 0-100 Priority Score using the 7 normalized factors:
 * Priority Score =
 *   (Severity × 0.20) +
 *   (Shortage × 0.25) +
 *   (Medical Urgency × 0.20) +
 *   (Population Impact × 0.15) +
 *   (Vulnerability × 0.10) +
 *   (Accessibility Difficulty × 0.05) +
 *   (Assistance Delay × 0.05)
 */
export function calculateAreaPriority(
  area: AffectedArea,
  areaRequests: ReliefRequest[],
  allDisasterAreas: AffectedArea[],
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): PriorityResult {
  const activeRequests = areaRequests.filter((r) => r.status !== 'Rejected');
  const totalRequested = activeRequests.reduce((acc, r) => acc + r.requestedQuantity, 0);
  const totalDelivered = activeRequests.reduce((acc, r) => acc + r.deliveredQuantity, 0);
  const unmetRatio =
    totalRequested > 0 ? clamp(((totalRequested - totalDelivered) / totalRequested) * 100) : 0;

  // 1. Severity factor (0-100)
  const severity = clamp(area.severityScore || severityToNumeric(area.severity));

  // 2. Resource shortage factor (0-100) blends direct shortage assessment + unmet request ratio
  const peakShortage = Math.max(area.waterShortage, area.foodShortage, area.shelterShortage);
  const avgShortage = (area.waterShortage + area.foodShortage + area.shelterShortage) / 3;
  const shortage = clamp(
    totalRequested > 0
      ? peakShortage * 0.45 + avgShortage * 0.3 + unmetRatio * 0.25
      : peakShortage * 0.6 + avgShortage * 0.4
  );

  // 3. Medical urgency (0-100)
  const medicalUrgency = clamp(area.medicalUrgency);

  // 4. Population impact (0-100) — square-root scaling prevents massive urban wards from completely drowning smaller critical villages
  const maxAffected = Math.max(
    1,
    ...allDisasterAreas.map((a) => Math.max(1, a.affectedPopulation))
  );
  const affectedRatio =
    area.population > 0 ? clamp((area.affectedPopulation / area.population) * 100) : 50;
  const relativePopScale = clamp(
    (Math.sqrt(Math.max(0, area.affectedPopulation)) / Math.sqrt(maxAffected)) * 100
  );
  const populationImpact = clamp(relativePopScale * 0.6 + affectedRatio * 0.4);

  // 5. Vulnerability (0-100)
  const vulnerability = clamp(area.vulnerabilityScore);

  // 6. Accessibility difficulty (0-100)
  const accessibilityDifficulty = clamp(area.accessibilityDifficulty);

  // 7. Assistance delay (0-100) — 0h = 0, >= 48h or never assisted = 100
  const hoursSinceAid = hoursBetween(area.lastAssistanceAt, referenceTimeIso);
  const assistanceDelay =
    hoursSinceAid === null ? 100 : clamp((hoursSinceAid / 48) * 100);

  const factors: PriorityFactorBreakdown = {
    severity: roundTo(severity, 1),
    shortage: roundTo(shortage, 1),
    medicalUrgency: roundTo(medicalUrgency, 1),
    populationImpact: roundTo(populationImpact, 1),
    vulnerability: roundTo(vulnerability, 1),
    accessibilityDifficulty: roundTo(accessibilityDifficulty, 1),
    assistanceDelay: roundTo(assistanceDelay, 1),
  };

  const w = settings.weights;
  const weightSum =
    w.severity +
    w.shortage +
    w.medicalUrgency +
    w.populationImpact +
    w.vulnerability +
    w.accessibility +
    w.assistanceDelay || 1;

  const rawScore =
    (factors.severity * w.severity +
      factors.shortage * w.shortage +
      factors.medicalUrgency * w.medicalUrgency +
      factors.populationImpact * w.populationImpact +
      factors.vulnerability * w.vulnerability +
      factors.accessibilityDifficulty * w.accessibility +
      factors.assistanceDelay * w.assistanceDelay) /
    weightSum;

  const score = roundTo(clamp(rawScore), 1);
  const category = classifyPriority(score, settings.thresholds);

  // Identify primary shortage dimension
  const shortagePairs: Array<{ label: string; value: number }> = [
    { label: 'Water', value: area.waterShortage },
    { label: 'Medical', value: area.medicalUrgency },
    { label: 'Food', value: area.foodShortage },
    { label: 'Shelter', value: area.shelterShortage },
  ].sort((a, b) => b.value - a.value);

  const mostCriticalShortage = `${shortagePairs[0].label} (${Math.round(shortagePairs[0].value)}%)`;

  // Derive real data-grounded explanation
  const reasons: string[] = [];
  if (area.waterShortage >= 75) reasons.push(`severe water shortage (${area.waterShortage}%)`);
  else if (area.foodShortage >= 75) reasons.push(`acute food shortage (${area.foodShortage}%)`);
  else if (area.shelterShortage >= 75) reasons.push(`critical shelter gap (${area.shelterShortage}%)`);

  if (factors.medicalUrgency >= 75) {
    reasons.push(`high medical urgency (${Math.round(factors.medicalUrgency)}/100)`);
  }
  if (factors.accessibilityDifficulty >= 70) {
    reasons.push(`limited accessibility (${area.isolationLevel.toLowerCase()} isolation)`);
  }
  if (hoursSinceAid === null) {
    reasons.push('no recorded assistance delivered yet');
  } else if (hoursSinceAid >= settings.neglectAlertHoursThreshold) {
    reasons.push(`${Math.round(hoursSinceAid)}h since last assistance`);
  }
  if (factors.vulnerability >= 75) {
    reasons.push(`elevated community vulnerability (${Math.round(factors.vulnerability)}/100)`);
  }
  if (reasons.length === 0) {
    reasons.push(
      `moderate composite need (${mostCriticalShortage} primary gap, ${area.affectedPopulation.toLocaleString()} affected)`
    );
  }

  const explanation = `${area.name} is rated ${category} (${score}/100) due to ${reasons.join(', ')}.`;

  return {
    areaId: area.id,
    score,
    category,
    factors,
    explanation,
    mostCriticalShortage,
  };
}

export function classifyResourceStockStatus(res: ResourceItem): ResourceStockStatus {
  const avail = Math.max(0, res.quantityAvailable);
  const threshold = Math.max(1, res.lowStockThreshold);
  if (avail === 0) return 'Out of Stock';
  if (avail <= Math.max(1, Math.floor(threshold * 0.5))) return 'Critical Stock';
  if (avail <= threshold) return 'Low Stock';
  return 'Adequate';
}

export function getAreaRequestSummary(areaId: string, requests: ReliefRequest[]) {
  const areaReqs = requests.filter((r) => r.areaId === areaId && r.status !== 'Rejected');
  const totalRequested = areaReqs.reduce((s, r) => s + r.requestedQuantity, 0);
  const totalAllocated = areaReqs.reduce((s, r) => s + r.allocatedQuantity, 0);
  const totalDelivered = areaReqs.reduce((s, r) => s + r.deliveredQuantity, 0);
  const inTransit = areaReqs
    .filter((r) => r.status === 'In Transit')
    .reduce((s, r) => s + Math.max(0, r.allocatedQuantity - r.deliveredQuantity), 0);
  const stagedUndispatched = areaReqs
    .filter((r) => r.status !== 'In Transit' && r.status !== 'Delivered')
    .reduce((s, r) => s + Math.max(0, r.allocatedQuantity - r.deliveredQuantity), 0);
  const pendingRequestCount = areaReqs.filter(
    (r) =>
      r.status === 'Pending' ||
      r.status === 'Under Review' ||
      r.status === 'Approved' ||
      r.status === 'Partially Allocated'
  ).length;
  const unmet = Math.max(0, totalRequested - totalDelivered);
  const unallocatedNeed = Math.max(0, totalRequested - totalAllocated);
  const coveragePct = totalRequested > 0 ? roundTo((totalDelivered / totalRequested) * 100, 1) : 100;

  return {
    requestCount: areaReqs.length,
    pendingRequestCount,
    totalRequested,
    totalAllocated,
    inTransit,
    stagedUndispatched,
    totalDelivered,
    unmet,
    unallocatedNeed,
    coveragePct,
  };
}

export function computeCategoryDemandAndSupply(
  disasterId: string,
  requests: ReliefRequest[],
  resources: ResourceItem[]
): CategorySummary[] {
  const activeRequests = requests.filter(
    (r) => r.disasterId === disasterId && r.status !== 'Rejected'
  );

  return RESOURCE_CATEGORIES.map((category) => {
    const catReqs = activeRequests.filter((r) => r.category === category);
    const catResources = resources.filter((res) => res.category === category);

    const requested = catReqs.reduce((s, r) => s + r.requestedQuantity, 0);
    const allocated = catReqs.reduce((s, r) => s + r.allocatedQuantity, 0);
    const delivered = catReqs.reduce((s, r) => s + r.deliveredQuantity, 0);
    const unmet = Math.max(0, requested - delivered);
    const available = catResources.reduce((s, r) => s + r.quantityAvailable, 0);
    const reserved = catResources.reduce((s, r) => s + r.quantityReserved, 0);

    return {
      category,
      requested,
      allocated,
      delivered,
      unmet,
      available,
      reserved,
    };
  }).filter((row) => row.requested > 0 || row.available > 0);
}

/**
 * Generates deterministic, explainable allocation recommendations per unmet request.
 * Guarantees:
 * - Never allocates more than available stock for any resource.
 * - Never allocates more than the request's unmet unallocated need (requested - allocated).
 * - Protects smaller critical/underserved communities via minimum coverage weighting.
 */
export function generateAllocationRecommendations(
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  resources: ResourceItem[],
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): AllocationRecommendation[] {
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const areaMap = new Map(disasterAreas.map((a) => [a.id, a]));
  const resourceMap = new Map(resources.map((r) => [r.id, r]));

  const priorityMap = new Map<string, PriorityResult>();
  for (const area of disasterAreas) {
    const areaReqs = requests.filter((r) => r.areaId === area.id);
    priorityMap.set(
      area.id,
      calculateAreaPriority(area, areaReqs, disasterAreas, settings, referenceTimeIso)
    );
  }

  // Eligible requests have remaining unallocated demand and are not Rejected/Delivered
  const eligibleRequests = requests.filter((r) => {
    if (r.disasterId !== disasterId) return false;
    if (r.status === 'Rejected' || r.status === 'Delivered') return false;
    const unallocatedNeed = Math.max(0, r.requestedQuantity - r.allocatedQuantity);
    return unallocatedNeed > 0;
  });

  // Track remaining stock per resourceId
  const remainingStock = new Map<string, number>();
  for (const res of resources) {
    remainingStock.set(res.id, Math.max(0, res.quantityAvailable));
  }

  // Group requests by resourceId to allocate fairly across competing requests for the same stock
  const byResource = new Map<string, ReliefRequest[]>();
  for (const req of eligibleRequests) {
    const list = byResource.get(req.resourceId) ?? [];
    list.push(req);
    byResource.set(req.resourceId, list);
  }

  const recommendations: AllocationRecommendation[] = [];

  for (const [resourceId, reqs] of byResource.entries()) {
    const resource = resourceMap.get(resourceId);
    const totalAvailable = remainingStock.get(resourceId) ?? 0;

    // Sort requests by area priority score + neglect bonus descending
    const enriched = reqs
      .map((req) => {
        const area = areaMap.get(req.areaId);
        const prio = priorityMap.get(req.areaId);
        const unallocatedNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
        const alreadyCoveredPct =
          req.requestedQuantity > 0 ? req.allocatedQuantity / req.requestedQuantity : 1;
        const equityBonus = (1 - alreadyCoveredPct) * 20;
        const urgencyBonus =
          req.urgency === 'Critical' ? 15 : req.urgency === 'High' ? 8 : 0;
        const compositeWeight = (prio?.score ?? 50) + equityBonus + urgencyBonus;
        return { req, area, prio, unallocatedNeed, compositeWeight, alreadyCoveredPct };
      })
      .sort((a, b) => b.compositeWeight - a.compositeWeight);

    const totalNeed = enriched.reduce((s, item) => s + item.unallocatedNeed, 0);
    let pool = totalAvailable;

    // Pass 1: Equity floor for critical/underserved requests (aim for >= 35% coverage if stock permits)
    const allocatedMap = new Map<string, number>();
    for (const item of enriched) {
      allocatedMap.set(item.req.id, 0);
    }

    if (pool > 0 && totalNeed > 0) {
      if (pool >= totalNeed) {
        for (const item of enriched) {
          allocatedMap.set(item.req.id, item.unallocatedNeed);
          pool -= item.unallocatedNeed;
        }
      } else {
        // Equity-first floor pass: ensure zero-coverage critical/high areas get initial share
        for (const item of enriched) {
          if (pool <= 0) break;
          if (item.alreadyCoveredPct < 0.3 && (item.prio?.score ?? 0) >= 60) {
            const targetFloor = Math.min(
              item.unallocatedNeed,
              Math.max(1, Math.round(item.req.requestedQuantity * 0.35 - item.req.allocatedQuantity))
            );
            const grant = Math.min(pool, Math.max(0, targetFloor));
            allocatedMap.set(item.req.id, grant);
            pool -= grant;
          }
        }

        // Pass 2: Distribute remaining stock proportionally by composite weight * remaining gap
        if (pool > 0) {
          const remainingItems = enriched
            .map((item) => ({
              ...item,
              stillNeeded: item.unallocatedNeed - (allocatedMap.get(item.req.id) ?? 0),
            }))
            .filter((item) => item.stillNeeded > 0);

          const totalWeight = remainingItems.reduce(
            (s, item) => s + item.compositeWeight * Math.sqrt(item.stillNeeded),
            0
          );

          for (const item of remainingItems) {
            if (pool <= 0) break;
            const share =
              totalWeight > 0
                ? Math.floor(
                    (pool * (item.compositeWeight * Math.sqrt(item.stillNeeded))) / totalWeight
                  )
                : 0;
            const grant = Math.min(pool, item.stillNeeded, share);
            allocatedMap.set(item.req.id, (allocatedMap.get(item.req.id) ?? 0) + grant);
            pool -= grant;
          }

          // Pass 3: Sweep any rounding remainder to highest composite priority with remaining need
          for (const item of remainingItems) {
            if (pool <= 0) break;
            const current = allocatedMap.get(item.req.id) ?? 0;
            const gap = item.unallocatedNeed - current;
            if (gap > 0) {
              const grant = Math.min(pool, gap);
              allocatedMap.set(item.req.id, current + grant);
              pool -= grant;
            }
          }
        }
      }
    }

    for (const item of enriched) {
      const areaName = item.area?.name ?? item.req.areaId;
      const prioScore = item.prio?.score ?? 50;
      const prioCategory = item.prio?.category ?? 'Moderate';
      const recQty = allocatedMap.get(item.req.id) ?? 0;

      const reasonParts: string[] = [];
      if (item.req.allocatedQuantity === 0) {
        reasonParts.push('0% allocated so far');
      } else {
        reasonParts.push(
          `${Math.round(item.alreadyCoveredPct * 100)}% currently covered`
        );
      }
      if (item.area) {
        const hours = hoursBetween(item.area.lastAssistanceAt, referenceTimeIso);
        if (hours === null) {
          reasonParts.push('no prior aid recorded');
        } else if (hours >= settings.neglectAlertHoursThreshold) {
          reasonParts.push(`${Math.round(hours)}h since last delivery`);
        }
        if (item.area.medicalUrgency >= 75) {
          reasonParts.push(`medical urgency ${item.area.medicalUrgency}/100`);
        }
        if (item.area.accessibilityDifficulty >= 70) {
          reasonParts.push(`${item.area.isolationLevel.toLowerCase()} isolation`);
        }
      }
      if (totalAvailable === 0) {
        reasonParts.push('stock exhausted in centralized inventory');
      }

      const reason = `${areaName} (Priority ${prioScore}/100): ${reasonParts.join('; ')}.`;

      recommendations.push({
        key: `${item.req.id}`,
        requestId: item.req.id,
        areaId: item.req.areaId,
        areaName,
        resourceId,
        resourceName: resource?.name ?? item.req.resourceName,
        category: item.req.category,
        unit: item.req.unit,
        requestedQuantity: item.req.requestedQuantity,
        unmetQuantity: item.unallocatedNeed,
        availableInventory: totalAvailable,
        recommendedQuantity: recQty,
        adjustedQuantity: recQty,
        excluded: false,
        priorityScore: prioScore,
        priorityCategory: prioCategory,
        urgency: item.req.urgency,
        reason,
      });
    }
  }

  return recommendations.sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * Simulates one of 4 allocation strategies independently of operational state:
 * - equal: Distributes stock equally across eligible areas while respecting demand caps
 * - population: Distributes stock proportionally to affected population
 * - urgency: Allocates greedily in strict descending priority-score order
 * - fairrelief: Equity-balanced allocation protecting minimum coverage and underserved areas
 */
export function runStrategySimulation(
  strategy: AllocationStrategy,
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  stockByCategory: Record<ResourceCategory, number>,
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME,
  demandMultiplier = 1
): StrategySimulationResult {
  const safeMult = Number.isFinite(demandMultiplier) && demandMultiplier > 0 ? demandMultiplier : 1;
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const activeRequests = requests
    .filter((r) => r.disasterId === disasterId && r.status !== 'Rejected')
    .map((r) =>
      safeMult === 1
        ? r
        : {
            ...r,
            requestedQuantity: Math.max(r.deliveredQuantity, Math.round(r.requestedQuantity * safeMult)),
          }
    );

  const areaPriorities = new Map<string, PriorityResult>();
  for (const area of disasterAreas) {
    const areaReqs = activeRequests.filter((r) => r.areaId === area.id);
    areaPriorities.set(
      area.id,
      calculateAreaPriority(area, areaReqs, disasterAreas, settings, referenceTimeIso)
    );
  }

  // Group demand by category -> area
  const categoriesUsed = Array.from(new Set(activeRequests.map((r) => r.category)));
  const simulatedAddedByArea = new Map<string, number>();
  for (const area of disasterAreas) {
    simulatedAddedByArea.set(area.id, 0);
  }

  for (const category of categoriesUsed) {
    let available = Math.max(0, Math.round(stockByCategory[category] ?? 0));
    const catReqs = activeRequests.filter((r) => r.category === category);

    // Aggregate remaining unmet demand per area in this category
    const demandByArea = new Map<string, number>();
    for (const req of catReqs) {
      const unmet = Math.max(0, req.requestedQuantity - req.deliveredQuantity);
      if (unmet > 0) {
        demandByArea.set(req.areaId, (demandByArea.get(req.areaId) ?? 0) + unmet);
      }
    }

    const eligibleAreaIds = Array.from(demandByArea.keys());
    if (eligibleAreaIds.length === 0 || available <= 0) continue;

    const grantedThisCategory = new Map<string, number>();
    for (const id of eligibleAreaIds) grantedThisCategory.set(id, 0);

    if (strategy === 'equal') {
      // Iterative water-filling equal distribution respecting individual demand caps
      let activeIds = [...eligibleAreaIds];
      while (available > 0 && activeIds.length > 0) {
        const share = Math.max(1, Math.floor(available / activeIds.length));
        let distributedInRound = 0;
        const nextActive: string[] = [];
        for (const id of activeIds) {
          if (available <= 0) break;
          const cap = (demandByArea.get(id) ?? 0) - (grantedThisCategory.get(id) ?? 0);
          if (cap <= 0) continue;
          const give = Math.min(available, cap, share);
          if (give > 0) {
            grantedThisCategory.set(id, (grantedThisCategory.get(id) ?? 0) + give);
            available -= give;
            distributedInRound += give;
          }
          if ((demandByArea.get(id) ?? 0) - (grantedThisCategory.get(id) ?? 0) > 0) {
            nextActive.push(id);
          }
        }
        if (distributedInRound === 0) break;
        activeIds = nextActive;
      }
    } else if (strategy === 'population') {
      // Proportional to affected population, sorted descending by population for remainder
      const totalPop = eligibleAreaIds.reduce((sum, id) => {
        const a = disasterAreas.find((x) => x.id === id);
        return sum + (a?.affectedPopulation ?? 1);
      }, 0);
      const sorted = [...eligibleAreaIds].sort((aId, bId) => {
        const aPop = disasterAreas.find((x) => x.id === aId)?.affectedPopulation ?? 0;
        const bPop = disasterAreas.find((x) => x.id === bId)?.affectedPopulation ?? 0;
        return bPop - aPop;
      });
      for (const id of sorted) {
        if (available <= 0) break;
        const pop = disasterAreas.find((x) => x.id === id)?.affectedPopulation ?? 1;
        const cap = demandByArea.get(id) ?? 0;
        const proportional = Math.floor((available * pop) / Math.max(1, totalPop));
        const give = Math.min(available, cap, proportional);
        grantedThisCategory.set(id, give);
        available -= give;
      }
      // Sweep remainder to largest populations with remaining demand
      for (const id of sorted) {
        if (available <= 0) break;
        const cap = (demandByArea.get(id) ?? 0) - (grantedThisCategory.get(id) ?? 0);
        if (cap > 0) {
          const give = Math.min(available, cap);
          grantedThisCategory.set(id, (grantedThisCategory.get(id) ?? 0) + give);
          available -= give;
        }
      }
    } else if (strategy === 'urgency') {
      // Strict greedy priority-score allocation (can starve lower-tier areas)
      const sorted = [...eligibleAreaIds].sort((aId, bId) => {
        const sA = areaPriorities.get(aId)?.score ?? 0;
        const sB = areaPriorities.get(bId)?.score ?? 0;
        return sB - sA;
      });
      for (const id of sorted) {
        if (available <= 0) break;
        const cap = demandByArea.get(id) ?? 0;
        const give = Math.min(available, cap);
        grantedThisCategory.set(id, give);
        available -= give;
      }
    } else {
      // FAIRRELIEF Equity Strategy:
      // Stage 1: Lift every eligible area toward a minimum equity coverage floor weighted by priority & neglect.
      // Stage 2: Distribute remaining stock by priority-weighted need.
      const ranked = [...eligibleAreaIds]
        .map((id) => {
          const area = disasterAreas.find((x) => x.id === id);
          const prio = areaPriorities.get(id)?.score ?? 50;
          const hours = hoursBetween(area?.lastAssistanceAt ?? null, referenceTimeIso);
          const neglectBoost = hours === null ? 25 : Math.min(20, (hours / 48) * 20);
          return {
            id,
            prio,
            weight: prio + neglectBoost,
            demand: demandByArea.get(id) ?? 0,
          };
        })
        .sort((a, b) => b.weight - a.weight);

      // Stage 1: Minimum 30-45% floor for critical/high areas first, 20% for moderate
      for (const item of ranked) {
        if (available <= 0) break;
        const floorPct = item.prio >= 80 ? 0.48 : item.prio >= 60 ? 0.35 : 0.22;
        const target = Math.max(1, Math.round(item.demand * floorPct));
        const give = Math.min(available, item.demand, target);
        grantedThisCategory.set(item.id, give);
        available -= give;
      }

      // Stage 2: Priority-weighted proportional distribution of remaining stock
      if (available > 0) {
        const remaining = ranked
          .map((r) => ({
            ...r,
            remDemand: r.demand - (grantedThisCategory.get(r.id) ?? 0),
          }))
          .filter((r) => r.remDemand > 0);
        const weightSum = remaining.reduce(
          (s, r) => s + r.weight * Math.sqrt(r.remDemand),
          0
        );
        const poolSnapshot = available;
        for (const r of remaining) {
          if (available <= 0) break;
          const share =
            weightSum > 0
              ? Math.floor((poolSnapshot * (r.weight * Math.sqrt(r.remDemand))) / weightSum)
              : 0;
          const give = Math.min(available, r.remDemand, share);
          grantedThisCategory.set(r.id, (grantedThisCategory.get(r.id) ?? 0) + give);
          available -= give;
        }
        // Remainder sweep
        for (const r of remaining) {
          if (available <= 0) break;
          const rem = r.demand - (grantedThisCategory.get(r.id) ?? 0);
          if (rem > 0) {
            const give = Math.min(available, rem);
            grantedThisCategory.set(r.id, (grantedThisCategory.get(r.id) ?? 0) + give);
            available -= give;
          }
        }
      }
    }

    for (const [areaId, granted] of grantedThisCategory.entries()) {
      simulatedAddedByArea.set(areaId, (simulatedAddedByArea.get(areaId) ?? 0) + granted);
    }
  }

  // Compute area-by-area outcomes and fairness indicators
  const areaResults: AreaSimulationResult[] = disasterAreas.map((area) => {
    const reqs = activeRequests.filter((r) => r.areaId === area.id);
    const totalDemand = reqs.reduce((s, r) => s + r.requestedQuantity, 0);
    const criticalDemand = reqs
      .filter((r) => r.urgency === 'Critical')
      .reduce((s, r) => s + r.requestedQuantity, 0);
    const baselineDelivered = reqs.reduce((s, r) => s + r.deliveredQuantity, 0);
    const simulatedAllocated = simulatedAddedByArea.get(area.id) ?? 0;
    const totalProjected = Math.min(totalDemand, baselineDelivered + simulatedAllocated);
    const projectedCoveragePct =
      totalDemand > 0 ? roundTo((totalProjected / totalDemand) * 100, 1) : 100;
    const remainingGap = Math.max(0, totalDemand - totalProjected);
    const prio = areaPriorities.get(area.id);

    return {
      areaId: area.id,
      areaName: area.name,
      priorityScore: prio?.score ?? 50,
      priorityCategory: prio?.category ?? 'Moderate',
      affectedPopulation: area.affectedPopulation,
      totalDemand,
      criticalDemand,
      baselineDelivered,
      simulatedAllocated,
      projectedCoveragePct,
      remainingGap,
    };
  });

  const areasWithDemand = areaResults.filter((a) => a.totalDemand > 0);
  const totalResourcesAvailable = Object.values(stockByCategory).reduce(
    (s, v) => s + Math.max(0, v),
    0
  );
  const totalResourcesAllocated = areaResults.reduce((s, a) => s + a.simulatedAllocated, 0);
  const totalDemand = areaResults.reduce((s, a) => s + a.totalDemand, 0);
  const totalBaselineDelivered = areaResults.reduce((s, a) => s + a.baselineDelivered, 0);
  const totalRemainingUnmetBeforeSim = Math.max(0, totalDemand - totalBaselineDelivered);
  const demandFulfillmentPct =
    totalRemainingUnmetBeforeSim > 0
      ? roundTo((totalResourcesAllocated / totalRemainingUnmetBeforeSim) * 100, 1)
      : 100;

  const criticalAreas = areaResults.filter((a) => a.priorityCategory === 'Critical');
  const criticalDemandRemaining = criticalAreas.reduce(
    (s, a) => s + Math.max(0, a.totalDemand - a.baselineDelivered),
    0
  );
  const criticalAllocated = criticalAreas.reduce((s, a) => s + a.simulatedAllocated, 0);
  const criticalDemandFulfillmentPct =
    criticalDemandRemaining > 0
      ? roundTo((criticalAllocated / criticalDemandRemaining) * 100, 1)
      : 100;

  const areasCovered = areasWithDemand.filter((a) => a.simulatedAllocated > 0).length;
  const lowestAreaCoveragePct =
    areasWithDemand.length > 0
      ? Math.min(...areasWithDemand.map((a) => a.projectedCoveragePct))
      : 100;
  const averageAreaCoveragePct =
    areasWithDemand.length > 0
      ? roundTo(
          areasWithDemand.reduce((s, a) => s + a.projectedCoveragePct, 0) /
            areasWithDemand.length,
          1
        )
      : 100;

  // Standard deviation / variance of coverage percentages across areas with demand
  const variance =
    areasWithDemand.length > 0
      ? roundTo(
          areasWithDemand.reduce(
            (s, a) => s + Math.pow(a.projectedCoveragePct - averageAreaCoveragePct, 2),
            0
          ) / areasWithDemand.length,
          1
        )
      : 0;

  const remainingShortage = areaResults.reduce((s, a) => s + a.remainingGap, 0);
  const remainingCriticalGap = criticalAreas.reduce((s, a) => s + a.remainingGap, 0);

  // Estimate people assisted proportionally to coverage gain per area
  const estimatedPeopleAssisted = areaResults.reduce((sum, a) => {
    if (a.totalDemand <= 0) return sum;
    const gainRatio = Math.min(1, a.simulatedAllocated / a.totalDemand);
    return sum + Math.round(a.affectedPopulation * gainRatio);
  }, 0);

  const meta: Record<AllocationStrategy, { label: string; description: string }> = {
    equal: {
      label: 'Equal Distribution',
      description:
        'Splits available inventory evenly across all areas with unmet demand, ignoring urgency differences.',
    },
    population: {
      label: 'Population-Based',
      description:
        'Allocates proportionally to affected headcount, which favors dense urban wards over isolated small communities.',
    },
    urgency: {
      label: 'Urgency-Based (Greedy)',
      description:
        'Fulfills top-scoring priority areas completely first, risking zero coverage for secondary high-need zones.',
    },
    fairrelief: {
      label: 'FAIRRELIEF Equity Strategy',
      description:
        'Establishes a minimum coverage floor for underserved critical/high zones before weighting remaining stock by priority and neglect.',
    },
  };

  return {
    strategy,
    label: meta[strategy].label,
    description: meta[strategy].description,
    totalResourcesAvailable,
    totalResourcesAllocated,
    totalDemand: totalRemainingUnmetBeforeSim,
    criticalDemand: criticalDemandRemaining,
    demandFulfillmentPct,
    criticalDemandFulfillmentPct,
    areasCovered,
    totalEligibleAreas: areasWithDemand.length,
    lowestAreaCoveragePct,
    averageAreaCoveragePct,
    coverageVariance: variance,
    remainingShortage,
    remainingCriticalGap,
    estimatedPeopleAssisted,
    areaResults: areaResults.sort((a, b) => b.priorityScore - a.priorityScore),
  };
}

/**
 * Evaluates relief gaps and neglected communities across active requests.
 * Categorizes each gap across 6 operational dimensions:
 * Resource Gap | Coverage Gap | Critical Need Gap | Delivery Gap | Delay Gap | Neglect Gap
 */
export function detectReliefGaps(
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME,
  resources: ResourceItem[] = []
): ReliefGapItem[] {
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const areaMap = new Map(disasterAreas.map((a) => [a.id, a]));
  const resourceMap = new Map(resources.map((r) => [r.id, r]));
  const priorityMap = new Map<string, PriorityResult>();

  for (const area of disasterAreas) {
    const areaReqs = requests.filter((r) => r.areaId === area.id);
    priorityMap.set(
      area.id,
      calculateAreaPriority(area, areaReqs, disasterAreas, settings, referenceTimeIso)
    );
  }

  // Category-level supply vs unallocated demand for Resource Gap detection
  const categoryDemandMap = new Map<ResourceCategory, number>();
  const categoryAvailMap = new Map<ResourceCategory, number>();
  if (resources.length > 0) {
    for (const res of resources) {
      categoryAvailMap.set(res.category, (categoryAvailMap.get(res.category) ?? 0) + res.quantityAvailable);
    }
    for (const r of requests) {
      if (r.disasterId !== disasterId || r.status === 'Rejected') continue;
      const unalloc = Math.max(0, r.requestedQuantity - r.allocatedQuantity);
      categoryDemandMap.set(r.category, (categoryDemandMap.get(r.category) ?? 0) + unalloc);
    }
  }

  const items: ReliefGapItem[] = [];

  for (const req of requests) {
    if (req.disasterId !== disasterId || req.status === 'Rejected') continue;
    const area = areaMap.get(req.areaId);
    if (!area) continue;

    const prio = priorityMap.get(area.id);
    const resItem = resourceMap.get(req.resourceId);
    const availableInventory = resItem ? resItem.quantityAvailable : 0;
    const remainingGap = Math.max(0, req.requestedQuantity - req.deliveredQuantity);
    const unallocatedNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
    const undeliveredAllocated = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
    const dispatchedQuantity = req.status === 'In Transit' ? undeliveredAllocated : 0;
    const coveragePct =
      req.requestedQuantity > 0
        ? roundTo((req.deliveredQuantity / req.requestedQuantity) * 100, 1)
        : 100;

    if (remainingGap <= 0) continue;

    const hoursSinceLastAid = hoursBetween(area.lastAssistanceAt, referenceTimeIso);
    const hoursPending = roundTo(hoursBetween(req.requestedAt, referenceTimeIso) ?? 0, 1);
    const reasons: string[] = [];
    const matchedCategories: GapCategory[] = [];

    const hasZeroAid = area.lastAssistanceAt === null;
    const isNeglected =
      hasZeroAid ||
      (hoursSinceLastAid !== null && hoursSinceLastAid >= settings.neglectAlertHoursThreshold);
    const isResourceConstrained =
      resources.length > 0 &&
      unallocatedNeed > 0 &&
      (availableInventory < unallocatedNeed ||
        (categoryDemandMap.get(req.category) ?? 0) > (categoryAvailMap.get(req.category) ?? 0));
    const hasDeliveryGap =
      undeliveredAllocated > 0 &&
      (req.status === 'Allocated' ||
        req.status === 'Partially Allocated' ||
        (req.status === 'In Transit' && hoursPending >= settings.pendingAlertHoursThreshold));
    const isDelayed =
      hoursPending >= settings.pendingAlertHoursThreshold && req.allocatedQuantity < req.requestedQuantity;
    const isCriticalNeed =
      (req.urgency === 'Critical' || (prio?.score ?? 0) >= settings.thresholds.criticalMin) &&
      coveragePct < 50;
    const isCoverageGap = coveragePct <= settings.lowCoverageThresholdPct || coveragePct < 65;

    if (hasZeroAid) {
      reasons.push('Area has received zero aid to date');
      matchedCategories.push('Neglect Gap');
    } else if (hoursSinceLastAid !== null && hoursSinceLastAid >= settings.neglectAlertHoursThreshold) {
      reasons.push(`No delivery for ${Math.round(hoursSinceLastAid)}h (>= ${settings.neglectAlertHoursThreshold}h threshold)`);
      matchedCategories.push('Neglect Gap');
    }

    if (isCriticalNeed) {
      reasons.push(`Critical need only ${coveragePct}% delivered`);
      matchedCategories.push('Critical Need Gap');
    }

    if (isResourceConstrained) {
      reasons.push(
        `Available stock (${availableInventory.toLocaleString()} ${req.unit}) is below remaining unallocated demand (${unallocatedNeed.toLocaleString()})`
      );
      matchedCategories.push('Resource Gap');
    }

    if (hasDeliveryGap) {
      reasons.push(
        req.status === 'In Transit'
          ? `${dispatchedQuantity.toLocaleString()} ${req.unit} in transit awaiting field confirmation`
          : `${undeliveredAllocated.toLocaleString()} ${req.unit} allocated but not yet dispatched`
      );
      matchedCategories.push('Delivery Gap');
    }

    if (isDelayed) {
      reasons.push(`Pending ${Math.round(hoursPending)}h (> ${settings.pendingAlertHoursThreshold}h SLA)`);
      matchedCategories.push('Delay Gap');
    }

    if (isCoverageGap) {
      if (reasons.length === 0 || coveragePct <= settings.lowCoverageThresholdPct) {
        reasons.push(`Delivery coverage at ${coveragePct}% (below target floor)`);
      }
      matchedCategories.push('Coverage Gap');
    }

    if (reasons.length === 0) {
      reasons.push(`${remainingGap.toLocaleString()} ${req.unit} still awaiting delivery`);
    }
    if (matchedCategories.length === 0) {
      matchedCategories.push('Coverage Gap');
    }

    const gapCategory = matchedCategories[0];
    const secondaryCategories = matchedCategories.slice(1);

    let gapSeverity: GapSeverity = 'Low';
    if (
      (req.urgency === 'Critical' && coveragePct < 40) ||
      area.lastAssistanceAt === null ||
      ((prio?.score ?? 0) >= settings.thresholds.criticalMin && coveragePct < 35)
    ) {
      gapSeverity = 'Critical';
    } else if (
      coveragePct < 50 ||
      hoursPending >= settings.pendingAlertHoursThreshold ||
      (prio?.score ?? 0) >= settings.thresholds.highMin ||
      isResourceConstrained
    ) {
      gapSeverity = 'High';
    } else if (coveragePct < 80) {
      gapSeverity = 'Moderate';
    }

    let recommendedAction = 'Allocate Resources';
    let targetPage: ReliefGapItem['targetPage'] = 'allocation';
    if (gapCategory === 'Resource Gap' && availableInventory === 0) {
      recommendedAction = 'Review Substitute Options';
      targetPage = 'alternatives';
    } else if (gapCategory === 'Delivery Gap' && unallocatedNeed === 0) {
      recommendedAction = req.status === 'In Transit' ? 'Confirm Field Delivery' : 'Dispatch Allocated Stock';
      targetPage = 'requests';
    } else if (gapCategory === 'Neglect Gap' && unallocatedNeed === 0 && undeliveredAllocated > 0) {
      recommendedAction = 'Expedite Undelivered Convoy';
      targetPage = 'requests';
    } else if (gapCategory === 'Resource Gap') {
      recommendedAction = 'Review Shortage & Allocate';
      targetPage = 'allocation';
    } else if (gapCategory === 'Delay Gap') {
      recommendedAction = 'Prioritize Overdue Request';
      targetPage = 'requests';
    } else if (isNeglected && unallocatedNeed > 0) {
      recommendedAction = 'Allocate Priority Floor Share';
      targetPage = 'allocation';
    }

    items.push({
      id: `GAP-${req.id}`,
      areaId: area.id,
      areaName: area.name,
      requestId: req.id,
      resourceId: req.resourceId,
      resourceName: req.resourceName,
      category: req.category,
      unit: req.unit,
      requestedQuantity: req.requestedQuantity,
      allocatedQuantity: req.allocatedQuantity,
      dispatchedQuantity,
      deliveredQuantity: req.deliveredQuantity,
      availableInventory,
      remainingGap,
      coveragePct,
      priorityScore: prio?.score ?? 50,
      priorityCategory: prio?.category ?? 'Moderate',
      lastAssistanceAt: area.lastAssistanceAt,
      hoursSinceLastAid: hoursSinceLastAid !== null ? roundTo(hoursSinceLastAid, 1) : null,
      hoursPending,
      gapCategory,
      secondaryCategories,
      gapSeverity,
      recommendedAction,
      targetPage,
      reasons,
    });
  }

  const severityOrder: Record<GapSeverity, number> = {
    Critical: 4,
    High: 3,
    Moderate: 2,
    Low: 1,
  };

  return items.sort(
    (a, b) =>
      severityOrder[b.gapSeverity] - severityOrder[a.gapSeverity] ||
      b.priorityScore - a.priorityScore ||
      a.coveragePct - b.coveragePct
  );
}

/**
 * Produces a deduplicated, severity-ranked Recommended Actions feed for the Operations Dashboard.
 */
export function computeRecommendedActions(
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  resources: ResourceItem[],
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): RecommendedActionItem[] {
  const actions: RecommendedActionItem[] = [];
  const seenKeys = new Set<string>();
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const areaMap = new Map(disasterAreas.map((a) => [a.id, a]));
  const gaps = detectReliefGaps(disasterId, areas, requests, settings, referenceTimeIso, resources);

  const pushUnique = (item: RecommendedActionItem) => {
    if (seenKeys.has(item.id)) return;
    seenKeys.add(item.id);
    actions.push(item);
  };

  // 1. Neglect & Zero-Aid Areas
  for (const area of disasterAreas) {
    const hrs = hoursBetween(area.lastAssistanceAt, referenceTimeIso);
    if (area.lastAssistanceAt === null) {
      pushUnique({
        id: `ACT-NOAID-${area.id}`,
        severity: 'Critical',
        categoryLabel: 'Neglect Gap',
        title: `Dispatch Initial Aid to ${area.name}`,
        description: `${area.affectedPopulation.toLocaleString()} affected residents have zero recorded deliveries (${area.isolationLevel} isolation).`,
        actionLabel: 'View Area',
        targetPage: 'areas',
        areaId: area.id,
        areaName: area.name,
      });
    } else if (hrs !== null && hrs >= settings.neglectAlertHoursThreshold) {
      pushUnique({
        id: `ACT-DELAY-AREA-${area.id}`,
        severity: 'High',
        categoryLabel: 'Assistance Delay',
        title: `Follow Up Delayed Relief (${Math.round(hrs)}h) — ${area.name}`,
        description: `Last confirmed delivery was ${Math.round(hrs)}h ago while severe shortages remain active.`,
        actionLabel: 'View Area',
        targetPage: 'areas',
        areaId: area.id,
        areaName: area.name,
      });
    }
  }

  // 2. Overdue Unallocated / Unreviewed Requests
  for (const gap of gaps) {
    const req = requests.find((r) => r.id === gap.requestId);
    if (!req) continue;
    const unalloc = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
    if (unalloc > 0 && (req.allocatedQuantity === 0 || gap.hoursPending >= settings.pendingAlertHoursThreshold)) {
      pushUnique({
        id: `ACT-ALLOC-${req.id}`,
        severity: gap.gapSeverity,
        categoryLabel: req.status === 'Pending' ? 'Awaiting Review' : 'Unallocated Need',
        title:
          req.status === 'Pending'
            ? `Review & Approve ${req.id} (${gap.areaName})`
            : `Allocate ${unalloc.toLocaleString()} ${req.unit} for ${gap.areaName}`,
        description: `${req.resourceName} pending ${Math.round(gap.hoursPending)}h · ${gap.reasons[0] ?? ''}`,
        actionLabel: req.status === 'Pending' ? 'View Request' : 'Allocate Resources',
        targetPage: req.status === 'Pending' ? 'requests' : 'allocation',
        areaId: gap.areaId,
        areaName: gap.areaName,
        requestId: req.id,
      });
    }
  }

  // 3. Allocated / In-Transit Shipments Awaiting Dispatch or Handover Confirmation
  for (const req of requests) {
    if (req.disasterId !== disasterId || req.status === 'Rejected' || req.status === 'Delivered') continue;
    const undelivered = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
    if (undelivered > 0) {
      const areaName = areaMap.get(req.areaId)?.name ?? req.areaId;
      pushUnique({
        id: `ACT-TRACK-${req.id}`,
        severity: req.status === 'In Transit' ? 'Moderate' : 'High',
        categoryLabel: req.status === 'In Transit' ? 'In Transit' : 'Ready for Dispatch',
        title:
          req.status === 'In Transit'
            ? `Confirm Delivery: ${req.id} (${areaName})`
            : `Dispatch Staged Stock: ${req.id} (${areaName})`,
        description: `${undelivered.toLocaleString()} ${req.unit} of ${req.resourceName} allocated and awaiting ${req.status === 'In Transit' ? 'field handover' : 'convoy departure'}.`,
        actionLabel: 'Track Delivery',
        targetPage: 'requests',
        areaId: req.areaId,
        areaName,
        requestId: req.id,
      });
    }
  }

  // 4. Critical & Low Stock Alerts / Category Supply Deficits
  const summaries = computeCategoryDemandAndSupply(disasterId, requests, resources);
  for (const cat of summaries) {
    const unalloc = Math.max(0, cat.requested - cat.allocated);
    if (unalloc > cat.available && unalloc > 0) {
      pushUnique({
        id: `ACT-DEFICIT-${cat.category}`,
        severity: cat.category === 'Water' || cat.category === 'Medical' ? 'Critical' : 'High',
        categoryLabel: 'Resource Shortage',
        title: `Resolve ${cat.category} Supply Deficit`,
        description: `${unalloc.toLocaleString()} unallocated units needed vs ${cat.available.toLocaleString()} available across depots.`,
        actionLabel: 'Review Shortage',
        targetPage: 'alternatives',
      });
    }
  }

  for (const res of resources) {
    const stockTier = classifyResourceStockStatus(res);
    if (stockTier !== 'Adequate') {
      pushUnique({
        id: `ACT-STOCK-${res.id}`,
        severity: stockTier === 'Out of Stock' || stockTier === 'Critical Stock' ? 'Critical' : 'Moderate',
        categoryLabel: stockTier,
        title: `${stockTier}: ${res.name}`,
        description: `${res.quantityAvailable.toLocaleString()} ${res.unit} remaining at ${res.warehouseName} (threshold ${res.lowStockThreshold}).`,
        actionLabel: 'Review Shortage',
        targetPage: 'inventory',
        resourceId: res.id,
      });
    }
  }

  const rank: Record<SeverityLevel, number> = {
    Critical: 4,
    High: 3,
    Moderate: 2,
    Low: 1,
  };

  return actions.sort((a, b) => rank[b.severity] - rank[a.severity]);
}

/**
 * Generates actionable operational alerts from live operational state.
 */
export function generateOperationalAlerts(
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  resources: ResourceItem[],
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const gaps = detectReliefGaps(disasterId, areas, requests, settings, referenceTimeIso);

  // 1. Areas with zero recorded assistance
  for (const area of disasterAreas) {
    if (area.lastAssistanceAt === null) {
      alerts.push({
        id: `ALERT-NOAID-${area.id}`,
        severity: 'Critical',
        title: `Zero Aid Delivered: ${area.name}`,
        description: `${area.affectedPopulation.toLocaleString()} affected residents have received no recorded deliveries (${area.isolationLevel} isolation).`,
        areaId: area.id,
        areaName: area.name,
        targetPage: 'gaps',
      });
    } else {
      const hrs = hoursBetween(area.lastAssistanceAt, referenceTimeIso);
      if (hrs !== null && hrs >= settings.neglectAlertHoursThreshold) {
        alerts.push({
          id: `ALERT-STALE-${area.id}`,
          severity: 'High',
          title: `Delayed Assistance (${Math.round(hrs)}h): ${area.name}`,
          description: `${area.name} has not received a confirmed delivery in ${Math.round(hrs)} hours despite ongoing critical shortages.`,
          areaId: area.id,
          areaName: area.name,
          targetPage: 'gaps',
        });
      }
    }
  }

  // 2. Supply-demand mismatches by category
  const summaries = computeCategoryDemandAndSupply(disasterId, requests, resources);
  for (const cat of summaries) {
    const unallocatedDemand = Math.max(0, cat.requested - cat.allocated);
    if (unallocatedDemand > cat.available && unallocatedDemand > 0) {
      alerts.push({
        id: `ALERT-MISMATCH-${cat.category}`,
        severity: cat.category === 'Water' || cat.category === 'Medical' ? 'Critical' : 'High',
        title: `${cat.category} Supply-Demand Deficit`,
        description: `${unallocatedDemand.toLocaleString()} unallocated units needed vs ${cat.available.toLocaleString()} available in inventory.`,
        targetPage: 'alternatives',
      });
    }
  }

  // 3. Low stock inventory alerts
  if (settings.enableLowStockAlerts) {
    for (const res of resources) {
      if (res.quantityAvailable <= res.lowStockThreshold) {
        alerts.push({
          id: `ALERT-STOCK-${res.id}`,
          severity: res.quantityAvailable === 0 ? 'Critical' : 'Moderate',
          title: `Low Stock: ${res.name}`,
          description: `${res.quantityAvailable.toLocaleString()} ${res.unit} remaining at ${res.warehouseName} (threshold ${res.lowStockThreshold}).`,
          resourceId: res.id,
          targetPage: 'inventory',
        });
      }
    }
  }

  // 4. Overdue pending requests
  const oldestPending = gaps.find(
    (g) => g.hoursPending >= settings.pendingAlertHoursThreshold && g.allocatedQuantity === 0
  );
  if (oldestPending) {
    alerts.push({
      id: `ALERT-PENDING-${oldestPending.requestId}`,
      severity: 'High',
      title: `Overdue Unallocated Request (${Math.round(oldestPending.hoursPending)}h)`,
      description: `${oldestPending.areaName} is still awaiting allocation for ${oldestPending.requestedQuantity.toLocaleString()} ${oldestPending.unit} of ${oldestPending.resourceName}.`,
      areaId: oldestPending.areaId,
      areaName: oldestPending.areaName,
      requestId: oldestPending.requestId,
      targetPage: 'allocation',
    });
  }

  const rank: Record<SeverityLevel, number> = {
    Critical: 4,
    High: 3,
    Moderate: 2,
    Low: 1,
  };

  return alerts.sort((a, b) => rank[b.severity] - rank[a.severity]);
}

export function validateInventoryDelta(
  currentAvailable: number,
  delta: number
): { valid: boolean; nextValue: number; error?: string } {
  const next = currentAvailable + delta;
  if (Number.isNaN(next)) {
    return { valid: false, nextValue: currentAvailable, error: 'Quantity must be a valid number.' };
  }
  if (next < 0) {
    return {
      valid: false,
      nextValue: currentAvailable,
      error: `Cannot reduce stock below 0 (available: ${currentAvailable}).`,
    };
  }
  return { valid: true, nextValue: Math.round(next) };
}

/**
 * Aggregates live Quick Stats metrics for OverviewPage:
 * - Active Disasters breakdown across all tracked disasters
 * - Pending Requests & fulfillment pipeline across active disaster requests
 * - Centralized Resource Utilization Rate across depot inventory
 */
export function computeQuickStats(
  disasters: Disaster[],
  scopedRequests: ReliefRequest[],
  resources: ResourceItem[]
): QuickStatsSummary {
  const totalDisasters = disasters.length;
  const activeDisasters = disasters.filter((d) => d.status === 'Active').length;
  const monitoringDisasters = disasters.filter((d) => d.status === 'Monitoring').length;
  const containedDisasters = disasters.filter((d) => d.status === 'Contained').length;
  const closedDisasters = disasters.filter((d) => d.status === 'Closed').length;
  const activeRatePct =
    totalDisasters > 0 ? roundTo((activeDisasters / totalDisasters) * 100, 1) : 0;

  const totalRequests = scopedRequests.length;
  const pendingReview = scopedRequests.filter(
    (r) => r.status === 'Pending' || r.status === 'Under Review'
  ).length;
  const approvedUnallocated = scopedRequests.filter((r) => r.status === 'Approved').length;
  const pendingTotal = pendingReview + approvedUnallocated;
  const partiallyAllocated = scopedRequests.filter(
    (r) => r.status === 'Partially Allocated'
  ).length;
  const inProgress = scopedRequests.filter(
    (r) => r.status === 'Allocated' || r.status === 'In Transit'
  ).length;
  const delivered = scopedRequests.filter((r) => r.status === 'Delivered').length;
  const rejected = scopedRequests.filter((r) => r.status === 'Rejected').length;
  const pendingSharePct =
    totalRequests > 0 ? roundTo((pendingTotal / totalRequests) * 100, 1) : 0;

  const nonRejected = scopedRequests.filter((r) => r.status !== 'Rejected');
  const totalRequestedUnits = nonRejected.reduce(
    (s, r) => s + Math.max(0, r.requestedQuantity),
    0
  );
  const totalDeliveredUnits = nonRejected.reduce(
    (s, r) => s + Math.max(0, r.deliveredQuantity),
    0
  );
  const fulfillmentPct =
    totalRequestedUnits > 0
      ? roundTo(clamp((totalDeliveredUnits / totalRequestedUnits) * 100), 1)
      : 100;

  const available = resources.reduce((s, r) => s + Math.max(0, r.quantityAvailable), 0);
  const allocated = resources.reduce((s, r) => s + Math.max(0, r.quantityAllocated), 0);
  const reserved = resources.reduce((s, r) => s + Math.max(0, r.quantityReserved), 0);
  const deliveredUnits = resources.reduce((s, r) => s + Math.max(0, r.quantityDelivered), 0);
  const activePool = available + allocated;
  const totalInventoryPool = available + allocated + reserved;
  const utilizationRatePct =
    activePool > 0 ? roundTo(clamp((allocated / activePool) * 100), 1) : 0;
  const committedSharePct =
    totalInventoryPool > 0
      ? roundTo(clamp(((allocated + reserved) / totalInventoryPool) * 100), 1)
      : 0;

  return {
    disasters: {
      total: totalDisasters,
      active: activeDisasters,
      monitoring: monitoringDisasters,
      contained: containedDisasters,
      closed: closedDisasters,
      activeRatePct,
    },
    requests: {
      total: totalRequests,
      pendingReview,
      approvedUnallocated,
      pendingTotal,
      partiallyAllocated,
      inProgress,
      delivered,
      rejected,
      pendingSharePct,
      fulfillmentPct,
    },
    utilization: {
      available,
      allocated,
      reserved,
      delivered: deliveredUnits,
      activePool,
      totalInventoryPool,
      utilizationRatePct,
      committedSharePct,
    },
  };
}

/**
 * Normalizes priority classification thresholds so monotonic ordering always holds:
 * 10 <= moderateMin < highMin < criticalMin <= 95
 */
export function normalizeSettingsThresholds(
  thresholds: PriorityThresholds,
  fallback: PriorityThresholds
): PriorityThresholds {
  const rawCrit = Number.isFinite(thresholds.criticalMin)
    ? Math.round(thresholds.criticalMin)
    : fallback.criticalMin;
  const rawHigh = Number.isFinite(thresholds.highMin)
    ? Math.round(thresholds.highMin)
    : fallback.highMin;
  const rawMod = Number.isFinite(thresholds.moderateMin)
    ? Math.round(thresholds.moderateMin)
    : fallback.moderateMin;

  const criticalMin = clamp(rawCrit, 50, 95);
  const highMin = clamp(rawHigh, 30, Math.min(85, criticalMin - 5));
  const moderateMin = clamp(rawMod, 10, Math.min(60, highMin - 5));

  return { criticalMin, highMin, moderateMin };
}

/**
 * Computes logistics supply corridors linking regional warehouses to affected areas
 * using active request resource origins (or nearest warehouse fallback for unmet/zero-aid zones).
 */
export function computeSupplyCorridors(
  areas: AffectedArea[],
  requests: ReliefRequest[],
  resources: ResourceItem[],
  warehouses: ResourceWarehouse[]
): SupplyCorridor[] {
  if (areas.length === 0 || warehouses.length === 0) return [];

  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));
  const resourceMap = new Map(resources.map((r) => [r.id, r]));
  const corridorBuckets = new Map<
    string,
    {
      warehouse: ResourceWarehouse;
      area: AffectedArea;
      allocatedUnits: number;
      pendingUnits: number;
      inTransitCount: number;
    }
  >();

  for (const area of areas) {
    const areaReqs = requests.filter(
      (r) => r.areaId === area.id && r.status !== 'Rejected' && r.status !== 'Delivered'
    );

    if (areaReqs.length === 0) continue;

    let linkedWarehouse = false;
    for (const req of areaReqs) {
      const res = resourceMap.get(req.resourceId);
      const wh = res ? warehouseMap.get(res.warehouseId) : undefined;
      if (!wh) continue;

      linkedWarehouse = true;
      const key = `${wh.id}->${area.id}`;
      const existing = corridorBuckets.get(key) ?? {
        warehouse: wh,
        area,
        allocatedUnits: 0,
        pendingUnits: 0,
        inTransitCount: 0,
      };
      const remainingAllocated = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
      const unallocated = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
      existing.allocatedUnits += remainingAllocated;
      existing.pendingUnits += unallocated;
      if (req.status === 'In Transit') {
        existing.inTransitCount += 1;
      }
      corridorBuckets.set(key, existing);
    }

    // Fallback to nearest warehouse on grid if requests have no mapped depot
    if (!linkedWarehouse) {
      const nearest = [...warehouses].sort((a, b) => {
        const distA = Math.hypot(a.coordinates.x - area.coordinates.x, a.coordinates.y - area.coordinates.y);
        const distB = Math.hypot(b.coordinates.x - area.coordinates.x, b.coordinates.y - area.coordinates.y);
        return distA - distB;
      })[0];
      if (nearest) {
        const key = `${nearest.id}->${area.id}`;
        corridorBuckets.set(key, {
          warehouse: nearest,
          area,
          allocatedUnits: 0,
          pendingUnits: areaReqs.reduce(
            (s, r) => s + Math.max(0, r.requestedQuantity - r.deliveredQuantity),
            0
          ),
          inTransitCount: 0,
        });
      }
    }
  }

  return Array.from(corridorBuckets.entries()).map(([key, bucket]) => {
    const distanceUnits = roundTo(
      Math.hypot(
        bucket.warehouse.coordinates.x - bucket.area.coordinates.x,
        bucket.warehouse.coordinates.y - bucket.area.coordinates.y
      ),
      1
    );
    const status: SupplyCorridor['status'] =
      bucket.inTransitCount > 0
        ? 'Active Transit'
        : bucket.allocatedUnits > 0
        ? 'Staged Allocation'
        : 'Projected Nearest';

    return {
      id: key,
      warehouseId: bucket.warehouse.id,
      warehouseName: bucket.warehouse.name,
      areaId: bucket.area.id,
      areaName: bucket.area.name,
      distanceUnits,
      allocatedUnits: bucket.allocatedUnits,
      pendingUnits: bucket.pendingUnits,
      inTransitCount: bucket.inTransitCount,
      status,
    };
  });
}

/**
 * Computes population density (people per sq km) for an affected area.
 * Falls back to a positive bounded footprint heuristic if areaSqKm is missing or invalid.
 */
export function computePopulationDensityPerSqKm(area: AffectedArea): number {
  const safePopulation = Number.isFinite(area.population) && area.population > 0 ? area.population : 0;
  if (safePopulation <= 0) return 0;

  const hasValidSqKm = Number.isFinite(area.areaSqKm) && (area.areaSqKm ?? 0) > 0;
  const effectiveSqKm = hasValidSqKm
    ? (area.areaSqKm as number)
    : Math.max(1.5, Math.min(25, Math.sqrt(safePopulation) * 0.08));

  return roundTo(safePopulation / effectiveSqKm, 0);
}

function getCategoryShortageForRequest(area: AffectedArea, category: ResourceCategory): number {
  switch (category) {
    case 'Water':
      return clamp(area.waterShortage);
    case 'Food':
      return clamp(area.foodShortage);
    case 'Medical':
      return clamp(area.medicalUrgency);
    case 'Shelter':
      return clamp(area.shelterShortage);
    case 'Hygiene':
      return clamp(area.waterShortage * 0.7 + area.medicalUrgency * 0.3);
    case 'Clothing':
      return clamp(area.shelterShortage * 0.65 + area.vulnerabilityScore * 0.35);
    case 'Rescue':
      return clamp(area.accessibilityDifficulty * 0.55 + area.severityScore * 0.45);
    default:
      return clamp(
        Math.max(area.waterShortage, area.foodShortage, area.medicalUrgency, area.shelterShortage)
      );
  }
}

/**
 * Computes an explainable predictive urgency score (0-100) and +24h risk forecast
 * for an individual relief request using real-time area/disaster severity, population density,
 * category-matched shortage, wait trajectory, and access friction.
 */
export function calculatePredictiveRequestUrgency(
  req: ReliefRequest,
  area: AffectedArea | undefined,
  allDisasterAreas: AffectedArea[],
  disaster: Disaster | undefined,
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): PredictiveRequestUrgency {
  const safeArea: AffectedArea = area ?? {
    id: req.areaId,
    disasterId: req.disasterId,
    name: req.areaId,
    sectorCode: 'SEC',
    coordinates: { lat: 0, lng: 0, x: 50, y: 50 },
    population: 1000,
    affectedPopulation: 500,
    areaSqKm: 5,
    severity: req.urgency,
    severityScore: severityToNumeric(req.urgency),
    vulnerabilityScore: 50,
    accessibilityDifficulty: 40,
    isolationLevel: 'Moderate',
    medicalUrgency: 50,
    waterShortage: 50,
    foodShortage: 50,
    shelterShortage: 50,
    otherRequirementsNote: '',
    lastAssistanceAt: null,
    notes: '',
  };

  const areaSeverity = clamp(safeArea.severityScore || severityToNumeric(safeArea.severity));
  const disasterSeverity = disaster ? severityToNumeric(disaster.severity) : areaSeverity;
  const declaredNumeric = severityToNumeric(req.urgency);
  const realTimeSeverity = roundTo(
    clamp(areaSeverity * 0.7 + disasterSeverity * 0.15 + declaredNumeric * 0.15),
    1
  );

  // Population density factor (log-scaled against active disaster peak density + affected share)
  const densityPerSqKm = computePopulationDensityPerSqKm(safeArea);
  const peerDensities = allDisasterAreas.map((a) => computePopulationDensityPerSqKm(a));
  const maxDensity = Math.max(densityPerSqKm, 1500, ...peerDensities);
  const logDensityScore =
    maxDensity > 0
      ? clamp((Math.log10(densityPerSqKm + 1) / Math.log10(maxDensity + 1)) * 100)
      : 0;
  const affectedRatioPct =
    safeArea.population > 0
      ? roundTo(clamp((safeArea.affectedPopulation / safeArea.population) * 100), 1)
      : 50;
  const populationDensity = roundTo(clamp(logDensityScore * 0.7 + affectedRatioPct * 0.3), 1);

  // Category-specific shortage + remaining unmet demand ratio
  const unmetQuantity = Math.max(0, req.requestedQuantity - req.deliveredQuantity);
  const unallocatedQuantity = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
  const unmetRatioPct =
    req.requestedQuantity > 0 ? clamp((unmetQuantity / req.requestedQuantity) * 100) : 0;
  const directCatShortage = getCategoryShortageForRequest(safeArea, req.category);
  const categoryShortage = roundTo(
    clamp(directCatShortage * 0.65 + unmetRatioPct * 0.35),
    1
  );

  // Wait trajectory: hours pending vs alert threshold, neglect delay, zero-allocation risk
  const hoursPendingRaw = hoursBetween(req.requestedAt, referenceTimeIso);
  const hoursPending = roundTo(hoursPendingRaw ?? 0, 1);
  const pendingSlaHours = Math.max(4, settings.pendingAlertHoursThreshold || 24);
  const pendingPressure = clamp((hoursPending / (pendingSlaHours * 1.5)) * 100);
  const hoursSinceAid = hoursBetween(safeArea.lastAssistanceAt, referenceTimeIso);
  const aidDelayPressure =
    hoursSinceAid === null ? 100 : clamp((hoursSinceAid / 48) * 100);
  const zeroAllocationBoost = req.allocatedQuantity === 0 ? 15 : 0;
  const waitTrajectory = roundTo(
    clamp(pendingPressure * 0.55 + aidDelayPressure * 0.3 + zeroAllocationBoost),
    1
  );

  // Access friction
  const accessFriction = roundTo(clamp(safeArea.accessibilityDifficulty), 1);

  const score = roundTo(
    clamp(
      realTimeSeverity * 0.32 +
        populationDensity * 0.24 +
        categoryShortage * 0.2 +
        waitTrajectory * 0.16 +
        accessFriction * 0.08
    ),
    1
  );

  // Deterministic +24h forward risk escalation model
  const unallocatedFraction =
    req.requestedQuantity > 0 ? unallocatedQuantity / req.requestedQuantity : 0;
  const growthPressure =
    unallocatedFraction * 8.5 +
    (populationDensity / 100) * 4.5 +
    (directCatShortage / 100) * 4.0 +
    (safeArea.lastAssistanceAt === null ? 3.5 : 0);
  const projectedScore24h = roundTo(clamp(score + growthPressure, score, 100), 1);
  const escalationDelta24h = roundTo(Math.max(0, projectedScore24h - score), 1);

  const predictedUrgency = classifyPriority(score, settings.thresholds);
  const urgencyRank: Record<SeverityLevel, number> = {
    Critical: 4,
    High: 3,
    Moderate: 2,
    Low: 1,
  };
  const urgencyMismatch = urgencyRank[predictedUrgency] > urgencyRank[req.urgency];

  const recommendedDispatchWindow: PredictiveDispatchWindow =
    score >= settings.thresholds.criticalMin
      ? 'Immediate (< 4h)'
      : score >= Math.max(settings.thresholds.highMin + 5, 65)
      ? 'Priority (< 12h)'
      : score >= settings.thresholds.moderateMin + 5
      ? 'Scheduled (< 24h)'
      : 'Standard (24h+)';

  const drivers: string[] = [];
  drivers.push(`real-time severity ${Math.round(realTimeSeverity)}/100`);
  drivers.push(
    `pop density ${densityPerSqKm.toLocaleString()}/km² (${affectedRatioPct}% affected)`
  );
  if (categoryShortage >= 70) {
    drivers.push(`acute ${req.category.toLowerCase()} deficit (${Math.round(categoryShortage)}/100)`);
  }
  if (req.allocatedQuantity === 0) {
    drivers.push(`0 allocated after ${Math.round(hoursPending)}h pending`);
  } else if (hoursPending >= settings.pendingAlertHoursThreshold) {
    drivers.push(`pending ${Math.round(hoursPending)}h`);
  }
  if (accessFriction >= 70) {
    drivers.push(`${safeArea.isolationLevel.toLowerCase()} access friction`);
  }

  const rationale = `${safeArea.name} (${req.id}) scores ${score}/100 (${predictedUrgency}, +${escalationDelta24h} in 24h) driven by ${drivers.join(', ')}.`;

  return {
    requestId: req.id,
    areaId: safeArea.id,
    areaName: safeArea.name,
    disasterId: req.disasterId,
    score,
    predictedUrgency,
    declaredUrgency: req.urgency,
    urgencyMismatch,
    projectedScore24h,
    escalationDelta24h,
    densityPerSqKm,
    affectedRatioPct,
    hoursPending,
    unallocatedQuantity,
    unmetQuantity,
    recommendedDispatchWindow,
    factors: {
      realTimeSeverity,
      populationDensity,
      categoryShortage,
      waitTrajectory,
      accessFriction,
    },
    rationale,
  };
}

/**
 * Scores and ranks pending/unmet requests for an active disaster using real-time severity
 * and population density data. Excludes Rejected and Delivered requests.
 */
export function scorePendingRequests(
  disasterId: string,
  areas: AffectedArea[],
  requests: ReliefRequest[],
  disaster: Disaster | undefined,
  settings: AppSettings,
  referenceTimeIso = DEMO_REFERENCE_TIME
): PredictiveRequestUrgency[] {
  const disasterAreas = areas.filter((a) => a.disasterId === disasterId);
  const areaMap = new Map(disasterAreas.map((a) => [a.id, a]));

  return requests
    .filter(
      (r) =>
        r.disasterId === disasterId &&
        r.status !== 'Rejected' &&
        r.status !== 'Delivered' &&
        Math.max(0, r.requestedQuantity - r.deliveredQuantity) > 0
    )
    .map((req) =>
      calculatePredictiveRequestUrgency(
        req,
        areaMap.get(req.areaId),
        disasterAreas,
        disaster,
        settings,
        referenceTimeIso
      )
    )
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.projectedScore24h - a.projectedScore24h ||
        b.hoursPending - a.hoursPending
    );
}

