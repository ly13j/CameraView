import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false } });
after(() => server.close());
const { calculateCameraMetrics: calculate } = await server.ssrLoadModule('/services/cameraCalculations.ts');
const { focusPlanes, observationAxialExtent, viewPlanes, volumeVertices } = await server.ssrLoadModule('/services/frustum.ts');
const { analyzeRange, minimumDisplayedStop, selectSection } = await server.ssrLoadModule('/services/workingRange.ts');
const { COMPARISON_METRICS, createProductRecord } = await server.ssrLoadModule('/services/productStore.ts');
const { buildComparisonWorkbook } = await server.ssrLoadModule('/services/productExport.ts');
import * as XLSX from 'xlsx';
const defaults = {
  resWidth: 2448, resHeight: 2048, pixelSize: 3.45, focalLength: 25, aperture: 2.8,
  focusDistance: 1000, cocMode: 'pixel', cocFactor: 1.5, cocRatio: 1500,
  isBinocular: true, projectorHfov: 60, projectorVfov: 40, baseline: 65, cam1Tilt: 2, cam2Tilt: 2
};
function close(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
}

test('default toe-in width, first intersection, and optical axis crossing', () => {
  const r = calculate(defaults);
  close(r.overlapWidthFocus, 331.41102572);
  assert.equal(r.convergenceDist, '930.7 mm');
  const points = volumeVertices(viewPlanes(defaults, r.hfov, r.vfov).flat(), 0, 1000);
  close(Math.min(...points.map(p => p.x)), 158.50394236);
});

test('asymmetric overlap is measured from the baseline midpoint', () => {
  const p = { ...defaults, cam1Tilt: 5, cam2Tilt: 0 };
  const r = calculate(p);
  const rad = Math.PI / 180;
  const half = r.hfov * rad / 2;
  const left = Math.max(-32.5 + 1000 * Math.tan(5 * rad - half), 32.5 - 1000 * Math.tan(half));
  const right = Math.min(-32.5 + 1000 * Math.tan(5 * rad + half), 32.5 + 1000 * Math.tan(half));
  close(r.overlapHfov, (Math.atan(right / 1000) - Math.atan(left / 1000)) / rad);
});

test('disjoint and coincident frusta; monocular mode ignores stereo angles', () => {
  const parallel = { ...defaults, cam1Tilt: 0, cam2Tilt: 0 };
  const empty = calculate({ ...parallel, baseline: 400 });
  for (const key of ['overlapWidthFocus', 'overlapHeight', 'overlapHfov', 'overlapVfov', 'overlapDfov']) {
    assert.equal(empty[key], 0);
  }
  assert.equal(empty.convergenceDist, '平行');
  assert.equal(calculate({ ...defaults, cam1Tilt: -2, cam2Tilt: -2 }).convergenceDist, '交于相机后方');
  for (const p of [{ ...parallel, baseline: 0 }, { ...defaults, isBinocular: false }]) {
    const r = calculate(p);
    close(r.overlapWidthFocus, r.objectWidth);
    close(r.overlapHeight, r.objectHeight);
    close(r.overlapDfov, r.dfov);
  }
});

test('thin-lens depth of field and continuous hyperfocal limit', () => {
  const r = calculate(defaults);
  close(r.nearLimit, 977.89526429);
  close(r.farLimit, 1023.12717594);
  const H = r.hyperfocal;
  const far = delta => calculate({ ...defaults, focusDistance: H - delta }).farLimit;
  assert.ok(far(0.001) > 999 * far(1));
  assert.equal(far(0), 'Infinity');
  assert.equal(far(-1), 'Infinity');
});

test('active volume respects the near and far planes along both tilted axes', () => {
  const r = calculate(defaults);
  const bounds = viewPlanes(defaults, r.hfov, r.vfov).flat();
  const points = volumeVertices([...bounds, ...focusPlanes(defaults, r.nearLimit, r.farLimit)], 0, 2000);
  assert.ok(points.length >= 4);
  for (const point of points) {
    for (const sign of [-1, 1]) {
      const yaw = sign * 2 * Math.PI / 180;
      const axial = point.x * Math.cos(yaw) + (point.z + sign * 32.5) * Math.sin(yaw);
      assert.ok(axial >= r.nearLimit - 1e-6 && axial <= r.farLimit + 1e-6);
    }
  }
});

test('centered focus tracks baseline and focus-plane depth', async () => {
  const { centerOnFocus } = await server.ssrLoadModule('/services/cameraCalculations.ts');
  for (const [baseline, focusDistance] of [[90, 500], [90, 1000], [180, 500], [0, 500]]) {
    const p = centerOnFocus({ ...defaults, baseline, focusDistance });
    close(p.cam1Tilt, p.cam2Tilt);
    close(Math.tan(p.cam1Tilt * Math.PI / 180) * focusDistance, baseline / 2);
    if (baseline) assert.equal(calculate(p).convergenceDist, focusDistance.toFixed(1) + ' mm');
  }
});

test('centered projector clips both axes independently and is ignored in monocular mode', () => {
  const wide = calculate(defaults);
  for (const [h, v] of [[4, 2], [4, 80], [80, 2]]) {
    const p = { ...defaults, projectorHfov: h, projectorVfov: v };
    const r = calculate(p);
    close(r.overlapWidthFocus, Math.min(wide.overlapWidthFocus, 2000 * Math.tan(h * Math.PI / 360)));
    if (v === 2) close(r.overlapHeight, 2000 * Math.tan(v * Math.PI / 360));
    const mono = calculate({ ...p, isBinocular: false });
    close(mono.overlapWidthFocus, mono.objectWidth);
    close(mono.overlapHeight, mono.objectHeight);
  }
});

test('projector can exclude a nonempty off-center stereo intersection', () => {
  const p = { ...defaults, cam1Tilt: 14, cam2Tilt: -14 };
  assert.ok(calculate(p).overlapWidthFocus > 0);
  assert.equal(calculate({ ...p, projectorHfov: 2 }).overlapWidthFocus, 0);
});

test('centered wide-baseline stereo keeps the convergence point inside the shared in-focus volume', async () => {
  const { centerOnFocus } = await server.ssrLoadModule('/services/cameraCalculations.ts');
  const p = centerOnFocus({ ...defaults, baseline: 300, focusDistance: 500 });
  const r = calculate(p);
  close(r.cam1AxialDof.focusDistance, Math.hypot(500, 150));
  close(r.cam2AxialDof.focusDistance, Math.hypot(500, 150));
  assert.ok(r.overlapNearDepth !== null && typeof r.overlapFarDepth === 'number');
  assert.ok(r.overlapNearDepth < 500 && r.overlapFarDepth > 500);
});

test('off-center asymmetric overlap uses radial distance for VFOV without exceeding single-camera VFOV', () => {
  const p = { ...defaults, projectorHfov: 100, projectorVfov: 100, cam1Tilt: 30, cam2Tilt: -25 };
  const r = calculate(p);
  assert.ok(r.overlapVfov > 0 && r.overlapVfov <= r.vfov + 1e-6);
});

test('thin-lens close-up magnification matches exact working distance formula', () => {
  const r = calculate({ ...defaults, isBinocular: false, focalLength: 50, focusDistance: 100 });
  close(r.magnification, 1.0);
  close(r.thinLensObjectWidth, r.sensorWidth);
  close(r.thinLensObjectHeight, r.sensorHeight);
});

const projectorSetup = {
  ...defaults, resWidth: 1600, resHeight: 1200, focalLength: 4.3, aperture: 4,
  focusDistance: 500, baseline: 90, cocMode: 'diagonal', cocRatio: 1730,
  projectorHfov: 55, projectorVfov: 40
};

test('center of projector edge sets vertical FOV; near limit clips to a line', async () => {
  const { centerOnFocus } = await server.ssrLoadModule('/services/cameraCalculations.ts');
  const { sectionVertices } = await server.ssrLoadModule('/services/frustum.ts');
  const p = centerOnFocus(projectorSetup);
  const r = calculate(p);
  close(r.overlapVfov, 40);
  const common = viewPlanes(p, r.hfov, r.vfov).flat();
  const focused = [...common, ...focusPlanes(p, r.cam1AxialDof, r.cam2AxialDof)];
  const edge = sectionVertices(focused, r.overlapNearDepth);
  assert.ok(edge.length > 0);
  close(Math.max(...edge.map(v => v.z)) - Math.min(...edge.map(v => v.z)), 0);
  assert.ok(Math.max(...edge.map(v => v.y)) > 0);
});

test('a single finite camera depth bounds the common focus volume', () => {
  const r = calculate({ ...projectorSetup, focusDistance: 1000, cam1Tilt: 32, cam2Tilt: 0 });
  assert.equal(r.cam1AxialDof.farLimit, Infinity);
  close(r.overlapFarDepth, r.cam2AxialDof.farLimit);
});

test('two infinite camera ranges can have a finite or unbounded intersection', () => {
  const p = { ...defaults, baseline: 30000, focusDistance: 50000, cam1Tilt: 17, cam2Tilt: 17 };
  const r = calculate(p);
  assert.equal(r.cam1AxialDof.farLimit, Infinity);
  close(r.overlapFarDepth, p.baseline / (2 * Math.tan((17 - r.hfov / 2) * Math.PI / 180)));
  assert.equal(calculate({ ...p, cam1Tilt: 0, cam2Tilt: 0 }).overlapFarDepth, 'Infinity');
  // Exact parallel inner-ray boundary (tilt == hfov / 2) must remain unbounded under floating-point rounding
  const half = r.hfov / 2;
  assert.equal(calculate({ ...p, cam1Tilt: half, cam2Tilt: half }).overlapFarDepth, 'Infinity');
});

test('full-FOV in-focus depth gives non-zero full-width coverage at both limits', async () => {
  const { centerOnFocus } = await server.ssrLoadModule('/services/cameraCalculations.ts');
  const { section, sectionVertices } = await server.ssrLoadModule('/services/frustum.ts');
  const p = centerOnFocus(projectorSetup);
  const r = calculate(p);
  assert.ok(r.fullFocusNearDepth !== null && typeof r.fullFocusFarDepth === 'number');
  assert.ok(r.fullFocusNearDepth > r.overlapNearDepth && r.fullFocusFarDepth < r.overlapFarDepth);
  const common = viewPlanes(p, r.hfov, r.vfov).flat();
  const focused = [...common, ...focusPlanes(p, r.cam1AxialDof, r.cam2AxialDof)];
  for (const d of [r.fullFocusNearDepth, r.fullFocusFarDepth]) {
    const c = section(common, d);
    const fv = sectionVertices(focused, d);
    const fw = Math.max(...fv.map(v => v.z)) - Math.min(...fv.map(v => v.z));
    close(fw, c.width, 1e-4);
    assert.ok(fw > 300);
  }
  // Wide baseline with shallow DOF has no full-width in-focus plane
  const shallow = calculate(centerOnFocus({ ...defaults, baseline: 300, focusDistance: 500 }));
  assert.equal(shallow.fullFocusNearDepth, null);
  assert.equal(shallow.fullFocusFarDepth, null);
});

const pro = { ...defaults, resWidth: 1600, resHeight: 1200, focalLength: 6, aperture: 5.6,
  focusDistance: 600, baseline: 125, cam1Tilt: 5, cam2Tilt: 5, cocFactor: 2,
  projectorHfov: 55, projectorVfov: 40 };
const range = { near: 400, far: 1300, observation: 600, disparitySigma: 0.02 };
function report(p = pro, overrides = {}) {
  return analyzeRange(p, calculate(p), { ...range, ...overrides });
}

test('selecting a section preserves its exact focus status at the near limit', () => {
  const p = { ...defaults, isBinocular: false };
  const inputs = { ...range, near: 977.895274, far: 1010.123456 };
  const { rows } = report(p, inputs);
  assert.ok(rows[0].full);
  assert.equal(report(p, { ...inputs, observation: 977.895 }).observation.full, false);
  for (const row of rows) {
    const selected = selectSection(inputs, row);
    assert.deepEqual(report(p, selected).observation, row);
  }
});

test('the minimum displayed F-number satisfies the same threshold as range coverage', () => {
  const inputs = { near: 400, far: 800 };
  for (const [required, expected] of [[4, 4], [4 + 5e-11, 4], [4 + 5e-10, 4.01]]) {
    // Near endpoint limits coverage for f=6 mm, focus=600 mm.
    const p = { ...defaults, isBinocular: false, focalLength: 6, focusDistance: 600,
      pixelSize: 5, cocFactor: 36 * (600 / 400 - 1) / (594 * 0.005 * required) };
    const shown = minimumDisplayedStop(report(p, inputs).solution.currentStop);
    assert.equal(shown, expected);
    assert.ok(report({ ...p, aperture: shown }, inputs).covered);
    assert.ok(!report({ ...p, aperture: shown - 0.01 }, inputs).covered);
  }
});

test('tilted frusta reach both edges of the default observation field at 1 m', () => {
  const tilt = Math.atan2(45, 500) * 180 / Math.PI;
  const p = { ...defaults, resWidth: 1600, resHeight: 1200, focalLength: 4.3, baseline: 90,
    focusDistance: 500, cam1Tilt: tilt, cam2Tilt: tilt, projectorHfov: 55 };
  const { field } = report(p, { observation: 1000 }).observation;
  close(observationAxialExtent(1000, field, -45, tilt), 1046.670568);
  close(observationAxialExtent(1000, field, 45, -tilt), 1046.670568);
});

test('observation extent respects off-center fields, empty sections and zero yaw', () => {
  const field = { minZ: -150, maxZ: 300, width: 450, height: 200 };
  close(observationAxialExtent(500, field, 40, -10),
    500 * Math.cos(Math.PI / 18) + 190 * Math.sin(Math.PI / 18));
  close(observationAxialExtent(500, field, 0, 0), 500);
  close(observationAxialExtent(500, { ...field, width: 0 }, -40, 10), 500 / Math.cos(Math.PI / 18));
});

test('moving the section does not refocus or change range, even outside DOF', () => {
  const a = report(), b = report(pro, { observation: 2200 });
  assert.deepEqual(a.rows, b.rows);
  assert.deepEqual(a.solution, b.solution);
  assert.equal(b.observation.full, false);
  assert.ok(b.observation.field.width > a.observation.field.width);
  assert.deepEqual(a.rows.map(r => r.depth), [400, 600, 1300]);
  assert.ok(a.covered && a.rows.every(r => r.full));
  close(a.observation.field.height, 399.5, 0.02);
  close(a.observation.field.outerHeight, 416.18, 0.02);
});

test('parallel solution has harmonic focus and correct aperture, single camera has no disparity', () => {
  const p = { ...pro, isBinocular: false };
  const r = report(p);
  const s = 2 * 400 * 1300 / 1700;
  close(r.solution.bestFocus, s);
  close(r.solution.bestStop, 36 * 900 / (1700 * 0.0069 * (s - 6)));
  assert.equal(r.observation.sigmaZ, null);
  assert.equal(report({ ...pro, baseline: 0 }).observation.sensitivity, null);
  close(report().observation.sigmaZ, 600 ** 2 * 0.00345 * 0.02 / (6 * 125));
  assert.equal(report(pro, { disparitySigma: -1 }).observation.sigmaZ, null);
});

test('fixed geometry optimum for asymmetric yaw is sufficient and tight', () => {
  const p = { ...pro, cam1Tilt: 6, cam2Tilt: 3 };
  const { bestFocus, bestStop } = report(p).solution;
  const tuned = { ...p, focusDistance: bestFocus, aperture: bestStop };
  assert.ok(report(tuned).covered);
  for (const offset of [-1, 1]) assert.ok(!report({ ...tuned, focusDistance: bestFocus + offset }).covered);
  const r = calculate(tuned);
  assert.ok(r.fullFocusNearDepth <= 400.00001 && r.fullFocusFarDepth >= 1299.99999);
  const { field } = report(tuned).observation;
  const planes = viewPlanes(tuned, r.hfov, r.vfov).flat();
  for (const z of [field.minZ, field.maxZ]) {
    for (const y of [-field.height / 2, field.height / 2]) {
      assert.ok(planes.every(({normal: n, constant: c}) => n.x * 600 + n.y * y + n.z * z + c >= -1e-8));
    }
  }
});

test('invalid or disjoint intervals are never certified, projection limits the rectangle', () => {
  for (const near of [0, 1300, 1400, NaN]) assert.equal(report(pro, { near }).valid, false);
  const missing = report({ ...pro, baseline: 600, cam1Tilt: 0, cam2Tilt: 0 });
  assert.equal(missing.solution, null);
  assert.equal(missing.covered, false);
  const beam = report({ ...pro, projectorVfov: 10 });
  close(beam.observation.field.height, 1200 * Math.tan(5 * Math.PI / 180));
});

test('S Ultra can lose full coverage while retaining a sharp region', () => {
  const p = { ...pro, resWidth: 2448, resHeight: 2048, focalLength: 12,
    cam1Tilt: 4, cam2Tilt: 4, focusDistance: 350, aperture: 5.6 };
  const r = report(p, { near: 325, far: 400, observation: 380 });
  assert.ok(!r.covered && !r.observation.full);
  assert.ok(r.observation.sharp.width > 0 && r.observation.sharp.width < r.observation.field.width);
  assert.ok(report(p, { near: 325, far: 375 }).covered);
});

test('middle row tracks focusDistance without breaking visibility when focus lies outside [near, far]', () => {
  // With baseline=200 and parallel cameras, frusta do not overlap at focus=100, but [400, 1300] is fully visible.
  const p = { ...pro, baseline: 200, cam1Tilt: 0, cam2Tilt: 0, focusDistance: 100 };
  const r = report(p, { near: 400, far: 1300, observation: 500 });
  assert.deepEqual(r.rows.map(row => row.depth), [400, 100, 1300]);
  assert.equal(r.rows[1].field.width, 0);
  assert.equal(r.visible, true);
  assert.ok(r.solution !== null && r.solution.bestFocus > p.focalLength);
});

test('product snapshots export a valid 3-sheet comparison Excel workbook', () => {
  const a = createProductRecord('Pro-6mm', '双目广角方案', pro, range);
  const b = createProductRecord('Pro-6mm', '单目对照方案', { ...pro, isBinocular: false }, range);
  const wb = buildComparisonWorkbook([a, b]);
  assert.deepEqual(wb.SheetNames, ['产品对比矩阵', '产品明细表', '工作范围截面明细']);

  const matrix = XLSX.utils.sheet_to_json(wb.Sheets['产品对比矩阵'], { header: 1 });
  // Duplicate product names are disambiguated for clear column headers
  assert.deepEqual(matrix[0], ['参数分类', '对比指标', 'Pro-6mm', 'Pro-6mm (2)']);
  assert.equal(matrix.length, COMPARISON_METRICS.length + 1);

  const details = XLSX.utils.sheet_to_json(wb.Sheets['产品明细表'], { header: 1 });
  assert.equal(details.length, 3);
  assert.equal(details[1][0], 'Pro-6mm');
  assert.equal(details[2][0], 'Pro-6mm (2)');

  const sections = XLSX.utils.sheet_to_json(wb.Sheets['工作范围截面明细'], { header: 1 });
  // Header + 3 rows per product (near / focus / far)
  assert.equal(sections.length, 7);

  // Confirm workbook serializes cleanly to a real xlsx binary buffer (PK zip header)
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  assert.ok(buf.length > 1000 && buf[0] === 0x50 && buf[1] === 0x4b);
});
