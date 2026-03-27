import { GridPosition } from './types';

interface AStarNode {
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parent: AStarNode | null;
}

// A* pathfinding on road tiles
export function findPath(
  start: GridPosition,
  end: GridPosition,
  mapData: number[][],
  mapWidth: number,
  mapHeight: number
): GridPosition[] {
  const ROAD_TILE = 3;

  // Allow start/end even if not on road (snap to nearest road)
  const openSet: AStarNode[] = [];
  const closedSet = new Set<string>();

  const startNode: AStarNode = {
    x: start.x,
    y: start.y,
    g: 0,
    h: heuristic(start, end),
    f: heuristic(start, end),
    parent: null,
  };

  openSet.push(startNode);

  while (openSet.length > 0) {
    // Find node with lowest f
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift()!;

    if (current.x === end.x && current.y === end.y) {
      return reconstructPath(current);
    }

    closedSet.add(`${current.x},${current.y}`);

    // Check neighbors (4-directional for roads)
    const neighbors = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
      // Diagonals
      { x: current.x + 1, y: current.y + 1 },
      { x: current.x - 1, y: current.y + 1 },
      { x: current.x + 1, y: current.y - 1 },
      { x: current.x - 1, y: current.y - 1 },
    ];

    for (const next of neighbors) {
      if (
        next.x < 0 || next.x >= mapWidth ||
        next.y < 0 || next.y >= mapHeight
      ) continue;

      if (closedSet.has(`${next.x},${next.y}`)) continue;

      // Allow roads, and also allow the destination tile
      const tile = mapData[next.y][next.x];
      const isDestination = next.x === end.x && next.y === end.y;
      if (tile !== ROAD_TILE && !isDestination) {
        // Allow slight off-road movement with high cost
        const isNearRoad = hasAdjacentRoad(next.x, next.y, mapData, mapWidth, mapHeight);
        if (!isNearRoad) continue;
      }

      const isDiagonal = next.x !== current.x && next.y !== current.y;
      const moveCost = isDiagonal ? 1.4 : 1;
      const terrainCost = tile === ROAD_TILE ? 1 : 5; // Off-road is expensive

      const g = current.g + moveCost * terrainCost;
      const h = heuristic(next, end);
      const f = g + h;

      // Check if already in open set with better score
      const existing = openSet.find(n => n.x === next.x && n.y === next.y);
      if (existing && existing.g <= g) continue;

      if (existing) {
        existing.g = g;
        existing.h = h;
        existing.f = f;
        existing.parent = current;
      } else {
        openSet.push({ x: next.x, y: next.y, g, h, f, parent: current });
      }
    }

    // Safety: limit search
    if (closedSet.size > 10000) {
      // Return direct line if pathfinding takes too long
      return getDirectPath(start, end);
    }
  }

  // No path found, return direct line
  return getDirectPath(start, end);
}

function heuristic(a: GridPosition, b: GridPosition): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function hasAdjacentRoad(
  x: number, y: number,
  mapData: number[][],
  mapWidth: number,
  mapHeight: number
): boolean {
  const ROAD_TILE = 3;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < mapWidth && ny >= 0 && ny < mapHeight) {
        if (mapData[ny][nx] === ROAD_TILE) return true;
      }
    }
  }
  return false;
}

function reconstructPath(node: AStarNode): GridPosition[] {
  const path: GridPosition[] = [];
  let current: AStarNode | null = node;
  while (current) {
    path.unshift({ x: current.x, y: current.y });
    current = current.parent;
  }
  return path;
}

function getDirectPath(start: GridPosition, end: GridPosition): GridPosition[] {
  const path: GridPosition[] = [];
  let x = start.x;
  let y = start.y;

  while (x !== end.x || y !== end.y) {
    path.push({ x, y });
    if (x < end.x) x++;
    else if (x > end.x) x--;
    if (y < end.y) y++;
    else if (y > end.y) y--;
  }
  path.push({ x: end.x, y: end.y });

  return path;
}
