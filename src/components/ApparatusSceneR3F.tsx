import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ALL_CITY_CORNERS,
  ALL_CITY_EDGES,
  ApparatusConfig,
  ApparatusSyncSnapshot,
  BENCH_RAIL_Y,
  CITY_BUILDINGS,
  CITY_DECK_TOP_Y,
  clampVanishingPoint,
  computeSynchronizedProjection,
  CornerProjectionResult,
} from '../math/projectionEngine';
import { createApparatusMaterials } from '../three/materials';

export interface ApparatusSceneR3FProps {
  yawDeg: number;
  pitchDeg: number;
  zoomDistance: number;
  config: ApparatusConfig;
  selectedBuildingId: string | null;
  selectedCornerId: string | null;
  hoveredCornerId: string | null;
  isVanishingHovered: boolean;
  isVanishingDragging: boolean;
  showStrings: boolean;
  showProjectedOutlines: boolean;
  showCornerMarkers: boolean;
  isSoftwareGl: boolean;
  onSnapshotUpdate: (snapshot: ApparatusSyncSnapshot) => void;
  onVanishingPointChange: (nextPoint: [number, number, number]) => void;
  onVanishingHoverChange: (hovered: boolean, clientX: number, clientY: number) => void;
  onVanishingDragStateChange: (dragging: boolean) => void;
  onHoverProjectedPoint: (
    corner: CornerProjectionResult | null,
    clientX: number,
    clientY: number,
  ) => void;
  onClickProjectedPoint: (corner: CornerProjectionResult) => void;
}

const CAMERA_LOOK_TARGET = new THREE.Vector3(0, 1.15, 0.5);
const CAMERA_VIEW_DIR = new THREE.Vector3(0.52, 0.28, 0.80).normalize();

// Scratch objects for 3D vanishing point dragging
const _dragRaycaster = new THREE.Raycaster();
const _dragNdc = new THREE.Vector2();
const _camDir = new THREE.Vector3();
const _dragPlane = new THREE.Plane();
const _worldHit = new THREE.Vector3();
const _localHit = new THREE.Vector3();
const _worldOStart = new THREE.Vector3();

export const ApparatusSceneR3F: React.FC<ApparatusSceneR3FProps> = ({
  yawDeg,
  pitchDeg,
  zoomDistance,
  config,
  selectedBuildingId,
  selectedCornerId,
  hoveredCornerId,
  isVanishingHovered,
  isVanishingDragging,
  showStrings,
  showProjectedOutlines,
  showCornerMarkers,
  isSoftwareGl,
  onSnapshotUpdate,
  onVanishingPointChange,
  onVanishingHoverChange,
  onVanishingDragStateChange,
  onHoverProjectedPoint,
  onClickProjectedPoint,
}) => {
  const { gl, scene, camera, invalidate } = useThree();

  const apparatusGroupRef = useRef<THREE.Group>(null);
  const projectedOutlineLineRef = useRef<THREE.LineSegments>(null);
  const selectedOutlineLineRef = useRef<THREE.LineSegments>(null);
  const frontRaysLineRef = useRef<THREE.LineSegments>(null);
  const backRaysLineRef = useRef<THREE.LineSegments>(null);
  const activeRaysLineRef = useRef<THREE.LineSegments>(null);
  const projectedDotRefs = useRef<Map<string, THREE.Group>>(new Map());
  const principalMarkerRef = useRef<THREE.Group>(null);

  const targetRef = useRef({
    yawRad: THREE.MathUtils.degToRad(yawDeg),
    pitchRad: THREE.MathUtils.degToRad(pitchDeg),
    zoom: zoomDistance,
    config,
    selectedBuildingId,
    selectedCornerId,
    hoveredCornerId,
    showStrings,
    showProjectedOutlines,
    showCornerMarkers,
  });

  targetRef.current = {
    yawRad: THREE.MathUtils.degToRad(yawDeg),
    pitchRad: THREE.MathUtils.degToRad(pitchDeg),
    zoom: zoomDistance,
    config,
    selectedBuildingId,
    selectedCornerId,
    hoveredCornerId,
    showStrings,
    showProjectedOutlines,
    showCornerMarkers,
  };

  const callbacksRef = useRef({
    onSnapshotUpdate,
    onVanishingPointChange,
    onVanishingHoverChange,
    onVanishingDragStateChange,
    onHoverProjectedPoint,
    onClickProjectedPoint,
  });
  callbacksRef.current = {
    onSnapshotUpdate,
    onVanishingPointChange,
    onVanishingHoverChange,
    onVanishingDragStateChange,
    onHoverProjectedPoint,
    onClickProjectedPoint,
  };

  const animStateRef = useRef({
    currentYaw: THREE.MathUtils.degToRad(yawDeg),
    currentPitch: THREE.MathUtils.degToRad(pitchDeg),
    currentZoom: zoomDistance,
    lastEmitTime: 0,
  });

  // Procedural PBR materials & studio environment map
  const materials = useMemo(
    () =>
      createApparatusMaterials(
        gl,
        isSoftwareGl,
        config.screenWidth,
        config.screenHeight,
      ),
    [gl, isSoftwareGl, config.screenWidth, config.screenHeight],
  );

  useEffect(() => {
    scene.background = new THREE.Color(0x0d1219);
    scene.fog = new THREE.FogExp2(0x0d1219, 0.02);

    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTex.texture;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTex.dispose();
      materials.dispose();
    };
  }, [gl, scene, materials]);

  // Pre-allocated dynamic line geometries (zero GC per frame)
  const dynamicLineGeos = useMemo(() => {
    const edgeCount = ALL_CITY_EDGES.length;
    const cornerCount = ALL_CITY_CORNERS.length;

    const makeLineGeo = (maxSegments: number) => {
      const arr = new Float32Array(maxSegments * 2 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      return { geo, arr };
    };

    const cityEdgePos = new Float32Array(edgeCount * 2 * 3);
    const cornerLookup = new Map(ALL_CITY_CORNERS.map((c) => [c.id, c.localPos]));
    let ci = 0;
    ALL_CITY_EDGES.forEach((edge) => {
      const a = cornerLookup.get(edge.fromCornerId);
      const b = cornerLookup.get(edge.toCornerId);
      if (!a || !b) return;
      cityEdgePos[ci++] = a[0];
      cityEdgePos[ci++] = a[1];
      cityEdgePos[ci++] = a[2];
      cityEdgePos[ci++] = b[0];
      cityEdgePos[ci++] = b[1];
      cityEdgePos[ci++] = b[2];
    });
    const cityEdgesGeo = new THREE.BufferGeometry();
    cityEdgesGeo.setAttribute('position', new THREE.BufferAttribute(cityEdgePos, 3));

    return {
      cityEdgesGeo,
      projectedOutline: makeLineGeo(edgeCount),
      selectedOutline: makeLineGeo(edgeCount),
      frontRays: makeLineGeo(cornerCount),
      backRays: makeLineGeo(cornerCount),
      activeRays: makeLineGeo(cornerCount),
    };
  }, []);

  useEffect(() => {
    return () => {
      dynamicLineGeos.cityEdgesGeo.dispose();
      dynamicLineGeos.projectedOutline.geo.dispose();
      dynamicLineGeos.selectedOutline.geo.dispose();
      dynamicLineGeos.frontRays.geo.dispose();
      dynamicLineGeos.backRays.geo.dispose();
      dynamicLineGeos.activeRays.geo.dispose();
    };
  }, [dynamicLineGeos]);

  // Trigger render whenever props change
  useEffect(() => {
    invalidate();
  }, [
    yawDeg,
    pitchDeg,
    zoomDistance,
    config,
    selectedBuildingId,
    selectedCornerId,
    hoveredCornerId,
    isVanishingHovered,
    isVanishingDragging,
    showStrings,
    showProjectedOutlines,
    showCornerMarkers,
    invalidate,
  ]);

  // Direct 3D dragging of Vanishing Point O (constrained strictly behind projection screen)
  const handleVanishingPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const group = apparatusGroupRef.current;
    if (!group) return;

    callbacksRef.current.onVanishingDragStateChange(true);

    const startClientY = e.nativeEvent.clientY;
    const startPoint = clampVanishingPoint(
      targetRef.current.config.projectionPoint,
      targetRef.current.config.screenZ,
    );

    group.updateMatrixWorld(true);
    _worldOStart.set(startPoint[0], startPoint[1], startPoint[2]).applyMatrix4(group.matrixWorld);
    camera.getWorldDirection(_camDir);
    _dragPlane.setFromNormalAndCoplanarPoint(_camDir.negate(), _worldOStart);

    const onMove = (ev: PointerEvent) => {
      const grp = apparatusGroupRef.current;
      if (!grp) return;

      const curConfig = targetRef.current.config;
      if (ev.shiftKey) {
        // Shift + vertical mouse drag moves Z depth behind the screen cleanly
        const dy = ev.clientY - startClientY;
        const nextZ = startPoint[2] + dy * 0.025;
        const clamped = clampVanishingPoint(
          [curConfig.projectionPoint[0], curConfig.projectionPoint[1], nextZ],
          curConfig.screenZ,
        );
        callbacksRef.current.onVanishingPointChange(clamped);
        return;
      }

      const rect = gl.domElement.getBoundingClientRect();
      _dragNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _dragNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      _dragRaycaster.setFromCamera(_dragNdc, camera);

      if (_dragRaycaster.ray.intersectPlane(_dragPlane, _worldHit)) {
        grp.updateMatrixWorld(true);
        _localHit.copy(_worldHit);
        grp.worldToLocal(_localHit);
        const clamped = clampVanishingPoint(
          [_localHit.x, _localHit.y, _localHit.z],
          curConfig.screenZ,
        );
        callbacksRef.current.onVanishingPointChange(clamped);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      callbacksRef.current.onVanishingDragStateChange(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Synchronized rotation + ray-plane intersection recalculation
  useFrame((_, delta) => {
    const group = apparatusGroupRef.current;
    if (!group) return;

    const t = targetRef.current;
    const s = animStateRef.current;
    const clampedDelta = Math.min(0.05, Math.max(0.001, delta));

    if (isSoftwareGl) {
      s.currentYaw = t.yawRad;
      s.currentPitch = t.pitchRad;
      s.currentZoom = t.zoom;
    } else {
      s.currentYaw = THREE.MathUtils.damp(s.currentYaw, t.yawRad, 14, clampedDelta);
      s.currentPitch = THREE.MathUtils.damp(s.currentPitch, t.pitchRad, 14, clampedDelta);
      s.currentZoom = THREE.MathUtils.damp(s.currentZoom, t.zoom, 12, clampedDelta);
    }

    // 1. Update viewing camera ONLY (never alters apparatus geometry)
    camera.position
      .copy(CAMERA_LOOK_TARGET)
      .addScaledVector(CAMERA_VIEW_DIR, s.currentZoom);
    camera.lookAt(CAMERA_LOOK_TARGET);

    // 2. Apply rotation to the single common parent group
    group.rotation.set(s.currentPitch, s.currentYaw, 0, 'XYZ');
    group.updateMatrixWorld(true);

    // 3. Recalculate world coordinates & ray-screen intersections
    const snapshot = computeSynchronizedProjection(
      group.matrixWorld,
      s.currentYaw,
      s.currentPitch,
      t.config,
    );

    const cornerMap = new Map<string, CornerProjectionResult>();
    for (let i = 0; i < snapshot.corners.length; i++) {
      cornerMap.set(snapshot.corners[i].id, snapshot.corners[i]);
    }

    const oLocal = snapshot.localProjectionPoint;

    // Update principal optical axis point on the projection screen
    if (principalMarkerRef.current) {
      principalMarkerRef.current.position.set(
        snapshot.principalScreenPoint[0],
        t.config.screenY + snapshot.principalScreenPoint[1],
        t.config.screenZ + 0.012,
      );
    }

    let frontIdx = 0;
    let backIdx = 0;
    let activeIdx = 0;
    const frontArr = dynamicLineGeos.frontRays.arr;
    const backArr = dynamicLineGeos.backRays.arr;
    const activeArr = dynamicLineGeos.activeRays.arr;

    for (let i = 0; i < snapshot.corners.length; i++) {
      const c = snapshot.corners[i];
      const isHovered = t.hoveredCornerId === c.id;
      const isCornerSel = t.selectedCornerId === c.id;
      const isBldgSel = t.selectedBuildingId === c.buildingId;
      const isActive = isHovered || isCornerSel || (!t.selectedCornerId && isBldgSel);

      // Place projected intersection point directly on the screen plane
      const dotGroup = projectedDotRefs.current.get(c.id);
      if (dotGroup) {
        dotGroup.visible = c.rayParameterT > 0 && c.rayParameterT < 1.0;
        dotGroup.position.set(
          c.localIntersection[0],
          c.localIntersection[1],
          c.localIntersection[2],
        );
        const targetScale = isHovered ? 1.75 : isCornerSel ? 1.55 : isBldgSel ? 1.2 : 1.0;
        dotGroup.scale.setScalar(targetScale);
      }

      // Projection rays: Vanishing Point O -> Screen Intersection P (amber) -> Building Corner D (cyan)
      if (t.showStrings && c.rayParameterT > 0 && c.rayParameterT < 1.0) {
        const px = c.localIntersection[0];
        const py = c.localIntersection[1];
        const pz = c.localIntersection[2];
        const dx = c.localPos[0];
        const dy = c.localPos[1];
        const dz = c.localPos[2];

        if (isActive) {
          activeArr[activeIdx++] = oLocal[0];
          activeArr[activeIdx++] = oLocal[1];
          activeArr[activeIdx++] = oLocal[2];
          activeArr[activeIdx++] = dx;
          activeArr[activeIdx++] = dy;
          activeArr[activeIdx++] = dz;
        } else {
          // O -> P (Vanishing Point to Screen)
          frontArr[frontIdx++] = oLocal[0];
          frontArr[frontIdx++] = oLocal[1];
          frontArr[frontIdx++] = oLocal[2];
          frontArr[frontIdx++] = px;
          frontArr[frontIdx++] = py;
          frontArr[frontIdx++] = pz;

          // P -> D (Screen to City Building Corner)
          backArr[backIdx++] = px;
          backArr[backIdx++] = py;
          backArr[backIdx++] = pz;
          backArr[backIdx++] = dx;
          backArr[backIdx++] = dy;
          backArr[backIdx++] = dz;
        }
      }
    }

    dynamicLineGeos.frontRays.geo.setDrawRange(0, frontIdx / 3);
    dynamicLineGeos.backRays.geo.setDrawRange(0, backIdx / 3);
    dynamicLineGeos.activeRays.geo.setDrawRange(0, activeIdx / 3);
    (dynamicLineGeos.frontRays.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (dynamicLineGeos.backRays.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (dynamicLineGeos.activeRays.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    if (frontRaysLineRef.current) {
      frontRaysLineRef.current.visible = t.showStrings;
      (frontRaysLineRef.current.material as THREE.LineBasicMaterial).opacity =
        t.selectedBuildingId || t.selectedCornerId || t.hoveredCornerId ? 0.14 : 0.46;
    }
    if (backRaysLineRef.current) {
      backRaysLineRef.current.visible = t.showStrings;
      (backRaysLineRef.current.material as THREE.LineBasicMaterial).opacity =
        t.selectedBuildingId || t.selectedCornerId || t.hoveredCornerId ? 0.1 : 0.36;
    }
    if (activeRaysLineRef.current) {
      activeRaysLineRef.current.visible = t.showStrings && activeIdx > 0;
    }

    // Update projected building outlines on screen (centered on screen plane)
    let outIdx = 0;
    let selOutIdx = 0;
    const outArr = dynamicLineGeos.projectedOutline.arr;
    const selOutArr = dynamicLineGeos.selectedOutline.arr;

    for (let i = 0; i < ALL_CITY_EDGES.length; i++) {
      const edge = ALL_CITY_EDGES[i];
      const cA = cornerMap.get(edge.fromCornerId);
      const cB = cornerMap.get(edge.toCornerId);
      if (
        !cA ||
        !cB ||
        cA.rayParameterT <= 0 ||
        cA.rayParameterT >= 1.0 ||
        cB.rayParameterT <= 0 ||
        cB.rayParameterT >= 1.0
      ) {
        continue;
      }

      const isEdgeActive =
        t.selectedBuildingId === edge.buildingId ||
        t.selectedCornerId === edge.fromCornerId ||
        t.selectedCornerId === edge.toCornerId ||
        t.hoveredCornerId === edge.fromCornerId ||
        t.hoveredCornerId === edge.toCornerId;

      if (isEdgeActive) {
        selOutArr[selOutIdx++] = cA.localIntersection[0];
        selOutArr[selOutIdx++] = cA.localIntersection[1];
        selOutArr[selOutIdx++] = cA.localIntersection[2] + 0.008;
        selOutArr[selOutIdx++] = cB.localIntersection[0];
        selOutArr[selOutIdx++] = cB.localIntersection[1];
        selOutArr[selOutIdx++] = cB.localIntersection[2] + 0.008;
      } else {
        outArr[outIdx++] = cA.localIntersection[0];
        outArr[outIdx++] = cA.localIntersection[1];
        outArr[outIdx++] = cA.localIntersection[2] + 0.005;
        outArr[outIdx++] = cB.localIntersection[0];
        outArr[outIdx++] = cB.localIntersection[1];
        outArr[outIdx++] = cB.localIntersection[2] + 0.005;
      }
    }

    dynamicLineGeos.projectedOutline.geo.setDrawRange(0, outIdx / 3);
    dynamicLineGeos.selectedOutline.geo.setDrawRange(0, selOutIdx / 3);
    (dynamicLineGeos.projectedOutline.geo.attributes.position as THREE.BufferAttribute).needsUpdate =
      true;
    (dynamicLineGeos.selectedOutline.geo.attributes.position as THREE.BufferAttribute).needsUpdate =
      true;

    if (projectedOutlineLineRef.current) {
      projectedOutlineLineRef.current.visible = t.showProjectedOutlines;
    }
    if (selectedOutlineLineRef.current) {
      selectedOutlineLineRef.current.visible = t.showProjectedOutlines && selOutIdx > 0;
    }

    const settled =
      Math.abs(s.currentYaw - t.yawRad) < 1e-4 &&
      Math.abs(s.currentPitch - t.pitchRad) < 1e-4 &&
      Math.abs(s.currentZoom - t.zoom) < 1e-3;

    const now = performance.now();
    if (now - s.lastEmitTime > 32 || settled) {
      s.lastEmitTime = now;
      callbacksRef.current.onSnapshotUpdate(snapshot);
    }

    if (!settled) {
      invalidate();
    }
  });

  const getCornerSnapshot = (cornerId: string): CornerProjectionResult | null => {
    const group = apparatusGroupRef.current;
    if (!group) return null;
    group.updateMatrixWorld(true);
    const snap = computeSynchronizedProjection(
      group.matrixWorld,
      animStateRef.current.currentYaw,
      animStateRef.current.currentPitch,
      targetRef.current.config,
    );
    return snap.corners.find((c) => c.id === cornerId) ?? null;
  };

  const sw = config.screenWidth;
  const sh = config.screenHeight;
  const frameT = 0.11;
  const frameD = 0.14;
  const screenBottomY = config.screenY - sh / 2;
  const screenStanchionH = Math.max(0.1, screenBottomY - BENCH_RAIL_Y);

  const [ox, oy, oz] = clampVanishingPoint(config.projectionPoint, config.screenZ);
  const focalPedH = Math.max(0.2, oy - BENCH_RAIL_Y);

  return (
    <>
      {/* 3-Point Studio Lighting Rig */}
      <hemisphereLight args={[0xdbeafe, 0x1e293b, 0.78]} />
      <directionalLight
        position={[8, 13, 10]}
        intensity={2.15}
        color={0xfff4e0}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={36}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-9, 6, -10]} intensity={0.95} color={0x7dd3fc} />

      {/* Distant laboratory floor grid well below apparatus rotation envelope */}
      <gridHelper args={[36, 36, 0x293548, 0x182231]} position={[0, -5.8, 0]} />

      {/* Fixed world pivot marker underneath (0, 0, 0) */}
      <mesh position={[0, -0.92, 0]}>
        <coneGeometry args={[0.14, 0.34, 20]} />
        <meshStandardMaterial
          color={0x38bdf8}
          emissive={0x0284c7}
          emissiveIntensity={0.4}
          roughness={0.35}
          metalness={0.6}
        />
      </mesh>

      {/* ===================================================================
          SINGLE COMMON PARENT GROUP
          Physical Order: 3D City (z < 0) -> Projection Screen (z = +0.8) -> Vanishing Point (z > +1.75)
          =================================================================== */}
      <group ref={apparatusGroupRef} name="PerspectiveApparatusRoot">
        {/* 1. Optical Bench, Turntable & City Plinth */}
        <group name="OpticalBenchAndTurntable">
          {/* Central graduated turntable dial centered at pivot */}
          <mesh position={[0, BENCH_RAIL_Y - 0.14, 0]} material={materials.benchBase} receiveShadow>
            <cylinderGeometry args={[2.0, 2.1, 0.12, 64]} />
          </mesh>
          <mesh
            position={[0, BENCH_RAIL_Y - 0.075, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={materials.azimuthDial}
          >
            <circleGeometry args={[1.96, 64]} />
          </mesh>
          <mesh position={[0, BENCH_RAIL_Y - 0.3, 0]} material={materials.brass}>
            <cylinderGeometry args={[0.28, 0.38, 0.3, 28]} />
          </mesh>

          {/* Twin stainless steel optical rails spanning from city (-3.6) through screen (+0.8) to vanishing zone (+5.9) */}
          {[-1.65, 1.65].map((rx) => (
            <mesh
              key={`rail-${rx}`}
              position={[rx, BENCH_RAIL_Y, 1.15]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.steelRail}
              castShadow
            >
              <cylinderGeometry args={[0.06, 0.06, 9.5, 20]} />
            </mesh>
          ))}

          {/* Rail cross-ties */}
          {[-3.4, -0.8, 0.8, 3.3, 5.8].map((tz) => (
            <mesh
              key={`tie-${tz}`}
              position={[0, BENCH_RAIL_Y - 0.05, tz]}
              material={materials.anodizedFrame}
              receiveShadow
            >
              <boxGeometry args={[3.65, 0.09, 0.22]} />
            </mesh>
          ))}

          {/* City Platform Plinth (top surface flush at CITY_DECK_TOP_Y = 0.0) */}
          <mesh
            position={[0, CITY_DECK_TOP_Y - 0.08, -2.05]}
            material={materials.cityDeck}
            receiveShadow
            castShadow
          >
            <boxGeometry args={[4.45, 0.16, 2.8]} />
          </mesh>
          <mesh
            position={[0, CITY_DECK_TOP_Y - 0.18, -2.05]}
            material={materials.anodizedFrame}
          >
            <boxGeometry args={[4.58, 0.08, 2.94]} />
          </mesh>
        </group>

        {/* 2. 3D Miniature City Model (In Front of Screen: z in [-3.28, -0.80]) */}
        <group name="CityModelGroup">
          {CITY_BUILDINGS.map((bldg) => (
            <group key={bldg.id} name={`Building_${bldg.id}`}>
              {bldg.parts.map((part, pIdx) => {
                const mat =
                  part.materialRole === 'limestone'
                    ? materials.limestone
                    : part.materialRole === 'concrete'
                    ? materials.concrete
                    : part.materialRole === 'bronze'
                    ? materials.bronze
                    : part.materialRole === 'glassBand'
                    ? materials.glassBand
                    : materials.slate;
                return (
                  <mesh
                    key={`${bldg.id}-part-${pIdx}`}
                    position={part.offset}
                    rotation={part.type === 'pyramid' ? [0, Math.PI / 4, 0] : [0, 0, 0]}
                    material={mat}
                    castShadow
                    receiveShadow
                  >
                    {part.type === 'pyramid' ? (
                      <coneGeometry
                        args={[(part.size[0] / 2) * Math.SQRT2, part.size[1], 4]}
                      />
                    ) : part.type === 'cylinder' ? (
                      <cylinderGeometry
                        args={[part.size[0], part.size[0] * 1.4, part.size[1], part.size[2]]}
                      />
                    ) : (
                      <boxGeometry args={part.size} />
                    )}
                  </mesh>
                );
              })}
            </group>
          ))}

          {/* Crisp building edge wireframe */}
          <lineSegments geometry={dynamicLineGeos.cityEdgesGeo}>
            <lineBasicMaterial color={0x94a3b8} transparent opacity={0.45} />
          </lineSegments>

          {/* Identifiable building corner spheres */}
          {showCornerMarkers &&
            ALL_CITY_CORNERS.map((corner) => {
              const isHighlighted =
                hoveredCornerId === corner.id ||
                selectedCornerId === corner.id ||
                (!selectedCornerId && selectedBuildingId === corner.buildingId);
              return (
                <mesh
                  key={corner.id}
                  position={corner.localPos}
                  material={
                    isHighlighted
                      ? materials.cornerMarkerSelected
                      : materials.cornerMarkerDefault
                  }
                  scale={isHighlighted ? 1.45 : 0.9}
                >
                  <sphereGeometry args={[0.048, 12, 12]} />
                </mesh>
              );
            })}
        </group>

        {/* 3. Transparent Vertical Projection Screen (MIDDLE: strictly between City and Vanishing Point) */}
        <group name="ProjectionScreenGroup" position={[0, config.screenY, config.screenZ]}>
          <mesh position={[0, sh / 2 + frameT / 2, 0]} material={materials.anodizedFrame} castShadow>
            <boxGeometry args={[sw + frameT * 2, frameT, frameD]} />
          </mesh>
          <mesh position={[0, -sh / 2 - frameT / 2, 0]} material={materials.anodizedFrame} castShadow>
            <boxGeometry args={[sw + frameT * 2, frameT, frameD]} />
          </mesh>
          <mesh position={[-sw / 2 - frameT / 2, 0, 0]} material={materials.anodizedFrame} castShadow>
            <boxGeometry args={[frameT, sh, frameD]} />
          </mesh>
          <mesh position={[sw / 2 + frameT / 2, 0, 0]} material={materials.anodizedFrame} castShadow>
            <boxGeometry args={[frameT, sh, frameD]} />
          </mesh>

          {[
            [-sw / 2 - 0.04, sh / 2 + 0.04],
            [sw / 2 + 0.04, sh / 2 + 0.04],
            [-sw / 2 - 0.04, -sh / 2 - 0.04],
            [sw / 2 + 0.04, -sh / 2 - 0.04],
          ].map(([cx, cy], idx) => (
            <mesh key={`clamp-${idx}`} position={[cx, cy, 0]} material={materials.brass}>
              <boxGeometry args={[0.22, 0.22, 0.18]} />
            </mesh>
          ))}

          {/* Mounting stanchions to optical rails */}
          {[-1.65, 1.65].map((rx) => (
            <group key={`scr-st-${rx}`}>
              <mesh
                position={[rx, -sh / 2 - screenStanchionH / 2, 0]}
                material={materials.steelRail}
              >
                <cylinderGeometry args={[0.055, 0.075, screenStanchionH, 16]} />
              </mesh>
              <mesh
                position={[rx, BENCH_RAIL_Y - config.screenY, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                material={materials.brass}
              >
                <cylinderGeometry args={[0.12, 0.12, 0.28, 18]} />
              </mesh>
            </group>
          ))}

          {/* Transparent glass plane */}
          <mesh material={materials.opticalGlass} renderOrder={2}>
            <planeGeometry args={[sw, sh]} />
          </mesh>

          {/* Coordinate grid overlay */}
          <mesh position={[0, 0, 0.005]} material={materials.screenGridOverlay} renderOrder={3}>
            <planeGeometry args={[sw, sh]} />
          </mesh>
        </group>

        {/* Principal Optical Axis Marker on Screen (tracks Vanishing Point X, Y alignment) */}
        <group ref={principalMarkerRef} renderOrder={5}>
          <mesh>
            <ringGeometry args={[0.06, 0.085, 24]} />
            <meshBasicMaterial color={0xf59e0b} side={THREE.DoubleSide} />
          </mesh>
        </group>

        {/* 4. Vanishing Point / Projection Centre O (BEHIND Screen: z_O >= screenZ + 0.95)
            Directly draggable in 3D space while locked behind the screen */}
        <group name="VanishingPointAssembly">
          {/* Z-rail cross-carriage gantry at z = oz */}
          <mesh position={[0, BENCH_RAIL_Y, oz]} material={materials.anodizedFrame} castShadow>
            <boxGeometry args={[6.6, 0.12, 0.34]} />
          </mesh>
          {[-1.65, 1.65].map((rx) => (
            <mesh
              key={`vp-rail-clamp-${rx}`}
              position={[rx, BENCH_RAIL_Y, oz]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.brass}
            >
              <cylinderGeometry args={[0.12, 0.12, 0.44, 18]} />
            </mesh>
          ))}

          {/* Movable Vanishing Point Orb & Column at (ox, oy, oz) */}
          <group position={[ox, oy, oz]}>
            {/* Vertical micrometer stem down to X-Y cross-carriage */}
            <mesh
              position={[0, -focalPedH / 2, 0]}
              material={materials.steelRail}
              castShadow
            >
              <cylinderGeometry args={[0.05, 0.075, focalPedH, 20]} />
            </mesh>
            <mesh
              position={[0, BENCH_RAIL_Y - oy + 0.06, 0]}
              material={materials.brass}
            >
              <boxGeometry args={[0.32, 0.14, 0.38]} />
            </mesh>

            {/* Draggable Vanishing Point Focal Sphere & Gimbal */}
            <mesh
              material={materials.focalGlow}
              scale={isVanishingDragging || isVanishingHovered ? 1.32 : 1.0}
            >
              <sphereGeometry args={[0.12, 24, 24]} />
            </mesh>
            <mesh
              material={materials.brass}
              scale={isVanishingDragging || isVanishingHovered ? 1.18 : 1.0}
            >
              <torusGeometry args={[0.23, 0.024, 14, 36]} />
            </mesh>
            <mesh
              rotation={[0, Math.PI / 2, 0]}
              material={materials.anodizedFrame}
              scale={isVanishingDragging || isVanishingHovered ? 1.18 : 1.0}
            >
              <torusGeometry args={[0.23, 0.024, 14, 36]} />
            </mesh>

            {/* Invisible generous hit target for effortless 3D dragging of Vanishing Point */}
            <mesh
              onPointerOver={(e) => {
                e.stopPropagation();
                callbacksRef.current.onVanishingHoverChange(
                  true,
                  e.nativeEvent.clientX,
                  e.nativeEvent.clientY,
                );
              }}
              onPointerMove={(e) => {
                e.stopPropagation();
                callbacksRef.current.onVanishingHoverChange(
                  true,
                  e.nativeEvent.clientX,
                  e.nativeEvent.clientY,
                );
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                callbacksRef.current.onVanishingHoverChange(false, 0, 0);
              }}
              onPointerDown={handleVanishingPointerDown}
            >
              <sphereGeometry args={[0.36, 14, 14]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        </group>

        {/* 5. Projection Rays (Vanishing Point -> Screen -> City) & Projected Outlines */}
        <group name="ProjectionRaysAndOutlinesGroup">
          <lineSegments
            ref={frontRaysLineRef}
            geometry={dynamicLineGeos.frontRays.geo}
            frustumCulled={false}
          >
            <lineBasicMaterial color={0xf59e0b} transparent opacity={0.46} />
          </lineSegments>

          <lineSegments
            ref={backRaysLineRef}
            geometry={dynamicLineGeos.backRays.geo}
            frustumCulled={false}
          >
            <lineBasicMaterial color={0x38bdf8} transparent opacity={0.36} />
          </lineSegments>

          <lineSegments
            ref={activeRaysLineRef}
            geometry={dynamicLineGeos.activeRays.geo}
            frustumCulled={false}
            renderOrder={6}
          >
            <lineBasicMaterial color={0xfbbf24} transparent opacity={0.98} />
          </lineSegments>

          <lineSegments
            ref={projectedOutlineLineRef}
            geometry={dynamicLineGeos.projectedOutline.geo}
            frustumCulled={false}
            renderOrder={4}
          >
            <lineBasicMaterial color={0x7dd3fc} transparent opacity={0.85} />
          </lineSegments>

          <lineSegments
            ref={selectedOutlineLineRef}
            geometry={dynamicLineGeos.selectedOutline.geo}
            frustumCulled={false}
            renderOrder={5}
          >
            <lineBasicMaterial color={0xfbbf24} transparent opacity={1.0} />
          </lineSegments>

          {/* 6. Clickable & Hoverable Projected Intersection Points on Screen */}
          {ALL_CITY_CORNERS.map((corner) => {
            const isHovered = hoveredCornerId === corner.id;
            const isSelected = selectedCornerId === corner.id;
            const dotMat = isHovered
              ? materials.projectedDotHovered
              : isSelected
              ? materials.projectedDotSelected
              : materials.projectedDotDefault;

            const handleOver = (e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              const snapCorner = getCornerSnapshot(corner.id);
              if (snapCorner) {
                callbacksRef.current.onHoverProjectedPoint(
                  snapCorner,
                  e.nativeEvent.clientX,
                  e.nativeEvent.clientY,
                );
              }
            };

            const handleOut = (e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              callbacksRef.current.onHoverProjectedPoint(null, 0, 0);
            };

            const handleClick = (e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              const snapCorner = getCornerSnapshot(corner.id);
              if (snapCorner) {
                callbacksRef.current.onClickProjectedPoint(snapCorner);
              }
            };

            return (
              <group
                key={`proj-pt-${corner.id}`}
                ref={(el) => {
                  if (el) projectedDotRefs.current.set(corner.id, el);
                  else projectedDotRefs.current.delete(corner.id);
                }}
              >
                <mesh material={dotMat} renderOrder={7}>
                  <sphereGeometry args={[0.052, 14, 14]} />
                </mesh>

                {(isHovered || isSelected) && (
                  <mesh renderOrder={7}>
                    <ringGeometry args={[0.085, 0.115, 24]} />
                    <meshBasicMaterial
                      color={isHovered ? 0xffffff : 0xfbbf24}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}

                <mesh
                  onPointerOver={handleOver}
                  onPointerMove={handleOver}
                  onPointerOut={handleOut}
                  onClick={handleClick}
                >
                  <sphereGeometry args={[0.135, 10, 10]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>
    </>
  );
};
