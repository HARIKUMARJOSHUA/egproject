import React, { useMemo } from 'react';
import { ArrowLeft, CheckCircle2, AlertTriangle, Download, RotateCcw } from 'lucide-react';
import {
  ApparatusConfig,
  ApparatusSyncSnapshot,
  CITY_BUILDINGS,
} from '../math/projectionEngine';

export interface MathVerificationViewProps {
  snapshot: ApparatusSyncSnapshot;
  config: ApparatusConfig;
  selectedBuildingId: string | null;
  selectedCornerId: string | null;
  compact?: boolean;
  onSelectBuilding: (buildingId: string | null) => void;
  onSelectCorner: (cornerId: string | null) => void;
  onRotationChange: (yawDeg: number, pitchDeg: number) => void;
  onResetAll: () => void;
  onBackTo3D?: () => void;
}

const fmt = (n: number, decimals = 4): string => {
  const cleaned = Math.abs(n) < 1e-7 ? 0 : n;
  return cleaned.toFixed(decimals);
};

const fmtVec = (v: [number, number, number], decimals = 3): string =>
  `(${fmt(v[0], decimals)}, ${fmt(v[1], decimals)}, ${fmt(v[2], decimals)})`;

export const MathVerificationView: React.FC<MathVerificationViewProps> = ({
  snapshot,
  selectedBuildingId,
  selectedCornerId,
  compact = false,
  onSelectBuilding,
  onSelectCorner,
  onRotationChange,
  onResetAll,
  onBackTo3D,
}) => {
  const activeCorner = useMemo(() => {
    return (
      snapshot.corners.find((c) => c.id === selectedCornerId) ??
      snapshot.corners.find((c) => c.buildingId === selectedBuildingId) ??
      snapshot.corners[0]
    );
  }, [snapshot.corners, selectedCornerId, selectedBuildingId]);

  const filteredCorners = useMemo(() => {
    if (!selectedBuildingId) return snapshot.corners;
    return snapshot.corners.filter((c) => c.buildingId === selectedBuildingId);
  }, [snapshot.corners, selectedBuildingId]);

  const handleDownloadCsv = () => {
    const header = [
      'Corner_ID',
      'Label',
      'Building',
      'Optical_X',
      'Optical_Y',
      'Optical_Z',
      'Focal_f',
      'Formula_xPrime',
      'Formula_yPrime',
      'Ray_t',
      'Ray_xPrime',
      'Ray_yPrime',
      'World_X',
      'World_Y',
      'World_Z',
      'Agreement_Delta',
    ];
    const rows = filteredCorners.map((c) => [
      c.id,
      c.label,
      c.buildingName,
      fmt(c.opticalCoords[0], 5),
      fmt(c.opticalCoords[1], 5),
      fmt(c.opticalCoords[2], 5),
      fmt(snapshot.focalDistance, 5),
      fmt(c.formulaProjectedX, 6),
      fmt(c.formulaProjectedY, 6),
      fmt(c.rayParameterT, 6),
      fmt(c.projectedX, 6),
      fmt(c.projectedY, 6),
      fmt(c.worldPos[0], 5),
      fmt(c.worldPos[1], 5),
      fmt(c.worldPos[2], 5),
      c.agreementDelta.toExponential(3),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `perspective_verification_yaw_${Math.round(snapshot.rotationDeg.yaw)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG Screen Blueprint Coordinate Mapping
  const svgW = 680;
  const svgH = 340;
  const pad = 28;
  const plotW = svgW - pad * 2;
  const plotH = svgH - pad * 2;
  const halfScreenW = snapshot.screenWidth / 2;
  const halfScreenH = snapshot.screenHeight / 2;

  const toSvgX = (x: number) => pad + ((x + halfScreenW) / snapshot.screenWidth) * plotW;
  const toSvgY = (y: number) => pad + ((halfScreenH - y) / snapshot.screenHeight) * plotH;

  // Step-by-step numbers for activeCorner
  const [optX, optY, optZ] = activeCorner ? activeCorner.opticalCoords : [0, 0, 1];
  const f = snapshot.focalDistance;
  const numerX = f * optX;
  const numerY = f * optY;
  const oxOffset = snapshot.localProjectionPoint[0] - snapshot.localScreenCenter[0];
  const oyOffset = snapshot.localProjectionPoint[1] - snapshot.localScreenCenter[1];
  const hasAxisOffset = Math.abs(oxOffset) > 1e-6 || Math.abs(oyOffset) > 1e-6;

  // World-space ray-plane dot products for activeCorner
  const diffSO: [number, number, number] = [
    snapshot.worldScreenCenter[0] - snapshot.worldProjectionPoint[0],
    snapshot.worldScreenCenter[1] - snapshot.worldProjectionPoint[1],
    snapshot.worldScreenCenter[2] - snapshot.worldProjectionPoint[2],
  ];
  const rayNumer =
    diffSO[0] * snapshot.worldScreenNormal[0] +
    diffSO[1] * snapshot.worldScreenNormal[1] +
    diffSO[2] * snapshot.worldScreenNormal[2];
  const rayDenom = activeCorner
    ? activeCorner.rayDirWorld[0] * snapshot.worldScreenNormal[0] +
      activeCorner.rayDirWorld[1] * snapshot.worldScreenNormal[1] +
      activeCorner.rayDirWorld[2] * snapshot.worldScreenNormal[2]
    : 1;

  const tolerance = 1e-5;
  const isVerified = activeCorner ? activeCorner.agreementDelta < tolerance : true;

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0d1219] text-[#eef2f7]">
      <div
        className={`mx-auto ${
          compact ? 'px-5 py-5 max-w-full' : 'px-6 py-7 max-w-[1280px]'
        } space-y-6`}
      >
        {/* Top Header with Back Button & Live Synchronized Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-start gap-4">
            {onBackTo3D && (
              <button
                type="button"
                onClick={onBackTo3D}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#141c27] border border-slate-700 rounded-md text-slate-100 hover:bg-[#1c2635] hover:border-sky-400/60 transition-colors whitespace-nowrap shrink-0 mt-0.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to 3D Setup</span>
              </button>
            )}
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
                Mathematical Concept and Verification
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Selected: {activeCorner?.buildingName} ({activeCorner?.label})</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Yaw {fmt(snapshot.rotationDeg.yaw, 1)}°
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Pitch {fmt(snapshot.rotationDeg.pitch, 1)}°
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Inspect Point</span>
              <select
                value={activeCorner?.id ?? ''}
                onChange={(e) => onSelectCorner(e.target.value)}
                className="bg-[#141c27] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-sky-400"
              >
                {snapshot.corners.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} — {c.buildingName}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Yaw</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={0.5}
                value={snapshot.rotationDeg.yaw}
                onChange={(e) =>
                  onRotationChange(Number(e.target.value), snapshot.rotationDeg.pitch)
                }
                className="lab-slider w-20"
              />
              <span className="font-mono-tabular w-12 text-right text-sky-300">
                {fmt(snapshot.rotationDeg.yaw, 0)}°
              </span>
            </label>

            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#141c27] border border-slate-700 rounded-md text-slate-200 hover:bg-[#1c2635] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* 1. Introduction & 2. Selected Point Information */}
        <div className={`grid gap-6 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
          {/* Introduction + Formula + Sign Convention */}
          <div
            className={`${
              compact ? '' : 'lg:col-span-6'
            } bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-5`}
          >
            <div>
              <h2 className="text-sm font-semibold text-white">
                01. Introduction to Perspective Projection
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Perspective projection is a method of representing a three-dimensional object on a
                two-dimensional plane by drawing straight projection rays from a common projection
                centre through the object to the projection plane.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                02. Pinhole Perspective Projection Formula
              </h2>
              <div className="bg-[#0d1219] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-around gap-4 font-mono-tabular text-base text-sky-300">
                <span>x&prime; = fX / Z</span>
                <span>y&prime; = fY / Z</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-300">
                <div><span className="font-mono-tabular text-white">X</span> — horizontal coordinate from O</div>
                <div><span className="font-mono-tabular text-white">x&prime;</span> — projected horizontal screen coord</div>
                <div><span className="font-mono-tabular text-white">Y</span> — vertical coordinate from O</div>
                <div><span className="font-mono-tabular text-white">y&prime;</span> — projected vertical screen coord</div>
                <div><span className="font-mono-tabular text-white">Z</span> — positive depth along viewing axis</div>
                <div><span className="font-mono-tabular text-white">f</span> — focal distance (O to screen)</div>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                <strong className="text-slate-200">Coordinate &amp; Sign Convention:</strong> The
                apparatus is arranged as{' '}
                <span className="text-slate-200">City → Screen → Vanishing Point</span>. The optical
                frame has its origin at the vanishing point{' '}
                <span className="font-mono-tabular text-amber-300">O</span> behind the screen, with
                the viewing axis pointing along <span className="font-mono-tabular">-Z_local</span>{' '}
                through the projection screen toward the 3D city in front. Thus focal distance{' '}
                <span className="font-mono-tabular">f = z_O - z_S &gt; 0</span>, corner depth{' '}
                <span className="font-mono-tabular">Z = z_O - z_D &gt; f &gt; 0</span>, horizontal
                offset <span className="font-mono-tabular">X = x_D - x_O</span> (right positive),
                and vertical offset <span className="font-mono-tabular">Y = y_D - y_O</span> (upward
                positive).
              </p>
            </div>
          </div>

          {/* Selected Point Information */}
          {activeCorner && (
            <div
              className={`${
                compact ? '' : 'lg:col-span-6'
              } bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-4`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  03. Selected Point Information
                </h2>
                <span className="text-xs font-mono-tabular text-amber-300">
                  {activeCorner.buildingName} · {activeCorner.label}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Selected Building &amp; Corner</span>
                  <span className="font-medium text-white">
                    {activeCorner.buildingName} ({activeCorner.label})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Optical-Frame 3D Coordinates (X, Y, Z)</span>
                  <span className="font-mono-tabular text-white">
                    {fmtVec(activeCorner.opticalCoords, 4)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Apparatus-Local Corner D_local</span>
                  <span className="font-mono-tabular text-slate-300">
                    {fmtVec(activeCorner.localPos, 3)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Rotated World Corner D_world</span>
                  <span className="font-mono-tabular text-slate-300">
                    {fmtVec(activeCorner.worldPos, 3)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Projection Centre O (Local / World)</span>
                  <span className="font-mono-tabular text-amber-300">
                    {fmtVec(snapshot.localProjectionPoint, 2)} /{' '}
                    {fmtVec(snapshot.worldProjectionPoint, 2)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Projection Screen S &amp; Focal Distance f</span>
                  <span className="font-mono-tabular text-sky-300">
                    {fmtVec(snapshot.localScreenCenter, 2)} · f = {fmt(f, 3)} m
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-400">Calculated Projected Coordinates (x&prime;, y&prime;)</span>
                  <span className="font-mono-tabular text-sm font-semibold text-amber-300">
                    ({fmt(activeCorner.projectedX, 4)}, {fmt(activeCorner.projectedY, 4)})
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. Step-by-Step Calculation & 5. Mathematical Verification */}
        {activeCorner && (
          <div className={`grid gap-6 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
            {/* 6-Step Calculation */}
            <div
              className={`${
                compact ? '' : 'lg:col-span-7'
              } bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-4`}
            >
              <h2 className="text-sm font-semibold text-white">
                04. Step-by-Step Calculation — {activeCorner.label}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">Step 1 · Original Coordinates</div>
                  <div className="font-mono-tabular text-slate-200">
                    X = {fmt(optX, 4)}, Y = {fmt(optY, 4)}
                  </div>
                  <div className="font-mono-tabular text-slate-200">
                    Z = {fmt(optZ, 4)}, f = {fmt(f, 4)}
                  </div>
                </div>

                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">Step 2 · Projection Equations</div>
                  <div className="font-mono-tabular text-sky-300">
                    x&prime; = (f · X) / Z{hasAxisOffset ? ' + (x_O - x_S)' : ''}
                  </div>
                  <div className="font-mono-tabular text-sky-300">
                    y&prime; = (f · Y) / Z{hasAxisOffset ? ' + (y_O - y_S)' : ''}
                  </div>
                </div>

                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">Step 3 · Substitute Values</div>
                  <div className="font-mono-tabular text-slate-200">
                    x&prime; = ({fmt(f, 3)} × {fmt(optX, 3)}) / {fmt(optZ, 3)}
                    {hasAxisOffset ? ` + (${fmt(oxOffset, 3)})` : ''}
                  </div>
                  <div className="font-mono-tabular text-slate-200">
                    y&prime; = ({fmt(f, 3)} × {fmt(optY, 3)}) / {fmt(optZ, 3)}
                    {hasAxisOffset ? ` + (${fmt(oyOffset, 3)})` : ''}
                  </div>
                </div>

                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">Step 4 · Intermediate Quotient</div>
                  <div className="font-mono-tabular text-slate-200">
                    x&prime; = {fmt(numerX, 4)} / {fmt(optZ, 4)}
                    {hasAxisOffset ? ` + (${fmt(oxOffset, 3)})` : ''}
                  </div>
                  <div className="font-mono-tabular text-slate-200">
                    y&prime; = {fmt(numerY, 4)} / {fmt(optZ, 4)}
                    {hasAxisOffset ? ` + (${fmt(oyOffset, 3)})` : ''}
                  </div>
                </div>

                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">Step 5 · Final Projected Coordinates</div>
                  <div className="font-mono-tabular text-amber-300 text-sm font-semibold">
                    x&prime; = {fmt(activeCorner.formulaProjectedX, 5)}
                  </div>
                  <div className="font-mono-tabular text-amber-300 text-sm font-semibold">
                    y&prime; = {fmt(activeCorner.formulaProjectedY, 5)}
                  </div>
                </div>

                <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-slate-400 font-medium">
                    Step 6 · 3D Ray-Plane Intersection
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    t = {fmt(rayNumer, 3)} / {fmt(rayDenom, 3)} = {fmt(activeCorner.rayParameterT, 5)}
                  </div>
                  <div className="font-mono-tabular text-sky-300 text-sm font-semibold">
                    (x&prime;, y&prime;) = ({fmt(activeCorner.projectedX, 5)},{' '}
                    {fmt(activeCorner.projectedY, 5)})
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Mathematical Verification Box */}
            <div
              className={`${
                compact ? '' : 'lg:col-span-5'
              } bg-[#131a24] border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4`}
            >
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-white">
                  05. Mathematical Verification
                </h2>

                <div className="space-y-2.5 text-xs">
                  <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                    <span className="text-slate-400">Perspective Equations (fX/Z, fY/Z)</span>
                    <span className="font-mono-tabular text-amber-300 font-medium">
                      ({fmt(activeCorner.formulaProjectedX, 5)},{' '}
                      {fmt(activeCorner.formulaProjectedY, 5)})
                    </span>
                  </div>

                  <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                    <span className="text-slate-400">3D Ray-Screen Intersection P(t)</span>
                    <span className="font-mono-tabular text-sky-300 font-medium">
                      ({fmt(activeCorner.projectedX, 5)}, {fmt(activeCorner.projectedY, 5)})
                    </span>
                  </div>

                  <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                    <span className="text-slate-400">Coordinate Difference |Δ|</span>
                    <span className="font-mono-tabular text-slate-200">
                      {activeCorner.agreementDelta.toExponential(3)}
                    </span>
                  </div>

                  <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                    <span className="text-slate-400">Plane Orthogonality |N · (P - S)|</span>
                    <span className="font-mono-tabular text-slate-200">
                      {activeCorner.planeResidual.toExponential(3)}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className={`rounded-lg border px-4 py-3 flex items-start gap-2.5 text-xs ${
                  isVerified
                    ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                }`}
              >
                {isVerified ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">
                    {isVerified
                      ? 'Verified: Exact Agreement'
                      : 'Discrepancy Detected'}
                  </div>
                  <div className="mt-0.5 text-slate-300">
                    {isVerified
                      ? 'Both the pinhole perspective equations and 3D world-space ray-plane intersection agree within numerical tolerance (< 1e-5).'
                      : `Difference of ${activeCorner.agreementDelta.toFixed(
                          5,
                        )} exceeds tolerance; verify optical axis alignment.`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive 2D Projected Screen Plot + Synchronized Rotation Matrix */}
        <div className={`grid gap-6 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
          <div
            className={`${
              compact ? '' : 'lg:col-span-7'
            } bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Projected Screen Blueprint (x&prime;, y&prime;)
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  Click any projected corner node to inspect its derivation above.
                </div>
              </div>
              <div className="text-xs font-mono-tabular text-slate-400">
                Screen {fmt(snapshot.screenWidth, 1)} × {fmt(snapshot.screenHeight, 1)} m
              </div>
            </div>

            <div className="w-full bg-[#0d1219] border border-slate-800/90 rounded-lg overflow-hidden">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto block"
                role="img"
                aria-label="Live 2D projected outlines on optical screen"
              >
                {[-3.5, -3, -2.5, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map(
                  (gx) => (
                    <line
                      key={`vx-${gx}`}
                      x1={toSvgX(gx)}
                      y1={pad}
                      x2={toSvgX(gx)}
                      y2={svgH - pad}
                      stroke={Number.isInteger(gx) ? '#233247' : '#172130'}
                      strokeWidth={Number.isInteger(gx) ? 1.2 : 0.8}
                    />
                  ),
                )}
                {[-1.5, -1, -0.5, 0.5, 1, 1.5].map((gy) => (
                  <line
                    key={`hy-${gy}`}
                    x1={pad}
                    y1={toSvgY(gy)}
                    x2={svgW - pad}
                    y2={toSvgY(gy)}
                    stroke={Number.isInteger(gy) ? '#233247' : '#172130'}
                    strokeWidth={Number.isInteger(gy) ? 1.2 : 0.8}
                  />
                ))}

                <line
                  x1={pad}
                  y1={toSvgY(0)}
                  x2={svgW - pad}
                  y2={toSvgY(0)}
                  stroke="#38bdf8"
                  strokeOpacity={0.55}
                  strokeWidth={1.5}
                />
                <line
                  x1={toSvgX(0)}
                  y1={pad}
                  x2={toSvgX(0)}
                  y2={svgH - pad}
                  stroke="#38bdf8"
                  strokeOpacity={0.55}
                  strokeWidth={1.5}
                />
                <rect
                  x={pad}
                  y={pad}
                  width={plotW}
                  height={plotH}
                  fill="none"
                  stroke="#475569"
                  strokeWidth={1.5}
                />

                {[-3, -2, -1, 1, 2, 3].map((tx) => (
                  <text
                    key={`tx-${tx}`}
                    x={toSvgX(tx)}
                    y={toSvgY(0) + 14}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tx > 0 ? `+${tx}` : tx}
                  </text>
                ))}
                {[-1, 1].map((ty) => (
                  <text
                    key={`ty-${ty}`}
                    x={toSvgX(0) + 8}
                    y={toSvgY(ty) + 3}
                    textAnchor="start"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {ty > 0 ? `+${ty}` : ty}
                  </text>
                ))}

                {/* Principal Optical Axis Marker (Vanishing Point O projected onto screen) */}
                <g>
                  <circle
                    cx={toSvgX(snapshot.principalScreenPoint[0])}
                    cy={toSvgY(snapshot.principalScreenPoint[1])}
                    r={6}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={1.4}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={toSvgX(snapshot.principalScreenPoint[0])}
                    cy={toSvgY(snapshot.principalScreenPoint[1])}
                    r={2}
                    fill="#f59e0b"
                  />
                </g>

                {snapshot.edges.map((edge, idx) => {
                  if (!edge.valid) return null;
                  const isBldg =
                    !selectedBuildingId || selectedBuildingId === edge.buildingId;
                  const isCornerEdge =
                    activeCorner &&
                    (edge.fromCornerId === activeCorner.id ||
                      edge.toCornerId === activeCorner.id);
                  return (
                    <line
                      key={`${edge.fromCornerId}-${edge.toCornerId}-${idx}`}
                      x1={toSvgX(edge.fromProjected[0])}
                      y1={toSvgY(edge.fromProjected[1])}
                      x2={toSvgX(edge.toProjected[0])}
                      y2={toSvgY(edge.toProjected[1])}
                      stroke={
                        isCornerEdge
                          ? '#fbbf24'
                          : isBldg
                          ? '#7dd3fc'
                          : '#334155'
                      }
                      strokeWidth={isCornerEdge ? 2.2 : isBldg ? 1.5 : 1}
                      strokeOpacity={isBldg ? 0.92 : 0.45}
                    />
                  );
                })}

                {snapshot.corners.map((corner) => {
                  const isSel = activeCorner?.id === corner.id;
                  const isBldg =
                    !selectedBuildingId || selectedBuildingId === corner.buildingId;
                  const sx = toSvgX(corner.projectedX);
                  const sy = toSvgY(corner.projectedY);
                  return (
                    <g
                      key={corner.id}
                      onClick={() => onSelectCorner(corner.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={sx}
                        cy={sy}
                        r={isSel ? 5.5 : isBldg ? 3.5 : 2.5}
                        fill={isSel ? '#fbbf24' : isBldg ? '#38bdf8' : '#475569'}
                        stroke="#0d1219"
                        strokeWidth={1.2}
                      />
                      {isSel && (
                        <text
                          x={sx + 8}
                          y={sy - 7}
                          fill="#fde68a"
                          fontSize="11"
                          fontWeight="600"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {corner.label} ({fmt(corner.projectedX, 2)},{' '}
                          {fmt(corner.projectedY, 2)})
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Synchronized World Frame State */}
          <div
            className={`${
              compact ? '' : 'lg:col-span-5'
            } bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-4`}
          >
            <div>
              <h2 className="text-sm font-semibold text-white">
                Synchronized World Frame State
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Common parent rotation matrix R and transformed optical vectors.
              </p>
            </div>

            <div className="bg-[#0d1219] border border-slate-800 rounded-lg p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Apparatus Rotation Matrix R</span>
                <span className="font-mono-tabular text-slate-300">det(R) = +1.000</span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono-tabular text-xs text-sky-300 text-right">
                {snapshot.rotationMatrix.map((val, idx) => (
                  <div
                    key={idx}
                    className="bg-[#131a24] border border-slate-800/80 rounded px-2 py-1.5"
                  >
                    {fmt(val, 4)}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-800">
                <span className="text-slate-400">World Projection Centre O</span>
                <span className="font-mono-tabular text-amber-300">
                  {fmtVec(snapshot.worldProjectionPoint, 3)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-800">
                <span className="text-slate-400">World Screen Centre S</span>
                <span className="font-mono-tabular text-sky-300">
                  {fmtVec(snapshot.worldScreenCenter, 3)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-800">
                <span className="text-slate-400">World Screen Normal N</span>
                <span className="font-mono-tabular text-emerald-300">
                  {fmtVec(snapshot.worldScreenNormal, 4)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-400">Max Coplanarity Residual</span>
                <span className="font-mono-tabular text-emerald-300">
                  {snapshot.maxPlaneResidual.toExponential(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Complete Corner Ledger */}
        <div className="bg-[#131a24] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Complete Building Corner Ledger ({filteredCorners.length} points)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any row to inspect its step-by-step calculation and highlight its ray.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onSelectBuilding(null)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    !selectedBuildingId
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-[#0d1219] border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  All
                </button>
                {CITY_BUILDINGS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      onSelectBuilding(selectedBuildingId === b.id ? null : b.id)
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedBuildingId === b.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-[#0d1219] border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0d1219] border border-slate-700 rounded-md text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0d1219] text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Corner</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Building</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Optical (X, Y, Z)</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Ray t</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Formula (x&prime;, y&prime;)</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Ray-Plane (x&prime;, y&prime;)</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 font-mono-tabular">
                {filteredCorners.map((c) => {
                  const isSel = activeCorner?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => onSelectCorner(c.id)}
                      className={`cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-amber-500/10 text-amber-100'
                          : 'hover:bg-slate-800/40 text-slate-300'
                      }`}
                    >
                      <td className="py-2 px-3 font-semibold whitespace-nowrap text-white">
                        {c.label}
                      </td>
                      <td className="py-2 px-3 font-sans whitespace-nowrap text-slate-400">
                        {c.buildingName}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {fmtVec(c.opticalCoords, 3)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-sky-300">
                        {fmt(c.rayParameterT, 4)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-amber-300">
                        ({fmt(c.formulaProjectedX, 4)}, {fmt(c.formulaProjectedY, 4)})
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-sky-300">
                        ({fmt(c.projectedX, 4)}, {fmt(c.projectedY, 4)})
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-emerald-400">
                        {c.agreementDelta.toExponential(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
