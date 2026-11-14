/**
 * EMA — 3D Holographic Space & Orbit Camera Engine (space3d.js)
 */

import { drawAvatarFigure } from './avatar.js';

const TAU = Math.PI * 2;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;

function getThemeRgb(theme) {
  if (theme === 'orange') return '255, 140, 0';
  if (theme === 'green') return '0, 255, 136';
  if (theme === 'red') return '255, 50, 80';
  return '0, 220, 255';
}

export class Space3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.transitionSpeed = 0.08;

    this.yaw = 0.0;
    this.pitch = 0.08;
    this.distance = 2.40;
    this.target = [0, 0.70, 0];

    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDistance = this.distance;
    this.targetLookY = this.target[1];

    this.minDistance = 0.25;
    this.maxDistance = 4.80;
    this.minPitch = -0.45;
    this.maxPitch = 0.88;

    this.isDragging = false;
    this.dragButton = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.pinchDist = 0;

    this.initParticles();
    this.pulses = [];
    this.bindControls();
  }

  initParticles() {
    this.particles = [];
    for (let i = 0; i < 95; i++) {
      const radius = 0.25 + Math.sqrt(Math.random()) * 1.30;
      const angle = Math.random() * TAU;
      this.particles.push({
        x: Math.cos(angle) * radius,
        y: Math.random() * 1.20,
        z: Math.sin(angle) * radius,
        size: 0.004 + Math.random() * 0.006,
        alpha: 0.2 + Math.random() * 0.5,
        speed: 0.0003 + Math.random() * 0.0008,
        phase: Math.random() * TAU,
      });
    }
  }

  bindControls() {
    const el = this.canvas;
    el.style.cursor = 'grab';
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.dragButton = e.button;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.style.cursor = 'grabbing';
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.dragButton === 2) {
        this.targetLookY = clamp(this.targetLookY + dy * 0.0025, 0.1, 0.9);
      } else {
        this.targetYaw += dx * 0.0065;
        this.targetPitch = clamp(this.targetPitch - dy * 0.0045, this.minPitch, this.maxPitch);
      }
    });

    const endDrag = (e) => {
      if (this.isDragging) {
        this.isDragging = false;
        try { el.releasePointerCapture(e.pointerId); } catch {}
        el.style.cursor = 'grab';
      }
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = Math.max(0.035, this.targetDistance * 0.11);
      const delta = Math.sign(e.deltaY) * step;
      this.targetDistance = clamp(this.targetDistance + delta, this.minDistance, this.maxDistance);
    }, { passive: false });

    el.addEventListener('dblclick', () => { this.resetView(); });
  }

  resetView() {
    this.targetYaw = 0.0;
    this.targetPitch = 0.08;
    this.targetDistance = 2.40;
    this.targetLookY = 0.70;
  }

  update(now, speaking, energy) {
    const speed = this.transitionSpeed || 0.08;
    this.yaw = lerp(this.yaw, this.targetYaw, speed);
    this.pitch = lerp(this.pitch, this.targetPitch, speed);
    this.distance = lerp(this.distance, this.targetDistance, speed);
    this.target[1] = lerp(this.target[1], this.targetLookY, speed);

    if (speaking && energy > 0.15 && Math.random() < 0.16) {
      this.pulses.push({
        radius: 0.12,
        maxRadius: 1.1 + energy * 0.4,
        alpha: 0.65 * energy,
        speed: 0.012 + energy * 0.014,
      });
    }

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.radius += p.speed;
      p.alpha *= 0.94;
      if (p.alpha <= 0.01 || p.radius >= p.maxRadius) {
        this.pulses.splice(i, 1);
      }
    }
  }

  project(x, y, z, width, height) {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    const camX = this.target[0] + this.distance * cosP * sinY;
    const camY = this.target[1] + this.distance * sinP;
    const camZ = this.target[2] + this.distance * cosP * cosY;

    const vx = x - camX;
    const vy = y - camY;
    const vz = z - camZ;

    const fx = -cosP * sinY;
    const fy = -sinP;
    const fz = -cosP * cosY;

    const rx = cosY;
    const ry = 0;
    const rz = -sinY;

    const ux = -sinP * sinY;
    const uy = cosP;
    const uz = -sinP * cosY;

    const depth = vx * fx + vy * fy + vz * fz;
    if (depth <= 0.05) return null;

    const cx = vx * rx + vy * ry + vz * rz;
    const cy = vx * ux + vy * uy + vz * uz;

    const aspect = width / height;
    const fov = (aspect < 1.0 ? width : height) * 1.15;
    const screenX = width * 0.5 + (cx / depth) * fov;
    const screenY = height * 0.5 - (cy / depth) * fov;
    const scale = fov / depth;

    return { x: screenX, y: screenY, z: depth, scale };
  }

  drawGrid(ctx, w, h, glow, theme) {
    ctx.save();
    const rgb = getThemeRgb(theme);
    const gridSize = 1.75;
    const step = 0.25;

    ctx.lineWidth = 1;
    for (let x = -gridSize; x <= gridSize + 0.01; x += step) {
      const p1 = this.project(x, 0, -gridSize, w, h);
      const p2 = this.project(x, 0, gridSize, w, h);
      if (!p1 || !p2) continue;
      const dist = Math.abs(x) / gridSize;
      ctx.strokeStyle = `rgba(${rgb}, ${(1 - dist) * 0.18 * glow})`;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    for (let z = -gridSize; z <= gridSize + 0.01; z += step) {
      const p1 = this.project(-gridSize, 0, z, w, h);
      const p2 = this.project(gridSize, 0, z, w, h);
      if (!p1 || !p2) continue;
      const dist = Math.abs(z) / gridSize;
      ctx.strokeStyle = `rgba(${rgb}, ${(1 - dist) * 0.18 * glow})`;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPedestal(ctx, w, h, t, glow, energy, theme) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rgb = getThemeRgb(theme);
    const rings = [0.22, 0.45, 0.70, 0.95];

    rings.forEach((r, idx) => {
      ctx.beginPath();
      let first = true;
      for (let i = 0; i <= 40; i++) {
        const theta = (i / 40) * TAU;
        const p = this.project(Math.cos(theta) * r, 0, Math.sin(theta) * r, w, h);
        if (!p) continue;
        if (first) { ctx.moveTo(p.x, p.y); first = false; }
        else { ctx.lineTo(p.x, p.y); }
      }
      ctx.strokeStyle = `rgba(${rgb}, ${(0.34 - idx * 0.05) * glow})`;
      ctx.lineWidth = idx === 1 ? 2 : 1;
      ctx.stroke();
    });

    const tickR = 0.58;
    const rot = t * 0.0004;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + rot;
      const p1 = this.project(Math.cos(a) * tickR, 0, Math.sin(a) * tickR, w, h);
      const p2 = this.project(Math.cos(a) * (tickR + 0.04), 0, Math.sin(a) * (tickR + 0.04), w, h);
      if (p1 && p2) {
        ctx.strokeStyle = `rgba(${rgb}, ${0.45 * glow})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    for (const pulse of this.pulses) {
      ctx.beginPath();
      let first = true;
      for (let i = 0; i <= 32; i++) {
        const theta = (i / 32) * TAU;
        const p = this.project(Math.cos(theta) * pulse.radius, 0, Math.sin(theta) * pulse.radius, w, h);
        if (!p) continue;
        if (first) { ctx.moveTo(p.x, p.y); first = false; }
        else { ctx.lineTo(p.x, p.y); }
      }
      ctx.strokeStyle = `rgba(${rgb}, ${pulse.alpha * glow})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx, w, h, t, glow, foregroundOnly, theme) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rgb = getThemeRgb(theme);
    const avatarProj = this.project(0, 0.48, 0, w, h);
    const avatarZ = avatarProj ? avatarProj.z : 2.40;

    for (const p of this.particles) {
      const curY = (p.y + t * p.speed) % 1.20;
      const curX = p.x + Math.sin(t * 0.001 + p.phase) * 0.02;
      const curZ = p.z + Math.cos(t * 0.001 + p.phase) * 0.02;

      const proj = this.project(curX, curY, curZ, w, h);
      if (!proj) continue;

      const isFore = proj.z < avatarZ;
      if (foregroundOnly !== isFore) continue;

      const rad = Math.max(0.6, (p.size * proj.scale) * 0.0015);
      const alpha = clamp(p.alpha * (1.2 / proj.z) * glow, 0.05, 0.85);

      ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, rad, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawAvatarVector3D(ctx, w, h, avatarState) {
    const pFloor = this.project(0, 0.0, 0, w, h);
    const pHead = this.project(0, 0.95, 0, w, h);
    if (!pFloor || !pHead) return;

    const heightOnScreen = pFloor.y - pHead.y;
    const S = heightOnScreen / 0.95;
    const cosYaw = Math.cos(this.yaw);
    const isBack = cosYaw < 0;
    const facingWidth = Math.max(0.08, Math.abs(cosYaw));

    ctx.save();
    ctx.translate(pFloor.x, pFloor.y);
    ctx.scale(S * facingWidth * (isBack ? -1 : 1), S);
    ctx.translate(0, -0.978);

    if (isBack) ctx.globalAlpha = 0.65;
    drawAvatarFigure(ctx, avatarState);
    ctx.restore();
  }

  render(mainCtx, w, h, now, avatarState) {
    this.update(now, avatarState.speaking, avatarState.energy);
    const theme = avatarState.theme || 'cyan';

    mainCtx.clearRect(0, 0, w, h);
    const bg = mainCtx.createRadialGradient(w * 0.5, h * 0.45, h * 0.1, w * 0.5, h * 0.5, h * 0.85);
    bg.addColorStop(0, '#00142b');
    bg.addColorStop(0.55, '#000714');
    bg.addColorStop(1, '#000208');
    mainCtx.fillStyle = bg;
    mainCtx.fillRect(0, 0, w, h);

    const glow = avatarState.glow || 1.0;
    const energy = avatarState.energy || 0.0;

    this.drawGrid(mainCtx, w, h, glow, theme);
    this.drawPedestal(mainCtx, w, h, now, glow, energy, theme);
    this.drawParticles(mainCtx, w, h, now, glow, false, theme);
    this.drawAvatarVector3D(mainCtx, w, h, avatarState);
    this.drawParticles(mainCtx, w, h, now, glow, true, theme);
  }

  moveToPreset({ yaw, pitch, distance, targetY }) {
    let diff = (yaw - (this.targetYaw % TAU) + TAU) % TAU;
    if (diff > Math.PI) diff -= TAU;
    this.targetYaw += diff;
    this.targetPitch = clamp(pitch, this.minPitch, this.maxPitch);
    this.targetDistance = clamp(distance, this.minDistance, this.maxDistance);
    this.targetLookY = clamp(targetY, 0.05, 0.95);
  }
}
