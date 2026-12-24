import { ParticleSystem } from './particles.js';

const TWO_PI = Math.PI * 2;

const LEVEL1_ORES = [
  { id: 'COPPER', label: 'COPPER', color: '#ff8a5c' },
  { id: 'GOLD', label: 'GOLD', color: '#f7d98b' },
];

const LEVEL2_INNER_ORES = [
  { id: 'COPPER', label: 'COPPER', color: '#ff8a5c' },
  { id: 'GOLD', label: 'GOLD', color: '#f7d98b' },
];

const LEVEL2_OUTER_ORES = [
  { id: 'GOLD', label: 'GOLD', color: '#f7d98b' },
  { id: 'COBALT', label: 'COBALT', color: '#7aa7ff' },
  { id: 'COPPER', label: 'COPPER', color: '#ff8a5c' },
];

const LEVEL3_PLUS_INNER_ORES = [
  { id: 'AETHER', label: 'AETHER', color: '#4de2d1' },
  { id: 'COPPER', label: 'COPPER', color: '#ff8a5c' },
];

const LEVEL3_PLUS_OUTER_ORES = [
  { id: 'GOLD', label: 'GOLD', color: '#f7d98b' },
  { id: 'COBALT', label: 'COBALT', color: '#7aa7ff' },
  { id: 'COPPER', label: 'COPPER', color: '#ff8a5c' },
  { id: 'AETHER', label: 'AETHER', color: '#4de2d1' },
];

export class OrreryCentrifuge {
  constructor() {
    this.particles = new ParticleSystem(200);
    this.reset();
  }

  reset(levelIndex = 0) {
    this.levelIndex = levelIndex;
    this.omega = 6.5; // rad/s (~62 RPM initial spin)
    this.angle = 0;
    this.epicycleAngle = 0;
    this.ringAngles = [0, 1.2, 2.5];
    this.phaseOffset = 0;
    this.innerPhaseOffset = 0;
    this.rpm = (this.omega * 60) / TWO_PI;

    this.harmonicMinRpm = 85;
    this.harmonicMaxRpm = 155;
    this.overloadRpm = 175;
    this.stallRpm = 42;

    this.debris = [];
    this.ripples = [];
    this.feedbacks = [];
    this.tideDirection = 1; // +1 = FLOOD (CW), -1 = EBB (CCW)
    this.tideCurrent = 1; // smoothly interpolated current
    this.tideTimer = 18;
    this.armDirection = 1;
    this.armCurrent = 1;
    this.armReversalTimer = 12;
    const oreCounts = [10, 12, 16, 18, 20];
    this.mixedCores = this._createMixedCores(oreCounts[levelIndex] || 10);
    this.oresCollected = 0;
    this.oresRemaining = this.mixedCores.length;
    this.launchTimer = 2.0;
    this.spawnTimer = 1.6;
    this.pulsePhase = 0;
    this.shake = 0;
    this.particles.clear();
  }

  _getLanePool(lane) {
    if (this.levelIndex === 0) return LEVEL1_ORES;
    if (this.levelIndex === 1) {
      return lane === 0 ? LEVEL2_INNER_ORES : LEVEL2_OUTER_ORES;
    }
    return lane === 0 ? LEVEL3_PLUS_INNER_ORES : LEVEL3_PLUS_OUTER_ORES;
  }

  _createMixedCores(count) {
    const cores = [];
    for (let i = 0; i < count; i++) {
      if (this.levelIndex >= 1) {
        const lane = i % 2; // 0 = inner lane, 1 = outer lane
        const pool = this._getLanePool(lane);
        const ore = pool[Math.floor(i / 2) % pool.length];
        cores.push({
          type: ore,
          lane,
          angle: (TWO_PI * i) / count,
          radiusFactor: lane === 0 ? 0.13 : 0.19,
        });
      } else {
        const ore = LEVEL1_ORES[i % LEVEL1_ORES.length];
        cores.push({
          type: ore,
          lane: 1,
          angle: (TWO_PI * i) / count,
          radiusFactor: 0.12 + (i % 3) * 0.04,
        });
      }
    }
    return cores;
  }

  update(dt, input, state, width, height) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const baseRadius = Math.min(width, height) * 0.34;

    // Steady, beginner-friendly automatic centrifuge rotation
    this.omega = 1.6;
    if (this.levelIndex >= 2) {
      this.tideTimer -= dt;
      if (this.tideTimer <= 0) {
        this.tideDirection *= -1;
        this.tideTimer = 18;
      }
      this.tideCurrent += (this.tideDirection - this.tideCurrent) * 2.5 * dt;
    }

    // Level 4+: Retrograde Planetary Arm Reversal
    if (this.levelIndex >= 3) {
      this.armReversalTimer -= dt;
      if (this.armReversalTimer <= 0) {
        this.armDirection *= -1;
        this.armReversalTimer = 12;
      }
      this.armCurrent += (this.armDirection - this.armCurrent) * Math.min(1, 2.5 * dt);
    }

    this.rpm = (this.omega * 60) / TWO_PI;

    // Simple collector ring rotation (A/D, Left/Right, or Mouse)
    const phaseDir = input.getPhaseShift();
    if (phaseDir !== 0) {
      this.phaseOffset += phaseDir * 3.2 * dt;
    } else if (input.pointerX !== 0 || input.pointerY !== 0) {
      const targetAngle = Math.atan2(input.pointerY - cy, input.pointerX - cx);
      let diff = ((targetAngle - this.phaseOffset + Math.PI) % TWO_PI) - Math.PI;
      if (diff < -Math.PI) diff += TWO_PI;
      this.phaseOffset += diff * Math.min(1, 6.5 * dt);
    }

    // Independent inner lane phase shift (Q / E)
    const innerDir = input.getInnerPhaseShift();
    if (innerDir !== 0) {
      this.innerPhaseOffset += innerDir * 3.4 * dt;
    }
    this.angle = (this.angle + this.omega * dt) % TWO_PI;
    this.epicycleAngle = (this.epicycleAngle + this.omega * 1.65 * (this.levelIndex >= 3 ? this.armCurrent : 1) * dt) % TWO_PI;
    this.ringAngles[0] = (this.ringAngles[0] + this.omega * 0.65 * dt) % TWO_PI;
    this.ringAngles[1] = (this.ringAngles[1] - this.omega * 0.45 * dt) % TWO_PI;
    this.ringAngles[2] = (this.ringAngles[2] + this.omega * 0.25 * dt) % TWO_PI;
    this.pulsePhase += dt * 2.5;

    // Launch mixed cores outward from the epicycle arm
    this.launchTimer -= dt;
    if (this.launchTimer <= 0 && this.mixedCores.length > 0) {
      const progress = this.oresCollected / Math.max(1, this.oresCollected + this.oresRemaining);
      const levelSpeeds = [42, 50, 52, 56, 64];
      const baseSpeed = levelSpeeds[this.levelIndex] || 42;
      this.launchTimer = Math.max(1.25, 2.5 - this.levelIndex * 0.12 - progress * 0.35);
      const core = this.mixedCores.pop();
      const launchAngle = this.angle + this.epicycleAngle * 0.35;
      this.debris.push({
        theta: launchAngle,
        dist: baseRadius * 0.28,
        speed: -(baseSpeed + progress * 10),
        angularSpeed: core.lane === 0 ? -0.2 : 0.15,
        radius: 7,
        oreType: core.type,
        lane: core.lane,
        isOre: true,
      });
    }

    // Harmonic band, stability & stress logic
    const inHarmonic =
      this.rpm >= this.harmonicMinRpm && this.rpm <= this.harmonicMaxRpm;

    if (inHarmonic) {
      state.multiplier = Math.min(5.0, state.multiplier + 0.22 * dt);
      state.addScore(18 * dt);
      state.stability = Math.min(100, state.stability + 4.5 * dt);
      state.stress = Math.max(0, state.stress - 10 * dt);
    } else {
      state.multiplier = Math.max(1.0, state.multiplier - 0.35 * dt);
      if (this.rpm > this.overloadRpm) {
        const excess = (this.rpm - this.overloadRpm) / 35;
        state.stress = Math.min(100, state.stress + (8 + excess * 10) * dt);
        this.shake = Math.min(6, 1.5 + excess * 3);
      } else {
        state.stress = Math.max(0, state.stress - 8 * dt);
        this.shake = Math.max(0, this.shake - 18 * dt);
      }

      if (this.rpm < this.stallRpm) {
        state.stability = Math.max(0, state.stability - 5 * dt);
      }
    }

    // Emit spin sparks when spinning fast
    if (this.rpm > 95 && Math.random() < dt * 18) {
      const sparkAngle = Math.random() * TWO_PI;
      const r = baseRadius * (0.42 + Math.random() * 0.35);
      const sx = cx + Math.cos(sparkAngle) * r;
      const sy = cy + Math.sin(sparkAngle) * r;
      const tangent = sparkAngle + Math.PI * 0.5;
      const spd = this.omega * 14;
      this.particles.emit(
        sx,
        sy,
        Math.cos(tangent) * spd,
        Math.sin(tangent) * spd,
        inHarmonic ? '#4de2d1' : '#f3cf7a',
        2.0,
        0.35
      );
    }

    // Spawn & update orbital debris
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const difficulty = Math.min(1.0, state.elapsed / 90);
      this.spawnTimer = 1.65 - difficulty * 0.85;
      this._spawnDebris(cx, cy, Math.max(width, height) * 0.62);
    }

    const innerLaneRadius = baseRadius * 0.56;
    const shieldRadius = baseRadius * 0.88;
    const coreRadius = baseRadius * 0.24;
    const shieldAngle = this.phaseOffset;
    const innerShieldAngle = this.innerPhaseOffset;

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.dist -= d.speed * dt;
      const tideDrift = this.levelIndex >= 2 ? this.tideCurrent * 0.55 : 0;
      d.theta += (d.angularSpeed + tideDrift) * dt;

      const dx = cx + Math.cos(d.theta) * d.dist;
      const dy = cy + Math.sin(d.theta) * d.dist;

      // Level 4+: Collision detection with orbiting crimson eclipse obstacles (2 in Lv4, 3 in Lv5)
      if (this.levelIndex >= 3 && d.isOre && Math.abs(d.dist - baseRadius * 0.72) < 10) {
        const obsCount = this.levelIndex >= 4 ? 3 : 2;
        let hitObstacle = false;
        for (let m = 0; m < obsCount; m++) {
          const ma = -this.ringAngles[0] * 1.1 + (TWO_PI * m) / obsCount;
          let diff = ((d.theta - ma + Math.PI) % TWO_PI) - Math.PI;
          if (diff < -Math.PI) diff += TWO_PI;
          if (Math.abs(diff) < 0.14) {
            hitObstacle = true;
            break;
          }
        }
        if (hitObstacle) {
          state.score = Math.max(0, state.score - 35);
          state.stability = Math.max(0, state.stability - 10);
          this.shake = 7;
          this.mixedCores.unshift({ type: d.oreType, angle: d.theta, radiusFactor: 0.16 });
          this.particles.burst(dx, dy, 10, 140, '#ff5c6c', 2.8, 0.4);
          this.feedbacks.push({ x: dx, y: dy - 10, text: 'ECLIPSE HIT -35', color: '#ff5c6c', life: 0.85, maxLife: 0.85 });
          this.lastEvent = 'INCORRECT';
          this.debris.splice(i, 1);
          continue;
        }
      }

      // Outgoing mixed ore reaching its lane's collector ring
      const targetRadius = this.levelIndex >= 1 && d.lane === 0 ? innerLaneRadius : shieldRadius;
      if (d.isOre && d.dist >= targetRadius - 6) {
        let targetType = null;
        if (this.levelIndex >= 1) {
          const pool = this._getLanePool(d.lane);
          const sectors = pool.length;
          const refAngle = d.lane === 0 ? innerShieldAngle : shieldAngle;
          let rel = (d.theta - refAngle) % TWO_PI;
          if (rel < 0) rel += TWO_PI;
          const idx = Math.floor((rel / TWO_PI) * sectors) % sectors;
          targetType = pool[idx];
        } else {
          const collectorIndex = this._getCollectorAtAngle(d.theta, shieldAngle);
          targetType = LEVEL1_ORES[collectorIndex];
        }
        if (targetType && targetType.id === d.oreType.id) {
          state.addScore(100);
          state.stability = Math.min(100, state.stability + 5);
          this.oresCollected += 1;
          this.oresRemaining = Math.max(0, this.oresRemaining - 1);
          this.particles.burst(dx, dy, 14, 170, d.oreType.color, 3.0, 0.5);
          this.ripples.push({ x: dx, y: dy, r: 6, maxR: 38, color: d.oreType.color, life: 0.4, maxLife: 0.4 });
          this.feedbacks.push({ x: dx, y: dy - 10, text: `${d.oreType.label} +100`, color: d.oreType.color, life: 0.85, maxLife: 0.85 });
          this.lastEvent = 'CORRECT';
        } else {
          state.score = Math.max(0, state.score - 15);
          state.stability = Math.max(0, state.stability - 3);
          state.stress = Math.min(100, state.stress + 2);
          this.mixedCores.unshift({ type: d.oreType, angle: d.theta, radiusFactor: 0.16 });
          this.particles.burst(dx, dy, 10, 130, '#ff5c6c', 2.6, 0.4);
          this.ripples.push({ x: dx, y: dy, r: 6, maxR: 34, color: '#ff5c6c', life: 0.35, maxLife: 0.35 });
          this.feedbacks.push({ x: dx, y: dy - 10, text: 'INCORRECT -15', color: '#ff5c6c', life: 0.85, maxLife: 0.85 });
          this.lastEvent = 'INCORRECT';
        }
        this.debris.splice(i, 1);
        continue;
      }

      // Check shield arc deflection (two opposite 70-degree arcs)
      if (!d.isOre && Math.abs(d.dist - shieldRadius) < 14) {
        if (this._isAngleCovered(d.theta, shieldAngle, 0.62)) {
          state.addScore(45);
          state.stability = Math.min(100, state.stability + 3);
          this.particles.burst(dx, dy, 10, 140, '#4de2d1', 2.6, 0.4);
          this.debris.splice(i, 1);
          continue;
        }
      }

      // Check core impact
      if (d.dist <= coreRadius + d.radius) {
        state.stability = Math.max(0, state.stability - 8);
        state.stress = Math.min(100, state.stress + 6);
        state.multiplier = Math.max(1.0, state.multiplier - 0.4);
        this.shake = 6;
        this.particles.burst(dx, dy, 14, 180, '#ff5c6c', 3.0, 0.5);
        this.debris.splice(i, 1);
      }
    }

    this.particles.update(dt);

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.life -= dt;
      rp.r += (rp.maxR - rp.r) * 7 * dt;
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }

    for (let i = this.feedbacks.length - 1; i >= 0; i--) {
      const fb = this.feedbacks[i];
      fb.life -= dt;
      fb.y -= 28 * dt;
      if (fb.life <= 0) this.feedbacks.splice(i, 1);
    }

    return false;
  }

  _spawnDebris(cx, cy, spawnDist) {
    const theta = Math.random() * TWO_PI;
    this.debris.push({
      theta,
      dist: spawnDist,
      speed: 78 + Math.random() * 48,
      angularSpeed: (Math.random() - 0.5) * 0.7,
      radius: 6 + Math.random() * 4,
    });
  }

  _getCollectorAtAngle(target, shieldCenter) {
    let rel = (target - shieldCenter) % TWO_PI;
    if (rel < 0) rel += TWO_PI;
    return Math.floor((rel / TWO_PI) * LEVEL1_ORES.length) % LEVEL1_ORES.length;
  }

  _isAngleCovered(target, shieldCenter, halfWidth) {
    for (let k = 0; k < 2; k++) {
      const center = shieldCenter + k * Math.PI;
      let diff = ((target - center + Math.PI) % TWO_PI) - Math.PI;
      if (diff < -Math.PI) diff += TWO_PI;
      if (Math.abs(diff) <= halfWidth) return true;
    }
    return false;
  }

  render(ctx, width, height, state) {
    const cx = width * 0.5 + (Math.random() - 0.5) * this.shake;
    const cy = height * 0.5 + (Math.random() - 0.5) * this.shake;
    const baseRadius = Math.min(width, height) * 0.34;

    // Background radial glow (Level 5: Grand Singularity, Level 4: crimson-gold Eclipse, Level 3: abyssal tidal, Level 2: emerald-indigo, Level 1: deep brass)
    const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, baseRadius * 1.9);
    if (this.levelIndex >= 4) {
      bgGrad.addColorStop(0, 'rgba(110, 62, 16, 0.52)');
      bgGrad.addColorStop(0.55, 'rgba(42, 16, 54, 0.35)');
      bgGrad.addColorStop(1, 'rgba(6, 7, 12, 0)');
    } else if (this.levelIndex >= 3) {
      bgGrad.addColorStop(0, 'rgba(82, 26, 36, 0.45)');
      bgGrad.addColorStop(0.6, 'rgba(28, 14, 24, 0.3)');
      bgGrad.addColorStop(1, 'rgba(6, 7, 12, 0)');
    } else if (this.levelIndex >= 2) {
      bgGrad.addColorStop(0, 'rgba(42, 24, 72, 0.44)');
      bgGrad.addColorStop(0.6, 'rgba(14, 24, 42, 0.3)');
      bgGrad.addColorStop(1, 'rgba(6, 7, 12, 0)');
    } else if (this.levelIndex >= 1) {
      bgGrad.addColorStop(0, 'rgba(18, 66, 72, 0.42)');
      bgGrad.addColorStop(0.6, 'rgba(12, 20, 34, 0.28)');
      bgGrad.addColorStop(1, 'rgba(6, 7, 12, 0)');
    } else {
      bgGrad.addColorStop(0, 'rgba(32, 54, 82, 0.35)');
      bgGrad.addColorStop(0.6, 'rgba(11, 16, 28, 0.2)');
      bgGrad.addColorStop(1, 'rgba(7, 9, 15, 0)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Harmonic ring indicator
    const inHarmonic =
      this.rpm >= this.harmonicMinRpm && this.rpm <= this.harmonicMaxRpm;
    ctx.save();
    ctx.translate(cx, cy);

    // Concentric brass orrery rings
    const ringRadii = [baseRadius * 0.45, baseRadius * 0.68, baseRadius * 0.88];
    ringRadii.forEach((r, idx) => {
      ctx.save();
      ctx.rotate(this.ringAngles[idx]);
      ctx.strokeStyle =
        idx === 2 && inHarmonic
          ? 'rgba(77, 226, 209, 0.55)'
          : 'rgba(212, 168, 83, 0.32)';
      ctx.lineWidth = idx === 2 ? 2.5 : 1.5;
      ctx.setLineDash(idx === 1 ? [10, 8] : []);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();

      // Orbital node markers
      const nodes = idx + 2;
      for (let n = 0; n < nodes; n++) {
        const a = (TWO_PI * n) / nodes;
        ctx.fillStyle = idx === 2 ? '#4de2d1' : '#f3cf7a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 4, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    });

    // Clearly marked collector rings
    const innerLaneRadius = baseRadius * 0.56;
    const shieldRadius = baseRadius * 0.88;
    const shieldAngle = this.phaseOffset;
    const innerShieldAngle = this.innerPhaseOffset;

    if (this.levelIndex >= 1) {
      // Split-lane brass baffle obstacles between inner and outer lanes
      const baffleRadius = baseRadius * 0.72;
      ctx.save();
      ctx.rotate(this.ringAngles[1]);
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.55)';
      ctx.lineWidth = 5;
      for (let b = 0; b < 3; b++) {
        const bStart = (TWO_PI * b) / 3 + 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, baffleRadius, bStart, bStart + 0.45);
        ctx.stroke();
      }
      ctx.restore();

      // Level 2: Inner Lane (AETHER / COPPER) & Outer Lane (GOLD / COBALT)
      const drawDualLane = (radius, angleOffset, pool, sectors, labelOffset) => {
        const span = TWO_PI / sectors;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        for (let idx = 0; idx < sectors; idx++) {
          const ore = pool[idx % pool.length];
          const start = angleOffset + idx * span + 0.12;
          const end = angleOffset + (idx + 1) * span - 0.12;
          ctx.strokeStyle = ore.color;
          ctx.beginPath();
          ctx.arc(0, 0, radius, start, end);
          ctx.stroke();

          const mid = (start + end) * 0.5;
          ctx.save();
          ctx.translate(Math.cos(mid) * (radius + labelOffset), Math.sin(mid) * (radius + labelOffset));
          ctx.fillStyle = ore.color;
          ctx.font = 'bold 10px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ore.label, 0, 0);
          ctx.restore();
        }
      };

      const innerPool = this._getLanePool(0);
      const outerPool = this._getLanePool(1);
      drawDualLane(innerLaneRadius, innerShieldAngle, innerPool, innerPool.length, -14);
      drawDualLane(shieldRadius, shieldAngle, outerPool, outerPool.length, 16);

      // Level 4+: Moving eclipse obstacles (2 in Lv4, 3 in Lv5)
      if (this.levelIndex >= 3) {
        const obsCount = this.levelIndex >= 4 ? 3 : 2;
        ctx.save();
        ctx.rotate(-this.ringAngles[0] * 1.1);
        for (let m = 0; m < obsCount; m++) {
          const ma = (TWO_PI * m) / obsCount;
          const mr = baseRadius * 0.72;
          ctx.fillStyle = '#ff5c6c';
          ctx.beginPath();
          ctx.arc(Math.cos(ma) * mr, Math.sin(ma) * mr, 5, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
      const drawReticle = (r, ang, color) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r - 8, 0);
        ctx.lineTo(r + 8, 0);
        ctx.stroke();
        ctx.restore();
      };
      drawReticle(innerLaneRadius, innerShieldAngle, '#4de2d1');
      drawReticle(shieldRadius, shieldAngle, '#f7d98b');
    } else {
      const sectorSpan = TWO_PI / LEVEL1_ORES.length;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      LEVEL1_ORES.forEach((ore, idx) => {
        const start = shieldAngle + idx * sectorSpan + 0.12;
        const end = shieldAngle + (idx + 1) * sectorSpan - 0.12;
        ctx.strokeStyle = ore.color;
        ctx.beginPath();
        ctx.arc(0, 0, shieldRadius, start, end);
        ctx.stroke();

        const mid = (start + end) * 0.5;
        ctx.save();
        ctx.translate(Math.cos(mid) * (shieldRadius + 16), Math.sin(mid) * (shieldRadius + 16));
        ctx.fillStyle = ore.color;
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ore.label, 0, 0);
        ctx.restore();
      });
    }

    // Central epicycle arm(s) (Level 5 features 3-way grand celestial arms)
    const armCount = this.levelIndex >= 4 ? 3 : 1;
    for (let aIdx = 0; aIdx < armCount; aIdx++) {
      ctx.save();
      ctx.rotate(this.angle + (TWO_PI * aIdx) / armCount);
      const armLen = baseRadius * 0.42;
      ctx.strokeStyle = '#d4a853';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(armLen, 0);
      ctx.stroke();

      ctx.translate(armLen, 0);
      ctx.rotate(this.epicycleAngle);
      ctx.strokeStyle = '#f7d98b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.fillStyle = this.levelIndex >= 4 ? '#f7d98b' : '#4de2d1';
      ctx.beginPath();
      ctx.arc(14, 0, 4, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // Mixed cores orbiting inside the central centrifuge
    this.mixedCores.forEach((core, idx) => {
      const a = core.angle + this.angle * 0.8 + idx * 0.1;
      const r = baseRadius * core.radiusFactor;
      ctx.fillStyle = core.type.color;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 4.5, 0, TWO_PI);
      ctx.fill();
    });

    // Central centrifuge core
    const coreRadius = baseRadius * 0.24;
    const pulse = 1 + Math.sin(this.pulsePhase) * 0.04;
    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, coreRadius * pulse);
    if (state.stress > 70) {
      coreGrad.addColorStop(0, '#ff9aa4');
      coreGrad.addColorStop(1, '#ff5c6c');
    } else if (inHarmonic) {
      coreGrad.addColorStop(0, '#b8fff6');
      coreGrad.addColorStop(1, '#2cb8a8');
    } else {
      coreGrad.addColorStop(0, '#ffe4a3');
      coreGrad.addColorStop(1, '#b8862d');
    }

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreRadius * pulse, 0, TWO_PI);
    ctx.fill();

    // Rotating spokes inside core
    ctx.rotate(this.angle);
    ctx.strokeStyle = 'rgba(10, 14, 23, 0.75)';
    ctx.lineWidth = 3;
    for (let s = 0; s < 3; s++) {
      const a = (TWO_PI * s) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * coreRadius * 0.9, Math.sin(a) * coreRadius * 0.9);
      ctx.stroke();
    }
    ctx.restore();

    // Incoming debris & outgoing mixed ores
    for (const d of this.debris) {
      const dx = cx + Math.cos(d.theta) * d.dist;
      const dy = cy + Math.sin(d.theta) * d.dist;

      // Level 4+: Collision detection with orbiting crimson eclipse obstacles (2 in Lv4, 3 in Lv5)
      if (this.levelIndex >= 3 && d.isOre && Math.abs(d.dist - baseRadius * 0.72) < 10) {
        const obsCount = this.levelIndex >= 4 ? 3 : 2;
        let hitObstacle = false;
        for (let m = 0; m < obsCount; m++) {
          const ma = -this.ringAngles[0] * 1.1 + (TWO_PI * m) / obsCount;
          let diff = ((d.theta - ma + Math.PI) % TWO_PI) - Math.PI;
          if (diff < -Math.PI) diff += TWO_PI;
          if (Math.abs(diff) < 0.14) {
            hitObstacle = true;
            break;
          }
        }
        if (hitObstacle) {
          state.score = Math.max(0, state.score - 35);
          state.stability = Math.max(0, state.stability - 10);
          this.shake = 7;
          this.mixedCores.unshift({ type: d.oreType, angle: d.theta, radiusFactor: 0.16 });
          this.particles.burst(dx, dy, 10, 140, '#ff5c6c', 2.8, 0.4);
          this.feedbacks.push({ x: dx, y: dy - 10, text: 'ECLIPSE HIT -35', color: '#ff5c6c', life: 0.85, maxLife: 0.85 });
          this.lastEvent = 'INCORRECT';
          this.debris.splice(i, 1);
          continue;
        }
      }
      ctx.fillStyle = d.isOre ? d.oreType.color : '#ff8a5c';
      ctx.beginPath();
      ctx.arc(dx, dy, d.radius, 0, TWO_PI);
      ctx.fill();
    }

    // Level 3+: Animated Ebb / Flood Tide Currents, Warning & Timing Indicator
    if (this.levelIndex >= 2) {
      const shiftingSoon = this.tideTimer <= 4.0;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.pulsePhase * 0.35 * this.tideCurrent);
      ctx.strokeStyle = shiftingSoon
        ? 'rgba(255, 92, 108, 0.55)'
        : this.tideCurrent > 0
          ? 'rgba(77, 226, 209, 0.28)'
          : 'rgba(255, 138, 92, 0.28)';
      ctx.lineWidth = shiftingSoon ? 4 : 3;
      ctx.setLineDash([18, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 1.06, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      if (shiftingSoon) {
        ctx.fillStyle = '#ff5c6c';
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        ctx.fillText(`⚠ TIDE SHIFT IN ${this.tideTimer.toFixed(1)}s`, cx, height - 44);
      }
      ctx.fillStyle = this.tideCurrent > 0 ? '#4de2d1' : '#ff8a5c';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      const tideLabel =
        this.tideCurrent > 0
          ? `FLOOD TIDE ↻ (CW) • ${Math.ceil(this.tideTimer)}s`
          : `EBB TIDE ↺ (CCW) • ${Math.ceil(this.tideTimer)}s`;
      ctx.fillText(tideLabel, cx, height - 24);
      ctx.restore();
    }

    // Level 4+: Planetary Arm Reversal Indicator
    if (this.levelIndex >= 3) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = this.armReversalTimer <= 3 ? '#ff5c6c' : '#f7d98b';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      const armLabel =
        this.armDirection > 0
          ? `PLANETARY ARM ↻ • REV IN ${Math.ceil(this.armReversalTimer)}s`
          : `PLANETARY ARM ↺ • REV IN ${Math.ceil(this.armReversalTimer)}s`;
      ctx.fillText(armLabel, cx, height - 64);
      ctx.restore();
    }

    // Level 5: Grand Singularity Core Objective Banner
    if (this.levelIndex >= 4) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f7d98b';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.fillText(`SINGULARITY CORE • ${this.oresRemaining} ORES REMAINING`, cx, height - 84);
      ctx.restore();
    }

    this.particles.render(ctx);

    // Collection ripple animations
    for (const rp of this.ripples) {
      ctx.globalAlpha = Math.max(0, rp.life / rp.maxLife);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, TWO_PI);
      ctx.stroke();
    }

    // Clear CORRECT / INCORRECT floating feedback
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (const fb of this.feedbacks) {
      ctx.globalAlpha = Math.max(0, fb.life / fb.maxLife);
      ctx.fillStyle = fb.color;
      ctx.fillText(fb.text, fb.x, fb.y);
    }
    ctx.globalAlpha = 1;
  }
}
