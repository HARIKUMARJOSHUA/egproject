import * as THREE from 'three';

export interface ApparatusMaterials {
  limestone: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  glassBand: THREE.MeshPhysicalMaterial;
  benchBase: THREE.MeshStandardMaterial;
  steelRail: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  anodizedFrame: THREE.MeshStandardMaterial;
  azimuthDial: THREE.MeshStandardMaterial;
  cityDeck: THREE.MeshStandardMaterial;
  opticalGlass: THREE.MeshPhysicalMaterial;
  screenGridOverlay: THREE.MeshBasicMaterial;
  focalGlow: THREE.MeshStandardMaterial;
  cornerMarkerDefault: THREE.MeshStandardMaterial;
  cornerMarkerSelected: THREE.MeshStandardMaterial;
  projectedDotDefault: THREE.MeshBasicMaterial;
  projectedDotHovered: THREE.MeshBasicMaterial;
  projectedDotSelected: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function createProjectionGridTexture(
  screenWidth: number,
  screenHeight: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 1440;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle frosted optical tint
  ctx.fillStyle = 'rgba(14, 30, 48, 0.28)';
  ctx.fillRect(0, 0, w, h);

  const pxPerUnitX = w / screenWidth;
  const pxPerUnitY = h / screenHeight;
  const cx = w / 2;
  const cy = h / 2;

  // Minor grid lines (every 0.5 units)
  ctx.strokeStyle = 'rgba(148, 197, 240, 0.14)';
  ctx.lineWidth = 1;
  const halfUnitsX = Math.floor(screenWidth / 2 / 0.5);
  for (let i = -halfUnitsX; i <= halfUnitsX; i++) {
    const x = cx + i * 0.5 * pxPerUnitX;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  const halfUnitsY = Math.floor(screenHeight / 2 / 0.5);
  for (let j = -halfUnitsY; j <= halfUnitsY; j++) {
    const y = cy - j * 0.5 * pxPerUnitY;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Major unit lines (every 1.0 unit)
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const x = cx + i * pxPerUnitX;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let j = -1; j <= 1; j++) {
    if (j === 0) continue;
    const y = cy - j * pxPerUnitY;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Principal axes (x' and y')
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(w, cy);
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  // Outer perimeter calibration border
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.58)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Tick labels
  ctx.fillStyle = 'rgba(224, 242, 254, 0.86)';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const x = cx + i * pxPerUnitX;
    ctx.fillText(`${i > 0 ? '+' : ''}${i}`, x, cy + 8);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let j = -1; j <= 1; j++) {
    if (j === 0) continue;
    const y = cy - j * pxPerUnitY;
    ctx.fillText(`${j > 0 ? '+' : ''}${j}`, cx + 10, y);
  }

  ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
  ctx.fillText('(0,0)', cx + 10, cy + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.fillText("+x'", w - 18, cy - 16);
  ctx.textAlign = 'left';
  ctx.fillText("+y'", cx + 12, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createAzimuthDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#18202c';
  ctx.fillRect(0, 0, size, size);

  // Concentric brass/steel rings
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, 470, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#b48a46';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 415, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 300, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c - 440, c);
  ctx.lineTo(c + 440, c);
  ctx.moveTo(c, c - 440);
  ctx.lineTo(c, c + 440);
  ctx.stroke();

  // Degree ticks around circumference
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const rOuter = 468;
    const rInner = isMajor ? 428 : isMid ? 442 : 454;

    ctx.strokeStyle = isMajor ? '#e2c27d' : 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(rad) * rInner, c + Math.sin(rad) * rInner);
    ctx.lineTo(c + Math.cos(rad) * rOuter, c + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(c + Math.cos(rad) * 388, c + Math.sin(rad) * 388);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = '#e2c27d';
      ctx.font = '600 22px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCityDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2330';
  ctx.fillRect(0, 0, size, size);

  const step = size / 16;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 16; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle boulevard cross lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createArchitecturalFacadeTexture(
  baseColor: string,
  bandColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  // Architectural floor courses & subtle vertical mullions
  ctx.fillStyle = bandColor;
  for (let y = 16; y < 512; y += 32) {
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  for (let x = 16; x < 256; x += 32) {
    ctx.fillRect(x, 0, 2, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createApparatusMaterials(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  screenWidth: number,
  screenHeight: number,
): ApparatusMaterials {
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const screenTex = createProjectionGridTexture(screenWidth, screenHeight, maxAnisotropy);
  const dialTex = createAzimuthDialTexture(maxAnisotropy);
  const deckTex = createCityDeckTexture(maxAnisotropy);
  const limestoneTex = createArchitecturalFacadeTexture('#e2ded5', 'rgba(100,116,139,0.22)', maxAnisotropy);
  const concreteTex = createArchitecturalFacadeTexture('#9aa7b8', 'rgba(30,41,59,0.2)', maxAnisotropy);

  const limestone = new THREE.MeshStandardMaterial({
    map: limestoneTex,
    roughness: 0.72,
    metalness: 0.06,
  });

  const concrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.82,
    metalness: 0.08,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: 0xb68d4c,
    roughness: 0.28,
    metalness: 0.86,
  });

  const slate = new THREE.MeshStandardMaterial({
    color: 0x263140,
    roughness: 0.58,
    metalness: 0.24,
  });

  const glassBand = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const benchBase = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    roughness: 0.65,
    metalness: 0.32,
  });

  const steelRail = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.92,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd4a656,
    roughness: 0.24,
    metalness: 0.9,
  });

  const anodizedFrame = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.75,
  });

  const azimuthDial = new THREE.MeshStandardMaterial({
    map: dialTex,
    roughness: 0.48,
    metalness: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const cityDeck = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.68,
    metalness: 0.18,
  });

  const opticalGlass = new THREE.MeshPhysicalMaterial({
    color: 0xbfe7ff,
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.76,
    thickness: 0.18,
    ior: 1.52,
    transparent: true,
    opacity: isSoftwareGl ? 0.22 : 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const screenGridOverlay = new THREE.MeshBasicMaterial({
    map: screenTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const focalGlow = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.35,
  });

  const cornerMarkerDefault = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.2,
  });

  const cornerMarkerSelected = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.2,
  });

  const projectedDotDefault = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });

  const projectedDotHovered = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });

  const projectedDotSelected = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
  });

  const allMaterials: THREE.Material[] = [
    limestone,
    concrete,
    bronze,
    slate,
    glassBand,
    benchBase,
    steelRail,
    brass,
    anodizedFrame,
    azimuthDial,
    cityDeck,
    opticalGlass,
    screenGridOverlay,
    focalGlow,
    cornerMarkerDefault,
    cornerMarkerSelected,
    projectedDotDefault,
    projectedDotHovered,
    projectedDotSelected,
  ];

  const allTextures: THREE.Texture[] = [
    screenTex,
    dialTex,
    deckTex,
    limestoneTex,
    concreteTex,
  ];

  return {
    limestone,
    concrete,
    bronze,
    slate,
    glassBand,
    benchBase,
    steelRail,
    brass,
    anodizedFrame,
    azimuthDial,
    cityDeck,
    opticalGlass,
    screenGridOverlay,
    focalGlow,
    cornerMarkerDefault,
    cornerMarkerSelected,
    projectedDotDefault,
    projectedDotHovered,
    projectedDotSelected,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      allTextures.forEach((t) => t.dispose());
    },
  };
}
