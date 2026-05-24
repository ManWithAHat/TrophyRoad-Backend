import { createCanvas, loadImage } from 'canvas';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabaseClient.js';

// ─── Palette ──────────────────────────────────────────────────────────────────

const RIBBON_COLORS = {
  fitness:  { base: '#E85D26', light: '#FF8C5A', dark: '#8B3010', shadow: '#5C1E08' },
  learning: { base: '#1A6E96', light: '#3BA8D4', dark: '#0D3F58', shadow: '#082A3A' },
  personal: { base: '#6E22A8', light: '#A050E0', dark: '#3E0E62', shadow: '#280940' },
  custom:   { base: '#C87C10', light: '#F5B030', dark: '#7A4A08', shadow: '#4E2E04' },
};

const MEDAL_BUCKET = 'medal-images';

function ribbonPalette(category) {
  return RIBBON_COLORS[category] ?? RIBBON_COLORS.custom;
}

// ─── Canvas helpers ───────────────────────────────────────────────────────────

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// Draw text with an engraved look (dark text + bright offset)
function engravedText(ctx, text, x, y) {
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillText(text, x, y - 0.75);
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillText(text, x, y);
}

// ─── Category icons (pixel-art style, drawn in translated context) ─────────────

function drawLightningBolt(ctx, size) {
  const s = size * 0.38;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, -s * 1.35);
  ctx.lineTo(-s * 0.25, -s * 0.05);
  ctx.lineTo(s * 0.18, -s * 0.05);
  ctx.lineTo(-s * 0.5, s * 1.35);
  ctx.lineTo(s * 0.65, -s * 0.22);
  ctx.lineTo(s * 0.18, -s * 0.22);
  ctx.closePath();
  ctx.fill();
}

function drawBook(ctx, size) {
  const s = size * 0.36;
  // Left page
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, -s * 1.1);
  ctx.bezierCurveTo(-s * 0.05, -s * 1.1, -s * 1.15, -s * 1.05, -s * 1.1, s * 1.1);
  ctx.lineTo(-s * 0.05, s * 1.05);
  ctx.closePath();
  ctx.fill();
  // Right page
  ctx.beginPath();
  ctx.moveTo(s * 0.05, -s * 1.1);
  ctx.bezierCurveTo(s * 0.05, -s * 1.1, s * 1.15, -s * 1.05, s * 1.1, s * 1.1);
  ctx.lineTo(s * 0.05, s * 1.05);
  ctx.closePath();
  ctx.fill();
  // Text lines on left page
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-s * 0.95, -s * 0.5 + i * s * 0.38, s * 0.75, s * 0.12);
  }
}

function drawHeart(ctx, size) {
  const s = size * 0.42;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.1, s * 0.05, -s * 1.1, -s * 0.5, -s * 1.1, -s * 0.9);
  ctx.bezierCurveTo(-s * 1.1, -s * 1.5, 0, -s * 1.3, 0, -s * 0.6);
  ctx.bezierCurveTo(0, -s * 1.3, s * 1.1, -s * 1.5, s * 1.1, -s * 0.9);
  ctx.bezierCurveTo(s * 1.1, -s * 0.5, s * 0.1, s * 0.05, 0, s * 0.35);
  ctx.closePath();
  ctx.fill();
}

function drawCrown(ctx, size) {
  const s = size * 0.36;
  // Base band
  ctx.fillRect(-s * 1.1, s * 0.4, s * 2.2, s * 0.65);
  // Three crown points
  ctx.beginPath();
  ctx.moveTo(-s * 1.1, s * 0.4);
  ctx.lineTo(-s * 1.1, -s * 0.9);
  ctx.lineTo(-s * 0.5, s * 0.1);
  ctx.lineTo(0, -s * 1.15);
  ctx.lineTo(s * 0.5, s * 0.1);
  ctx.lineTo(s * 1.1, -s * 0.9);
  ctx.lineTo(s * 1.1, s * 0.4);
  ctx.closePath();
  ctx.fill();
  // Dots on crown tips
  const dots = [[-s * 1.1, -s * 0.9], [0, -s * 1.15], [s * 1.1, -s * 0.9]];
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const [dx, dy] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCategoryIcon(ctx, cx, cy, iconAreaRadius, category) {
  const size = iconAreaRadius * 1.15;
  ctx.save();
  ctx.translate(cx, cy);

  // Engraved shadow pass (offset)
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.translate(1.2, 1.5);
  switch (category) {
    case 'fitness':  drawLightningBolt(ctx, size); break;
    case 'learning': drawBook(ctx, size);           break;
    case 'personal': drawHeart(ctx, size);          break;
    default:         drawCrown(ctx, size);
  }

  // Main icon pass (highlight)
  ctx.translate(-1.2, -1.5);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  switch (category) {
    case 'fitness':  drawLightningBolt(ctx, size); break;
    case 'learning': drawBook(ctx, size);           break;
    case 'personal': drawHeart(ctx, size);          break;
    default:         drawCrown(ctx, size);
  }

  ctx.restore();
}

// ─── Ribbon ───────────────────────────────────────────────────────────────────

function drawRibbon(ctx, cx, palette) {
  const { base, light, dark, shadow } = palette;
  const top = 0;
  const bot = 162;

  // Left wing
  ctx.beginPath();
  ctx.moveTo(88, top);
  ctx.lineTo(cx, top);
  ctx.lineTo(cx - 3, bot);
  ctx.lineTo(116, bot);
  ctx.closePath();
  const lGrad = ctx.createLinearGradient(88, 0, cx, 0);
  lGrad.addColorStop(0,    shadow);
  lGrad.addColorStop(0.15, dark);
  lGrad.addColorStop(0.45, base);
  lGrad.addColorStop(0.72, light);
  lGrad.addColorStop(0.88, base);
  lGrad.addColorStop(1,    dark);
  ctx.fillStyle = lGrad;
  ctx.fill();

  // Right wing
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(312, top);
  ctx.closePath();
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(312, top);
  ctx.lineTo(284, bot);
  ctx.lineTo(cx + 3, bot);
  ctx.closePath();
  const rGrad = ctx.createLinearGradient(cx, 0, 312, 0);
  rGrad.addColorStop(0,    dark);
  rGrad.addColorStop(0.12, base);
  rGrad.addColorStop(0.28, light);
  rGrad.addColorStop(0.55, base);
  rGrad.addColorStop(0.85, dark);
  rGrad.addColorStop(1,    shadow);
  ctx.fillStyle = rGrad;
  ctx.fill();

  // Top ribbon bar
  ctx.fillStyle = shadow;
  ctx.fillRect(88, 0, 224, 10);

  // Center fold crease (subtle darker line where the two wings meet)
  const crease = ctx.createLinearGradient(cx - 3, 0, cx + 3, 0);
  crease.addColorStop(0, 'rgba(0,0,0,0.25)');
  crease.addColorStop(0.5, 'rgba(0,0,0,0.0)');
  crease.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = crease;
  ctx.fillRect(cx - 3, 0, 6, bot);
}

// ─── Clasp ────────────────────────────────────────────────────────────────────

function drawClasp(ctx, cx, cy) {
  // Main clasp body
  const cw = 38, ch = 22;
  const grad = ctx.createLinearGradient(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2);
  grad.addColorStop(0,    '#F7E498');
  grad.addColorStop(0.35, '#E8C84C');
  grad.addColorStop(0.65, '#C8980C');
  grad.addColorStop(1,    '#8B6008');
  roundedRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, 5);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner detail line
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  roundedRect(ctx, cx - cw / 2 + 4, cy - ch / 2 + 4, cw - 8, ch - 8, 2);
  ctx.stroke();

  // Highlight on top-left
  const hl = ctx.createRadialGradient(cx - cw * 0.2, cy - ch * 0.25, 0, cx, cy, cw * 0.7);
  hl.addColorStop(0, 'rgba(255,255,255,0.45)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  roundedRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, 5);
  ctx.fillStyle = hl;
  ctx.fill();
}

// ─── 3-D Medal body ───────────────────────────────────────────────────────────

function drawMedalBody(ctx, cx, cy, outerR) {
  // ── Drop shadow ──
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 12;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();

  // ── Outer rim (3D gold ring) ──
  // Light source: top-left (cx-0.4R, cy-0.4R)
  const rimLight = ctx.createRadialGradient(
    cx - outerR * 0.38, cy - outerR * 0.40, outerR * 0.05,
    cx, cy, outerR,
  );
  rimLight.addColorStop(0,    '#FFF8B0');
  rimLight.addColorStop(0.28, '#F5C830');
  rimLight.addColorStop(0.55, '#D49820');
  rimLight.addColorStop(0.78, '#9A6C08');
  rimLight.addColorStop(0.88, '#C89020');
  rimLight.addColorStop(0.95, '#7A5008');
  rimLight.addColorStop(1,    '#3E2804');

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = rimLight;
  ctx.fill();

  // ── Medal face (inner circle, sphere illusion) ──
  const faceR = Math.round(outerR * 0.835);
  const lx = cx - faceR * 0.32;
  const ly = cy - faceR * 0.38;

  const faceGrad = ctx.createRadialGradient(lx, ly, 0, cx, cy, faceR);
  faceGrad.addColorStop(0,    '#FFFFE8');
  faceGrad.addColorStop(0.12, '#FFF4A0');
  faceGrad.addColorStop(0.38, '#FFD700');
  faceGrad.addColorStop(0.68, '#C89A00');
  faceGrad.addColorStop(0.88, '#987200');
  faceGrad.addColorStop(0.96, '#7A5800');
  faceGrad.addColorStop(1,    '#5A3C00');

  ctx.beginPath();
  ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
  ctx.fillStyle = faceGrad;
  ctx.fill();

  // ── Decorative inner rings ──
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, faceR * 0.955, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, faceR * 0.928, 0, Math.PI * 2);
  ctx.stroke();

  return faceR;
}

// ─── Face artwork (image or icon) ────────────────────────────────────────────

async function drawFaceArtwork(ctx, cx, cy, faceR, category, faceImageBuffer) {
  const artR = Math.round(faceR * 0.635);
  const artCy = cy - faceR * 0.06; // slightly above center

  // Clip to artwork circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, artCy, artR, 0, Math.PI * 2);
  ctx.clip();

  if (faceImageBuffer) {
    // Composite the user's pixel image onto the medal face (cover fill)
    const img = await loadImage(faceImageBuffer);
    const scale = Math.max((artR * 2) / img.width, (artR * 2) / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, cx - dw / 2, artCy - dh / 2, dw, dh);

    // Slight golden tint overlay so image blends with the medal palette
    ctx.fillStyle = 'rgba(255, 200, 0, 0.18)';
    ctx.fillRect(cx - artR, artCy - artR, artR * 2, artR * 2);
  } else {
    // Etched background for icon
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(cx - artR, artCy - artR, artR * 2, artR * 2);
    ctx.restore();
    // Draw icon outside clip (no clipping needed for icon)
    drawCategoryIcon(ctx, cx, artCy, artR * 0.58, category);
    return;
  }

  ctx.restore();
}

// ─── Specular overlay ─────────────────────────────────────────────────────────

function drawSpecular(ctx, cx, cy, faceR) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
  ctx.clip();

  const sx = cx - faceR * 0.28;
  const sy = cy - faceR * 0.40;
  const specGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, faceR * 0.62);
  specGrad.addColorStop(0,   'rgba(255,255,255,0.52)');
  specGrad.addColorStop(0.3, 'rgba(255,255,255,0.16)');
  specGrad.addColorStop(0.6, 'rgba(255,255,255,0.04)');
  specGrad.addColorStop(1,   'rgba(255,255,255,0.00)');

  ctx.beginPath();
  ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
  ctx.fillStyle = specGrad;
  ctx.fill();
  ctx.restore();
}

// ─── Build full canvas ────────────────────────────────────────────────────────

async function buildMedalCanvas(achievement, user, faceImageBuffer) {
  const W = 400;
  const H = 560;
  const cx = W / 2;
  const medalCy = 368;
  const outerR = 158;
  const palette = ribbonPalette(achievement.category);

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // ── Background ──
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#0A0A16');
  bgGrad.addColorStop(1, '#181828');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Background glow behind medal
  const glowGrad = ctx.createRadialGradient(cx, medalCy, 40, cx, medalCy, outerR + 50);
  glowGrad.addColorStop(0, `${palette.base}28`);
  glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, W, H);

  // ── Ribbon ──
  drawRibbon(ctx, cx, palette);

  // ── Clasp ──
  drawClasp(ctx, cx, 174);

  // ── Medal body ──
  const faceR = drawMedalBody(ctx, cx, medalCy, outerR);

  // ── Face artwork ──
  await drawFaceArtwork(ctx, cx, medalCy, faceR, achievement.category, faceImageBuffer);

  // ── Text (engraved on lower portion of face) ──
  const textBaseY = medalCy + faceR * 0.58;
  ctx.textAlign = 'center';

  const rawTitle = achievement.title ?? '';
  const title = rawTitle.length > 24 ? `${rawTitle.slice(0, 23)}…` : rawTitle;
  ctx.font = 'bold 14px sans-serif';
  engravedText(ctx, title, cx, textBaseY);

  const displayName = user.display_name ?? user.username ?? '';
  ctx.font = '11px sans-serif';
  engravedText(ctx, displayName, cx, textBaseY + 18);

  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
  ctx.font = '9px sans-serif';
  engravedText(ctx, dateStr, cx, textBaseY + 32);

  // ── Specular highlight (last, on top of everything) ──
  drawSpecular(ctx, cx, medalCy, faceR);

  // ── TrophyRoad watermark ──
  ctx.font = '8px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.textAlign = 'center';
  ctx.fillText('TrophyRoad', cx, H - 12);

  return canvas;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate a 3D medal for a completed achievement.
 * @param {object} achievement  - Row from achievements table
 * @param {object} user         - Row from users table
 * @param {Buffer|null} faceImageBuffer - Optional pixel image for the medal face
 * @returns {{ medal_image_url: string, metadata: object }}
 */
export async function generateMedal(achievement, user, faceImageBuffer = null) {
  const tokenId = uuidv4();
  const earnedDate = new Date().toISOString();

  const metadata = {
    tokenId,
    title: achievement.title,
    description: achievement.description,
    category: achievement.category,
    earned_date: earnedDate,
    earned_by: {
      user_id: user.id,
      username: user.username ?? null,
      display_name: user.display_name ?? null,
    },
    has_custom_face: faceImageBuffer !== null,
    attributes: [
      { trait_type: 'category',    value: achievement.category },
      { trait_type: 'earned_date', value: earnedDate.split('T')[0] },
    ],
  };

  const canvas = await buildMedalCanvas(achievement, user, faceImageBuffer);
  const buffer = canvas.toBuffer('image/png');

  const storagePath = `medals/${user.id}/${tokenId}.png`;

  const { error: uploadError } = await supabase.storage
    .from(MEDAL_BUCKET)
    .upload(storagePath, buffer, { contentType: 'image/png', upsert: false });

  if (uploadError) throw uploadError;

  const { data: urlData } = supabase.storage.from(MEDAL_BUCKET).getPublicUrl(storagePath);

  return { medal_image_url: urlData.publicUrl, metadata };
}
