import * as XLSX from 'xlsx';
import {
  COMPARISON_METRICS,
  evaluateProduct,
  ProductEvaluation,
  ProductRecord,
  sectionStatusText
} from './productStore';

function computeColWidths(rows: (string | number)[][]): XLSX.ColInfo[] {
  const maxCols = Math.max(0, ...rows.map(r => r.length));
  const widths: number[] = Array(maxCols).fill(10);
  for (const row of rows) {
    row.forEach((cell, idx) => {
      const str = String(cell ?? '');
      // CJK characters occupy ~2 display columns in Excel
      let len = 0;
      for (const ch of str) len += ch.charCodeAt(0) > 255 ? 2 : 1;
      widths[idx] = Math.min(48, Math.max(widths[idx], len + 3));
    });
  }
  return widths.map(wch => ({ wch }));
}

function uniqueColumnNames(evaluations: ProductEvaluation[]): string[] {
  const counts = new Map<string, number>();
  return evaluations.map(ev => {
    const base = ev.record.name || '未命名产品';
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  });
}

/**
 * Build a multi-sheet Excel workbook comparing all selected product configurations:
 *  - Sheet 1: 产品对比矩阵 (metrics as rows, products as columns)
 *  - Sheet 2: 产品明细表 (products as rows, metrics as columns)
 *  - Sheet 3: 工作范围截面明细 (near / focus / far section breakdown per product)
 */
export function buildComparisonWorkbook(products: ProductRecord[]): XLSX.WorkBook {
  const evaluations = products.map(evaluateProduct);
  const colNames = uniqueColumnNames(evaluations);

  // Sheet 1: Transposed comparison matrix (ideal for side-by-side optical comparison)
  const matrixRows: (string | number)[][] = [
    ['参数分类', '对比指标', ...colNames],
    ...COMPARISON_METRICS.map(metric => [
      metric.group,
      metric.label,
      ...evaluations.map(ev => metric.format(ev))
    ])
  ];

  // Sheet 2: Flat product table (ideal for Excel sorting/filtering)
  const detailRows: (string | number)[][] = [
    ['产品名称', ...COMPARISON_METRICS.map(m => m.label)],
    ...evaluations.map((ev, idx) => [
      colNames[idx],
      ...COMPARISON_METRICS.map(m => m.format(ev))
    ])
  ];

  // Sheet 3: Near / Focus / Far working-range section details per product
  const sectionLabels = ['近端', '对焦', '远端'];
  const sectionRows: (string | number)[][] = [
    [
      '产品名称',
      '截面',
      '深度 (mm)',
      '内接宽度 (mm)',
      '内接高度 (mm)',
      '合焦内接宽度 (mm)',
      '合焦内接高度 (mm)',
      '采样间距 (mm/px)',
      'Z 灵敏度 (mm/px)',
      'Z 噪声 σZ (mm)',
      '合焦状态'
    ]
  ];
  evaluations.forEach((ev, idx) => {
    const name = colNames[idx];
    ev.report.rows.forEach((row, rowIdx) => {
      sectionRows.push([
        name,
        sectionLabels[rowIdx] ?? `截面${rowIdx + 1}`,
        Number(row.depth.toFixed(3)),
        row.field.width > 0 ? Number(row.field.width.toFixed(2)) : 0,
        row.field.height > 0 ? Number(row.field.height.toFixed(2)) : 0,
        row.sharp.width > 0 ? Number(row.sharp.width.toFixed(2)) : 0,
        row.sharp.height > 0 ? Number(row.sharp.height.toFixed(2)) : 0,
        Number(row.pitch.toFixed(4)),
        row.sensitivity !== null ? Number(row.sensitivity.toFixed(4)) : '—',
        row.sigmaZ !== null ? Number(row.sigmaZ.toFixed(5)) : '—',
        sectionStatusText(row)
      ]);
    });
  });

  const wb = XLSX.utils.book_new();
  const sheets: [string, (string | number)[][]][] = [
    ['产品对比矩阵', matrixRows],
    ['产品明细表', detailRows],
    ['工作范围截面明细', sectionRows]
  ];

  for (const [sheetName, data] of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = computeColWidths(data);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  return wb;
}

export function exportComparisonExcel(products: ProductRecord[], fileName?: string): void {
  if (!products.length) return;
  const wb = buildComparisonWorkbook(products);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  const targetName = fileName ?? `OptiView_产品对比_${stamp}.xlsx`;
  XLSX.writeFile(wb, targetName);
}
