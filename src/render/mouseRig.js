import * as THREE from 'three';

const COLOR_STABLE = new THREE.Color(0x5be7ff);
const COLOR_WARN = new THREE.Color(0xffb347);
const COLOR_DANGER = new THREE.Color(0xff3855);
const COLOR_SAFE_TRACK = new THREE.Color(0x8bc9ff);

const _tmpVec = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _tmpQuat = new THREE.Quaternion();
const _tmpColor = new THREE.Color();

/**
 * Cozy stylized 3D mouse perched on top of the snowball with a diegetic
 * glowing balance ring hugging the snowball's upper cap.
 */
export class MouseRig {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'MouseRig';

    this._buildBalanceRing();
    this._buildMouseBody();

    this._time = 0;
    this._prevHeading = 0;
    this._ringColor = COLOR_STABLE.clone();
    this._fallTilt = 0;
    this._fallOffsetY = 0;
    this._fallVelY = 0;
  }

  _buildBalanceRing() {
    this.ringGroup = new THREE.Group();
    this.ringGroup.name = 'DiegeticBalanceRing';
    this.group.add(this.ringGroup);

    // Faint outer limit ring representing |b| = 1.0 (fall boundary).
    this.outerTrackMat = new THREE.MeshBasicMaterial({
      color: COLOR_SAFE_TRACK,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerGeo = new THREE.RingGeometry(0.93, 1.03, 48);
    outerGeo.rotateX(-Math.PI / 2);
    this.outerTrack = new THREE.Mesh(outerGeo, this.outerTrackMat);
    this.ringGroup.add(this.outerTrack);

    // Main high-contrast balance ring shifting cyan -> amber -> red with |b|.
    // Custom GLSL frost-pulse energy core with NormalBlending so hues stay crisp over white snow.
    this.mainRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: COLOR_STABLE.clone() },
        uDanger: { value: 0.0 },
        uOpacity: { value: 0.92 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalPos;
        void main() {
          vLocalPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDanger;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vLocalPos;
        void main() {
          float r = length(vLocalPos);
          float band = (r - 0.71) / max(0.0001, 0.90 - 0.71);
          float edge = smoothstep(0.0, 0.16, band) * smoothstep(1.0, 0.84, band);
          float core = exp(-pow((band - 0.5) * 3.1, 2.0));
          float ang = atan(vLocalPos.y, vLocalPos.x);
          float speed = 1.6 + uDanger * 5.2;
          float waveA = 0.5 + 0.5 * sin(ang * 3.0 - uTime * speed);
          float waveB = 0.5 + 0.5 * sin(ang * 8.0 + uTime * (speed * 0.65));
          float frostShimmer = 0.78 + 0.22 * waveA + 0.10 * waveB * (0.4 + 0.6 * uDanger);
          float warnPulse = 1.0 + uDanger * 0.25 * sin(uTime * 14.0);
          vec3 col = mix(uColor, vec3(0.96, 0.99, 1.0), core * (0.34 + 0.22 * waveA)) * frostShimmer * warnPulse;
          float alpha = clamp(edge * (0.52 + 0.48 * core) * uOpacity * (0.86 + 0.14 * waveA), 0.0, 1.0);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mainRingGeo = new THREE.RingGeometry(0.71, 0.90, 64);
    mainRingGeo.rotateX(-Math.PI / 2);
    this.mainRing = new THREE.Mesh(mainRingGeo, this.mainRingMat);
    this.ringGroup.add(this.mainRing);

    // Warning halo ring with soft radial glow & sweeping frost arcs when unstable.
    this.haloRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: COLOR_STABLE.clone() },
        uDanger: { value: 0.0 },
        uOpacity: { value: 0.28 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalPos;
        void main() {
          vLocalPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDanger;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vLocalPos;
        void main() {
          float r = length(vLocalPos);
          float inner = smoothstep(0.60, 0.78, r);
          float outer = smoothstep(1.14, 0.84, r);
          float radial = inner * outer;
          float ang = atan(vLocalPos.y, vLocalPos.x);
          float arc = 0.55 + 0.45 * sin(ang * 4.0 + uTime * (1.2 + uDanger * 4.8));
          float shimmer = 0.75 + 0.25 * cos(ang * 12.0 - uTime * 3.0);
          float peak = exp(-pow((r - 0.82) * 5.2, 2.0));
          float alpha = radial * (0.45 + 0.55 * peak) * arc * shimmer * uOpacity;
          if (alpha < 0.008) discard;
          vec3 col = mix(uColor, vec3(0.88, 0.97, 1.0), peak * (0.28 + 0.22 * (1.0 - uDanger)));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const haloGeo = new THREE.RingGeometry(0.60, 1.14, 64);
    haloGeo.rotateX(-Math.PI / 2);
    this.haloRing = new THREE.Mesh(haloGeo, this.haloRingMat);
    this.ringGroup.add(this.haloRing);

    // Thin radial indicator connecting cap center to exact (bx, bz) offset.
    this.lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0.1),
    ]);
    this.lineMat = new THREE.LineBasicMaterial({
      color: COLOR_STABLE,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.offsetLine = new THREE.Line(this.lineGeo, this.lineMat);
    this.group.add(this.offsetLine);

    // High-contrast marker dot showing exact (bx, bz) on top cap of the snowball.
    this.dotMat = new THREE.MeshBasicMaterial({
      color: COLOR_STABLE,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    this.offsetDot = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 10), this.dotMat);
    const dotCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.offsetDot.add(dotCore);
    this.group.add(this.offsetDot);

    // Balance drift/velocity indicator arrow showing (vbx, vbz) momentum direction
    // so the player intuitively anticipates slips and counter-steers.
    this.velArrowGroup = new THREE.Group();
    this.velArrowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const shaftGeo = new THREE.BoxGeometry(0.022, 0.012, 1);
    shaftGeo.translate(0, 0, 0.5);
    this.velArrowShaft = new THREE.Mesh(shaftGeo, this.velArrowMat);
    this.velArrowGroup.add(this.velArrowShaft);

    const headGeo = new THREE.ConeGeometry(0.048, 0.11, 8);
    headGeo.rotateX(Math.PI / 2);
    this.velArrowHead = new THREE.Mesh(headGeo, this.velArrowMat);
    this.velArrowHead.position.z = 1.02;
    this.velArrowGroup.add(this.velArrowHead);
    this.velArrowGroup.visible = false;
    this.group.add(this.velArrowGroup);
  }

  _buildMouseBody() {
    this.mouseAnchor = new THREE.Group();
    this.mouseAnchor.name = 'MouseAnchor';
    this.group.add(this.mouseAnchor);

    this.mousePivot = new THREE.Group();
    this.mouseAnchor.add(this.mousePivot);

    const furMat = new THREE.MeshStandardMaterial({
      color: 0xd4cfc7,
      roughness: 0.82,
      metalness: 0.02,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xf4ede3,
      roughness: 0.88,
      metalness: 0.0,
    });
    const pinkMat = new THREE.MeshStandardMaterial({
      color: 0xf0a1b1,
      roughness: 0.65,
      metalness: 0.02,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xec6f87,
      roughness: 0.35,
      metalness: 0.08,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x16121b,
      roughness: 0.14,
      metalness: 0.25,
    });
    const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const scarfMat = new THREE.MeshStandardMaterial({
      color: 0xd93648,
      roughness: 0.85,
      metalness: 0.0,
      emissive: 0x420b12,
      emissiveIntensity: 0.35,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf6efe6,
      roughness: 0.88,
      metalness: 0.0,
    });
    const whiskerMat = new THREE.LineBasicMaterial({
      color: 0xf2f0ed,
      transparent: true,
      opacity: 0.75,
    });

    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.y = 0.095;
    this.mousePivot.add(this.bodyGroup);

    // Plush pear-shaped torso facing +Z.
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), furMat);
    torso.scale.set(0.92, 0.82, 1.24);
    this.bodyGroup.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), bellyMat);
    belly.position.set(0, -0.024, 0.015);
    belly.scale.set(0.84, 0.68, 1.15);
    this.bodyGroup.add(belly);

    // Head group.
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.042, 0.105);
    this.bodyGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), furMat);
    head.scale.set(0.98, 0.9, 1.1);
    this.headGroup.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.078, 14), bellyMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.008, 0.075);
    this.headGroup.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), noseMat);
    nose.position.set(0, -0.004, 0.114);
    this.headGroup.add(nose);

    // Glossy eyes with catchlights.
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), eyeMat);
      eye.position.set(side * 0.036, 0.02, 0.048);
      this.headGroup.add(eye);

      const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), catchMat);
      catchlight.position.set(side * 0.039, 0.025, 0.059);
      this.headGroup.add(catchlight);
    }

    // Large rounded pink-lined ears.
    this.ears = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.052, 0.052, -0.005);
      earPivot.rotation.set(-0.18, side * -0.25, side * -0.45);
      this.headGroup.add(earPivot);

      const outerEar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.014, 18), furMat);
      outerEar.rotation.x = Math.PI / 2;
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.016, 16), pinkMat);
      innerEar.rotation.x = Math.PI / 2;
      innerEar.position.z = 0.002;
      earPivot.add(innerEar);

      this.ears.push(earPivot);
    }

    // Whiskers (3 per side).
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const wGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(side * 0.02, -0.009 + i * 0.006, 0.085),
          new THREE.Vector3(side * 0.082, -0.006 + i * 0.017, 0.072 - Math.abs(i) * 0.008),
        ]);
        this.headGroup.add(new THREE.Line(wGeo, whiskerMat));
      }
    }

    // Cozy knitted red scarf collar + fluttering trailing ends.
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.021, 10, 20), scarfMat);
    collar.position.set(0, 0.025, 0.078);
    collar.rotation.x = Math.PI / 2 - 0.35;
    this.bodyGroup.add(collar);

    const collarStripe = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.006, 8, 20), stripeMat);
    collarStripe.position.set(0, 0.027, 0.08);
    collarStripe.rotation.x = Math.PI / 2 - 0.35;
    this.bodyGroup.add(collarStripe);

    this.scarfSegs = [];
    let parentScarf = this.bodyGroup;
    for (let i = 0; i < 3; i++) {
      const segPivot = new THREE.Group();
      if (i === 0) {
        segPivot.position.set(0.048, 0.02, 0.055);
      } else {
        segPivot.position.set(0, 0, -0.072);
      }
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.042 - i * 0.005, 0.014, 0.082),
        i === 1 ? stripeMat : scarfMat
      );
      ribbon.position.set(0, 0, -0.036);
      segPivot.add(ribbon);
      parentScarf.add(segPivot);
      this.scarfSegs.push(segPivot);
      parentScarf = segPivot;
    }

    // 4 animated scrambling paws.
    this.paws = [];
    const pawCoords = [
      { x: -0.06, z: 0.062, phase: 0 },
      { x: 0.06, z: 0.062, phase: Math.PI },
      { x: -0.066, z: -0.055, phase: Math.PI },
      { x: 0.066, z: -0.055, phase: 0 },
    ];
    const pawGeo = new THREE.SphereGeometry(0.024, 10, 8);
    pawGeo.scale(0.85, 0.65, 1.35);
    for (const cfg of pawCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, 0.048, cfg.z);
      const mesh = new THREE.Mesh(pawGeo, pinkMat);
      mesh.position.y = -0.032;
      pivot.add(mesh);
      this.mousePivot.add(pivot);
      this.paws.push({ pivot, phase: cfg.phase, side: Math.sign(cfg.x) });
    }

    // Articulated multi-segment swaying tail.
    this.tailSegs = [];
    let tailParent = this.bodyGroup;
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      if (i === 0) {
        pivot.position.set(0, -0.018, -0.102);
        pivot.rotation.x = 0.25;
      } else {
        pivot.position.set(0, 0, -0.058);
      }
      const r0 = 0.015 * (1 - i * 0.17);
      const r1 = 0.015 * (1 - (i + 1) * 0.17);
      const segGeo = new THREE.CylinderGeometry(r1, r0, 0.064, 8);
      segGeo.rotateX(Math.PI / 2);
      const segMesh = new THREE.Mesh(segGeo, pinkMat);
      segMesh.position.z = -0.03;
      pivot.add(segMesh);
      tailParent.add(pivot);
      this.tailSegs.push(pivot);
      tailParent = pivot;
    }
  }

  reset() {
    this._fallTilt = 0;
    this._fallOffsetY = 0;
    this._fallVelY = 0;
  }

  /**
   * Updates mouse pose, 2nd-order balance velocity arrow, brace/crouch animation,
   * scarf wind flutter, and diegetic balance ring.
   *
   * @param {object} state Interpolated or raw simulation state ({ ball, mouse, wind, gameOver, failReason })
   * @param {number} dt Delta time in seconds
   */
  update(state, dt) {
    this._time += dt;
    const ball = state.ball;
    const mouse = state.mouse;
    const wind = state.wind;
    const r = Math.max(0.18, ball.radius);

    // Anchor whole rig at the ball's center so cap math stays exact.
    this.group.position.set(ball.x, ball.y, ball.z);

    const bx = mouse.bx || 0;
    const bz = mouse.bz || 0;
    const vbx = mouse.vbx || 0;
    const vbz = mouse.vbz || 0;
    const crouch = THREE.MathUtils.clamp(mouse.crouch || 0, 0, 1);
    const mag = Math.hypot(bx, bz);
    const clampedMag = Math.min(mag, 1.05);

    // Cap angle covering |b| = 1.0 around the snowball top dome.
    const capMaxAngle = 0.62;
    const ringRadius = Math.sin(capMaxAngle) * (r + 0.025);
    const ringY = Math.cos(capMaxAngle) * (r + 0.025);

    this.ringGroup.position.set(0, ringY, 0);
    this.ringGroup.scale.set(ringRadius, 1, ringRadius);

    // Balance color transitions: cyan (<0.72) -> amber (0.72..0.86) -> red (>=0.86).
    const warnT = 0.72;
    const slipT = 0.86;
    let pulse = 1.0;
    if (mag < warnT) {
      const f = Math.min(1, mag / warnT) * 0.25;
      _tmpColor.copy(COLOR_STABLE).lerp(COLOR_WARN, f);
    } else if (mag < slipT) {
      const f = (mag - warnT) / (slipT - warnT);
      _tmpColor.copy(COLOR_WARN).lerp(COLOR_DANGER, f * 0.65);
      pulse = 0.88 + Math.sin(this._time * 10) * 0.14;
    } else {
      _tmpColor.copy(COLOR_DANGER);
      pulse = 0.62 + Math.abs(Math.sin(this._time * 18)) * 0.55;
    }
    this._ringColor.lerp(_tmpColor, Math.min(1, dt * 12));

    const danger = THREE.MathUtils.clamp((mag - 0.35) / 0.65, 0, 1);
    this.mainRingMat.uniforms.uColor.value.copy(this._ringColor);
    this.mainRingMat.uniforms.uDanger.value = danger;
    this.mainRingMat.uniforms.uOpacity.value = Math.min(1, (0.68 + Math.min(mag, 1) * 0.3) * pulse);
    this.mainRingMat.uniforms.uTime.value = this._time;

    this.haloRingMat.uniforms.uColor.value.copy(this._ringColor);
    this.haloRingMat.uniforms.uDanger.value = danger;
    this.haloRingMat.uniforms.uOpacity.value = Math.min(0.68, (0.14 + Math.max(0, mag - 0.42) * 0.68) * pulse);
    this.haloRingMat.uniforms.uTime.value = this._time;

    this.dotMat.color.copy(this._ringColor);
    this.lineMat.color.copy(this._ringColor);

    // Compute exact surface position for (bx, bz) on top cap.
    const theta = clampedMag * capMaxAngle;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const dirX = mag > 1e-4 ? bx / mag : 0;
    const dirZ = mag > 1e-4 ? bz / mag : 1;

    const surfaceR = r + 0.01;
    const localX = dirX * sinT * surfaceR;
    const localY = cosT * surfaceR;
    const localZ = dirZ * sinT * surfaceR;

    // Position glowing offset dot & connecting radial line.
    const dotY = Math.max(ringY + 0.02, localY + 0.012);
    this.offsetDot.position.set(localX, dotY, localZ);
    const dotScale = 0.85 + r * 0.35 + (mag >= warnT ? Math.sin(this._time * 16) * 0.15 : 0);
    this.offsetDot.scale.setScalar(dotScale);

    const posAttr = this.lineGeo.attributes.position;
    posAttr.setXYZ(0, 0, r + 0.022, 0);
    posAttr.setXYZ(1, localX, dotY, localZ);
    posAttr.needsUpdate = true;

    // Update diegetic velocity/drift arrow pointing along (vbx, vbz) momentum.
    const velMag = Math.hypot(vbx, vbz);
    if (velMag > 0.09 && !state.gameOver) {
      this.velArrowGroup.visible = true;
      this.velArrowGroup.position.set(localX, dotY + 0.012, localZ);
      this.velArrowGroup.rotation.y = Math.atan2(vbx, vbz);
      const arrowLen = THREE.MathUtils.clamp(velMag * 0.22 * (0.65 + r * 0.45), 0.14, 0.72);
      this.velArrowShaft.scale.set(1, 1, arrowLen);
      this.velArrowHead.position.z = arrowLen + 0.03;
      this.velArrowMat.color.copy(this._ringColor).lerp(new THREE.Color(0xffffff), 0.42);
      this.velArrowMat.opacity = THREE.MathUtils.clamp((velMag - 0.09) * 1.4, 0.2, 0.92);
    } else {
      this.velArrowGroup.visible = false;
    }

    // Handle subtle falling tumble when the mouse slips off at gameOver.
    if (state.gameOver && state.failReason === 'fell') {
      this._fallVelY -= 9.5 * dt;
      this._fallOffsetY += this._fallVelY * dt;
      this._fallTilt += 5.5 * dt;
    } else if (state.gameOver && state.failReason === 'shattered') {
      this._fallVelY = this._fallVelY === 0 ? 1.8 : this._fallVelY - 9.0 * dt;
      this._fallOffsetY += this._fallVelY * dt;
      this._fallTilt += 4.0 * dt;
    } else {
      this._fallOffsetY = 0;
      this._fallTilt = 0;
      this._fallVelY = 0;
    }

    // Position mouse anchor on sphere cap normal, scaling gently for readability.
    this.mouseAnchor.position.set(localX, localY + this._fallOffsetY, localZ);
    _tmpVec.set(localX, localY, localZ).normalize();
    _tmpQuat.setFromUnitVectors(_up, _tmpVec);
    this.mouseAnchor.quaternion.copy(_tmpQuat);

    const mouseScale = THREE.MathUtils.clamp(Math.pow(r / 0.42, 0.22), 0.95, 1.55);
    this.mouseAnchor.scale.setScalar(mouseScale);

    // Smooth yaw heading + scramble wobble + 2nd-order lean/counter-lean in mouse-local frame.
    const targetHeading = Number.isFinite(mouse.heading) ? mouse.heading : this._prevHeading;
    this._prevHeading = targetHeading;
    const scramble = THREE.MathUtils.clamp(mouse.scramble || 0, 0, 1);
    const sprint = THREE.MathUtils.clamp(ball.sprintLevel || 0, 0, 1);
    const airLift = THREE.MathUtils.clamp((ball.airHeight || 0) / 1.4, 0, 1);

    const leanX = mouse.leanX !== undefined ? mouse.leanX : bx;
    const leanZ = mouse.leanZ !== undefined ? mouse.leanZ : bz;
    const cosH = Math.cos(-targetHeading);
    const sinH = Math.sin(-targetHeading);
    const localLeanX = leanX * cosH - leanZ * sinH;
    const localLeanZ = leanX * sinH + leanZ * cosH;

    this.mousePivot.rotation.y = targetHeading;
    this.mousePivot.rotation.z =
      -localLeanX * (0.42 - crouch * 0.14) + Math.sin(this._time * 22) * (scramble + sprint * 0.45) * 0.14 + this._fallTilt;
    this.mousePivot.rotation.x =
      localLeanZ * (0.28 - crouch * 0.1) + crouch * 0.16 + sprint * 0.24 - airLift * 0.18 + Math.cos(this._time * 18) * scramble * 0.08;

    // Running bounce + low tucked brace stance + hamster-wheel sprint stretch + airborne hop lift.
    const speed = Math.hypot(ball.vx || 0, ball.vz || 0);
    const runPhase = mouse.runPhase || 0;
    const hopAmp = Math.min(0.032, speed * 0.0042 + (scramble + sprint * 0.8) * 0.016) * (1 - crouch * 0.72);
    this.bodyGroup.position.y = 0.095 - crouch * 0.038 + airLift * 0.055 + Math.abs(Math.sin(runPhase)) * hopAmp;
    this.bodyGroup.scale.set(
      1.0 + crouch * 0.14 - sprint * 0.06,
      1.0 - crouch * 0.22 - sprint * 0.08 + airLift * 0.12,
      1.0 + crouch * 0.08 + sprint * 0.14
    );

    // Animated head bob & curious/tucked/perked ear posture.
    this.headGroup.rotation.x = -0.06 - crouch * 0.12 + sprint * 0.12 - airLift * 0.18 + Math.sin(runPhase * 2) * 0.04;
    this.headGroup.rotation.z = Math.sin(this._time * 6 + (scramble + sprint * 0.5) * 10) * (0.04 + scramble * 0.08);
    this.ears[0].rotation.x = -0.18 - crouch * 0.34 - sprint * 0.28 + airLift * 0.32 + Math.sin(this._time * 8) * 0.06;
    this.ears[1].rotation.x = -0.18 - crouch * 0.34 - sprint * 0.28 + airLift * 0.32 + Math.cos(this._time * 7.2) * 0.06;

    // 4 animated scrambling paws driven by runPhase (frantic hamster wheel on sprint, flared up mid-air!).
    const stride = THREE.MathUtils.clamp(speed * 0.14 + scramble * 0.72 + sprint * 0.55, 0.08, 1.45) * (1 - crouch * 0.48);
    for (const paw of this.paws) {
      const s = Math.sin(runPhase + paw.phase);
      const isFront = paw.pivot.position.z > 0;
      const airFlare = airLift * (isFront ? -0.95 : 0.65);
      paw.pivot.rotation.x = s * stride * 0.85 * (1 - airLift * 0.55) - crouch * 0.22 + airFlare;
      paw.pivot.position.y = 0.048 - crouch * 0.018 + (isFront ? airLift * 0.032 : 0) + Math.max(0, Math.cos(runPhase + paw.phase)) * 0.02 * stride;
      paw.pivot.position.x = paw.side * (0.062 + crouch * 0.022 + airLift * 0.018);
    }

    // Articulated swaying tail driven by tailWag + instability (tucks low when bracing, arcs back on hop).
    const tailWag = mouse.tailWag || 0;
    const wagAmp = (0.18 + scramble * 0.42 + sprint * 0.25) * (1 - crouch * 0.3);
    for (let i = 0; i < this.tailSegs.length; i++) {
      const seg = this.tailSegs[i];
      const wave = Math.sin(tailWag - i * 0.65);
      seg.rotation.y = wave * wagAmp * (0.7 + i * 0.25);
      seg.rotation.x = (i === 0 ? 0.22 - crouch * 0.32 - airLift * 0.35 : 0.04) + Math.cos(tailWag * 0.7 - i * 0.5) * 0.08;
    }

    // Cozy red scarf acts as a living wind vane — streams straight downwind even in gentle warning breeze!
    const rawWindStr = wind ? wind.strength || 0 : 0;
    const warnLvl = wind ? wind.warningLevel || 0 : 0;
    const effectiveWind = Math.max(rawWindStr, warnLvl * 0.48, sprint * 0.55);
    const windX = wind ? wind.dirX || 0 : 1;
    const windZ = wind ? wind.dirZ || 0 : 0;
    const wLen = Math.hypot(windX, windZ) || 1;
    const wnx = windX / wLen;
    const wnz = windZ / wLen;
    // Transform downwind vector into mouse-local space (local -Z is behind the mouse).
    const localWindX = wnx * cosH - wnz * sinH;
    const localWindZ = wnx * sinH + wnz * cosH;
    const downwindYaw = Math.atan2(-localWindX, -localWindZ);

    const flutterSpeed = 7.0 + effectiveWind * 22.0 + speed * 1.4;
    const flutterAmp = (0.14 + effectiveWind * 0.50 + Math.min(0.24, speed * 0.03)) * (1 - crouch * 0.15);
    const windLift = effectiveWind * 0.42;

    for (let i = 0; i < this.scarfSegs.length; i++) {
      const seg = this.scarfSegs[i];
      if (i === 0) {
        // Root segment pivots smoothly straight along downwind direction!
        seg.rotation.y = downwindYaw * Math.min(1, 0.25 + effectiveWind * 1.35) +
          Math.cos(this._time * (flutterSpeed * 0.78)) * flutterAmp * 0.28;
        seg.rotation.x = 0.06 + windLift * 0.7 + Math.sin(this._time * flutterSpeed) * flutterAmp * 0.42;
      } else {
        seg.rotation.y = Math.cos(this._time * (flutterSpeed * 0.85) - i * 0.9) * flutterAmp * 0.48;
        seg.rotation.x = 0.08 + windLift * 0.3 + Math.sin(this._time * flutterSpeed - i * 1.15) * flutterAmp * (0.55 + i * 0.28);
      }
    }

    // Subtle ear tuck against breeze (natural wind cue!).
    const earBreeze = effectiveWind * 0.32;
    this.ears[0].rotation.x = -0.18 - crouch * 0.34 - sprint * 0.28 + airLift * 0.32 - earBreeze + Math.sin(this._time * (8 + effectiveWind * 10)) * 0.06;
    this.ears[1].rotation.x = -0.18 - crouch * 0.34 - sprint * 0.28 + airLift * 0.32 - earBreeze + Math.cos(this._time * (7.2 + effectiveWind * 10)) * 0.06;
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
