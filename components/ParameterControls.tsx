
import React from 'react';
import { centerOnFocus } from '../services/cameraCalculations';
import { CameraParams } from '../types';

interface Props {
  params: CameraParams;
  onChange: (newParams: CameraParams) => void;
}

const ParameterControls: React.FC<Props> = ({ params, onChange }) => {
  const [autoTilt, setAutoTilt] = React.useState(true);
  const [draft, setDraft] = React.useState<{ name: string; value: string; error: string } | null>(null);
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked, valueAsNumber } = e.target;
    if (type === 'checkbox') {
      const halfAngle = Math.atan(params.resWidth * params.pixelSize / (2000 * params.focalLength)) * 180 / Math.PI;
      if (checked && Math.max(Math.abs(params.cam1Tilt), Math.abs(params.cam2Tilt)) + halfAngle >= 90) {
        setDraft({ name, value, error: '当前视场过宽，请减小视场角后再启用双目模式' });
        return;
      }
      onChange({ ...params, [name]: checked });
      return;
    }
    const editingTilt = name === 'cam1Tilt' || name === 'cam2Tilt';
    const updated = { ...params, [name]: valueAsNumber };
    const next = autoTilt && !editingTilt ? centerOnFocus(updated) : updated;
    let error = '';
    if (!Number.isFinite(valueAsNumber)) error = '请输入有效数值';
    else if (name.startsWith('projector') && (valueAsNumber <= 0 || valueAsNumber >= 180))
      error = '投射器视场角须大于 0° 且小于 180°';
    else if (name === 'baseline' ? valueAsNumber < 0 :
      !editingTilt && valueAsNumber <= 0) error = '参数超出有效范围';
    else if (name.startsWith('res') && !Number.isInteger(valueAsNumber)) error = '像素数须为整数';
    else if (next.focusDistance <= next.focalLength) error = '对焦距离须大于焦距';
    else {
      const halfAngle = Math.atan(next.resWidth * next.pixelSize / (2000 * next.focalLength)) * 180 / Math.PI;
      if (next.isBinocular && Math.max(Math.abs(next.cam1Tilt), Math.abs(next.cam2Tilt)) + halfAngle >= 90)
        error = '视场边界须朝前：偏角绝对值加水平半视场角须小于 90°';
    }
    setDraft({ name, value, error });
    if (!error) {
      if (editingTilt) setAutoTilt(false);
      onChange(next);
    }
  };

  const handleModeToggle = (mode: 'pixel' | 'diagonal') => {
    onChange({ ...params, cocMode: mode });
  };

  const inputClasses = "w-full bg-slate-800/50 border border-slate-700 text-white text-sm rounded-lg focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 block p-2.5 transition-all outline-none hover:bg-slate-800";
  const labelClasses = "block mb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider";
  const sectionHeader = "flex items-center gap-2 text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4 mt-8 first:mt-0";

  return (
    <div onBlur={() => setDraft(null)} className="bg-slate-900/80 backdrop-blur-xl p-6 rounded-2xl border border-slate-800 shadow-2xl h-full flex flex-col overflow-hidden">
      {draft?.error && <p role="alert" className="px-4 text-amber-400">{draft.error}（保留上次有效计算）</p>}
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
              <input type="number" name="resWidth" value={draft?.name === 'resWidth' ? draft.value : params.resWidth} onChange={handleChange} className={inputClasses} />
            </div>
            <div>
              <label className={labelClasses}>分辨率高 (px)</label>
              <input type="number" name="resHeight" value={draft?.name === 'resHeight' ? draft.value : params.resHeight} onChange={handleChange} className={inputClasses} />
            </div>
          </div>
          <div className="mt-4">
            <label className={labelClasses}>像元尺寸 (μm)</label>
            <input type="number" step="0.01" name="pixelSize" value={draft?.name === 'pixelSize' ? draft.value : params.pixelSize} onChange={handleChange} className={inputClasses} />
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
              <input type="number" step="0.1" name="focalLength" value={draft?.name === 'focalLength' ? draft.value : params.focalLength} onChange={handleChange} className={inputClasses} />
            </div>
            <div>
              <label className={labelClasses}>光圈 N (f/)</label>
              <input type="number" step="0.1" name="aperture" value={draft?.name === 'aperture' ? draft.value : params.aperture} onChange={handleChange} className={inputClasses} />
            </div>
          </div>
          <div className="mt-4">
            <label className={labelClasses}>对焦物距 s (mm)</label>
            <input type="number" step="10" title="景深使用薄透镜物距；标称视场在距基线同一数值的前向平面上计算。" name="focusDistance" value={draft?.name === 'focusDistance' ? draft.value : params.focusDistance} onChange={handleChange} className={inputClasses} />
          </div>
        </div>

        {/* 双目参数 */}
        {params.isBinocular && (
          <div className="p-4 bg-purple-500/5 border border-purple-500/10 rounded-xl">
            <div className={`${sectionHeader} !text-purple-400`}>
               <span className="w-4 h-px bg-purple-400/30"></span>
               双目设置
               <button type="button" disabled={autoTilt} className="ml-auto text-xs underline disabled:no-underline" onClick={() => {
                 const next = centerOnFocus(params);
                 const halfAngle = Math.atan(next.resWidth * next.pixelSize / (2000 * next.focalLength)) * 180 / Math.PI;
                 if (next.cam1Tilt + halfAngle >= 90) {
                   setDraft({ name: 'autoTilt', value: '', error: '自动汇聚角超出有效视场，请减小基线或增大对焦距离' });
                   return;
                 }
                 setAutoTilt(true);
                 onChange(next);
               }}>{autoTilt ? '自动汇聚' : '恢复自动汇聚'}</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className={labelClasses}>基线距离 B (mm)</label>
                <input type="number" name="baseline" value={draft?.name === 'baseline' ? draft.value : params.baseline} onChange={handleChange} className={inputClasses} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>左内倾角 (°)</label>
                  <input type="number" step="any" name="cam1Tilt" onChange={handleChange} value={draft?.name === 'cam1Tilt' ? draft.value : autoTilt ? params.cam1Tilt.toFixed(3) : params.cam1Tilt} className={inputClasses} />
                </div>
                <div>
                  <label className={labelClasses}>右内倾角 (°)</label>
                  <input type="number" step="any" name="cam2Tilt" onChange={handleChange} value={draft?.name === 'cam2Tilt' ? draft.value : autoTilt ? params.cam2Tilt.toFixed(3) : params.cam2Tilt} className={inputClasses} />
                </div>
              </div>
              <div className={sectionHeader}>居中投射器</div>
              <div className="grid grid-cols-2 gap-4">
                {(['projectorHfov', 'projectorVfov'] as const).map(name => (
                  <label key={name} className={labelClasses}>
                    {name === 'projectorHfov' ? '水平视场角 (°)' : '垂直视场角 (°)'}
                    <input type="number" step="any" name={name} onChange={handleChange}
                      value={draft?.name === name ? draft.value : params[name]} className={inputClasses} />
                  </label>
                ))}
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
              <input type="number" step="0.1" name="cocFactor" value={draft?.name === 'cocFactor' ? draft.value : params.cocFactor} onChange={handleChange} className={inputClasses} />
            </div>
          ) : (
            <div>
              <label className={labelClasses}>对角线分母 (e.g. 1500)</label>
              <input type="number" step="100" name="cocRatio" value={draft?.name === 'cocRatio' ? draft.value : params.cocRatio} onChange={handleChange} className={inputClasses} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ParameterControls;
