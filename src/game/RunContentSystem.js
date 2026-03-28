import * as THREE from 'https://unpkg.com/three@0.164.1/build/three.module.js';

const OBSTACLE_TYPES = ['block', 'low', 'high'];
const POWERUP_TYPES = ['shield', 'boost'];

export class RunContentSystem {
  constructor(scene, path) {
    this.scene = scene;
    this.path = path;
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
    this.spawnCursor = 0;

    this.group = new THREE.Group();
    this.group.name = 'run-content';
    this.scene.add(this.group);

    this.obstacleMat = new THREE.MeshStandardMaterial({ color: 0x7b5f3f, roughness: 0.95, metalness: 0.03 });
    this.coinMat = new THREE.MeshStandardMaterial({ color: 0xffcf43, roughness: 0.25, metalness: 0.8, emissive: 0x432900 });
    this.shieldMat = new THREE.MeshStandardMaterial({ color: 0x60d8ff, roughness: 0.2, metalness: 0.7, emissive: 0x164055 });
    this.boostMat = new THREE.MeshStandardMaterial({ color: 0xff7f37, roughness: 0.22, metalness: 0.75, emissive: 0x4d1e06 });
    this.flameMat = new THREE.MeshStandardMaterial({ color: 0xff9f51, emissive: 0xff712f, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.05 });
  }

  clear() {
    for (const item of [...this.obstacles, ...this.coins, ...this.powerups]) {
      this.group.remove(item.mesh);
      if (item.mesh.geometry) item.mesh.geometry.dispose();
      if (item.light) this.group.remove(item.light);
    }
    this.obstacles.length = 0;
    this.coins.length = 0;
    this.powerups.length = 0;
    this.spawnCursor = 0;
  }

  update(playerDistance, difficulty = 1) {
    const leadMin = playerDistance + 20;
    const leadMax = playerDistance + 180;

    this.spawnAhead(leadMin, leadMax, difficulty);
    this.despawnBehind(playerDistance - 10);

    const time = performance.now() * 0.001;
    for (const coin of this.coins) {
      coin.mesh.rotation.y += 0.08;
      coin.mesh.position.y = coin.baseY + Math.sin(time * 6 + coin.seed) * 0.06;
    }

    for (const power of this.powerups) {
      power.mesh.rotation.y += 0.03;
      power.mesh.rotation.x += 0.01;
      power.mesh.position.y = power.baseY + Math.sin(time * 5 + power.seed) * 0.12;
      if (power.light) {
        power.light.position.copy(power.mesh.position);
        power.light.intensity = 0.6 + Math.sin(time * 8 + power.seed) * 0.2;
      }
    }
  }

  spawnAhead(minDistance, maxDistance, difficulty) {
    const spacing = this.path.segmentLength;
    this.spawnCursor = Math.max(this.spawnCursor, minDistance);
    const obstacleChance = Math.min(0.64, 0.35 + difficulty * 0.08);

    for (let distance = this.spawnCursor; distance < maxDistance; distance += spacing) {
      if (Math.random() < obstacleChance) {
        this.spawnObstacle(distance);
      }
      if (Math.random() < 0.84) {
        this.spawnCoinLine(distance + spacing * 0.25);
      }
      if (Math.random() < 0.08) {
        this.spawnPowerup(distance + spacing * 0.5);
      }
    }

    this.spawnCursor = Math.max(this.spawnCursor, maxDistance);
  }

  spawnObstacle(distance) {
    const lane = Math.floor(Math.random() * 3) - 1;
    const type = OBSTACLE_TYPES[Math.floor(Math.random() * OBSTACLE_TYPES.length)];

    let geometry;
    let y = 0.6;

    if (type === 'low') {
      geometry = new THREE.BoxGeometry(1.4, 0.75, 0.7);
      y = 0.4;
    } else if (type === 'high') {
      geometry = new THREE.BoxGeometry(1.5, 1.6, 0.9);
      y = 1.0;
    } else {
      geometry = new THREE.BoxGeometry(1.5, 1.2, 1.0);
      y = 0.7;
    }

    const mesh = new THREE.Mesh(geometry, this.obstacleMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const pos = this.path.worldPositionFor(distance, lane);
    mesh.position.set(pos.x, y, pos.z);

    const lookAt = this.path.worldPositionFor(distance + 1, lane);
    mesh.lookAt(lookAt.x, y, lookAt.z);

    this.group.add(mesh);
    this.obstacles.push({ distance, lane, type, mesh });
  }

  spawnCoinLine(startDistance) {
    const lane = Math.floor(Math.random() * 3) - 1;
    const count = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i += 1) {
      const distance = startDistance + i * 1.3;
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.08, 8, 16), this.coinMat);
      const pos = this.path.worldPositionFor(distance, lane);
      const y = 1.25 + (i % 2 ? 0.12 : 0);
      mesh.position.set(pos.x, y, pos.z);
      mesh.rotation.x = Math.PI / 2;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.coins.push({ distance, lane, mesh, baseY: y, seed: Math.random() * 1000 });
    }
  }

  spawnPowerup(distance) {
    const lane = Math.floor(Math.random() * 3) - 1;
    const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    const material = type === 'shield' ? this.shieldMat : this.boostMat;

    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), material);
    const pos = this.path.worldPositionFor(distance, lane);
    mesh.position.set(pos.x, 1.35, pos.z);
    mesh.castShadow = true;

    const light = new THREE.PointLight(type === 'shield' ? 0x50d4ff : 0xff8a42, 0.65, 5.5, 2.0);
    light.position.copy(mesh.position);

    this.group.add(mesh, light);
    this.powerups.push({ distance, lane, type, mesh, light, baseY: 1.35, seed: Math.random() * 1000 });
  }

  despawnBehind(minDistance) {
    this.obstacles = this.obstacles.filter((obstacle) => {
      if (obstacle.distance < minDistance) {
        this.group.remove(obstacle.mesh);
        obstacle.mesh.geometry.dispose();
        return false;
      }
      return true;
    });

    this.coins = this.coins.filter((coin) => {
      if (coin.distance < minDistance) {
        this.group.remove(coin.mesh);
        coin.mesh.geometry.dispose();
        return false;
      }
      return true;
    });

    this.powerups = this.powerups.filter((powerup) => {
      if (powerup.distance < minDistance) {
        this.group.remove(powerup.mesh);
        powerup.mesh.geometry.dispose();
        if (powerup.light) this.group.remove(powerup.light);
        return false;
      }
      return true;
    });
  }

  collectNearbyCoins(distance, lane, radius = 0.65) {
    let count = 0;
    this.coins = this.coins.filter((coin) => {
      const hit = Math.abs(coin.distance - distance) < 0.9 && Math.abs(coin.lane - lane) < radius;
      if (hit) {
        this.group.remove(coin.mesh);
        coin.mesh.geometry.dispose();
        count += 1;
      }
      return !hit;
    });

    return count;
  }

  collectPowerup(distance, lane, radius = 0.6) {
    let found = null;

    this.powerups = this.powerups.filter((powerup) => {
      const hit = Math.abs(powerup.distance - distance) < 0.9 && Math.abs(powerup.lane - lane) < radius;
      if (hit && !found) {
        found = powerup.type;
        this.group.remove(powerup.mesh);
        powerup.mesh.geometry.dispose();
        if (powerup.light) this.group.remove(powerup.light);
        return false;
      }
      return true;
    });

    return found;
  }

  nearestObstacleHit(distance, lane, playerState) {
    for (const obstacle of this.obstacles) {
      const closeDistance = Math.abs(obstacle.distance - distance) < 0.8;
      const closeLane = Math.abs(obstacle.lane - lane) < 0.55;
      if (!closeDistance || !closeLane) continue;

      if (obstacle.type === 'low' && playerState.isJumping) continue;
      if (obstacle.type === 'high' && playerState.isSliding) continue;

      return obstacle;
    }
    return null;
  }

  removeObstacle(target) {
    this.obstacles = this.obstacles.filter((obstacle) => {
      if (obstacle === target) {
        this.group.remove(obstacle.mesh);
        obstacle.mesh.geometry.dispose();
        return false;
      }
      return true;
    });
  }
}
