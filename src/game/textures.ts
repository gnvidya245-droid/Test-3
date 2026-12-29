import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export interface MaterialTextures {
  concrete: THREE.CanvasTexture;
  cityWindow: THREE.CanvasTexture;
  cityWindowNight: THREE.CanvasTexture;
  metalCorrugated: THREE.CanvasTexture;
  runway: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  camoCrate: THREE.CanvasTexture;
  sandbag: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): MaterialTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // Concrete / bunker wall
  const [c1, x1] = makeCanvas(256, 256);
  x1.fillStyle = '#8b9094';
  x1.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const shade = 115 + Math.floor(Math.random() * 55);
    x1.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    x1.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  x1.strokeStyle = 'rgba(40,44,48,0.28)';
  x1.lineWidth = 2;
  for (let y = 64; y < 256; y += 64) {
    x1.beginPath();
    x1.moveTo(0, y);
    x1.lineTo(256, y);
    x1.stroke();
  }
  const concrete = finalizeTexture(c1, 2, 2, aniso);

  // Modern city facade with windows (day)
  const [c2, x2] = makeCanvas(256, 256);
  x2.fillStyle = '#b4bdc6';
  x2.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      const wx = c * 64 + 10;
      const wy = r * 42 + 7;
      x2.fillStyle = (r + c) % 3 === 0 ? '#4d6f89' : '#324a5e';
      x2.fillRect(wx, wy, 44, 28);
      x2.fillStyle = 'rgba(186,230,253,0.22)';
      x2.fillRect(wx, wy, 18, 28);
      x2.strokeStyle = '#64748b';
      x2.lineWidth = 2;
      x2.strokeRect(wx, wy, 44, 28);
    }
  }
  const cityWindow = finalizeTexture(c2, 1, 2, aniso);

  // Emissive window mask for night mode
  const [c2n, x2n] = makeCanvas(256, 256);
  x2n.fillStyle = '#000000';
  x2n.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r * 7 + c * 3) % 3 !== 0) {
        const wx = c * 64 + 12;
        const wy = r * 42 + 9;
        x2n.fillStyle = (r + c) % 2 === 0 ? '#ffd285' : '#8ecae6';
        x2n.fillRect(wx, wy, 40, 24);
      }
    }
  }
  const cityWindowNight = finalizeTexture(c2n, 1, 2, aniso);

  // Corrugated factory metal
  const [c3, x3] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 16) {
    const grad = x3.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#515a63');
    grad.addColorStop(0.4, '#6e7780');
    grad.addColorStop(1, '#3d444b');
    x3.fillStyle = grad;
    x3.fillRect(x, 0, 16, 256);
  }
  // Rust streaks
  for (let i = 0; i < 45; i++) {
    x3.fillStyle = 'rgba(128, 66, 36, 0.24)';
    x3.fillRect(Math.random() * 256, Math.random() * 200, 6 + Math.random() * 14, 24 + Math.random() * 55);
  }
  const metalCorrugated = finalizeTexture(c3, 2, 1, aniso);

  // Airport runway stripes
  const [c4, x4] = makeCanvas(256, 512);
  x4.fillStyle = '#2d3238';
  x4.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 1600; i++) {
    const s = 38 + Math.floor(Math.random() * 26);
    x4.fillStyle = `rgba(${s},${s},${s},0.35)`;
    x4.fillRect(Math.random() * 256, Math.random() * 512, 3, 3);
  }
  x4.fillStyle = '#e2e8f0';
  x4.fillRect(10, 0, 8, 512);
  x4.fillRect(238, 0, 8, 512);
  for (let y = 24; y < 512; y += 96) {
    x4.fillRect(122, y, 12, 52);
  }
  const runway = finalizeTexture(c4, 1, 5, aniso);

  // Asphalt road
  const [c5, x5] = makeCanvas(256, 256);
  x5.fillStyle = '#363a40';
  x5.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const s = 42 + Math.floor(Math.random() * 32);
    x5.fillStyle = `rgba(${s},${s},${s},0.3)`;
    x5.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  x5.fillStyle = '#f5a623';
  for (let y = 16; y < 256; y += 64) {
    x5.fillRect(124, y, 8, 34);
  }
  const asphalt = finalizeTexture(c5, 1, 4, aniso);

  // Village plaster / brick
  const [c6, x6] = makeCanvas(256, 256);
  x6.fillStyle = '#c9bca6';
  x6.fillRect(0, 0, 256, 256);
  x6.fillStyle = 'rgba(130, 110, 85, 0.25)';
  for (let r = 0; r < 16; r++) {
    const offset = r % 2 === 0 ? 0 : 16;
    for (let c = -1; c < 9; c++) {
      x6.strokeStyle = 'rgba(92, 78, 60, 0.25)';
      x6.strokeRect(c * 32 + offset, r * 16, 32, 16);
    }
  }
  const brick = finalizeTexture(c6, 2, 1, aniso);

  // Wood plank
  const [c7, x7] = makeCanvas(256, 256);
  x7.fillStyle = '#755032';
  x7.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    x7.fillStyle = y % 64 === 0 ? '#69462a' : '#805737';
    x7.fillRect(0, y, 256, 30);
    x7.fillStyle = '#3b2514';
    x7.fillRect(0, y + 30, 256, 2);
  }
  const wood = finalizeTexture(c7, 2, 2, aniso);

  // Military crate / supply box
  const [c8, x8] = makeCanvas(128, 128);
  x8.fillStyle = '#3f523d';
  x8.fillRect(0, 0, 128, 128);
  x8.strokeStyle = '#1f2b1e';
  x8.lineWidth = 8;
  x8.strokeRect(4, 4, 120, 120);
  x8.fillStyle = '#f5a623';
  x8.fillRect(24, 56, 80, 16);
  const camoCrate = finalizeTexture(c8, 1, 1, aniso);

  // Sandbag weave
  const [c9, x9] = makeCanvas(128, 128);
  x9.fillStyle = '#9c8b68';
  x9.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 22) {
    x9.fillStyle = y % 44 === 0 ? '#8c7a59' : '#aa9975';
    x9.fillRect(0, y, 128, 20);
    x9.strokeStyle = '#5c4f38';
    x9.strokeRect(0, y, 128, 20);
  }
  const sandbag = finalizeTexture(c9, 1, 1, aniso);

  // Soft radial contact shadow
  const [cs, xs] = makeCanvas(128, 128);
  const grad = xs.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  xs.fillStyle = grad;
  xs.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cs);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    concrete,
    cityWindow,
    cityWindowNight,
    metalCorrugated,
    runway,
    asphalt,
    brick,
    wood,
    camoCrate,
    sandbag,
    contactShadow,
    dispose: () => {
      concrete.dispose();
      cityWindow.dispose();
      cityWindowNight.dispose();
      metalCorrugated.dispose();
      runway.dispose();
      asphalt.dispose();
      brick.dispose();
      wood.dispose();
      camoCrate.dispose();
      sandbag.dispose();
      contactShadow.dispose();
    },
  };
}
