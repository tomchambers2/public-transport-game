import Phaser from 'phaser';
import { BootScene } from './game/BootScene';
import { MainScene } from './game/MainScene';
import { UIScene } from './game/UIScene';
import { MenuScene } from './game/MenuScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#1a1a2e',
  scene: [BootScene, MenuScene, MainScene, UIScene],
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    pixelArt: true,
    antialias: false,
  },
};

const game = new Phaser.Game(config);

// Expose for testing
if (import.meta.env.DEV) {
  (window as any).__GAME__ = game;
}
