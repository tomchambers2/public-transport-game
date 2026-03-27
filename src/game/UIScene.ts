import Phaser from 'phaser';
import { ToolMode, MainScene } from './MainScene';
import { VehicleType, VEHICLE_CONFIGS, GameState } from '../transport/types';
import { PoliticalEvent } from '../politics/Events';
import { getNetworkCoverage } from '../transport/Network';

export class UIScene extends Phaser.Scene {
  private mainScene!: MainScene;
  private topBar!: Phaser.GameObjects.Graphics;
  private bottomBar!: Phaser.GameObjects.Graphics;
  private moneyText!: Phaser.GameObjects.Text;
  private dateText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private approvalText!: Phaser.GameObjects.Text;
  private toolText!: Phaser.GameObjects.Text;
  private infoPanel!: Phaser.GameObjects.Container;
  private eventPanel!: Phaser.GameObjects.Container;
  private routePanel!: Phaser.GameObjects.Container;
  private sidePanel!: Phaser.GameObjects.Container;
  private sidePanelVisible = false;
  private toolButtons: Phaser.GameObjects.Text[] = [];

  constructor() {
    super({ key: 'UIScene' });
  }

  create(): void {
    this.mainScene = this.scene.get('MainScene') as MainScene;
    const w = this.cameras.main.width;
    const h = this.cameras.main.height;

    this.createTopBar(w);
    this.createBottomBar(w, h);
    this.createInfoPanel(w, h);
    this.createEventPanel(w, h);
    this.createRoutePanel(w, h);
    this.createSidePanel(w, h);

    // Listen to main scene events
    this.mainScene.events.on('tick', () => this.updateDisplays());
    this.mainScene.events.on('money-changed', () => this.updateDisplays());
    this.mainScene.events.on('political-event', (event: PoliticalEvent) => this.showEvent(event));
    this.mainScene.events.on('selection-changed', (stop: any) => this.showStopInfo(stop));
    this.mainScene.events.on('route-stop-added', (data: any) => {
      this.updateRouteCreationUI(data.count);
    });

    // Keyboard shortcuts
    this.input.keyboard?.on('keydown-ONE', () => this.setSpeed(1));
    this.input.keyboard?.on('keydown-TWO', () => this.setSpeed(2));
    this.input.keyboard?.on('keydown-THREE', () => this.setSpeed(4));
    this.input.keyboard?.on('keydown-SPACE', () => this.togglePause());
    this.input.keyboard?.on('keydown-S', () => this.setTool(ToolMode.SELECT));
    this.input.keyboard?.on('keydown-B', () => this.setTool(ToolMode.PLACE_STOP));
    this.input.keyboard?.on('keydown-R', () => this.setTool(ToolMode.CREATE_ROUTE));
    this.input.keyboard?.on('keydown-X', () => this.setTool(ToolMode.DEMOLISH));
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.mainScene.toolMode === ToolMode.CREATE_ROUTE) {
        this.mainScene.finishRouteCreation();
        this.hideRoutePanel();
      }
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.mainScene.toolMode === ToolMode.CREATE_ROUTE) {
        this.mainScene.cancelRouteCreation();
        this.hideRoutePanel();
      }
      this.setTool(ToolMode.SELECT);
    });
    this.input.keyboard?.on('keydown-TAB', (e: KeyboardEvent) => {
      e.preventDefault();
      this.toggleSidePanel();
    });

    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.rebuildUI(gameSize.width, gameSize.height);
    });

    this.updateDisplays();
  }

  private createTopBar(w: number): void {
    this.topBar = this.add.graphics();
    this.topBar.fillStyle(0x0f1a3e, 0.92);
    this.topBar.fillRect(0, 0, w, 44);
    this.topBar.lineStyle(1, 0x334488, 0.5);
    this.topBar.lineBetween(0, 44, w, 44);
    this.topBar.setDepth(100);

    this.add.text(10, 12, 'BRISTOL TRANSPORT TYCOON', {
      fontFamily: 'monospace', fontSize: '13px', color: '#ffcc00',
    }).setDepth(101);

    this.dateText = this.add.text(w / 2, 12, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#aabbdd',
    }).setOrigin(0.5, 0).setDepth(101);

    this.moneyText = this.add.text(w - 10, 6, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#44ff88',
    }).setOrigin(1, 0).setDepth(101);

    this.approvalText = this.add.text(w - 10, 24, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#aaaacc',
    }).setOrigin(1, 0).setDepth(101);

    // Speed buttons
    const speedBtns = ['||', '>','>>', '>>>'];
    for (let i = 0; i < speedBtns.length; i++) {
      const btn = this.add.text(w / 2 - 60 + i * 30, 28, speedBtns[i], {
        fontFamily: 'monospace', fontSize: '10px', color: '#667799',
        backgroundColor: '#1a2a4e', padding: { x: 4, y: 2 },
      }).setDepth(101).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => this.setSpeed(i));
      btn.on('pointerover', () => btn.setColor('#aabbdd'));
      btn.on('pointerout', () => btn.setColor('#667799'));
    }

    this.speedText = this.add.text(w / 2 + 70, 28, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#667799',
    }).setDepth(101);
  }

  private createBottomBar(w: number, h: number): void {
    this.bottomBar = this.add.graphics();
    this.bottomBar.fillStyle(0x0f1a3e, 0.92);
    this.bottomBar.fillRect(0, h - 50, w, 50);
    this.bottomBar.lineStyle(1, 0x334488, 0.5);
    this.bottomBar.lineBetween(0, h - 50, w, h - 50);
    this.bottomBar.setDepth(100);

    const tools = [
      { label: '[S] Select', mode: ToolMode.SELECT },
      { label: '[B] Bus Stop', mode: ToolMode.PLACE_STOP },
      { label: '[R] Route', mode: ToolMode.CREATE_ROUTE },
      { label: '[X] Demolish', mode: ToolMode.DEMOLISH },
    ];

    this.toolButtons = [];
    const startX = 20;
    for (let i = 0; i < tools.length; i++) {
      const tool = tools[i];
      const btn = this.add.text(startX + i * 140, h - 38, tool.label, {
        fontFamily: 'monospace', fontSize: '13px',
        color: i === 0 ? '#ffcc00' : '#7788aa',
        backgroundColor: '#1a2a4e',
        padding: { x: 8, y: 6 },
      }).setDepth(101).setInteractive({ useHandCursor: true });

      btn.on('pointerdown', () => this.setTool(tool.mode));
      this.toolButtons.push(btn);
    }

    this.toolText = this.add.text(w / 2, h - 38, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#88aacc',
    }).setOrigin(0.5, 0).setDepth(101);

    // Side panel toggle
    const tabBtn = this.add.text(w - 120, h - 38, '[TAB] Stats', {
      fontFamily: 'monospace', fontSize: '13px', color: '#7788aa',
      backgroundColor: '#1a2a4e', padding: { x: 8, y: 6 },
    }).setDepth(101).setInteractive({ useHandCursor: true });
    tabBtn.on('pointerdown', () => this.toggleSidePanel());

    // Save button
    this.add.text(w - 220, h - 38, 'Save', {
      fontFamily: 'monospace', fontSize: '13px', color: '#7788aa',
      backgroundColor: '#1a2a4e', padding: { x: 8, y: 6 },
    }).setDepth(101).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.mainScene.saveGame();
        this.toolText.setText('Game saved!');
        this.time.delayedCall(2000, () => this.toolText.setText(''));
      });
  }

  private createInfoPanel(w: number, h: number): void {
    this.infoPanel = this.add.container(w - 280, 60).setDepth(102);
    this.infoPanel.setVisible(false);
  }

  private createEventPanel(w: number, h: number): void {
    this.eventPanel = this.add.container(w / 2, h / 2).setDepth(200);
    this.eventPanel.setVisible(false);
  }

  private createRoutePanel(w: number, h: number): void {
    this.routePanel = this.add.container(w / 2, h - 100).setDepth(102);
    this.routePanel.setVisible(false);
  }

  private createSidePanel(w: number, h: number): void {
    this.sidePanel = this.add.container(w - 280, 60).setDepth(150);
    this.sidePanel.setVisible(false);
  }

  private setTool(mode: ToolMode): void {
    this.mainScene.toolMode = mode;

    // Update button colors
    const modes = [ToolMode.SELECT, ToolMode.PLACE_STOP, ToolMode.CREATE_ROUTE, ToolMode.DEMOLISH];
    for (let i = 0; i < this.toolButtons.length; i++) {
      this.toolButtons[i].setColor(modes[i] === mode ? '#ffcc00' : '#7788aa');
    }

    const hints: Record<ToolMode, string> = {
      [ToolMode.SELECT]: 'Click a stop to see info',
      [ToolMode.PLACE_STOP]: 'Click on road to place bus stop (£5,000)',
      [ToolMode.CREATE_ROUTE]: 'Click stops to add to route, ENTER to confirm, ESC to cancel',
      [ToolMode.DEMOLISH]: 'Click a stop to remove it',
    };
    this.toolText.setText(hints[mode] || '');

    if (mode === ToolMode.CREATE_ROUTE) {
      this.showRoutePanel();
    } else {
      this.hideRoutePanel();
      this.mainScene.cancelRouteCreation();
    }
  }

  private setSpeed(speed: number): void {
    this.mainScene.gameState.speed = speed;
    this.updateDisplays();
  }

  private togglePause(): void {
    const state = this.mainScene.gameState;
    state.speed = state.speed === 0 ? 1 : 0;
    this.updateDisplays();
  }

  private updateDisplays(): void {
    const state = this.mainScene.gameState;
    const clock = this.mainScene.gameClock;

    this.moneyText.setText(`£${state.money.toLocaleString()}`);
    this.moneyText.setColor(state.money >= 0 ? '#44ff88' : '#ff4444');

    if (clock) {
      this.dateText.setText(clock.getDateString());
    }

    const speedLabels = ['PAUSED', '1x', '2x', '', '4x'];
    this.speedText.setText(speedLabels[state.speed] || '');

    this.approvalText.setText(
      `BCC:${state.approvals.bristolCouncil} WECA:${state.approvals.weca} NS:${state.approvals.northSomerset}`
    );

    // Update side panel if visible
    if (this.sidePanelVisible) {
      this.updateSidePanel();
    }
  }

  private showStopInfo(stop: any): void {
    this.infoPanel.removeAll(true);

    if (!stop) {
      this.infoPanel.setVisible(false);
      return;
    }

    const bg = this.add.graphics();
    bg.fillStyle(0x0f1a3e, 0.95);
    bg.fillRoundedRect(0, 0, 260, 200, 8);
    bg.lineStyle(1, 0x334488, 0.6);
    bg.strokeRoundedRect(0, 0, 260, 200, 8);
    this.infoPanel.add(bg);

    this.infoPanel.add(this.add.text(10, 10, stop.name, {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffcc00',
    }));

    this.infoPanel.add(this.add.text(10, 35, `Passengers waiting: ${stop.passengersWaiting}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#aabbdd',
    }));

    this.infoPanel.add(this.add.text(10, 55, `Routes: ${stop.routeIds.length}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#aabbdd',
    }));

    // Show routes serving this stop
    let yPos = 75;
    for (const routeId of stop.routeIds) {
      const route = this.mainScene.gameState.routes.get(routeId);
      if (route) {
        this.infoPanel.add(this.add.text(20, yPos, `• ${route.name}`, {
          fontFamily: 'monospace', fontSize: '10px', color: '#88aacc',
        }));
        yPos += 18;
      }
    }

    // Add vehicle button if stop has routes
    if (stop.routeIds.length > 0) {
      const addBusBtn = this.add.text(10, 160, '[ + Add Bus to Route ]', {
        fontFamily: 'monospace', fontSize: '11px', color: '#44ff88',
        backgroundColor: '#1a2a4e', padding: { x: 6, y: 4 },
      }).setInteractive({ useHandCursor: true });
      addBusBtn.on('pointerdown', () => {
        const routeId = stop.routeIds[0];
        this.mainScene.addVehicleToRoute(routeId, VehicleType.STANDARD_BUS);
        this.showStopInfo(this.mainScene.gameState.stops.get(stop.id));
      });
      this.infoPanel.add(addBusBtn);
    }

    this.infoPanel.setVisible(true);
  }

  private showEvent(event: PoliticalEvent): void {
    this.eventPanel.removeAll(true);

    const w = 500;
    const h = 350;

    const bg = this.add.graphics();
    bg.fillStyle(0x0a1030, 0.97);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    bg.lineStyle(2, 0xffcc00, 0.6);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    this.eventPanel.add(bg);

    // Source badge
    this.eventPanel.add(this.add.text(0, -h / 2 + 15, event.source, {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffcc00',
      backgroundColor: '#2a2a4e', padding: { x: 8, y: 3 },
    }).setOrigin(0.5, 0));

    // Title
    this.eventPanel.add(this.add.text(0, -h / 2 + 45, event.title, {
      fontFamily: 'monospace', fontSize: '18px', color: '#ffffff',
    }).setOrigin(0.5, 0));

    // Description
    this.eventPanel.add(this.add.text(0, -h / 2 + 80, event.description, {
      fontFamily: 'monospace', fontSize: '12px', color: '#aabbdd',
      wordWrap: { width: w - 40 }, lineSpacing: 4,
    }).setOrigin(0.5, 0));

    // Choice buttons
    for (let i = 0; i < event.choices.length; i++) {
      const choice = event.choices[i];
      const y = -h / 2 + 200 + i * 55;

      const choiceBtn = this.add.text(0, y, choice.text, {
        fontFamily: 'monospace', fontSize: '14px',
        color: '#44ff88',
        backgroundColor: '#1a2a4e',
        padding: { x: 16, y: 10 },
        fixedWidth: w - 60,
        align: 'center',
      }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });

      choiceBtn.on('pointerover', () => choiceBtn.setColor('#88ffbb'));
      choiceBtn.on('pointerout', () => choiceBtn.setColor('#44ff88'));
      choiceBtn.on('pointerdown', () => {
        this.mainScene.resolveEvent(i);
        this.eventPanel.setVisible(false);
        // Show result briefly
        this.toolText.setText(choice.resultText);
        this.time.delayedCall(5000, () => this.toolText.setText(''));
      });

      this.eventPanel.add(choiceBtn);
    }

    this.eventPanel.setVisible(true);
  }

  private showRoutePanel(): void {
    this.routePanel.removeAll(true);

    const bg = this.add.graphics();
    bg.fillStyle(0x0f1a3e, 0.92);
    bg.fillRoundedRect(-200, -30, 400, 60, 8);
    this.routePanel.add(bg);

    this.routePanel.add(this.add.text(0, -15, 'Click stops to build route. ENTER to confirm.', {
      fontFamily: 'monospace', fontSize: '11px', color: '#88ffbb',
    }).setOrigin(0.5, 0));

    this.routePanel.add(this.add.text(0, 5, 'Stops added: 0', {
      fontFamily: 'monospace', fontSize: '11px', color: '#aabbdd',
    }).setOrigin(0.5, 0));

    this.routePanel.setVisible(true);
  }

  private updateRouteCreationUI(stopCount: number): void {
    if (this.routePanel.list.length >= 3) {
      const countText = this.routePanel.list[2] as Phaser.GameObjects.Text;
      if (countText?.setText) {
        countText.setText(`Stops added: ${stopCount}`);
      }
    }
  }

  private hideRoutePanel(): void {
    this.routePanel.setVisible(false);
  }

  private toggleSidePanel(): void {
    this.sidePanelVisible = !this.sidePanelVisible;
    if (this.sidePanelVisible) {
      this.updateSidePanel();
    }
    this.sidePanel.setVisible(this.sidePanelVisible);
  }

  private updateSidePanel(): void {
    this.sidePanel.removeAll(true);
    const state = this.mainScene.gameState;
    const w = 260;
    const h = this.cameras.main.height - 120;

    const bg = this.add.graphics();
    bg.fillStyle(0x0a1030, 0.95);
    bg.fillRoundedRect(0, 0, w, h, 8);
    bg.lineStyle(1, 0x334488, 0.5);
    bg.strokeRoundedRect(0, 0, w, h, 8);
    this.sidePanel.add(bg);

    let y = 10;
    const addText = (text: string, color = '#aabbdd', size = '11px') => {
      this.sidePanel.add(this.add.text(10, y, text, {
        fontFamily: 'monospace', fontSize: size, color,
        wordWrap: { width: w - 20 },
      }));
      y += 18;
    };

    addText('=== NETWORK STATS ===', '#ffcc00', '12px');
    y += 5;
    addText(`Stops: ${state.stops.size}`);
    addText(`Routes: ${state.routes.size}`);
    addText(`Vehicles: ${state.vehicles.size}`);
    y += 5;

    addText('=== FINANCES ===', '#ffcc00', '12px');
    y += 5;
    addText(`Balance: £${state.money.toLocaleString()}`, state.money >= 0 ? '#44ff88' : '#ff4444');
    addText(`Total Revenue: £${state.stats.totalRevenue.toLocaleString()}`);
    addText(`Total Passengers: ${state.stats.totalPassengers.toLocaleString()}`);
    addText(`CO2 Saved: ${state.stats.co2Saved.toFixed(0)} kg`);
    y += 5;

    addText('=== APPROVAL ===', '#ffcc00', '12px');
    y += 5;
    addText(`Bristol Council: ${state.approvals.bristolCouncil}/100`);
    addText(`WECA: ${state.approvals.weca}/100`);
    addText(`N. Somerset: ${state.approvals.northSomerset}/100`);
    y += 5;

    addText('=== ROUTES ===', '#ffcc00', '12px');
    y += 5;
    for (const route of state.routes.values()) {
      const vehicleCount = route.vehicleIds.length;
      addText(`${route.name} (${vehicleCount} vehicles)`, '#88aacc');
      const stops = route.stops.map(id => state.stops.get(id)?.name || '?').join(' → ');
      addText(`  ${stops}`, '#667799', '9px');
      y += 2;
    }

    if (state.routes.size === 0) {
      addText('No routes yet. Place stops and create routes!', '#667799');
    }

    y += 10;
    addText('=== UNLOCKED ===', '#ffcc00', '12px');
    y += 5;
    for (const vt of state.unlockedVehicles) {
      const config = VEHICLE_CONFIGS[vt];
      addText(`${config.name} - £${config.cost.toLocaleString()}`, '#88aacc');
    }

    // Locked vehicles
    const allTypes = Object.values(VehicleType);
    for (const vt of allTypes) {
      if (!state.unlockedVehicles.includes(vt)) {
        const config = VEHICLE_CONFIGS[vt];
        addText(`🔒 ${config.name}`, '#555577');
      }
    }
  }

  private rebuildUI(w: number, h: number): void {
    // Recreate UI for new dimensions
    this.topBar.clear();
    this.topBar.fillStyle(0x0f1a3e, 0.92);
    this.topBar.fillRect(0, 0, w, 44);
    this.topBar.lineStyle(1, 0x334488, 0.5);
    this.topBar.lineBetween(0, 44, w, 44);

    this.bottomBar.clear();
    this.bottomBar.fillStyle(0x0f1a3e, 0.92);
    this.bottomBar.fillRect(0, h - 50, w, 50);
    this.bottomBar.lineStyle(1, 0x334488, 0.5);
    this.bottomBar.lineBetween(0, h - 50, w, h - 50);

    this.dateText.setPosition(w / 2, 12);
    this.moneyText.setPosition(w - 10, 6);
    this.approvalText.setPosition(w - 10, 24);

    this.eventPanel.setPosition(w / 2, h / 2);
    this.routePanel.setPosition(w / 2, h - 100);
    this.sidePanel.setPosition(w - 280, 60);
  }
}
