import Phaser from 'phaser';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    const width = this.cameras.main.width;
    const height = this.cameras.main.height;

    // Title
    const title = this.add.text(width / 2, height * 0.25, 'BRISTOL\nTRANSPORT\nTYCOON', {
      fontFamily: 'monospace',
      fontSize: '48px',
      color: '#ffcc00',
      align: 'center',
      lineSpacing: 8,
    });
    title.setOrigin(0.5, 0.5);

    // Subtitle
    const subtitle = this.add.text(width / 2, height * 0.45, 'Fix Bristol\'s broken bus network.\nBuild trams. Defeat the NIMBYs.', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#aaaacc',
      align: 'center',
      lineSpacing: 4,
    });
    subtitle.setOrigin(0.5, 0.5);

    // New Game button
    const newGameBtn = this.add.text(width / 2, height * 0.6, '[ NEW GAME ]', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#44ff88',
      backgroundColor: '#1a1a3e',
      padding: { x: 20, y: 10 },
    });
    newGameBtn.setOrigin(0.5, 0.5);
    newGameBtn.setInteractive({ useHandCursor: true });
    newGameBtn.on('pointerover', () => newGameBtn.setColor('#88ffbb'));
    newGameBtn.on('pointerout', () => newGameBtn.setColor('#44ff88'));
    newGameBtn.on('pointerdown', () => {
      this.scene.start('MainScene');
      this.scene.start('UIScene');
    });

    // Load Game button
    const loadGameBtn = this.add.text(width / 2, height * 0.7, '[ LOAD GAME ]', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#4488ff',
      backgroundColor: '#1a1a3e',
      padding: { x: 20, y: 10 },
    });
    loadGameBtn.setOrigin(0.5, 0.5);
    loadGameBtn.setInteractive({ useHandCursor: true });
    loadGameBtn.on('pointerover', () => loadGameBtn.setColor('#88bbff'));
    loadGameBtn.on('pointerout', () => loadGameBtn.setColor('#4488ff'));
    loadGameBtn.on('pointerdown', () => {
      // Load saved state and start
      this.scene.start('MainScene', { loadSave: true });
      this.scene.start('UIScene');
    });

    // Version
    this.add.text(width / 2, height * 0.9, 'v0.1 - Set in Bristol, UK', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#555577',
    }).setOrigin(0.5, 0.5);

    // Handle resize
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      const w = gameSize.width;
      const h = gameSize.height;
      title.setPosition(w / 2, h * 0.25);
      subtitle.setPosition(w / 2, h * 0.45);
      newGameBtn.setPosition(w / 2, h * 0.6);
      loadGameBtn.setPosition(w / 2, h * 0.7);
    });
  }
}
