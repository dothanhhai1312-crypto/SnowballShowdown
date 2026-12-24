import * as THREE from 'three';

/**
 * Sliding dynamic heightmap canvas capturing the snowball's recessed rolling groove.
 * Encodes undisturbed snow as 0 (black) and maximum depression as 255 (white).
 */
export class TrailMap {
  /**
   * @param {number} size World-space square side length in meters covered by the map.
   * @param {number} resolution Canvas resolution in pixels (square).
   */
  constructor(size = 64, resolution = 512) {
    this.size = size;
    this.resolution = resolution;
    this.centerX = 0;
    this.centerZ = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.width = resolution;
    this.canvas.height = resolution;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });

    this._scratch = document.createElement('canvas');
    this._scratch.width = resolution;
    this._scratch.height = resolution;
    this._scratchCtx = this._scratch.getContext('2d', { willReadFrequently: false });

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    // Matches snowGround.js UV mapping: flipY = true so canvas Y aligns with +worldZ
    this.texture.flipY = true;
    this.texture.colorSpace = THREE.NoColorSpace;

    this._lastStampX = null;
    this._lastStampZ = null;
    this._fadeAccum = 0;
    this._dirty = false;

    this.reset(0, 0);
  }

  /**
   * Clears trail history and re-centers on (x, z).
   */
  reset(x = 0, z = 0) {
    const texelSize = this.size / this.resolution;
    this.centerX = Math.round(x / texelSize) * texelSize;
    this.centerZ = Math.round(z / texelSize) * texelSize;
    this._lastStampX = null;
    this._lastStampZ = null;
    this._fadeAccum = 0;

    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, this.resolution, this.resolution);
    this.texture.needsUpdate = true;
    this._dirty = false;
  }

  /**
   * Shifts the sliding world window when the ball drifts away from center and
   * stamps soft circular snow depressions while rolling on snow.
   *
   * @param {number} ballX
   * @param {number} ballZ
   * @param {number} ballRadius
   * @param {boolean} onSnow
   * @param {number} [dt=0]
   */
  update(ballX, ballZ, ballRadius, onSnow = true, dt = 0) {
    const texelSize = this.size / this.resolution;
    const shiftThreshold = this.size * 0.1;

    const dxWorld = ballX - this.centerX;
    const dzWorld = ballZ - this.centerZ;
    if (Math.abs(dxWorld) > shiftThreshold || Math.abs(dzWorld) > shiftThreshold) {
      const shiftPxX = Math.round(dxWorld / texelSize);
      const shiftPxY = Math.round(dzWorld / texelSize);
      if (shiftPxX !== 0 || shiftPxY !== 0) {
        this._shiftPixels(shiftPxX, shiftPxY);
        this.centerX += shiftPxX * texelSize;
        this.centerZ += shiftPxY * texelSize;
        this._dirty = true;
      }
    }

    // Subtle blowing-snow infill over very old tracks so canvas stays fresh across open world.
    this._fadeAccum += dt;
    if (this._fadeAccum >= 0.75) {
      this._fadeAccum = 0;
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.01)';
      this.ctx.fillRect(0, 0, this.resolution, this.resolution);
      this._dirty = true;
    }

    if (onSnow) {
      if (this._lastStampX === null || this._lastStampZ === null) {
        this._stampDepression(ballX, ballZ, ballRadius);
        this._lastStampX = ballX;
        this._lastStampZ = ballZ;
      } else {
        const segDx = ballX - this._lastStampX;
        const segDz = ballZ - this._lastStampZ;
        const dist = Math.hypot(segDx, segDz);
        const step = Math.max(0.06, Math.min(ballRadius * 0.24, 0.26));

        if (dist >= step * 0.5) {
          const count = Math.min(48, Math.max(1, Math.ceil(dist / step)));
          for (let i = 1; i <= count; i++) {
            const t = i / count;
            this._stampDepression(
              this._lastStampX + segDx * t,
              this._lastStampZ + segDz * t,
              ballRadius
            );
          }
          this._lastStampX = ballX;
          this._lastStampZ = ballZ;
        }
      }
    } else {
      this._lastStampX = null;
      this._lastStampZ = null;
    }

    if (this._dirty) {
      this.texture.needsUpdate = true;
      this._dirty = false;
    }
  }

  _shiftPixels(shiftPxX, shiftPxY) {
    const res = this.resolution;
    this._scratchCtx.globalCompositeOperation = 'source-over';
    this._scratchCtx.clearRect(0, 0, res, res);
    this._scratchCtx.drawImage(this.canvas, 0, 0);

    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, res, res);
    this.ctx.drawImage(this._scratch, -shiftPxX, -shiftPxY);
  }

  _stampDepression(worldX, worldZ, ballRadius) {
    const u = (worldX - this.centerX) / this.size + 0.5;
    const v = (worldZ - this.centerZ) / this.size + 0.5;
    if (u < -0.05 || u > 1.05 || v < -0.05 || v > 1.05) return;

    const px = u * this.resolution;
    const py = v * this.resolution;
    // Track width & crisp groove depth read unmistakably as snow packs onto the ball.
    const stampWorldRadius = Math.max(0.26, Math.min(ballRadius * 0.82, 3.8));
    const pxRadius = (stampWorldRadius / this.size) * this.resolution;

    const depth = Math.min(1.0, 0.62 + ballRadius * 0.15);
    const alpha = Math.round(depth * 255);

    const grad = this.ctx.createRadialGradient(px, py, pxRadius * 0.16, px, py, pxRadius);
    grad.addColorStop(0.0, `rgba(${alpha}, ${alpha}, ${alpha}, 1.0)`);
    grad.addColorStop(0.52, `rgba(${Math.round(alpha * 0.86)}, ${Math.round(alpha * 0.86)}, ${Math.round(alpha * 0.86)}, 0.92)`);
    grad.addColorStop(0.84, `rgba(${Math.round(alpha * 0.34)}, ${Math.round(alpha * 0.34)}, ${Math.round(alpha * 0.34)}, 0.45)`);
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

    // 'lighten' preserves max groove depth without harsh flat clipping on overlap.
    this.ctx.globalCompositeOperation = 'lighten';
    this.ctx.fillStyle = grad;
    this.ctx.beginPath();
    this.ctx.arc(px, py, pxRadius, 0, Math.PI * 2);
    this.ctx.fill();
    this._dirty = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
