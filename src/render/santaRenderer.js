import * as THREE from 'three';
import { CONFIG } from '../sim/config.js';
import { createMagicSparkleMaterial, updateMagicSparkleUniforms } from '../shaders/santaMagic.js';

const MAX_STARDUST = 96;

/**
 * Renders the magical flying Santa Claus & 4-reindeer sleigh (with Rudolph's glowing red nose),
 * golden stardust trail, and parachuting / sky-beacon Santa gift drops across Midtown NYC.
 */
export class SantaRenderer {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'SantaSystem';
    this.scene.add(this.root);

    this._time = 0;
    this._dustTimer = 0;
    this._dustCursor = 0;
    this._giftEntries = new Map();
    this._reindeerLegs = [];

    this._buildSleighAndReindeer();
    this._buildStardustPool();
    this._buildGiftResources();
  }

  _buildSleighAndReindeer() {
    this.sleighGroup = new THREE.Group();
    this.sleighGroup.name = 'SantaSleigh';
    this.sleighGroup.visible = false;
    this.root.add(this.sleighGroup);

    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.32,
      metalness: 0.25,
      emissive: 0x551015,
      emissiveIntensity: 0.55,
    });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd56a });
    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffe89e });
    const furMat = new THREE.MeshStandardMaterial({
      color: 0xf6f9fe,
      roughness: 0.85,
      emissive: 0x222834,
      emissiveIntensity: 0.2,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x241d19, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf7cbb0,
      roughness: 0.68,
      emissive: 0x26100a,
      emissiveIntensity: 0.22,
    });
    const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf4717f });
    const deerMat = new THREE.MeshStandardMaterial({
      color: 0xb07342,
      roughness: 0.74,
      emissive: 0x2a180a,
      emissiveIntensity: 0.34,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xe8d5b7,
      roughness: 0.82,
      emissive: 0x1c140a,
      emissiveIntensity: 0.2,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.4,
      emissive: 0x450a0a,
      emissiveIntensity: 0.35,
    });
    const sackMat = new THREE.MeshStandardMaterial({
      color: 0x9c6234,
      roughness: 0.86,
      emissive: 0x221206,
      emissiveIntensity: 0.24,
    });
    const noseRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b40 });
    const noseHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff4558,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Street-matched heroic scale when Santa lands right beside the player!
    const scaleRoot = new THREE.Group();
    scaleRoot.scale.setScalar(1.02);
    this.sleighGroup.add(scaleRoot);

    // Warm golden sleigh lantern PointLight illuminating Santa, sleigh & 4 reindeer at night!
    this.sleighLight = new THREE.PointLight(0xffd080, 1.9, 18, 1.6);
    this.sleighLight.position.set(0, 3.25, 1.2);
    this.sleighLight.visible = false;
    scaleRoot.add(this.sleighLight);

    // Warm golden ground glow ring underneath sleigh when landed on snow!
    const landHaloGeo = new THREE.RingGeometry(1.85, 3.25, 32);
    landHaloGeo.rotateX(-Math.PI / 2);
    this._landHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffd76e,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this._landHalo = new THREE.Mesh(landHaloGeo, this._landHaloMat);
    this._landHalo.position.set(0, 0.14, 1.6);
    this._landHalo.visible = false;
    this.sleighGroup.add(this._landHalo);

    // Pulsing cyan-gold edible ring shown ONLY when ball.radius >= CONFIG.santa.absorbRadius!
    const edibleGeo = new THREE.RingGeometry(3.6, 4.45, 36);
    edibleGeo.rotateX(-Math.PI / 2);
    this._edibleRingMat = new THREE.MeshBasicMaterial({
      color: 0x6af5d2,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this._edibleRing = new THREE.Mesh(edibleGeo, this._edibleRingMat);
    this._edibleRing.position.set(0, 0.18, 1.8);
    this._edibleRing.visible = false;
    this.sleighGroup.add(this._edibleRing);

    // Curved crimson & gold sleigh body with plush white fur rail trim.
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 4.4), redMat);
    hull.position.set(0, 1.0, 0);
    scaleRoot.add(hull);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.64, 1.55, 0.52), redMat);
    backrest.position.set(0, 1.88, -1.96);
    backrest.rotation.x = -0.22;
    scaleRoot.add(backrest);

    const backFur = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.72, 10), furMat);
    backFur.rotation.z = Math.PI / 2;
    backFur.position.set(0, 2.6, -2.14);
    scaleRoot.add(backFur);

    const frontCowling = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 2.6, 12, 1, false, 0, Math.PI), redMat);
    frontCowling.rotation.z = Math.PI / 2;
    frontCowling.position.set(0, 1.15, 2.15);
    scaleRoot.add(frontCowling);

    const trimRail = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.18, 4.55), goldMat);
    trimRail.position.set(0, 1.58, 0);
    scaleRoot.add(trimRail);

    // Plush white fur trim along both side rails.
    for (const side of [-1, 1]) {
      const sideFur = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.45, 8), furMat);
      sideFur.rotation.x = Math.PI / 2;
      sideFur.position.set(side * 1.32, 1.66, 0);
      scaleRoot.add(sideFur);
    }

    // Golden fairy dot strip along both sides of the sleigh hull.
    const fairyGeo = new THREE.SphereGeometry(0.085, 6, 6);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const bulb = new THREE.Mesh(fairyGeo, fairyMat);
        bulb.position.set(side * 1.34, 1.05 + Math.sin(i * 0.9) * 0.14, -1.75 + i * 0.72);
        scaleRoot.add(bulb);
      }
    }

    // Golden sleigh runners curving up at the front (+Z).
    for (const side of [-1, 1]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 5.2), goldMat);
      runner.position.set(side * 1.18, 0.18, 0.2);
      scaleRoot.add(runner);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.085, 6, 12, Math.PI * 0.95), goldMat);
      curl.position.set(side * 1.18, 0.64, 2.75);
      curl.rotation.y = Math.PI / 2;
      curl.rotation.x = Math.PI * 0.5;
      scaleRoot.add(curl);
      const rearCurl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 6, 10, Math.PI * 0.8), goldMat);
      rearCurl.position.set(side * 1.18, 0.42, -2.35);
      rearCurl.rotation.y = Math.PI / 2;
      rearCurl.rotation.x = -Math.PI * 0.45;
      scaleRoot.add(rearCurl);
      for (const z of [-1.2, 0.2, 1.4]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.12), goldMat);
        strut.position.set(side * 1.18, 0.48, z);
        scaleRoot.add(strut);
      }
    }

    // Bulging warm brown toy sack behind Santa with 4 colorful gifts peeking out!
    const sack = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), sackMat);
    sack.position.set(0, 2.02, -0.92);
    sack.scale.set(1.06, 1.1, 0.94);
    scaleRoot.add(sack);

    const peekGifts = [
      { x: -0.45, y: 2.95, z: -0.78, s: 0.44, c: 0x10b981, rz: 0.22 },
      { x: 0.38, y: 2.98, z: -0.95, s: 0.42, c: 0x3b82f6, rz: -0.26 },
      { x: -0.04, y: 3.12, z: -1.18, s: 0.48, c: 0xf59e0b, rz: 0.08 },
      { x: 0.54, y: 2.74, z: -0.58, s: 0.34, c: 0xec4899, rz: -0.35 },
    ];
    for (const pg of peekGifts) {
      const gMat = new THREE.MeshStandardMaterial({
        color: pg.c,
        roughness: 0.32,
        metalness: 0.15,
        emissive: pg.c,
        emissiveIntensity: 0.25,
      });
      const gBox = new THREE.Mesh(new THREE.BoxGeometry(pg.s, pg.s * 0.9, pg.s), gMat);
      gBox.position.set(pg.x, pg.y, pg.z);
      gBox.rotation.set(0.18, pg.rz * 1.4, pg.rz);
      scaleRoot.add(gBox);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(pg.s * 1.06, pg.s * 0.94, pg.s * 0.2), goldMat);
      rib.position.copy(gBox.position);
      rib.rotation.copy(gBox.rotation);
      scaleRoot.add(rib);
    }

    // Warm golden sleigh lantern hanging at rear + additive magical starburst shimmer halo!
    const sleighGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), goldMat);
    sleighGlow.position.set(0, 2.92, -2.18);
    scaleRoot.add(sleighGlow);

    this._sleighMagicMat = createMagicSparkleMaterial({ colorA: 0xffe08a, colorB: 0x5ef7c2 });
    const sleighAuraGeo = new THREE.PlaneGeometry(7.2, 7.2);
    sleighAuraGeo.rotateX(-Math.PI / 2);
    const sleighAura = new THREE.Mesh(sleighAuraGeo, this._sleighMagicMat);
    sleighAura.position.set(0, 0.22, 1.4);
    scaleRoot.add(sleighAura);

    const lanternHaloGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const lanternHaloA = new THREE.Mesh(lanternHaloGeo, this._sleighMagicMat);
    lanternHaloA.position.set(0, 2.92, -2.18);
    const lanternHaloB = new THREE.Mesh(lanternHaloGeo, this._sleighMagicMat);
    lanternHaloB.position.set(0, 2.92, -2.18);
    lanternHaloB.rotation.y = Math.PI / 2;
    scaleRoot.add(lanternHaloA, lanternHaloB);

    // Santa Claus figure with fur-trimmed coat, gold buckle, rosy cheeks, fluffy beard & waving arm!
    const santa = new THREE.Group();
    santa.position.set(0, 1.65, 0.62);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.7, 1.25, 12), redMat);
    torso.position.y = 0.62;
    santa.add(torso);
    const coatHem = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 8, 14), furMat);
    coatHem.rotation.x = Math.PI / 2;
    coatHem.position.y = 0.08;
    santa.add(coatHem);
    const furStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 0.12), furMat);
    furStrip.position.set(0, 0.64, 0.58);
    santa.add(furStrip);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.18, 12), darkMat);
    belt.position.y = 0.48;
    santa.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.1), goldMat);
    buckle.position.set(0, 0.48, 0.63);
    santa.add(buckle);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), skinMat);
    head.position.y = 1.48;
    santa.add(head);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), cheekMat);
      cheek.position.set(side * 0.22, 1.4, 0.34);
      cheek.scale.set(1.1, 0.75, 0.55);
      santa.add(cheek);
    }
    const noseS = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), cheekMat);
    noseS.position.set(0, 1.45, 0.42);
    santa.add(noseS);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.66, 10), furMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 1.12, 0.24);
    santa.add(beard);
    const beardPuff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), furMat);
    beardPuff.position.set(0, 1.24, 0.3);
    beardPuff.scale.set(1.32, 0.75, 0.8);
    santa.add(beardPuff);
    for (const side of [-1, 1]) {
      const stache = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), furMat);
      stache.position.set(side * 0.14, 1.35, 0.4);
      stache.scale.set(1.35, 0.62, 0.7);
      stache.rotation.z = side * -0.25;
      santa.add(stache);
    }
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.12, 8, 14), furMat);
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.y = 1.78;
    santa.add(hatBrim);
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.88, 10), redMat);
    hatCone.position.set(0, 2.18, -0.1);
    hatCone.rotation.x = -0.28;
    santa.add(hatCone);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), furMat);
    pom.position.set(0, 2.55, -0.26);
    santa.add(pom);

    // Left arm holding reins forward.
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.62, 0.96, 0.1);
    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.72, 8), redMat);
    lSleeve.rotation.x = -1.1;
    lSleeve.position.set(-0.08, -0.12, 0.28);
    leftArm.add(lSleeve);
    const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 6, 10), furMat);
    lCuff.position.set(-0.08, -0.26, 0.58);
    leftArm.add(lCuff);
    const lMitten = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), darkMat);
    lMitten.position.set(-0.08, -0.28, 0.66);
    leftArm.add(lMitten);
    santa.add(leftArm);

    // Right arm animated to wave happily when landed!
    this._santaWaveArm = new THREE.Group();
    this._santaWaveArm.position.set(0.62, 1.0, 0.08);
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.78, 8), redMat);
    rSleeve.position.set(0.14, 0.34, 0.04);
    rSleeve.rotation.z = -0.35;
    this._santaWaveArm.add(rSleeve);
    const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 6, 10), furMat);
    rCuff.rotation.x = Math.PI / 2;
    rCuff.position.set(0.26, 0.68, 0.04);
    this._santaWaveArm.add(rCuff);
    const rMitten = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6), darkMat);
    rMitten.position.set(0.3, 0.82, 0.04);
    this._santaWaveArm.add(rMitten);
    santa.add(this._santaWaveArm);

    scaleRoot.add(santa);

    // 4 sculpted bright chestnut Reindeer (2 pairs ahead along +Z; front-right lead is Rudolph!).
    const deerOffsets = [
      { x: -1.18, z: 5.2, isRudolph: false },
      { x: 1.18, z: 5.2, isRudolph: false },
      { x: -1.18, z: 8.8, isRudolph: false },
      { x: 1.18, z: 8.8, isRudolph: true },
    ];

    const legGeo = new THREE.CylinderGeometry(0.085, 0.065, 1.08, 7);
    legGeo.translate(0, -0.48, 0);
    const hoofGeo = new THREE.CylinderGeometry(0.08, 0.095, 0.12, 7);
    hoofGeo.translate(0, -1.0, 0);
    const earGeo = new THREE.ConeGeometry(0.09, 0.32, 6);
    const bellGeo = new THREE.SphereGeometry(0.1, 8, 6);

    for (let i = 0; i < deerOffsets.length; i++) {
      const cfg = deerOffsets[i];
      const d = new THREE.Group();
      d.position.set(cfg.x, 1.08, cfg.z);

      // Rounded chestnut torso + cream belly.
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.2, 6, 10), deerMat);
      body.rotation.x = Math.PI / 2;
      d.add(body);
      const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.95, 5, 8), bellyMat);
      belly.rotation.x = Math.PI / 2;
      belly.position.set(0, -0.15, 0.02);
      d.add(belly);

      // Fluffy cream tail.
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 6), bellyMat);
      tail.position.set(0, 0.22, -0.96);
      d.add(tail);

      // Tapered neck.
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.88, 8), deerMat);
      neck.position.set(0, 0.54, 0.78);
      neck.rotation.x = 0.28;
      d.add(neck);

      // Red collar + golden sleigh bell!
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 6, 12), collarMat);
      collar.position.set(0, 0.36, 0.72);
      collar.rotation.x = Math.PI / 2 + 0.3;
      d.add(collar);
      const bell = new THREE.Mesh(bellGeo, goldMat);
      bell.position.set(0, 0.22, 0.96);
      d.add(bell);

      // Tapered head & snout.
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), deerMat);
      cranium.position.set(0, 0.98, 1.0);
      d.add(cranium);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.52, 8), deerMat);
      snout.rotation.x = Math.PI / 2 + 0.08;
      snout.position.set(0, 0.94, 1.3);
      d.add(snout);

      // Perked ears.
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, deerMat);
        ear.position.set(side * 0.22, 1.18, 0.9);
        ear.rotation.z = side * -0.82;
        ear.rotation.x = -0.35;
        d.add(ear);
      }

      // Branching antlers (main beam + 2 tines each side).
      for (const side of [-1, 1]) {
        const mainAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.76, 6), bellyMat);
        mainAnt.position.set(side * 0.22, 1.44, 0.94);
        mainAnt.rotation.z = side * -0.46;
        mainAnt.rotation.x = -0.18;
        d.add(mainAnt);
        const tine1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.38, 5), bellyMat);
        tine1.position.set(side * 0.36, 1.56, 1.02);
        tine1.rotation.z = side * -0.12;
        tine1.rotation.x = 0.65;
        d.add(tine1);
        const tine2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.32, 5), bellyMat);
        tine2.position.set(side * 0.44, 1.72, 0.88);
        tine2.rotation.z = side * -0.85;
        d.add(tine2);
      }

      // Rudolph's glowing HDR red nose with soft halo!
      if (cfg.isRudolph) {
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), noseRedMat);
        nose.position.set(0, 0.94, 1.58);
        d.add(nose);
        const nHalo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), noseHaloMat);
        nHalo.position.set(0, 0.94, 1.58);
        d.add(nHalo);
      } else {
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), darkMat);
        nose.position.set(0, 0.94, 1.56);
        d.add(nose);
      }

      // 4 galloping legs with dark hooves.
      for (const sx of [-1, 1]) {
        for (const sz of [-0.56, 0.58]) {
          const legPivot = new THREE.Group();
          legPivot.position.set(sx * 0.24, -0.22, sz);
          legPivot.add(new THREE.Mesh(legGeo, deerMat));
          legPivot.add(new THREE.Mesh(hoofGeo, darkMat));
          d.add(legPivot);
          this._reindeerLegs.push({ leg: legPivot, phase: i * 1.1 + (sz > 0 ? 0 : Math.PI) });
        }
      }

      scaleRoot.add(d);

      // Slender golden harness rein line connecting to sleigh.
      const reinGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cfg.x * 0.45, 1.65, 2.1),
        new THREE.Vector3(cfg.x, 1.35, cfg.z - 0.6),
      ]);
      const rein = new THREE.Line(reinGeo, new THREE.LineBasicMaterial({ color: 0xffd56a, transparent: true, opacity: 0.72 }));
      scaleRoot.add(rein);
    }
  }

  _buildStardustPool() {
    this._dustPos = new Float32Array(MAX_STARDUST * 3);
    this._dustAlpha = new Float32Array(MAX_STARDUST);
    this._dustData = [];
    for (let i = 0; i < MAX_STARDUST; i++) {
      this._dustPos[i * 3 + 1] = -999;
      this._dustAlpha[i] = 0;
      this._dustData.push({ active: false, vy: 0, life: 0, maxLife: 1.5 });
    }

    this._dustGeo = new THREE.BufferGeometry();
    this._dustGeo.setAttribute('position', new THREE.BufferAttribute(this._dustPos, 3));
    this._dustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this._dustAlpha, 1));

    this._dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(240.0 / max(1.0, -mv.z), 2.0, 22.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.01) discard;
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float g = smoothstep(1.0, 0.0, d);
          gl_FragColor = vec4(1.0, 0.85, 0.42, g * g * vAlpha);
        }
      `,
    });

    this.dustPoints = new THREE.Points(this._dustGeo, this._dustMat);
    this.dustPoints.frustumCulled = false;
    this.root.add(this.dustPoints);
  }

  _buildGiftResources() {
    this._giftBoxGeo = new THREE.BoxGeometry(0.92, 0.78, 0.92);
    this._giftRibbonXGeo = new THREE.BoxGeometry(0.96, 0.82, 0.16);
    this._giftRibbonZGeo = new THREE.BoxGeometry(0.16, 0.82, 0.96);
    this._bowGeo = new THREE.TorusGeometry(0.18, 0.055, 6, 12);
    this._chuteGeo = new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this._groundHaloGeo = new THREE.RingGeometry(0.72, 1.42, 28);
    this._groundHaloGeo.rotateX(-Math.PI / 2);
    this._giftMagicGeo = new THREE.PlaneGeometry(3.2, 3.2);
    this._giftMagicGeo.rotateX(-Math.PI / 2);
    this._giftMagicMat = createMagicSparkleMaterial({ colorA: 0xffe08a, colorB: 0x5ef7c2 });

    // Subtle delicate twinkling sparkle points floating around landed gifts (replaces thick cylinder beam!).
    const sparkleCount = 12;
    const spPos = new Float32Array(sparkleCount * 3);
    const spPhase = new Float32Array(sparkleCount);
    for (let i = 0; i < sparkleCount; i++) {
      const a = (i / sparkleCount) * Math.PI * 2;
      const rad = 0.25 + (i % 3) * 0.28;
      spPos[i * 3] = Math.cos(a) * rad;
      spPos[i * 3 + 1] = 0.55 + (i / sparkleCount) * 3.1;
      spPos[i * 3 + 2] = Math.sin(a) * rad;
      spPhase[i] = i * 1.37;
    }
    this._sparkleGeo = new THREE.BufferGeometry();
    this._sparkleGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    this._sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(spPhase, 1));

    this._sparkleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 1.8 + aPhase) * 0.16;
          vTwinkle = 0.35 + 0.65 * pow(max(0.0, sin(uTime * 4.2 + aPhase * 2.1)), 2.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((135.0 + 70.0 * vTwinkle) / max(1.0, -mv.z), 2.5, 16.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vTwinkle;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          float core = smoothstep(0.8, 0.0, d);
          float crossRay = max(
            smoothstep(0.18, 0.0, abs(uv.x)) * smoothstep(0.5, 0.0, abs(uv.y)),
            smoothstep(0.18, 0.0, abs(uv.y)) * smoothstep(0.5, 0.0, abs(uv.x))
          );
          float a = clamp(core * 0.8 + crossRay * 0.65, 0.0, 1.0) * vTwinkle;
          if (a < 0.02) discard;
          gl_FragColor = vec4(1.0, 0.9, 0.58, a * 0.85);
        }
      `,
    });

    this._giftGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd75e });
    this._chuteMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.68,
      side: THREE.DoubleSide,
    });
    this._stringMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.75 });
    this._haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe07d,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  _createGiftEntry(gift) {
    const group = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color: gift.color !== undefined ? gift.color : 0xdc2626,
      roughness: 0.35,
      metalness: 0.18,
      emissive: gift.color !== undefined ? gift.color : 0xdc2626,
      emissiveIntensity: 0.25,
    });

    const box = new THREE.Mesh(this._giftBoxGeo, boxMat);
    box.position.y = 0.39;
    group.add(box);
    const rx = new THREE.Mesh(this._giftRibbonXGeo, this._giftGoldMat);
    rx.position.y = 0.39;
    group.add(rx);
    const rz = new THREE.Mesh(this._giftRibbonZGeo, this._giftGoldMat);
    rz.position.y = 0.39;
    group.add(rz);
    for (const side of [-1, 1]) {
      const bow = new THREE.Mesh(this._bowGeo, this._giftGoldMat);
      bow.position.set(side * 0.14, 0.86, 0);
      bow.rotation.z = side * -0.5;
      group.add(bow);
    }

    // Parachute canopy + 4 strings shown while falling.
    const chuteGroup = new THREE.Group();
    const canopy = new THREE.Mesh(this._chuteGeo, this._chuteMat);
    canopy.position.y = 2.6;
    chuteGroup.add(canopy);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const sGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(sx * 0.4, 0.78, sz * 0.4),
          new THREE.Vector3(sx * 0.82, 2.75, sz * 0.82),
        ]);
        chuteGroup.add(new THREE.Line(sGeo, this._stringMat));
      }
    }
    group.add(chuteGroup);

    // Delicate twinkling sparkles + soft pulsing ground halo + magic starburst disc shown once landed!
    const sparkles = new THREE.Points(this._sparkleGeo, this._sparkleMat);
    sparkles.visible = false;
    group.add(sparkles);

    const halo = new THREE.Mesh(this._groundHaloGeo, this._haloMat);
    halo.position.y = 0.08;
    halo.visible = false;
    group.add(halo);

    const magicDisc = new THREE.Mesh(this._giftMagicGeo, this._giftMagicMat);
    magicDisc.position.y = 0.1;
    magicDisc.visible = false;
    group.add(magicDisc);

    this.root.add(group);
    return { group, chuteGroup, sparkles, halo, magicDisc, boxMat };
  }

  _spawnStardust(x, y, z) {
    for (let i = 0; i < 3; i++) {
      const idx = this._dustCursor;
      this._dustCursor = (this._dustCursor + 1) % MAX_STARDUST;
      this._dustPos[idx * 3] = x + (Math.random() - 0.5) * 3.5;
      this._dustPos[idx * 3 + 1] = y + (Math.random() - 0.5) * 2.0;
      this._dustPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 3.5;
      const d = this._dustData[idx];
      d.active = true;
      d.vy = -1.2 - Math.random() * 1.4;
      d.life = 0;
      d.maxLife = 1.6 + Math.random() * 0.9;
      this._dustAlpha[idx] = 0.95;
    }
  }

  update(sim, dt = 0.016) {
    this._time += dt;
    const santa = sim.santa;

    // 1. Update flying/landing/takeoff Santa sleigh + animated reindeer + warm lantern + edible ring!
    if (santa && santa.active) {
      this.sleighGroup.visible = true;
      this.sleighLight.visible = true;
      this.sleighGroup.position.set(santa.x, santa.y, santa.z);
      this.sleighGroup.rotation.y = santa.yaw || 0;
      const isLanded = santa.state === 'landed';
      const targetPitch = Number.isFinite(santa.pitch) ? santa.pitch : 0;
      this.sleighGroup.rotation.x = isLanded ? 0 : targetPitch;
      this.sleighGroup.rotation.z = isLanded ? 0 : Math.sin(this._time * 1.8) * 0.05;

      this._landHalo.visible = isLanded;
      if (isLanded) {
        const pulse = 0.92 + Math.sin(this._time * 4.2) * 0.1;
        this._landHalo.scale.setScalar(pulse);
        this._landHaloMat.opacity = 0.34 + Math.sin(this._time * 4.2) * 0.1;
      }

      // Show pulsing cyan-gold edible ring around sleigh ONLY when ball is big enough to absorb Santa!
      const santaAbsorbR = CONFIG.santa?.absorbRadius ?? 4.2;
      const canAbsorbSanta = (sim.ball?.radius ?? 0) >= santaAbsorbR;
      this._edibleRing.visible = canAbsorbSanta;
      if (canAbsorbSanta) {
        const ePulse = 0.95 + Math.sin(this._time * 5.2) * 0.08;
        this._edibleRing.scale.setScalar(ePulse);
        this._edibleRingMat.opacity = 0.52 + Math.sin(this._time * 5.2) * 0.2;
      }

      // Friendly waving arm when Santa is landed beside the player!
      if (this._santaWaveArm) {
        this._santaWaveArm.rotation.z = isLanded
          ? Math.sin(this._time * 6.5) * 0.36
          : -0.25;
      }

      for (let i = 0; i < this._reindeerLegs.length; i++) {
        const rl = this._reindeerLegs[i];
        if (isLanded) {
          // Gentle hoof-pawing idle wait while Santa tosses gifts!
          rl.leg.rotation.x = i % 4 === 0 ? Math.max(0, Math.sin(this._time * 4.5 + i)) * 0.42 : 0.06;
        } else {
          rl.leg.rotation.x = Math.sin(this._time * 11.5 + rl.phase) * 0.65;
        }
      }

      if (!isLanded) {
        this._dustTimer += dt;
        if (this._dustTimer >= 0.04) {
          this._dustTimer = 0;
          const bx = santa.x - Math.sin(santa.yaw || 0) * 2.8;
          const bz = santa.z - Math.cos(santa.yaw || 0) * 2.8;
          this._spawnStardust(bx, santa.y + 1.0, bz);
        }
      }
    } else {
      this.sleighGroup.visible = false;
      this.sleighLight.visible = false;
      this._landHalo.visible = false;
      this._edibleRing.visible = false;
    }

    if (this._sparkleMat) {
      this._sparkleMat.uniforms.uTime.value = this._time;
    }
    if (this._sleighMagicMat) {
      updateMagicSparkleUniforms(this._sleighMagicMat, { time: this._time });
    }
    if (this._giftMagicMat) {
      updateMagicSparkleUniforms(this._giftMagicMat, { time: this._time });
    }

    // Update stardust particles.
    let dustDirty = false;
    for (let i = 0; i < MAX_STARDUST; i++) {
      const d = this._dustData[i];
      if (!d.active) continue;
      dustDirty = true;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this._dustAlpha[i] = 0;
        continue;
      }
      this._dustPos[i * 3 + 1] += d.vy * dt;
      this._dustAlpha[i] = (1 - d.life / d.maxLife) * 0.92;
    }
    if (dustDirty) {
      this._dustGeo.attributes.position.needsUpdate = true;
      this._dustGeo.attributes.aAlpha.needsUpdate = true;
    }

    // 2. Sync parachuting & landed golden-beacon Santa gifts!
    const gifts = sim.santaGifts || [];
    const seen = new Set();
    for (let i = 0; i < gifts.length; i++) {
      const g = gifts[i];
      if (g.absorbed) continue;
      seen.add(g.id);
      let entry = this._giftEntries.get(g.id);
      if (!entry) {
        entry = this._createGiftEntry(g);
        this._giftEntries.set(g.id, entry);
      }
      entry.group.position.set(g.x, g.y, g.z);
      const isFalling = g.state === 'falling';
      const isTossed = g.state === 'tossed';
      const isLanded = g.state === 'landed';
      entry.chuteGroup.visible = isFalling;
      entry.sparkles.visible = isLanded;
      entry.halo.visible = isLanded;
      entry.magicDisc.visible = isLanded;

      if (isFalling) {
        entry.group.rotation.z = Math.sin(this._time * 2.6 + (g.swayPhase || 0)) * 0.16;
        entry.group.rotation.y += dt * 0.45;
      } else if (isTossed) {
        // Tumbling cleanly through parabolic toss arc from Santa's sleigh without a parachute!
        entry.group.rotation.x += dt * 5.2;
        entry.group.rotation.z += dt * 3.8;
        entry.group.rotation.y += dt * 2.4;
      } else {
        entry.group.rotation.x = 0;
        entry.group.rotation.z = 0;
        entry.group.rotation.y = this._time * 0.9 + (g.swayPhase || 0);
        const pulse = 0.88 + Math.sin(this._time * 4.5 + i) * 0.18;
        entry.halo.scale.setScalar(pulse);
      }
    }

    for (const [id, entry] of this._giftEntries) {
      if (!seen.has(id)) {
        this.root.remove(entry.group);
        entry.boxMat.dispose();
        this._giftEntries.delete(id);
      }
    }
  }

  reset() {
    this.sleighGroup.visible = false;
    this.sleighLight.visible = false;
    this._edibleRing.visible = false;
    for (const entry of this._giftEntries.values()) {
      this.root.remove(entry.group);
      entry.boxMat.dispose();
    }
    this._giftEntries.clear();
    for (let i = 0; i < MAX_STARDUST; i++) {
      this._dustData[i].active = false;
      this._dustAlpha[i] = 0;
    }
    this._dustGeo.attributes.aAlpha.needsUpdate = true;
  }

  dispose() {
    this.reset();
    this.sleighGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this._dustGeo.dispose();
    this._dustMat.dispose();
    this._giftBoxGeo.dispose();
    this._giftRibbonXGeo.dispose();
    this._giftRibbonZGeo.dispose();
    this._bowGeo.dispose();
    this._chuteGeo.dispose();
    this._sparkleGeo.dispose();
    this._sparkleMat.dispose();
    this._groundHaloGeo.dispose();
    this._giftMagicGeo.dispose();
    this._giftMagicMat.dispose();
    this._giftGoldMat.dispose();
    this._chuteMat.dispose();
    this._stringMat.dispose();
    this._haloMat.dispose();
  }
}
