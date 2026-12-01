import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid3X3,
  Layers,
  Move3d,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ApparatusConfig,
  ApparatusSyncSnapshot,
  CITY_BUILDINGS,
  clampVanishingPoint,
  CornerProjectionResult,
  MIN_VANISHING_POINT_GAP,
  VANISHING_BOUNDS,
} from '../math/projectionEngine';
import { ApparatusSceneR3F } from './ApparatusSceneR3F';

export interface ApparatusViewportProps {
  yawDeg: number;
  pitchDeg: number;
  zoomDistance: number;
  config: ApparatusConfig;
  selectedBuildingId: string | null;
  selectedCornerId: string | null;
  showStrings: boolean;
  showProjectedOutlines: boolean;
  showCornerMarkers: boolean;
  snapshot: ApparatusSyncSnapshot;
  onRotationChange: (yawDeg: number, pitchDeg: number) => void;
  onZoomChange: (zoom: number) => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onSelectCorner: (cornerId: string | null) => void;
  onInspectCornerInMathPage: (corner: CornerProjectionResult) => void;
  onToggleStrings: () => void;
  onToggleOutlines: () => void;
  onToggleCorners: () => void;
  onConfigChange: (nextConfig: ApparatusConfig) => void;
  onResetAll: () => void;
  onSnapshotUpdate: (snapshot: ApparatusSyncSnapshot) => void;
}

export const ApparatusViewport: React.FC<ApparatusViewportProps> = ({
  yawDeg,
  pitchDeg,
  zoomDistance,
  config,
  selectedBuildingId,
  selectedCornerId,
  showStrings,
  showProjectedOutlines,
  showCornerMarkers,
  snapshot,
  onRotationChange,
  onZoomChange,
  onSelectBuilding,
  onSelectCorner,
  onInspectCornerInMathPage,
  onToggleStrings,
  onToggleOutlines,
  onToggleCorners,
  onConfigChange,
  onResetAll,
  onSnapshotUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [vpPanelOpen, setVpPanelOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [isDraggingSetup, setIsDraggingSetup] = useState(false);
  const [isVanishingDragging, setIsVanishingDragging] = useState(false);

  const [hoverInfo, setHoverInfo] = useState<{
    corner: CornerProjectionResult;
    x: number;
    y: number;
  } | null>(null);

  const [vpHoverInfo, setVpHoverInfo] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const isSoftwareGl = useMemo(() => {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }, []);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
    yaw: number;
    pitch: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    yaw: yawDeg,
    pitch: pitchDeg,
  });

  dragRef.current.yaw = yawDeg;
  dragRef.current.pitch = pitchDeg;

  const isVpDragRef = useRef(false);
  isVpDragRef.current = isVanishingDragging;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (
        (e.key === 'h' || e.key === 'H') &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isVpDragRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current.active = true;
    dragRef.current.pointerId = e.pointerId;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    setIsDraggingSetup(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isVpDragRef.current) {
      dragRef.current.active = false;
      setIsDraggingSetup(false);
      return;
    }
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    const nextYaw =
      (((dragRef.current.yaw + dx * 0.42 + 180) % 360) + 360) % 360 - 180;
    const nextPitch = THREE.MathUtils.clamp(dragRef.current.pitch + dy * 0.36, -65, 65);
    onRotationChange(nextYaw, nextPitch);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    setIsDraggingSetup(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const nextZoom = THREE.MathUtils.clamp(zoomDistance + e.deltaY * 0.01, 7.0, 24.0);
    onZoomChange(Number(nextZoom.toFixed(2)));
  };

  const handleVanishingPointChange = useCallback(
    (nextPoint: [number, number, number]) => {
      onConfigChange({
        ...config,
        projectionPoint: clampVanishingPoint(nextPoint, config.screenZ),
      });
    },
    [config, onConfigChange],
  );

  const handleVanishingHoverChange = useCallback(
    (hovered: boolean, clientX: number, clientY: number) => {
      if (!hovered || !containerRef.current) {
        setVpHoverInfo(null);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const relX = Math.min(rect.width - 260, Math.max(16, clientX - rect.left + 16));
      const relY = Math.min(rect.height - 140, Math.max(16, clientY - rect.top - 16));
      setVpHoverInfo({ x: relX, y: relY });
    },
    [],
  );

  const handleVanishingDragStateChange = useCallback((dragging: boolean) => {
    setIsVanishingDragging(dragging);
    if (dragging) {
      dragRef.current.active = false;
      setIsDraggingSetup(false);
      setHoverInfo(null);
    }
  }, []);

  const handleHoverProjectedPoint = useCallback(
    (corner: CornerProjectionResult | null, clientX: number, clientY: number) => {
      if (!corner || !containerRef.current || isVpDragRef.current) {
        setHoverInfo(null);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const relX = Math.min(rect.width - 250, Math.max(16, clientX - rect.left + 16));
      const relY = Math.min(rect.height - 150, Math.max(16, clientY - rect.top - 16));
      setHoverInfo({ corner, x: relX, y: relY });
    },
    [],
  );

  const handleClickProjectedPoint = useCallback(
    (corner: CornerProjectionResult) => {
      setHoverInfo(null);
      onInspectCornerInMathPage(corner);
    },
    [onInspectCornerInMathPage],
  );

  const activeCorner =
    snapshot.corners.find((c) => c.id === selectedCornerId) ?? snapshot.corners[0];

  const presets = [
    { label: '3/4 Bench', yaw: -32, pitch: 12 },
    { label: 'Side Rays', yaw: 82, pitch: 8 },
    { label: 'Behind O', yaw: 6, pitch: 8 },
    { label: 'Top Plan', yaw: 0, pitch: 58 },
  ];

  const cursorClass = isVanishingDragging
    ? 'cursor-move'
    : hoverInfo || vpHoverInfo
    ? 'cursor-pointer'
    : isDraggingSetup
    ? 'cursor-grabbing'
    : 'cursor-grab';

  const [ox, oy, oz] = clampVanishingPoint(config.projectionPoint, config.screenZ);
  const minAllowedZ = Number((config.screenZ + MIN_VANISHING_POINT_GAP).toFixed(2));

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-[#0d1219] select-none">
      {/* Unobstructed 3D WebGL Canvas Area (flex-1 ensures controls never overlap or hide the model) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`w-full h-full ${cursorClass}`}
          aria-label="Interactive 3D Perspective Projection Apparatus"
        >
          <Canvas
            frameloop="demand"
            shadows={!isSoftwareGl}
            dpr={isSoftwareGl ? 1 : [1, 2]}
            camera={{ fov: 42, near: 0.1, far: 120, position: [6.4, 4.0, 10.6] }}
            gl={{
              antialias: !isSoftwareGl,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
            }}
            onCreated={({ gl }) => {
              gl.outputColorSpace = THREE.SRGBColorSpace;
              gl.domElement.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                setContextLost(true);
              });
              gl.domElement.addEventListener('webglcontextrestored', () => {
                setContextLost(false);
              });
            }}
          >
            <ApparatusSceneR3F
              yawDeg={yawDeg}
              pitchDeg={pitchDeg}
              zoomDistance={zoomDistance}
              config={config}
              selectedBuildingId={selectedBuildingId}
              selectedCornerId={selectedCornerId}
              hoveredCornerId={hoverInfo?.corner.id ?? null}
              isVanishingHovered={vpHoverInfo !== null}
              isVanishingDragging={isVanishingDragging}
              showStrings={showStrings}
              showProjectedOutlines={showProjectedOutlines}
              showCornerMarkers={showCornerMarkers}
              isSoftwareGl={isSoftwareGl}
              onSnapshotUpdate={onSnapshotUpdate}
              onVanishingPointChange={handleVanishingPointChange}
              onVanishingHoverChange={handleVanishingHoverChange}
              onVanishingDragStateChange={handleVanishingDragStateChange}
              onHoverProjectedPoint={handleHoverProjectedPoint}
              onClickProjectedPoint={handleClickProjectedPoint}
            />
          </Canvas>
        </div>

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0d1219]/95 text-slate-200 z-20">
            <div className="text-center max-w-md px-6">
              <h2 className="text-lg font-semibold mb-2">WebGL Rendering Paused</h2>
              <p className="text-sm text-slate-400">
                Graphics context was suspended by the browser. Restore focus or reload to continue.
              </p>
            </div>
          </div>
        )}

        {/* Hover Tooltip for Vanishing Point O */}
        {vpHoverInfo && !hoverInfo && !isDraggingSetup && (
          <div
            style={{ transform: `translate(${vpHoverInfo.x}px, ${vpHoverInfo.y}px)` }}
            className="pointer-events-none absolute top-0 left-0 z-20 w-64 bg-[#111824] border border-amber-400/75 rounded-lg p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
              <span>Vanishing Point (O)</span>
              <span className="font-mono-tabular">Behind Screen</span>
            </div>
            <div className="mt-1.5 text-[11px] font-mono-tabular text-slate-200">
              Position: ({ox.toFixed(2)}, {oy.toFixed(2)}, {oz.toFixed(2)})
            </div>
            <div className="mt-1.5 pt-1.5 border-t border-slate-800 text-[11px] text-slate-300">
              Drag orb to move X/Y · Hold Shift + Drag for depth Z
            </div>
          </div>
        )}

        {/* Hover Tooltip for Clickable Projected Intersection Points */}
        {hoverInfo && !isDraggingSetup && !isVanishingDragging && (
          <div
            style={{ transform: `translate(${hoverInfo.x}px, ${hoverInfo.y}px)` }}
            className="pointer-events-none absolute top-0 left-0 z-20 w-64 bg-[#111824] border border-sky-400/75 rounded-lg p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <span>{hoverInfo.corner.buildingName}</span>
              <span className="font-mono-tabular text-amber-300">{hoverInfo.corner.label}</span>
            </div>
            <div className="mt-2 space-y-1 text-[11px] font-mono-tabular text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">3D Corner (X, Y, Z)</span>
                <span>
                  ({hoverInfo.corner.opticalCoords[0].toFixed(2)},{' '}
                  {hoverInfo.corner.opticalCoords[1].toFixed(2)},{' '}
                  {hoverInfo.corner.opticalCoords[2].toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Projected (x&prime;, y&prime;)</span>
                <span className="text-sky-300">
                  ({hoverInfo.corner.projectedX.toFixed(3)},{' '}
                  {hoverInfo.corner.projectedY.toFixed(3)})
                </span>
              </div>
            </div>
            <div className="mt-2 pt-1.5 border-t border-slate-800 text-[11px] text-amber-200">
              Click point to open mathematical verification
            </div>
          </div>
        )}

        {/* Minimal 1-line Top-Left Spatial Guide */}
        <div className="pointer-events-none absolute top-3 left-4 z-10 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="text-slate-200 font-medium">3D City → Screen → Vanishing Point</span>
          <span aria-hidden="true">·</span>
          <span>Drag background to rotate</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-300">Drag orb O to move</span>
          <span aria-hidden="true">·</span>
          <span className="text-sky-300">Click screen point to verify</span>
        </div>

        {/* Show Controls button when dock is collapsed */}
        {!dockOpen && (
          <button
            type="button"
            onClick={() => setDockOpen(true)}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#141c27] border border-slate-700 rounded-md hover:bg-[#1c2635] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Show Controls</span>
          </button>
        )}
      </div>

      {/* Dedicated Bottom Control Bar (Outside WebGL Canvas — Never Hides the 3D Model) */}
      {dockOpen && (
        <div className="shrink-0 w-full bg-[#111722] border-t border-slate-800 px-4 py-2.5">
          <div className="mx-auto max-w-[1360px] space-y-2">
            {/* Row 1: Presets, Rotation, Zoom, Vanishing Point Drawer Toggle, Hide Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#0d1219] p-1 rounded-lg border border-slate-800">
                {presets.map((p) => {
                  const isActive =
                    Math.abs(yawDeg - p.yaw) < 1.5 && Math.abs(pitchDeg - p.pitch) < 1.5;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onRotationChange(p.yaw, p.pitch)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="whitespace-nowrap">Yaw</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={0.5}
                    value={yawDeg}
                    onChange={(e) => onRotationChange(Number(e.target.value), pitchDeg)}
                    className="lab-slider w-20"
                  />
                  <span className="font-mono-tabular w-11 text-right text-sky-300">
                    {yawDeg.toFixed(0)}°
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="whitespace-nowrap">Pitch</span>
                  <input
                    type="range"
                    min={-65}
                    max={65}
                    step={0.5}
                    value={pitchDeg}
                    onChange={(e) => onRotationChange(yawDeg, Number(e.target.value))}
                    className="lab-slider w-20"
                  />
                  <span className="font-mono-tabular w-10 text-right text-sky-300">
                    {pitchDeg.toFixed(0)}°
                  </span>
                </label>

                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                  <button
                    type="button"
                    onClick={() =>
                      onZoomChange(Math.max(7.0, Number((zoomDistance - 1.5).toFixed(1))))
                    }
                    aria-label="Zoom camera in"
                    className="p-1.5 rounded-md bg-[#0d1219] border border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={7.0}
                    max={24}
                    step={0.2}
                    value={zoomDistance}
                    onChange={(e) => onZoomChange(Number(e.target.value))}
                    aria-label="Camera zoom distance"
                    className="lab-slider w-16"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onZoomChange(Math.min(24, Number((zoomDistance + 1.5).toFixed(1))))
                    }
                    aria-label="Zoom camera out"
                    className="p-1.5 rounded-md bg-[#0d1219] border border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white transition-colors"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVpPanelOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    vpPanelOpen
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                      : 'bg-[#0d1219] border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Move3d className="w-3.5 h-3.5" />
                  <span>Vanishing Point</span>
                </button>
                <button
                  type="button"
                  onClick={onResetAll}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#0d1219] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-[#0d1219] border border-slate-800 text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
                  title="Hide Controls (H)"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Hide</span>
                </button>
              </div>
            </div>

            {/* Expandable Vanishing Point Controls (Strictly Constrained Behind Screen) */}
            {vpPanelOpen && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2 border-t border-slate-800 text-xs">
                <label className="flex flex-col gap-1 text-slate-300">
                  <div className="flex justify-between">
                    <span>Vanishing Point X (O_x)</span>
                    <span className="font-mono-tabular text-amber-300">
                      {ox.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={VANISHING_BOUNDS.minX}
                    max={VANISHING_BOUNDS.maxX}
                    step={0.05}
                    value={ox}
                    onChange={(e) =>
                      handleVanishingPointChange([Number(e.target.value), oy, oz])
                    }
                    className="lab-slider w-full"
                  />
                </label>

                <label className="flex flex-col gap-1 text-slate-300">
                  <div className="flex justify-between">
                    <span>Vanishing Point Y (O_y)</span>
                    <span className="font-mono-tabular text-amber-300">
                      {oy.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={VANISHING_BOUNDS.minY}
                    max={VANISHING_BOUNDS.maxY}
                    step={0.05}
                    value={oy}
                    onChange={(e) =>
                      handleVanishingPointChange([ox, Number(e.target.value), oz])
                    }
                    className="lab-slider w-full"
                  />
                </label>

                <label className="flex flex-col gap-1 text-slate-300">
                  <div className="flex justify-between">
                    <span>Depth Behind Screen (O_z ≥ {minAllowedZ}m)</span>
                    <span className="font-mono-tabular text-amber-300">
                      {oz.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={minAllowedZ}
                    max={VANISHING_BOUNDS.maxZ}
                    step={0.05}
                    value={oz}
                    onChange={(e) =>
                      handleVanishingPointChange([ox, oy, Number(e.target.value)])
                    }
                    className="lab-slider w-full"
                  />
                </label>
              </div>
            )}

            {/* Row 2: Building Focus, Layer Toggles, and Live Selected Point Readout */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    onSelectBuilding(null);
                    onSelectCorner(null);
                  }}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    !selectedBuildingId && !selectedCornerId
                      ? 'bg-slate-200 text-slate-950'
                      : 'text-slate-300 hover:text-white bg-[#0d1219] border border-slate-800'
                  }`}
                >
                  All City
                </button>
                {CITY_BUILDINGS.map((b) => {
                  const active = selectedBuildingId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onSelectBuilding(active ? null : b.id);
                        onSelectCorner(null);
                      }}
                      className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white bg-[#0d1219] border border-slate-800'
                      }`}
                    >
                      {b.name}
                    </button>
                  );
                })}
              </div>

              {activeCorner && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-slate-300">
                  <span className="font-sans font-semibold text-amber-300">
                    {activeCorner.label}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-sky-300">
                    (x&prime;: {activeCorner.projectedX.toFixed(2)}, y&prime;:{' '}
                    {activeCorner.projectedY.toFixed(2)})
                  </span>
                  <span className="text-slate-600">·</span>
                  <span>f = {snapshot.focalDistance.toFixed(2)}m</span>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleStrings}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    showStrings
                      ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                      : 'bg-[#0d1219] border-slate-800 text-slate-400'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Rays</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleOutlines}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    showProjectedOutlines
                      ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                      : 'bg-[#0d1219] border-slate-800 text-slate-400'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Outlines</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleCorners}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    showCornerMarkers
                      ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                      : 'bg-[#0d1219] border-slate-800 text-slate-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Corners</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
