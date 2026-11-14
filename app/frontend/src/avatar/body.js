/**
 * EMA — Unified Holographic Body Renderer (female figure)
 * -------------------------------------------------------
 * One continuous silhouette: neck, shoulders, arms, hands, torso, hips and
 * legs are traced as a SINGLE contour, so there are no seams.
 */

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/* -------------------------------------------------------------------------
 * Shared layout (single source of truth for avatar.js and body.js)
 * ---------------------------------------------------------------------- */

export const HEAD_LAYOUT = Object.freeze({ scale: 0.21, offsetY: 0.1206 });
export const BODY_SCALE = 0.96;
export const FLOOR_Y = 0.978;
export const FIGURE_BOUNDS = Object.freeze({ top: 0.030, bottom: 1.02 });

export function holoColors(glow = 1, theme = 'cyan') {
  const g = clamp(glow, 0, 1.5);
  if (theme === 'orange') {
    return {
      main: `rgba(255, 150, 0, ${0.85 * g})`,
      soft: `rgba(255, 120, 0, ${0.45 * g})`,
      core: `rgba(255, 240, 220, ${0.9 * Math.min(g, 1)})`,
      glowColor: '#ff8800',
    };
  }
  if (theme === 'green') {
    return {
      main: `rgba(0, 255, 140, ${0.85 * g})`,
      soft: `rgba(0, 230, 120, ${0.45 * g})`,
      core: `rgba(220, 255, 240, ${0.9 * Math.min(g, 1)})`,
      glowColor: '#00ff88',
    };
  }
  if (theme === 'red') {
    return {
      main: `rgba(255, 50, 80, ${0.85 * g})`,
      soft: `rgba(255, 40, 70, ${0.45 * g})`,
      core: `rgba(255, 220, 230, ${0.9 * Math.min(g, 1)})`,
      glowColor: '#ff2244',
    };
  }
  return {
    main: `rgba(0, 225, 255, ${0.78 * g})`,
    soft: `rgba(0, 225, 255, ${0.42 * g})`,
    core: `rgba(235, 252, 255, ${0.82 * Math.min(g, 1)})`,
    glowColor: '#00e5ff',
  };
}

/* -------------------------------------------------------------------------
 * Jaw geometry
 * ---------------------------------------------------------------------- */

const JAW = {
  p0: [0.27, 0.05],
  p1: [0.26, 0.18],
  p2: [0.17, 0.28],
  p3: [0.0, 0.34],
};
const NECK_ATTACH_T = 0.72;

const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const headToWorld = ([x, y]) => [x * HEAD_LAYOUT.scale, HEAD_LAYOUT.offsetY + y * HEAD_LAYOUT.scale];

function getJawSegment() {
  const { p0, p1, p2, p3 } = JAW;
  const t = NECK_ATTACH_T;
  const a = lerp2(p0, p1, t);
  const b = lerp2(p1, p2, t);
  const c = lerp2(p2, p3, t);
  const d = lerp2(a, b, t);
  const e = lerp2(b, c, t);
  const f = lerp2(d, e, t);
  return {
    start: headToWorld(f),
    c1: headToWorld(e),
    c2: headToWorld(c),
    end: headToWorld(p3),
  };
}

const NECK_BASE = [0.0268, 0.188];

const RIGHT_HALF = [
  // Trapezius sloping into the shoulder
  [0.0272, 0.199, 0.0660, 0.211, 0.0980, 0.2215],

  // Shoulder cap (deltoid) and outer arm
  [0.1100, 0.2254, 0.1262, 0.2400, 0.1268, 0.258],
  [0.1272, 0.274, 0.1295, 0.295, 0.1305, 0.315],
  [0.1316, 0.330, 0.1328, 0.345, 0.1332, 0.360],
  [0.1337, 0.372, 0.1347, 0.388, 0.1345, 0.400],
  [0.1343, 0.420, 0.1385, 0.435, 0.1412, 0.450],
  [0.1432, 0.468, 0.1441, 0.485, 0.1439, 0.500],
  [0.1437, 0.515, 0.1446, 0.528, 0.1448, 0.540],

  // Hand
  [0.1452, 0.552, 0.1535, 0.562, 0.1531, 0.576],
  [0.1537, 0.585, 0.1538, 0.596, 0.1530, 0.602],
  [0.1528, 0.6105, 0.1473, 0.6110, 0.1470, 0.603],
  [0.1470, 0.598, 0.1471, 0.593, 0.1471, 0.5905],
  [0.1472, 0.600, 0.1473, 0.610, 0.1470, 0.616],
  [0.1469, 0.6232, 0.1412, 0.6232, 0.1411, 0.616],
  [0.1410, 0.607, 0.1411, 0.597, 0.1411, 0.5915],
  [0.1412, 0.605, 0.1413, 0.620, 0.1412, 0.6255],
  [0.1410, 0.6335, 0.1352, 0.6335, 0.1350, 0.6255],
  [0.1349, 0.612, 0.1349, 0.598, 0.1349, 0.591],
  [0.1350, 0.600, 0.1351, 0.610, 0.1350, 0.6155],
  [0.1349, 0.6232, 0.1290, 0.6232, 0.1288, 0.6155],
  [0.1287, 0.605, 0.1282, 0.594, 0.1280, 0.585],
  [0.1272, 0.592, 0.1258, 0.598, 0.1250, 0.601],
  [0.1240, 0.6065, 0.1218, 0.6048, 0.1215, 0.598],
  [0.1210, 0.590, 0.1190, 0.582, 0.1195, 0.572],
  [0.1200, 0.560, 0.1225, 0.552, 0.1232, 0.540],

  // Inner forearm and upper arm
  [0.1230, 0.528, 0.1160, 0.514, 0.1149, 0.500],
  [0.1140, 0.488, 0.1085, 0.468, 0.1062, 0.450],
  [0.1045, 0.435, 0.1020, 0.416, 0.1015, 0.400],
  [0.1010, 0.388, 0.0965, 0.372, 0.0942, 0.360],
  [0.0925, 0.348, 0.0893, 0.333, 0.0872, 0.318],
  [0.0862, 0.309, 0.0841, 0.305, 0.0840, 0.2995],

  // Torso
  [0.0828, 0.311, 0.0800, 0.336, 0.0782, 0.352],
  [0.0762, 0.378, 0.0672, 0.404, 0.0655, 0.428],
  [0.0647, 0.452, 0.0990, 0.472, 0.0985, 0.505],

  // Outer leg
  [0.0983, 0.535, 0.0950, 0.572, 0.0925, 0.600],
  [0.0900, 0.628, 0.0850, 0.655, 0.0810, 0.678],
  [0.0780, 0.696, 0.0757, 0.708, 0.0752, 0.722],
  [0.0750, 0.740, 0.0745, 0.770, 0.0742, 0.790],
  [0.0738, 0.820, 0.0690, 0.848, 0.0630, 0.870],
  [0.0600, 0.890, 0.0545, 0.912, 0.0525, 0.930],

  // Foot
  [0.0518, 0.942, 0.0572, 0.948, 0.0590, 0.960],
  [0.0610, 0.969, 0.0590, 0.978, 0.0535, 0.978],
  [0.0440, 0.978, 0.0260, 0.978, 0.0150, 0.978],
  [0.0125, 0.968, 0.0150, 0.950, 0.0180, 0.935],

  // Inner leg
  [0.0172, 0.895, 0.0128, 0.842, 0.0125, 0.800],
  [0.0122, 0.770, 0.0105, 0.745, 0.0105, 0.722],
  [0.0108, 0.700, 0.0090, 0.684, 0.0070, 0.668],
  [0.0050, 0.648, 0.0036, 0.625, 0.0030, 0.605],
  [0.0024, 0.585, 0.0002, 0.566, 0.0000, 0.552],
];

function createBodyPath(closeWithJaw) {
  const jaw = getJawSegment();
  const [sx, sy] = jaw.start;
  const path = new Path2D();

  const px = (x) => x * BODY_SCALE;
  const py = (y) => FLOOR_Y - (FLOOR_Y - y) * BODY_SCALE;

  const [nx, ny] = [px(NECK_BASE[0]), py(NECK_BASE[1])];
  const segs = [[sx + 0.0002, sy + 0.012, nx, ny - 0.012, nx, ny]];
  for (const [c1x, c1y, c2x, c2y, x, y] of RIGHT_HALF) {
    segs.push([px(c1x), py(c1y), px(c2x), py(c2y), px(x), py(y)]);
  }

  const nodes = [[sx, sy]];
  for (const seg of segs) nodes.push([seg[4], seg[5]]);

  path.moveTo(sx, sy);
  for (const seg of segs) path.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);

  for (let i = segs.length - 1; i >= 0; i -= 1) {
    const [c1x, c1y, c2x, c2y] = segs[i];
    const [qx, qy] = nodes[i];
    path.bezierCurveTo(-c2x, c2y, -c1x, c1y, -qx, qy);
  }

  if (closeWithJaw) {
    path.bezierCurveTo(-jaw.c1[0], jaw.c1[1], -jaw.c2[0], jaw.c2[1], jaw.end[0], jaw.end[1]);
    path.bezierCurveTo(jaw.c2[0], jaw.c2[1], jaw.c1[0], jaw.c1[1], sx, sy);
    path.closePath();
  }

  return path;
}

const BODY_FILL = createBodyPath(true);
const BODY_LINE = createBodyPath(false);

/* -------------------------------------------------------------------------
 * Deterministic particles
 * ---------------------------------------------------------------------- */

const WIDTH_PROFILE = [
  [0.17, 0.030], [0.21, 0.075], [0.25, 0.125], [0.32, 0.135],
  [0.45, 0.140], [0.55, 0.140], [0.62, 0.150], [0.68, 0.085],
  [0.75, 0.072], [0.92, 0.058], [0.975, 0.060],
];

function halfWidthAt(y) {
  for (let i = 1; i < WIDTH_PROFILE.length; i += 1) {
    const [y1, w1] = WIDTH_PROFILE[i];
    if (y <= y1) {
      const [y0, w0] = WIDTH_PROFILE[i - 1];
      return w0 + ((y - y0) / (y1 - y0)) * (w1 - w0);
    }
  }
  return WIDTH_PROFILE[WIDTH_PROFILE.length - 1][1];
}

const BODY_PARTICLES = Array.from({ length: 300 }, (_, index) => {
  const seed = index + 1;
  const y = 0.17 + ((seed * 0.61803398875) % 1) * 0.80;
  return {
    x: Math.sin(seed * 41.23) * halfWidthAt(y) * 0.95,
    y,
    radius: 0.00055 + (seed % 4) * 0.00025,
    alpha: 0.20 + (seed % 5) * 0.105,
    phase: seed * 1.61803398875,
    drift: 0.00065 + (seed % 4) * 0.00018,
  };
});

const AMBIENT_SPARKS = Array.from({ length: 58 }, (_, index) => {
  const seed = index + 101;
  return {
    x: Math.sin(seed * 19.8) * 0.46,
    y: (seed * 0.754877666) % 1,
    radius: 0.00065 + (seed % 3) * 0.00032,
    speed: 0.000025 + (seed % 4) * 0.000012,
    phase: seed * 2.399,
  };
});

function tintRgb(dflt, a, theme) {
  if (theme === 'orange') return `rgba(255, 140, 0, ${a})`;
  if (theme === 'green') return `rgba(0, 255, 136, ${a})`;
  if (theme === 'red') return `rgba(255, 50, 80, ${a})`;
  return `rgba(${dflt}, ${a})`;
}

function drawAmbientSparks(ctx, t, glow, theme) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const particle of AMBIENT_SPARKS) {
    const y = (particle.y + t * particle.speed) % 1;
    const x = particle.x + Math.sin(t * 0.0005 + particle.phase) * 0.014;
    const alpha = clamp((0.16 + 0.22 * Math.sin(particle.phase + t * 0.0018)) * glow, 0, 0.7);

    ctx.fillStyle = tintRgb('100, 225, 255', alpha, theme);
    ctx.beginPath();
    ctx.arc(x, y, particle.radius, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

function drawInternalParticles(ctx, t, glow, voicePulse, theme) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const particle of BODY_PARTICLES) {
    const x = particle.x + Math.sin(t * 0.001 + particle.phase) * particle.drift;
    const y = particle.y + Math.sin(t * 0.0015 + particle.phase) * 0.0012;
    const shimmer = clamp(
      (particle.alpha + Math.sin(t * 0.0027 + particle.phase) * 0.13 + voicePulse) * glow,
      0.04,
      0.82,
    );

    ctx.fillStyle = tintRgb('190, 247, 255', shimmer, theme);
    ctx.beginPath();
    ctx.arc(x, y, particle.radius, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

function drawBodyLighting(ctx, glow, breath, energy, speaking, theme) {
  const core = ctx.createLinearGradient(0, 0.15, 0, 0.99);
  core.addColorStop(0, tintRgb('0, 175, 255', 0.15 * glow, theme));
  core.addColorStop(0.25, tintRgb('0, 125, 245', 0.19 * glow, theme));
  core.addColorStop(0.62, tintRgb('0, 95, 220', 0.14 * glow, theme));
  core.addColorStop(1, tintRgb('0, 65, 180', 0.10 * glow, theme));
  ctx.fillStyle = core;
  ctx.fill(BODY_FILL);

  // Chest glow
  for (const side of [-1, 1]) {
    const cx = side * 0.036;
    const cy = 0.326 + breath;
    const chest = ctx.createRadialGradient(cx, cy, 0.002, cx, cy, 0.056);
    chest.addColorStop(0, tintRgb('155, 242, 255', 0.24 * glow, theme));
    chest.addColorStop(0.48, tintRgb('0, 155, 255', 0.11 * glow, theme));
    chest.addColorStop(1, 'rgba(0, 100, 220, 0)');
    ctx.fillStyle = chest;
    ctx.beginPath();
    ctx.arc(cx, cy, 0.056, 0, TAU);
    ctx.fill();
  }

  // Abdomen light
  const abdomen = ctx.createRadialGradient(0, 0.465, 0.004, 0, 0.465, 0.090);
  abdomen.addColorStop(0, tintRgb('120, 225, 255', 0.17 * glow, theme));
  abdomen.addColorStop(0.55, tintRgb('0, 135, 255', 0.10 * glow, theme));
  abdomen.addColorStop(1, 'rgba(0, 80, 210, 0)');
  ctx.fillStyle = abdomen;
  ctx.beginPath();
  ctx.ellipse(0, 0.465, 0.090, 0.125, 0, 0, TAU);
  ctx.fill();

  // Core glow
  const coreGlow = ctx.createRadialGradient(0, 0.452, 0.001, 0, 0.452, 0.026);
  coreGlow.addColorStop(0, `rgba(255, 255, 255, ${0.85 * glow})`);
  coreGlow.addColorStop(0.24, tintRgb('160, 245, 255', 0.50 * glow, theme));
  coreGlow.addColorStop(0.62, tintRgb('0, 180, 255', 0.16 * glow, theme));
  coreGlow.addColorStop(1, 'rgba(0, 100, 255, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(0, 0.452, 0.026, 0, TAU);
  ctx.fill();

  // Thighs, knees and shins
  for (const side of [-1, 1]) {
    const thigh = ctx.createLinearGradient(side * 0.060, 0.54, side * 0.050, 0.69);
    thigh.addColorStop(0, 'rgba(170, 245, 255, 0)');
    thigh.addColorStop(0.5, tintRgb('170, 245, 255', 0.10 * glow, theme));
    thigh.addColorStop(1, 'rgba(170, 245, 255, 0)');
    ctx.strokeStyle = thigh;
    ctx.lineWidth = 0.012;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 0.062, 0.555);
    ctx.quadraticCurveTo(side * 0.056, 0.62, side * 0.050, 0.685);
    ctx.stroke();

    const kx = side * 0.043;
    const knee = ctx.createRadialGradient(kx, 0.722, 0.001, kx, 0.722, 0.030);
    knee.addColorStop(0, tintRgb('180, 245, 255', 0.26 * glow, theme));
    knee.addColorStop(1, 'rgba(0, 140, 255, 0)');
    ctx.fillStyle = knee;
    ctx.beginPath();
    ctx.arc(kx, 0.722, 0.030, 0, TAU);
    ctx.fill();

    const shin = ctx.createLinearGradient(side * 0.047, 0.78, side * 0.040, 0.92);
    shin.addColorStop(0, 'rgba(170, 245, 255, 0)');
    shin.addColorStop(0.48, tintRgb('170, 245, 255', 0.14 * glow, theme));
    shin.addColorStop(1, 'rgba(170, 245, 255, 0)');
    ctx.strokeStyle = shin;
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(side * 0.047, 0.775);
    ctx.quadraticCurveTo(side * 0.043, 0.850, side * 0.040, 0.915);
    ctx.stroke();
  }

  // Collarbone
  ctx.save();
  ctx.strokeStyle = tintRgb('180, 245, 255', 0.28 * glow, theme);
  ctx.lineWidth = 0.0016;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.012, 0.205 + breath * 0.5);
  ctx.quadraticCurveTo(-0.050, 0.2095 + breath * 0.5, -0.088, 0.224);
  ctx.moveTo(0.012, 0.205 + breath * 0.5);
  ctx.quadraticCurveTo(0.050, 0.2095 + breath * 0.5, 0.088, 0.224);
  ctx.stroke();
  ctx.restore();

  if (speaking && energy > 0) {
    const pulse = ctx.createRadialGradient(0, 0.34, 0.01, 0, 0.34, 0.20);
    pulse.addColorStop(0, tintRgb('0, 220, 255', 0.08 * energy * glow, theme));
    pulse.addColorStop(1, 'rgba(0, 120, 255, 0)');
    ctx.fillStyle = pulse;
    ctx.fill(BODY_FILL);
  }
}

function drawFloorEmitter(ctx, glow, theme) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const floor = ctx.createRadialGradient(0, FLOOR_Y, 0.004, 0, FLOOR_Y, 0.22);
  floor.addColorStop(0, tintRgb('0, 225, 255', 0.60 * glow, theme));
  floor.addColorStop(0.35, tintRgb('0, 140, 255', 0.30 * glow, theme));
  floor.addColorStop(0.72, tintRgb('0, 60, 180', 0.12 * glow, theme));
  floor.addColorStop(1, 'rgba(0, 20, 80, 0)');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.ellipse(0, FLOOR_Y, 0.22, 0.038, 0, 0, TAU);
  ctx.fill();

  for (const side of [-1, 1]) {
    const fx = side * 0.036;
    const contact = ctx.createRadialGradient(fx, FLOOR_Y, 0.001, fx, FLOOR_Y, 0.035);
    contact.addColorStop(0, `rgba(255, 255, 255, ${0.72 * glow})`);
    contact.addColorStop(0.5, tintRgb('120, 245, 255', 0.48 * glow, theme));
    contact.addColorStop(1, 'rgba(0, 180, 255, 0)');
    ctx.fillStyle = contact;
    ctx.beginPath();
    ctx.ellipse(fx, FLOOR_Y, 0.035, 0.012, 0, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

export function drawBody(ctx, state = {}) {
  if (!ctx) return;

  const t = Number.isFinite(state.t) ? state.t : 0;
  const energy = clamp(Number(state.energy) || 0, 0, 1);
  const glow = clamp(Number(state.glow ?? 1), 0, 1.5);
  const speaking = Boolean(state.speaking);
  const idle = state.idle === false ? 0.2 : 1;
  const theme = state.theme || 'cyan';

  const breath = Math.sin(t * 0.0018) * 0.0022 * idle;
  const voicePulse = speaking ? Math.sin(t * 0.008) * energy * 0.045 : 0;

  ctx.save();
  drawAmbientSparks(ctx, t, glow, theme);

  ctx.save();
  ctx.clip(BODY_FILL);
  ctx.translate(0, FLOOR_Y);
  ctx.scale(BODY_SCALE, BODY_SCALE);
  ctx.translate(0, -FLOOR_Y);
  drawBodyLighting(ctx, glow, breath, energy, speaking, theme);
  drawInternalParticles(ctx, t, glow, voicePulse, theme);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const colors = holoColors(glow, theme);
  ctx.shadowColor = colors.glowColor;
  ctx.shadowBlur = 16 * glow;
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = 0.0030;
  ctx.stroke(BODY_LINE);

  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 5 * glow;
  ctx.strokeStyle = colors.core;
  ctx.lineWidth = 0.0012;
  ctx.stroke(BODY_LINE);
  ctx.restore();

  drawFloorEmitter(ctx, glow, theme);
  ctx.restore();
}