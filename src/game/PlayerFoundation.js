import * as THREE from 'https://unpkg.com/three@0.164.1/build/three.module.js';

export class PlayerFoundation {
  constructor(scene, pathGenerator) {
    this.scene = scene;
    this.path = pathGenerator;

    this.forwardDistance = 0;
    this.forwardSpeed = 10;
    this.maxSpeed = 22;
    this.acceleration = 0.18;

    this.laneIndex = 0;
    this.targetLaneIndex = 0;
    this.maxLane = 1;

    this.jumpVelocity = 0;
    this.jumpForce = 7;
    this.gravity = 19;
    this.verticalOffset = 0;

    this.slideTimer = 0;
    this.hitCooldown = 0;

    this.input = {
      left: false,
      right: false,
      jump: false,
      slide: false,
    };

    this.model = this.createRunnerModel();
    this.scene.add(this.model);

    this.bindInput();
    this.bindTouchInput();
  }

  reset() {
    this.forwardDistance = 0;
    this.forwardSpeed = 10;
    this.maxSpeed = 22;
    this.acceleration = 0.18;
    this.laneIndex = 0;
    this.targetLaneIndex = 0;
    this.jumpVelocity = 0;
    this.verticalOffset = 0;
    this.slideTimer = 0;
    this.hitCooldown = 0;
    this.model.position.set(0, 1, 0);
  }

  createRunnerModel() {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.38, 1.0, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xd7dfde, roughness: 0.35, metalness: 0.15 }),
    );
    body.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xefd3a6, roughness: 0.65, metalness: 0.0 }),
    );
    head.position.y = 0.94;
    head.castShadow = true;

    group.add(body, head);
    group.position.set(0, 1, 0);

    return group;
  }

  bindInput() {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') this.input.left = true;
      if (event.code === 'ArrowRight' || event.code === 'KeyD') this.input.right = true;
      if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') this.input.jump = true;
      if (event.code === 'ArrowDown' || event.code === 'KeyS') this.input.slide = true;
    });
  }

  bindTouchInput() {
    let touchStartX = 0;
    let touchStartY = 0;

    window.addEventListener('touchstart', (event) => {
      if (!event.touches[0]) return;
      touchStartX = event.touches[0].clientX;
      touchStartY = event.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchend', (event) => {
      if (!event.changedTouches[0]) return;
      const dx = event.changedTouches[0].clientX - touchStartX;
      const dy = event.changedTouches[0].clientY - touchStartY;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 28) this.input.right = true;
        else if (dx < -28) this.input.left = true;
      } else {
        if (dy < -24) this.input.jump = true;
        else if (dy > 24) this.input.slide = true;
      }
    }, { passive: true });
  }

  processInput() {
    if (this.input.left) {
      this.targetLaneIndex = Math.max(-this.maxLane, this.targetLaneIndex - 1);
      this.input.left = false;
    }

    if (this.input.right) {
      this.targetLaneIndex = Math.min(this.maxLane, this.targetLaneIndex + 1);
      this.input.right = false;
    }

    if (this.input.jump) {
      if (this.verticalOffset <= 0.001) {
        this.jumpVelocity = this.jumpForce;
      }
      this.input.jump = false;
    }

    if (this.input.slide && this.verticalOffset <= 0.001) {
      this.slideTimer = 0.62;
      this.input.slide = false;
    }
  }

  setSpeedProfile(multiplier) {
    this.maxSpeed = 22 + multiplier * 6;
    this.acceleration = 0.18 + multiplier * 0.08;
  }

  applyHitPenalty() {
    if (this.hitCooldown > 0) return;

    this.forwardSpeed = Math.max(8, this.forwardSpeed - 2.6);
    this.hitCooldown = 0.9;
  }

  getState() {
    return {
      lane: this.laneIndex,
      distance: this.forwardDistance,
      speed: this.forwardSpeed,
      isJumping: this.verticalOffset > 0.45,
      isSliding: this.slideTimer > 0.05,
    };
  }

  update(deltaTime) {
    this.processInput();

    this.forwardSpeed = Math.min(this.maxSpeed, this.forwardSpeed + this.acceleration * deltaTime * 60);
    this.forwardDistance += this.forwardSpeed * deltaTime;
    this.path.advance(this.forwardDistance);

    this.laneIndex = THREE.MathUtils.lerp(this.laneIndex, this.targetLaneIndex, Math.min(1, deltaTime * 13));

    this.jumpVelocity -= this.gravity * deltaTime;
    this.verticalOffset += this.jumpVelocity * deltaTime;
    if (this.verticalOffset < 0) {
      this.verticalOffset = 0;
      this.jumpVelocity = 0;
    }

    this.slideTimer = Math.max(0, this.slideTimer - deltaTime);
    this.hitCooldown = Math.max(0, this.hitCooldown - deltaTime);

    const worldPos = this.path.worldPositionFor(this.forwardDistance, this.laneIndex);
    const slideDrop = this.slideTimer > 0 ? -0.35 : 0;
    this.model.position.set(worldPos.x, 1 + this.verticalOffset + slideDrop, worldPos.z);

    const lookAhead = this.path.worldPositionFor(this.forwardDistance + 1.5, this.laneIndex);
    this.model.lookAt(lookAhead.x, 1 + this.verticalOffset + slideDrop, lookAhead.z);

    const pitch = this.slideTimer > 0 ? 0.9 : 0;
    this.model.rotation.x = THREE.MathUtils.lerp(this.model.rotation.x, pitch, Math.min(1, deltaTime * 15));

    return this.getState();
  }
}
