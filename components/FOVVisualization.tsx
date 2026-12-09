
import React from 'react';
import { CameraParams, CalculationResults } from '../types';

import { Plane } from 'three';
import { focusPlanes, section, viewPlanes, volumeVertices } from '../services/frustum';

type Point = [number, number];

// Project all clipped vertices and trace the silhouette in screen coordinates.
function outline(points: Point[]) {
  points.sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  const chain = (ordered: Point[]) => {
    const result: Point[] = [];
    for (const p of ordered) {
      while (result.length >= 2) {
        const [a, b] = result.slice(-2);
        if ((b[0]-a[0])*(p[1]-a[1]) > (b[1]-a[1])*(p[0]-a[0])) break;
        result.pop();
      }
      result.push(p);
    }
    result.pop();
    return result;
  };
  return [...chain(points), ...chain(points.reverse())].map(p => p.join(',')).join(' ');
}

interface Props {
  params: CameraParams;
  results: CalculationResults;
}

const FOVVisualization: React.FC<Props> = ({ params, results }) => {
  const svgWidth = 800;
  const svgHeight = 550; 
  const centerY = svgHeight / 2 + 85; // 下移视场区域，为顶部标注留出空间
  const startX = 80;
  const availableWidth = svgWidth - startX - 100;

  // 物理距离数据
  const dNear = parseFloat(results.nearLimit as string);
  const dFocus = params.focusDistance;
  const dFar = results.farLimit === "Infinity" ? dFocus * 2.5 : parseFloat(results.farLimit as string);
  
  const margin = 1 + Math.tan(results.hfov * Math.PI / 360);
  const dMax = dFar * (params.isBinocular ? margin : 1.1);

  const devices = viewPlanes(params, results.hfov, results.vfov);
  const common = devices.flat();
  const focused = [...common, ...focusPlanes(params, dNear, Number(results.farLimit))];
  const scale = availableWidth / dMax;
  const getVisualX = (dist: number) => startX + dist * scale;

  const renderView = (type: 'top' | 'side') => {
    const isTop = type === 'top';
    const isBinocular = params.isBinocular;
    const baselinePx = isBinocular && isTop ? params.baseline * scale / 2 : 0;
    const drawVolume = (planes: Plane[], near: number, far: number, color: string, opacity: number) => {
      const vertices = volumeVertices(planes, near, far);
      const points = outline(vertices.map(p => [getVisualX(p.x), centerY + (isTop ? p.z : -p.y) * scale]));
      return <polygon points={points} fill={color} fillOpacity={opacity} stroke={color} strokeWidth="1" />;
    };

    const drawPlanes = () => {
      const planes = [
        { 
          dist: dNear, color: "#6366f1", label: "NEAR LIMIT", weight: 2
        },
        { 
          dist: dFocus, color: "#fbbf24", label: "FOCUS PLANE", weight: 4
        },
        { 
          dist: dFar, color: "#94a3b8", label: "FAR LIMIT", weight: 2
        }
      ];

      return planes.map((p, i) => {
        if (p.dist === Infinity || (p.label.includes("FAR") && results.farLimit === "Infinity") || p.dist <= 0) return null;
        const vX = getVisualX(p.dist);
        const slice = volumeVertices(common, p.dist, p.dist);
        const offsets = slice.map(v => (isTop ? v.z : -v.y) * scale);
        const yTop = centerY + (offsets.length ? Math.min(...offsets) : 0);
        const yBottom = centerY + (offsets.length ? Math.max(...offsets) : 0);
        const coverage = section(common, p.dist);

        const boxWidth = 175;
        const boxHeight = 85;
        const boxX = 145 + i * 200; 
        const boxY = 40; 

        return (
          <g key={i}>
            <line x1={vX} y1={yTop} x2={vX} y2={yBottom} stroke={p.color} strokeWidth={p.weight} strokeLinecap="round" />
            <path 
              d={`M ${boxX} ${boxY + boxHeight} L ${vX} ${yTop}`} 
              stroke={p.color} strokeWidth="1.5" strokeDasharray="5,5" fill="none" opacity="0.4" 
            />
            <g transform={`translate(${boxX}, ${boxY})`}>
              <rect x={-boxWidth/2} y="0" width={boxWidth} height={boxHeight} rx="14" fill="white" fillOpacity="0.98" stroke={p.color} strokeWidth="3" />
              <text x="0" y="25" fill={p.color} fontSize="15" fontWeight="900" textAnchor="middle" className="uppercase tracking-widest">{p.label}</text>
              <line x1="-70" y1="34" x2="70" y2="34" stroke={p.color} strokeWidth="0.5" strokeOpacity="0.3" />
              <text x="0" y="55" fill="#1e293b" fontSize="13" fontWeight="bold" textAnchor="middle">DIST: {p.dist.toFixed(0)} mm</text>
              <text x="0" y="74" fill="#475569" fontSize="12" fontWeight="bold" textAnchor="middle">
                {coverage.width ? `FOV: ${coverage.width.toFixed(0)} × ${coverage.height.toFixed(0)} mm` : '无重合'}
              </text>
            </g>
          </g>
        );
      });
    };

    const renderAxis = () => {
      const steps = 6;
      const stepDist = dMax / steps;
      const ticks = [];
      for (let i = 0; i <= steps; i++) {
        const d = i * stepDist;
        ticks.push(
          <g key={i} transform={`translate(${getVisualX(d)}, ${svgHeight - 40})`}>
            <line y1="0" y2="10" stroke="#475569" strokeWidth="2" />
            <text y="25" fill="#94a3b8" fontSize="10" fontWeight="black" textAnchor="middle">{d.toFixed(0)}</text>
          </g>
        );
      }
      return (
        <g>
          <line x1={startX} y1={svgHeight - 40} x2={svgWidth - 50} y2={svgHeight - 40} stroke="#475569" strokeWidth="2" strokeLinecap="round" />
          {ticks}
          <text x={svgWidth - 10} y={svgHeight - 15} fill="#64748b" fontSize="11" fontWeight="bold" textAnchor="end">DEPTH (mm)</text>
          <text x={startX} y={svgHeight - 15} fill="#64748b" fontSize="11" fontWeight="bold">SOURCE (0mm)</text>
        </g>
      );
    };

    return (
      <div className="flex-1 bg-slate-950 rounded-2xl overflow-hidden relative border border-slate-800 min-h-[580px]">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full">
           <defs>
             <pattern id="grid2d" width="50" height="50" patternUnits="userSpaceOnUse">
               <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1"/>
             </pattern>
           </defs>
           <rect width="100%" height="100%" fill="url(#grid2d)" />

           {devices.map((planes, i) => (
             <g key={i}>
               {drawVolume(planes, 0, dMax, ['#3b82f6', '#a855f7', '#f59e0b'][i], 0.08)}
               <g transform={`translate(${startX}, ${centerY + [-baselinePx, baselinePx, 0][i]})`}>
                 <rect x="-24" y="-12" width="24" height="24" rx="4" fill={['#3b82f6', '#a855f7', '#f59e0b'][i]} />
                 <text x="-12" y={[-18, 26, 4][i]} fill="white" fontSize="11" textAnchor="middle">{['CAM 1', 'CAM 2', 'PROJ'][i]}</text>
               </g>
             </g>
           ))}
           {drawVolume(focused, 0, dMax, '#10b981', 0.15)}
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
          <div className="text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest px-1">Top-Down View (Width Analysis)</div>
          {renderView('top')}
        </div>
        <div>
          <div className="text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest px-1">Side-Profile View (Height Analysis)</div>
          {renderView('side')}
        </div>
      </div>
    </div>
  );
};

export default FOVVisualization;
