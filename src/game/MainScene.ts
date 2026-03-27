import Phaser from 'phaser';
import { GameState, VehicleType, VEHICLE_CONFIGS, GridPosition } from '../transport/types';
import {
  createInitialGameState, addStop, createRoute, assignVehicle,
  removeStop, removeRoute, serializeGameState, deserializeGameState,
  getNetworkCoverage, tickGameState,
} from '../transport/Network';
import { findPath } from '../transport/pathfinding';
import { GameClock } from './GameClock';
import { PoliticalEvent, triggerRandomEvent } from '../politics/Events';

const TILE_WIDTH = 64;
const TILE_HEIGHT = 32;

export enum TileType {
  EMPTY = 0, GRASS = 1, WATER = 2, ROAD = 3, PARK = 4,
  RESIDENTIAL = 5, COMMERCIAL = 6, INDUSTRIAL = 7, RAIL = 8,
}

const TILE_COLORS: Record<number, number> = {
  0: 0x2a2a3e, 1: 0x4a8c3f, 2: 0x2266aa, 3: 0x666677,
  4: 0x3a7a2f, 5: 0x8a7a5a, 6: 0x7a7a8a, 7: 0x6a5a4a, 8: 0x4a4a5a,
};

export enum ToolMode {
  SELECT = 'select',
  PLACE_STOP = 'place_stop',
  CREATE_ROUTE = 'create_route',
  DEMOLISH = 'demolish',
}

export class MainScene extends Phaser.Scene {
  mapData: number[][] = [];
  mapWidth = 0;
  mapHeight = 0;
  gameState!: GameState;
  gameClock!: GameClock;
  toolMode: ToolMode = ToolMode.SELECT;
  private tileGraphics!: Phaser.GameObjects.Graphics;
  private overlayGraphics!: Phaser.GameObjects.Graphics;
  private isDragging = false;
  private hasDragged = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private cameraStartX = 0;
  private cameraStartY = 0;
  private landmarks: Array<{ name: string; x: number; y: number; type: string }> = [];
  private landmarkTexts: Phaser.GameObjects.Text[] = [];
  private stopSprites: Map<string, Phaser.GameObjects.Graphics> = new Map();
  private vehicleSprites: Map<string, Phaser.GameObjects.Graphics> = new Map();
  private routeCreationStops: string[] = [];
  private selectedStopId: string | null = null;
  private currentEvent: PoliticalEvent | null = null;
  private needsRedraw = true;

  constructor() {
    super({ key: 'MainScene' });
  }

  init(data?: { loadSave?: boolean }): void {
    if (data?.loadSave) {
      const saved = localStorage.getItem('bristol-transport-save');
      if (saved) {
        this.gameState = deserializeGameState(saved);
        return;
      }
    }
    this.gameState = createInitialGameState();
  }

  create(): void {
    const mapJson = this.cache.json.get('bristol-map');
    const landmarkJson = this.cache.json.get('landmarks');

    if (mapJson?.tiles) {
      this.mapData = mapJson.tiles;
      this.mapWidth = mapJson.width;
      this.mapHeight = mapJson.height;
    } else {
      this.generatePlaceholderMap();
    }

    if (landmarkJson?.landmarks) {
      this.landmarks = landmarkJson.landmarks;
    }

    this.tileGraphics = this.add.graphics();
    this.overlayGraphics = this.add.graphics();

    this.renderMap();
    this.renderLandmarks();

    const worldWidth = (this.mapWidth + this.mapHeight) * TILE_WIDTH / 2;
    const worldHeight = (this.mapWidth + this.mapHeight) * TILE_HEIGHT / 2;
    this.cameras.main.setBounds(
      -worldWidth / 2 - 400, -400,
      worldWidth + 800, worldHeight + 800
    );
    this.cameras.main.centerOn(0, worldHeight / 2);
    this.cameras.main.setZoom(1);

    this.setupCameraControls();
    this.setupInteraction();

    // Set up initial Bristol routes
    this.setupInitialBristolNetwork();

    this.gameClock = new GameClock(
      this.gameState,
      (result) => {
        this.events.emit('tick', result);
        this.needsRedraw = true;
      },
      (event) => {
        this.currentEvent = event;
        this.events.emit('political-event', event);
      }
    );

    // Expose test hooks
    if (import.meta.env.DEV) {
      (window as any).__GAME_TEST_HOOKS__ = {
        getMapSize: () => ({ width: this.mapWidth, height: this.mapHeight }),
        getTileAt: (x: number, y: number) => this.mapData[y]?.[x] ?? -1,
        getLandmarks: () => this.landmarks,
        getGameState: () => this.gameState,
        getStopCount: () => this.gameState.stops.size,
        getRouteCount: () => this.gameState.routes.size,
        getVehicleCount: () => this.gameState.vehicles.size,
        getBalance: () => this.gameState.money,
        advanceTicks: (n: number) => {
          for (let i = 0; i < n; i++) tickGameState(this.gameState);
          this.needsRedraw = true;
        },
        setToolMode: (mode: ToolMode) => { this.toolMode = mode; },
        placeStopAt: (x: number, y: number, name: string) => {
          return addStop(this.gameState, { x, y }, name);
        },
        triggerEvent: () => {
          const event = triggerRandomEvent(this.gameState);
          if (event) {
            this.currentEvent = event;
            this.events.emit('political-event', event);
          }
          return event;
        },
        save: () => this.saveGame(),
        load: () => this.loadGame(),
      };
    }
  }

  private generatePlaceholderMap(): void {
    this.mapWidth = 100;
    this.mapHeight = 100;
    this.mapData = [];
    for (let y = 0; y < this.mapHeight; y++) {
      const row: number[] = [];
      for (let x = 0; x < this.mapWidth; x++) {
        // Create a simple Bristol-like layout
        const distFromCenter = Math.sqrt(
          Math.pow(x - 50, 2) + Math.pow(y - 50, 2)
        );
        if (distFromCenter < 5) row.push(TileType.COMMERCIAL);
        else if (distFromCenter < 20) row.push(TileType.RESIDENTIAL);
        else if (distFromCenter < 25) row.push(TileType.RESIDENTIAL);
        else if (y === 50 || x === 50) row.push(TileType.ROAD);
        else if (y === 30 && x > 20 && x < 80) row.push(TileType.ROAD);
        else if (y === 70 && x > 20 && x < 80) row.push(TileType.ROAD);
        else if (x === 30 && y > 20 && y < 80) row.push(TileType.ROAD);
        else if (x === 70 && y > 20 && y < 80) row.push(TileType.ROAD);
        else if (y >= 45 && y <= 55 && x >= 60 && x <= 80) row.push(TileType.WATER);
        else if (distFromCenter < 8 && Math.random() > 0.7) row.push(TileType.PARK);
        else row.push(TileType.GRASS);
      }
      this.mapData.push(row);
    }
  }

  private setupInitialBristolNetwork(): void {
    // Only set up if no stops exist (fresh game)
    if (this.gameState.stops.size > 0) return;

    // Find some road tiles near landmarks to place initial stops
    const initialStops: Array<{ name: string; near: string }> = [
      { name: 'The Centre', near: 'The Centre' },
      { name: 'Temple Meads', near: 'Temple Meads' },
      { name: 'Cabot Circus', near: 'Cabot Circus' },
      { name: 'Broadmead', near: 'Broadmead' },
      { name: 'Bedminster', near: 'Bedminster' },
      { name: 'Gloucester Rd', near: 'Gloucester Road' },
    ];

    const createdStops: string[] = [];
    const savedMoney = this.gameState.money;
    this.gameState.money = 10000000; // Temp boost for initial setup

    for (const stopDef of initialStops) {
      const landmark = this.landmarks.find(l => l.name === stopDef.near);
      if (landmark) {
        // Find nearest road tile
        const pos = this.findNearestRoad(landmark.x, landmark.y);
        if (pos) {
          const stop = addStop(this.gameState, pos, stopDef.name);
          if (stop) createdStops.push(stop.id);
        }
      }
    }

    // Create initial route if we have enough stops
    if (createdStops.length >= 2) {
      const path = this.computeRoutePath(createdStops.slice(0, 4));
      if (path.length > 0) {
        const route = createRoute(
          this.gameState,
          createdStops.slice(0, 4),
          'Route 1 - City Centre',
          path
        );
        if (route) {
          assignVehicle(this.gameState, route.id, VehicleType.STANDARD_BUS);
          assignVehicle(this.gameState, route.id, VehicleType.STANDARD_BUS);
        }
      }
    }

    this.gameState.money = savedMoney; // Restore
    this.needsRedraw = true;
  }

  private findNearestRoad(cx: number, cy: number): GridPosition | null {
    for (let r = 0; r < 10; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x >= 0 && x < this.mapWidth && y >= 0 && y < this.mapHeight) {
            if (this.mapData[y][x] === TileType.ROAD) {
              return { x, y };
            }
          }
        }
      }
    }
    // If no road found, place anyway
    return { x: cx, y: cy };
  }

  private computeRoutePath(stopIds: string[]): GridPosition[] {
    const fullPath: GridPosition[] = [];
    for (let i = 0; i < stopIds.length - 1; i++) {
      const stopA = this.gameState.stops.get(stopIds[i]);
      const stopB = this.gameState.stops.get(stopIds[i + 1]);
      if (stopA && stopB) {
        const segment = findPath(
          stopA.position, stopB.position,
          this.mapData, this.mapWidth, this.mapHeight
        );
        if (i > 0 && segment.length > 0) segment.shift(); // Remove duplicate point
        fullPath.push(...segment);
      }
    }
    return fullPath;
  }

  private renderMap(): void {
    this.tileGraphics.clear();
    const cam = this.cameras.main;
    const viewLeft = cam.scrollX - TILE_WIDTH * 2;
    const viewRight = cam.scrollX + cam.width / cam.zoom + TILE_WIDTH * 2;
    const viewTop = cam.scrollY - TILE_HEIGHT * 2;
    const viewBottom = cam.scrollY + cam.height / cam.zoom + TILE_HEIGHT * 2;

    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const sp = this.gridToScreen(x, y);
        if (sp.x < viewLeft - TILE_WIDTH || sp.x > viewRight + TILE_WIDTH ||
            sp.y < viewTop - TILE_HEIGHT || sp.y > viewBottom + TILE_HEIGHT) continue;

        const tt = this.mapData[y][x];
        this.drawIsometricTile(sp.x, sp.y, TILE_COLORS[tt] ?? 0x2a2a3e, tt);
      }
    }
  }

  private drawIsometricTile(x: number, y: number, color: number, tileType: number): void {
    const hw = TILE_WIDTH / 2;
    const hh = TILE_HEIGHT / 2;

    this.tileGraphics.fillStyle(color, 1);
    this.tileGraphics.beginPath();
    this.tileGraphics.moveTo(x, y - hh);
    this.tileGraphics.lineTo(x + hw, y);
    this.tileGraphics.lineTo(x, y + hh);
    this.tileGraphics.lineTo(x - hw, y);
    this.tileGraphics.closePath();
    this.tileGraphics.fillPath();
    this.tileGraphics.lineStyle(1, 0x000000, 0.12);
    this.tileGraphics.strokePath();

    // Tile details
    if (tileType === TileType.WATER) {
      this.tileGraphics.lineStyle(1, 0x44aaee, 0.3);
      this.tileGraphics.lineBetween(x - 10, y - 2, x + 10, y - 2);
      this.tileGraphics.lineBetween(x - 8, y + 4, x + 8, y + 4);
    } else if (tileType === TileType.RESIDENTIAL) {
      this.tileGraphics.fillStyle(0x9a8a6a, 1);
      this.tileGraphics.fillRect(x - 6, y - 10, 12, 8);
      this.tileGraphics.fillStyle(0xddcc88, 0.5);
      this.tileGraphics.fillRect(x - 4, y - 8, 3, 3);
    } else if (tileType === TileType.COMMERCIAL) {
      this.tileGraphics.fillStyle(0x8a8a9a, 1);
      this.tileGraphics.fillRect(x - 5, y - 16, 10, 14);
      this.tileGraphics.fillStyle(0xaaaacc, 0.5);
      this.tileGraphics.fillRect(x - 3, y - 14, 3, 3);
      this.tileGraphics.fillRect(x + 1, y - 14, 3, 3);
    } else if (tileType === TileType.PARK) {
      this.tileGraphics.fillStyle(0x2a6a1f, 1);
      this.tileGraphics.fillCircle(x - 5, y - 4, 3);
      this.tileGraphics.fillCircle(x + 5, y + 2, 3);
    } else if (tileType === TileType.ROAD) {
      this.tileGraphics.lineStyle(1, 0xcccc88, 0.2);
      this.tileGraphics.lineBetween(x - 8, y, x + 8, y);
    } else if (tileType === TileType.RAIL) {
      this.tileGraphics.lineStyle(2, 0x888899, 0.5);
      this.tileGraphics.lineBetween(x - hw * 0.6, y, x + hw * 0.6, y);
      // Sleepers
      for (let i = -2; i <= 2; i++) {
        this.tileGraphics.lineStyle(1, 0x665544, 0.4);
        this.tileGraphics.lineBetween(x + i * 5, y - 3, x + i * 5, y + 3);
      }
    } else if (tileType === TileType.INDUSTRIAL) {
      this.tileGraphics.fillStyle(0x7a6a5a, 1);
      this.tileGraphics.fillRect(x - 8, y - 8, 16, 7);
      // Chimney
      this.tileGraphics.fillStyle(0x5a4a3a, 1);
      this.tileGraphics.fillRect(x + 3, y - 14, 3, 6);
    }
  }

  private renderLandmarks(): void {
    this.landmarkTexts.forEach(t => t.destroy());
    this.landmarkTexts = [];

    for (const lm of this.landmarks) {
      const pos = this.gridToScreen(lm.x, lm.y);

      this.tileGraphics.fillStyle(0xffcc00, 0.8);
      this.tileGraphics.fillCircle(pos.x, pos.y - 12, 3);

      const text = this.add.text(pos.x, pos.y - 20, lm.name, {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: '#ffeeaa',
        backgroundColor: '#1a1a2eaa',
        padding: { x: 2, y: 1 },
      });
      text.setOrigin(0.5, 1);
      text.setDepth(10);
      this.landmarkTexts.push(text);
    }
  }

  private renderOverlay(): void {
    this.overlayGraphics.clear();

    // Render routes
    for (const route of this.gameState.routes.values()) {
      if (route.path.length < 2) continue;
      this.overlayGraphics.lineStyle(3, route.color, 0.7);
      this.overlayGraphics.beginPath();
      const first = this.gridToScreen(route.path[0].x, route.path[0].y);
      this.overlayGraphics.moveTo(first.x, first.y);
      for (let i = 1; i < route.path.length; i++) {
        const p = this.gridToScreen(route.path[i].x, route.path[i].y);
        this.overlayGraphics.lineTo(p.x, p.y);
      }
      this.overlayGraphics.strokePath();
    }

    // Render stops
    for (const stop of this.gameState.stops.values()) {
      const pos = this.gridToScreen(stop.position.x, stop.position.y);
      const isSelected = stop.id === this.selectedStopId;
      const isInRouteCreation = this.routeCreationStops.includes(stop.id);

      // Stop circle
      this.overlayGraphics.fillStyle(
        isSelected ? 0xffff00 : isInRouteCreation ? 0x00ff88 : 0xff3333, 1
      );
      this.overlayGraphics.fillCircle(pos.x, pos.y - 6, 6);
      this.overlayGraphics.lineStyle(2, 0xffffff, 0.8);
      this.overlayGraphics.strokeCircle(pos.x, pos.y - 6, 6);

      // Passenger count
      if (stop.passengersWaiting > 0) {
        this.overlayGraphics.fillStyle(0xffffff, 0.9);
        // Small passenger dots
        const count = Math.min(stop.passengersWaiting, 10);
        for (let i = 0; i < count; i++) {
          this.overlayGraphics.fillCircle(
            pos.x - 12 + (i % 5) * 5,
            pos.y + 4 + Math.floor(i / 5) * 5,
            2
          );
        }
      }
    }

    // Render vehicles
    for (const vehicle of this.gameState.vehicles.values()) {
      const route = this.gameState.routes.get(vehicle.routeId);
      if (!route || route.path.length < 2) continue;

      const config = VEHICLE_CONFIGS[vehicle.type];
      // Calculate position along path
      const stopA = this.gameState.stops.get(route.stops[vehicle.currentStopIndex]);
      const nextIndex = vehicle.currentStopIndex + vehicle.direction;
      const stopB = this.gameState.stops.get(route.stops[Math.max(0, Math.min(route.stops.length - 1, nextIndex))]);

      if (stopA && stopB) {
        const posA = this.gridToScreen(stopA.position.x, stopA.position.y);
        const posB = this.gridToScreen(stopB.position.x, stopB.position.y);
        const vx = posA.x + (posB.x - posA.x) * vehicle.progress;
        const vy = posA.y + (posB.y - posA.y) * vehicle.progress;

        // Vehicle body
        this.overlayGraphics.fillStyle(config.color, 1);
        if (vehicle.type === VehicleType.TRAM) {
          this.overlayGraphics.fillRect(vx - 10, vy - 14, 20, 10);
        } else if (vehicle.type === VehicleType.FERRY) {
          this.overlayGraphics.fillCircle(vx, vy - 8, 7);
        } else {
          this.overlayGraphics.fillRoundedRect(vx - 8, vy - 12, 16, 8, 2);
        }
        // Windscreen
        this.overlayGraphics.fillStyle(0xaaccff, 0.6);
        this.overlayGraphics.fillRect(vx - 5, vy - 11, 4, 4);

        // Passenger count on vehicle
        if (vehicle.passengers > 0) {
          this.overlayGraphics.fillStyle(0xffffff, 0.9);
          this.overlayGraphics.fillCircle(vx + 6, vy - 16, 5);
          // Number would be in UIScene
        }
      }
    }

    // Route creation preview line
    if (this.toolMode === ToolMode.CREATE_ROUTE && this.routeCreationStops.length > 0) {
      this.overlayGraphics.lineStyle(2, 0x00ff88, 0.5);
      for (let i = 0; i < this.routeCreationStops.length - 1; i++) {
        const sA = this.gameState.stops.get(this.routeCreationStops[i]);
        const sB = this.gameState.stops.get(this.routeCreationStops[i + 1]);
        if (sA && sB) {
          const pA = this.gridToScreen(sA.position.x, sA.position.y);
          const pB = this.gridToScreen(sB.position.x, sB.position.y);
          this.overlayGraphics.lineBetween(pA.x, pA.y - 6, pB.x, pB.y - 6);
        }
      }
    }
  }

  gridToScreen(gx: number, gy: number): { x: number; y: number } {
    return {
      x: (gx - gy) * (TILE_WIDTH / 2),
      y: (gx + gy) * (TILE_HEIGHT / 2),
    };
  }

  screenToGrid(sx: number, sy: number): { x: number; y: number } {
    return {
      x: Math.floor(sx / TILE_WIDTH + sy / TILE_HEIGHT),
      y: Math.floor(sy / TILE_HEIGHT - sx / TILE_WIDTH),
    };
  }

  private setupCameraControls(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.isDragging = true;
      this.hasDragged = false;
      this.dragStartX = pointer.x;
      this.dragStartY = pointer.y;
      this.cameraStartX = this.cameras.main.scrollX;
      this.cameraStartY = this.cameras.main.scrollY;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.isDragging) return;
      const dx = this.dragStartX - pointer.x;
      const dy = this.dragStartY - pointer.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) this.hasDragged = true;
      this.cameras.main.scrollX = this.cameraStartX + dx / this.cameras.main.zoom;
      this.cameras.main.scrollY = this.cameraStartY + dy / this.cameras.main.zoom;
      this.needsRedraw = true;
    });

    this.input.on('pointerup', () => {
      this.isDragging = false;
    });

    this.input.on('wheel', (_pointer: any, _gx: any, _gy: any, _gz: any, event: WheelEvent) => {
      const cam = this.cameras.main;
      const zoomDelta = event.deltaY > 0 ? -0.15 : 0.15;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom + zoomDelta, 0.25, 4));
      this.needsRedraw = true;
    });
  }

  private setupInteraction(): void {
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.hasDragged) return;

      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const gridPos = this.screenToGrid(worldPoint.x, worldPoint.y);

      if (gridPos.x < 0 || gridPos.x >= this.mapWidth || gridPos.y < 0 || gridPos.y >= this.mapHeight) return;

      switch (this.toolMode) {
        case ToolMode.PLACE_STOP:
          this.handlePlaceStop(gridPos);
          break;
        case ToolMode.CREATE_ROUTE:
          this.handleRouteCreation(gridPos);
          break;
        case ToolMode.DEMOLISH:
          this.handleDemolish(gridPos);
          break;
        case ToolMode.SELECT:
          this.handleSelect(gridPos);
          break;
      }
      this.needsRedraw = true;
    });
  }

  private handlePlaceStop(gridPos: GridPosition): void {
    // Auto-name based on nearest landmark
    let name = `Stop ${this.gameState.stops.size + 1}`;
    let minDist = Infinity;
    for (const lm of this.landmarks) {
      const dist = Math.abs(lm.x - gridPos.x) + Math.abs(lm.y - gridPos.y);
      if (dist < minDist) {
        minDist = dist;
        name = `${lm.name} Stop`;
      }
    }

    const stop = addStop(this.gameState, gridPos, name);
    if (stop) {
      this.events.emit('stop-placed', stop);
      this.events.emit('money-changed', this.gameState.money);
    }
  }

  private handleRouteCreation(gridPos: GridPosition): void {
    // Find nearby stop
    const nearStop = this.findStopNear(gridPos);
    if (nearStop) {
      if (!this.routeCreationStops.includes(nearStop.id)) {
        this.routeCreationStops.push(nearStop.id);
        this.events.emit('route-stop-added', {
          stopId: nearStop.id,
          count: this.routeCreationStops.length,
        });
      }
    }
  }

  finishRouteCreation(): void {
    if (this.routeCreationStops.length < 2) {
      this.routeCreationStops = [];
      return;
    }

    const path = this.computeRoutePath(this.routeCreationStops);
    const routeNum = this.gameState.routes.size + 1;
    const route = createRoute(
      this.gameState,
      [...this.routeCreationStops],
      `Route ${routeNum}`,
      path
    );

    if (route) {
      // Auto-assign a bus
      assignVehicle(this.gameState, route.id, VehicleType.STANDARD_BUS);
      this.events.emit('route-created', route);
      this.events.emit('money-changed', this.gameState.money);
    }

    this.routeCreationStops = [];
    this.needsRedraw = true;
  }

  cancelRouteCreation(): void {
    this.routeCreationStops = [];
    this.needsRedraw = true;
  }

  addVehicleToRoute(routeId: string, vehicleType: VehicleType): void {
    const vehicle = assignVehicle(this.gameState, routeId, vehicleType);
    if (vehicle) {
      this.events.emit('vehicle-assigned', vehicle);
      this.events.emit('money-changed', this.gameState.money);
    }
    this.needsRedraw = true;
  }

  private handleDemolish(gridPos: GridPosition): void {
    const nearStop = this.findStopNear(gridPos);
    if (nearStop) {
      removeStop(this.gameState, nearStop.id);
      this.events.emit('stop-removed', nearStop.id);
    }
  }

  private handleSelect(gridPos: GridPosition): void {
    const nearStop = this.findStopNear(gridPos);
    this.selectedStopId = nearStop?.id ?? null;
    this.events.emit('selection-changed', nearStop);
  }

  private findStopNear(gridPos: GridPosition, radius = 3): any {
    let closest = null;
    let closestDist = radius + 1;
    for (const stop of this.gameState.stops.values()) {
      const dist = Math.abs(stop.position.x - gridPos.x) + Math.abs(stop.position.y - gridPos.y);
      if (dist < closestDist) {
        closestDist = dist;
        closest = stop;
      }
    }
    return closest;
  }

  resolveEvent(choiceIndex: number): void {
    if (!this.currentEvent) return;
    const choice = this.currentEvent.choices[choiceIndex];
    if (choice) {
      choice.effects(this.gameState);
      this.events.emit('event-resolved', {
        event: this.currentEvent,
        choice,
      });
    }
    this.currentEvent = null;
    this.gameState.speed = 1;
    this.needsRedraw = true;
  }

  saveGame(): void {
    localStorage.setItem('bristol-transport-save', serializeGameState(this.gameState));
  }

  loadGame(): void {
    const saved = localStorage.getItem('bristol-transport-save');
    if (saved) {
      this.gameState = deserializeGameState(saved);
      this.needsRedraw = true;
    }
  }

  update(_time: number, delta: number): void {
    this.gameClock?.update(delta);

    // Only redraw when needed
    if (this.needsRedraw || this.gameState.speed > 0) {
      this.renderMap();
      this.renderOverlay();
      this.needsRedraw = false;
    }
  }
}
