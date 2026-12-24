/**
 * SoundEngine — Hệ thống âm thanh thủ tục 100% Web Audio API cho Frostpaw Roll v2.
 * Không phụ thuộc tệp âm thanh bên ngoài.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;

    // Continuous loops
    this.rollSource = null;
    this.rollFilter = null;
    this.rollLowpass = null;
    this.rollGain = null;

    this.packSource = null;
    this.packHighpass = null;
    this.packBandpass = null;
    this.packGain = null;

    this.braceSource = null;
    this.braceFilter = null;
    this.braceGain = null;

    this.rinkSource = null;
    this.rinkFilter = null;
    this.rinkShimmer = null;
    this.rinkGain = null;

    this.windLowSource = null;
    this.windLowFilter = null;
    this.windLowGain = null;

    this.windHighSource = null;
    this.windHighFilter = null;
    this.windHighGain = null;

    this.cityAmbSource = null;
    this.cityAmbFilter = null;
    this.cityAmbGain = null;

    this._elapsed = 0;
    this._lastSteamTime = -10;
    this._lastMeltTime = -10;
    this._lastBumpTime = -10;
    this._lastAbsorbTime = -10;
    this._comboCount = 0;
    this._comboLastTime = -10;
    this._lastCurbTime = -10;
    this._lastHornTime = -10;
    this._lastBoostTime = -10;
    this._lastDriftTime = -10;
    this._lastNearMissTime = -10;
  }

  /** Khởi tạo & mở khóa AudioContext trong tương tác người dùng đầu tiên. */
  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this._buildGraph();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(ctx.destination);

    // Bộ đệm nhiễu trắng pha hồng dùng chung (3.5 giây)
    const length = Math.floor(ctx.sampleRate * 3.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.62 + white * 0.38;
      data[i] = Math.max(-1, Math.min(1, last * 1.35));
    }
    this.noiseBuffer = buffer;

    // 1. Vòng lặp tiếng tuyết lăn (bandpass noise hạ tần theo kích thước cầu)
    this.rollSource = ctx.createBufferSource();
    this.rollSource.buffer = this.noiseBuffer;
    this.rollSource.loop = true;

    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 620;
    this.rollFilter.Q.value = 0.85;

    this.rollLowpass = ctx.createBiquadFilter();
    this.rollLowpass.type = 'lowpass';
    this.rollLowpass.frequency.value = 1800;

    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;

    this.rollSource.connect(this.rollFilter);
    this.rollFilter.connect(this.rollLowpass);
    this.rollLowpass.connect(this.rollGain);
    this.rollGain.connect(this.masterGain);
    this.rollSource.start();

    // 1b. Tiếng nén/hút tuyết xốp giòn nhẹ (modulate bởi ball.snowAbsorbRate)
    this.packSource = ctx.createBufferSource();
    this.packSource.buffer = this.noiseBuffer;
    this.packSource.loop = true;

    this.packHighpass = ctx.createBiquadFilter();
    this.packHighpass.type = 'highpass';
    this.packHighpass.frequency.value = 1650;

    this.packBandpass = ctx.createBiquadFilter();
    this.packBandpass.type = 'bandpass';
    this.packBandpass.frequency.value = 2650;
    this.packBandpass.Q.value = 2.4;

    this.packGain = ctx.createGain();
    this.packGain.gain.value = 0;

    this.packSource.connect(this.packHighpass);
    this.packHighpass.connect(this.packBandpass);
    this.packBandpass.connect(this.packGain);
    this.packGain.connect(this.masterGain);
    this.packSource.start();

    // 2. Tiếng cào tuyết mượt khi bám trụ / phanh (Space / Shift)
    this.braceSource = ctx.createBufferSource();
    this.braceSource.buffer = this.noiseBuffer;
    this.braceSource.loop = true;

    this.braceFilter = ctx.createBiquadFilter();
    this.braceFilter.type = 'bandpass';
    this.braceFilter.frequency.value = 1280;
    this.braceFilter.Q.value = 1.25;

    this.braceGain = ctx.createGain();
    this.braceGain.gain.value = 0;

    this.braceSource.connect(this.braceFilter);
    this.braceFilter.connect(this.braceGain);
    this.braceGain.connect(this.masterGain);
    this.braceSource.start();

    // 3. Tiếng lướt băng pha lê cộng hưởng trên Wollman / Rockefeller Rink & băng đen
    this.rinkSource = ctx.createBufferSource();
    this.rinkSource.buffer = this.noiseBuffer;
    this.rinkSource.loop = true;

    this.rinkFilter = ctx.createBiquadFilter();
    this.rinkFilter.type = 'bandpass';
    this.rinkFilter.frequency.value = 2150;
    this.rinkFilter.Q.value = 5.4;

    this.rinkShimmer = ctx.createBiquadFilter();
    this.rinkShimmer.type = 'highpass';
    this.rinkShimmer.frequency.value = 1100;

    this.rinkGain = ctx.createGain();
    this.rinkGain.gain.value = 0;

    this.rinkSource.connect(this.rinkShimmer);
    this.rinkShimmer.connect(this.rinkFilter);
    this.rinkFilter.connect(this.rinkGain);
    this.rinkGain.connect(this.masterGain);
    this.rinkSource.start();

    // 4. Vòng lặp tiếng gió bão (2 lớp bandpass cộng hưởng quét theo warningLevel/strength)
    this.windLowSource = ctx.createBufferSource();
    this.windLowSource.buffer = this.noiseBuffer;
    this.windLowSource.loop = true;

    this.windLowFilter = ctx.createBiquadFilter();
    this.windLowFilter.type = 'bandpass';
    this.windLowFilter.frequency.value = 210;
    this.windLowFilter.Q.value = 2.6;

    this.windLowGain = ctx.createGain();
    this.windLowGain.gain.value = 0;

    this.windLowSource.connect(this.windLowFilter);
    this.windLowFilter.connect(this.windLowGain);
    this.windLowGain.connect(this.masterGain);
    this.windLowSource.start();

    this.windHighSource = ctx.createBufferSource();
    this.windHighSource.buffer = this.noiseBuffer;
    this.windHighSource.loop = true;

    this.windHighFilter = ctx.createBiquadFilter();
    this.windHighFilter.type = 'bandpass';
    this.windHighFilter.frequency.value = 680;
    this.windHighFilter.Q.value = 4.2;

    this.windHighGain = ctx.createGain();
    this.windHighGain.gain.value = 0;

    this.windHighSource.connect(this.windHighFilter);
    this.windHighFilter.connect(this.windHighGain);
    this.windHighGain.connect(this.masterGain);
    this.windHighSource.start();

    // 5. Nền gió bão đô thị đêm NYC trầm sâu (giúp Midtown rộng lớn và sống động)
    this.cityAmbSource = ctx.createBufferSource();
    this.cityAmbSource.buffer = this.noiseBuffer;
    this.cityAmbSource.loop = true;

    this.cityAmbFilter = ctx.createBiquadFilter();
    this.cityAmbFilter.type = 'lowpass';
    this.cityAmbFilter.frequency.value = 185;
    this.cityAmbFilter.Q.value = 0.7;

    this.cityAmbGain = ctx.createGain();
    this.cityAmbGain.gain.value = 0;

    this.cityAmbSource.connect(this.cityAmbFilter);
    this.cityAmbFilter.connect(this.cityAmbGain);
    this.cityAmbGain.connect(this.masterGain);
    this.cityAmbSource.start();
  }

  /** Đảo trạng thái tắt/bật tiếng và trả về giá trị muted mới. */
  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.03);
    }
    return this.muted;
  }

  /** Cập nhật vòng lặp âm thanh liên tục và phát hiệu ứng cho từng sự kiện mô phỏng. */
  update(sim, events = [], dt = 1 / 60) {
    this._elapsed += dt;
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const ball = sim?.ball;
    const mouse = sim?.mouse;
    const wind = sim?.wind;
    const surfaceType = sim?.surface?.surface || 'snow';
    const zoneType = sim?.surface?.zone || '';
    const isIceSurface = surfaceType === 'ice' || zoneType === 'rink';
    const isGameOver = Boolean(sim?.gameOver);

    // --- Tiếng tuyết lăn + cào tuyết bám trụ + lướt băng pha lê ---
    if (ball && !isGameOver) {
      const speed = Math.hypot(ball.vx || 0, ball.vz || 0);
      const radius = Math.max(0.22, ball.radius || 0.42);
      const crouch = Math.max(0, Math.min(1, mouse?.crouch || 0));

      const sizeNorm = Math.min(1, Math.max(0, (radius - 0.35) / 2.8));
      const baseFreq = 760 * (1 - sizeNorm * 0.62) + Math.min(speed * 18, 220);

      let targetFreq = baseFreq;
      let targetLP = 2200 - sizeNorm * 900;
      let targetGain = Math.min(0.24, speed * 0.022) * (0.72 + sizeNorm * 0.38);

      if (isIceSurface) {
        targetFreq = 1150 + speed * 28;
        targetLP = 3000;
        targetGain *= 0.25;
      } else if (surfaceType === 'salt') {
        targetFreq = baseFreq * 1.35 + 240;
        targetLP = 3600;
        targetGain *= 1.1;
      } else if (surfaceType === 'steam') {
        targetFreq = baseFreq * 1.15 + 140;
        targetGain *= 0.85;
      } else if (zoneType === 'ramp') {
        targetFreq = baseFreq * 1.12;
        targetGain *= 1.05;
      }

      if (speed < 0.2) targetGain = 0;

      this.rollFilter.frequency.setTargetAtTime(Math.max(120, targetFreq), now, 0.06);
      this.rollLowpass.frequency.setTargetAtTime(Math.max(360, targetLP), now, 0.08);
      this.rollGain.gain.setTargetAtTime(targetGain, now, 0.05);

      // Tiếng tuyết xốp dính & nén lấp lánh trên tuyết sạch (tách biệt hẳn băng & muối)
      const absorbRate = Math.max(0, ball.snowAbsorbRate || 0);
      const packActive = !isIceSurface && surfaceType === 'snow' && absorbRate > 0.0005;
      const packNorm = packActive ? Math.min(1, absorbRate / 0.045) : 0;
      const speedNorm = Math.min(1, speed / 9.0);
      const packGainTarget = packActive ? (0.018 + packNorm * 0.052) * (0.45 + speedNorm * 0.55) : 0;
      const packFreqTarget = 2250 + speed * 92 + Math.sin(this._elapsed * 9.5) * 260;
      this.packBandpass.frequency.setTargetAtTime(packFreqTarget, now, 0.055);
      this.packGain.gain.setTargetAtTime(packGainTarget, now, 0.06);

      // Tiếng cào tuyết khi bám trụ (Space / Shift)
      const braceSpeedNorm = Math.min(1, Math.max(0, (speed - 0.45) / 6.5));
      const braceSurfaceScale = isIceSurface ? 0.55 : surfaceType === 'salt' ? 1.15 : 1.0;
      const braceGainTarget = crouch * braceSpeedNorm * 0.165 * braceSurfaceScale;
      const braceFreqTarget = isIceSurface
        ? 1950 + speed * 95
        : 980 + crouch * 420 + speed * 58;
      this.braceFilter.frequency.setTargetAtTime(braceFreqTarget, now, 0.06);
      this.braceFilter.Q.setTargetAtTime(isIceSurface ? 3.2 : 1.25, now, 0.08);
      this.braceGain.gain.setTargetAtTime(braceGainTarget, now, 0.045);

      // Tiếng lướt băng pha lê cộng hưởng khi đi nhanh trên sân băng / băng đen
      const rinkSpeedNorm = Math.min(1, Math.max(0, (speed - 1.1) / 7.5));
      const rinkGainTarget = isIceSurface ? rinkSpeedNorm * 0.085 : 0;
      const rinkShimmerFreq = 1850 + speed * 115 + Math.sin(this._elapsed * 4.3) * 140;
      this.rinkFilter.frequency.setTargetAtTime(rinkShimmerFreq, now, 0.08);
      this.rinkGain.gain.setTargetAtTime(rinkGainTarget, now, 0.07);
    } else {
      this.rollGain.gain.setTargetAtTime(0, now, 0.06);
      this.packGain.gain.setTargetAtTime(0, now, 0.05);
      this.braceGain.gain.setTargetAtTime(0, now, 0.05);
      this.rinkGain.gain.setTargetAtTime(0, now, 0.08);
    }

    // --- Tiếng gió rít bão tuyết & nền đêm đô thị NYC ---
    const warn = Math.max(0, Math.min(1, wind?.warningLevel || 0));
    const gust = Math.max(0, Math.min(1, wind?.strength || 0));
    const sway = Math.sin(this._elapsed * 1.35) * 0.5 + 0.5;
    const swayFast = Math.sin(this._elapsed * 3.1 + 1.2) * 0.5 + 0.5;

    const windIntensity = Math.max(0.08, warn * 0.65 + gust * 1.0);
    const lowFreq = 165 + gust * 185 + warn * 115 + sway * 55;
    const highFreq = 460 + gust * 660 + warn * 390 + swayFast * 195;
    const lowVol = isGameOver ? 0.045 : 0.024 + windIntensity * 0.145;
    const highVol = isGameOver ? 0.015 : 0.01 + Math.pow(windIntensity, 1.25) * 0.105;

    this.windLowFilter.frequency.setTargetAtTime(lowFreq, now, 0.12);
    this.windLowGain.gain.setTargetAtTime(lowVol, now, 0.12);
    this.windHighFilter.frequency.setTargetAtTime(highFreq, now, 0.1);
    this.windHighGain.gain.setTargetAtTime(highVol, now, 0.12);

    // Nền đô thị trầm dịu xuyên suốt bão đêm NYC
    const cityBreath = Math.sin(this._elapsed * 0.42) * 0.5 + 0.5;
    const cityGainTarget = isGameOver ? 0.028 : 0.048 + gust * 0.032 + cityBreath * 0.012;
    this.cityAmbFilter.frequency.setTargetAtTime(155 + gust * 90 + cityBreath * 35, now, 0.2);
    this.cityAmbGain.gain.setTargetAtTime(cityGainTarget, now, 0.2);

    // --- Hiệu ứng một lần từ events ---
    if (!events || events.length === 0) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || !ev.type) continue;
      switch (ev.type) {
        case 'bump':
          if (this._elapsed - this._lastBumpTime > 0.09) {
            this._playBump(ev);
            this._lastBumpTime = this._elapsed;
          }
          break;
        case 'absorbed':
          if (this._elapsed - this._lastAbsorbTime > 0.045) {
            this._playAbsorb(ev, ball?.radius || 0.5);
            this._lastAbsorbTime = this._elapsed;
          }
          break;
        case 'steam':
          if (this._elapsed - this._lastSteamTime > 0.22) {
            this._playSteamHiss();
            this._lastSteamTime = this._elapsed;
          }
          break;
        case 'melt':
          if (this._elapsed - this._lastMeltTime > 0.24) {
            this._playSaltSizzle();
            this._lastMeltTime = this._elapsed;
          }
          break;
        case 'curbHop':
          if (this._elapsed - this._lastCurbTime > 0.12) {
            this._playCurbHop();
            this._lastCurbTime = this._elapsed;
          }
          break;
        case 'carHorn':
          if (this._elapsed - this._lastHornTime > 0.25) {
            this._playCarHorn(ev);
            this._lastHornTime = this._elapsed;
          }
          break;
        case 'santaFlyby':
          this._playSleighBells();
          break;
        case 'santaLanding':
          this._playSantaLanding();
          break;
        case 'santaGiftDrop':
          this._playSantaGiftDrop();
          break;
        case 'santaGift':
          this._playSantaGiftChime();
          break;
        case 'santaAbsorbed':
          this._playSantaAbsorbed();
          break;
        case 'statueDiscovered':
          this._playStatueDiscovered();
          break;
        case 'statueAbsorbed':
          this._playStatueAbsorbed();
          break;
        case 'landmarkDiscovered':
          this._playDiscoveryChord();
          break;
        case 'snowGlobe':
          this._playSnowGlobeMusicBox();
          break;
        case 'rampBoost':
          if (this._elapsed - this._lastBoostTime > 0.8) {
            this._playRampBoostWhoosh();
            this._lastBoostTime = this._elapsed;
          }
          break;
        case 'hop':
          this._playHop(ev);
          break;
        case 'land':
          this._playLand(ev);
          break;
        case 'drift':
          if (this._elapsed - this._lastDriftTime > 0.16) {
            this._playDrift(ev);
            this._lastDriftTime = this._elapsed;
          }
          break;
        case 'nearMiss':
          if (this._elapsed - this._lastNearMissTime > 0.9) {
            this._playNearMiss(ev);
            this._lastNearMissTime = this._elapsed;
          }
          break;
        case 'gustWarning':
          this._playGustWarning();
          break;
        case 'gustStart':
          this._playGustStart();
          break;
        case 'shatter':
          this._playShatter();
          break;
        case 'fall':
          this._playMouseFall();
          break;
        default:
          break;
      }
    }
  }

  _playBump(ev) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const intensity = Math.max(0.35, Math.min(1, ev.intensity ?? (ev.damage ? ev.damage * 4 : 0.6)));

    this._noiseBurst({
      start: now,
      duration: 0.13 + intensity * 0.08,
      filterType: 'bandpass',
      freqStart: 1350,
      freqEnd: 420,
      q: 1.4,
      gain: 0.24 * intensity,
    });

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(0.28 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  _playAbsorb(ev, ballRadius) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const kind = ev?.kind || '';
    const scaleNorm = Math.min(1, Math.max(0, (ballRadius - 0.4) / 5.2));

    // Âm gõ nhẹ tách biệt khi món đồ đã quá nhỏ (grew === false / outgrown === true)
    if (ev?.outgrown === true || ev?.grew === false) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.055);
      g.gain.setValueAtTime(0.065, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);
      return;
    }

    // Chuỗi combo tăng dần cao độ kiểu Tasty Planet (reset sau 1.6s không ăn đồ)
    if (this._elapsed - this._comboLastTime <= 1.6) {
      this._comboCount = Math.min(10, this._comboCount + 1);
    } else {
      this._comboCount = 0;
    }
    this._comboLastTime = this._elapsed;
    const comboMult = Math.pow(1.06, this._comboCount);

    // Xử lý âm đặc trưng cho rác phố mới v3.1
    if (kind === 'bottle') {
      // Tiếng kính lanh canh trong trẻo + pop tăng theo combo
      const f1 = (980 + Math.random() * 110) * comboMult;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(f1, now);
      o2.frequency.setValueAtTime(f1 * 1.52, now);
      o1.frequency.exponentialRampToValueAtTime(f1 * 1.08, now + 0.14);
      o2.frequency.exponentialRampToValueAtTime(f1 * 1.64, now + 0.1);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      o1.connect(g);
      o2.connect(g);
      g.connect(this.masterGain);
      o1.start(now);
      o2.start(now);
      o1.stop(now + 0.19);
      o2.stop(now + 0.19);

      this._noiseBurst({
        start: now,
        duration: 0.045,
        filterType: 'highpass',
        freqStart: 3800 * Math.min(1.4, comboMult),
        freqEnd: 2400,
        q: 1.8,
        gain: 0.065,
      });
      return;
    }

    if (kind === 'plasticbottle') {
      // Tiếng bóp chai nhựa giòn rộp rộp + pop nảy theo combo
      const baseFreq = (480 + Math.random() * 75) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + 0.095);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);

      this._noiseBurst({
        start: now,
        duration: 0.04,
        filterType: 'bandpass',
        freqStart: 2900,
        freqEnd: 1700,
        q: 2.2,
        gain: 0.09,
      });
      this._noiseBurst({
        start: now + 0.028,
        duration: 0.045,
        filterType: 'highpass',
        freqStart: 3400,
        freqEnd: 2000,
        q: 1.4,
        gain: 0.06,
      });
      return;
    }

    if (kind === 'trashbag') {
      // Tiếng sột soạt túi rác đen + bụp êm
      const baseFreq = (210 + Math.random() * 35) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + 0.13);
      g.gain.setValueAtTime(0.17, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);

      this._noiseBurst({
        start: now,
        duration: 0.11,
        filterType: 'bandpass',
        freqStart: 1350,
        freqEnd: 520,
        q: 1.0,
        gain: 0.11,
      });
      return;
    }

    if (kind === 'cardboard') {
      // Tiếng gõ thùng các-tông rỗng + sột soạt ấm
      const baseFreq = (255 + Math.random() * 40) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.14);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);

      this._noiseBurst({
        start: now,
        duration: 0.095,
        filterType: 'bandpass',
        freqStart: 1050,
        freqEnd: 380,
        q: 1.3,
        gain: 0.12,
      });
      return;
    }

    // Âm hưởng Noel lung linh cho đồ trang trí Giáng sinh v5
    if (
      kind === 'bell' ||
      kind === 'bauble' ||
      kind === 'lantern' ||
      kind === 'star_orn'
    ) {
      const f = (kind === 'bell' ? 1180 : kind === 'star_orn' ? 1280 : kind === 'bauble' ? 1020 : 880) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.02, now + 0.24);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
      return;
    }

    if (
      kind === 'gift' ||
      kind === 'biggift' ||
      kind === 'present_stack' ||
      kind === 'nutcracker' ||
      kind === 'candycane' ||
      kind === 'gingerbread' ||
      kind === 'wreath' ||
      kind === 'snowman' ||
      kind === 'xmas_tree'
    ) {
      const isHeavy = kind === 'snowman' || kind === 'xmas_tree';
      const baseFreq = (isHeavy ? 210 : kind === 'biggift' || kind === 'present_stack' || kind === 'nutcracker' || kind === 'wreath' ? 340 : 490) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isHeavy ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + 0.075);
      g.gain.setValueAtTime(isHeavy ? 0.24 : 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.24 : 0.16));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + (isHeavy ? 0.26 : 0.18));

      this._noiseBurst({
        start: now,
        duration: isHeavy ? 0.18 : 0.08,
        filterType: isHeavy ? 'bandpass' : 'highpass',
        freqStart: isHeavy ? 1100 : 2800,
        freqEnd: isHeavy ? 320 : 1400,
        q: 1.3,
        gain: isHeavy ? 0.17 : 0.065,
      });
      return;
    }

    // Xác định hạng nặng của các vật thể khác (1: rác nhỏ .. 4: xe / ki-ốt khổng lồ)
    let tier = 2;
    if (kind === 'can' || kind === 'coffee' || kind === 'newspaper' || kind === 'pizzabox' || kind === 'brick') {
      tier = 1;
    } else if (
      kind === 'bench' ||
      kind === 'hotdogcart' ||
      kind === 'newsstand' ||
      kind === 'tree' ||
      kind === 'lamp'
    ) {
      tier = 3;
    } else if (
      kind === 'parkedcar' ||
      kind === 'taxi' ||
      kind === 'plow' ||
      kind === 'kiosk' ||
      kind === 'ornament'
    ) {
      tier = 4;
    }

    if (tier === 1) {
      // Tiếng tách/bật nhẹ giòn cho rác nhỏ (lon, cốc cà phê, hộp pizza, báo)
      const baseFreq = (420 + Math.random() * 85 - scaleNorm * 45) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.75, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, now + 0.1);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.12);

      this._noiseBurst({
        start: now,
        duration: 0.055,
        filterType: 'bandpass',
        freqStart: 2200,
        freqEnd: 1100,
        q: 1.5,
        gain: 0.08,
      });
    } else if (tier === 2) {
      // Pop ấm tai + tiếng gõ gỗ/kim loại vừa phải cho đồ phố nhỏ
      const baseFreq = (265 - scaleNorm * 65 + Math.random() * 35) * comboMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.065);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.15);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);

      this._noiseBurst({
        start: now,
        duration: 0.095,
        filterType: 'lowpass',
        freqStart: 680,
        freqEnd: 230,
        q: 0.9,
        gain: 0.13 + (ev?.bonus ? Math.min(0.06, ev.bonus * 0.4) : 0),
      });
    } else if (tier === 3) {
      // Tiếng nhổ cây/cột đèn, ghế đá/sạp báo nặng chắc tai
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((kind === 'lamp' ? 210 : 155) * Math.min(1.35, comboMult), now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      g.gain.setValueAtTime(0.3, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);

      // Tiếng rễ/kim loại bật khỏi tuyết
      this._noiseBurst({
        start: now,
        duration: 0.22,
        filterType: 'bandpass',
        freqStart: kind === 'lamp' ? 1450 : 920,
        freqEnd: 240,
        q: kind === 'lamp' ? 2.1 : 1.0,
        gain: 0.22,
      });
    } else {
      // Bùng nổ trầm đầy lực khi cuốn xe hơi, Taxi vàng, xe ủi tuyết, ki-ốt, quả châu khổng lồ!
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(112, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.36);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      sg.gain.setValueAtTime(0.34, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      sub.connect(lp);
      lp.connect(sg);
      sg.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.4);

      this._noiseBurst({
        start: now,
        duration: 0.34,
        filterType: 'bandpass',
        freqStart: 1200,
        freqEnd: 190,
        q: 0.85,
        gain: 0.3,
      });
      this._noiseBurst({
        start: now + 0.03,
        duration: 0.2,
        filterType: 'highpass',
        freqStart: 2200,
        freqEnd: 850,
        q: 1.2,
        gain: 0.14,
      });

      // Chime thưởng ấm nâng theo combo khi cuốn bậc 4–5
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime((kind === 'ornament' ? 660 : 520) * comboMult, now + 0.04);
      chime.frequency.exponentialRampToValueAtTime(
        (kind === 'ornament' ? 990 : 740) * comboMult,
        now + 0.18
      );
      cg.gain.setValueAtTime(0.001, now + 0.04);
      cg.gain.linearRampToValueAtTime(0.095, now + 0.065);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(now + 0.04);
      chime.stop(now + 0.3);
    }
  }

  _playSteamHiss() {
    const now = this.ctx.currentTime;
    this._noiseBurst({
      start: now,
      duration: 0.24,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 1650,
      q: 0.9,
      gain: 0.11,
    });
  }

  _playSaltSizzle() {
    const now = this.ctx.currentTime;
    this._noiseBurst({
      start: now,
      duration: 0.18,
      filterType: 'highpass',
      freqStart: 3600,
      freqEnd: 2600,
      q: 1.0,
      gain: 0.085,
    });
  }

  _playSleighBells() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Chuông xe trượt tuần lộc lấp lánh xa xa (chuỗi leng keng kim loại mềm)
    const hits = [0, 0.14, 0.27, 0.42, 0.56, 0.72, 0.88];
    const baseNotes = [2093, 2349, 2637, 2093, 2637, 2960, 3136];
    for (let i = 0; i < hits.length; i++) {
      const start = now + hits[i];
      const freq = baseNotes[i % baseNotes.length];
      const osc = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      o2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      o2.frequency.setValueAtTime(freq * 1.503, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.055, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      o2.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      o2.start(start);
      osc.stop(start + 0.3);
      o2.stop(start + 0.3);
    }
  }

  _playSantaLanding() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Tiếng xe trượt đáp êm xuống nền tuyết
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(108, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    tg.gain.setValueAtTime(0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.28);

    this._noiseBurst({
      start: now,
      duration: 0.28,
      filterType: 'lowpass',
      freqStart: 680,
      freqEnd: 220,
      q: 0.8,
      gain: 0.16,
    });

    // Chuông xe trượt mừng đáp đất
    const bellNotes = [1760, 2217, 2637, 3520];
    for (let i = 0; i < bellNotes.length; i++) {
      const start = now + 0.05 + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bellNotes[i], start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.068, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.36);
    }
  }

  _playSantaGiftDrop() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Tiếng hộp quà rơi nhẹ vui tai + ngân ánh vàng nhỏ
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);

    this._noiseBurst({
      start: now + 0.04,
      duration: 0.09,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 460,
      q: 1.0,
      gain: 0.055,
    });
  }

  _playSantaGiftChime() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Hợp âm Christmas major-9th ấm áp lấp lánh (C5 - E5 - G5 - B5 - D6)
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.58);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.6);
    }
  }

  _playStatueDiscovered() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Chuông đồng khám phá tượng thanh lịch nhẹ nhàng
    const notes = [587.33, 880.0, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      const start = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.08, start + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.68);
    }
  }

  _playStatueAbsorbed() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Thump đá/đồng + hộp nhạc rộn ràng khi cuốn tượng!
    this._noiseBurst({
      start: now,
      duration: 0.28,
      filterType: 'bandpass',
      freqStart: 980,
      freqEnd: 220,
      q: 1.0,
      gain: 0.24,
    });
    this._playSnowGlobeMusicBox();
  }

  _playSantaAbsorbed() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Crunch khổng lồ + sub-bass + hồi chuông xe trượt thắng lợi!
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(124, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.44);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    sg.gain.setValueAtTime(0.36, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(lp);
    lp.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.48);

    this._noiseBurst({
      start: now,
      duration: 0.38,
      filterType: 'bandpass',
      freqStart: 1450,
      freqEnd: 210,
      q: 0.85,
      gain: 0.32,
    });
    this._playSleighBells();
    this._playSantaGiftChime();
  }

  _playSnowGlobeMusicBox() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Hộp nhạc Giáng sinh trong trẻo lấp lánh (G5 - B5 - D6 - F#6 - G6)
    const notes = [783.99, 987.77, 1174.66, 1479.98, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      const start = now + i * 0.085;
      const osc = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      o2.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      o2.frequency.setValueAtTime(notes[i] * 2.0, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.095, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.72);
      osc.connect(g);
      o2.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      o2.start(start);
      osc.stop(start + 0.75);
      o2.stop(start + 0.75);
    }
  }

  _playRampBoostWhoosh() {
    const now = this.ctx.currentTime;
    // Âm vút gió trượt dốc tuyết tăng tốc cực sướng
    this._noiseBurst({
      start: now,
      duration: 0.48,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2200,
      q: 1.9,
      gain: 0.19,
      attack: 0.06,
    });
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  _playDiscoveryChord() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Hợp âm khám phá ấm dịu (F4 - A4 - C5 - E5)
    const notes = [349.23, 440.0, 523.25, 659.25];
    for (let i = 0; i < notes.length; i++) {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.085, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.72);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.75);
    }
  }

  _playHop(ev) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const boosted = Boolean(ev?.rampBoosted);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(boosted ? 240 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(boosted ? 620 : 440, now + 0.16);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(boosted ? 0.18 : 0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    this._noiseBurst({
      start: now,
      duration: 0.11,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 2400,
      q: 1.5,
      gain: 0.09,
    });
  }

  _playLand(ev) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const imp = Math.max(0.25, Math.min(1, ev?.impact ?? 0.5));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.22 * imp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);

    this._noiseBurst({
      start: now,
      duration: 0.14,
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 280,
      q: 0.9,
      gain: 0.18 * imp,
    });
  }

  _playDrift(ev) {
    const now = this.ctx.currentTime;
    const intensity = Math.max(0.3, Math.min(1, ev?.intensity ?? 0.5));
    this._noiseBurst({
      start: now,
      duration: 0.13,
      filterType: 'bandpass',
      freqStart: 1700,
      freqEnd: 950,
      q: 2.2,
      gain: 0.085 * intensity,
      attack: 0.02,
    });
  }

  _playNearMiss(ev) {
    const now = this.ctx.currentTime;
    // Fast Doppler wind whoosh as a speeding NYC vehicle zips right past!
    this._noiseBurst({
      start: now,
      duration: 0.36,
      filterType: 'bandpass',
      freqStart: 1850,
      freqEnd: 290,
      q: 1.8,
      gain: 0.24,
      attack: 0.04,
    });
    this._playCarHorn(ev);
  }

  _playCarHorn(ev) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vt = ev?.vehicleType;
    if (vt === 'truck' || vt === 'holiday_truck') {
      // Deep dual-tone NYC air horn for box trucks & giant Christmas semis!
      const dur = vt === 'holiday_truck' ? 0.36 : 0.24;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 780;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.02);
      g.gain.setValueAtTime(0.12, now + dur - 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.value = vt === 'holiday_truck' ? 164 : 185;
      o2.frequency.value = vt === 'holiday_truck' ? 207 : 233;
      o1.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      o1.start(now);
      o2.start(now);
      o1.stop(now + dur + 0.02);
      o2.stop(now + dur + 0.02);
      return;
    }

    const pitchScale = vt === 'plow' ? 0.78 : 0.96 + Math.random() * 0.1;
    // Còi kép NYC hoảng loạn "beep-beep!" (~415 Hz + ~518 Hz qua bandpass)
    const beeps = [
      { offset: 0, dur: 0.12 },
      { offset: 0.17, dur: 0.16 },
    ];
    for (let i = 0; i < beeps.length; i++) {
      const start = now + beeps[i].offset;
      const dur = beeps[i].dur;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 920 * pitchScale;
      bp.Q.value = 1.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.012);
      g.gain.setValueAtTime(0.095, start + dur - 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.value = 415 * pitchScale;
      o2.frequency.value = 518 * pitchScale;

      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);

      o1.start(start);
      o2.start(start);
      o1.stop(start + dur + 0.01);
      o2.stop(start + dur + 0.01);
    }
  }

  _playCurbHop() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);

    this._noiseBurst({
      start: now,
      duration: 0.08,
      filterType: 'lowpass',
      freqStart: 520,
      freqEnd: 190,
      q: 0.9,
      gain: 0.1,
    });
  }

  _playGustWarning() {
    const now = this.ctx.currentTime;
    this._noiseBurst({
      start: now,
      duration: 0.55,
      filterType: 'bandpass',
      freqStart: 380,
      freqEnd: 920,
      q: 3.4,
      gain: 0.13,
      attack: 0.18,
    });
  }

  _playGustStart() {
    const now = this.ctx.currentTime;
    this._noiseBurst({
      start: now,
      duration: 0.72,
      filterType: 'bandpass',
      freqStart: 280,
      freqEnd: 1120,
      q: 2.0,
      gain: 0.22,
      attack: 0.08,
    });
  }

  _playShatter() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this._noiseBurst({
      start: now,
      duration: 0.65,
      filterType: 'bandpass',
      freqStart: 1900,
      freqEnd: 260,
      q: 0.7,
      gain: 0.42,
    });
    this._noiseBurst({
      start: now + 0.04,
      duration: 0.55,
      filterType: 'highpass',
      freqStart: 3200,
      freqEnd: 1100,
      q: 1.1,
      gain: 0.24,
    });

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.48);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  _playMouseFall() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1920, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.26);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.31);

    this._noiseBurst({
      start: now + 0.05,
      duration: 0.34,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 240,
      q: 1.5,
      gain: 0.16,
    });
  }

  _noiseBurst({ start, duration, filterType, freqStart, freqEnd, q = 1, gain = 0.2, attack = 0.01 }) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);

    const env = ctx.createGain();
    const peak = Math.max(0.001, gain);
    env.gain.setValueAtTime(0.001, start);
    env.gain.linearRampToValueAtTime(peak, start + Math.min(attack, duration * 0.45));
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    const maxOffset = Math.max(0, this.noiseBuffer.duration - duration - 0.05);
    src.start(start, Math.random() * maxOffset, duration + 0.02);
  }

  /** Làm dịu toàn bộ âm thanh đang phát khi dừng lượt chơi mà không hủy context. */
  stop() {
    this._comboCount = 0;
    this._comboLastTime = -10;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.rollGain) this.rollGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.packGain) this.packGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.braceGain) this.braceGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.rinkGain) this.rinkGain.gain.setTargetAtTime(0, now, 0.06);
    if (this.windLowGain) this.windLowGain.gain.setTargetAtTime(0, now, 0.12);
    if (this.windHighGain) this.windHighGain.gain.setTargetAtTime(0, now, 0.12);
    if (this.cityAmbGain) this.cityAmbGain.gain.setTargetAtTime(0, now, 0.18);
  }
}
