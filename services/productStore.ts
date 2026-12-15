import { CameraParams, CalculationResults } from '../types';
import { calculateCameraMetrics } from './cameraCalculations';
import { analyzeRange, minimumDisplayedStop, RangeInputs, RangeReport } from './workingRange';

export interface ProductRecord {
  id: string;
  name: string;
  notes: string;
  savedAt: string; // ISO timestamp
  params: CameraParams;
  rangeInputs: RangeInputs;
}

export interface ProductEvaluation {
  record: ProductRecord;
  results: CalculationResults;
  report: RangeReport;
}

export interface ComparisonMetricRow {
  group: string;
  label: string;
  key: string;
  format: (ev: ProductEvaluation) => string;
}

export const STORAGE_KEY = 'optiview.savedProducts.v1';

export function createProductRecord(
  name: string,
  notes: string,
  params: CameraParams,
  rangeInputs: RangeInputs
): ProductRecord {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    name: name.trim(),
    notes: notes.trim(),
    savedAt: new Date().toISOString(),
    params: { ...params },
    rangeInputs: { ...rangeInputs }
  };
}

function isValidRecord(item: unknown): item is ProductRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return false;
  if (!r.params || typeof r.params !== 'object') return false;
  if (!r.rangeInputs || typeof r.rangeInputs !== 'object') return false;
  const p = r.params as Record<string, unknown>;
  return (
    typeof p.resWidth === 'number' &&
    typeof p.resHeight === 'number' &&
    typeof p.focalLength === 'number' &&
    typeof p.focusDistance === 'number'
  );
}

export function loadProducts(): ProductRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecord).map(r => ({
      ...r,
      notes: typeof r.notes === 'string' ? r.notes : '',
      savedAt: typeof r.savedAt === 'string' ? r.savedAt : new Date().toISOString()
    }));
  } catch {
    return [];
  }
}

export function saveProducts(products: ProductRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function evaluateProduct(record: ProductRecord): ProductEvaluation {
  const results = calculateCameraMetrics(record.params);
  const report = analyzeRange(record.params, results, record.rangeInputs);
  return { record, results, report };
}

const fmtNum = (val: number, digits = 1) => Number(val.toFixed(digits)).toString();

const fmtBox = (s: { width: number; height: number }) =>
  s.width > 0 && s.height > 0 ? `${s.width.toFixed(1)} × ${s.height.toFixed(1)}` : '无重合';

const fmtStop = (n: number) => `F${minimumDisplayedStop(n).toFixed(2)}`;

export function sectionStatusText(obs: RangeReport['observation']): string {
  if (obs.field.width <= 0) return '无重合';
  if (obs.full) return '满幅合焦';
  if (obs.sharp.width > 0) return '局部合焦';
  return '失焦';
}

export function rangeStatusText(report: RangeReport): string {
  if (!report.valid) return '工作范围无效';
  if (!report.visible) return '部分距离无公共视野';
  if (!report.solution) return '物距超出模型范围';
  return report.covered ? '全程满幅合焦' : '全程景深不足';
}

function fmtDepthRange(near: number | null, far: number | string | null): string {
  if (near === null) return '—';
  const farStr = far === 'Infinity' ? '∞' : `${(far as number).toFixed(1)}`;
  return `${near.toFixed(1)} ~ ${farStr}`;
}

function fmtDofLength(near: number | null, far: number | string | null): string {
  if (near === null) return '—';
  if (far === 'Infinity') return `${near.toFixed(1)} ~ ∞`;
  return `${((far as number) - near).toFixed(1)}`;
}

export function fmtLocalTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const COMPARISON_METRICS: ComparisonMetricRow[] = [
  // 基本信息
  { group: '基本信息', key: 'mode', label: '工作模式', format: ({ record }) => (record.params.isBinocular ? '双目视觉系统' : '单目相机') },
  { group: '基本信息', key: 'notes', label: '备注说明', format: ({ record }) => record.notes || '—' },
  { group: '基本信息', key: 'savedAt', label: '保存时间', format: ({ record }) => fmtLocalTime(record.savedAt) },

  // 传感器与镜头
  { group: '传感器与镜头', key: 'resolution', label: '分辨率 (px)', format: ({ record }) => `${record.params.resWidth} × ${record.params.resHeight}` },
  { group: '传感器与镜头', key: 'pixelSize', label: '像元尺寸 (μm)', format: ({ record }) => fmtNum(record.params.pixelSize, 2) },
  { group: '传感器与镜头', key: 'sensorSize', label: '传感器尺寸 (mm)', format: ({ results }) => `${results.sensorWidth.toFixed(2)} × ${results.sensorHeight.toFixed(2)}` },
  { group: '传感器与镜头', key: 'focalLength', label: '焦距 f (mm)', format: ({ record }) => fmtNum(record.params.focalLength, 2) },
  { group: '传感器与镜头', key: 'aperture', label: '光圈 N (f/)', format: ({ record }) => `F${fmtNum(record.params.aperture, 2)}` },
  { group: '传感器与镜头', key: 'focusDistance', label: '对焦面距离 s (mm)', format: ({ record }) => fmtNum(record.params.focusDistance, 2) },
  { group: '传感器与镜头', key: 'coc', label: '允许弥散圆 CoC (μm)', format: ({ results }) => (results.coc * 1000).toFixed(2) },
  { group: '传感器与镜头', key: 'singleFov', label: '单相机 FOV H/V/D (°)', format: ({ results }) => `${results.hfov.toFixed(1)} / ${results.vfov.toFixed(1)} / ${results.dfov.toFixed(1)}` },

  // 双目与投射器
  { group: '双目与投射器', key: 'baseline', label: '基线距离 B (mm)', format: ({ record }) => (record.params.isBinocular ? fmtNum(record.params.baseline, 2) : '—') },
  {
    group: '双目与投射器',
    key: 'tilts',
    label: '左 / 右内倾角 (°)',
    format: ({ record }) =>
      record.params.isBinocular
        ? `${record.params.cam1Tilt.toFixed(2)}° / ${record.params.cam2Tilt.toFixed(2)}°`
        : '—'
  },
  {
    group: '双目与投射器',
    key: 'projectorFov',
    label: '投射器 FOV H×V (°)',
    format: ({ record }) =>
      record.params.isBinocular
        ? `${fmtNum(record.params.projectorHfov, 1)}° × ${fmtNum(record.params.projectorVfov, 1)}°`
        : '—'
  },
  {
    group: '双目与投射器',
    key: 'convergence',
    label: '光轴汇聚点',
    format: ({ record, results }) => (record.params.isBinocular ? String(results.convergenceDist ?? '—') : '—')
  },

  // 景深与合焦范围
  { group: '景深与合焦', key: 'hyperfocal', label: '超焦距 H (mm)', format: ({ results }) => results.hyperfocal.toFixed(1) },
  {
    group: '景深与合焦',
    key: 'fullFocusRange',
    label: '满幅合焦范围 (mm)',
    format: ({ record, results }) =>
      record.params.isBinocular
        ? fmtDepthRange(results.fullFocusNearDepth, results.fullFocusFarDepth)
        : fmtDepthRange(Number(results.nearLimit), results.farLimit)
  },
  {
    group: '景深与合焦',
    key: 'fullDof',
    label: '满幅合焦景深 (mm)',
    format: ({ record, results }) =>
      record.params.isBinocular
        ? fmtDofLength(results.fullFocusNearDepth, results.fullFocusFarDepth)
        : results.totalDof === 'Infinity'
          ? '无穷远'
          : String(results.totalDof)
  },
  {
    group: '景深与合焦',
    key: 'extremeRange',
    label: '极值合焦范围 (mm)',
    format: ({ record, results }) =>
      record.params.isBinocular
        ? fmtDepthRange(results.overlapNearDepth, results.overlapFarDepth)
        : fmtDepthRange(Number(results.nearLimit), results.farLimit)
  },

  // 观察面指标
  { group: '观察面指标', key: 'obsDepth', label: '观察面深度 (mm)', format: ({ report }) => fmtNum(report.observation.depth, 2) },
  { group: '观察面指标', key: 'obsState', label: '观察面合焦状态', format: ({ report }) => sectionStatusText(report.observation) },
  { group: '观察面指标', key: 'obsInscribed', label: '观察面内接视野 (mm)', format: ({ report }) => fmtBox(report.observation.field) },
  { group: '观察面指标', key: 'obsSharp', label: '观察面合焦内接 (mm)', format: ({ report }) => fmtBox(report.observation.sharp) },
  {
    group: '观察面指标',
    key: 'obsOuter',
    label: '观察面外接视野 (mm)',
    format: ({ report }) =>
      report.observation.field.width > 0
        ? `${report.observation.field.width.toFixed(1)} × ${report.observation.field.outerHeight.toFixed(1)}`
        : '无重合'
  },
  {
    group: '观察面指标',
    key: 'obsAngles',
    label: '观察面公共 FOV H/V/D (°)',
    format: ({ report }) =>
      report.observation.field.width > 0
        ? `${report.observation.field.hfov.toFixed(1)} / ${report.observation.field.vfov.toFixed(1)} / ${report.observation.field.dfov.toFixed(1)}`
        : '无重合'
  },
  { group: '观察面指标', key: 'obsPitch', label: '采样间距 (mm/px)', format: ({ report }) => report.observation.pitch.toFixed(4) },
  {
    group: '观察面指标',
    key: 'obsSensitivity',
    label: 'Z 灵敏度 (mm/px)',
    format: ({ report }) => (report.observation.sensitivity !== null ? report.observation.sensitivity.toFixed(3) : '—')
  },
  {
    group: '观察面指标',
    key: 'obsSigmaZ',
    label: 'Z 噪声 σZ (mm)',
    format: ({ report }) => (report.observation.sigmaZ !== null ? report.observation.sigmaZ.toFixed(5) : '—')
  },

  // 工作范围评估
  {
    group: '工作范围评估',
    key: 'workRange',
    label: '目标工作范围 (mm)',
    format: ({ record }) =>
      Number.isFinite(record.rangeInputs.near) && Number.isFinite(record.rangeInputs.far)
        ? `${fmtNum(record.rangeInputs.near, 1)} ~ ${fmtNum(record.rangeInputs.far, 1)}`
        : '—'
  },
  { group: '工作范围评估', key: 'rangeStatus', label: '全程合焦判定', format: ({ report }) => rangeStatusText(report) },
  {
    group: '工作范围评估',
    key: 'currentMinStop',
    label: '当前对焦最低 F 数',
    format: ({ report }) => (report.solution ? fmtStop(report.solution.currentStop) : '—')
  },
  {
    group: '工作范围评估',
    key: 'bestFocus',
    label: '推荐最佳对焦 (mm)',
    format: ({ report }) => (report.solution ? report.solution.bestFocus.toFixed(2) : '—')
  },
  {
    group: '工作范围评估',
    key: 'bestMinStop',
    label: '最佳对焦最低 F 数',
    format: ({ report }) => (report.solution ? fmtStop(report.solution.bestStop) : '—')
  },
  {
    group: '工作范围评估',
    key: 'nearFov',
    label: '近端内接视野 (mm)',
    format: ({ report }) => (report.rows[0] ? fmtBox(report.rows[0].field) : '—')
  },
  {
    group: '工作范围评估',
    key: 'focusFov',
    label: '对焦面内接视野 (mm)',
    format: ({ report }) => (report.rows[1] ? fmtBox(report.rows[1].field) : '—')
  },
  {
    group: '工作范围评估',
    key: 'farFov',
    label: '远端内接视野 (mm)',
    format: ({ report }) => (report.rows[2] ? fmtBox(report.rows[2].field) : '—')
  }
];
