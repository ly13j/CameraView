
import React from 'react';
import { CameraParams, CalculationResults } from '../types';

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
  
  const dMax = dFar * 1.1;

  // 双目重合起始距离 (汇聚点)
  let stereoStartDist = 0;
  if (params.isBinocular) {
    const tan1 = Math.tan((results.hfov/2 - params.cam1Tilt) * Math.PI/180);
    const tan2 = Math.tan((results.hfov/2 - params.cam2Tilt) * Math.PI/180);
    stereoStartDist = params.baseline / (tan1 + tan2);
  }

  const getVisualX = (dist: number) => {
    if (dist <= 0) return startX;
    const progress = dist / dMax;
    return startX + progress * availableWidth;
  };

  const renderView = (type: 'top' | 'side') => {
    const isTop = type === 'top';
    const isBinocular = params.isBinocular;
    const hfovRad = (results.hfov / 2) * (Math.PI / 180);
    const vfovRad = (results.vfov / 2) * (Math.PI / 180);
    const rad = isTop ? hfovRad : vfovRad;

    // 单目模式下 baseline 为 0
    const baselinePx = isBinocular && isTop ? Math.min(60, params.baseline / 2) : 0;

    const getRayY = (dist: number, isCam1: boolean, isUpper: boolean, camY: number) => {
      const vX = getVisualX(dist);
      const visualDist = vX - startX; 
      // 单目模式、侧视图或单相机视图时 Tilt 强制为 0
      const currentTilt = (isBinocular && isTop) ? (isCam1 ? params.cam1Tilt : -params.cam2Tilt) : 0;
      const tiltRad = currentTilt * (Math.PI / 180);
      const angle = isUpper ? (tiltRad - rad) : (tiltRad + rad);
      return camY + visualDist * Math.tan(angle);
    };

    const getOverlapBounds = (dist: number) => {
      // 侧视图（垂直方向）不考虑双目水平重合，显示单相机（或系统）垂直 FOV
      if (!isTop) {
          const y1 = getRayY(dist, true, true, centerY);
          const y2 = getRayY(dist, true, false, centerY);
          return { yMin: y1, yMax: y2, exists: true };
      }
      // 单目顶视图
      if (!isBinocular) {
          const y1 = getRayY(dist, true, true, centerY);
          const y2 = getRayY(dist, true, false, centerY);
          return { yMin: y1, yMax: y2, exists: true };
      }
      // 双目顶视图：计算两相机重合部分
      const c1y1 = getRayY(dist, true, true, centerY - baselinePx);
      const c1y2 = getRayY(dist, true, false, centerY - baselinePx);
      const c2y1 = getRayY(dist, false, true, centerY + baselinePx);
      const c2y2 = getRayY(dist, false, false, centerY + baselinePx);
      
      const yMin = Math.max(c1y1, c2y1);
      const yMax = Math.min(c1y2, c2y2);
      return { yMin, yMax, exists: yMax > yMin };
    };

    const drawSingleCone = (camY: number, isCam1: boolean, color: string, opacity: number) => {
      const vXMax = getVisualX(dMax);
      const yUpper = getRayY(dMax, isCam1, true, camY);
      const yLower = getRayY(dMax, isCam1, false, camY);
      return (
        <path
          d={`M ${startX} ${camY} L ${vXMax} ${yUpper} L ${vXMax} ${yLower} Z`}
          fill={color} fillOpacity={opacity} stroke={color} strokeWidth="1" strokeDasharray="4,2"
        />
      );
    };

    const drawStereoOverlap = () => {
      const vXStart = getVisualX((isBinocular && isTop) ? stereoStartDist : 0);
      const vXNear = getVisualX(dNear);
      const vXFar = getVisualX(dFar);
      const vXMax = getVisualX(dMax);

      const bNear = getOverlapBounds(Math.max((isBinocular && isTop) ? stereoStartDist : 0, dNear));
      const bFar = getOverlapBounds(dFar);
      const bMax = getOverlapBounds(dMax);

      return (
        <g>
          {/* 背景延伸 */}
          <path
            d={`M ${vXStart} ${centerY} L ${vXMax} ${bMax.yMin} L ${vXMax} ${bMax.yMax} Z`}
            fill="#10b981" fillOpacity="0.02"
          />
          {/* 活动区域闪烁效果 (Near -> Far) */}
          {dFar > dNear && bNear.exists && bFar.exists && (
            <path
              d={`
                M ${vXNear} ${bNear.yMin}
                L ${vXFar} ${bFar.yMin}
                L ${vXFar} ${bFar.yMax}
                L ${vXNear} ${bNear.yMax}
                Z
              `}
              fill="#10b981" fillOpacity="0.15"
              stroke="#10b981" strokeWidth="1.5" strokeDasharray="3,3"
              className="animate-pulse"
            />
          )}
        </g>
      );
    };

    const drawPlanes = () => {
      const planes = [
        { 
          dist: dNear, color: "#6366f1", label: "NEAR LIMIT", weight: 2, 
          w: isBinocular ? results.overlapWidthNear : results.nearFovWidth, 
          h: results.nearFovHeight 
        },
        { 
          dist: dFocus, color: "#fbbf24", label: "FOCUS PLANE", weight: 4, 
          w: isBinocular ? results.overlapWidthFocus : results.objectWidth, 
          h: results.objectHeight 
        },
        { 
          dist: dFar, color: "#94a3b8", label: "FAR LIMIT", weight: 2, 
          w: isBinocular ? results.overlapWidthFar : results.farFovWidth, 
          h: results.farFovHeight 
        }
      ];

      return planes.map((p, i) => {
        if (p.dist === Infinity || (p.label.includes("FAR") && results.farLimit === "Infinity") || p.dist <= 0) return null;
        const vX = getVisualX(p.dist);
        const bounds = getOverlapBounds(p.dist);
        const yTop = bounds.yMin;
        const yBottom = bounds.yMax;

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
                FOV: {typeof p.w === 'number' ? Math.max(0, p.w).toFixed(0) : p.w} × {typeof p.h === 'number' ? p.h.toFixed(0) : p.h} mm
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

           {isBinocular && isTop ? (
             <>
               {drawSingleCone(centerY - baselinePx, true, '#3b82f6', 0.08)}
               {drawSingleCone(centerY + baselinePx, false, '#a855f7', 0.08)}
               {drawStereoOverlap()}
               {drawPlanes()}
               <g transform={`translate(${startX}, ${centerY - baselinePx})`}>
                 <rect x="-24" y="-12" width="24" height="24" rx="4" fill="#3b82f6" />
                 <text x="-12" y="-18" fill="#3b82f6" fontSize="11" fontWeight="900" textAnchor="middle">CAM 1</text>
               </g>
               <g transform={`translate(${startX}, ${centerY + baselinePx})`}>
                 <rect x="-24" y="-12" width="24" height="24" rx="4" fill="#a855f7" />
                 <text x="-12" y="28" fill="#a855f7" fontSize="11" fontWeight="900" textAnchor="middle">CAM 2</text>
               </g>
             </>
           ) : (
             <>
               {drawSingleCone(centerY, true, '#3b82f6', 0.08)}
               {drawStereoOverlap()}
               {drawPlanes()}
               <g transform={`translate(${startX}, ${centerY})`}>
                 <rect x="-24" y="-12" width="24" height="24" rx="4" fill="#3b82f6" />
                 <text x="-12" y="-18" fill="#3b82f6" fontSize="11" fontWeight="900" textAnchor="middle">CAMERA</text>
               </g>
             </>
           )}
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
