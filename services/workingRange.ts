import type { Plane } from 'three';
import type { CameraParams, CalculationResults } from '../types';
import { focusPlanes, section, viewPlanes, volumeVertices } from './frustum';

export interface RangeInputs {
  observation: number;
  near: number;
  far: number;
  disparitySigma: number;
}

export function selectSection(inputs: RangeInputs, section: { depth: number }): RangeInputs {
  return { ...inputs, observation: section.depth };
}

const meetsStop = (aperture: number, required: number) => required <= aperture + 1e-10;

// Use the coverage check itself to decide whether the lower hundredth is sufficient.
export function minimumDisplayedStop(required: number) {
  const hundredths = Math.floor(required * 100);
  const lower = hundredths / 100;
  return meetsStop(lower, required) ? lower : (hundredths + 1) / 100;
}

// Each boundary height is affine in z and symmetric about y=0. Checking
// both lateral endpoints therefore guarantees all four corners lie inside.
export function inscribedSection(planes: Plane[], x: number) {
  const outer = section(planes, x);
  let half = outer.height / 2;
  for (const { normal: n, constant } of planes) {
    if (n.y >= 0) continue;
    const z = n.z >= 0 ? outer.minZ : outer.maxZ;
    half = Math.min(half, (n.x * x + n.z * z + constant) / -n.y);
  }
  const height = Math.max(0, 2 * half);
  return { ...outer, outerHeight: outer.height, height, centerZ: (outer.minZ + outer.maxZ) / 2 };
}

interface Limits { cos: number; min: number; max: number }

// For fixed extrinsics, axial depth is linear over the clipped convex
// volume. Its extrema occur at vertices, including internal changes in
// which camera/projector limits the field. No depth sampling is needed.
function axialLimits(p: CameraParams, planes: Plane[], near: number, far: number): Limits[] {
  const points = volumeVertices(planes, near, far);
  const poses = p.isBinocular
    ? [[-p.baseline / 2, p.cam1Tilt], [p.baseline / 2, -p.cam2Tilt]]
    : [[0, 0]];
  return poses.map(([origin, degrees]) => {
    const angle = degrees * Math.PI / 180;
    const cos = Math.cos(angle);
    const depths = points.map(v => v.x * cos + (v.z - origin) * Math.sin(angle));
    return { cos, min: Math.min(...depths), max: Math.max(...depths) };
  });
}

function solveFocus(limits: Limits[], f: number, coc: number, current: number) {
  if (limits.some(v => v.min <= f || !Number.isFinite(v.min))) return null;
  // Signed F-number bounds derived from c = f² |s-d| / (N d (s-f)).
  // s is axial focus. Both cameras share the same forward focus plane.
  const required = (x: number) => {
    let front = 0, back = 0;
    for (const v of limits) {
      const s = x / v.cos;
      const factor = f * f / (coc * (s - f));
      front = Math.max(front, factor * (s / v.min - 1));
      back = Math.max(back, factor * (1 - s / v.max));
    }
    return { front, back, stop: Math.max(front, back) };
  };
  // Front defocus increases and rear defocus decreases with x.
  let lo = Math.max(f, Math.min(...limits.map(v => v.min * v.cos)));
  let hi = Math.max(...limits.map(v => v.max * v.cos));
  if (hi <= f) return null;
  for (let n = 0; n < 64; n++) {
    const mid = (lo + hi) / 2;
    const { front, back } = required(mid);
    if (front > back) hi = mid;
    else lo = mid;
  }
  if (hi <= f + 1e-6) return null;
  const bestStop = required(hi).stop;
  const currentStop = required(current).stop;
  if (!Number.isFinite(bestStop) || !Number.isFinite(currentStop)) return null;
  return { bestFocus: hi, bestStop, currentStop };
}

export function analyzeRange(p: CameraParams, r: CalculationResults, inputs: RangeInputs) {
  const { near, far, observation, disparitySigma } = inputs;
  const f = p.focalLength;
  const common = viewPlanes(p, r.hfov, r.vfov).flat();
  const focus = focusPlanes(p, r.cam1AxialDof, r.cam2AxialDof);
  const focused = [...common, ...focus];
  const fx = 1000 * f / p.pixelSize;
  const stereo = p.isBinocular && p.baseline > 0;
  const sigmaValid = Number.isFinite(disparitySigma) && disparitySigma >= 0;
  const at = (depth: number) => {
    const field = inscribedSection(common, depth);
    const sharp = inscribedSection(focused, depth);
    const full = field.width > 0 && field.height > 0 && focus.every(({normal, constant}) =>
      normal.x * depth + constant + normal.z * (normal.z > 0 ? field.minZ : field.maxZ) >= -1e-8);
    const sensitivity = stereo && field.width > 0 ? depth ** 2 / (fx * p.baseline) : null;
    return { depth, field, sharp, full, pitch: depth / fx, sensitivity,
      sigmaZ: sensitivity !== null && sigmaValid ? sensitivity * disparitySigma : null };
  };
  const valid = Number.isFinite(near) && Number.isFinite(far) && near > f && near < far;
  const rows = valid ? [at(near), at(p.focusDistance), at(far)] : [];
  // Positive area at both range endpoints implies positive area throughout [near, far] by convexity.
  // Keep endpoint check independent of p.focusDistance in case the focus plane lies outside [near, far].
  const visible = valid && [rows[0], rows[2]].every(row => row.field.width > 0 && row.field.height > 0);
  const solution = visible ? solveFocus(axialLimits(p, common, near, far), f, r.coc, p.focusDistance) : null;
  const covered = solution !== null && meetsStop(p.aperture, solution.currentStop);
  return { observation: at(observation), rows, valid, visible, solution, covered, stereo, sigmaValid };
}

export type RangeReport = ReturnType<typeof analyzeRange>;
