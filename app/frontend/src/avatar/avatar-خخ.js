/**
 * EMA — Full Avatar Master Controller (avatar.js)
 * کنترلر رندر چهره، بدن، لب‌خوانی و میمیک احساسات (خنده، غم، تعجب، اخم)
 */

import { drawBody, holoColors, HEAD_LAYOUT, FLOOR_Y, FIGURE_BOUNDS } from './body.js';

const TAU = Math.PI * 2;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// هندسه جمجمه و خط فک
const SKULL = new Path2D();
SKULL.moveTo(0, -0.36);
SKULL.bezierCurveTo(0.24, -0.36, 0.28, -0.15, 0.27, 0.05);
SKULL.bezierCurveTo(0.26, 0.18, 0.17, 0.28, 0, 0.34);
SKULL.bezierCurveTo(-0.17, 0.28, -0.26, 0.18, -0.27, 0.05);
SKULL.bezierCurveTo(-0.28, -0.15, -0.24, -0.36, 0, -0.36);
SKULL.closePath();

// گوش‌ها
const EARS = new Path2D();
for (const side of [-1, 1]) {
  EARS.moveTo(side * 0.27, -0.06);
  EARS.bezierCurveTo(side * 0.33, -0.05, side * 0.33, 0.10, side * 0.26, 0.13);
  EARS.moveTo(side * 0.28, -0.01);
  EARS.quadraticCurveTo(side * 0.30, 0.03, side * 0.27, 0.08);
}

// موها
const HAIR_OUTLINE_SHORT = new Path2D();
const HAIR_OUTLINE_LONG = new Path2D();
const HAIR_INNER = new Path2D();
const HAIR_STRANDS = new Path2D();
const FRINGE = new Path2D();
const HAIR_FILL = new Path2D();

for (const side of [-1, 1]) {
  const x = (v) => side * v;
  HAIR_OUTLINE_SHORT.moveTo(0, -0.40);
  HAIR_OUTLINE_SHORT.bezierCurveTo(x(0.32), -0.40, x(0.38), -0.10, x(0.34), 0.25);

  HAIR_OUTLINE_LONG.moveTo(0, -0.40);
  HAIR_OUTLINE_LONG.bezierCurveTo(x(0.32), -0.40, x(0.38), -0.10, x(0.34), 0.25);
  HAIR_OUTLINE_LONG.bezierCurveTo(x(0.345), 0.40, x(0.37), 0.52, x(0.40), 0.66);
  HAIR_OUTLINE_LONG.bezierCurveTo(x(0.405), 0.695, x(0.350), 0.715, x(0.325), 0.665);

  HAIR_INNER.moveTo(x(0.325), 0.665);
  HAIR_INNER.bezierCurveTo(x(0.270), 0.560, x(0.235), 0.430, x(0.215), 0.300);

  HAIR_STRANDS.moveTo(x(0.330), 0.00);
  HAIR_STRANDS.bezierCurveTo(x(0.355), 0.20, x(0.345), 0.42, x(0.372), 0.62);
  HAIR_STRANDS.moveTo(x(0.310), -0.20);
  HAIR_STRANDS.bezierCurveTo(x(0.340), -0.05, x(0.335), 0.15, x(0.300), 0.32);
  HAIR_STRANDS.bezierCurveTo(x(0.290), 0.42, x(0.300), 0.50, x(0.345), 0.63);
  HAIR_STRANDS.moveTo(x(0.255), 0.28);
  HAIR_STRANDS.bezierCurveTo(x(0.270), 0.40, x(0.300), 0.52, x(0.350), 0.64);

  FRINGE.moveTo(x(0.01), -0.28);
  FRINGE.quadraticCurveTo(x(0.13), -0.20, x(0.25), -0.10);
  FRINGE.moveTo(x(0.01), -0.33);
  FRINGE.quadraticCurveTo(x(0.17), -0.27, x(0.285), -0.12);
}

HAIR_FILL.moveTo(0, -0.40);
HAIR_FILL.bezierCurveTo(0.32, -0.40, 0.38, -0.10, 0.34, 0.25);
HAIR_FILL.bezierCurveTo(0.345, 0.40, 0.37, 0.52, 0.40, 0.66);
HAIR_FILL.bezierCurveTo(0.405, 0.695, 0.350, 0.715, 0.325, 0.665);
HAIR_FILL.bezierCurveTo(0.270, 0.560, 0.235, 0.430, 0.215, 0.300);
HAIR_FILL.lineTo(0.18, 0.05);
HAIR_FILL.lineTo(-0.18, 0.05);
HAIR_FILL.lineTo(-0.215, 0.300);
HAIR_FILL.bezierCurveTo(-0.235, 0.430, -0.270, 0.560, -0.325, 0.665);
HAIR_FILL.bezierCurveTo(-0.350, 0.715, -0.405, 0.695, -0.40, 0.66);
HAIR_FILL.bezierCurveTo(-0.37, 0.52, -0.345, 0.40, -0.34, 0.25);
HAIR_FILL.bezierCurveTo(-0.38, -0.10, -0.32, -0.40, 0, -0.40);
HAIR_FILL.closePath();

const OUTSIDE_SKULL = new Path2D();
OUTSIDE_SKULL.rect(-1, -1, 2, 3);
OUTSIDE_SKULL.addPath(SKULL);

function strokeGlow(ctx, path, colors, width, blur, coreWidth = 0) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = colors.glowColor;
  ctx.shadowBlur = blur;
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = width;
  ctx.stroke(path);
  if (coreWidth > 0) {
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = blur * 0.3;
    ctx.strokeStyle = colors.core;
    ctx.lineWidth = coreWidth;
    ctx.stroke(path);
  }
  ctx.restore();
}

function strokeSoft(ctx, path, color, width) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
  ctx.restore();
}

function drawHead(ctx, s, layout) {
  const glow = clamp(Number(s.glow ?? 1.0), 0, 1.5);
  const energy = clamp(Number(s.energy) || 0, 0, 1);
  const speaking = !!s.speaking;
  const mouth = clamp(Number(s.mouth) || 0, 0, 1);
  const longHair = s.hair !== false;
  const colors = holoColors(glow);

  // ضرایب احساسات چهره (بین ۰ تا ۱)
  const emo = s.emotions || { happy: 0, sad: 0, surprise: 0, angry: 0 };
  const hHappy = clamp(Number(emo.happy) || 0, 0, 1);
  const hSad = clamp(Number(emo.sad) || 0, 0, 1);
  const hSurprise = clamp(Number(emo.surprise) || 0, 0, 1);
  const hAngry = clamp(Number(emo.angry) || 0, 0, 1);
  const hMysterious = clamp(Number(emo.mysterious) || 0, 0, 1);
  const lw = (world) => world / layout.scale;
  const W_MAIN = lw(0.0028);
  const W_DETAIL = lw(0.0020);
  const W_FINE = lw(0.0014);
  const W_CORE = lw(0.0010);
  const blur = (v) => v * glow;

  ctx.save();
  ctx.translate(0, layout.offsetY);
  ctx.scale(layout.scale, layout.scale);

  // رندر مو
  if (longHair) {
    ctx.save();
    ctx.clip(OUTSIDE_SKULL, 'evenodd');
    const hair = ctx.createLinearGradient(0, -0.40, 0, 0.70);
    hair.addColorStop(0, `rgba(0, 170, 255, ${0.20 * glow})`);
    hair.addColorStop(0.5, `rgba(0, 130, 245, ${0.15 * glow})`);
    hair.addColorStop(1, `rgba(0, 95, 220, ${0.07 * glow})`);
    ctx.fillStyle = hair;
    ctx.fill(HAIR_FILL);
    ctx.restore();
  }


   // 🤫 کج شدن نرم و سینمایی سر در حالت مرموز (Head Tilt & Chin Dip)
  if (hMysterious > 0.001) {
    const tiltAngle = hMysterious * 0.065; // کج شدن ظریف حدود ۳٫۷ درجه به سمت شانه
    const chinDrop = hMysterious * 0.012;  // پایین آمدن ملایم چانه
    // چرخش حول نقطه ثقل مهره گردن (y = 0.28)
    ctx.translate(0, 0.28 + chinDrop);
    ctx.rotate(tiltAngle);
    ctx.translate(0, -0.28);
  }




  ctx.save();
  ctx.clip(SKULL);
  const face = ctx.createLinearGradient(0, -0.36, 0, 0.34);
  face.addColorStop(0, `rgba(0, 175, 255, ${0.14 * glow})`);
  face.addColorStop(0.45, `rgba(0, 125, 245, ${0.18 * glow})`);
  face.addColorStop(1, `rgba(0, 95, 220, ${0.12 * glow})`);
  ctx.fillStyle = face;
  ctx.fillRect(-0.4, -0.4, 0.8, 0.8);

  const forehead = ctx.createRadialGradient(0, -0.20, 0.01, 0, -0.20, 0.20);
  forehead.addColorStop(0, `rgba(155, 242, 255, ${0.13 * glow})`);
  forehead.addColorStop(1, 'rgba(0, 120, 255, 0)');
  ctx.fillStyle = forehead;
  ctx.fillRect(-0.4, -0.4, 0.8, 0.8);

  // نور گونه‌ها (با لبخند پررنگ‌تر و بالاتر می‌رود)
  for (const side of [-1, 1]) {
    const cx = side * 0.14;
    const cheekY = 0.09 - hHappy * 0.02;
    const cheek = ctx.createRadialGradient(cx, cheekY, 0.01, cx, cheekY, 0.13 + hHappy * 0.03);
    cheek.addColorStop(0, `rgba(155, 242, 255, ${(0.15 + hHappy * 0.12) * glow})`);
    cheek.addColorStop(1, 'rgba(0, 120, 255, 0)');
    ctx.fillStyle = cheek;
    ctx.fillRect(-0.4, -0.4, 0.8, 0.8);
  }

  if (speaking && energy > 0) {
    const voice = ctx.createRadialGradient(0, 0.17, 0.01, 0, 0.17, 0.20);
    voice.addColorStop(0, `rgba(0, 220, 255, ${0.10 * energy * glow})`);
    voice.addColorStop(1, 'rgba(0, 120, 255, 0)');
    ctx.fillStyle = voice;
    ctx.fillRect(-0.4, -0.4, 0.8, 0.8);
  }
  ctx.restore();

  if (longHair) {
    strokeSoft(ctx, HAIR_STRANDS, colors.soft, W_FINE);
    strokeSoft(ctx, HAIR_INNER, colors.soft, W_DETAIL);
  }
  strokeGlow(ctx, longHair ? HAIR_OUTLINE_LONG : HAIR_OUTLINE_SHORT, colors, W_DETAIL, blur(8), W_CORE * 0.7);
  strokeSoft(ctx, FRINGE, colors.main, W_FINE);
  strokeSoft(ctx, EARS, colors.soft, W_DETAIL);
  strokeGlow(ctx, SKULL, colors, W_MAIN, blur(12), W_CORE);

  // ابروهای دینامیک و احساسی (اخم تند، شیب غم، پرش تعجب، قوس لبخند)
const brows = new Path2D();
  for (const side of [-1, 1]) {
    // در حالت مرموز، ابرو با زاویه کنجکاو و شیب معنادار حالت می‌گیرد
    const innerY = -0.112 - (hSurprise * 0.045) - (hSad * 0.035) + (hAngry * 0.032) - (hHappy * 0.008) + (hMysterious * 0.012);
    const midY = -0.172 - (hSurprise * 0.040) - (hHappy * 0.012) + (hAngry * 0.020) - (hMysterious * 0.016);
    const outerY = -0.120 - (hSurprise * 0.035) + (hSad * 0.025) - (hAngry * 0.025) - (hMysterious * 0.018);

    brows.moveTo(side * 0.070, innerY);
    brows.quadraticCurveTo(side * 0.130, midY, side * 0.192, outerY);
  }
  strokeSoft(ctx, brows, colors.main, lw(0.0024));

  // چشم‌ها و پلک‌ها
  const blink = s.eyes === false ? 0 : clamp(Number(s.blink) || 0, 0, 1);
  const lookX = s.eyes === false ? 0 : clamp(Number(s.lookX) || 0, -1, 1) * 0.015;
  const lookY = s.eyes === false ? 0 : (clamp(Number(s.lookY) || 0, -1, 1) * 0.010) - (hMysterious * 0.008);
  
  let lidScale = Math.max(0.03, 1 - blink * 0.98);
  lidScale = lidScale * (1.0 + hSurprise * 0.35 - hAngry * 0.22 - hHappy * 0.15 - hMysterious * 0.26);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 0.125, -0.02);

    const crease = new Path2D();
    crease.moveTo(-0.055, -0.065);
    crease.quadraticCurveTo(0, -0.088 - hSurprise * 0.02, 0.055, -0.060);
    strokeSoft(ctx, crease, colors.soft, W_DETAIL);

    ctx.scale(1, lidScale);

    const upper = new Path2D();
    upper.moveTo(-0.065, 0);
    upper.quadraticCurveTo(0, -0.055 - hSurprise * 0.02, 0.065, 0);
    upper.moveTo(side * 0.058, -0.0056);
    upper.quadraticCurveTo(side * 0.080, -0.012, side * 0.093, -0.034);
    upper.moveTo(side * 0.040, -0.0171);
    upper.quadraticCurveTo(side * 0.058, -0.034, side * 0.070, -0.060);
    strokeGlow(ctx, upper, colors, lw(0.0026), blur(6), W_CORE * 0.6);

    const lower = new Path2D();
    const lowerCurveY = 0.048 - hHappy * 0.025;
    lower.moveTo(0.065, 0);
    lower.quadraticCurveTo(0, lowerCurveY, -0.065, 0);
    strokeSoft(ctx, lower, colors.soft, W_FINE);

    ctx.translate(lookX, lookY);
    const irisSize = 0.034 + hSurprise * 0.008;
    const iris = ctx.createRadialGradient(0, 0, 0.002, 0, 0, irisSize);
    iris.addColorStop(0, `rgba(190, 247, 255, ${0.30 * glow})`);
    iris.addColorStop(0.7, `rgba(0, 190, 255, ${0.16 * glow})`);
    iris.addColorStop(1, 'rgba(0, 150, 255, 0)');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(0, 0, irisSize, 0, TAU);
    ctx.fill();

    ctx.lineWidth = W_DETAIL;
    ctx.strokeStyle = colors.main;
    ctx.beginPath();
    ctx.arc(0, 0, irisSize, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = W_FINE;
    ctx.strokeStyle = colors.core;
    ctx.beginPath();
    ctx.arc(0, 0, 0.016, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = colors.core;
    ctx.beginPath();
    ctx.arc(0, 0, 0.004, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  // بینی
  const nose = new Path2D();
  nose.moveTo(0.018, -0.02);
  nose.quadraticCurveTo(0.012, 0.06, 0.015, 0.09);
  nose.quadraticCurveTo(0, 0.108, -0.015, 0.09);
  nose.moveTo(0.016, 0.092);
  nose.quadraticCurveTo(0.031, 0.090, 0.027, 0.103);
  nose.moveTo(-0.016, 0.092);
  nose.quadraticCurveTo(-0.031, 0.090, -0.027, 0.103);
  strokeSoft(ctx, nose, colors.main, W_DETAIL);

  // دهان و لب‌های احساسی
  ctx.save();
  ctx.translate(0, 0.19);

  // در حالت مرموز، دهان برای صدای یواش کنترل می‌شود و هرگز گشاد باز نمی‌شود
  const whisperDampen = 1.0 - hMysterious * 0.45;
  const mouthW = (0.038 + mouth * 0.012) * (1.0 - hSurprise * 0.25 + hHappy * 0.18 - hSad * 0.1) * (1.0 - hMysterious * 0.08);
  const mouthOpen = ((mouth * 0.045) + (hSurprise * 0.04)) * whisperDampen + (hMysterious * 0.006);
  const topY = -mouthOpen * 0.3;

  // گوشه‌های لب با لبخند بسیار نامحسوس و رازآلود
  const cornerLift = -(hHappy * 0.014) + (hSad * 0.012) + (hAngry * 0.006) - (hMysterious * 0.006);
  const cornerY = topY + cornerLift;


  const upperLip = new Path2D();
  upperLip.moveTo(-mouthW, cornerY);
  upperLip.quadraticCurveTo(-mouthW * 0.45, topY - 0.012 + (hHappy * 0.004), -0.012, topY - 0.008);
  upperLip.lineTo(0, topY - 0.004);
  upperLip.lineTo(0.012, topY - 0.008);
  upperLip.quadraticCurveTo(mouthW * 0.45, topY - 0.012 + (hHappy * 0.004), mouthW, cornerY);

  const lowerLip = new Path2D();
  const lowerBottomY = mouthOpen * 1.2 + 0.016 + (hHappy * 0.008);
  lowerLip.moveTo(-mouthW * 0.9, cornerY + mouthOpen * 0.3);
  lowerLip.quadraticCurveTo(0, lowerBottomY, mouthW * 0.9, cornerY + mouthOpen * 0.3);

  const lips = new Path2D();
  lips.addPath(upperLip);
  lips.lineTo(mouthW * 0.9, cornerY + mouthOpen * 0.3);
  lips.quadraticCurveTo(0, lowerBottomY, -mouthW * 0.9, cornerY + mouthOpen * 0.3);
  lips.closePath();

  const lipGlow = ctx.createRadialGradient(0, 0.004, 0.002, 0, 0.004, mouthW * 1.2);
  lipGlow.addColorStop(0, `rgba(120, 235, 255, ${(0.26 + hHappy * 0.15) * glow})`);
  lipGlow.addColorStop(1, `rgba(0, 170, 255, ${0.10 * glow})`);
  ctx.fillStyle = lipGlow;
  ctx.fill(lips);

  strokeGlow(ctx, upperLip, colors, lw(0.0024), blur(5));
  strokeSoft(ctx, lowerLip, colors.main, lw(0.0022));

  // دندان‌ها
  if (mouth > 0.03 || speaking || hHappy > 0.5) {
    const teeth = new Path2D();
    teeth.moveTo(-mouthW * 0.85, cornerY * 0.5);
    teeth.quadraticCurveTo(0, mouthOpen * 0.7 + (hHappy * 0.01), mouthW * 0.85, cornerY * 0.5);
    strokeSoft(ctx, teeth, colors.core, W_FINE);
  }
  ctx.restore();

  ctx.restore();
}

/**
 * فقط بدن و سر آواتار را رسم می‌کند (بدون پاک کردن صفحه و بدون پس‌زمینه)
 * برای استفاده مستقیم در موتور فضای سه‌بعدی (space3d.js)
 */
export function drawAvatarFigure(ctx, s = {}) {
  const t = Number.isFinite(s.t) ? s.t : 0;
  const idle = s.idle === false ? 0.2 : 1;
  const sway = Math.sin(t * 0.001) * 0.015 * idle;

  ctx.save();
  ctx.translate(0, FLOOR_Y);
  ctx.rotate(sway);
  ctx.translate(0, -FLOOR_Y);

  ctx.globalCompositeOperation = 'lighter';
  drawBody(ctx, s);
  drawHead(ctx, s, HEAD_LAYOUT);
  ctx.restore();
}

/**
 * متد رندر دوبعدی سنتی (برای حالت‌های بدون ۳D)
 */
export function drawAvatar(ctx, s = {}) {
  if (!ctx || !s) return;
  const w = Math.max(1, s.w || ctx.canvas?.width || 1);
  const h = Math.max(1, s.h || ctx.canvas?.height || 1);

  const span = FIGURE_BOUNDS.bottom - FIGURE_BOUNDS.top;
  const S = Math.min((h * 0.90) / span, w * 1.65);
  const cx = w * 0.5;
  const top = (h - S * span) * 0.5 - S * FIGURE_BOUNDS.top;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createRadialGradient(cx, top + S * 0.5, S * 0.1, cx, top + S * 0.5, S * 0.65);
  bg.addColorStop(0, '#00142b');
  bg.addColorStop(0.55, '#000714');
  bg.addColorStop(1, '#000208');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.translate(cx, top);
  ctx.scale(S, S);
  drawAvatarFigure(ctx, s);
  ctx.restore();
}