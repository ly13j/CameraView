import React from 'react';
import type { RangeInputs, RangeReport } from '../services/workingRange';

interface Props {
  inputs: RangeInputs;
  report: RangeReport;
  focus: number;
  coc: number;
  onChange: (next: RangeInputs) => void;
  onApply: (distance: number) => void;
}

const dimensions = (s: { width: number; height: number }) =>
  s.width > 0 && s.height > 0 ? `${s.width.toFixed(1)} × ${s.height.toFixed(1)}` : '—';
const stop = (n: number) => 'F' + (Math.ceil(Math.max(0, n - 1e-9) * 100) / 100).toFixed(2);
const formatDepth = (d: number) => Number(d.toFixed(3));

export default function RangePanel({ inputs, report, focus, coc, onChange, onApply }: Props) {
  const { solution, rows, valid, visible, covered, observation, stereo, sigmaValid } = report;
  const status = !valid ? '请检查工作范围' : !visible ? '部分距离无公共视野'
    : !solution ? '物距超出模型范围' : covered ? '全程满幅合焦' : '全程景深不足';
  const [invalidObservation, setInvalidObservation] = React.useState<string | null>(null);
  const fields = [
    ['observation', '观察距离 · mm'], ['near', '最小工作距离 · mm'],
    ['far', '最大工作距离 · mm'], ['disparitySigma', '视差噪声 σd · px']
  ] as const;
  const state = (r: typeof observation) => r.field.width <= 0 ? '无重合'
    : r.full ? '满幅' : r.sharp.width > 0 ? '局部' : '失焦';

  return (
    <section className="rounded-3xl border border-slate-700 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-lg text-white">工作范围与对焦</h2>
        <span role="status" className={covered ? 'text-emerald-300' : 'text-amber-300'}>{status}</span>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {fields.map(([key, label]) => (
          <label className="text-xs text-slate-300" key={key}>{label}
            <input name={key} type="number" step="any" min="0" disabled={key === 'disparitySigma' && !stereo}
              className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 text-sky-200 px-3 py-2 text-base font-mono disabled:opacity-40"
              value={key === 'observation' ? invalidObservation ?? inputs.observation
                : Number.isFinite(inputs[key]) ? inputs[key] : ''}
              onChange={e => {
                const value = e.target.valueAsNumber;
                if (key === 'observation') {
                  const ok = Number.isFinite(value) && value > 0;
                  setInvalidObservation(ok ? null : e.target.value);
                  if (!ok) return;
                }
                onChange({ ...inputs, [key]: value });
              }} />
          </label>
        ))}
      </div>
      {invalidObservation !== null && <p role="alert">观察距离须为有限正数，暂时显示上次有效截面。</p>}
      {!valid && <p role="alert">最小工作距离须大于镜头焦距，且小于最大工作距离。</p>}
      {stereo && !sigmaValid && <p role="alert">请输入非负的视差标准差。</p>}
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <span className="text-amber-300">固定对焦 {formatDepth(focus)} mm</span>
        <span className="text-cyan-300">观察面 {formatDepth(observation.depth)} mm · {state(observation)}</span>
        <span>内接视野 {dimensions(observation.field)} mm</span>
        {observation.sigmaZ !== null && <span>σZ {observation.sigmaZ.toFixed(5)} mm</span>}
        <span>弥散圆 {(coc * 1000).toFixed(2)} μm</span>
      </div>
      {solution && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-800 px-4 py-3 text-sm">
          <span>当前对焦最低 F 数 <b>{stop(solution.currentStop)}</b></span>
          <span>最佳对焦 <b>{solution.bestFocus.toFixed(3)} mm</b></span>
          <span>最佳对焦最低 F 数 <b>{stop(solution.bestStop)}</b></span>
          <button className="rounded-lg bg-blue-600 px-3 py-2 text-white hover:bg-blue-500"
            onClick={() => onApply(solution.bestFocus)}>应用对焦并锁定角度</button>
        </div>
      )}
      {valid && <div className="overflow-x-auto">
        <table className="w-full text-right whitespace-nowrap text-xs tabular-nums">
          <thead className="text-slate-400">
            <tr>{['截面 · mm','内接视野 · mm','合焦内接 · mm','采样 mm/px','Z 灵敏度 mm/px','σZ mm','合焦'].map(h =>
              <th key={h} className="py-2 pr-3 font-medium first:text-left">{h}</th>)}</tr>
          </thead>
          <tbody>{rows.map((r,i) => (
            <tr key={i} className="border-t border-slate-800">
              <td className="text-left py-3 pr-3"><button className="text-sky-300 underline underline-offset-4"
                onClick={() => { setInvalidObservation(null); onChange({ ...inputs, observation: formatDepth(r.depth) }); }}>
                {['近端','对焦','远端'][i]} {formatDepth(r.depth)}</button></td>
              <td className="pr-3">{dimensions(r.field)}</td>
              <td className="pr-3">{dimensions(r.sharp)}</td>
              <td className="pr-3">{r.pitch.toFixed(4)}</td>
              <td className="pr-3">{r.sensitivity?.toFixed(3) ?? '—'}</td>
              <td className="pr-3">{r.sigmaZ?.toFixed(5) ?? '—'}</td>
              <td className={r.full ? 'text-emerald-300' : 'text-amber-300'}>{state(r)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>}
      <div className="text-xs leading-5 text-slate-400">
        点击截面切换观察距离，不改变对焦与角度。内接视野取公共区全宽，合焦内接仅取清晰部分。反算固定安装角，最低 F 数向上取两位小数，仅评估几何离焦。
        {stereo ? ' σZ ≈ Z² σd / (fx B)，按校正后双目近似，仅计视差随机噪声。' : ' 单目或零基线不估算 Z 精度。'}
      </div>
    </section>
  );
}
