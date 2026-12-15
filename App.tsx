import React, { useState, useMemo, useEffect } from 'react';
import RangePanel from './components/RangePanel';
import ProductsPanel from './components/ProductsPanel';
import { analyzeRange, RangeInputs } from './services/workingRange';
import {
  createProductRecord,
  loadProducts,
  ProductRecord,
  saveProducts
} from './services/productStore';
import ParameterControls from './components/ParameterControls';
import FOVVisualization from './components/FOVVisualization';
import FOV3DView from './components/FOV3DView';
import { CameraParams } from './types';
import { calculateCameraMetrics, centerOnFocus } from './services/cameraCalculations';

const App: React.FC = () => {
  const [params, setParams] = useState<CameraParams>(() =>
    centerOnFocus({
      resWidth: 1600,
      resHeight: 1200,
      pixelSize: 3.45,
      focalLength: 4.3,
      aperture: 4,
      focusDistance: 500,
      cocMode: 'diagonal',
      cocFactor: 1,
      cocRatio: 1730,
      isBinocular: true,
      baseline: 90,
      projectorHfov: 55,
      projectorVfov: 40
    })
  );

  const [activeTab, setActiveTab] = useState<'2d' | '3d' | 'products'>('3d');
  const [savedProducts, setSavedProducts] = useState<ProductRecord[]>(() => loadProducts());

  useEffect(() => {
    saveProducts(savedProducts);
  }, [savedProducts]);

  const results = useMemo(() => calculateCameraMetrics(params), [params]);

  const [autoTilt, setAutoTilt] = useState(true);
  const [inputs, setInputs] = useState<RangeInputs>({ observation: 500, near: 250, far: 600, disparitySigma: 0.02 });
  const report = useMemo(() => analyzeRange(params, results, inputs), [params, results, inputs]);
  const { field, pitch } = report.observation;
  const hasOverlap = field.width > 0;
  const displayWidth = field.width;
  const displayHeight = field.outerHeight;
  const angleLabel = (angle: number) => (!hasOverlap ? '无重合' : `${angle.toFixed(2)}°`);
  const sizeLabel = (val: number) => (!hasOverlap ? '无重合' : `${val.toFixed(1)} mm`);
  const { hfov: currentHfov, vfov: currentVfov, dfov: currentDfov } = field;
  const isCloseUp = params.focusDistance < params.focalLength * 10;

  const hasFullFocus = params.isBinocular && results.fullFocusNearDepth !== null;
  const effectiveNear = hasFullFocus ? results.fullFocusNearDepth : results.overlapNearDepth;
  const effectiveFar = hasFullFocus ? results.fullFocusFarDepth : results.overlapFarDepth;

  const dofSummary = (() => {
    if (params.isBinocular) {
      if (effectiveNear === null) return '无重合';
      if (effectiveFar === 'Infinity') {
        return `${effectiveNear.toFixed(1)} mm ~ ∞`;
      }
      const far = effectiveFar as number;
      return `${(far - effectiveNear).toFixed(1)} mm`;
    }
    return results.totalDof === 'Infinity' ? '无穷远' : `${results.totalDof} mm`;
  })();

  const depthRangeLabel = (() => {
    if (params.isBinocular) {
      if (effectiveNear === null) return '无公共合焦区';
      const farStr =
        effectiveFar === 'Infinity'
          ? '∞'
          : `${(effectiveFar as number).toFixed(1)} mm`;
      return `${effectiveNear.toFixed(1)} ~ ${farStr}`;
    }
    const farStr = results.farLimit === 'Infinity' ? '∞' : `${Number(results.farLimit).toFixed(1)} mm`;
    return `${Number(results.nearLimit).toFixed(1)} ~ ${farStr}`;
  })();

  const extremeDepthRangeLabel = (() => {
    if (!params.isBinocular || results.overlapNearDepth === null) return null;
    const farStr =
      results.overlapFarDepth === 'Infinity'
        ? '∞'
        : `${(results.overlapFarDepth as number).toFixed(1)} mm`;
    return `${results.overlapNearDepth.toFixed(1)} ~ ${farStr}`;
  })();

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
              <h1 className="text-xl font-black tracking-tighter text-white uppercase">
                OptiView <span className="text-blue-500">Pro</span>
              </h1>
              <p className="text-[10px] text-slate-500 font-bold tracking-[0.2em] uppercase">
                Optical Simulation Engine
              </p>
            </div>
          </div>

          <div className="flex bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('3d')}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === '3d'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <i className="fas fa-cube"></i> 3D 仿真
            </button>
            <button
              onClick={() => setActiveTab('2d')}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === '2d'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <i className="fas fa-project-diagram"></i> 2D 平面
            </button>
            <button
              onClick={() => setActiveTab('products')}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === 'products'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <i className="fas fa-table-columns"></i> 产品对比
              {savedProducts.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-white/15 font-mono">
                  {savedProducts.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Sidebar */}
          <div className="lg:col-span-3 h-[calc(100vh-160px)] lg:sticky top-24">
            <ParameterControls params={params} onChange={setParams} autoTilt={autoTilt} setAutoTilt={setAutoTilt} />
          </div>

          {/* Main Content */}
          <div className="lg:col-span-9 space-y-8 min-w-0">
            {activeTab === 'products' ? (
              <ProductsPanel
                params={params}
                results={results}
                rangeInputs={inputs}
                report={report}
                products={savedProducts}
                onSaveNew={(name, notes) => {
                  const record = createProductRecord(name, notes, params, inputs);
                  setSavedProducts(prev => [record, ...prev]);
                  return record;
                }}
                onUpdateProduct={(id, patch) => {
                  setSavedProducts(prev =>
                    prev.map(item =>
                      item.id !== id
                        ? item
                        : {
                            ...item,
                            name: patch.name !== undefined ? patch.name : item.name,
                            notes: patch.notes !== undefined ? patch.notes : item.notes,
                            ...(patch.overwriteCurrent
                              ? {
                                  params: { ...params },
                                  rangeInputs: { ...inputs },
                                  savedAt: new Date().toISOString()
                                }
                              : {})
                          }
                    )
                  );
                }}
                onDeleteProduct={id => setSavedProducts(prev => prev.filter(item => item.id !== id))}
                onClearAll={() => setSavedProducts([])}
                onLoadProduct={record => {
                  setAutoTilt(false);
                  setParams({ ...record.params });
                  setInputs({ ...record.rangeInputs });
                }}
              />
            ) : (
            <>
            <RangePanel inputs={inputs} report={report} focus={params.focusDistance} coc={results.coc}
              onChange={setInputs} onApply={focusDistance => {
                if (!Number.isFinite(focusDistance) || focusDistance <= params.focalLength) return;
                setAutoTilt(false);
                setParams({ ...params, focusDistance });
              }} />
            <div className="min-h-[600px] bg-slate-900/40 rounded-3xl border border-slate-800 overflow-hidden shadow-inner backdrop-blur-sm relative">
              {activeTab === '3d' ? (
                <FOV3DView params={params} results={results} observation={report.observation} />
              ) : (
                <FOVVisualization params={params} results={results} observation={report.observation} />
              )}
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                {
                  label: params.isBinocular ? '有效重合宽度 (W)' : '视野宽度 (W)',
                  sublabel: `@ 观察面 ${Number(inputs.observation.toFixed(1))} mm`,
                  value: sizeLabel(displayWidth),
                  icon: 'fa-arrows-left-right',
                  color: params.isBinocular ? 'text-purple-400' : 'text-blue-400'
                },
                {
                  label: params.isBinocular ? '外接高度 (H)' : '视野高度 (H)',
                  sublabel: `@ 观察面 ${Number(inputs.observation.toFixed(1))} mm`,
                  value: sizeLabel(displayHeight),
                  icon: 'fa-arrows-up-down',
                  color: 'text-cyan-400'
                },
                {
                  label: '单目标称采样间距',
                  sublabel: `@ 观察面 ${Number(inputs.observation.toFixed(1))} mm`,
                  value: `${pitch.toFixed(4)} mm/px`,
                  icon: 'fa-microscope',
                  color: 'text-emerald-400'
                },
                {
                  label: params.isBinocular
                    ? (hasFullFocus ? '满幅合焦景深' : '局部合焦景深')
                    : '景深 (DOF)',
                  sublabel: `@ 对焦 ${Number(params.focusDistance.toFixed(1))} mm`,
                  value: dofSummary,
                  icon: 'fa-layer-group',
                  color: 'text-amber-400'
                }
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="bg-slate-900 border border-slate-800 p-5 rounded-2xl hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <i className={`fas ${item.icon} ${item.color} text-sm opacity-80`}></i>
                    <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">
                      {item.label}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white font-mono tracking-tight">
                    {item.value}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono mt-1">
                    {item.sublabel}
                  </div>
                </div>
              ))}
            </div>

            {/* Close-up / macro optical magnification notice */}
            {isCloseUp && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl px-6 py-4 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="font-bold text-amber-300">近摄/微距提示（s &lt; 10f）：</span>
                  标称视场角采用工业远距针孔口径；考虑薄透镜呼吸效应（放大率 M = {results.magnification.toFixed(3)}×），对焦面单目理论视野约为{' '}
                  <span className="font-mono font-bold text-white">
                    {results.thinLensObjectWidth.toFixed(1)} × {results.thinLensObjectHeight.toFixed(1)} mm
                  </span>
                  。
                </div>
              </div>
            )}

            {/* Technical Report Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
              <div className="px-8 py-5 bg-slate-800/40 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]"></div>
                  <h4 className="text-sm font-black uppercase tracking-[0.2em] text-slate-300">
                    系统光学性能分析报告
                  </h4>
                </div>
                {params.isBinocular && (
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full font-bold border border-emerald-500/20">
                    汇聚点: {results.convergenceDist}
                  </span>
                )}
              </div>

              <div className="p-10 grid grid-cols-1 md:grid-cols-3 gap-12">
                {/* Column 1: Sensor & Focus Depth */}
                <div className="space-y-6">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-black block mb-2 tracking-tighter">
                      传感器尺寸 (W x H)
                    </span>
                    <div className="text-xl font-bold font-mono text-slate-200">
                      {results.sensorWidth.toFixed(2)} × {results.sensorHeight.toFixed(2)}{' '}
                      <span className="text-xs text-slate-600">mm</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-black block mb-2 tracking-tighter">
                      超焦距 (Hyperfocal)
                    </span>
                    <div className="text-xl font-bold font-mono text-blue-400">
                      {results.hyperfocal.toFixed(1)} <span className="text-xs text-slate-600">mm</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-black block mb-2 tracking-tighter">
                      {params.isBinocular
                        ? (hasFullFocus ? '满幅合焦前向深度范围' : '局部合焦前向深度范围')
                        : '合焦景深范围'}
                    </span>
                    <div className="text-sm font-bold font-mono text-amber-300">{depthRangeLabel}</div>
                    {params.isBinocular && (
                      <div className="text-[10px] text-slate-500 mt-1 font-mono space-y-0.5">
                        {hasFullFocus && extremeDepthRangeLabel && (
                          <div>极值范围: {extremeDepthRangeLabel}</div>
                        )}
                        {!hasFullFocus && results.overlapNearDepth !== null && (
                          <div className="text-amber-400/80">倾角/浅景深下无全幅同时合焦平面</div>
                        )}
                        <div>
                          沿轴对焦: L {results.cam1AxialDof.focusDistance.toFixed(1)} mm / R{' '}
                          {results.cam2AxialDof.focusDistance.toFixed(1)} mm
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 2: Angular FOV */}
                <div
                  className={`${
                    params.isBinocular
                      ? 'bg-purple-500/5 border-purple-500/10'
                      : 'bg-indigo-500/5 border-indigo-500/10'
                  } p-6 rounded-2xl border shadow-inner`}
                >
                  <span
                    className={`text-[10px] ${
                      params.isBinocular ? 'text-purple-400' : 'text-indigo-400'
                    } uppercase font-black block mb-4 tracking-[0.15em]`}
                  >
                    {params.isBinocular ? '双相机与投射器公共视场角' : '角度视场 (Angular FOV)'}
                  </span>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">有效 HFOV</span>
                      <span className="text-base font-bold font-mono text-slate-200">
                        {angleLabel(currentHfov)}
                      </span>
                    </div>
                    {params.isBinocular && (
                      <div className="flex justify-between items-center text-[10px] text-slate-500 italic">
                        <span>(单相机 HFOV: {results.hfov.toFixed(2)}°)</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">垂直 VFOV</span>
                      <span className="text-base font-bold font-mono text-slate-200">
                        {angleLabel(currentVfov)}
                      </span>
                    </div>
                    {params.isBinocular && (
                      <div className="flex justify-between items-center text-[10px] text-slate-500 italic">
                        <span>(单相机 VFOV: {results.vfov.toFixed(2)}°)</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                      <span
                        className={`text-xs ${
                          params.isBinocular ? 'text-purple-300' : 'text-indigo-300'
                        } font-bold`}
                      >
                        对角线 DFOV
                      </span>
                      <span
                        className={`text-base font-bold font-mono ${
                          params.isBinocular ? 'text-purple-400' : 'text-indigo-400'
                        }`}
                      >
                        {angleLabel(currentDfov)}
                      </span>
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
                    {params.isBinocular ? '双相机与投射器公共视野尺寸' : '物方视野尺寸'} (@{' '}
                    {Number(inputs.observation.toFixed(1))}mm)
                  </span>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">
                        {params.isBinocular ? '重合宽度 (W)' : '视野宽度 (W)'}
                      </span>
                      <span className="text-base font-bold font-mono text-slate-200">
                        {sizeLabel(displayWidth)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">
                        {params.isBinocular ? '重合高度 (H)' : '视野高度 (H)'}
                      </span>
                      <span className="text-base font-bold font-mono text-slate-200">
                        {sizeLabel(displayHeight)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                      <span className="text-xs text-emerald-300 font-bold font-mono">
                        {params.isBinocular ? '重合外接尺寸' : '视野尺寸'}
                      </span>
                      <span className="text-base font-bold font-mono text-emerald-400">
                        {hasOverlap
                          ? `${displayWidth.toFixed(0)} × ${displayHeight.toFixed(0)} mm`
                          : '无重合'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </>
            )}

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
