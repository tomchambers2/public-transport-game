export interface GridPosition {
  x: number;
  y: number;
}

export enum VehicleType {
  STANDARD_BUS = 'standard_bus',
  METROBUS = 'metrobus',
  TRAM = 'tram',
  FERRY = 'ferry',
}

export interface VehicleConfig {
  type: VehicleType;
  name: string;
  capacity: number;
  speed: number; // tiles per tick
  cost: number; // purchase cost
  runningCost: number; // cost per week
  color: number;
  unlockCondition?: string;
}

export const VEHICLE_CONFIGS: Record<VehicleType, VehicleConfig> = {
  [VehicleType.STANDARD_BUS]: {
    type: VehicleType.STANDARD_BUS,
    name: 'Standard Bus',
    capacity: 60,
    speed: 2,
    cost: 50000,
    runningCost: 2000,
    color: 0xcc3333,
  },
  [VehicleType.METROBUS]: {
    type: VehicleType.METROBUS,
    name: 'MetroBus',
    capacity: 80,
    speed: 3,
    cost: 120000,
    runningCost: 3500,
    color: 0x3366cc,
    unlockCondition: 'month >= 6',
  },
  [VehicleType.TRAM]: {
    type: VehicleType.TRAM,
    name: 'Tram',
    capacity: 200,
    speed: 4,
    cost: 500000,
    runningCost: 5000,
    color: 0x33cc66,
    unlockCondition: 'weca_approval >= 60 && money >= 1000000',
  },
  [VehicleType.FERRY]: {
    type: VehicleType.FERRY,
    name: 'River Ferry',
    capacity: 100,
    speed: 2,
    cost: 200000,
    runningCost: 4000,
    color: 0x33aacc,
    unlockCondition: 'month >= 12',
  },
};

export interface StopData {
  id: string;
  name: string;
  position: GridPosition;
  routeIds: string[];
  passengersWaiting: number;
}

export interface RouteData {
  id: string;
  name: string;
  color: number;
  stops: string[]; // stop IDs in order
  path: GridPosition[]; // full path between stops
  vehicleIds: string[];
  frequency: number; // minutes between services
  ridership: number; // passengers per week
}

export interface VehicleData {
  id: string;
  type: VehicleType;
  routeId: string;
  currentStopIndex: number;
  progress: number; // 0-1 between current and next stop
  passengers: number;
  direction: 1 | -1; // 1 = forward, -1 = backward along route
}

export interface GameState {
  money: number;
  week: number;
  month: number;
  year: number;
  speed: number; // 0 = paused, 1-4
  stops: Map<string, StopData>;
  routes: Map<string, RouteData>;
  vehicles: Map<string, VehicleData>;
  approvals: {
    bristolCouncil: number;
    weca: number;
    northSomerset: number;
  };
  stats: {
    totalPassengers: number;
    totalRevenue: number;
    co2Saved: number;
  };
  unlockedVehicles: VehicleType[];
  activeEvents: string[];
}
