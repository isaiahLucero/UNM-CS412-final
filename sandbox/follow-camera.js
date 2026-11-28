// First-person (front/nose) and third-person camera for the submarine.
// Uses only submarine.getPosition() and submarine.getForward().

import { lookAt, add, lerpVec, normalize } from '../src/math/transforms.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export class FollowCamera {
  constructor(canvas, { distance = 9, minDistance = 4, maxDistance = 25,
                        pitch = 0.32, floorY = 0 } = {}) {
    this.mode = 'third';

    this.distance = distance;
    this.minDistance = minDistance;
    this.maxDistance = maxDistance;
    this.defaultPitch = pitch;
    this.pitch = pitch;
    this.orbit = 0;

    // First-person look controls.
    this.firstYaw = 0;
    this.firstPitch = -0.04;
    this.floorY = floorY;

    this.eye = null;
    this.target = null;
    this.stiffness = 5;

    let dragging = false, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', e => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('pointercancel', () => { dragging = false; });
    canvas.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;

      if (this.mode === 'first') {
        this.firstYaw += dx * 0.0045;  // look left/right
        this.firstPitch = clamp(this.firstPitch - dy * 0.004, -0.8, 0.8);
      } else {
        this.orbit -= dx * 0.006;
        this.pitch = clamp(this.pitch + dy * 0.006, -0.3, 1.35);
      }
      lastX = e.clientX;
      lastY = e.clientY;
    });
    canvas.addEventListener('wheel', e => {
      if (this.mode !== 'third') return;
      e.preventDefault();
      this.distance = clamp(this.distance + e.deltaY * 0.01,
                            this.minDistance, this.maxDistance);
    }, { passive: false });
    canvas.addEventListener('dblclick', () => this.resetView());
  }

  toggleView() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
    this.eye = null;
    this.target = null;
  }

  resetView() {
    if (this.mode === 'first') {
      this.firstYaw = 0;
      this.firstPitch = -0.04;
    } else {
      this.orbit = 0;
      this.pitch = this.defaultPitch;
    }
  }

  update(dt, sub) {
    const pos = sub.getPosition();
    const f = normalize(sub.getForward());
    const forward = normalize([f[0], 0, f[2]]);

    if (this.mode === 'first') {
      
      const desiredEye = add(pos, [
        forward[0] * 2.4,
        0.12,
        forward[2] * 2.4
      ]);

      const right = [-forward[2], 0, forward[0]];
      const yaw = this.firstYaw;
      const pitch = this.firstPitch;
      const direction = normalize([
        (forward[0] * Math.cos(yaw) + right[0] * Math.sin(yaw)) * Math.cos(pitch),
        Math.sin(pitch),
        (forward[2] * Math.cos(yaw) + right[2] * Math.sin(yaw)) * Math.cos(pitch)
      ]);
      const desiredTarget = add(desiredEye, direction);
      
      this.eye = desiredEye;
      this.target = desiredTarget;
      return this.getViewMatrix();
    }

    const heading = Math.atan2(-forward[0], -forward[2]);
    const angle = heading + this.orbit;
    const back = [Math.sin(angle), 0, Math.cos(angle)];
    const d = this.distance;
    const desiredEye = add(pos, [
      back[0] * Math.cos(this.pitch) * d,
      Math.sin(this.pitch) * d + 0.8,
      back[2] * Math.cos(this.pitch) * d
    ]);
    desiredEye[1] = Math.max(this.floorY + 0.4, desiredEye[1]);
    const desiredTarget = add(pos, [forward[0] * 1.5, 0.2, forward[2] * 1.5]);
    const t = this.eye ? 1 - Math.exp(-this.stiffness * dt) : 1;
    this.eye = this.eye ? lerpVec(this.eye, desiredEye, t) : desiredEye;
    this.target = this.target ? lerpVec(this.target, desiredTarget, t) : desiredTarget;
    return this.getViewMatrix();
  }

  getViewMatrix() {
    return lookAt(this.eye, this.target, [0, 1, 0]);
  }
}
