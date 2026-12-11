import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function drawTrefoil2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  fill: string
) {
  const innerR = outerR * 0.31;
  const coreR = outerR * 0.2;
  ctx.save();
  ctx.fillStyle = fill;

  ctx.beginPath();
  ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
  ctx.fill();

  const blades: [number, number][] = [
    [-Math.PI / 3, 0],
    [-Math.PI, (-2 * Math.PI) / 3],
    [Math.PI / 3, (2 * Math.PI) / 3],
  ];

  for (const [start, end] of blades) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, start, end, false);
    ctx.arc(cx, cy, innerR, end, start, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Clean industrial epoxy concrete base
  ctx.fillStyle = '#252e3a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tile panels
  ctx.strokeStyle = '#1b222c';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle brushed aggregate speckle
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 31) % 512;
    const alpha = (i % 5) * 0.015 + 0.015;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Recessed floor drain / anchor bolts at tile intersections
  ctx.fillStyle = '#364252';
  for (let y = 64; y < 512; y += 128) {
    for (let x = 64; x < 512; x += 128) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 12, 12);
}

export function createWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#2b3544';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal concrete formwork bands
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = y % 128 === 0 ? '#2f3a4a' : '#283240';
    ctx.fillRect(0, y, 512, 62);
    ctx.fillStyle = '#1b222d';
    ctx.fillRect(0, y + 62, 512, 2);
  }

  // Vertical expansion seam
  ctx.fillStyle = '#1a212c';
  ctx.fillRect(254, 0, 4, 512);

  // Safety yellow-magenta mid-wall band
  ctx.fillStyle = '#ffe100';
  ctx.fillRect(0, 392, 512, 22);
  ctx.fillStyle = '#c8008f';
  ctx.fillRect(0, 414, 512, 12);

  // Form tie holes
  ctx.fillStyle = '#161c24';
  for (let y = 32; y < 380; y += 64) {
    for (let x = 48; x < 512; x += 128) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 10, 1);
}

export function createHazardStripeTexture(
  maxAnisotropy: number,
  colorA = '#FFE100',
  colorB = '#C8008F',
  repeatX = 12
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = colorB;
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 32, 64);
    ctx.lineTo(x + 64, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, 1);
}

export function createTrefoilSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Magenta radiation background with crisp yellow border and trefoil
  ctx.fillStyle = '#C8008F';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#FFE100';
  ctx.lineWidth = 18;
  ctx.strokeRect(20, 20, 472, 472);

  drawTrefoil2D(ctx, 256, 232, 155, '#FFE100');

  ctx.fillStyle = '#FFE100';
  ctx.font = 'bold 46px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RADIATION AREA', 256, 452);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createGeigerDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Off-white instrument face
  ctx.fillStyle = '#f3f1e3';
  ctx.fillRect(0, 0, 256, 256);

  // Outer bezel shadow
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Scale arc
  const cx = 128;
  const cy = 195;
  const r = 118;

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.18, Math.PI * 1.65);
  ctx.stroke();

  // Critical red zone arc
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.65, Math.PI * 1.82);
  ctx.stroke();

  // Tick marks
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * (1.18 + (i / 10) * 0.64);
    const inner = i % 2 === 0 ? r - 18 : r - 11;
    ctx.strokeStyle = i >= 8 ? '#dc2626' : '#111827';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * (r + 4), cy + Math.sin(angle) * (r + 4));
    ctx.stroke();
  }

  // Instrument markings
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CPM ×100', 128, 145);

  // Trefoil micro emblem
  drawTrefoil2D(ctx, 128, 184, 22, '#c8008f');

  // Needle
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 38, cy - 102);
  ctx.stroke();

  // Pivot cap
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createSuitPatchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#C8008F';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#FFE100';
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, 236, 236);
  drawTrefoil2D(ctx, 128, 128, 90, '#FFE100');
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createRamLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Classic yellow poly bag printed magenta radiation label
  ctx.fillStyle = '#fde047';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#c8008f';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);

  drawTrefoil2D(ctx, 128, 108, 66, '#c8008f');

  ctx.fillStyle = '#c8008f';
  ctx.font = 'bold 46px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RAM', 128, 224);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createVisorCrackTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Impact center & spiderweb fractures across visor
  const ox = 152;
  const oy = 112;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 2.6;

  const rays: [number, number][][] = [
    [[ox, oy], [225, 42], [248, 26]],
    [[ox, oy], [218, 142], [248, 178]],
    [[ox, oy], [122, 198], [94, 242]],
    [[ox, oy], [64, 134], [18, 152]],
    [[ox, oy], [98, 56], [56, 18]],
    [[ox, oy], [164, 38], [180, 10]],
    [[118, 150], [162, 168], [198, 136]],
    [[112, 82], [156, 68], [192, 84]],
  ];

  for (const path of rays) {
    ctx.beginPath();
    ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(path[i][0], path[i][1]);
    }
    ctx.stroke();
  }

  // Dark fracture stress core
  ctx.fillStyle = 'rgba(20, 25, 32, 0.55)';
  ctx.beginPath();
  ctx.arc(ox, oy, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

