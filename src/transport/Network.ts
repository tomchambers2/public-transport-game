import { GameState, StopData, RouteData, VehicleData, VehicleType, GridPosition, VEHICLE_CONFIGS } from './types';

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}_${nextId++}`;
}

export function createInitialGameState(): GameState {
  return {
    money: 500000,
    week: 1,
    month: 1,
    year: 2024,
    speed: 1,
    stops: new Map(),
    routes: new Map(),
    vehicles: new Map(),
    approvals: {
      bristolCouncil: 45,
      weca: 50,
      northSomerset: 30,
    },
    stats: {
      totalPassengers: 0,
      totalRevenue: 0,
      co2Saved: 0,
    },
    unlockedVehicles: [VehicleType.STANDARD_BUS, VehicleType.METROBUS],
    activeEvents: [],
  };
}

export function addStop(state: GameState, position: GridPosition, name: string): StopData | null {
  if (state.money < 5000) return null; // Stop costs £5000

  const stop: StopData = {
    id: genId('stop'),
    name,
    position,
    routeIds: [],
    passengersWaiting: 0,
  };

  state.stops.set(stop.id, stop);
  state.money -= 5000;
  return stop;
}

export function removeStop(state: GameState, stopId: string): boolean {
  const stop = state.stops.get(stopId);
  if (!stop) return false;

  // Remove from all routes
  for (const routeId of stop.routeIds) {
    const route = state.routes.get(routeId);
    if (route) {
      route.stops = route.stops.filter(s => s !== stopId);
      if (route.stops.length < 2) {
        removeRoute(state, routeId);
      }
    }
  }

  state.stops.delete(stopId);
  return true;
}

const ROUTE_COLORS = [
  0xcc3333, 0x3366cc, 0x33cc66, 0xcccc33, 0xcc33cc,
  0x33cccc, 0xff6633, 0x6633ff, 0x33ff66, 0xff3366,
];
let routeColorIndex = 0;

export function createRoute(
  state: GameState,
  stopIds: string[],
  name: string,
  path: GridPosition[]
): RouteData | null {
  if (stopIds.length < 2) return null;

  // Verify all stops exist
  for (const id of stopIds) {
    if (!state.stops.has(id)) return null;
  }

  const route: RouteData = {
    id: genId('route'),
    name,
    color: ROUTE_COLORS[routeColorIndex++ % ROUTE_COLORS.length],
    stops: stopIds,
    path,
    vehicleIds: [],
    frequency: 20, // Default 20 min frequency
    ridership: 0,
  };

  state.routes.set(route.id, route);

  // Update stops
  for (const stopId of stopIds) {
    const stop = state.stops.get(stopId)!;
    stop.routeIds.push(route.id);
  }

  return route;
}

export function removeRoute(state: GameState, routeId: string): boolean {
  const route = state.routes.get(routeId);
  if (!route) return false;

  // Remove vehicles
  for (const vId of route.vehicleIds) {
    state.vehicles.delete(vId);
  }

  // Remove route from stops
  for (const stopId of route.stops) {
    const stop = state.stops.get(stopId);
    if (stop) {
      stop.routeIds = stop.routeIds.filter(r => r !== routeId);
    }
  }

  state.routes.delete(routeId);
  return true;
}

export function assignVehicle(
  state: GameState,
  routeId: string,
  vehicleType: VehicleType
): VehicleData | null {
  const route = state.routes.get(routeId);
  if (!route) return null;

  const config = VEHICLE_CONFIGS[vehicleType];
  if (state.money < config.cost) return null;
  if (!state.unlockedVehicles.includes(vehicleType)) return null;

  const vehicle: VehicleData = {
    id: genId('vehicle'),
    type: vehicleType,
    routeId,
    currentStopIndex: 0,
    progress: 0,
    passengers: 0,
    direction: 1,
  };

  state.vehicles.set(vehicle.id, vehicle);
  route.vehicleIds.push(vehicle.id);
  state.money -= config.cost;

  return vehicle;
}

export function getNetworkCoverage(
  state: GameState,
  mapWidth: number,
  mapHeight: number,
  tileData: number[][]
): number {
  const WALK_DISTANCE = 3; // tiles
  const covered = new Set<string>();
  const totalResidential = new Set<string>();

  // Count residential tiles and check coverage
  for (let y = 0; y < mapHeight; y++) {
    for (let x = 0; x < mapWidth; x++) {
      if (tileData[y][x] === 5) { // RESIDENTIAL
        totalResidential.add(`${x},${y}`);
      }
    }
  }

  // Mark tiles near stops as covered
  for (const stop of state.stops.values()) {
    for (let dy = -WALK_DISTANCE; dy <= WALK_DISTANCE; dy++) {
      for (let dx = -WALK_DISTANCE; dx <= WALK_DISTANCE; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= WALK_DISTANCE) {
          const key = `${stop.position.x + dx},${stop.position.y + dy}`;
          if (totalResidential.has(key)) {
            covered.add(key);
          }
        }
      }
    }
  }

  return totalResidential.size > 0 ? covered.size / totalResidential.size : 0;
}

export function tickGameState(state: GameState): {
  revenue: number;
  costs: number;
  passengers: number;
} {
  let revenue = 0;
  let costs = 0;
  let passengers = 0;

  // Move vehicles
  for (const vehicle of state.vehicles.values()) {
    const route = state.routes.get(vehicle.routeId);
    if (!route || route.stops.length < 2) continue;

    const config = VEHICLE_CONFIGS[vehicle.type];
    costs += config.runningCost;

    // Move vehicle along route
    vehicle.progress += config.speed * 0.1;

    if (vehicle.progress >= 1) {
      vehicle.progress = 0;

      // Drop off passengers
      const farePerPassenger = 2.5;
      revenue += vehicle.passengers * farePerPassenger;
      passengers += vehicle.passengers;
      vehicle.passengers = 0;

      // Move to next stop
      vehicle.currentStopIndex += vehicle.direction;

      // Reverse at ends
      if (vehicle.currentStopIndex >= route.stops.length - 1) {
        vehicle.direction = -1;
      } else if (vehicle.currentStopIndex <= 0) {
        vehicle.direction = 1;
      }

      // Pick up passengers at current stop
      const stopId = route.stops[vehicle.currentStopIndex];
      const stop = state.stops.get(stopId);
      if (stop && stop.passengersWaiting > 0) {
        const boarding = Math.min(stop.passengersWaiting, config.capacity - vehicle.passengers);
        vehicle.passengers += boarding;
        stop.passengersWaiting -= boarding;
      }
    }
  }

  // Generate passengers at stops
  for (const stop of state.stops.values()) {
    if (stop.routeIds.length > 0) {
      // More passengers near commercial/residential areas
      stop.passengersWaiting += Math.floor(Math.random() * 5) + 1;
      stop.passengersWaiting = Math.min(stop.passengersWaiting, 100); // Cap waiting
    }
  }

  // Update state
  state.money += revenue - costs;
  state.stats.totalPassengers += passengers;
  state.stats.totalRevenue += revenue;
  state.stats.co2Saved += passengers * 0.5; // kg per passenger vs car

  // Advance time
  state.week++;
  if (state.week > 4) {
    state.week = 1;
    state.month++;
    if (state.month > 12) {
      state.month = 1;
      state.year++;
    }

    // Monthly council subsidy
    state.money += 10000;
  }

  // Check unlocks
  if (state.month >= 6 && !state.unlockedVehicles.includes(VehicleType.METROBUS)) {
    state.unlockedVehicles.push(VehicleType.METROBUS);
  }
  if (state.month >= 12 && !state.unlockedVehicles.includes(VehicleType.FERRY)) {
    state.unlockedVehicles.push(VehicleType.FERRY);
  }
  if (
    state.approvals.weca >= 60 &&
    state.money >= 1000000 &&
    !state.unlockedVehicles.includes(VehicleType.TRAM)
  ) {
    state.unlockedVehicles.push(VehicleType.TRAM);
  }

  return { revenue, costs, passengers };
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify({
    ...state,
    stops: Array.from(state.stops.entries()),
    routes: Array.from(state.routes.entries()),
    vehicles: Array.from(state.vehicles.entries()),
  });
}

export function deserializeGameState(json: string): GameState {
  const data = JSON.parse(json);
  return {
    ...data,
    stops: new Map(data.stops),
    routes: new Map(data.routes),
    vehicles: new Map(data.vehicles),
  };
}
