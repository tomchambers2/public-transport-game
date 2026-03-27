/**
 * Process OpenStreetMap data for Bristol into a tilemap for the game.
 *
 * Queries Overpass API for Bristol geography and converts it to a
 * discretized isometric grid.
 */

const BRISTOL_BOUNDS = {
  south: 51.41,
  north: 51.50,
  west: -2.70,
  east: -2.50,
};

const GRID_WIDTH = 200;
const GRID_HEIGHT = 200;

// Tile types matching the game's TileType enum
const TileType = {
  EMPTY: 0,
  GRASS: 1,
  WATER: 2,
  ROAD: 3,
  PARK: 4,
  RESIDENTIAL: 5,
  COMMERCIAL: 6,
  INDUSTRIAL: 7,
  RAIL: 8,
} as const;

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

interface Landmark {
  name: string;
  x: number;
  y: number;
  type: string;
}

function latLonToGrid(lat: number, lon: number): { x: number; y: number } {
  const x = Math.floor(
    ((lon - BRISTOL_BOUNDS.west) / (BRISTOL_BOUNDS.east - BRISTOL_BOUNDS.west)) * GRID_WIDTH
  );
  const y = Math.floor(
    ((BRISTOL_BOUNDS.north - lat) / (BRISTOL_BOUNDS.north - BRISTOL_BOUNDS.south)) * GRID_HEIGHT
  );
  return {
    x: Math.max(0, Math.min(GRID_WIDTH - 1, x)),
    y: Math.max(0, Math.min(GRID_HEIGHT - 1, y)),
  };
}

async function queryOverpass(query: string, retries = 3): Promise<OverpassElement[]> {
  const url = 'https://overpass-api.de/api/interpreter';
  const body = `data=${encodeURIComponent(query)}`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    console.log(`Querying Overpass API (attempt ${attempt}/${retries})...`);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });

      if (response.status === 429 || response.status === 504) {
        console.log(`  Server returned ${response.status}, waiting before retry...`);
        await new Promise(r => setTimeout(r, 10000 * attempt));
        continue;
      }

      if (!response.ok) {
        throw new Error(`Overpass API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data.elements || [];
    } catch (err: any) {
      if (attempt === retries) {
        console.log(`  Failed after ${retries} attempts: ${err.message}`);
        return []; // Return empty rather than crashing
      }
      console.log(`  Error: ${err.message}, retrying...`);
      await new Promise(r => setTimeout(r, 10000 * attempt));
    }
  }
  return [];
}

function drawLineOnGrid(
  grid: number[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  value: number
): void {
  // Bresenham's line algorithm
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let cx = x0;
  let cy = y0;

  while (true) {
    if (cx >= 0 && cx < GRID_WIDTH && cy >= 0 && cy < GRID_HEIGHT) {
      // Only overwrite if current tile is grass/empty (lower priority)
      if (grid[cy][cx] <= TileType.GRASS) {
        grid[cy][cx] = value;
      }
    }

    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

async function processWaterways(grid: number[][]): Promise<void> {
  console.log('Fetching waterways...');
  const query = `
    [out:json][timeout:60];
    (
      way["natural"="water"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["waterway"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      relation["natural"="water"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
    );
    out geom;
  `;

  const elements = await queryOverpass(query);
  console.log(`  Found ${elements.length} water features`);

  for (const el of elements) {
    if (el.geometry) {
      for (let i = 0; i < el.geometry.length - 1; i++) {
        const p1 = latLonToGrid(el.geometry[i].lat, el.geometry[i].lon);
        const p2 = latLonToGrid(el.geometry[i + 1].lat, el.geometry[i + 1].lon);
        drawLineOnGrid(grid, p1.x, p1.y, p2.x, p2.y, TileType.WATER);
        // Make water wider by also drawing adjacent lines
        drawLineOnGrid(grid, p1.x + 1, p1.y, p2.x + 1, p2.y, TileType.WATER);
        drawLineOnGrid(grid, p1.x, p1.y + 1, p2.x, p2.y + 1, TileType.WATER);
      }
    }
  }
}

async function processRoads(grid: number[][]): Promise<void> {
  console.log('Fetching roads...');
  const query = `
    [out:json][timeout:60];
    (
      way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
    );
    out geom;
  `;

  const elements = await queryOverpass(query);
  console.log(`  Found ${elements.length} roads`);

  for (const el of elements) {
    if (el.geometry) {
      for (let i = 0; i < el.geometry.length - 1; i++) {
        const p1 = latLonToGrid(el.geometry[i].lat, el.geometry[i].lon);
        const p2 = latLonToGrid(el.geometry[i + 1].lat, el.geometry[i + 1].lon);
        drawLineOnGrid(grid, p1.x, p1.y, p2.x, p2.y, TileType.ROAD);
      }
    }
  }
}

async function processRailways(grid: number[][]): Promise<void> {
  console.log('Fetching railways...');
  const query = `
    [out:json][timeout:60];
    (
      way["railway"="rail"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
    );
    out geom;
  `;

  const elements = await queryOverpass(query);
  console.log(`  Found ${elements.length} rail segments`);

  for (const el of elements) {
    if (el.geometry) {
      for (let i = 0; i < el.geometry.length - 1; i++) {
        const p1 = latLonToGrid(el.geometry[i].lat, el.geometry[i].lon);
        const p2 = latLonToGrid(el.geometry[i + 1].lat, el.geometry[i + 1].lon);
        drawLineOnGrid(grid, p1.x, p1.y, p2.x, p2.y, TileType.RAIL);
      }
    }
  }
}

async function processParks(grid: number[][]): Promise<void> {
  console.log('Fetching parks and green spaces...');
  const query = `
    [out:json][timeout:60];
    (
      way["leisure"="park"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["landuse"="grass"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["leisure"="garden"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      relation["leisure"="park"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
    );
    out geom;
  `;

  const elements = await queryOverpass(query);
  console.log(`  Found ${elements.length} green spaces`);

  for (const el of elements) {
    if (el.geometry) {
      // Fill polygon area approximately
      const points = el.geometry.map(g => latLonToGrid(g.lat, g.lon));
      fillPolygonOnGrid(grid, points, TileType.PARK);
    }
  }
}

async function processBuildings(grid: number[][]): Promise<void> {
  console.log('Fetching land use zones...');
  const query = `
    [out:json][timeout:60];
    (
      way["landuse"="residential"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["landuse"="commercial"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["landuse"="retail"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      way["landuse"="industrial"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      relation["landuse"="residential"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      relation["landuse"="commercial"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
      relation["landuse"="industrial"](${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west},${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east});
    );
    out geom;
  `;

  const elements = await queryOverpass(query);
  console.log(`  Found ${elements.length} land use zones`);

  for (const el of elements) {
    if (el.geometry && el.tags) {
      const points = el.geometry.map(g => latLonToGrid(g.lat, g.lon));
      let tileType = TileType.RESIDENTIAL;
      if (el.tags.landuse === 'commercial' || el.tags.landuse === 'retail') {
        tileType = TileType.COMMERCIAL;
      } else if (el.tags.landuse === 'industrial') {
        tileType = TileType.INDUSTRIAL;
      }
      fillPolygonOnGrid(grid, points, tileType);
    }
  }
}

function fillPolygonOnGrid(
  grid: number[][],
  points: Array<{ x: number; y: number }>,
  value: number
): void {
  if (points.length < 3) return;

  // Find bounding box
  let minX = GRID_WIDTH, maxX = 0, minY = GRID_HEIGHT, maxY = 0;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }

  // Scanline fill
  for (let y = Math.max(0, minY); y <= Math.min(GRID_HEIGHT - 1, maxY); y++) {
    for (let x = Math.max(0, minX); x <= Math.min(GRID_WIDTH - 1, maxX); x++) {
      if (pointInPolygon(x, y, points)) {
        // Only overwrite grass/empty tiles
        if (grid[y][x] <= TileType.GRASS) {
          grid[y][x] = value;
        }
      }
    }
  }
}

function pointInPolygon(x: number, y: number, polygon: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

async function processLandmarks(): Promise<Landmark[]> {
  console.log('Fetching landmarks...');

  // Known Bristol landmarks with approximate coordinates
  const knownLandmarks: Array<{ name: string; lat: number; lon: number; type: string }> = [
    { name: 'Temple Meads', lat: 51.4491, lon: -2.5813, type: 'station' },
    { name: 'Cabot Tower', lat: 51.4553, lon: -2.6043, type: 'landmark' },
    { name: 'SS Great Britain', lat: 51.4490, lon: -2.6078, type: 'landmark' },
    { name: 'Clifton Suspension Bridge', lat: 51.4545, lon: -2.6277, type: 'landmark' },
    { name: 'Bristol Uni', lat: 51.4584, lon: -2.6030, type: 'education' },
    { name: 'UWE Frenchay', lat: 51.4981, lon: -2.5469, type: 'education' },
    { name: 'Cabot Circus', lat: 51.4578, lon: -2.5868, type: 'shopping' },
    { name: 'Broadmead', lat: 51.4565, lon: -2.5910, type: 'shopping' },
    { name: 'The Centre', lat: 51.4528, lon: -2.5990, type: 'hub' },
    { name: 'Harbourside', lat: 51.4498, lon: -2.6010, type: 'leisure' },
    { name: 'Southmead Hospital', lat: 51.4986, lon: -2.5954, type: 'hospital' },
    { name: 'BRI Hospital', lat: 51.4585, lon: -2.5970, type: 'hospital' },
    { name: 'Cribbs Causeway', lat: 51.5081, lon: -2.5925, type: 'shopping' },
    { name: 'Bedminster', lat: 51.4390, lon: -2.6060, type: 'area' },
    { name: 'Stokes Croft', lat: 51.4615, lon: -2.5935, type: 'area' },
    { name: 'Gloucester Road', lat: 51.4680, lon: -2.5920, type: 'area' },
    { name: 'Southville', lat: 51.4440, lon: -2.6100, type: 'area' },
    { name: 'St Pauls', lat: 51.4615, lon: -2.5850, type: 'area' },
    { name: 'Hengrove', lat: 51.4150, lon: -2.5780, type: 'area' },
    { name: 'Filton', lat: 51.5050, lon: -2.5700, type: 'area' },
    { name: 'Long Ashton P&R', lat: 51.4370, lon: -2.6500, type: 'transport' },
    { name: 'Bristol Parkway', lat: 51.5134, lon: -2.5429, type: 'station' },
    { name: 'Arena Island', lat: 51.4475, lon: -2.5770, type: 'development' },
    { name: 'Castle Park', lat: 51.4548, lon: -2.5899, type: 'park' },
    { name: 'Ashton Gate', lat: 51.4400, lon: -2.6210, type: 'stadium' },
    { name: 'Memorial Stadium', lat: 51.4692, lon: -2.5838, type: 'stadium' },
  ];

  return knownLandmarks.map(lm => {
    const pos = latLonToGrid(lm.lat, lm.lon);
    return { name: lm.name, x: pos.x, y: pos.y, type: lm.type };
  });
}

async function main(): Promise<void> {
  console.log('=== Bristol Transport Tycoon - OSM Data Processor ===\n');
  console.log(`Grid size: ${GRID_WIDTH}x${GRID_HEIGHT}`);
  console.log(`Bounds: ${BRISTOL_BOUNDS.south},${BRISTOL_BOUNDS.west} to ${BRISTOL_BOUNDS.north},${BRISTOL_BOUNDS.east}\n`);

  // Initialize grid with grass
  const grid: number[][] = [];
  for (let y = 0; y < GRID_HEIGHT; y++) {
    grid.push(new Array(GRID_WIDTH).fill(TileType.GRASS));
  }

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  // Process layers in order of visual priority (lowest first, highest last)
  // Buildings first (lowest priority - can be overwritten)
  await processBuildings(grid);
  await delay(5000);

  // Parks next
  await processParks(grid);
  await delay(5000);

  // Water (important feature, higher priority)
  await processWaterways(grid);
  await delay(5000);

  // Railways
  await processRailways(grid);
  await delay(5000);

  // Roads last (highest priority among terrain)
  await processRoads(grid);

  // Get landmarks
  const landmarks = await processLandmarks();

  // Count tile types
  const counts: Record<number, number> = {};
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const t = grid[y][x];
      counts[t] = (counts[t] || 0) + 1;
    }
  }

  console.log('\nTile distribution:');
  const names = ['Empty', 'Grass', 'Water', 'Road', 'Park', 'Residential', 'Commercial', 'Industrial', 'Rail'];
  for (const [type, count] of Object.entries(counts)) {
    console.log(`  ${names[Number(type)] || 'Unknown'}: ${count} tiles`);
  }

  // Write output
  const mapOutput = {
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    tiles: grid,
    bounds: BRISTOL_BOUNDS,
    tileSize: {
      metersPerTile: Math.round(
        ((BRISTOL_BOUNDS.north - BRISTOL_BOUNDS.south) * 111000) / GRID_HEIGHT
      ),
    },
  };

  const landmarkOutput = { landmarks };

  const { writeFileSync } = await import('fs');
  const { join } = await import('path');

  const dataDir = join(import.meta.dirname, '..', 'public', 'data');
  writeFileSync(join(dataDir, 'bristol-map.json'), JSON.stringify(mapOutput));
  writeFileSync(join(dataDir, 'landmarks.json'), JSON.stringify(landmarkOutput));

  console.log(`\nOutput written to public/data/`);
  console.log(`  bristol-map.json: ${(JSON.stringify(mapOutput).length / 1024).toFixed(1)} KB`);
  console.log(`  landmarks.json: ${(JSON.stringify(landmarkOutput).length / 1024).toFixed(1)} KB`);
  console.log(`  Landmarks: ${landmarks.length}`);
  console.log('\nDone!');
}

main().catch(console.error);
