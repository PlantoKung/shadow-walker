const TILE_SIZE = 64;

const LEVELS = [
  {
    title: "Level 1: First steps",
    map: [
      "##########",
      "#P#..#..D#",
      "#.#.##.#.#",
      "#...#..#.#",
      "###.#.##.#",
      "#..O#....#",
      "#.###.##.#",
      "#...#..O.#",
      "#.##.##..#",
      "#........#",
      "##########",
    ],
  },
  {
    title: "Level 2: Twin locks",
    map: [
      "##########",
      "#P.SX#..D#",
      "#.#.#.##.#",
      "#O..#....#",
      "##.###.#.#",
      "#..s.x.#O#",
      "#.####.#.#",
      "#O...#...#",
      "#....#.#.#",
      "#....##..#",
      "##########",
    ],
  },
  {
    title: "Level 3: Shadow vault",
    map: [
      "##########",
      "#P.T##YOD#",
      "#.#.##.#.#",
      "#.#.##.#.#",
      "#O####.#.#",
      "#....#.#.#",
      "####.#.#.#",
      "#..O...#O#",
      "#.######.#",
      "#........#",
      "##########",
    ],
  },
  {
    title: "Level 4: Vault relay",
    map: [
      "##########",
      "#P.T##YOD#",
      "#.#.##.#.#",
      "#.#....#.#",
      "#O######.#",
      "#....X.S.#",
      "#..#..##.#",
      "#O.#s..#O#",
      "#..##x##.#",
      "#..#.O...#",
      "##########",
    ],
  },
  {
    title: "Level 5: Shadow gauntlet",
    map: [
      "##########",
      "#P.SX#O.D#",
      "#.#.###..#",
      "#O..####Y#",
      "###.##.#.#",
      "#..s.x.#O#",
      "#.####.#.#",
      "#O##..T#.#",
      "#.##.#...#",
      "#.##O#.O.#",
      "##########",
    ],
  },
];

const COLORS = {
  gateClosed: 0xb55d3d,
  gateClosedAlt: 0x5977c3,
  gateOpen: 0x87d6b7,
  gateOpenAlt: 0x8ee0ff,
  text: "#f1ead9",
};

const SWITCH_TYPES = {
  S: {
    gateChar: "X",
    switchTint: 0xf5b15b,
    gateClosedTint: COLORS.gateClosed,
    gateOpenTint: COLORS.gateOpen,
  },
  s: {
    gateChar: "x",
    switchTint: 0x7cb8ff,
    gateClosedTint: COLORS.gateClosedAlt,
    gateOpenTint: COLORS.gateOpenAlt,
  },
};

const PRESSURE_PLATE_TYPES = {
  T: {
    gateChar: "Y",
    plateTint: 0x7c4ca6,
    plateGlowTint: 0xe7cbff,
    gateClosedTint: 0x7c4ca6,
    gateOpenTint: 0xe7cbff,
  },
};

const BUMP_DISTANCE = 10;
const DOOR_CLOSED_FILL = 0x000000;
const DOOR_OPEN_FILL = 0x000000;
const DOOR_CLOSED_ALPHA = 0.52;
const DOOR_OPEN_ALPHA = 0.28;
const BASE_SHADOW_LIFETIME = 3000;
const WALK_DURATION = 80;
const RUN_DURATION = 40;
const WALK_BUMP_DURATION = 45;
const RUN_BUMP_DURATION = 28;
const HOLD_MOVE_DELAY = 120;
const HOLD_RUN_DELAY = 70;

class SokobanScene extends Phaser.Scene {
  constructor() {
    super("sokoban");
    this.levelIndex = 0;
    this.board = [];
    this.levelWidth = 0;
    this.levelHeight = 0;
    this.coins = [];
    this.shadows = [];
    this.shadowSwitches = [];
    this.shadowGates = [];
    this.shadowPressurePlates = [];
    this.pressureGates = [];
    this.door = null;
    this.levelIndicator = null;
    this.statusIndicator = null;
    this.hintIndicator = null;
    this.playerTile = { x: 0, y: 0 };
    this.collectedCoins = 0;
    this.isTransitioning = false;
    this.heldDirection = null;
    this.shiftHeld = false;
    this.nextMoveAt = 0;
    this.lastBlockedDirection = null;
    this.levelStartTime = 0;
    this.levelElapsedMs = 0;
    this.levelTimes = Array(LEVELS.length).fill(null);
  }

  preload() {
    this.load.image("floor", "PNG/Default size/Ground/ground_01.png");
    this.load.image("wall", "PNG/Default size/Blocks/block_05.png");
    this.load.image("coin", "PNG/Default size/Environment/environment_12.png");
    this.load.image("player", "PNG/Default size/Player/player_05.png");
    this.load.image("switch", "PNG/Default size/Environment/environment_16.png");
    this.load.image("door", "PNG/Default size/Environment/environment_03.png");
    this.load.image("pressureDoor", "PNG/Default size/Environment/environment_04.png");
    this.load.image("gate", "PNG/Default size/Blocks/block_02.png");
  }

  create() {
    this.cameras.main.setBackgroundColor("#10212a");
    this.levelIndicator = document.getElementById("level-indicator");
    this.statusIndicator = document.getElementById("status-indicator");
    this.hintIndicator = document.getElementById("hint-indicator");

    this.levelLayer = this.add.container(0, 0);

    this.player = this.add.image(0, 0, "player").setOrigin(0);

    this.winBanner = this.add.text(0, 0, "", {
      align: "center",
      fontFamily: "Trebuchet MS, Segoe UI, sans-serif",
      fontSize: "42px",
      color: COLORS.text,
      stroke: "#10212a",
      strokeThickness: 8,
    })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.scale.on("resize", () => this.layoutHud());

    this.input.keyboard.on("keydown", (event) => {
      const key = event.key.toLowerCase();

      if (key === "r") {
        this.loadLevel(this.levelIndex);
        return;
      }

      if (key === "shift") {
        this.shiftHeld = true;
      }

      if (this.winBanner.visible || this.isTransitioning) {
        return;
      }

      const direction = this.getDirection(key);
      if (!direction) {
        return;
      }

      this.heldDirection = direction;
      if (!event.repeat) {
        this.tryMove(direction.x, direction.y, this.shiftHeld, direction.id);
        this.nextMoveAt = this.time.now + this.getMoveRepeatDelay(this.shiftHeld);
      }
    });

    this.input.keyboard.on("keyup", (event) => {
      const key = event.key.toLowerCase();

      if (key === "shift") {
        this.shiftHeld = false;
      }

      const direction = this.getDirection(key);
      if (!direction) {
        return;
      }

      if (this.heldDirection?.id === direction.id) {
        this.heldDirection = null;
      }

      if (this.lastBlockedDirection === direction.id) {
        this.lastBlockedDirection = null;
      }
    });

    this.time.addEvent({
      delay: 1800,
      loop: true,
      callback: () => this.spawnShadow(),
    });

    this.loadLevel(0);
  }

  update(time) {
    if (!this.winBanner.visible && !this.isTransitioning) {
      this.levelElapsedMs = time - this.levelStartTime;
      this.updateStatus();
    }

    if (!this.heldDirection || this.winBanner.visible || this.isTransitioning) {
      return;
    }

    if (time < this.nextMoveAt) {
      return;
    }

    this.tryMove(
      this.heldDirection.x,
      this.heldDirection.y,
      this.shiftHeld,
      this.heldDirection.id,
    );
    this.nextMoveAt = time + this.getMoveRepeatDelay(this.shiftHeld);
  }

  loadLevel(index) {
    this.levelIndex = index;
    this.isTransitioning = false;
    this.heldDirection = null;
    this.lastBlockedDirection = null;
    this.nextMoveAt = 0;
    this.board = LEVELS[index].map.map((row) => row.split(""));
    this.levelWidth = this.board[0].length;
    this.levelHeight = this.board.length;
    this.coins = [];
    this.shadows = [];
    this.shadowSwitches = [];
    this.shadowGates = [];
    this.shadowPressurePlates = [];
    this.pressureGates = [];
    this.door = null;
    this.collectedCoins = 0;
    this.levelStartTime = this.time.now;
    this.levelElapsedMs = 0;
    if (index === 0) {
      this.levelTimes = Array(LEVELS.length).fill(null);
    }
    this.levelLayer.removeAll(true);
    this.winBanner.setVisible(false);

    for (let y = 0; y < this.levelHeight; y += 1) {
      for (let x = 0; x < this.levelWidth; x += 1) {
        const tile = this.board[y][x];
        const floor = this.add.image(x * TILE_SIZE, y * TILE_SIZE, "floor").setOrigin(0);
        this.levelLayer.add(floor);

        if (tile === "#") {
          const wall = this.add.image(x * TILE_SIZE, y * TILE_SIZE, "wall").setOrigin(0);
          this.levelLayer.add(wall);
        }

        if (tile === "O") {
          this.createCoin(x, y);
        }

        if (SWITCH_TYPES[tile]) {
          this.createShadowSwitch(x, y);
        }

        if (Object.values(SWITCH_TYPES).some((type) => type.gateChar === tile)) {
          this.createShadowGate(x, y);
        }

        if (PRESSURE_PLATE_TYPES[tile]) {
          this.createShadowPressurePlate(x, y);
        }

        if (Object.values(PRESSURE_PLATE_TYPES).some((type) => type.gateChar === tile)) {
          this.createPressureGate(x, y);
        }

        if (tile === "D") {
          this.createDoor(x, y);
        }

        if (tile === "P") {
          this.playerTile = { x, y };
        }
      }
    }

    this.player.setPosition(this.playerTile.x * TILE_SIZE, this.playerTile.y * TILE_SIZE);
    this.player.setDepth(4);

    if (this.levelIndicator) {
      this.levelIndicator.textContent = LEVELS[index].title;
    }
    this.setHint(this.getLevelHint(index));

    this.scale.resize(this.levelWidth * TILE_SIZE, this.levelHeight * TILE_SIZE);
    this.layoutHud();

    this.refreshShadowGates();
    this.refreshPressureGates();
    this.refreshDoorState();
    this.updateStatus();
  }

  layoutHud() {
    const width = this.scale.gameSize.width;
    const height = this.scale.gameSize.height;
    this.winBanner.setPosition(width / 2, height / 2).setWordWrapWidth(Math.max(240, width - 80));
  }

  createCoin(x, y) {
    const sprite = this.add.image(x * TILE_SIZE, y * TILE_SIZE, "coin").setOrigin(0).setDepth(2);
    this.levelLayer.add(sprite);
    this.coins.push({ x, y, sprite, collected: false });
  }

  createShadowSwitch(x, y) {
    const type = SWITCH_TYPES[this.board[y][x]];
    const sprite = this.add.image(x * TILE_SIZE, y * TILE_SIZE, "switch").setOrigin(0).setDepth(1);
    sprite.setTint(type.switchTint);
    this.levelLayer.add(sprite);
    this.shadowSwitches.push({ x, y, sprite, key: this.board[y][x] });
  }

  createShadowGate(x, y) {
    const gateChar = this.board[y][x];
    const type = Object.entries(SWITCH_TYPES).find(([, value]) => value.gateChar === gateChar)?.[1];
    const sprite = this.add.image(x * TILE_SIZE, y * TILE_SIZE, "gate").setOrigin(0).setDepth(3);
    sprite.setTint(type.gateClosedTint);
    this.levelLayer.add(sprite);
    this.shadowGates.push({ x, y, sprite, key: gateChar, open: false });
  }

  createShadowPressurePlate(x, y) {
    const type = PRESSURE_PLATE_TYPES[this.board[y][x]];
    const baseX = x * TILE_SIZE;
    const baseY = y * TILE_SIZE;

    const shadow = this.add.image(baseX + 4, baseY + 5, "switch")
      .setOrigin(0)
      .setDepth(1)
      .setTint(0x09060d)
      .setAlpha(0.72);

    const sprite = this.add.image(baseX, baseY, "switch")
      .setOrigin(0)
      .setDepth(2);
    sprite.setTint(type.plateTint);
    sprite.setAlpha(0.98);

    const glow = this.add.image(baseX, baseY - 1, "switch")
      .setOrigin(0)
      .setDepth(3)
      .setTint(type.plateGlowTint)
      .setAlpha(0.2)
      .setBlendMode(Phaser.BlendModes.SCREEN);

    this.levelLayer.add(shadow);
    this.levelLayer.add(sprite);
    this.levelLayer.add(glow);
    this.shadowPressurePlates.push({
      x,
      y,
      sprite,
      shadow,
      glow,
      key: this.board[y][x],
    });

    this.tweens.add({
      targets: [sprite, glow],
      alpha: { from: 0.72, to: 1 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
  }

  createPressureGate(x, y) {
    const gateChar = this.board[y][x];
    const type = Object.entries(PRESSURE_PLATE_TYPES).find(([, value]) => value.gateChar === gateChar)?.[1];
    const baseX = x * TILE_SIZE;
    const baseY = y * TILE_SIZE;

    const shadow = this.add.image(baseX + 4, baseY + 6, "pressureDoor")
      .setOrigin(0)
      .setTint(0x14071d)
      .setAlpha(0.72)
      .setDepth(2);

    const sprite = this.add.image(baseX, baseY, "pressureDoor")
      .setOrigin(0)
      .setDepth(3);
    sprite.setTint(type.gateClosedTint);

    const glow = this.add.image(baseX, baseY - 2, "pressureDoor")
      .setOrigin(0)
      .setTint(0xd9bbff)
      .setAlpha(0.18)
      .setDepth(4)
      .setBlendMode(Phaser.BlendModes.SCREEN);

    this.levelLayer.add(shadow);
    this.levelLayer.add(sprite);
    this.levelLayer.add(glow);
    this.pressureGates.push({ x, y, sprite, shadow, glow, key: gateChar, open: false });
  }

  createDoor(x, y) {
    const baseX = x * TILE_SIZE;
    const baseY = y * TILE_SIZE;

    const frame = this.add.rectangle(baseX + (TILE_SIZE / 2), baseY + (TILE_SIZE / 2), 50, 58, 0x000000)
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0.92);

    const frameInset = this.add.rectangle(baseX + (TILE_SIZE / 2), baseY + (TILE_SIZE / 2), 40, 48, DOOR_CLOSED_FILL)
      .setOrigin(0.5)
      .setDepth(2)
      .setAlpha(DOOR_CLOSED_ALPHA);

    this.levelLayer.add(frame);
    this.levelLayer.add(frameInset);

    this.door = { x, y, frame, frameInset, locked: true };
  }

  spawnShadow() {
    if (this.winBanner.visible || this.isTransitioning) {
      return;
    }

    if (this.getShadowAt(this.playerTile.x, this.playerTile.y)) {
      return;
    }

    const sprite = this.add.image(
      this.playerTile.x * TILE_SIZE,
      this.playerTile.y * TILE_SIZE,
      "player",
    )
      .setOrigin(0)
      .setTint(0x111111)
      .setAlpha(0.4)
      .setDepth(3);

    this.levelLayer.add(sprite);

    const shadow = {
      x: this.playerTile.x,
      y: this.playerTile.y,
      sprite,
    };

    this.shadows.push(shadow);
    this.refreshShadowGates();
    this.refreshPressureGates();

    const shadowLifetime = this.getShadowLifetime();

    this.tweens.add({
      targets: sprite,
      alpha: 0,
      duration: shadowLifetime,
      ease: "Linear",
      onComplete: () => {
        shadow.sprite.destroy();
        this.shadows = this.shadows.filter((item) => item !== shadow);
        this.refreshShadowGates();
        this.refreshPressureGates();
      },
    });
  }

  getShadowLifetime() {
    if (this.levelIndex === 2) {
      return 4300;
    }

    return BASE_SHADOW_LIFETIME;
  }

  getLevelHint(index) {
    const level = LEVELS[index];
    const coinCount = level.map.join("").split("O").length - 1;
    const hasPressurePlate = level.map.some((row) => row.includes("T"));
    const hasShadowSwitch = level.map.some((row) => row.includes("S") || row.includes("s"));

    if (index === 2) {
      return `Make a shadow on the pressure plate around the starting area to open the sealed coin path. Collect all ${coinCount} coins, then reach the door.`;
    }

    if (hasPressurePlate && hasShadowSwitch) {
      return `Use shadows on switches and pressure plates to reach all ${coinCount} coins, then head for the door.`;
    }

    if (hasPressurePlate) {
      return `Leave a shadow on the violet pressure plate to open the sealed coin path. Collect all ${coinCount} coins, then reach the door.`;
    }

    if (hasShadowSwitch) {
      return `Use shadows to hold gates open long enough to collect all ${coinCount} coins, then reach the door.`;
    }

    return `Collect all ${coinCount} coins, then reach the door.`;
  }

  getDirection(key) {
    switch (key) {
      case "arrowup":
      case "w":
        return { x: 0, y: -1, id: "up" };
      case "arrowdown":
      case "s":
        return { x: 0, y: 1, id: "down" };
      case "arrowleft":
      case "a":
        return { x: -1, y: 0, id: "left" };
      case "arrowright":
      case "d":
        return { x: 1, y: 0, id: "right" };
      default:
        return null;
    }
  }

  getMoveRepeatDelay(isRunning) {
    return isRunning ? HOLD_RUN_DELAY : HOLD_MOVE_DELAY;
  }

  formatTime(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  tryMove(dx, dy, isRunning = false, directionId = null) {
    const nextX = this.playerTile.x + dx;
    const nextY = this.playerTile.y + dy;

    if (this.isBlocked(nextX, nextY)) {
      if (this.door && this.door.x === nextX && this.door.y === nextY && this.door.locked) {
        const coinsLeft = this.coins.length - this.collectedCoins;
        this.setHint(`The exit is sealed. Collect ${coinsLeft} more coin${coinsLeft === 1 ? "" : "s"} first.`);
      }

      if (this.lastBlockedDirection !== directionId) {
        this.bumpPlayer(dx, dy, isRunning);
        this.lastBlockedDirection = directionId;
      }

      return;
    }

    this.lastBlockedDirection = null;
    this.playerTile = { x: nextX, y: nextY };
    this.tweenToTile(this.player, nextX, nextY, isRunning ? RUN_DURATION : WALK_DURATION);
    this.collectCoinAt(nextX, nextY);
    this.tryDoor(nextX, nextY);
    this.updateStatus();
  }

  bumpPlayer(dx, dy, isRunning = false) {
    const baseX = this.playerTile.x * TILE_SIZE;
    const baseY = this.playerTile.y * TILE_SIZE;

    this.tweens.killTweensOf(this.player);
    this.player.setPosition(baseX, baseY);

    this.tweens.add({
      targets: this.player,
      x: baseX + (dx * BUMP_DISTANCE),
      y: baseY + (dy * BUMP_DISTANCE),
      duration: isRunning ? RUN_BUMP_DURATION : WALK_BUMP_DURATION,
      yoyo: true,
      ease: "Quad.Out",
    });
  }

  tryDoor(x, y) {
    if (!this.door || this.door.x !== x || this.door.y !== y) {
      return;
    }

    if (this.collectedCoins < this.coins.length) {
      this.setHint(`The door is locked. You still need ${this.coins.length - this.collectedCoins} more coin${this.coins.length - this.collectedCoins === 1 ? "" : "s"}.`);
      return;
    }

    this.isTransitioning = true;
    this.levelElapsedMs = this.time.now - this.levelStartTime;
    this.levelTimes[this.levelIndex] = this.levelElapsedMs;

    if (this.levelIndex < LEVELS.length - 1) {
      this.setHint("Door unlocked. Moving to the next level...");
      this.time.delayedCall(250, () => this.loadLevel(this.levelIndex + 1));
      return;
    }

    this.setHint("Every coin collected. You escaped.");
    const totalTime = this.levelTimes.reduce((sum, item) => sum + (item ?? 0), 0);
    const splitLines = this.levelTimes.map(
      (item, index) => `L${index + 1}: ${this.formatTime(item ?? 0)}`,
    );
    this.winBanner.setText(
      `You Win\n${splitLines.join("\n")}\nTotal: ${this.formatTime(totalTime)}\nPress R to replay`,
    );
    this.winBanner.setVisible(true);
  }

  tweenToTile(target, tileX, tileY, duration = WALK_DURATION) {
    this.tweens.add({
      targets: target,
      x: tileX * TILE_SIZE,
      y: tileY * TILE_SIZE,
      duration,
      ease: "Quad.Out",
    });
  }

  collectCoinAt(x, y) {
    const coin = this.coins.find((item) => !item.collected && item.x === x && item.y === y);
    if (!coin) {
      return;
    }

    coin.collected = true;
    this.collectedCoins += 1;

    this.tweens.add({
      targets: coin.sprite,
      scale: 0,
      alpha: 0,
      duration: 100,
      ease: "Quad.In",
      onComplete: () => coin.sprite.destroy(),
    });

    if (this.collectedCoins === this.coins.length) {
      this.setHint(`All ${this.coins.length} coins collected. Head to the door.`);
    }

    this.refreshDoorState();
  }

  refreshShadowGates() {
    for (const gate of this.shadowGates) {
      const switchKey = Object.keys(SWITCH_TYPES).find((key) => SWITCH_TYPES[key].gateChar === gate.key);
      const gateOpen = this.shadowSwitches.some(
        (tile) => tile.key === switchKey && this.getShadowAt(tile.x, tile.y),
      );
      const type = SWITCH_TYPES[switchKey];

      gate.open = gateOpen;
      gate.sprite.setTint(gateOpen ? type.gateOpenTint : type.gateClosedTint);
      gate.sprite.setAlpha(gateOpen ? 0.35 : 1);
    }
  }

  refreshPressureGates() {
    for (const gate of this.pressureGates) {
      const plateKey = Object.keys(PRESSURE_PLATE_TYPES).find(
        (key) => PRESSURE_PLATE_TYPES[key].gateChar === gate.key,
      );
      const gateOpen = this.shadowPressurePlates.some(
        (tile) => tile.key === plateKey && this.getShadowAt(tile.x, tile.y),
      );
      const type = PRESSURE_PLATE_TYPES[plateKey];

      gate.open = gateOpen;
      gate.sprite.setTint(gateOpen ? type.gateOpenTint : type.gateClosedTint);
      gate.sprite.setAlpha(gateOpen ? 0.3 : 1);
      gate.shadow.setAlpha(gateOpen ? 0.2 : 0.72);
      gate.glow.setAlpha(gateOpen ? 0.42 : 0.18);
    }
  }

  refreshDoorState() {
    if (!this.door) {
      return;
    }

    const unlocked = this.collectedCoins === this.coins.length;
    this.door.locked = !unlocked;
    this.door.frame.setFillStyle(0x000000, unlocked ? 0.76 : 0.92);
    this.door.frameInset.setFillStyle(
      unlocked ? DOOR_OPEN_FILL : DOOR_CLOSED_FILL,
      unlocked ? DOOR_OPEN_ALPHA : DOOR_CLOSED_ALPHA,
    );
  }

  updateStatus() {
    const doorState = this.collectedCoins === this.coins.length ? "open" : "locked";
    if (this.statusIndicator) {
      this.statusIndicator.textContent = `Coins: ${this.collectedCoins}/${this.coins.length} Door: ${doorState} Time: ${this.formatTime(this.levelElapsedMs)}`;
    }
  }

  setHint(message) {
    if (this.hintIndicator) {
      this.hintIndicator.textContent = message;
    }
  }

  isBlocked(x, y) {
    if (x < 0 || y < 0 || x >= this.levelWidth || y >= this.levelHeight) {
      return true;
    }

    const tile = this.board[y][x];
    if (tile === "#") {
      return true;
    }

    if (
      Object.values(SWITCH_TYPES).some((type) => type.gateChar === tile)
      && this.shadowGates.some((gate) => gate.x === x && gate.y === y && !gate.open)
    ) {
      return true;
    }

    if (
      Object.values(PRESSURE_PLATE_TYPES).some((type) => type.gateChar === tile)
      && this.pressureGates.some((gate) => gate.x === x && gate.y === y && !gate.open)
    ) {
      return true;
    }

    if (tile === "D" && this.door?.locked) {
      return true;
    }

    return false;
  }

  getShadowAt(x, y) {
    return this.shadows.find((shadow) => shadow.x === x && shadow.y === y);
  }
}

const config = {
  type: Phaser.AUTO,
  parent: "game",
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: LEVELS[0].map[0].length * TILE_SIZE,
    height: LEVELS[0].map.length * TILE_SIZE,
  },
  scene: SokobanScene,
};

new Phaser.Game(config);
