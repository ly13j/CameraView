
import React from 'react';
import { CameraParams } from '../types';

interface Props {
  params: CameraParams;
  onChange: (newParams: CameraParams) => void;
}

const ParameterControls: React.FC<Props> = ({ params, onChange }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    onChange({
      ...params,
      [name]: type === 'checkbox' ? checked : (parseFloat(value) || 0),
    });
  };

  const handleModeToggle = (mode: 'pixel' | 'diagonal') => {
    onChange({ ...params, cocMode: mode });
  };

  const inputClasses = "w-full bg-slate-800/50 border border-slate-700 text-white text-sm rounded-lg focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 block p-2.5 transition-all outline-none hover:bg-slate-800";
  const labelClasses = "block mb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider";
  const sectionHeader = "flex items-center gap-2 text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4 mt-8 first:mt-0";

  return (
    <div className="bg-slate-900/80 backdrop-blur-xl p-6 rounded-2xl border border-slate-800 shadow-2xl h-full flex flex-col overflow-hidden">
      {/* 头部：固定高度 */}
      <div className="flex-none">
        <div className="flex items-center gap-3 mb-6 border-b border-slate-800 pb-4">
          <div className="p-2 bg-blue-600/20 rounded-lg">
            <i className="fas fa-sliders text-blue-400 text-lg"></i>
          </div>
          <h3 className="text-xl font-extrabold text-white tracking-tight">光学参数配置</h3>
        </div>
        
        {/* 工作模式选择：固定高度 */}
        <div className="flex items-center justify-between p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl mb-6">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${params.isBinocular ? 'bg-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.5)]' : 'bg-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.5)]'}`}></div>
            <span className="text-sm font-bold text-slate-200">
              {params.isBinocular ? '双目视觉系统' : '单目相机模式'}
            </span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" name="isBinocular" 
              checked={params.isBinocular} 
              onChange={handleChange} 
              className="sr-only peer" 
            />
            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
          </label>
        </div>
      </div>

      {/* 可滚动区域：占据剩余空间 */}
      <div className="flex-1 overflow-y-auto pr-2 space-y-6 min-h-0 custom-scrollbar">
        {/* 传感器参数 */}
        <div>
          <div className={sectionHeader}>
            <span className="w-4 h-px bg-blue-400/30"></span>
            传感器与像素
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClasses}>分辨率宽 (px)</label>
              <input type="number" name="resWidth" value={params.resWidth} onChange={handleChange} className={inputClasses} />
            </div>
            <div>
              <label className={labelClasses}>分辨率高 (px)</label>
              <input type="number" name="resHeight" value={params.resHeight} onChange={handleChange} className={inputClasses} />
            </div>
          </div>
          <div className="mt-4">
            <label className={labelClasses}>像元尺寸 (μm)</label>
            <input type="number" step="0.01" name="pixelSize" value={params.pixelSize} onChange={handleChange} className={inputClasses} />
          </div>
        </div>

        {/* 镜头参数 */}
        <div>
          <div className={sectionHeader}>
            <span className="w-4 h-px bg-blue-400/30"></span>
            光学镜头
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClasses}>焦距 f (mm)</label>
              <input type="number" step="1" name="focalLength" value={params.focalLength} onChange={handleChange} className={inputClasses} />
            </div>
            <div>
              <label className={labelClasses}>光圈 N (f/)</label>
              <input type="number" step="0.1" name="aperture" value={params.aperture} onChange={handleChange} className={inputClasses} />
            </div>
          </div>
          <div className="mt-4">
            <label className={labelClasses}>对焦距离 s (mm)</label>
            <input type="number" step="10" name="focusDistance" value={params.focusDistance} onChange={handleChange} className={inputClasses} />
          </div>
        </div>

        {/* 双目参数 */}
        {params.isBinocular && (
          <div className="p-4 bg-purple-500/5 border border-purple-500/10 rounded-xl">
            <div className={`${sectionHeader} !text-purple-400`}>
               <span className="w-4 h-px bg-purple-400/30"></span>
               双目设置
            </div>
            <div className="space-y-4">
              <div>
                <label className={labelClasses}>基线距离 B (mm)</label>
                <input type="number" name="baseline" value={params.baseline} onChange={handleChange} className={inputClasses} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>左偏角 (°)</label>
                  <input type="number" step="0.5" name="cam1Tilt" value={params.cam1Tilt} onChange={handleChange} className={inputClasses} />
                </div>
                <div>
                  <label className={labelClasses}>右偏角 (°)</label>
                  <input type="number" step="0.5" name="cam2Tilt" value={params.cam2Tilt} onChange={handleChange} className={inputClasses} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 弥散圆控制 */}
        <div className="pb-4">
          <div className={sectionHeader}>
            <span className="w-4 h-px bg-blue-400/30"></span>
            弥散圆 (CoC)
          </div>
          <div className="bg-slate-800/30 p-1 rounded-lg flex mb-4">
            <button 
              onClick={() => handleModeToggle('pixel')} 
              className={`flex-1 py-1.5 text-[10px] font-bold rounded-md transition-all ${params.cocMode === 'pixel' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
            >
              基于像元
            </button>
            <button 
              onClick={() => handleModeToggle('diagonal')} 
              className={`flex-1 py-1.5 text-[10px] font-bold rounded-md transition-all ${params.cocMode === 'diagonal' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
            >
              基于对角线
            </button>
          </div>
          {params.cocMode === 'pixel' ? (
            <div>
              <label className={labelClasses}>CoC 倍数 (e.g. 2.0)</label>
              <input type="number" step="0.1" name="cocFactor" value={params.cocFactor} onChange={handleChange} className={inputClasses} />
            </div>
          ) : (
            <div>
              <label className={labelClasses}>对角线分母 (e.g. 1500)</label>
              <input type="number" step="100" name="cocRatio" value={params.cocRatio} onChange={handleChange} className={inputClasses} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ParameterControls;
