class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    this.add.text(240, 135, 'Forgebound', { fontFamily: 'monospace', fontSize: '24px', color: '#e8dcb5' }).setOrigin(0.5);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene],
});
