/**
 * Synthetic architectural scene + paired depth-map generator for Hito 1 testing.
 * Generates high-contrast, Dubois-safe industrial horror scenes and matching
 * 8-bit grayscale depth maps (0 = far background, 128 = screen plane, 255 = foreground)
 * so red-cyan 3D glasses can be calibrated and verified before Google Flow assets arrive.
 */

export interface TextureSourcePair {
  color: HTMLCanvasElement | HTMLImageElement;
  depth: HTMLCanvasElement | HTMLImageElement;
  width: number;
  height: number;
}

const pairCache = new Map<string, TextureSourcePair>();

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [c, ctx];
}

function depthGray(d01: number): string {
  const v = Math.round(Math.max(0, Math.min(1, d01)) * 255);
  return `rgb(${v},${v},${v})`;
}

/** Add subtle industrial metal grain without bright saturation */
function addSurfaceGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.045) {
  ctx.save();
  for (let i = 0; i < 1600; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
    const px = Math.abs(x) * w;
    const py = Math.abs(y) * h;
    const bright = i % 2 === 0 ? 210 : 18;
    ctx.fillStyle = `rgba(${bright},${bright},${bright},${alpha})`;
    ctx.fillRect(px, py, 2 + (i % 4), 1 + (i % 3));
  }
  ctx.restore();
}

/**
 * Calibration card: Floating high-relief steel gear with deep recessed vault behind it.
 * Ideal for verifying Left=Red / Right=Cyan orientation in 5 seconds.
 */
function buildCalibrationGear(): TextureSourcePair {
  const w = 1280;
  const h = 720;
  const [cCanvas, c] = createCanvas(w, h);
  const [dCanvas, d] = createCanvas(w, h);

  // 1. Deep recessed steel chamber (depth 0.08..0.22)
  const bgGrad = c.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.65);
  bgGrad.addColorStop(0, '#2a3036');
  bgGrad.addColorStop(0.55, '#171b1f');
  bgGrad.addColorStop(1, '#0b0d0f');
  c.fillStyle = bgGrad;
  c.fillRect(0, 0, w, h);

  const dGrad = d.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.65);
  dGrad.addColorStop(0, depthGray(0.10));
  dGrad.addColorStop(0.7, depthGray(0.24));
  dGrad.addColorStop(1, depthGray(0.38));
  d.fillStyle = dGrad;
  d.fillRect(0, 0, w, h);

  // Perspective recessed grid ribs
  c.strokeStyle = 'rgba(140, 150, 160, 0.24)';
  c.lineWidth = 2;
  d.strokeStyle = depthGray(0.22);
  d.lineWidth = 4;
  for (let i = 1; i <= 4; i++) {
    const padX = i * 95;
    const padY = i * 54;
    c.strokeRect(padX, padY, w - padX * 2, h - padY * 2);
    d.strokeStyle = depthGray(0.36 - i * 0.06);
    d.strokeRect(padX, padY, w - padX * 2, h - padY * 2);
  }

  // Diagonal depth spokes
  c.strokeStyle = 'rgba(140, 150, 160, 0.16)';
  c.beginPath();
  c.moveTo(0, 0); c.lineTo(w, h);
  c.moveTo(w, 0); c.lineTo(0, h);
  c.stroke();

  // 2. Screen-plane convergence frame (depth = 0.48 -> near-zero disparity)
  c.strokeStyle = '#8c96a0';
  c.lineWidth = 4;
  c.strokeRect(110, 74, w - 220, h - 148);
  d.strokeStyle = depthGray(0.48);
  d.lineWidth = 10;
  d.strokeRect(110, 74, w - 220, h - 148);

  // Screen-plane calibration labels
  c.fillStyle = '#c9d1d9';
  c.font = '600 22px monospace';
  c.textAlign = 'center';
  c.fillText('DEPTH PLANE 0.0 // SCREEN FRAME', w * 0.5, 112);
  c.fillStyle = '#8c96a0';
  c.font = '500 18px monospace';
  c.fillText('GEAR SHOULD FLOAT IN FRONT OF THIS FRAME', w * 0.5, h - 94);

  // Mark label strips at screen-plane depth so text stays sharp
  d.fillStyle = depthGray(0.48);
  d.fillRect(w * 0.25, 84, w * 0.5, 42);
  d.fillRect(w * 0.22, h - 122, w * 0.56, 42);

  // 3. Mid-depth mounting collar (depth 0.64)
  const cx = w * 0.5;
  const cy = h * 0.5;
  c.beginPath();
  c.arc(cx, cy, 205, 0, Math.PI * 2);
  c.fillStyle = '#333a42';
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = '#6f7984';
  c.stroke();

  d.beginPath();
  d.arc(cx, cy, 205, 0, Math.PI * 2);
  d.fillStyle = depthGray(0.64);
  d.fill();

  // 4. High-relief floating gear protruding OUT of screen (depth 0.88)
  const drawGear = (
    ctx: CanvasRenderingContext2D,
    teeth: number,
    outerR: number,
    innerR: number,
    holeR: number,
    fillStyle: string | CanvasGradient,
    strokeStyle?: string
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.48;
      const a3 = a0 + step * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    if (strokeStyle) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();
    }
    // Inner cutout
    ctx.beginPath();
    ctx.arc(0, 0, holeR, 0, Math.PI * 2);
    ctx.fillStyle = '#15191d';
    ctx.fill();
    ctx.restore();
  };

  const gearGrad = c.createLinearGradient(cx - 170, cy - 170, cx + 170, cy + 170);
  gearGrad.addColorStop(0, '#d8ddd8');
  gearGrad.addColorStop(0.5, '#9ea7b0');
  gearGrad.addColorStop(1, '#5d6670');
  drawGear(c, 12, 178, 144, 52, gearGrad, '#e2ddd2');

  // Depth for gear: smooth bevel toward center (0.86 -> 0.94)
  const gearDepthGrad = d.createRadialGradient(cx, cy, 40, cx, cy, 185);
  gearDepthGrad.addColorStop(0, depthGray(0.95));
  gearDepthGrad.addColorStop(0.8, depthGray(0.88));
  gearDepthGrad.addColorStop(1, depthGray(0.84));
  drawGear(d, 12, 178, 144, 52, gearDepthGrad);
  // Make inner cutout deep again
  d.beginPath();
  d.arc(cx, cy, 52, 0, Math.PI * 2);
  d.fillStyle = depthGray(0.22);
  d.fill();

  // 4 circular cutouts around gear body
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const hx = cx + Math.cos(a) * 98;
    const hy = cy + Math.sin(a) * 98;
    c.beginPath();
    c.arc(hx, hy, 22, 0, Math.PI * 2);
    c.fillStyle = '#1b2025';
    c.fill();
    c.strokeStyle = '#c9d1d9';
    c.lineWidth = 2.5;
    c.stroke();

    d.beginPath();
    d.arc(hx, hy, 22, 0, Math.PI * 2);
    d.fillStyle = depthGray(0.32);
    d.fill();
  }

  // Center protruding hex cap (depth = 0.99 -> strongest pop-out!)
  c.beginPath();
  c.arc(cx, cy, 32, 0, Math.PI * 2);
  c.fillStyle = '#e2ddd2';
  c.fill();
  c.strokeStyle = '#262b31';
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = '#14171b';
  c.font = '700 18px monospace';
  c.fillText('3D', cx, cy + 6);

  d.beginPath();
  d.arc(cx, cy, 34, 0, Math.PI * 2);
  d.fillStyle = depthGray(0.99);
  d.fill();

  addSurfaceGrain(c, w, h, 0.035);
  return { color: cCanvas, depth: dCanvas, width: w, height: h };
}

/**
 * Lobby Key Art (16:9): Moody underground industrial corridor with strong 1-point depth.
 */
function buildLobbyKeyart(): TextureSourcePair {
  const w = 1600;
  const h = 900;
  const [cCanvas, c] = createCanvas(w, h);
  const [dCanvas, d] = createCanvas(w, h);

  const vx = w * 0.52;
  const vy = h * 0.47;

  // Base darkness + smooth radial corridor depth (far at vanishing point, near at edges)
  c.fillStyle = '#14181c';
  c.fillRect(0, 0, w, h);

  const depthRad = d.createRadialGradient(vx, vy, 55, vx, vy, w * 0.72);
  depthRad.addColorStop(0, depthGray(0.06));
  depthRad.addColorStop(0.35, depthGray(0.30));
  depthRad.addColorStop(0.75, depthGray(0.68));
  depthRad.addColorStop(1, depthGray(0.94));
  d.fillStyle = depthRad;
  d.fillRect(0, 0, w, h);

  // Corridor structural ribs in perspective (8 receding arches)
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const scale = 0.16 + t * 0.88;
    const rw = w * scale;
    const rh = h * scale;
    const rx = vx - rw * 0.5;
    const ry = vy - rh * 0.5;
    const shade = Math.round(28 + t * 54);
    c.strokeStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
    c.lineWidth = 4 + t * 22;
    c.strokeRect(rx, ry, rw, rh);

    d.strokeStyle = depthGray(0.14 + t * 0.78);
    d.lineWidth = 8 + t * 26;
    d.strokeRect(rx, ry, rw, rh);
  }

  // Floor grating perspective lines
  c.strokeStyle = 'rgba(180, 188, 194, 0.22)';
  c.lineWidth = 2;
  for (let i = -6; i <= 6; i++) {
    c.beginPath();
    c.moveTo(vx + i * 24, vy + 72);
    c.lineTo(vx + i * 190, h);
    c.stroke();
  }

  // Distant sealed blast door at vanishing point
  const dw = 240;
  const dh = 230;
  c.fillStyle = '#252b31';
  c.fillRect(vx - dw / 2, vy - dh / 2, dw, dh);
  c.strokeStyle = '#9aa4ad';
  c.lineWidth = 5;
  c.strokeRect(vx - dw / 2, vy - dh / 2, dw, dh);
  c.beginPath();
  c.arc(vx, vy, 58, 0, Math.PI * 2);
  c.strokeStyle = '#cfc6b4';
  c.lineWidth = 6;
  c.stroke();

  // Status stencil on far door
  c.fillStyle = '#d8c89e';
  c.font = '700 20px monospace';
  c.textAlign = 'center';
  c.fillText('SECTOR B4 // LOCKED', vx, vy - dh / 2 - 16);

  // Foreground hanging industrial conduits (depth 0.90 -> strong 3D pop-out)
  c.strokeStyle = '#485058';
  c.lineWidth = 14;
  d.strokeStyle = depthGray(0.91);
  d.lineWidth = 18;
  const drawCable = (x0: number, y0: number, cx1: number, cy1: number, x1: number, y1: number) => {
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx1, cy1, x1, y1); c.stroke();
    d.beginPath(); d.moveTo(x0, y0); d.quadraticCurveTo(cx1, cy1, x1, y1); d.stroke();
  };
  drawCable(0, 80, 260, 260, 480, 0);
  drawCable(w, 120, w - 240, 290, w - 460, 0);

  // Foreground left & right concrete support pillars (depth 0.92)
  c.fillStyle = '#1b2025';
  c.fillRect(0, 0, 115, h);
  c.fillRect(w - 115, 0, 115, h);
  c.strokeStyle = '#6c757e';
  c.lineWidth = 3;
  c.strokeRect(112, 0, 4, h);
  c.strokeRect(w - 116, 0, 4, h);

  d.fillStyle = depthGray(0.92);
  d.fillRect(0, 0, 116, h);
  d.fillRect(w - 116, 0, 116, h);

  addSurfaceGrain(c, w, h, 0.045);
  return { color: cCanvas, depth: dCanvas, width: w, height: h };
}

/**
 * Panoramic 21:9 Primary Airlock (Room 1) architectural placeholder with real depth layering.
 */
function buildPanoramicRoom(roomKey: string): TextureSourcePair {
  const w = 2560;
  const h = 1080;
  const [cCanvas, c] = createCanvas(w, h);
  const [dCanvas, d] = createCanvas(w, h);

  // 1. Wall & ceiling/floor architecture
  const wallGrad = c.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, '#161a1e');
  wallGrad.addColorStop(0.22, '#242a30');
  wallGrad.addColorStop(0.76, '#1f252b');
  wallGrad.addColorStop(0.78, '#14171a');
  wallGrad.addColorStop(1, '#262c32');
  c.fillStyle = wallGrad;
  c.fillRect(0, 0, w, h);

  // Continuous room depth: ceiling & floor come closer toward screen edges, back wall sits at 0.28
  const floorDepth = d.createLinearGradient(0, 0, 0, h);
  floorDepth.addColorStop(0, depthGray(0.76));
  floorDepth.addColorStop(0.20, depthGray(0.32));
  floorDepth.addColorStop(0.76, depthGray(0.32));
  floorDepth.addColorStop(1, depthGray(0.84));
  d.fillStyle = floorDepth;
  d.fillRect(0, 0, w, h);

  // Horizontal wall panel seams & industrial wainscoting
  c.strokeStyle = 'rgba(130, 140, 150, 0.25)';
  c.lineWidth = 3;
  for (let x = 0; x < w; x += 256) {
    c.beginPath();
    c.moveTo(x, 190);
    c.lineTo(x, 825);
    c.stroke();
  }
  c.fillStyle = '#1b2025';
  c.fillRect(0, 770, w, 60);
  c.strokeStyle = '#5c646d';
  c.strokeRect(0, 770, w, 60);

  // Overhead ventilation ductwork (depth 0.68)
  c.fillStyle = '#323940';
  c.fillRect(0, 82, w, 68);
  c.strokeStyle = '#7b8590';
  c.lineWidth = 4;
  c.strokeRect(0, 82, w, 68);
  d.fillStyle = depthGray(0.68);
  d.fillRect(0, 82, w, 72);

  // Floor metal grate lines
  c.strokeStyle = 'rgba(170, 178, 185, 0.24)';
  c.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const gx = (i / 23) * w;
    c.beginPath();
    c.moveTo(gx, 830);
    c.lineTo((gx - w * 0.5) * 1.38 + w * 0.5, h);
    c.stroke();
  }

  // 2. Left Bulkhead Door (to Generator Bay) -> x: 0.05..0.18
  const drawSideDoor = (x: number, label: string, sub: string) => {
    const dw = 320;
    const dh = 570;
    const y = 250;
    // Frame (depth 0.50)
    c.fillStyle = '#2d343b';
    c.fillRect(x - 22, y - 22, dw + 44, dh + 22);
    c.strokeStyle = '#8c96a0';
    c.lineWidth = 4;
    c.strokeRect(x - 22, y - 22, dw + 44, dh + 22);
    d.fillStyle = depthGray(0.50);
    d.fillRect(x - 22, y - 22, dw + 44, dh + 22);

    // Recessed door leaf (depth 0.24)
    c.fillStyle = '#1d2228';
    c.fillRect(x, y, dw, dh);
    c.strokeStyle = '#5c646d';
    c.lineWidth = 3;
    c.strokeRect(x + 18, y + 18, dw - 36, dh - 36);
    d.fillStyle = depthGray(0.24);
    d.fillRect(x, y, dw, dh);

    // Door wheel handle (depth 0.58)
    c.beginPath();
    c.arc(x + dw - 62, y + dh * 0.52, 28, 0, Math.PI * 2);
    c.strokeStyle = '#c9d1d9';
    c.lineWidth = 6;
    c.stroke();
    d.beginPath();
    d.arc(x + dw - 62, y + dh * 0.52, 32, 0, Math.PI * 2);
    d.fillStyle = depthGray(0.60);
    d.fill();

    // Signplate
    c.fillStyle = '#cfc6b4';
    c.fillRect(x + 36, y + 54, dw - 72, 54);
    c.fillStyle = '#14171b';
    c.font = '700 24px monospace';
    c.textAlign = 'center';
    c.fillText(label, x + dw / 2, y + 84);
    c.font = '600 13px monospace';
    c.fillText(sub, x + dw / 2, y + 101);
  };

  drawSideDoor(135, 'GEN BAY', 'SECTOR B4-02');
  drawSideDoor(w - 455, 'WORKSHOP', 'SECTOR B4-03');

  // 3. Open metal locker with field note sticking out -> x: ~0.23..0.31
  const lx = 570;
  const ly = 330;
  c.fillStyle = '#2d333a';
  c.fillRect(lx, ly, 210, 490);
  c.strokeStyle = '#7e8892';
  c.lineWidth = 4;
  c.strokeRect(lx, ly, 210, 490);
  // Dark interior cavity
  c.fillStyle = '#0e1114';
  c.fillRect(lx + 18, ly + 24, 130, 442);
  // Slightly ajar locker door (protruding depth 0.62)
  c.fillStyle = '#3c444d';
  c.beginPath();
  c.moveTo(lx + 148, ly + 20);
  c.lineTo(lx + 230, ly + 42);
  c.lineTo(lx + 230, ly + 478);
  c.lineTo(lx + 148, ly + 468);
  c.closePath();
  c.fill();
  c.strokeStyle = '#a0aab4';
  c.stroke();

  d.fillStyle = depthGray(0.46);
  d.fillRect(lx, ly, 210, 490);
  d.fillStyle = depthGray(0.24);
  d.fillRect(lx + 18, ly + 24, 130, 442);
  d.fillStyle = depthGray(0.66);
  d.fillRect(lx + 146, ly + 22, 86, 456);

  // Bone-white torn field note tucked on locker shelf (depth 0.56)
  c.save();
  c.translate(lx + 86, ly + 230);
  c.rotate(-0.14);
  c.fillStyle = '#dfd8c8';
  c.fillRect(-38, -50, 76, 100);
  c.fillStyle = '#333';
  c.fillRect(-26, -30, 52, 5);
  c.fillRect(-26, -15, 42, 4);
  c.fillRect(-26, 2, 48, 4);
  c.restore();
  d.fillStyle = depthGray(0.58);
  d.fillRect(lx + 42, ly + 175, 92, 110);

  // 4. Center Monumental Blast Door & Counterweight Lock -> x: 0.37..0.63
  const cx = w * 0.5;
  const doorW = 680;
  const doorH = 630;
  const doorX = cx - doorW / 2;
  const doorY = 200;

  // Heavy outer concrete/steel collar (depth 0.56)
  c.fillStyle = '#363d45';
  c.fillRect(doorX - 48, doorY - 40, doorW + 96, doorH + 40);
  c.strokeStyle = '#9ea8b2';
  c.lineWidth = 6;
  c.strokeRect(doorX - 48, doorY - 40, doorW + 96, doorH + 40);
  d.fillStyle = depthGray(0.56);
  d.fillRect(doorX - 48, doorY - 40, doorW + 96, doorH + 40);

  // Recessed Blast Door Steel Plate (depth 0.22)
  c.fillStyle = '#20262c';
  c.fillRect(doorX, doorY, doorW, doorH);
  c.strokeStyle = '#6c7680';
  c.lineWidth = 4;
  c.strokeRect(doorX + 16, doorY + 16, doorW - 32, doorH - 32);
  d.fillStyle = depthGray(0.22);
  d.fillRect(doorX, doorY, doorW, doorH);

  // Circular airlock bulkhead ring
  c.beginPath();
  c.arc(cx, doorY + doorH * 0.53, 230, 0, Math.PI * 2);
  c.strokeStyle = '#8b95a0';
  c.lineWidth = 18;
  c.stroke();
  d.beginPath();
  d.arc(cx, doorY + doorH * 0.53, 230, 0, Math.PI * 2);
  d.strokeStyle = depthGray(0.42);
  d.lineWidth = 26;
  d.stroke();

  // Central Counterweight Balance Mechanism Silhouette (depth 0.44)
  c.fillStyle = '#15191d';
  c.fillRect(cx - 190, doorY + 230, 380, 190);
  c.strokeStyle = '#c9d1d9';
  c.lineWidth = 4;
  c.strokeRect(cx - 190, doorY + 230, 380, 190);
  // Fulcrum triangle + tilted balance beam
  c.beginPath();
  c.moveTo(cx, doorY + 325);
  c.lineTo(cx - 28, doorY + 382);
  c.lineTo(cx + 28, doorY + 382);
  c.closePath();
  c.fillStyle = '#8c96a0';
  c.fill();
  c.save();
  c.translate(cx, doorY + 325);
  c.rotate(-0.14);
  c.fillStyle = '#d8d3c8';
  c.fillRect(-145, -9, 290, 18);
  // Left locked weight
  c.fillStyle = '#9e8268';
  c.fillRect(-118, 10, 44, 52);
  c.restore();

  d.fillStyle = depthGray(0.46);
  d.fillRect(cx - 190, doorY + 230, 380, 190);

  // 3 Overhead Status Pilot Bulbs (depth 0.62)
  for (let i = -1; i <= 1; i++) {
    const bx = cx + i * 84;
    const by = doorY - 4;
    c.beginPath();
    c.arc(bx, by, 22, 0, Math.PI * 2);
    c.fillStyle = '#2b3036';
    c.fill();
    c.strokeStyle = '#c9d1d9';
    c.lineWidth = 4;
    c.stroke();
    c.beginPath();
    c.arc(bx, by, 10, 0, Math.PI * 2);
    c.fillStyle = '#525b63';
    c.fill();

    d.beginPath();
    d.arc(bx, by, 26, 0, Math.PI * 2);
    d.fillStyle = depthGray(0.64);
    d.fill();
  }

  // Room title stencil above door
  c.fillStyle = '#d8c89e';
  c.font = '700 28px monospace';
  c.textAlign = 'center';
  const banner =
    roomKey === 'room2_genbay'
      ? 'GENERATOR BAY // B4-02'
      : roomKey === 'room3_workshop'
        ? 'FUSE WORKSHOP // B4-03'
        : roomKey === 'room4_office'
          ? 'ENGINEER ARCHIVE // B4-04'
          : 'PRIMARY AIRLOCK // EXIT B4-01';
  c.fillText(banner, cx, doorY + 62);

  // 5. Right Steam Pipes & Foreground Valve Wheel (depth 0.78..0.88 -> pops OUT in 3D!)
  const px = 1790;
  for (let p = 0; p < 3; p++) {
    const xPipe = px + p * 54;
    const pGrad = c.createLinearGradient(xPipe, 0, xPipe + 30, 0);
    pGrad.addColorStop(0, '#3a424a');
    pGrad.addColorStop(0.45, '#9ea8b2');
    pGrad.addColorStop(1, '#262b31');
    c.fillStyle = pGrad;
    c.fillRect(xPipe, 145, 30, 690);

    d.fillStyle = depthGray(0.76 + p * 0.04);
    d.fillRect(xPipe, 145, 34, 690);
  }
  // Valve wheel protruding at depth 0.89
  c.beginPath();
  c.arc(px + 68, 520, 64, 0, Math.PI * 2);
  c.strokeStyle = '#d5cec0';
  c.lineWidth = 14;
  c.stroke();
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 4;
    c.beginPath();
    c.moveTo(px + 68 - Math.cos(a) * 60, 520 - Math.sin(a) * 60);
    c.lineTo(px + 68 + Math.cos(a) * 60, 520 + Math.sin(a) * 60);
    c.lineWidth = 8;
    c.stroke();
  }
  d.beginPath();
  d.arc(px + 68, 520, 70, 0, Math.PI * 2);
  d.fillStyle = depthGray(0.90);
  d.fill();

  // Foreground structural framing columns at extreme left/right (depth 0.94)
  c.fillStyle = '#181d22';
  c.fillRect(0, 0, 74, h);
  c.fillRect(w - 74, 0, 74, h);
  c.strokeStyle = '#6c757e';
  c.lineWidth = 3;
  c.strokeRect(72, 0, 3, h);
  c.strokeRect(w - 75, 0, 3, h);
  d.fillStyle = depthGray(0.94);
  d.fillRect(0, 0, 76, h);
  d.fillRect(w - 76, 0, 76, h);

  addSurfaceGrain(c, w, h, 0.04);
  return { color: cCanvas, depth: dCanvas, width: w, height: h };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error(`Failed to load texture: ${src} (${String(e)})`));
    img.src = src;
  });
}

const inflightCache = new Map<string, Promise<TextureSourcePair>>();

/**
 * Loads either a procedural placeholder scene pair or real Google Flow .webp + _depth.webp assets.
 */
export function loadSceneTexturePair(
  rgbSource: string,
  depthSource: string
): Promise<TextureSourcePair> {
  const cacheKey = `${rgbSource}|${depthSource}`;
  const cached = pairCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const inflight = inflightCache.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    let pair: TextureSourcePair;
    if (rgbSource.startsWith('procedural:')) {
      const key = rgbSource.slice('procedural:'.length);
      if (key === 'calibration_gear') {
        pair = buildCalibrationGear();
      } else if (key === 'lobby_keyart') {
        pair = buildLobbyKeyart();
      } else {
        pair = buildPanoramicRoom(key);
      }
    } else {
      const [color, depth] = await Promise.all([loadImage(rgbSource), loadImage(depthSource)]);
      pair = {
        color,
        depth,
        width: color.naturalWidth || color.width,
        height: color.naturalHeight || color.height,
      };
    }

    pairCache.set(cacheKey, pair);
    inflightCache.delete(cacheKey);
    return pair;
  })();

  inflightCache.set(cacheKey, task);
  return task;
}

/** Silently preloads adjacent room/closeup texture pairs in background */
export function preloadSceneTexturePair(rgbSource: string, depthSource: string): void {
  void loadSceneTexturePair(rgbSource, depthSource).catch(() => {
    // Non-fatal background preload
  });
}
