export type PageId =
  | 'overview'
  | 'disasters'
  | 'areas'
  | 'requests'
  | 'inventory'
  | 'allocation'
  | 'gaps'
  | 'simulator'
  | 'alternatives'
  | 'map'
  | 'analytics'
  | 'assistant'
  | 'settings'
  | 'profile'
  | 'users';

export type UserRole = 'ADMINISTRATOR' | 'COORDINATOR' | 'VIEWER';

export type AccountStatus = 'Active' | 'Suspended';

export type AppAccessMode =
  | 'landing'
  | 'signin'
  | 'signup'
  | 'forgot-password'
  | 'demo'
  | 'authenticated';

export interface AuthenticatedUserProfile {
  uid: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  organization: string;
  role: UserRole;
  accountStatus: AccountStatus;
  providerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export type DisasterType =
  | 'Flood'
  | 'Earthquake'
  | 'Cyclone'
  | 'Landslide'
  | 'Fire'
  | 'Other';

export type DisasterStatus = 'Active' | 'Monitoring' | 'Contained' | 'Closed';

export type SeverityLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export type ResourceCategory =
  | 'Food'
  | 'Water'
  | 'Medical'
  | 'Shelter'
  | 'Clothing'
  | 'Hygiene'
  | 'Rescue'
  | 'Other';

export type RequestStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Partially Allocated'
  | 'Allocated'
  | 'In Transit'
  | 'Delivered'
  | 'Rejected';

export type PriorityCategory = 'Critical' | 'High' | 'Moderate' | 'Low';

export type AllocationStrategy = 'equal' | 'population' | 'urgency' | 'fairrelief';

export type GapSeverity = 'Critical' | 'High' | 'Moderate' | 'Low';

export interface Coordinates {
  lat: number;
  lng: number;
  x: number; // Normalized 0-100 tactical grid X for demo map
  y: number; // Normalized 0-100 tactical grid Y for demo map
}

export interface Disaster {
  id: string;
  name: string;
  type: DisasterType;
  location: string;
  description: string;
  startedAt: string;
  severity: SeverityLevel;
  status: DisasterStatus;
  coordinates: Coordinates;
}

export interface AffectedArea {
  id: string;
  disasterId: string;
  name: string;
  sectorCode: string;
  coordinates: Coordinates;
  population: number;
  affectedPopulation: number;
  areaSqKm?: number;
  severity: SeverityLevel;
  severityScore: number; // 0-100
  vulnerabilityScore: number; // 0-100 (elderly, infants, chronic illness, shelter exposure)
  accessibilityDifficulty: number; // 0-100 (higher = harder to reach)
  isolationLevel: 'Severe' | 'High' | 'Moderate' | 'Low';
  medicalUrgency: number; // 0-100
  waterShortage: number; // 0-100
  foodShortage: number; // 0-100
  shelterShortage: number; // 0-100
  otherRequirementsNote: string;
  lastAssistanceAt: string | null;
  notes: string;
}

export interface ReliefRequest {
  id: string;
  disasterId: string;
  areaId: string;
  resourceId: string;
  category: ResourceCategory;
  resourceName: string;
  requestedQuantity: number;
  approvedQuantity: number;
  allocatedQuantity: number;
  deliveredQuantity: number;
  unit: string;
  requestedAt: string;
  urgency: SeverityLevel;
  description: string;
  status: RequestStatus;
}

export interface ResourceWarehouse {
  id: string;
  name: string;
  region: string;
  coordinates: Coordinates;
  capacityStatus: 'Nominal' | 'High Utilization' | 'Near Capacity';
}

export interface ResourceItem {
  id: string;
  name: string;
  category: ResourceCategory;
  quantityAvailable: number;
  quantityReserved: number;
  quantityAllocated: number;
  quantityDelivered: number;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  lastUpdated: string;
  expiryDate: string | null;
  condition: 'Serviceable' | 'Inspected' | 'Cold-Chain' | 'Field-Ready';
  lowStockThreshold: number;
}

export interface AllocationRecord {
  id: string;
  disasterId: string;
  areaId: string;
  requestId: string;
  resourceId: string;
  resourceName: string;
  category: ResourceCategory;
  quantity: number;
  unit: string;
  strategyUsed: AllocationStrategy | 'Manual';
  priorityScoreAtAllocation: number;
  reason: string;
  allocatedAt: string;
  allocatedBy: string;
}

export interface DeliveryRecord {
  id: string;
  disasterId: string;
  areaId: string;
  requestId: string;
  resourceId: string;
  resourceName: string;
  quantity: number;
  unit: string;
  deliveredAt: string;
  confirmedBy: string;
  notes: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: string;
  disasterId?: string;
  areaId?: string;
  areaName?: string;
  resourceName?: string;
  description: string;
  actor: string;
  category: 'request' | 'allocation' | 'delivery' | 'inventory' | 'disaster' | 'area' | 'system';
}

export interface AlternativeMapping {
  id: string;
  requestedResourceName: string;
  requestedCategory: ResourceCategory;
  alternativeResourceId: string | null;
  alternativeResourceName: string;
  alternativeCategory: ResourceCategory;
  conversionNote: string;
  reason: string;
  compatibilityLevel: 'Direct Substitute' | 'Conditional Substitute' | 'Emergency Interim';
  approvalRequirement: string;
  status: 'Suggested' | 'Approved' | 'Rejected';
}

export interface PriorityThresholds {
  criticalMin: number;
  highMin: number;
  moderateMin: number;
}

export interface PriorityWeights {
  severity: number;
  shortage: number;
  medicalUrgency: number;
  populationImpact: number;
  vulnerability: number;
  accessibility: number;
  assistanceDelay: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  demoMode: boolean;
  defaultStrategy: AllocationStrategy;
  pendingAlertHoursThreshold: number;
  neglectAlertHoursThreshold: number;
  lowCoverageThresholdPct: number;
  thresholds: PriorityThresholds;
  weights: PriorityWeights;
  enableHighPriorityAlerts: boolean;
  enableLowStockAlerts: boolean;
}

export interface PriorityFactorBreakdown {
  severity: number;
  shortage: number;
  medicalUrgency: number;
  populationImpact: number;
  vulnerability: number;
  accessibilityDifficulty: number;
  assistanceDelay: number;
}

export interface PriorityResult {
  areaId: string;
  score: number;
  category: PriorityCategory;
  factors: PriorityFactorBreakdown;
  explanation: string;
  mostCriticalShortage: string;
}

export interface AllocationRecommendation {
  key: string;
  requestId: string;
  areaId: string;
  areaName: string;
  resourceId: string;
  resourceName: string;
  category: ResourceCategory;
  unit: string;
  requestedQuantity: number;
  unmetQuantity: number;
  availableInventory: number;
  recommendedQuantity: number;
  adjustedQuantity: number;
  excluded: boolean;
  priorityScore: number;
  priorityCategory: PriorityCategory;
  urgency: SeverityLevel;
  reason: string;
}

export interface AreaSimulationResult {
  areaId: string;
  areaName: string;
  priorityScore: number;
  priorityCategory: PriorityCategory;
  affectedPopulation: number;
  totalDemand: number;
  criticalDemand: number;
  baselineDelivered: number;
  simulatedAllocated: number;
  projectedCoveragePct: number;
  remainingGap: number;
}

export interface StrategySimulationResult {
  strategy: AllocationStrategy;
  label: string;
  description: string;
  totalResourcesAvailable: number;
  totalResourcesAllocated: number;
  totalDemand: number;
  criticalDemand: number;
  demandFulfillmentPct: number;
  criticalDemandFulfillmentPct: number;
  areasCovered: number;
  totalEligibleAreas: number;
  lowestAreaCoveragePct: number;
  averageAreaCoveragePct: number;
  coverageVariance: number;
  remainingShortage: number;
  remainingCriticalGap: number;
  estimatedPeopleAssisted: number;
  areaResults: AreaSimulationResult[];
}

export type GapCategory =
  | 'Resource Gap'
  | 'Coverage Gap'
  | 'Critical Need Gap'
  | 'Delivery Gap'
  | 'Delay Gap'
  | 'Neglect Gap';

export type ResourceStockStatus =
  | 'Adequate'
  | 'Low Stock'
  | 'Critical Stock'
  | 'Out of Stock';

export interface ReliefGapItem {
  id: string;
  areaId: string;
  areaName: string;
  requestId?: string;
  resourceId?: string;
  resourceName: string;
  category: ResourceCategory;
  unit: string;
  requestedQuantity: number;
  allocatedQuantity: number;
  dispatchedQuantity: number;
  deliveredQuantity: number;
  availableInventory: number;
  remainingGap: number;
  coveragePct: number;
  priorityScore: number;
  priorityCategory: PriorityCategory;
  lastAssistanceAt: string | null;
  hoursSinceLastAid: number | null;
  hoursPending: number;
  gapCategory: GapCategory;
  secondaryCategories: GapCategory[];
  gapSeverity: GapSeverity;
  recommendedAction: string;
  targetPage: PageId;
  reasons: string[];
}

export interface OperationalAlert {
  id: string;
  severity: SeverityLevel;
  title: string;
  description: string;
  areaId?: string;
  areaName?: string;
  resourceId?: string;
  requestId?: string;
  targetPage: PageId;
}

export type RecommendedActionType =
  | 'View Area'
  | 'View Request'
  | 'Allocate Resources'
  | 'Review Shortage'
  | 'Track Delivery';

export interface RecommendedActionItem {
  id: string;
  severity: SeverityLevel;
  categoryLabel: string;
  title: string;
  description: string;
  actionLabel: RecommendedActionType;
  targetPage: PageId;
  areaId?: string;
  areaName?: string;
  requestId?: string;
  resourceId?: string;
}

export interface SavedScenario {
  id: string;
  name: string;
  disasterId: string;
  strategy: AllocationStrategy;
  stockMultipliers: Record<ResourceCategory, number>;
  savedAt: string;
  summary: {
    demandFulfillmentPct: number;
    lowestAreaCoveragePct: number;
    remainingCriticalGap: number;
    areasCovered: number;
  };
}

export interface CategorySummary {
  category: ResourceCategory;
  requested: number;
  allocated: number;
  delivered: number;
  unmet: number;
  available: number;
  reserved: number;
}

export interface QuickStatsSummary {
  disasters: {
    total: number;
    active: number;
    monitoring: number;
    contained: number;
    closed: number;
    activeRatePct: number;
  };
  requests: {
    total: number;
    pendingReview: number;
    approvedUnallocated: number;
    pendingTotal: number;
    partiallyAllocated: number;
    inProgress: number;
    delivered: number;
    rejected: number;
    pendingSharePct: number;
    fulfillmentPct: number;
  };
  utilization: {
    available: number;
    allocated: number;
    reserved: number;
    delivered: number;
    activePool: number;
    totalInventoryPool: number;
    utilizationRatePct: number;
    committedSharePct: number;
  };
}

export interface SupplyCorridor {
  id: string;
  warehouseId: string;
  warehouseName: string;
  areaId: string;
  areaName: string;
  distanceUnits: number;
  allocatedUnits: number;
  pendingUnits: number;
  inTransitCount: number;
  status: 'Active Transit' | 'Staged Allocation' | 'Projected Nearest';
}

export type PredictiveDispatchWindow =
  | 'Immediate (< 4h)'
  | 'Priority (< 12h)'
  | 'Scheduled (< 24h)'
  | 'Standard (24h+)';

export interface PredictiveRequestFactors {
  realTimeSeverity: number;
  populationDensity: number;
  categoryShortage: number;
  waitTrajectory: number;
  accessFriction: number;
}

export interface PredictiveRequestUrgency {
  requestId: string;
  areaId: string;
  areaName: string;
  disasterId: string;
  score: number; // 0-100 composite predictive urgency score
  predictedUrgency: PriorityCategory;
  declaredUrgency: SeverityLevel;
  urgencyMismatch: boolean; // True when predictedUrgency outranks declaredUrgency
  projectedScore24h: number; // Forecast score if unaddressed over next 24h
  escalationDelta24h: number;
  densityPerSqKm: number;
  affectedRatioPct: number;
  hoursPending: number;
  unallocatedQuantity: number;
  unmetQuantity: number;
  recommendedDispatchWindow: PredictiveDispatchWindow;
  factors: PredictiveRequestFactors;
  rationale: string;
}


