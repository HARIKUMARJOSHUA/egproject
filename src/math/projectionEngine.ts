import * as THREE from 'three';

export interface CityCornerDef {
  id: string;
  label: string;
  buildingId: string;
  buildingName: string;
  localPos: [number, number, number];
}

export interface CityEdgeDef {
  fromCornerId: string;
  toCornerId: string;
  buildingId: string;
}

export interface BuildingPartDef {
  type: 'box' | 'pyramid' | 'cylinder';
  size: [number, number, number];
  offset: [number, number, number];
  materialRole: 'limestone' | 'concrete' | 'bronze' | 'slate' | 'glassBand';
}

export interface CityBuildingDef {
  id: string;
  name: string;
  shortCode: string;
  accentHex: string;
  baseCenter: [number, number, number];
  corners: CityCornerDef[];
  edges: CityEdgeDef[];
  parts: BuildingPartDef[];
}

export interface ApparatusConfig {
  screenZ: number;
  screenY: number;
  screenWidth: number;
  screenHeight: number;
  projectionPoint: [number, number, number]; // Vanishing Point / Projection Centre O (strictly behind screen)
}

export const CITY_DECK_TOP_Y = 0.0;
export const BENCH_RAIL_Y = -0.35;
export const MIN_VANISHING_POINT_GAP = 0.95; // Minimum distance O must remain behind screen
export const VANISHING_BOUNDS = {
  minX: -3.1,
  maxX: 3.1,
  minY: 0.35,
  maxY: 3.25,
  maxZ: 5.8,
};

export const DEFAULT_APPARATUS_CONFIG: ApparatusConfig = {
  screenZ: 0.8,
  screenY: 1.55,
  screenWidth: 7.2,
  screenHeight: 3.6,
  projectionPoint: [0, 1.55, 4.4],
};

/**
 * Clamps the vanishing point so it ALWAYS remains strictly behind the projection screen
 * (never crossing through or moving in front of the screen toward the 3D city).
 */
export function clampVanishingPoint(
  point: [number, number, number],
  screenZ: number,
): [number, number, number] {
  const minZ = screenZ + MIN_VANISHING_POINT_GAP;
  return [
    THREE.MathUtils.clamp(point[0], VANISHING_BOUNDS.minX, VANISHING_BOUNDS.maxX),
    THREE.MathUtils.clamp(point[1], VANISHING_BOUNDS.minY, VANISHING_BOUNDS.maxY),
    THREE.MathUtils.clamp(point[2], minZ, VANISHING_BOUNDS.maxZ),
  ];
}

function makeBoxCornersAndEdges(
  buildingId: string,
  buildingName: string,
  prefix: string,
  cx: number,
  yMin: number,
  yMax: number,
  cz: number,
  w: number,
  d: number,
): { corners: CityCornerDef[]; edges: CityEdgeDef[] } {
  const hw = w / 2;
  const hd = d / 2;
  const coords: Array<{ suffix: string; pos: [number, number, number] }> = [
    { suffix: 'B1', pos: [cx - hw, yMin, cz + hd] },
    { suffix: 'B2', pos: [cx + hw, yMin, cz + hd] },
    { suffix: 'B3', pos: [cx + hw, yMin, cz - hd] },
    { suffix: 'B4', pos: [cx - hw, yMin, cz - hd] },
    { suffix: 'T1', pos: [cx - hw, yMax, cz + hd] },
    { suffix: 'T2', pos: [cx + hw, yMax, cz + hd] },
    { suffix: 'T3', pos: [cx + hw, yMax, cz - hd] },
    { suffix: 'T4', pos: [cx - hw, yMax, cz - hd] },
  ];

  const corners: CityCornerDef[] = coords.map((c) => ({
    id: `${buildingId}_${prefix}_${c.suffix}`,
    label: `${prefix}-${c.suffix}`,
    buildingId,
    buildingName,
    localPos: c.pos,
  }));

  const pairIndices: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const edges: CityEdgeDef[] = pairIndices.map(([a, b]) => ({
    fromCornerId: corners[a].id,
    toCornerId: corners[b].id,
    buildingId,
  }));

  return { corners, edges };
}

function buildCityCatalog(): CityBuildingDef[] {
  const y0 = CITY_DECK_TOP_Y;

  // 1. Tower Alpha — Tall central stepped civic tower (z in [-2.55, -1.65])
  const alphaBase = makeBoxCornersAndEdges('alpha', 'Tower Alpha', 'A', 0.55, y0, y0 + 1.85, -2.1, 0.88, 0.88);
  const alphaCrown = makeBoxCornersAndEdges('alpha', 'Tower Alpha', 'AC', 0.55, y0 + 1.85, y0 + 2.75, -2.1, 0.56, 0.56);
  const alpha: CityBuildingDef = {
    id: 'alpha',
    name: 'Tower Alpha',
    shortCode: 'A',
    accentHex: '#38bdf8',
    baseCenter: [0.55, y0, -2.1],
    corners: [...alphaBase.corners, ...alphaCrown.corners.slice(4)],
    edges: [
      ...alphaBase.edges,
      { fromCornerId: 'alpha_AC_T1', toCornerId: 'alpha_AC_T2', buildingId: 'alpha' },
      { fromCornerId: 'alpha_AC_T2', toCornerId: 'alpha_AC_T3', buildingId: 'alpha' },
      { fromCornerId: 'alpha_AC_T3', toCornerId: 'alpha_AC_T4', buildingId: 'alpha' },
      { fromCornerId: 'alpha_AC_T4', toCornerId: 'alpha_AC_T1', buildingId: 'alpha' },
      { fromCornerId: 'alpha_A_T1', toCornerId: 'alpha_AC_T1', buildingId: 'alpha' },
      { fromCornerId: 'alpha_A_T2', toCornerId: 'alpha_AC_T2', buildingId: 'alpha' },
      { fromCornerId: 'alpha_A_T3', toCornerId: 'alpha_AC_T3', buildingId: 'alpha' },
      { fromCornerId: 'alpha_A_T4', toCornerId: 'alpha_AC_T4', buildingId: 'alpha' },
    ],
    parts: [
      { type: 'box', size: [1.02, 0.14, 1.02], offset: [0.55, y0 + 0.07, -2.1], materialRole: 'slate' },
      { type: 'box', size: [0.88, 1.71, 0.88], offset: [0.55, y0 + 0.995, -2.1], materialRole: 'limestone' },
      { type: 'box', size: [0.92, 0.07, 0.92], offset: [0.55, y0 + 1.85, -2.1], materialRole: 'bronze' },
      { type: 'box', size: [0.56, 0.9, 0.56], offset: [0.55, y0 + 2.3, -2.1], materialRole: 'concrete' },
      { type: 'box', size: [0.6, 0.06, 0.6], offset: [0.55, y0 + 2.75, -2.1], materialRole: 'bronze' },
      { type: 'cylinder', size: [0.035, 0.34, 12], offset: [0.55, y0 + 2.94, -2.1], materialRole: 'bronze' },
    ],
  };

  // 2. West Atrium — Screen-facing stepped pavilion (z in [-1.70, -0.80])
  const westBox = makeBoxCornersAndEdges('west', 'West Atrium', 'W', -1.45, y0, y0 + 1.38, -1.25, 1.05, 0.9);
  const west: CityBuildingDef = {
    id: 'west',
    name: 'West Atrium',
    shortCode: 'W',
    accentHex: '#2dd4bf',
    baseCenter: [-1.45, y0, -1.25],
    corners: westBox.corners,
    edges: westBox.edges,
    parts: [
      { type: 'box', size: [1.16, 0.12, 1.0], offset: [-1.45, y0 + 0.06, -1.25], materialRole: 'slate' },
      { type: 'box', size: [1.05, 0.66, 0.9], offset: [-1.45, y0 + 0.45, -1.25], materialRole: 'concrete' },
      { type: 'box', size: [0.99, 0.16, 0.84], offset: [-1.45, y0 + 0.86, -1.25], materialRole: 'glassBand' },
      { type: 'box', size: [1.05, 0.44, 0.9], offset: [-1.45, y0 + 1.16, -1.25], materialRole: 'limestone' },
      { type: 'box', size: [1.1, 0.06, 0.95], offset: [-1.45, y0 + 1.38, -1.25], materialRole: 'bronze' },
    ],
  };

  // 3. East Spire — Campanile with pyramid apex (z in [-1.74, -0.96])
  const eastBox = makeBoxCornersAndEdges('east', 'East Spire', 'E', 1.65, y0, y0 + 1.75, -1.35, 0.78, 0.78);
  const eastApex: CityCornerDef = {
    id: 'east_E_APEX',
    label: 'E-APEX',
    buildingId: 'east',
    buildingName: 'East Spire',
    localPos: [1.65, y0 + 2.65, -1.35],
  };
  const east: CityBuildingDef = {
    id: 'east',
    name: 'East Spire',
    shortCode: 'E',
    accentHex: '#f59e0b',
    baseCenter: [1.65, y0, -1.35],
    corners: [...eastBox.corners, eastApex],
    edges: [
      ...eastBox.edges,
      { fromCornerId: 'east_E_T1', toCornerId: 'east_E_APEX', buildingId: 'east' },
      { fromCornerId: 'east_E_T2', toCornerId: 'east_E_APEX', buildingId: 'east' },
      { fromCornerId: 'east_E_T3', toCornerId: 'east_E_APEX', buildingId: 'east' },
      { fromCornerId: 'east_E_T4', toCornerId: 'east_E_APEX', buildingId: 'east' },
    ],
    parts: [
      { type: 'box', size: [0.9, 0.12, 0.9], offset: [1.65, y0 + 0.06, -1.35], materialRole: 'slate' },
      { type: 'box', size: [0.78, 1.63, 0.78], offset: [1.65, y0 + 0.935, -1.35], materialRole: 'limestone' },
      { type: 'box', size: [0.84, 0.07, 0.84], offset: [1.65, y0 + 1.75, -1.35], materialRole: 'bronze' },
      { type: 'pyramid', size: [0.78, 0.9, 4], offset: [1.65, y0 + 2.2, -1.35], materialRole: 'bronze' },
    ],
  };

  // 4. North Annex — Rear western mid-rise block (z in [-3.28, -2.42])
  const northBox = makeBoxCornersAndEdges('north', 'North Annex', 'N', -1.25, y0, y0 + 2.15, -2.85, 0.95, 0.85);
  const north: CityBuildingDef = {
    id: 'north',
    name: 'North Annex',
    shortCode: 'N',
    accentHex: '#a78bfa',
    baseCenter: [-1.25, y0, -2.85],
    corners: northBox.corners,
    edges: northBox.edges,
    parts: [
      { type: 'box', size: [1.06, 0.12, 0.96], offset: [-1.25, y0 + 0.06, -2.85], materialRole: 'slate' },
      { type: 'box', size: [0.95, 1.14, 0.85], offset: [-1.25, y0 + 0.69, -2.85], materialRole: 'concrete' },
      { type: 'box', size: [0.9, 0.15, 0.8], offset: [-1.25, y0 + 1.335, -2.85], materialRole: 'glassBand' },
      { type: 'box', size: [0.95, 0.74, 0.85], offset: [-1.25, y0 + 1.78, -2.85], materialRole: 'limestone' },
      { type: 'box', size: [0.52, 0.16, 0.46], offset: [-1.25, y0 + 2.23, -2.85], materialRole: 'slate' },
    ],
  };

  // 5. Harbor Hall — Front-center low-rise civic block (z in [-1.50, -0.80])
  const harborBox = makeBoxCornersAndEdges('harbor', 'Harbor Hall', 'H', -0.2, y0, y0 + 0.92, -1.15, 0.76, 0.7);
  const harbor: CityBuildingDef = {
    id: 'harbor',
    name: 'Harbor Hall',
    shortCode: 'H',
    accentHex: '#fb7185',
    baseCenter: [-0.2, y0, -1.15],
    corners: harborBox.corners,
    edges: harborBox.edges,
    parts: [
      { type: 'box', size: [0.88, 0.1, 0.8], offset: [-0.2, y0 + 0.05, -1.15], materialRole: 'slate' },
      { type: 'box', size: [0.76, 0.82, 0.7], offset: [-0.2, y0 + 0.51, -1.15], materialRole: 'concrete' },
      { type: 'box', size: [0.82, 0.06, 0.75], offset: [-0.2, y0 + 0.92, -1.15], materialRole: 'bronze' },
    ],
  };

  return [alpha, west, east, north, harbor];
}

export const CITY_BUILDINGS: CityBuildingDef[] = buildCityCatalog();
export const ALL_CITY_CORNERS: CityCornerDef[] = CITY_BUILDINGS.flatMap((b) => b.corners);
export const ALL_CITY_EDGES: CityEdgeDef[] = CITY_BUILDINGS.flatMap((b) => b.edges);

export interface CornerProjectionResult {
  id: string;
  label: string;
  buildingId: string;
  buildingName: string;
  localPos: [number, number, number];          // Building corner D in apparatus-local space
  worldPos: [number, number, number];          // Building corner D in rotated world space
  opticalCoords: [number, number, number];     // (X, Y, Z) relative to vanishing point O
  rayDirWorld: [number, number, number];       // D_world - O_world
  rayParameterT: number;                       // t = [N · (S - O)] / [N · (D - O)] in (0, 1)
  worldIntersection: [number, number, number]; // P_world = O_world + t(D_world - O_world)
  localIntersection: [number, number, number]; // P_local on projection screen
  projectedX: number;                          // x' on screen from 3D ray-plane intersection
  projectedY: number;                          // y' on screen from 3D ray-plane intersection
  formulaProjectedX: number;                   // x' from pinhole equations
  formulaProjectedY: number;                   // y' from pinhole equations
  agreementDelta: number;                      // max(|x'_ray - x'_formula|, |y'_ray - y'_formula|)
  inBounds: boolean;
  planeResidual: number;                       // |N · (P - S)|
}

export interface ProjectedEdgeResult {
  buildingId: string;
  fromCornerId: string;
  toCornerId: string;
  fromProjected: [number, number];
  toProjected: [number, number];
  fromLocalIntersection: [number, number, number];
  toLocalIntersection: [number, number, number];
  valid: boolean;
}

export interface ApparatusSyncSnapshot {
  rotationDeg: { yaw: number; pitch: number };
  rotationRad: { yaw: number; pitch: number };
  rotationMatrix: number[];
  focalDistance: number;                       // f = z_O - z_S > 0
  principalScreenPoint: [number, number];      // (x_O - x_S, y_O - y_S) where optical axis hits screen
  localProjectionPoint: [number, number, number];
  localScreenCenter: [number, number, number];
  worldProjectionPoint: [number, number, number];
  worldScreenCenter: [number, number, number];
  worldScreenU: [number, number, number];
  worldScreenV: [number, number, number];
  worldScreenNormal: [number, number, number];
  screenWidth: number;
  screenHeight: number;
  corners: CornerProjectionResult[];
  edges: ProjectedEdgeResult[];
  maxPlaneResidual: number;
}

// Reusable scratch objects (zero GC during 60fps updates)
const _mat4 = new THREE.Matrix4();
const _invMat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();

const _worldO = new THREE.Vector3();
const _worldS = new THREE.Vector3();
const _worldU = new THREE.Vector3();
const _worldV = new THREE.Vector3();
const _worldN = new THREE.Vector3();
const _localD = new THREE.Vector3();
const _worldD = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _diffSO = new THREE.Vector3();
const _worldP = new THREE.Vector3();
const _localP = new THREE.Vector3();
const _deltaPS = new THREE.Vector3();

export function computeSynchronizedProjection(
  apparatusWorldMatrix: THREE.Matrix4,
  yawRad: number,
  pitchRad: number,
  config: ApparatusConfig,
): ApparatusSyncSnapshot {
  apparatusWorldMatrix.decompose(_pos, _quat, _scale);

  const te = apparatusWorldMatrix.elements;
  const rotationMatrix = [
    te[0], te[4], te[8],
    te[1], te[5], te[9],
    te[2], te[6], te[10],
  ];

  // Enforce physical constraint: Vanishing point O strictly behind screen (z_O > z_S)
  const [ox, oy, oz] = clampVanishingPoint(config.projectionPoint, config.screenZ);
  const sx = 0;
  const sy = config.screenY;
  const sz = config.screenZ;
  const focalDistance = oz - sz; // f > 0

  // Transform O, S, and screen orthonormal basis (u, v, N) to world coordinates
  _worldO.set(ox, oy, oz).applyMatrix4(apparatusWorldMatrix);
  _worldS.set(sx, sy, sz).applyMatrix4(apparatusWorldMatrix);
  _worldU.set(1, 0, 0).applyQuaternion(_quat).normalize();
  _worldV.set(0, 1, 0).applyQuaternion(_quat).normalize();
  // Ray travels from O (+Z) through screen (z_S) toward city (-Z), so screen normal N points along -Z_local
  _worldN.crossVectors(_worldV, _worldU).normalize();

  _invMat4.copy(apparatusWorldMatrix).invert();

  // Numerator of ray-plane intersection: N · (S - O)
  _diffSO.subVectors(_worldS, _worldO);
  const planeNumer = _worldN.dot(_diffSO);

  const halfW = config.screenWidth / 2;
  const halfH = config.screenHeight / 2;

  let maxResidual = 0;
  const cornerMap = new Map<string, CornerProjectionResult>();
  const corners: CornerProjectionResult[] = [];

  for (let i = 0; i < ALL_CITY_CORNERS.length; i++) {
    const def = ALL_CITY_CORNERS[i];
    _localD.set(def.localPos[0], def.localPos[1], def.localPos[2]);
    _worldD.copy(_localD).applyMatrix4(apparatusWorldMatrix);

    // Ray from vanishing point O to city corner D: d = D - O
    _rayDir.subVectors(_worldD, _worldO);
    const denom = _worldN.dot(_rayDir);

    // t = [N · (S - O)] / [N · (D - O)] -> strictly in (0, 1) since screen is between O and D
    const t = Math.abs(denom) > 1e-7 ? planeNumer / denom : 0;

    // P = O + t(D - O)
    _worldP.copy(_worldO).addScaledVector(_rayDir, t);
    _localP.copy(_worldP).applyMatrix4(_invMat4);

    // Projected coordinates on screen plane
    _deltaPS.subVectors(_worldP, _worldS);
    const projX = _deltaPS.dot(_worldU);
    const projY = _deltaPS.dot(_worldV);
    const residual = Math.abs(_worldN.dot(_deltaPS));
    if (residual > maxResidual) maxResidual = residual;

    // Pinhole optical frame centered at vanishing point O, viewing along -Z_local:
    // X = x_D - x_O, Y = y_D - y_O, Z = z_O - z_D (> 0)
    const optX = def.localPos[0] - ox;
    const optY = def.localPos[1] - oy;
    const optZ = oz - def.localPos[2];

    const formulaX = Math.abs(optZ) > 1e-7 ? (focalDistance * optX) / optZ + (ox - sx) : 0;
    const formulaY = Math.abs(optZ) > 1e-7 ? (focalDistance * optY) / optZ + (oy - sy) : 0;
    const agreementDelta = Math.max(Math.abs(projX - formulaX), Math.abs(projY - formulaY));

    // Screen lies between O (t = 0) and D (t = 1), so valid intersection has 0 < t < 1
    const inBounds =
      t > 0 &&
      t < 1.0 &&
      Math.abs(projX) <= halfW &&
      Math.abs(projY) <= halfH;

    const result: CornerProjectionResult = {
      id: def.id,
      label: def.label,
      buildingId: def.buildingId,
      buildingName: def.buildingName,
      localPos: def.localPos,
      worldPos: [_worldD.x, _worldD.y, _worldD.z],
      opticalCoords: [optX, optY, optZ],
      rayDirWorld: [_rayDir.x, _rayDir.y, _rayDir.z],
      rayParameterT: t,
      worldIntersection: [_worldP.x, _worldP.y, _worldP.z],
      localIntersection: [_localP.x, _localP.y, _localP.z],
      projectedX: projX,
      projectedY: projY,
      formulaProjectedX: formulaX,
      formulaProjectedY: formulaY,
      agreementDelta,
      inBounds,
      planeResidual: residual,
    };

    corners.push(result);
    cornerMap.set(def.id, result);
  }

  const edges: ProjectedEdgeResult[] = [];
  for (let i = 0; i < ALL_CITY_EDGES.length; i++) {
    const edge = ALL_CITY_EDGES[i];
    const fromC = cornerMap.get(edge.fromCornerId);
    const toC = cornerMap.get(edge.toCornerId);
    if (!fromC || !toC) continue;

    edges.push({
      buildingId: edge.buildingId,
      fromCornerId: edge.fromCornerId,
      toCornerId: edge.toCornerId,
      fromProjected: [fromC.projectedX, fromC.projectedY],
      toProjected: [toC.projectedX, toC.projectedY],
      fromLocalIntersection: fromC.localIntersection,
      toLocalIntersection: toC.localIntersection,
      valid:
        fromC.rayParameterT > 0 &&
        fromC.rayParameterT < 1.0 &&
        toC.rayParameterT > 0 &&
        toC.rayParameterT < 1.0,
    });
  }

  return {
    rotationDeg: {
      yaw: THREE.MathUtils.radToDeg(yawRad),
      pitch: THREE.MathUtils.radToDeg(pitchRad),
    },
    rotationRad: {
      yaw: yawRad,
      pitch: pitchRad,
    },
    rotationMatrix,
    focalDistance,
    principalScreenPoint: [ox - sx, oy - sy],
    localProjectionPoint: [ox, oy, oz],
    localScreenCenter: [sx, sy, sz],
    worldProjectionPoint: [_worldO.x, _worldO.y, _worldO.z],
    worldScreenCenter: [_worldS.x, _worldS.y, _worldS.z],
    worldScreenU: [_worldU.x, _worldU.y, _worldU.z],
    worldScreenV: [_worldV.x, _worldV.y, _worldV.z],
    worldScreenNormal: [_worldN.x, _worldN.y, _worldN.z],
    screenWidth: config.screenWidth,
    screenHeight: config.screenHeight,
    corners,
    edges,
    maxPlaneResidual: maxResidual,
  };
}

export function buildMatrixFromAngles(yawRad: number, pitchRad: number): THREE.Matrix4 {
  _euler.set(pitchRad, yawRad, 0, 'XYZ');
  _quat.setFromEuler(_euler);
  _pos.set(0, 0, 0);
  _scale.set(1, 1, 1);
  return _mat4.compose(_pos, _quat, _scale).clone();
}
