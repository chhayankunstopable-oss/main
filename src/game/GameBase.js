import * as THREE from 'https://unpkg.com/three@0.164.1/build/three.module.js';
import { TemplePathGenerator } from './TemplePathGenerator.js';
import { PlayerFoundation } from './PlayerFoundation.js';
import { RunContentSystem } from './RunContentSystem.js';

export class GameBase {
  constructor(container) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a1620);
    this.scene.fog = new THREE.Fog(0x0a1620, 20, 160);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 400);

    this.clock = new THREE.Clock();

    this.gameOver = false;
    this.paused = false;
    this.score = 0;
    this.coins = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.monsterGap = 8.5;
    this.difficulty = 1;
    this.bestScore = Number(localStorage.getItem('temple_best_score') || 0);

    this.activeEffects = {
      shield: false,
      boostTimer: 0,
    };

    this.hud = {
      score: document.getElementById('score'),
      coins: document.getElementById('coins'),
      speed: document.getElementById('speed'),
      danger: document.getElementById('danger'),
      combo: document.getElementById('combo'),
      effect: document.getElementById('effect'),
      best: document.getElementById('best'),
      over: document.getElementById('game-over'),
      finalStats: document.getElementById('final-stats'),
      restartBtn: document.getElementById('restart-btn'),
      pauseBtn: document.getElementById('pause-btn'),
      pauseTag: document.getElementById('pause-tag'),
    };

    this.setupLighting();
    this.setupAtmosphere();
    this.setupSky();

    this.path = new TemplePathGenerator(this.scene, { segmentLength: 8, maxSegments: 45, turnChance: 0.25 });
    this.path.initialize(42);

    this.content = new RunContentSystem(this.scene, this.path);
    this.player = new PlayerFoundation(this.scene, this.path);
    this.monster = this.createMonster();

    this.shieldBubble = this.createShieldBubble();

    this.hud.restartBtn?.addEventListener('click', () => this.resetGame());
    this.hud.pauseBtn?.addEventListener('click', () => this.togglePause());
    window.addEventListener('keydown', (event) => {
      if (event.code === 'KeyP') this.togglePause();
    });
    window.addEventListener('resize', () => this.onResize());
  }

  setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x1a1307, 0.62);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(0xffe2ba, 1.2);
    this.sun.position.set(20, 35, 15);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 180;
    this.sun.shadow.camera.left = -55;
    this.sun.shadow.camera.right = 55;
    this.sun.shadow.camera.top = 55;
    this.sun.shadow.camera.bottom = -55;
    this.scene.add(this.sun);
  }

  setupSky() {
    const skyGeo = new THREE.SphereGeometry(290, 40, 30);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(0x2d4355) },
        bottomColor: { value: new THREE.Color(0x0a1620) },
        offset: { value: 10 },
        exponent: { value: 0.9 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.sky);
  }

  setupAtmosphere() {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(280, 80),
      new THREE.MeshStandardMaterial({ color: 0x21382b, roughness: 1.0, metalness: 0.0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.03;
    ground.receiveShadow = true;
    this.scene.add(ground);

    for (let i = 0; i < 24; i += 1) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.6 + Math.random() * 2.8, 0),
        new THREE.MeshStandardMaterial({ color: 0x5f4f3a, roughness: 0.95, metalness: 0.01 }),
      );
      const angle = (Math.PI * 2 * i) / 24;
      const radius = 22 + Math.random() * 95;
      rock.position.set(Math.cos(angle) * radius, -0.2 + Math.random() * 6, Math.sin(angle) * radius - 45);
      rock.scale.set(1.1, 1.8, 1.1);
      rock.castShadow = true;
      this.scene.add(rock);
    }

    this.particleField = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({ color: 0x9ed7a7, size: 0.16, transparent: true, opacity: 0.45 }),
    );
    const particleCount = 360;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 220;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 220 - 60;
    }
    this.particleField.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.scene.add(this.particleField);

    const templeGate = new THREE.Mesh(
      new THREE.BoxGeometry(12, 8, 5),
      new THREE.MeshStandardMaterial({ color: 0x60533a, roughness: 0.92, metalness: 0.02 }),
    );
    templeGate.position.set(0, 3, 22);
    templeGate.castShadow = true;
    this.scene.add(templeGate);

    const torchOffsets = [-4.8, 4.8];
    for (const x of torchOffsets) {
      const torch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 1.8, 7),
        new THREE.MeshStandardMaterial({ color: 0x3f2c1e, roughness: 0.88, metalness: 0.06 }),
      );
      torch.position.set(x, 2.1, 19.8);
      torch.castShadow = true;
      this.scene.add(torch);

      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xff9b4a, emissive: 0xff6328, emissiveIntensity: 0.8, roughness: 0.4 }),
      );
      flame.position.set(x, 3.1, 19.8);
      this.scene.add(flame);

      const light = new THREE.PointLight(0xff8a4c, 1.2, 17, 2);
      light.position.copy(flame.position);
      this.scene.add(light);
    }
  }

  createMonster() {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0x3b2e1f, roughness: 0.85, metalness: 0.03 }),
    );
    body.castShadow = true;
    group.add(body);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x77f66d, emissive: 0x3ca53a, emissiveIntensity: 0.8 }),
    );
    eye.position.set(0, 0.15, 0.78);
    group.add(eye);

    for (let i = 0; i < 4; i += 1) {
      const claw = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.9, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f3c29, roughness: 0.9, metalness: 0.02 }),
      );
      claw.rotation.x = Math.PI / 2;
      const side = i % 2 ? 1 : -1;
      const depth = i < 2 ? 0.45 : -0.45;
      claw.position.set(side * 0.95, -0.45, depth);
      group.add(claw);
    }

    this.scene.add(group);
    return group;
  }

  createShieldBubble() {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 18, 18),
      new THREE.MeshStandardMaterial({
        color: 0x60d8ff,
        emissive: 0x1c6388,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.15,
        transparent: true,
        opacity: 0.22,
      }),
    );
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  togglePause() {
    if (this.gameOver) return;
    this.paused = !this.paused;
    if (this.hud.pauseTag) this.hud.pauseTag.textContent = this.paused ? 'Paused' : 'Running';
    if (this.hud.pauseBtn) this.hud.pauseBtn.textContent = this.paused ? 'Resume (P)' : 'Pause (P)';
  }

  resetGame() {
    this.gameOver = false;
    this.paused = false;
    this.score = 0;
    this.coins = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.monsterGap = 8.5;
    this.difficulty = 1;
    this.activeEffects.shield = false;
    this.activeEffects.boostTimer = 0;

    this.path.clearSegments();
    this.path.direction.set(0, 0, -1);
    this.path.currentAnchor.set(0, 0, 0);
    this.path.initialize(42);

    this.content.clear();
    this.player.reset();

    if (this.hud.pauseTag) this.hud.pauseTag.textContent = 'Running';
    if (this.hud.pauseBtn) this.hud.pauseBtn.textContent = 'Pause (P)';
    this.hud.over?.classList.remove('show');
  }

  applyPowerup(type) {
    if (type === 'shield') {
      this.activeEffects.shield = true;
      this.monsterGap = Math.min(14, this.monsterGap + 1.2);
    }

    if (type === 'boost') {
      this.activeEffects.boostTimer = 4.5;
      this.monsterGap = Math.min(16, this.monsterGap + 2.2);
      this.player.forwardSpeed += 2.5;
    }
  }

  processGameplay(playerState, delta) {
    this.difficulty = 1 + Math.min(1.8, playerState.distance / 520);
    this.player.setSpeedProfile(this.difficulty * 0.35 + (this.activeEffects.boostTimer > 0 ? 0.9 : 0));

    this.content.update(playerState.distance, this.difficulty);

    const collected = this.content.collectNearbyCoins(playerState.distance, playerState.lane);
    if (collected > 0) {
      this.coins += collected;
      this.comboTimer = 1.3;
      this.combo = Math.min(6, this.combo + collected * 0.25);
      this.score += collected * 10 * this.combo;
      this.monsterGap = Math.min(14, this.monsterGap + collected * 0.12);
    }

    const powerup = this.content.collectPowerup(playerState.distance, playerState.lane);
    if (powerup) {
      this.applyPowerup(powerup);
      this.score += 70;
    }

    const obstacle = this.content.nearestObstacleHit(playerState.distance, playerState.lane, playerState);
    if (obstacle) {
      if (this.activeEffects.shield) {
        this.activeEffects.shield = false;
        this.monsterGap = Math.max(2.2, this.monsterGap - 0.5);
      } else {
        this.player.applyHitPenalty();
        this.monsterGap = Math.max(2.2, this.monsterGap - 1.8);
        this.score = Math.max(0, this.score - 30);
      }
      this.combo = 1;
      this.comboTimer = 0;
      this.content.removeObstacle(obstacle);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) this.combo = Math.max(1, this.combo - 0.75);
    }

    if (this.activeEffects.boostTimer > 0) {
      this.activeEffects.boostTimer = Math.max(0, this.activeEffects.boostTimer - delta);
    }

    this.score += playerState.speed * delta * (3.0 + this.combo * 0.2);
    this.monsterGap -= delta * (0.08 + this.difficulty * 0.04);

    if (this.monsterGap <= 1.2) {
      this.endRun();
    }
  }

  updateHUD(playerState) {
    this.hud.score.textContent = Math.floor(this.score).toString();
    this.hud.coins.textContent = this.coins.toString();
    this.hud.speed.textContent = playerState.speed.toFixed(1);
    this.hud.danger.textContent = this.monsterGap.toFixed(1);
    this.hud.combo.textContent = `${this.combo.toFixed(1)}x`;
    this.hud.best.textContent = this.bestScore.toString();

    const active = [];
    if (this.activeEffects.shield) active.push('Shield');
    if (this.activeEffects.boostTimer > 0) active.push(`Boost ${this.activeEffects.boostTimer.toFixed(1)}s`);
    this.hud.effect.textContent = active.length ? active.join(' | ') : 'None';
  }

  updateMonster(delta) {
    const chaseDistance = Math.max(0, this.player.forwardDistance - this.monsterGap);
    const pos = this.path.worldPositionFor(chaseDistance, this.player.laneIndex * 0.7);
    const look = this.path.worldPositionFor(chaseDistance + 2.2, this.player.laneIndex * 0.7);

    this.monster.position.lerp(new THREE.Vector3(pos.x, 0.8, pos.z), Math.min(1, delta * 10));
    this.monster.lookAt(look.x, 1.2, look.z);

    const t = performance.now() * 0.01;
    this.monster.position.y += Math.sin(t) * 0.09;
    this.monster.scale.setScalar(1 + Math.sin(t * 1.3) * 0.03);
  }

  updateVisualAtmosphere(delta) {
    const positions = this.particleField.geometry.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
      positions.array[i * 3 + 2] += delta * 1.8;
      if (positions.array[i * 3 + 2] > 80) positions.array[i * 3 + 2] = -160;
    }
    positions.needsUpdate = true;

    const dayBlend = (Math.sin(performance.now() * 0.00005) + 1) * 0.5;
    this.sun.intensity = 1.0 + dayBlend * 0.4;
  }

  updateShieldVisual() {
    this.shieldBubble.visible = this.activeEffects.shield;
    if (!this.activeEffects.shield) return;

    this.shieldBubble.position.copy(this.player.model.position);
    this.shieldBubble.position.y += 0.15;
  }

  endRun() {
    this.gameOver = true;
    this.bestScore = Math.max(this.bestScore, Math.floor(this.score));
    localStorage.setItem('temple_best_score', String(this.bestScore));
    this.hud.finalStats.textContent = `Score: ${Math.floor(this.score)} | Coins: ${this.coins} | Best: ${this.bestScore}`;
    this.hud.over?.classList.add('show');
  }

  start() {
    this.renderer.setAnimationLoop(() => this.update());
  }

  update() {
    const delta = Math.min(this.clock.getDelta(), 1 / 20);

    if (!this.gameOver && !this.paused) {
      const state = this.player.update(delta);
      this.processGameplay(state, delta);
      this.updateHUD(state);
    }

    this.updateMonster(delta);
    this.updateShieldVisual();
    this.updateVisualAtmosphere(delta);

    const playerPos = this.player.model.position;
    const lookPos = this.path.worldPositionFor(this.player.forwardDistance + 11, this.player.laneIndex);

    const camTarget = new THREE.Vector3(playerPos.x, playerPos.y + 2.8, playerPos.z + 7.8);
    this.camera.position.lerp(camTarget, Math.min(1, delta * 4.5));
    this.camera.lookAt(lookPos.x, 1.6, lookPos.z);

    this.renderer.render(this.scene, this.camera);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
