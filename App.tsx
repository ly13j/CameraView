
import React, { useState, useMemo } from 'react';
import ParameterControls from './components/ParameterControls';
import FOVVisualization from './components/FOVVisualization';
import FOV3DView from './components/FOV3DView';
import { CameraParams } from './types';
import { calculateCameraMetrics } from './services/cameraCalculations';

const App: React.FC = () => {
  const [params, setParams] = useState<CameraParams>({
    resWidth: 2448, 
    resHeight: 2048,
    pixelSize: 3.45,
    focalLength: 25,
    aperture: 2.8,
    focusDistance: 1000, 
    cocMode: 'pixel',
    cocFactor: 1.5, 
    cocRatio: 1500,
    isBinocular: true,
    baseline: 65, 
    cam1Tilt: 2, 
    cam2Tilt: 2,
    syncCameras: true
  });

  const [activeTab, setActiveTab] = useState<'2d' | '3d'>('3d');

  const results = useMemo(() => calculateCameraMetrics(params), [params]);

  const displayWidth = params.isBinocular ? results.overlapWidthFocus : results.objectWidth;
  const currentHfov = params.isBinocular ? results.overlapHfov : results.hfov;
  const currentDfov = params.isBinocular ? results.overlapDfov : results.dfov;

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 font-sans selection:bg-blue-500/30">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(59,130,246,0.4)]">
              <i className="fas fa-camera-retro text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter text-white uppercase">OptiView <span className="text-blue-500">Pro</span></h1>
              <p className="text-[10px] text-slate-500 font-bold tracking-[0.2em] uppercase">Optical Simulation Engine</p>
            </div>
          </div>
          
          <div className="flex bg-slate-800 p-1 rounded-xl">
            <button onClick={() => setActiveTab('3d')} className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${activeTab === '3d' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-400 hover:text-slate-200'}`}>
              <i className="fas fa-cube"></i> 3D 仿真
            </button>
            <button onClick={() => setActiveTab('2d')} className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${activeTab === '2d' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-400 hover:text-slate-200'}`}>
              <i className="fas fa-project-diagram"></i> 2D 平面
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Sidebar */}
          <div className="lg:col-span-3 h-[calc(100vh-160px)] sticky top-24">
            <ParameterControls params={params} onChange={setParams} />
          </div>

          {/* Main Content */}
          <div className="lg:col-span-9 space-y-8">
            <div className="min-h-[600px] bg-slate-900/40 rounded-3xl border border-slate-800 overflow-hidden shadow-inner backdrop-blur-sm relative">
              {activeTab === '3d' ? <FOV3DView params={params} results={results} /> : <FOVVisualization params={params} results={results} />}
            </div>
            
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                { 
                  label: params.isBinocular ? '有效重合宽度 (W)' : '视野宽度 (W)', 
                  value: `${displayWidth.toFixed(1)} mm`, 
                  icon: 'fa-arrows-left-right', 
                  color: params.isBinocular ? 'text-purple-400' : 'text-blue-400' 
                },
                { label: '视野高度 (H)', value: `${results.objectHeight.toFixed(1)} mm`, icon: 'fa-arrows-up-down', color: 'text-cyan-400' },
                { label: '空间分辨率', value: `${results.spatialResolution.toFixed(4)} mm/px`, icon: 'fa-microscope', color: 'text-emerald-400' },
                { label: '景深 (DOF)', value: results.totalDof === "Infinity" ? "无穷远" : `${results.totalDof} mm`, icon: 'fa-layer-group', color: 'text-amber-400' }
              ].map((item, idx) => (
                <div key={idx} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl hover:border-slate-700 transition-colors">
                  <div className="flex items-center gap-3 mb-2">
                    <i className={`fas ${item.icon} ${item.color} text-sm opacity-80`}></i>
                    <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">{item.label}</span>
                  </div>
                  <div className="text-2xl font-black text-white font-mono tracking-tight">{item.value}</div>
                </div>
              ))}
            </div>

            {/* Technical Report Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
              <div className="px-8 py-5 bg-slate-800/40 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]"></div>
                  <h4 className="text-sm font-black uppercase tracking-[0.2em] text-slate-300">系统光学性能分析报告</h4>
                </div>
                {params.isBinocular && (
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full font-bold border border-emerald-500/20">
                    汇聚点: {results.convergenceDist}mm
                  </span>
                )}
              </div>
              
              <div className="p-10 grid grid-cols-1 md:grid-cols-3 gap-12">
                {/* Column 1: Sensor */}
                <div className="space-y-8">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-black block mb-2 tracking-tighter">传感器尺寸 (W x H)</span>
                    <div className="text-xl font-bold font-mono text-slate-200">{results.sensorWidth.toFixed(2)} × {results.sensorHeight.toFixed(2)} <span className="text-xs text-slate-600">mm</span></div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-black block mb-2 tracking-tighter">超焦距 (Hyperfocal)</span>
                    <div className="text-xl font-bold font-mono text-blue-400">{results.hyperfocal.toFixed(1)} <span className="text-xs text-slate-600">mm</span></div>
                  </div>
                </div>

                {/* Column 2: Angular FOV */}
                <div className={`${params.isBinocular ? 'bg-purple-500/5 border-purple-500/10' : 'bg-indigo-500/5 border-indigo-500/10'} p-6 rounded-2xl border shadow-inner`}>
                  <span className={`text-[10px] ${params.isBinocular ? 'text-purple-400' : 'text-indigo-400'} uppercase font-black block mb-4 tracking-[0.15em]`}>
                    {params.isBinocular ? '系统重合角度 (Stereo FOV)' : '角度视场 (Angular FOV)'}
                  </span>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">有效 HFOV</span>
                      <span className="text-base font-bold font-mono text-slate-200">{currentHfov.toFixed(2)}°</span>
                    </div>
                    {params.isBinocular && (
                      <div className="flex justify-between items-center text-[10px] text-slate-500 italic">
                        <span>(单相机 HFOV: {results.hfov.toFixed(2)}°)</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">垂直 VFOV</span>
                      <span className="text-base font-bold font-mono text-slate-200">{results.vfov.toFixed(2)}°</span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                      <span className={`text-xs ${params.isBinocular ? 'text-purple-300' : 'text-indigo-300'} font-bold`}>对角线 DFOV</span>
                      <span className={`text-base font-bold font-mono ${params.isBinocular ? 'text-purple-400' : 'text-indigo-400'}`}>{currentDfov.toFixed(2)}°</span>
                    </div>
                    {params.isBinocular && (
                      <div className="flex justify-between items-center text-[10px] text-slate-500 italic">
                        <span>(单相机 DFOV: {results.dfov.toFixed(2)}°)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 3: Object Plane Size */}
                <div className="bg-emerald-500/5 p-6 rounded-2xl border border-emerald-500/10 shadow-inner">
                  <span className="text-[10px] text-emerald-400 uppercase font-black block mb-4 tracking-[0.15em]">
                    {params.isBinocular ? '系统重合视野尺寸' : '物方视野尺寸'} (@ {params.focusDistance}mm)
                  </span>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">重合宽度 (W)</span>
                      <span className="text-base font-bold font-mono text-slate-200">{displayWidth.toFixed(1)} mm</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">视野高度 (H)</span>
                      <span className="text-base font-bold font-mono text-slate-200">{results.objectHeight.toFixed(1)} mm</span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                      <span className="text-xs text-emerald-300 font-bold font-mono">
                        {params.isBinocular ? '重合覆盖面积' : '总覆盖面积'}
                      </span>
                      <span className="text-base font-bold font-mono text-emerald-400">{displayWidth.toFixed(0)} × {results.objectHeight.toFixed(0)} mm</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      
      <footer className="max-w-[1600px] mx-auto px-6 py-12 border-t border-slate-800/50 mt-12 text-center">
        <p className="text-slate-600 text-[10px] font-bold uppercase tracking-[0.4em]">
          Industrial Precision Optics &bull; Simulation Engine v1.2
        </p>
      </footer>
    </div>
  );
};

export default App;
