import * as THREE from 'https://unpkg.com/three@0.164.1/build/three.module.js';

const TURN_LEFT = new THREE.Vector3(-1, 0, 0);
const TURN_RIGHT = new THREE.Vector3(1, 0, 0);

export class TemplePathGenerator {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.segmentLength = options.segmentLength ?? 8;
    this.segmentWidth = options.segmentWidth ?? 7;
    this.laneWidth = this.segmentWidth / 3;
    this.maxSegments = options.maxSegments ?? 36;
    this.turnChance = options.turnChance ?? 0.25;

    this.direction = new THREE.Vector3(0, 0, -1);
    this.currentAnchor = new THREE.Vector3(0, 0, 0);
    this.segments = [];

    this.segmentGroup = new THREE.Group();
    this.segmentGroup.name = 'temple-segments';
    this.scene.add(this.segmentGroup);

    this.pathMaterial = new THREE.MeshStandardMaterial({
      color: 0x6f5f42,
      roughness: 0.9,
      metalness: 0.05,
    });

    this.wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x5d4f39,
      roughness: 0.95,
      metalness: 0.02,
    });

    this.pillarMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a7a55,
      roughness: 0.85,
      metalness: 0.03,
    });

    this.vineMaterial = new THREE.MeshStandardMaterial({
      color: 0x355f37,
      roughness: 0.98,
      metalness: 0.0,
    });
  }

  initialize(initialSegments = 28) {
    for (let i = 0; i < initialSegments; i += 1) {
      this.addSegment();
    }
  }

  clearSegments() {
    while (this.segments.length > 0) {
      const segment = this.segments.pop();
      this.segmentGroup.remove(segment.group);
      segment.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
    }
  }

  addSegment(forceDirection = null) {
    const segmentCenter = this.currentAnchor.clone().addScaledVector(this.direction, this.segmentLength * 0.5);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(this.segmentWidth, 1, this.segmentLength),
      this.pathMaterial,
    );
    base.position.copy(segmentCenter);
    base.position.y = -0.5;
    base.lookAt(segmentCenter.clone().add(this.direction));
    base.receiveShadow = true;
    base.castShadow = true;

    const edgeHeight = 1.4;
    const leftWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, edgeHeight, this.segmentLength),
      this.wallMaterial,
    );
    leftWall.position.copy(segmentCenter);
    leftWall.position.y = edgeHeight * 0.5;
    leftWall.position.add(new THREE.Vector3().crossVectors(this.direction, new THREE.Vector3(0, 1, 0)).multiplyScalar(this.segmentWidth * 0.5));
    leftWall.lookAt(leftWall.position.clone().add(this.direction));
    leftWall.receiveShadow = true;
    leftWall.castShadow = true;

    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, edgeHeight, this.segmentLength),
      this.wallMaterial,
    );
    rightWall.position.copy(segmentCenter);
    rightWall.position.y = edgeHeight * 0.5;
    rightWall.position.add(new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.direction).multiplyScalar(this.segmentWidth * 0.5));
    rightWall.lookAt(rightWall.position.clone().add(this.direction));
    rightWall.receiveShadow = true;
    rightWall.castShadow = true;

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 2.8, 8),
      this.pillarMaterial,
    );
    pillar.position.copy(segmentCenter);
    pillar.position.y = 1.4;
    pillar.position.add(new THREE.Vector3().crossVectors(this.direction, new THREE.Vector3(0, 1, 0)).multiplyScalar((Math.random() > 0.5 ? 1 : -1) * (this.segmentWidth * 0.35)));
    pillar.castShadow = true;

    const vine = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.07, 7, 9),
      this.vineMaterial,
    );
    vine.position.copy(pillar.position);
    vine.position.y += 0.55;
    vine.rotation.x = Math.PI / 2;

    const group = new THREE.Group();
    group.add(base, leftWall, rightWall, pillar, vine);
    this.segmentGroup.add(group);

    const laneBasis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.direction).normalize();

    this.segments.push({
      group,
      center: segmentCenter.clone(),
      direction: this.direction.clone(),
      laneBasis,
      start: this.currentAnchor.clone(),
      end: this.currentAnchor.clone().addScaledVector(this.direction, this.segmentLength),
    });

    this.currentAnchor.addScaledVector(this.direction, this.segmentLength);

    const nextDirection = forceDirection ?? this.pickNextDirection();
    this.direction.copy(nextDirection);

    while (this.segments.length > this.maxSegments) {
      const old = this.segments.shift();
      this.segmentGroup.remove(old.group);
      old.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
    }
  }

  pickNextDirection() {
    if (Math.random() > this.turnChance || this.segments.length < 4) {
      return this.direction.clone();
    }

    const turn = Math.random() > 0.5 ? TURN_LEFT : TURN_RIGHT;
    const dir = this.direction.clone();

    if (Math.abs(dir.x) > 0.001) {
      return new THREE.Vector3(0, 0, Math.sign(dir.x) * (turn === TURN_LEFT ? 1 : -1));
    }

    return new THREE.Vector3(Math.sign(dir.z) * (turn === TURN_LEFT ? -1 : 1), 0, 0);
  }

  advance(distanceTravelled) {
    const safetyBuffer = 14;
    const needed = Math.ceil(distanceTravelled / this.segmentLength) + safetyBuffer;
    while (this.segments.length < this.maxSegments && this.segments.length < needed) {
      this.addSegment();
    }
  }

  worldPositionFor(distanceTravelled, laneIndex = 0) {
    const segmentIndex = Math.floor(distanceTravelled / this.segmentLength);
    const segment = this.segments[Math.min(segmentIndex, this.segments.length - 1)];

    if (!segment) {
      return new THREE.Vector3(0, 0, 0);
    }

    const t = (distanceTravelled % this.segmentLength) / this.segmentLength;
    const pathPoint = segment.start.clone().lerp(segment.end, t);

    const laneOffset = laneIndex * this.laneWidth;
    pathPoint.addScaledVector(segment.laneBasis, laneOffset);

    return pathPoint;
  }
}
