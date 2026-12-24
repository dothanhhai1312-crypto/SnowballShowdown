import { CONFIG } from './sim/config.js';
import { GameSimulation } from './sim/simulation.js';
import { createBotController } from './sim/botPlayer.js';
import { SceneManager } from './render/sceneManager.js';
import { SoundEngine } from './audio.js';

const BEST_STORAGE_KEY = 'frostpaw_best_diameter';
const FIXED_DT = CONFIG?.fixedDt ?? 1 / 60;
const MAX_FRAME_DT = 0.05;
const INITIAL_CAM_YAW = Math.PI; // Spawn Central Park South facing South (+Z) down Midtown
const DEFAULT_CAM_PITCH = 0.46;
const MIN_CAM_PITCH = -0.20;
const MAX_CAM_PITCH = 1.12;
const KEY_YAW_SPEED = 1.9;
const DRAG_YAW_SENSITIVITY = 0.006;
const DRAG_PITCH_SENSITIVITY = 0.0055;
const WHEEL_PITCH_SENSITIVITY = 0.00095;
const MANUAL_CAM_COOLDOWN = 0.9;
const AUTO_FOLLOW_MIN_SPEED = 1.2;
const HINT_FADE_DELAY = 5.0;
const MINIMAP_SIZE = 184;
const MINIMAP_RADAR_RADIUS = 95;
const MINIMAP_UPDATE_INTERVAL = 0.036; // ~27 Hz throttle so Canvas2D never bottlenecks WebGL
const BOT_AUTO_RESTART_DELAY = 2.4;

const STATUE_DIAMOND_RADII = {
  small: 2.4,
  medium: 3.9,
  large: 5.4,
  grand: 6.4,
  colossal: 7.8,
};

function clampPitch(rad) {
  return Math.max(MIN_CAM_PITCH, Math.min(MAX_CAM_PITCH, rad));
}

function blurActiveElement() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

const FAIL_MESSAGES = {
  fell: 'Chuột trượt ngã khỏi cầu tuyết!',
  shattered: 'Quả cầu tuyết đã vỡ tan!',
  melted: 'Quả cầu tuyết đã tan chảy!',
};

function formatDiameter(meters) {
  const value = Math.max(0, Number(meters) || 0);
  if (value < 1.0) {
    return `${Math.round(value * 100)} cm`;
  }
  return `${value.toFixed(2)} m`;
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function shortestAngleDiff(from, to) {
  return normalizeAngle(to - from);
}

function loadBestDiameter() {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestDiameter(diameter) {
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, diameter.toFixed(4));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function showFatalError(err) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  const msg = err?.message || String(err);
  banner.textContent = `Không thể khởi chạy Frostpaw Roll: ${msg}`;
  banner.hidden = false;
}

/**
 * Bộ vẽ bản đồ nhỏ Midtown Manhattan NYC thời gian thực (North = -Z lên trên, East = +X bên phải).
 */
function createMinimapRenderer(canvas) {
  if (!canvas) {
    return {
      rebuild: () => {},
      draw: () => {},
      setMode: () => 'city',
      getMode: () => 'city',
    };
  }

  const ctx = canvas.getContext('2d');
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');

  let cachedMapRef = null;
  let bounds = { minX: -240, maxX: 240, minZ: -260, maxZ: 260 };
  let pad = 9;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let size = MINIMAP_SIZE;
  let mapMode = 'city'; // 'city' | 'radar'

  function toPxX(x) {
    return offsetX + (x - bounds.minX) * scale;
  }

  function toPxY(z) {
    return offsetY + (z - bounds.minZ) * scale;
  }

  function drawWorldStatic(targetCtx, mapData, mapX, mapY, s) {
    // Công viên dịu mắt
    const parks = mapData.parks || [];
    for (let i = 0; i < parks.length; i++) {
      const p = parks[i];
      const px = mapX(p.minX);
      const py = mapY(p.minZ);
      const pw = (p.maxX - p.minX) * s;
      const ph = (p.maxZ - p.minZ) * s;
      targetCtx.fillStyle =
        p.type === 'rink'
          ? 'rgba(125, 211, 252, 0.36)'
          : 'rgba(46, 102, 114, 0.48)';
      targetCtx.fillRect(px, py, pw, ph);
    }

    // Đường phố Midtown & Broadway chéo (tương phản dịu sạch mắt)
    const roads = mapData.roads || [];
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (r.type === 'median') continue;
      targetCtx.beginPath();
      targetCtx.moveTo(mapX(r.x1), mapY(r.z1));
      targetCtx.lineTo(mapX(r.x2), mapY(r.z2));
      targetCtx.lineCap = 'round';
      const w = Math.max(1.5, (r.halfWidth || 7) * 2 * s);
      targetCtx.lineWidth = w;
      targetCtx.strokeStyle =
        r.type === 'broadway'
          ? 'rgba(218, 200, 165, 0.28)'
          : 'rgba(182, 206, 238, 0.22)';
      targetCtx.stroke();
    }

    // Quảng trường & sân băng
    const plazas = mapData.plazas || [];
    for (let i = 0; i < plazas.length; i++) {
      const pl = plazas[i];
      targetCtx.save();
      targetCtx.translate(mapX(pl.x), mapY(pl.z));
      targetCtx.rotate(pl.yaw || 0);
      targetCtx.fillStyle =
        pl.zone === 'rink' ? 'rgba(125, 211, 252, 0.42)' : 'rgba(226, 206, 166, 0.14)';
      if (pl.shape === 'circle') {
        const rad = Math.max(3, (pl.rx || pl.rz || 12) * s);
        targetCtx.beginPath();
        targetCtx.arc(0, 0, rad, 0, Math.PI * 2);
        targetCtx.fill();
      } else {
        const rw = Math.max(4, (pl.rx || 10) * 2 * s);
        const rh = Math.max(4, (pl.rz || 10) * 2 * s);
        targetCtx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
      }
      targetCtx.restore();
    }

    // Bóng mờ tòa nhà chính
    const buildings = mapData.buildings || [];
    targetCtx.fillStyle = 'rgba(120, 152, 204, 0.13)';
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (mapMode === 'city' && !b.landmarkType && (b.width || 0) < 14) continue;
      targetCtx.save();
      targetCtx.translate(mapX(b.x), mapY(b.z));
      targetCtx.rotate(b.yaw || 0);
      const bw2 = Math.max(2, (b.width || 10) * s);
      const bd2 = Math.max(2, (b.depth || 10) * s);
      if (b.shape === 'wedge') {
        targetCtx.beginPath();
        targetCtx.moveTo(0, -bd2 * 0.5);
        targetCtx.lineTo(bw2 * 0.5, bd2 * 0.5);
        targetCtx.lineTo(-bw2 * 0.5, bd2 * 0.5);
        targetCtx.closePath();
        targetCtx.fill();
      } else {
        targetCtx.fillRect(-bw2 * 0.5, -bd2 * 0.5, bw2, bd2);
      }
      targetCtx.restore();
    }
  }

  function rebuild(mapData) {
    cachedMapRef = mapData || null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    size = MINIMAP_SIZE;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    bgCanvas.width = size * dpr;
    bgCanvas.height = size * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    bounds = mapData?.bounds || { minX: -240, maxX: 240, minZ: -260, maxZ: 260 };
    const worldW = Math.max(1, bounds.maxX - bounds.minX);
    const worldH = Math.max(1, bounds.maxZ - bounds.minZ);
    const inner = size - pad * 2;
    scale = Math.min(inner / worldW, inner / worldH);
    offsetX = (size - worldW * scale) * 0.5;
    offsetY = (size - worldH * scale) * 0.5;

    bgCtx.clearRect(0, 0, size, size);
    bgCtx.fillStyle = '#091324';
    bgCtx.fillRect(0, 0, size, size);

    const bx = toPxX(bounds.minX);
    const by = toPxY(bounds.minZ);
    const bw = worldW * scale;
    const bh = worldH * scale;
    bgCtx.fillStyle = '#0e1d35';
    bgCtx.fillRect(bx, by, bw, bh);
    bgCtx.strokeStyle = 'rgba(155, 198, 255, 0.16)';
    bgCtx.lineWidth = 1;
    bgCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    if (mapData) {
      drawWorldStatic(bgCtx, mapData, toPxX, toPxY, scale);
    }
  }

  function draw(sim, ball, camYaw) {
    const mapData = sim?.world?.mapData;
    if (mapData !== cachedMapRef) {
      rebuild(mapData);
    }

    const bx = ball?.x ?? 0;
    const bz = ball?.z ?? -214;
    const isRadar = mapMode === 'radar';
    const curScale = isRadar ? (size * 0.5) / MINIMAP_RADAR_RADIUS : scale;
    const mapX = isRadar ? (x) => size * 0.5 + (x - bx) * curScale : toPxX;
    const mapY = isRadar ? (z) => size * 0.5 + (z - bz) * curScale : toPxY;

    const nowMs = performance.now();
    const panicBlinkOn = Math.floor(nowMs / 95) % 2 === 0;

    ctx.clearRect(0, 0, size, size);
    if (isRadar) {
      ctx.fillStyle = '#091324';
      ctx.fillRect(0, 0, size, size);
      if (mapData) {
        drawWorldStatic(ctx, mapData, mapX, mapY, curScale);
      }
    } else {
      ctx.drawImage(bgCanvas, 0, 0, size, size);
    }

    // Chấm xe cộ tối giản (chỉ xe đang chạy gần < 140m hoặc đang hoảng loạn bỏ chạy)
    const vehicles = sim?.world?.vehicles || [];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.absorbed) continue;
      if (!v.fleeing && Math.hypot(v.x - bx, v.z - bz) > 140) continue;
      const vx = mapX(v.x);
      const vy = mapY(v.z);
      if (vx < -6 || vx > size + 6 || vy < -6 || vy > size + 6) continue;

      if (v.fleeing) {
        ctx.strokeStyle = panicBlinkOn ? 'rgba(248, 113, 113, 0.92)' : 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(vx, vy, v.type === 'plow' ? 4.8 : 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (v.type === 'plow') {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(vx, vy, isRadar ? 2.8 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.type === 'sedan') {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(vx, vy, isRadar ? 2.2 : 1.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(vx, vy, isRadar ? 2.3 : 1.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6 Bức tượng khám phá (◆ vàng dịu, cỡ khác nhẹ theo sizeClass; mờ khi discovered, ẩn khi absorbed)
    const statues = sim?.statues || mapData?.statues || [];
    for (let i = 0; i < statues.length; i++) {
      const st = statues[i];
      if (!st || st.absorbed) continue;
      const gx = mapX(st.x);
      const gy = mapY(st.z);
      if (gx < -8 || gx > size + 8 || gy < -8 || gy > size + 8) continue;
      const r = STATUE_DIAMOND_RADII[st.sizeClass] ?? 4.0;
      const isColossal = st.sizeClass === 'colossal';
      const discovered = Boolean(st.discovered);

      ctx.save();
      ctx.translate(gx, gy);
      ctx.globalAlpha = discovered ? 0.36 : 0.94;
      if (!discovered) {
        ctx.fillStyle = isColossal ? 'rgba(250, 204, 21, 0.28)' : 'rgba(250, 204, 21, 0.18)';
        ctx.beginPath();
        ctx.arc(0, 0, r + (isColossal ? 3.2 : 2.0), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = discovered ? '#cbd5e1' : '#fde68a';
      ctx.strokeStyle = discovered ? '#64748b' : '#b45309';
      ctx.lineWidth = isColossal ? 1.25 : 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.88, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.88, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Double diamond inner glow makes colossal landmarks unmistakable at a glance!
      if (isColossal) {
        const ir = r * 0.48;
        ctx.fillStyle = discovered ? '#f8fafc' : '#fff7ed';
        ctx.beginPath();
        ctx.moveTo(0, -ir);
        ctx.lineTo(ir * 0.88, 0);
        ctx.lineTo(0, ir);
        ctx.lineTo(-ir * 0.88, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 1 chấm đỏ-vàng nhỏ duy nhất khi Ông già Noel đang xuất hiện
    const santa = sim?.santa;
    if (santa && santa.active) {
      const sx = mapX(santa.x);
      const sy = mapY(santa.z);
      if (sx >= -8 && sx <= size + 8 && sy >= -8 && sy <= size + 8) {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Mũi tên người chơi + nón tầm nhìn nhẹ
    const px = mapX(bx);
    const py = mapY(bz);
    const lookX = -Math.sin(camYaw);
    const lookZ = -Math.cos(camYaw);
    const lookAngle = Math.atan2(lookZ, lookX);

    const coneLen = isRadar ? 34 : 24;
    const coneHalf = 0.38;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, coneLen);
    grad.addColorStop(0, 'rgba(255, 198, 102, 0.34)');
    grad.addColorStop(1, 'rgba(255, 198, 102, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, coneLen, lookAngle - coneHalf, lookAngle + coneHalf);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(lookAngle);
    ctx.fillStyle = '#ffb347';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(5.6, 0);
    ctx.lineTo(-3.4, 3.4);
    ctx.lineTo(-1.8, 0);
    ctx.lineTo(-3.4, -3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return {
    rebuild,
    draw,
    setMode: (nextMode) => {
      mapMode = nextMode === 'radar' ? 'radar' : 'city';
      return mapMode;
    },
    getMode: () => mapMode,
  };
}

function initGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('Không tìm thấy thẻ #game-canvas');
  }

  // DOM refs
  const dom = {
    hud: document.getElementById('hud'),
    diameter: document.getElementById('hud-diameter'),
    snowPackPill: document.getElementById('snow-pack-pill'),
    best: document.getElementById('hud-best'),
    stuck: document.getElementById('hud-stuck'),
    tierCurrent: document.getElementById('hud-tier-current'),
    tierNext: document.getElementById('hud-tier-next'),
    district: document.getElementById('hud-district'),
    discovered: document.getElementById('hud-discovered'),
    globes: document.getElementById('hud-globes'),
    discoveryToast: document.getElementById('discovery-toast'),
    edgeWhisper: document.getElementById('edge-whisper'),
    minimapDistrict: document.getElementById('minimap-district'),
    btnMinimapZoom: document.getElementById('btn-minimap-zoom'),
    botHud: document.getElementById('bot-hud'),
    botIntent: document.getElementById('bot-intent'),
    botKeyW: document.getElementById('bot-key-w'),
    botKeyA: document.getElementById('bot-key-a'),
    botKeyS: document.getElementById('bot-key-s'),
    botKeyD: document.getElementById('bot-key-d'),
    botKeySpace: document.getElementById('bot-key-space'),
    btnTakeControl: document.getElementById('btn-take-control'),
    btnBotDemo: document.getElementById('btn-bot-demo'),
    integrity: document.getElementById('hud-integrity'),
    integrityBar: document.getElementById('integrity-bar'),
    integrityBarFill: document.getElementById('integrity-bar-fill'),
    wetnessRow: document.getElementById('wetness-row'),
    wetness: document.getElementById('hud-wetness'),
    btnMute: document.getElementById('btn-mute'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    minimapPanel: document.getElementById('minimap-panel'),
    minimapCanvas: document.getElementById('minimap-canvas'),
    braceBadge: document.getElementById('brace-badge'),
    braceBadgeText: document.getElementById('brace-badge-text'),
    controlsHint: document.getElementById('controls-hint'),
    startOverlay: document.getElementById('start-overlay'),
    startBest: document.getElementById('start-best'),
    startBestValue: document.getElementById('start-best-value'),
    btnStart: document.getElementById('btn-start'),
    gameoverOverlay: document.getElementById('gameover-overlay'),
    gameoverReason: document.getElementById('gameover-reason'),
    newBestPill: document.getElementById('new-best-pill'),
    goMaxDiameter: document.getElementById('go-max-diameter'),
    goBestDiameter: document.getElementById('go-best-diameter'),
    goDistance: document.getElementById('go-distance'),
    goStuck: document.getElementById('go-stuck'),
    btnRestart: document.getElementById('btn-restart'),
  };

  // Systems
  const sim = new GameSimulation();
  const botController = createBotController('average');
  const sceneManager = new SceneManager(canvas);
  const soundEngine = new SoundEngine();
  const minimap = createMinimapRenderer(dom.minimapCanvas);

  // State
  let mode = 'title'; // 'title' | 'playing' | 'gameover'
  let botMode = false;
  let botRestartTimer = 0;
  let accumulator = 0;
  let lastTimestamp = 0;
  let camYaw = INITIAL_CAM_YAW;
  let camPitch = DEFAULT_CAM_PITCH;
  let manualCamCooldown = 0;
  let bestDiameter = loadBestDiameter();
  let runNewBest = false;
  let playElapsed = 0;
  let hintFaded = false;
  let toastTimer = 0;
  let outgrownStreak = 0;
  let outgrownToastCooldown = 0;
  let rampToastCooldown = 0;
  let minimapVisible = true;
  let minimapTimer = MINIMAP_UPDATE_INTERVAL;

  // Input state
  const keys = new Set();
  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let activePointerId = null;

  // Cached HUD values
  const cache = {
    diameter: '',
    best: '',
    stuck: '',
    tierCurrent: '',
    tierNext: '',
    tierNextHidden: null,
    district: '',
    discovered: '',
    globes: '',
    minimapDistrict: '',
    edgeVisible: null,
    integrityPct: -1,
    integrityClass: '',
    wetnessPct: -1,
    botIntent: '',
    braceVisible: null,
    braceText: '',
    snowPillMode: '',
  };

  function getSnapshotSafe() {
    if (typeof sim.getSnapshot === 'function') {
      return sim.getSnapshot();
    }
    const radius = sim.ball?.radius ?? 0.42;
    const maxRadius = sim.ball?.maxRadius ?? radius;
    return {
      time: sim.time ?? 0,
      distance: sim.distance ?? 0,
      gameOver: Boolean(sim.gameOver),
      failReason: sim.failReason ?? null,
      district:
        sim.surface?.district ??
        sim.world?.getChunkAtZ?.(sim.ball?.z ?? 0)?.profile?.name ??
        'Central Park South',
      ball: {
        ...sim.ball,
        diameter: radius * 2,
        maxDiameter: maxRadius * 2,
      },
      mouse: {
        ...sim.mouse,
        balanceMag: Math.hypot(sim.mouse?.bx ?? 0, sim.mouse?.bz ?? 0),
      },
      wind: sim.wind ?? { state: 'calm', dirX: 1, dirZ: 0, strength: 0, warningLevel: 0 },
      surface: sim.surface ?? { surface: 'snow', zone: 'park', onSidewalk: false },
      pickupTier: {
        tier: 1,
        label: 'Rác phố',
        nextLabel: 'Đồ phố nhỏ',
        nextDiameter: 1.12,
      },
      stuckCount: sim.stuckDebris?.length ?? 0,
      discoveredLandmarks: sim.discoveredLandmarks ?? [],
      statues: sim.statues ?? [],
      discoveredStatues: Array.isArray(sim.statues)
        ? sim.statues.filter((s) => s.discovered).length
        : 0,
      absorbedStatues: Array.isArray(sim.statues)
        ? sim.statues.filter((s) => s.absorbed).length
        : 0,
      rampBoostTimer: sim.rampBoostTimer ?? 0,
      edgeWarning: sim.edgeWarning ?? 0,
      santa: sim.santa ?? null,
      santaGifts: sim.santaGifts ?? [],
    };
  }

  function clearInputs() {
    keys.clear();
    isDragging = false;
    activePointerId = null;
  }

  function syncMuteUI() {
    const muted = soundEngine.muted;
    dom.btnMute.setAttribute('aria-pressed', String(muted));
    dom.btnMute.classList.toggle('is-muted', muted);
    dom.iconSoundOn.hidden = muted;
    dom.iconSoundOff.hidden = !muted;
  }

  function syncStartBestUI() {
    if (bestDiameter > 0) {
      dom.startBestValue.textContent = formatDiameter(bestDiameter);
      dom.startBest.hidden = false;
    } else {
      dom.startBest.hidden = true;
    }
  }

  function setMinimapMode(nextMode) {
    const modeNow = minimap.setMode(nextMode);
    if (dom.btnMinimapZoom) {
      dom.btnMinimapZoom.textContent = modeNow === 'radar' ? 'Toàn TP' : 'Zoom gần';
    }
    minimapTimer = MINIMAP_UPDATE_INTERVAL;
    return modeNow;
  }

  function toggleMinimapZoom() {
    return setMinimapMode(minimap.getMode() === 'radar' ? 'city' : 'radar');
  }

  function toggleMinimap(forceState) {
    minimapVisible = typeof forceState === 'boolean' ? forceState : !minimapVisible;
    if (dom.minimapPanel) {
      dom.minimapPanel.hidden = !minimapVisible;
    }
    if (minimapVisible) {
      minimapTimer = MINIMAP_UPDATE_INTERVAL;
    }
    return minimapVisible;
  }

  function setTextCached(el, key, text) {
    if (cache[key] !== text) {
      cache[key] = text;
      el.textContent = text;
    }
  }

  function updateHUD(snap, isBracing) {
    const ball = snap.ball || {};
    const curDiameter = ball.diameter ?? (ball.radius ?? 0) * 2;
    const maxDiameter = Math.max(curDiameter, ball.maxDiameter ?? (ball.maxRadius ?? 0) * 2);

    if (mode === 'playing' && maxDiameter > bestDiameter) {
      bestDiameter = maxDiameter;
      runNewBest = true;
      saveBestDiameter(bestDiameter);
    }

    setTextCached(dom.diameter, 'diameter', formatDiameter(curDiameter));
    setTextCached(dom.best, 'best', formatDiameter(Math.max(bestDiameter, maxDiameter)));

    // Huy hiệu tích tuyết nhẹ / cảnh báo tan chảy ngay cạnh đường kính
    if (dom.snowPackPill) {
      const surfaceType = snap.surface?.surface || 'snow';
      const absorbRate = ball.snowAbsorbRate ?? 0;
      const pillMode =
        mode !== 'playing'
          ? 'hidden'
          : surfaceType === 'salt' || surfaceType === 'steam'
            ? 'melt'
            : absorbRate > 0.0005
              ? 'pack'
              : 'hidden';
      if (cache.snowPillMode !== pillMode) {
        cache.snowPillMode = pillMode;
        if (pillMode === 'hidden') {
          dom.snowPackPill.hidden = true;
        } else if (pillMode === 'melt') {
          dom.snowPackPill.hidden = false;
          dom.snowPackPill.classList.add('is-melting');
          dom.snowPackPill.textContent = 'Đang tan!';
        } else {
          dom.snowPackPill.hidden = false;
          dom.snowPackPill.classList.remove('is-melting');
          dom.snowPackPill.textContent = '+ Tuyết';
        }
      }
    }
    setTextCached(dom.stuck, 'stuck', String(snap.stuckCount ?? 0));
    const districtName = snap.district || 'Central Park South';
    setTextCached(dom.district, 'district', districtName);
    if (dom.minimapDistrict) {
      setTextCached(dom.minimapDistrict, 'minimapDistrict', districtName);
    }

    const discoveredCount = Array.isArray(snap.discoveredLandmarks)
      ? snap.discoveredLandmarks.length
      : 0;
    if (dom.discovered) {
      setTextCached(dom.discovered, 'discovered', `Khám phá: ${discoveredCount}/8`);
    }

    const statuesTotal = Array.isArray(snap.statues) && snap.statues.length ? snap.statues.length : 7;
    const statuesCount =
      typeof snap.discoveredStatues === 'number'
        ? snap.discoveredStatues
        : Array.isArray(snap.statues)
          ? snap.statues.filter((s) => s.discovered).length
          : 0;
    if (dom.globes) {
      setTextCached(dom.globes, 'globes', `Tượng: ${statuesCount}/${statuesTotal}`);
    }

    // Lời nhắn rìa đảo tuyết vô tận
    const showEdge = mode === 'playing' && (snap.edgeWarning ?? sim.edgeWarning ?? 0) > 0.15;
    if (cache.edgeVisible !== showEdge && dom.edgeWhisper) {
      cache.edgeVisible = showEdge;
      dom.edgeWhisper.hidden = !showEdge;
    }

    // Huy hiệu bậc vật thể có thể cuốn (v3 pickup-only ladder)
    const pt = snap.pickupTier;
    if (pt && dom.tierCurrent) {
      setTextCached(dom.tierCurrent, 'tierCurrent', `Cuốn: ${pt.label || 'Rác phố'}`);
      if (dom.tierNext) {
        const hasNext = Boolean(pt.nextLabel);
        if (cache.tierNextHidden !== !hasNext) {
          cache.tierNextHidden = !hasNext;
          dom.tierNext.hidden = !hasNext;
        }
        if (hasNext) {
          const nextText = pt.nextDiameter
            ? `Kế tiếp: ${pt.nextLabel} (${formatDiameter(pt.nextDiameter)})`
            : `Kế tiếp: ${pt.nextLabel}`;
          setTextCached(dom.tierNext, 'tierNext', nextText);
        }
      }
    }

    // Độ bền cầu tuyết
    const integrityPct = Math.round(Math.max(0, Math.min(1, ball.integrity ?? 1)) * 100);
    if (cache.integrityPct !== integrityPct) {
      cache.integrityPct = integrityPct;
      dom.integrity.textContent = `${integrityPct}%`;
      dom.integrityBar.setAttribute('aria-valuenow', String(integrityPct));
      dom.integrityBarFill.style.width = `${integrityPct}%`;

      const nextClass =
        integrityPct <= 30 ? 'is-danger' : integrityPct <= 60 ? 'is-warn' : '';
      if (cache.integrityClass !== nextClass) {
        cache.integrityClass = nextClass;
        dom.integrityBarFill.classList.toggle('is-warn', nextClass === 'is-warn');
        dom.integrityBarFill.classList.toggle('is-danger', nextClass === 'is-danger');
      }
    }

    // Độ ẩm khi chạm muối / hơi nước
    const wetnessPct = Math.round(Math.max(0, Math.min(1, ball.wetness ?? 0)) * 100);
    if (cache.wetnessPct !== wetnessPct) {
      cache.wetnessPct = wetnessPct;
      dom.wetnessRow.hidden = wetnessPct < 8;
      dom.wetness.textContent = `Ẩm ${wetnessPct}%`;
    }

    // Huy hiệu bám trụ (Space / Shift) — nhắc lắc WASD khi cầu tuyết đã lớn
    const showBrace =
      mode === 'playing' && (Boolean(isBracing) || (snap.mouse?.crouch ?? 0) > 0.16);
    if (cache.braceVisible !== showBrace && dom.braceBadge) {
      cache.braceVisible = showBrace;
      dom.braceBadge.hidden = !showBrace;
    }
    if (showBrace && dom.braceBadgeText) {
      const braceLabel =
        (ball.radius ?? 0) >= 1.6
          ? 'Đang bám trụ · Lắc WASD giữ thăng bằng!'
          : 'Đang bám trụ';
      setTextCached(dom.braceBadgeText, 'braceText', braceLabel);
    }
  }

  function showToast(message, duration = 3.6) {
    if (!dom.discoveryToast) return;
    dom.discoveryToast.textContent = message;
    dom.discoveryToast.classList.toggle('has-bot-hud', botMode);
    dom.discoveryToast.classList.remove('is-fading');
    dom.discoveryToast.hidden = false;
    toastTimer = duration;
  }

  function processToastEvents(events) {
    if (!events || events.length === 0) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || !ev.type) continue;
      if (ev.type === 'landmarkDiscovered') {
        showToast(`✨ Đã khám phá ${ev.name} (${ev.count}/${ev.total || 8})`, 3.8);
      } else if (ev.type === 'santaFlyby') {
        showToast('🎅 Ông già Noel đang bay tới Midtown!', 3.6);
      } else if (ev.type === 'santaLanding') {
        showToast('🎅 Ông già Noel vừa đáp xuống phía trước thả quà!', 4.2);
      } else if (ev.type === 'santaGift') {
        showToast('🎁 Quà Ông già Noel! +Độ bền & kích thước', 3.4);
      } else if (ev.type === 'santaAbsorbed') {
        showToast('🎅💥 Bạn vừa cuốn luôn xe trượt Ông già Noel!!', 4.6);
      } else if (ev.type === 'statueDiscovered') {
        const diamStr = ((ev.absorbRadius ?? 0) * 2).toFixed(1);
        showToast(`🗽 Khám phá: ${ev.name}! (Đủ ${diamStr} m để cuốn)`, 4.0);
      } else if (ev.type === 'statueAbsorbed') {
        showToast(`✨ Đã cuốn luôn ${ev.name}!`, 4.0);
      } else if (ev.type === 'rampBoost' && rampToastCooldown <= 0) {
        rampToastCooldown = 3.8;
        showToast('⛷️ Trượt dốc tăng tốc! Tốc độ & thăng bằng tăng vọt!', 2.9);
      } else if (ev.type === 'absorbed' || ev.type === 'pickup') {
        if (ev.grew === false || ev.outgrown === true) {
          outgrownStreak++;
          if (outgrownStreak >= 3 && outgrownToastCooldown <= 0) {
            outgrownStreak = 0;
            outgrownToastCooldown = 9.0;
            const nextLabel = getSnapshotSafe()?.pickupTier?.nextLabel || 'đồ lớn hơn';
            showToast(`💡 Đồ này quá nhỏ rồi — hãy săn ${nextLabel} lớn hơn!`, 3.6);
          }
        } else if (ev.grew === true) {
          outgrownStreak = 0;
        }
      }
    }
  }

  function updateBotHUD(input) {
    if (!dom.botHud) return;
    dom.botHud.hidden = !botMode;
    dom.discoveryToast?.classList.toggle('has-bot-hud', botMode);
    if (!botMode) return;
    if (dom.botIntent && input?.intent) {
      setTextCached(dom.botIntent, 'botIntent', input.intent);
    }
    const fwd = input?.forward ?? 0;
    const right = input?.right ?? 0;
    const brace = Boolean(input?.brace);
    dom.botKeyW?.classList.toggle('is-active', fwd > 0.25);
    dom.botKeyS?.classList.toggle('is-active', fwd < -0.25);
    dom.botKeyD?.classList.toggle('is-active', right > 0.25);
    dom.botKeyA?.classList.toggle('is-active', right < -0.25);
    dom.botKeySpace?.classList.toggle('is-active', brace);
  }

  function enterGameOver(snap) {
    mode = 'gameover';
    clearInputs();
    botRestartTimer = botMode ? BOT_AUTO_RESTART_DELAY : 0;

    const reasonKey = snap.failReason || 'shattered';
    const maxDiameter = snap.ball?.maxDiameter ?? (snap.ball?.maxRadius ?? 0) * 2;
    if (maxDiameter > bestDiameter) {
      bestDiameter = maxDiameter;
      runNewBest = true;
      saveBestDiameter(bestDiameter);
    }

    dom.gameoverReason.textContent = FAIL_MESSAGES[reasonKey] || FAIL_MESSAGES.shattered;
    dom.goMaxDiameter.textContent = formatDiameter(maxDiameter);
    dom.goBestDiameter.textContent = formatDiameter(bestDiameter);
    dom.goDistance.textContent = `${Math.round(snap.distance ?? 0)} m`;
    dom.goStuck.textContent = String(snap.stuckCount ?? 0);
    dom.newBestPill.hidden = !runNewBest;

    if (dom.braceBadge) dom.braceBadge.hidden = true;
    cache.braceVisible = false;
    if (dom.snowPackPill) dom.snowPackPill.hidden = true;
    cache.snowPillMode = 'hidden';
    if (dom.edgeWhisper) dom.edgeWhisper.hidden = true;
    cache.edgeVisible = false;
    dom.controlsHint.classList.add('is-faded');
    dom.gameoverOverlay.hidden = false;
  }

  function startRun() {
    blurActiveElement();
    soundEngine.unlock();
    if (mode === 'playing') return;
    if (mode === 'gameover') {
      restartRun();
      return;
    }
    botRestartTimer = 0;
    mode = 'playing';
    playElapsed = 0;
    hintFaded = false;
    accumulator = 0;
    runNewBest = false;
    manualCamCooldown = 0;
    minimapTimer = MINIMAP_UPDATE_INTERVAL;
    dom.startOverlay.hidden = true;
    dom.gameoverOverlay.hidden = true;
    dom.hud.classList.remove('is-hidden');
    dom.controlsHint.classList.remove('is-faded');
    updateHUD(getSnapshotSafe(), false);
    updateBotHUD(null);
  }

  function restartRun(seed) {
    blurActiveElement();
    soundEngine.unlock();
    clearInputs();
    const nextSeed = typeof seed === 'number' ? seed : ((Date.now() ^ 0x5f3759df) >>> 0);
    sim.reset(nextSeed);
    botController.reset();
    sceneManager.reset(sim);
    minimap.rebuild(sim.world?.mapData);
    soundEngine.stop();

    camYaw = INITIAL_CAM_YAW;
    camPitch = DEFAULT_CAM_PITCH;
    manualCamCooldown = 0;
    botRestartTimer = 0;
    accumulator = 0;
    playElapsed = 0;
    hintFaded = false;
    runNewBest = false;
    mode = 'playing';

    cache.braceVisible = null;
    cache.edgeVisible = null;
    toastTimer = 0;
    outgrownStreak = 0;
    outgrownToastCooldown = 0;
    rampToastCooldown = 0;
    if (dom.discoveryToast) dom.discoveryToast.hidden = true;
    if (dom.edgeWhisper) dom.edgeWhisper.hidden = true;
    minimapTimer = MINIMAP_UPDATE_INTERVAL;
    dom.startOverlay.hidden = true;
    dom.gameoverOverlay.hidden = true;
    dom.hud.classList.remove('is-hidden');
    dom.controlsHint.classList.remove('is-faded');
    updateHUD(getSnapshotSafe(), false);
    updateBotHUD(null);
  }

  function startBotDemo() {
    botMode = true;
    botController.reset();
    if (mode !== 'playing') {
      restartRun();
    } else {
      updateBotHUD({ intent: 'Đang gom quà Noel', forward: 0, right: 0, brace: false });
    }
  }

  function toggleBotMode() {
    if (botMode) {
      botMode = false;
      botRestartTimer = 0;
      clearInputs();
      updateBotHUD(null);
    } else {
      startBotDemo();
    }
    return botMode;
  }

  function readInput(dt) {
    let forward = 0;
    let right = 0;

    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;

    const brace = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');

    // Xoay camera 360° tự do (không khóa biên góc)
    let rotatingManually = false;
    if (keys.has('KeyQ')) {
      camYaw = normalizeAngle(camYaw + KEY_YAW_SPEED * dt);
      rotatingManually = true;
    }
    if (keys.has('KeyE')) {
      camYaw = normalizeAngle(camYaw - KEY_YAW_SPEED * dt);
      rotatingManually = true;
    }
    if (rotatingManually) {
      manualCamCooldown = MANUAL_CAM_COOLDOWN;
    }

    return {
      forward,
      right,
      cameraYaw: camYaw,
      brace,
      rotatingManually,
    };
  }

  function updateAutoFollowCamera(dt, rotatingManually) {
    if (isDragging || rotatingManually) {
      manualCamCooldown = MANUAL_CAM_COOLDOWN;
      return;
    }
    if (manualCamCooldown > 0) {
      manualCamCooldown = Math.max(0, manualCamCooldown - dt);
      return;
    }

    const vx = sim.ball?.vx ?? 0;
    const vz = sim.ball?.vz ?? 0;
    const speed = Math.hypot(vx, vz);
    if (speed <= AUTO_FOLLOW_MIN_SPEED) return;

    // Không tự xoay giật ngược khi người chơi đang lùi chậm
    const camFwdX = -Math.sin(camYaw);
    const camFwdZ = -Math.cos(camYaw);
    const alignDot = (vx * camFwdX + vz * camFwdZ) / speed;
    if (alignDot < -0.35) return;

    const targetYaw = Math.atan2(-vx, -vz);
    const delta = shortestAngleDiff(camYaw, targetYaw);
    const speedWeight = Math.min(1, (speed - AUTO_FOLLOW_MIN_SPEED) / 5.5);
    const followRate = 1.65 + speedWeight * 1.45;
    const blend = 1 - Math.exp(-followRate * dt);
    camYaw = normalizeAngle(camYaw + delta * blend);
  }

  function handleResize() {
    sceneManager.resize(window.innerWidth, window.innerHeight);
    minimap.rebuild(sim.world?.mapData);
  }

  function isTypingTarget(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  function onKeyDown(e) {
    if (isTypingTarget(e.target)) return;
    soundEngine.unlock();

    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'KeyM') {
        soundEngine.toggleMute();
        syncMuteUI();
        return;
      }
      if (code === 'Tab' || code === 'KeyN') {
        toggleMinimap();
        return;
      }
      if (code === 'KeyV') {
        toggleMinimapZoom();
        return;
      }
      if (code === 'KeyB') {
        toggleBotMode();
        return;
      }
      if (code === 'KeyR') {
        if (mode !== 'title') {
          restartRun();
        }
        return;
      }
      if ((code === 'Enter' || code === 'Space') && mode !== 'playing') {
        startRun();
        return;
      }
    }

    keys.add(code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    blurActiveElement();
    soundEngine.unlock();
    isDragging = true;
    activePointerId = e.pointerId;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    manualCamCooldown = MANUAL_CAM_COOLDOWN;
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Bỏ qua nếu không thể capture
      }
    }
  }

  function onPointerMove(e) {
    if (!isDragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    // Xoay 360° tự do & ngửa/cúi góc camera mượt mà
    camYaw = normalizeAngle(camYaw - dx * DRAG_YAW_SENSITIVITY);
    camPitch = clampPitch(camPitch + dy * DRAG_PITCH_SENSITIVITY);
    manualCamCooldown = MANUAL_CAM_COOLDOWN;
  }

  function onWheel(e) {
    e.preventDefault();
    camPitch = clampPitch(camPitch + e.deltaY * WHEEL_PITCH_SENSITIVITY);
  }

  function onDoubleClick() {
    camPitch = DEFAULT_CAM_PITCH;
  }

  function onPointerUp(e) {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
  }

  function onBlur() {
    clearInputs();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      clearInputs();
      lastTimestamp = 0;
    }
  }

  // Gắn sự kiện
  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);

  dom.btnStart.addEventListener('click', () => {
    blurActiveElement();
    botMode = false;
    startRun();
  });
  dom.btnBotDemo?.addEventListener('click', () => {
    blurActiveElement();
    startBotDemo();
  });
  dom.btnTakeControl?.addEventListener('click', () => {
    blurActiveElement();
    if (botMode) toggleBotMode();
  });
  dom.btnRestart.addEventListener('click', () => {
    blurActiveElement();
    restartRun();
  });
  dom.btnMinimapZoom?.addEventListener('click', () => {
    blurActiveElement();
    toggleMinimapZoom();
  });
  dom.btnMute.addEventListener('click', () => {
    blurActiveElement();
    soundEngine.unlock();
    soundEngine.toggleMute();
    syncMuteUI();
  });

  // Trạng thái ban đầu
  syncMuteUI();
  syncStartBestUI();
  minimap.rebuild(sim.world?.mapData);
  dom.hud.classList.add('is-hidden');
  handleResize();
  updateHUD(getSnapshotSafe(), false);

  // Phơi API để kiểm thử tự động & debug
  window.__GAME__ = {
    sim,
    sceneManager,
    soundEngine,
    startRun,
    restartRun,
    startBotDemo,
    toggleBotMode,
    isBotMode: () => botMode,
    toggleMinimap,
    toggleMinimapZoom,
    setMinimapMode,
    getCameraYaw: () => camYaw,
    getCameraPitch: () => camPitch,
    setCameraPitch: (v) => {
      const n = Number(v);
      if (Number.isFinite(n)) camPitch = clampPitch(n);
      return camPitch;
    },
  };

  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(MAX_FRAME_DT, Math.max(0.001, rawDt));

    const frameEvents = [];
    let bracing = false;

    if (mode === 'playing') {
      const manualInput = readInput(dt);
      bracing = manualInput.brace;
      playElapsed += dt;
      if (!hintFaded && playElapsed >= HINT_FADE_DELAY) {
        hintFaded = true;
        dom.controlsHint.classList.add('is-faded');
      }

      let lastBotOut = null;
      accumulator += dt;
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < 5) {
        let simInput;
        if (botMode) {
          lastBotOut = botController.step(sim, camYaw, FIXED_DT);
          simInput = {
            forward: lastBotOut.forward,
            right: lastBotOut.right,
            cameraYaw: camYaw,
            brace: lastBotOut.brace,
          };
          bracing = lastBotOut.brace;
        } else {
          simInput = {
            forward: manualInput.forward,
            right: manualInput.right,
            cameraYaw: manualInput.cameraYaw,
            brace: manualInput.brace,
          };
        }

        const events = sim.step(FIXED_DT, simInput);
        if (events && events.length) {
          for (let i = 0; i < events.length; i++) {
            frameEvents.push(events[i]);
          }
        }
        accumulator -= FIXED_DT;
        steps++;

        if (sim.gameOver) {
          accumulator = 0;
          break;
        }
      }

      if (botMode && lastBotOut) {
        updateBotHUD(lastBotOut);
      }
      processToastEvents(frameEvents);
      if (outgrownToastCooldown > 0) outgrownToastCooldown -= dt;
      if (rampToastCooldown > 0) rampToastCooldown -= dt;
      if (toastTimer > 0 && dom.discoveryToast) {
        toastTimer -= dt;
        if (toastTimer <= 0.45) {
          dom.discoveryToast.classList.add('is-fading');
        }
        if (toastTimer <= 0) {
          dom.discoveryToast.hidden = true;
        }
      }
      updateAutoFollowCamera(dt, manualInput.rotatingManually);

      const snap = getSnapshotSafe();
      updateHUD(snap, bracing);
      if (snap.gameOver) {
        enterGameOver(snap);
      }
    } else if (mode === 'gameover' && botMode) {
      botRestartTimer -= dt;
      if (botRestartTimer <= 0) {
        restartRun();
      }
    } else if (mode === 'title') {
      if (keys.has('KeyQ')) {
        camYaw = normalizeAngle(camYaw + KEY_YAW_SPEED * dt);
      }
      if (keys.has('KeyE')) {
        camYaw = normalizeAngle(camYaw - KEY_YAW_SPEED * dt);
      }
    }

    const alpha = mode === 'playing' ? Math.min(1, Math.max(0, accumulator / FIXED_DT)) : 1;
    sceneManager.sync(sim, dt, frameEvents, camYaw, alpha, camPitch);
    soundEngine.update(sim, frameEvents, dt);

    if (minimapVisible && mode === 'playing') {
      minimapTimer += dt;
      if (minimapTimer >= MINIMAP_UPDATE_INTERVAL) {
        minimapTimer = 0;
        const interp = sim.getInterpolatedState ? sim.getInterpolatedState(alpha) : sim;
        minimap.draw(sim, interp?.ball || sim.ball, camYaw);
      }
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

try {
  initGame();
} catch (err) {
  console.error('[Frostpaw Roll] Lỗi khởi chạy:', err);
  showFatalError(err);
}
