import React, { useMemo, useState } from 'react';
import { CameraParams, CalculationResults } from '../types';
import { RangeInputs, RangeReport } from '../services/workingRange';
import {
  COMPARISON_METRICS,
  evaluateProduct,
  fmtLocalTime,
  ProductRecord,
  rangeStatusText
} from '../services/productStore';
import { exportComparisonExcel } from '../services/productExport';

interface Props {
  params: CameraParams;
  results: CalculationResults;
  rangeInputs: RangeInputs;
  report: RangeReport;
  products: ProductRecord[];
  onSaveNew: (name: string, notes: string) => ProductRecord;
  onUpdateProduct: (id: string, patch: { name?: string; notes?: string; overwriteCurrent?: boolean }) => void;
  onDeleteProduct: (id: string) => void;
  onClearAll: () => void;
  onLoadProduct: (record: ProductRecord) => void;
}

const ProductsPanel: React.FC<Props> = ({
  params,
  results,
  rangeInputs,
  report,
  products,
  onSaveNew,
  onUpdateProduct,
  onDeleteProduct,
  onClearAll,
  onLoadProduct
}) => {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => products.map(p => p.id));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [diffOnly, setDiffOnly] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Keep selectedIds synced with existing product IDs
  const validSelectedSet = useMemo(() => {
    const existing = new Set(products.map(p => p.id));
    return new Set(selectedIds.filter(id => existing.has(id)));
  }, [products, selectedIds]);

  const selectedProducts = useMemo(
    () => products.filter(p => validSelectedSet.has(p.id)),
    [products, validSelectedSet]
  );

  const evaluations = useMemo(
    () => selectedProducts.map(evaluateProduct),
    [selectedProducts]
  );

  const allSelected = products.length > 0 && validSelectedSet.size === products.length;

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  };

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('error', '请输入产品名称后再保存。');
      return;
    }
    const created = onSaveNew(trimmed, notes.trim());
    setSelectedIds(prev => [...prev, created.id]);
    setName('');
    setNotes('');
    showToast('success', `已保存产品「${created.name}」并加入对比列表。`);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(products.map(p => p.id));
  };

  const startEdit = (p: ProductRecord) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditNotes(p.notes);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      showToast('error', '产品名称不能为空。');
      return;
    }
    onUpdateProduct(editingId, { name: trimmed, notes: editNotes.trim() });
    setEditingId(null);
    showToast('success', `已更新产品名称为「${trimmed}」。`);
  };

  const handleExport = () => {
    if (!selectedProducts.length) {
      showToast('error', '请至少勾选 1 个产品后再导出 Excel。');
      return;
    }
    exportComparisonExcel(selectedProducts);
    showToast('success', `已导出 ${selectedProducts.length} 个产品的对比 Excel（含对比矩阵、明细表与工作范围截面）。`);
  };

  const visibleMetrics = useMemo(() => {
    if (!diffOnly || evaluations.length < 2) return COMPARISON_METRICS;
    return COMPARISON_METRICS.filter(metric => {
      const vals = evaluations.map(ev => metric.format(ev));
      return new Set(vals).size > 1;
    });
  }, [diffOnly, evaluations]);

  return (
    <div className="space-y-8">
      {/* Save Current Simulation Card */}
      <section className="rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]"></div>
            <h2 className="text-lg font-extrabold text-white tracking-tight">保存当前仿真为产品方案</h2>
          </div>
          <span className="text-xs text-slate-400">数据保存在本地浏览器，可随时回放或导出 Excel 横向对比</span>
        </div>

        {/* Snapshot preview chips */}
        <div className="flex flex-wrap gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
            {params.isBinocular ? '双目系统' : '单目相机'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
            {params.resWidth}×{params.resHeight} · {params.pixelSize}μm
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
            f={params.focalLength}mm · F{params.aperture} · 对焦 {Number(params.focusDistance.toFixed(1))}mm
          </span>
          {params.isBinocular && (
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-300 border border-purple-500/20">
              B={params.baseline}mm · {params.cam1Tilt.toFixed(2)}°/{params.cam2Tilt.toFixed(2)}° · 投射 {params.projectorHfov}°×{params.projectorVfov}°
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            观察 {Number(rangeInputs.observation.toFixed(1))}mm · 量程 {rangeInputs.near}~{rangeInputs.far}mm ({rangeStatusText(report)})
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
            内接 {report.observation.field.width > 0 ? `${report.observation.field.width.toFixed(1)}×${report.observation.field.height.toFixed(1)}mm` : '无重合'} · 采样 {report.observation.pitch.toFixed(4)}mm/px · 超焦距 {results.hyperfocal.toFixed(0)}mm
          </span>
        </div>

        {/* Save form */}
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 text-xs text-slate-300">
            产品名称 <span className="text-rose-400">*</span>
            <input
              type="text"
              name="productName"
              placeholder="例如：Pro-6mm-B125 / S-Ultra"
              value={name}
              onChange={e => setName(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-slate-950 border border-slate-700 text-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            />
          </label>
          <label className="md:col-span-5 text-xs text-slate-300">
            备注说明（选填）
            <input
              type="text"
              name="productNotes"
              placeholder="例如：12mm 定焦方案、客户产线近距检测"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-slate-950 border border-slate-700 text-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            />
          </label>
          <div className="md:col-span-3">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/20 transition-colors flex items-center justify-center gap-2"
            >
              <i className="fas fa-bookmark"></i>
              保存当前产品
            </button>
          </div>
        </form>

        {toast && (
          <div
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-2.5 rounded-xl text-xs flex items-center justify-between border ${
              toast.type === 'error'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="opacity-70 hover:opacity-100 ml-3"
              aria-label="关闭提示"
            >
              ×
            </button>
          </div>
        )}
      </section>

      {/* Saved Products List & Export Toolbar */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900 overflow-hidden shadow-2xl">
        <div className="px-6 py-5 bg-slate-800/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h3 className="text-sm font-black uppercase tracking-[0.15em] text-slate-200">
              已保存产品库 ({products.length})
            </h3>
            {products.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-xs text-sky-400 hover:text-sky-300 underline underline-offset-4"
              >
                {allSelected ? '取消全选' : '全选参与对比'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {products.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-2 text-xs bg-rose-500/10 border border-rose-500/30 px-3 py-1.5 rounded-xl">
                  <span className="text-rose-300">确认清空全部 {products.length} 个产品？</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setSelectedIds([]);
                      setConfirmClear(false);
                      showToast('success', '已清空所有已保存产品。');
                    }}
                    className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold hover:bg-rose-500"
                  >
                    确认
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 hover:bg-slate-600"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 border border-slate-700 transition-colors"
                >
                  <i className="fas fa-trash-can mr-1.5"></i>清空
                </button>
              )
            )}

            <button
              type="button"
              onClick={handleExport}
              disabled={selectedProducts.length === 0}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white shadow-lg shadow-emerald-600/20 transition-colors flex items-center gap-2"
            >
              <i className="fas fa-file-excel"></i>
              导出对比 Excel ({selectedProducts.length})
            </button>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-800 flex items-center justify-center text-slate-500 text-xl">
              <i className="fas fa-box-open"></i>
            </div>
            <p className="text-sm font-bold text-slate-300">尚未保存任何产品方案</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              在左侧调好光学与双目参数后，在上方输入产品名点击「保存当前产品」，即可留存多组方案并一键导出 Excel 横向对比表。
            </p>
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {products.map(p => {
              const checked = validSelectedSet.has(p.id);
              const isEditing = editingId === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-4 transition-all space-y-3 ${
                    checked
                      ? 'bg-slate-800/70 border-blue-500/50 shadow-lg shadow-blue-500/5'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-blue-500 text-white px-2.5 py-1.5 text-sm outline-none"
                        placeholder="产品名称"
                      />
                      <input
                        type="text"
                        value={editNotes}
                        onChange={e => setEditNotes(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 text-slate-300 px-2.5 py-1.5 text-xs outline-none"
                        placeholder="备注说明"
                      />
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-500"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(p.id)}
                            className="mt-1 rounded border-slate-600 accent-blue-500 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white truncate" title={p.name}>
                              {p.name}
                            </div>
                            {p.notes && (
                              <div className="text-[11px] text-slate-400 truncate mt-0.5" title={p.notes}>
                                {p.notes}
                              </div>
                            )}
                          </div>
                        </label>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {fmtLocalTime(p.savedAt).slice(5)}
                        </span>
                      </div>

                      <div className="text-[11px] font-mono text-slate-300 bg-slate-950/70 rounded-xl p-2.5 space-y-1 border border-slate-800/80">
                        <div className="flex justify-between">
                          <span className="text-slate-500">传感器/镜头</span>
                          <span>
                            {p.params.resWidth}×{p.params.resHeight} · f{p.params.focalLength} · F{p.params.aperture}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">对焦 / 范围</span>
                          <span>
                            {Number(p.params.focusDistance.toFixed(1))} / {p.rangeInputs.near}~{p.rangeInputs.far}mm
                          </span>
                        </div>
                        {p.params.isBinocular && (
                          <div className="flex justify-between">
                            <span className="text-slate-500">基线 / 倾角</span>
                            <span>
                              B{p.params.baseline} · {p.params.cam1Tilt.toFixed(1)}°/{p.params.cam2Tilt.toFixed(1)}°
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadProduct(p);
                            showToast('success', `已将「${p.name}」的参数与工作范围加载到仿真器。`);
                          }}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs font-bold border border-blue-500/30 transition-colors"
                        >
                          加载回放
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateProduct(p.id, { overwriteCurrent: true });
                            showToast('success', `已用当前仿真参数覆盖更新「${p.name}」。`);
                          }}
                          title="用当前左侧参数与工作范围覆盖更新此产品"
                          className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs border border-slate-700 transition-colors"
                        >
                          覆盖更新
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          title="修改产品名称或备注"
                          className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs border border-slate-700 transition-colors"
                        >
                          <i className="fas fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProduct(p.id);
                            setSelectedIds(prev => prev.filter(item => item !== p.id));
                          }}
                          title="删除此产品"
                          className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-xs border border-slate-700 transition-colors"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Side-by-Side Comparison Matrix */}
      {evaluations.length > 0 && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900 overflow-hidden shadow-2xl">
          <div className="px-6 py-5 bg-slate-800/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]"></div>
              <h3 className="text-sm font-black uppercase tracking-[0.15em] text-slate-200">
                实时横向对比矩阵 ({evaluations.length} 款产品)
              </h3>
            </div>
            {evaluations.length >= 2 && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={diffOnly}
                  onChange={e => setDiffOnly(e.target.checked)}
                  className="accent-cyan-400 cursor-pointer"
                />
                仅显示存在差异的指标
              </label>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/70 border-b border-slate-800 text-slate-400">
                  <th className="py-3 px-4 font-bold whitespace-nowrap sticky left-0 bg-slate-950 z-10 w-28">
                    分类
                  </th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap sticky left-28 bg-slate-950 z-10 border-r border-slate-800 min-w-[175px]">
                    对比指标
                  </th>
                  {evaluations.map(ev => (
                    <th key={ev.record.id} className="py-3 px-4 font-bold text-white whitespace-nowrap min-w-[160px]">
                      <div className="truncate max-w-[200px]" title={ev.record.name}>
                        {ev.record.name}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleMetrics.map((metric, idx) => {
                  const values = evaluations.map(ev => metric.format(ev));
                  const hasDiff = evaluations.length >= 2 && new Set(values).size > 1;
                  const prevGroup = idx > 0 ? visibleMetrics[idx - 1].group : '';
                  const showGroup = metric.group !== prevGroup;
                  return (
                    <tr
                      key={metric.key}
                      className={`border-b border-slate-800/70 transition-colors hover:bg-slate-800/30 ${
                        hasDiff ? 'bg-blue-500/[0.04]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 text-[11px] font-bold text-slate-500 whitespace-nowrap sticky left-0 bg-slate-900 z-10">
                        {showGroup ? metric.group : ''}
                      </td>
                      <td className="py-2.5 px-4 text-slate-300 font-medium whitespace-nowrap sticky left-28 bg-slate-900 z-10 border-r border-slate-800">
                        {metric.label}
                        {hasDiff && (
                          <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-cyan-400 align-middle" title="各方案数值不同" />
                        )}
                      </td>
                      {values.map((val, colIdx) => (
                        <td
                          key={evaluations[colIdx].record.id}
                          className={`py-2.5 px-4 font-mono whitespace-nowrap ${
                            hasDiff ? 'text-cyan-200 font-semibold' : 'text-slate-300'
                          }`}
                        >
                          {val}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {diffOnly && visibleMetrics.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">
              所选产品的所有指标完全一致，无差异项。
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default ProductsPanel;
