import React, { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { CameraParams, CalculationResults } from '../types';

interface Props {
  params: CameraParams;
  results: CalculationResults;
}

declare const __GEMINI_API_KEY__: string | undefined;

function resolveApiKey(): string {
  const viteKey = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GEMINI_API_KEY;
  if (viteKey) return viteKey;
  if (typeof __GEMINI_API_KEY__ !== 'undefined' && __GEMINI_API_KEY__) return __GEMINI_API_KEY__;
  return '';
}

const AIInsights: React.FC<Props> = ({ params, results }) => {
  const [insight, setInsight] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const apiKey = resolveApiKey();

  const fetchInsight = async () => {
    if (!apiKey) {
      setError('未检测到 Gemini API Key，请在 .env.local 中配置 GEMINI_API_KEY（或 VITE_GEMINI_API_KEY）后重启。');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const ai = new GoogleGenAI({ apiKey });
      const stereoSummary = params.isBinocular
        ? `
        - 工作模式: 双目 + 居中投射器
        - 基线距离: ${params.baseline} mm
        - 左右内倾角: ${params.cam1Tilt.toFixed(2)}° / ${params.cam2Tilt.toFixed(2)}°
        - 投射器视场角: ${params.projectorHfov}° × ${params.projectorVfov}°
        - 光轴汇聚点: ${results.convergenceDist}
        - 公共有效视场 (@${params.focusDistance}mm): ${results.overlapWidthFocus.toFixed(1)} × ${results.overlapHeight.toFixed(1)} mm (HFOV ${results.overlapHfov.toFixed(2)}°, VFOV ${results.overlapVfov.toFixed(2)}°)`
        : `
        - 工作模式: 单目相机
        - 物方视野 (@${params.focusDistance}mm): ${results.objectWidth.toFixed(1)} × ${results.objectHeight.toFixed(1)} mm`;

      const prompt = `
        你是一名工业机器视觉与光学系统工程师，请分析以下相机仿真配置并给出简明专业的中文诊断（3-4 条要点）：
        - 分辨率与像元: ${params.resWidth}×${params.resHeight}, ${params.pixelSize} μm (传感器 ${results.sensorWidth.toFixed(2)}×${results.sensorHeight.toFixed(2)} mm)
        - 镜头参数: f = ${params.focalLength} mm, f/${params.aperture}, 工作面深度 s = ${params.focusDistance} mm
        - 单相机 FOV: HFOV ${results.hfov.toFixed(2)}°, VFOV ${results.vfov.toFixed(2)}°, DFOV ${results.dfov.toFixed(2)}°
        - 标称采样间距: ${results.spatialResolution.toFixed(4)} mm/px
        - 景深 (DOF): ${results.totalDof === 'Infinity' ? '无穷远' : `${results.totalDof} mm`} (超焦距 ${results.hyperfocal.toFixed(1)} mm)
        ${stereoSummary}

        请重点评估：
        1. 适用工业场景与视场利用率（双目下需关注投射器与相机视场匹配及基线深度精度）；
        2. 光学风险（例如艾里斑衍射极限与像元尺寸匹配、景深是否充足、近摄呼吸效应等）；
        3. 可落地的参数优化建议。
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
      });

      setInsight(response.text || '暂时无法生成诊断内容。');
    } catch (err) {
      console.error('Error fetching AI insights:', err);
      setError('AI 诊断服务调用失败，请检查网络或 API Key 配置。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
      <div className="px-8 py-5 bg-slate-800/40 border-b border-slate-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]"></div>
          <h4 className="text-sm font-black uppercase tracking-[0.2em] text-slate-300">
            AI 光学系统诊断（按需触发）
          </h4>
        </div>
        <button
          type="button"
          onClick={fetchInsight}
          disabled={loading}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors flex items-center gap-2"
        >
          <i className={`fas ${loading ? 'fa-circle-notch animate-spin' : 'fa-wand-magic-sparkles'}`}></i>
          {loading ? '分析中...' : insight ? '重新诊断' : '生成诊断'}
        </button>
      </div>

      <div className="p-8">
        {error && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3">
            {error}
          </p>
        )}
        {!error && !insight && !loading && (
          <p className="text-xs text-slate-500">
            点击右上角「生成诊断」，结合当前{params.isBinocular ? '双目、投射器与景深' : '单目与景深'}参数评估衍射极限、视场匹配及优化建议（纯离线计算无需配置 API Key）。
          </p>
        )}
        {loading && (
          <div className="animate-pulse space-y-2">
            <div className="h-3.5 bg-slate-800 rounded w-3/4"></div>
            <div className="h-3.5 bg-slate-800 rounded w-5/6"></div>
            <div className="h-3.5 bg-slate-800 rounded w-1/2"></div>
          </div>
        )}
        {!loading && insight && (
          <div className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
            {insight}
          </div>
        )}
      </div>
    </div>
  );
};

export default AIInsights;
