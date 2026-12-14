import React from 'react';
import { CameraParams, CalculationResults } from '../types';
import { Vector3 } from 'three';
import { focusPlanes, sectionVertices, viewPlanes, volumeVertices } from '../services/frustum';
import type { RangeReport } from '../services/workingRange';

type Point = [number, number];

// Project all clipped vertices and trace the convex silhouette in screen coordinates.
function outline(points: Point[]) {
  if (points.length < 3) return '';
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  const chain = (ordered: Point[]) => {
    const result: Point[] = [];
    for (const p of ordered) {
      while (result.length >= 2) {
        const [a, b] = result.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0])) break;
        result.pop();
      }
      result.push(p);
    }
    result.pop();
    return result;
  };
  return [...chain(sorted), ...chain([...sorted].reverse())].map(p => p.join(',')).join(' ');
}

interface Props {
  observation: RangeReport['observation'];
  params: CameraParams;
  results: CalculationResults;
}

const FOVVisualization: React.FC<Props> = ({ params, results, observation }) => {
  const svgWidth = 800;
  const svgHeight = 550;
  const startX = 85;
  const rightMargin = 65;
  const availableWidth = svgWidth - startX - rightMargin;

  // Vertical safe drawing area between top annotation cards (y=20..108) and bottom depth axis (y=502)
  const topBound = 132;
  const bottomBound = 482;
  const centerY = (topBound + bottomBound) / 2;
  const availHalfY = (bottomBound - topBound) / 2;

  const dFocus = params.focusDistance;
  const hasFullFocus = params.isBinocular && results.fullFocusNearDepth !== null;
  const targetNear = hasFullFocus ? results.fullFocusNearDepth : results.overlapNearDepth;
  const targetFar = hasFullFocus ? results.fullFocusFarDepth : results.overlapFarDepth;

  const hasFiniteTargetFar = typeof targetFar === 'number' && Number.isFinite(targetFar);
  const hasFiniteOverlapFar = typeof results.overlapFarDepth === 'number' && Number.isFinite(results.overlapFarDepth);
  const hasFiniteNominalFar = results.farLimit !== 'Infinity' && Number.isFinite(Number(results.farLimit));

  const dNear = params.isBinocular && targetNear !== null
    ? targetNear
    : Number(results.nearLimit);
  const isFarInfinite = params.isBinocular
    ? targetFar === 'Infinity' || (!hasFiniteTargetFar && !hasFiniteNominalFar)
    : !hasFiniteNominalFar;
  const dFar = isFarInfinite
    ? Math.max(dFocus, dNear) * 2.0
    : params.isBinocular && hasFiniteTargetFar
      ? (targetFar as number)
      : Number(results.farLimit);

  // Keep the full green volume (including extreme apexes) comfortably inside the viewport
  const volumeFarRef = params.isBinocular && hasFiniteOverlapFar
    ? Math.max(dFar, results.overlapFarDepth as number)
    : dFar;
  const dMax = Math.max(volumeFarRef, dFocus, observation.depth) * 1.15;

  const devices = viewPlanes(params, results.hfov, results.vfov);
  const common = devices.flat();
  const focused = [...common, ...focusPlanes(params, results.cam1AxialDof, results.cam2AxialDof)];

  // Precompute 3D vertices once for both views
  const deviceVertices: Vector3[][] = devices.map(planes => volumeVertices(planes, 0, dMax));
  const focusedVertices: Vector3[] = volumeVertices(focused, 0, dMax);

  const renderView = (type: 'top' | 'side') => {
    const isTop = type === 'top';
    const isBinocular = params.isBinocular;
    const patternId = `grid2d-${type}`;

    // Compute isotropic scale that fits both depth (X) and lateral (Z or Y) strictly inside the safe box
    let maxLateral = isBinocular && isTop ? params.baseline / 2 : 0;
    for (const verts of deviceVertices) {
      for (const v of verts) {
        const lat = Math.abs(isTop ? v.z : v.y);
        if (lat > maxLateral) maxLateral = lat;
      }
    }
    const scaleX = availableWidth / Math.max(dMax, 1e-6);
    const scaleY = maxLateral > 0 ? availHalfY / maxLateral : scaleX;
    const scale = Math.min(scaleX, scaleY);

    const getVisualX = (dist: number) => startX + dist * scale;
    const maxVisualX = getVisualX(dMax);
    const baselinePx = isBinocular && isTop ? (params.baseline * scale) / 2 : 0;

    const drawPolygon = (vertices: Vector3[], color: string, opacity: number) => {
      const points = outline(
        vertices.map(p => [getVisualX(p.x), centerY + (isTop ? p.z : -p.y) * scale])
      );
      if (!points) return null;
      return <polygon points={points} fill={color} fillOpacity={opacity} stroke={color} strokeWidth="1" />;
    };

    const drawPlanes = () => {
      const planes = [
        { dist: dNear, color: '#6366f1', label: 'NEAR LIMIT', weight: 2, isFar: false },
        { dist: observation.depth, color: '#22d3ee', label: '观察面 · 外接', weight: 4, isFar: false },
        { dist: dFar, color: '#94a3b8', label: 'FAR LIMIT', weight: 2, isFar: true }
      ];

      return planes.map((p, i) => {
        if (i !== 1 && params.isBinocular && results.overlapNearDepth === null) return null;
        if ((p.isFar && isFarInfinite) || !Number.isFinite(p.dist) || p.dist <= 0) return null;
        const vX = getVisualX(p.dist);
        const isWorkingPlane = i === 1;
        const vertices = sectionVertices(isWorkingPlane ? common : focused, p.dist);
        const zs = vertices.map(v => v.z);
        const ys = vertices.map(v => v.y);
        const width = vertices.length > 0 ? Math.max(...zs) - Math.min(...zs) : 0;
        const height = vertices.length > 0 ? Math.max(...ys) - Math.min(...ys) : 0;
        // Align WORKING PLANE overlap detection with App.tsx (non-zero area), while
        // allowing NEAR/FAR limits to highlight degenerate boundary edges or apexes cleanly.
        const hasOverlap = isWorkingPlane
          ? width > 1e-6 && height > 1e-6
          : vertices.length > 0;
        const offsets = isTop ? zs : ys.map(y => -y);
        const yTop = hasOverlap ? centerY + Math.min(...offsets) * scale : centerY;
        const yBottom = hasOverlap ? centerY + Math.max(...offsets) * scale : centerY;
        const isPointInView = Math.abs(yBottom - yTop) < 1;
        const fovLabel = !hasOverlap
          ? '无重合'
          : width >= 1e-3 && height >= 1e-3
            ? `FOV: ${width.toFixed(0)} × ${height.toFixed(0)} mm`
            : height >= 1e-3
              ? `棱线高: ${height.toFixed(0)} mm`
              : width >= 1e-3
                ? `棱线宽: ${width.toFixed(0)} mm`
                : '边界尖点';

        const boxWidth = 175;
        const boxHeight = 82;
        const boxX = 165 + i * 215;
        const boxY = 22;

        return (
          <g key={i}>
            {hasOverlap && (
              <>
                {isPointInView ? (
                  <circle cx={vX} cy={yTop} r="4" fill={p.color} stroke="#020617" strokeWidth="1.5" />
                ) : (
                  <line
                    x1={vX}
                    y1={yTop}
                    x2={vX}
                    y2={yBottom}
                    stroke={p.color}
                    strokeWidth={p.weight}
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={`M ${boxX} ${boxY + boxHeight} L ${vX} ${yTop}`}
                  stroke={p.color}
                  strokeWidth="1.5"
                  strokeDasharray="5,5"
                  fill="none"
                  opacity="0.45"
                />
              </>
            )}
            <g transform={`translate(${boxX}, ${boxY})`}>
              <rect
                x={-boxWidth / 2}
                y="0"
                width={boxWidth}
                height={boxHeight}
                rx="12"
                fill="white"
                fillOpacity="0.98"
                stroke={p.color}
                strokeWidth="2.5"
              />
              <text
                x="0"
                y="23"
                fill={p.color}
                fontSize="14"
                fontWeight="900"
                textAnchor="middle"
                className="uppercase tracking-widest"
              >
                {p.label}
              </text>
              <line x1="-70" y1="31" x2="70" y2="31" stroke={p.color} strokeWidth="0.5" strokeOpacity="0.3" />
              <text x="0" y="51" fill="#1e293b" fontSize="12.5" fontWeight="bold" textAnchor="middle">
                DIST: {p.dist.toFixed(0)} mm
              </text>
              <text x="0" y="70" fill="#475569" fontSize="11.5" fontWeight="bold" textAnchor="middle">
                {fovLabel}
              </text>
            </g>
          </g>
        );
      });
    };

    const renderDeviceMarkers = () => {
      if (!isBinocular) {
        return (
          <g transform={`translate(${startX}, ${centerY})`}>
            <rect x="-24" y="-12" width="24" height="24" rx="4" fill="#3b82f6" />
            <text x="-12" y="-18" fill="white" fontSize="11" textAnchor="middle">
              CAM
            </text>
          </g>
        );
      }
      if (!isTop) {
        // Side view: cameras and projector share the same Y=0 plane
        return (
          <g transform={`translate(${startX}, ${centerY})`}>
            <rect x="-26" y="-14" width="26" height="28" rx="5" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="-13" cy="-5" r="3" fill="#3b82f6" />
            <circle cx="-13" cy="0" r="3" fill="#f59e0b" />
            <circle cx="-13" cy="5" r="3" fill="#a855f7" />
            <text x="-13" y="-20" fill="white" fontSize="10" textAnchor="middle">
              CAMS+PROJ
            </text>
          </g>
        );
      }

      // Top view: prevent marker boxes from colliding when baseline is small in screen pixels
      const compact = baselinePx < 16;
      const boxH = compact ? 10 : 18;
      const boxW = compact ? 18 : 22;
      const items = [
        { dy: -baselinePx, color: '#3b82f6', label: 'CAM 1', labelY: -Math.max(boxH / 2 + 6, 14) },
        { dy: baselinePx, color: '#a855f7', label: 'CAM 2', labelY: Math.max(boxH / 2 + 14, 22) },
        { dy: 0, color: '#f59e0b', label: 'PROJ', labelY: 4 }
      ];

      return items.map((item, idx) => (
        <g key={idx} transform={`translate(${startX}, ${centerY + item.dy})`}>
          <rect x={-boxW} y={-boxH / 2} width={boxW} height={boxH} rx="3" fill={item.color} />
          <text
            x={idx === 2 ? -boxW - 6 : -boxW / 2}
            y={item.labelY}
            fill="white"
            fontSize="10"
            textAnchor={idx === 2 ? 'end' : 'middle'}
          >
            {item.label}
          </text>
        </g>
      ));
    };

    const renderAxis = () => {
      const steps = 6;
      const stepDist = dMax / steps;
      const ticks = [];
      for (let i = 0; i <= steps; i++) {
        const d = i * stepDist;
        ticks.push(
          <g key={i} transform={`translate(${getVisualX(d)}, ${svgHeight - 44})`}>
            <line y1="0" y2="8" stroke="#475569" strokeWidth="2" />
            <text y="23" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">
              {d.toFixed(0)}
            </text>
          </g>
        );
      }
      return (
        <g>
          <line
            x1={startX}
            y1={svgHeight - 44}
            x2={maxVisualX}
            y2={svgHeight - 44}
            stroke="#475569"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {ticks}
          <text x={Math.min(maxVisualX + 10, svgWidth - 10)} y={svgHeight - 10} fill="#64748b" fontSize="11" fontWeight="bold" textAnchor="end">
            DEPTH (mm)
          </text>
          <text x={startX} y={svgHeight - 10} fill="#64748b" fontSize="11" fontWeight="bold">
            SOURCE (0mm)
          </text>
        </g>
      );
    };

    return (
      <div className="flex-1 bg-slate-950 rounded-2xl overflow-hidden relative border border-slate-800 min-h-[580px]">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full">
          <defs>
            <pattern id={patternId} width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />

          {deviceVertices.map((verts, i) => (
            <g key={i}>
              {drawPolygon(verts, ['#3b82f6', '#a855f7', '#f59e0b'][i], 0.08)}
            </g>
          ))}
          {drawPolygon(focusedVertices, '#10b981', 0.18)}
          {(() => {
            const focusX = getVisualX(dFocus);
            const focusLabel = `对焦 ${dFocus.toFixed(1)} mm`;
            const boxW = Math.max(104, Math.ceil(focusLabel.length * 8.5 + 18));
            const labelX = Math.max(startX + boxW / 2, Math.min(svgWidth - 15 - boxW / 2, focusX));
            return (
              <g>
                <line
                  x1={focusX}
                  x2={focusX}
                  y1={topBound}
                  y2={bottomBound}
                  stroke="#fbbf24"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                />
                <g transform={`translate(${labelX}, ${bottomBound - 22})`}>
                  <rect x={-boxW / 2} y="0" width={boxW} height="20" rx="6" fill="#020617" fillOpacity="0.88" stroke="#fbbf24" strokeOpacity="0.6" strokeWidth="1" />
                  <text x="0" y="14" fill="#fbbf24" textAnchor="middle" fontSize="11" fontWeight="bold">
                    {focusLabel}
                  </text>
                </g>
              </g>
            );
          })()}
          {renderDeviceMarkers()}
          {drawPlanes()}
          {renderAxis()}
        </svg>
      </div>
    );
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-200">
      <div className="flex flex-col gap-8">
        <div>
          <div className="text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest px-1">
            Top-Down View (Width Analysis)
          </div>
          {renderView('top')}
        </div>
        <div>
          <div className="text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest px-1">
            Side-Profile View (Height Analysis)
          </div>
          {renderView('side')}
        </div>
      </div>
    </div>
  );
};

export default FOVVisualization;
