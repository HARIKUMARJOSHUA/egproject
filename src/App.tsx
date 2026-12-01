import { useCallback, useEffect, useState } from 'react';
import * as THREE from 'three';
import { ApparatusViewport } from './components/ApparatusViewport';
import { MathVerificationView } from './components/MathVerificationView';
import {
  ApparatusConfig,
  ApparatusSyncSnapshot,
  buildMatrixFromAngles,
  computeSynchronizedProjection,
  CornerProjectionResult,
  DEFAULT_APPARATUS_CONFIG,
} from './math/projectionEngine';

type ViewMode = 'apparatus' | 'split' | 'verification';

const INITIAL_YAW_DEG = -32;
const INITIAL_PITCH_DEG = 12;
const INITIAL_ZOOM = 13.0;
const INITIAL_CORNER_ID = 'alpha_AC_T1';

function computeInitialSnapshot(
  yawDeg: number,
  pitchDeg: number,
  config: ApparatusConfig,
): ApparatusSyncSnapshot {
  const yawRad = THREE.MathUtils.degToRad(yawDeg);
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const mat = buildMatrixFromAngles(yawRad, pitchRad);
  return computeSynchronizedProjection(mat, yawRad, pitchRad, config);
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('apparatus');
  const [yawDeg, setYawDeg] = useState<number>(INITIAL_YAW_DEG);
  const [pitchDeg, setPitchDeg] = useState<number>(INITIAL_PITCH_DEG);
  const [zoomDistance, setZoomDistance] = useState<number>(INITIAL_ZOOM);
  const [config, setConfig] = useState<ApparatusConfig>(DEFAULT_APPARATUS_CONFIG);

  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedCornerId, setSelectedCornerId] = useState<string | null>(INITIAL_CORNER_ID);
  const [showStrings, setShowStrings] = useState<boolean>(true);
  const [showProjectedOutlines, setShowProjectedOutlines] = useState<boolean>(true);
  const [showCornerMarkers, setShowCornerMarkers] = useState<boolean>(true);

  const [snapshot, setSnapshot] = useState<ApparatusSyncSnapshot>(() =>
    computeInitialSnapshot(INITIAL_YAW_DEG, INITIAL_PITCH_DEG, DEFAULT_APPARATUS_CONFIG),
  );

  // Keep mathematical snapshot synchronized when Page 2 is active
  useEffect(() => {
    if (viewMode === 'verification') {
      setSnapshot(computeInitialSnapshot(yawDeg, pitchDeg, config));
    }
  }, [viewMode, yawDeg, pitchDeg, config]);

  const handleRotationChange = useCallback((nextYaw: number, nextPitch: number) => {
    setYawDeg(nextYaw);
    setPitchDeg(nextPitch);
  }, []);

  const handleResetAll = useCallback(() => {
    setYawDeg(INITIAL_YAW_DEG);
    setPitchDeg(INITIAL_PITCH_DEG);
    setZoomDistance(INITIAL_ZOOM);
    setConfig(DEFAULT_APPARATUS_CONFIG);
    setSelectedBuildingId(null);
    setSelectedCornerId(INITIAL_CORNER_ID);
    setShowStrings(true);
    setShowProjectedOutlines(true);
    setShowCornerMarkers(true);
  }, []);

  const handleSelectCorner = useCallback((cornerId: string | null) => {
    setSelectedCornerId(cornerId);
  }, []);

  // Clicking a projected intersection point on the 3D screen transfers its exact
  // coordinates & corner ID and opens the Mathematical Concept & Verification page.
  const handleInspectCornerInMathPage = useCallback(
    (corner: CornerProjectionResult) => {
      setSelectedCornerId(corner.id);
      setSelectedBuildingId(null);
      setSnapshot(computeInitialSnapshot(yawDeg, pitchDeg, config));
      setViewMode('verification');
    },
    [yawDeg, pitchDeg, config],
  );

  const handleBackTo3D = useCallback(() => {
    setViewMode('apparatus');
  }, []);

  const navItems: Array<{ id: ViewMode; label: string }> = [
    { id: 'apparatus', label: '3D Setup' },
    { id: 'split', label: 'Split View' },
    { id: 'verification', label: 'Math Verification' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0d1219] text-[#eef2f7]">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="shrink-0 h-14 flex items-center justify-between gap-8 px-6 border-b border-slate-800 bg-[#0d1219]">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => setViewMode('apparatus')}
          className="text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-sky-300 transition-colors text-left"
        >
          Optica Projection
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-6" aria-label="Workspace pages">
          {navItems.map((item) => {
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewMode(item.id)}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-white border-sky-400'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleResetAll}
            className="px-4 py-1.5 text-xs font-medium text-slate-950 bg-sky-400 rounded-md hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            Reset Setup
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {viewMode === 'apparatus' && (
          <div className="w-full h-full">
            <ApparatusViewport
              yawDeg={yawDeg}
              pitchDeg={pitchDeg}
              zoomDistance={zoomDistance}
              config={config}
              selectedBuildingId={selectedBuildingId}
              selectedCornerId={selectedCornerId}
              showStrings={showStrings}
              showProjectedOutlines={showProjectedOutlines}
              showCornerMarkers={showCornerMarkers}
              snapshot={snapshot}
              onRotationChange={handleRotationChange}
              onZoomChange={setZoomDistance}
              onSelectBuilding={setSelectedBuildingId}
              onSelectCorner={handleSelectCorner}
              onInspectCornerInMathPage={handleInspectCornerInMathPage}
              onToggleStrings={() => setShowStrings((v) => !v)}
              onToggleOutlines={() => setShowProjectedOutlines((v) => !v)}
              onToggleCorners={() => setShowCornerMarkers((v) => !v)}
              onConfigChange={setConfig}
              onResetAll={handleResetAll}
              onSnapshotUpdate={setSnapshot}
            />
          </div>
        )}

        {viewMode === 'split' && (
          <div className="w-full h-full grid grid-cols-1 lg:grid-cols-12 min-h-0">
            <div className="lg:col-span-7 h-[52vh] lg:h-full border-b lg:border-b-0 lg:border-r border-slate-800 min-h-0">
              <ApparatusViewport
                yawDeg={yawDeg}
                pitchDeg={pitchDeg}
                zoomDistance={zoomDistance}
                config={config}
                selectedBuildingId={selectedBuildingId}
                selectedCornerId={selectedCornerId}
                showStrings={showStrings}
                showProjectedOutlines={showProjectedOutlines}
                showCornerMarkers={showCornerMarkers}
                snapshot={snapshot}
                onRotationChange={handleRotationChange}
                onZoomChange={setZoomDistance}
                onSelectBuilding={setSelectedBuildingId}
                onSelectCorner={handleSelectCorner}
                onInspectCornerInMathPage={handleInspectCornerInMathPage}
                onToggleStrings={() => setShowStrings((v) => !v)}
                onToggleOutlines={() => setShowProjectedOutlines((v) => !v)}
                onToggleCorners={() => setShowCornerMarkers((v) => !v)}
                onConfigChange={setConfig}
                onResetAll={handleResetAll}
                onSnapshotUpdate={setSnapshot}
              />
            </div>
            <div className="lg:col-span-5 h-[48vh] lg:h-full min-h-0">
              <MathVerificationView
                snapshot={snapshot}
                config={config}
                selectedBuildingId={selectedBuildingId}
                selectedCornerId={selectedCornerId}
                compact
                onSelectBuilding={setSelectedBuildingId}
                onSelectCorner={handleSelectCorner}
                onRotationChange={handleRotationChange}
                onResetAll={handleResetAll}
              />
            </div>
          </div>
        )}

        {viewMode === 'verification' && (
          <div className="w-full h-full min-h-0">
            <MathVerificationView
              snapshot={snapshot}
              config={config}
              selectedBuildingId={selectedBuildingId}
              selectedCornerId={selectedCornerId}
              onSelectBuilding={setSelectedBuildingId}
              onSelectCorner={handleSelectCorner}
              onRotationChange={handleRotationChange}
              onResetAll={handleResetAll}
              onBackTo3D={handleBackTo3D}
            />
          </div>
        )}
      </main>
    </div>
  );
}
