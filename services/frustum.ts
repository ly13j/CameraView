// Millimetres. X is forward, Y is up, Z is right. Each plane faces inward.
import type { AxialDofRange, CameraParams } from '../types';
import { Plane, Vector3 } from 'three';

export function cameraPlanes(origin: number, yaw: number, hfov: number, vfov: number) {
  const radians = Math.PI / 180;
  const angle = yaw * radians;
  const axis = new Vector3(Math.cos(angle), 0, Math.sin(angle));
  const right = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
  const up = new Vector3(0, 1, 0);
  const center = new Vector3(0, 0, origin);
  const axes: [Vector3, number][] = [[right, hfov], [up, vfov]];
  return axes.flatMap(([dir, fov]) =>
    [-1, 1].map(sign => {
      const normal = axis.clone().multiplyScalar(Math.tan(fov * radians / 2))
        .addScaledVector(dir, sign).normalize();
      return new Plane().setFromNormalAndCoplanarPoint(normal, center);
    })
  );
}

export function viewPlanes(params: CameraParams, hfov: number, vfov: number) {
  if (!params.isBinocular) return [cameraPlanes(0, 0, hfov, vfov)];
  return [
    cameraPlanes(-params.baseline / 2, params.cam1Tilt, hfov, vfov),
    cameraPlanes(params.baseline / 2, -params.cam2Tilt, hfov, vfov),
    cameraPlanes(0, 0, params.projectorHfov, params.projectorVfov)
  ];
}

// Clip each frustum along its own optical axis to obtain the common in-focus volume.
// Supports either a shared (near, far) range or per-camera axial ranges aligned to the working plane.
export function focusPlanes(
  params: { isBinocular: boolean; baseline: number; cam1Tilt: number; cam2Tilt: number },
  nearOrCam1: number | AxialDofRange,
  farOrCam2: number | AxialDofRange
) {
  const cam1Range: { nearLimit: number; farLimit: number } =
    typeof nearOrCam1 === 'number'
      ? { nearLimit: nearOrCam1, farLimit: farOrCam2 as number }
      : nearOrCam1;
  const cam2Range: { nearLimit: number; farLimit: number } =
    typeof nearOrCam1 === 'number'
      ? { nearLimit: nearOrCam1, farLimit: farOrCam2 as number }
      : (farOrCam2 as AxialDofRange);

  const poses: [number, number, { nearLimit: number; farLimit: number }][] = params.isBinocular
    ? [
        [-params.baseline / 2, params.cam1Tilt, cam1Range],
        [params.baseline / 2, -params.cam2Tilt, cam2Range]
      ]
    : [[0, 0, cam1Range]];

  return poses.flatMap(([origin, angle, range]) => {
    const yaw = angle * Math.PI / 180;
    const axis = new Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const offset = origin * axis.z;
    const planes = [new Plane(axis, -offset - range.nearLimit)];
    if (Number.isFinite(range.farLimit)) {
      planes.push(new Plane(axis.clone().negate(), offset + range.farLimit));
    }
    return planes;
  });
}

function depthPlane(depth: number, sign = 1) {
  return new Plane(new Vector3(sign, 0, 0), -sign * depth);
}

// A vertex of the clipped viewing volume is the intersection of three boundary planes.
function vertex(a: Plane, b: Plane, c: Plane, bounds: Plane[]) {
  const bc = new Vector3().crossVectors(b.normal, c.normal);
  const determinant = a.normal.dot(bc);
  if (Math.abs(determinant) < 1e-12) return;
  const point = bc.multiplyScalar(-a.constant)
    .addScaledVector(new Vector3().crossVectors(c.normal, a.normal), -b.constant)
    .addScaledVector(new Vector3().crossVectors(a.normal, b.normal), -c.constant)
    .divideScalar(determinant);
  if (bounds.every(p => p.distanceToPoint(point) >= -1e-9 * Math.max(1, point.length()))) return point;
}

export function volumeVertices(planes: Plane[], near: number, far: number) {
  const bounds = [...planes, depthPlane(near)];
  if (Number.isFinite(far)) bounds.push(depthPlane(far, -1));
  const points: Vector3[] = [];
  for (let i = 0; i < bounds.length; i++) {
    for (let j = 0; j < i; j++) {
      for (let k = 0; k < j; k++) {
        const p = vertex(bounds[i], bounds[j], bounds[k], bounds);
        if (p && !points.some(q => q.distanceToSquared(p) < 1e-16)) points.push(p);
      }
    }
  }
  return points;
}

// A nonempty intersection extends to infinity if it admits a forward ray.
// Mirror symmetry in Y allows checking directions (1, 0, slope).
export function extendsToInfinity(planes: Plane[]) {
  let minSlope = -Infinity;
  let maxSlope = Infinity;
  for (const { normal } of planes) {
    if (normal.z > 0) minSlope = Math.max(minSlope, -normal.x / normal.z);
    else if (normal.z < 0) maxSlope = Math.min(maxSlope, -normal.x / normal.z);
    else if (normal.x < 0) return false;
  }
  return minSlope <= maxSlope + 1e-12;
}

function zRangeAtDepth(commonPlanes: Plane[], x: number): [number, number] | null {
  let lo = -Infinity;
  let hi = Infinity;
  const tol = -1e-9 * Math.max(1, Math.abs(x));
  for (const { normal, constant } of commonPlanes) {
    const rhs = normal.x * x + constant;
    if (normal.z > 1e-12) lo = Math.max(lo, -rhs / normal.z);
    else if (normal.z < -1e-12) hi = Math.min(hi, -rhs / normal.z);
    else if (rhs < tol) return null;
  }
  return hi > lo + 1e-9 ? [lo, hi] : null;
}

// Compute the exact X-depth interval [near, far] over which the entire horizontal
// common FOV width at depth X lies simultaneously inside all focusPlanes.
export function fullFocusDepthRange(
  commonPlanes: Plane[],
  focusBoundPlanes: Plane[]
): { near: number; far: number } | null {
  const y0 = new Plane(new Vector3(0, 1, 0), 0);
  const x0 = depthPlane(0);
  const bounds2d = [...commonPlanes, x0];
  const xs: number[] = [];
  for (let i = 0; i < bounds2d.length; i++) {
    for (let j = 0; j < i; j++) {
      const p = vertex(y0, bounds2d[i], bounds2d[j], bounds2d);
      if (p) xs.push(p.x);
    }
  }
  if (!xs.length) return null;
  xs.sort((a, b) => a - b);
  const uniq: number[] = [xs[0]];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - uniq[uniq.length - 1] > 1e-7) uniq.push(xs[i]);
  }

  const intervals: [number, number][] = [];
  for (let i = 0; i < uniq.length - 1; i++) intervals.push([uniq[i], uniq[i + 1]]);
  if (extendsToInfinity(commonPlanes)) intervals.push([uniq[uniq.length - 1], Infinity]);

  let bestLo = Infinity;
  let bestHi = -Infinity;
  for (const [a, b] of intervals) {
    const step = Number.isFinite(b) ? (b - a) * 0.25 : Math.max(1, Math.abs(a) * 0.1);
    const t1 = a + step;
    const t2 = Number.isFinite(b) ? b - step : a + 2 * step;
    const r1 = zRangeAtDepth(commonPlanes, t1);
    const r2 = zRangeAtDepth(commonPlanes, t2);
    if (!r1 || !r2) continue;

    // Between vertices of the 2D common polygon, z_L(x) and z_R(x) are strictly linear.
    const aL = (r2[0] - r1[0]) / (t2 - t1);
    const bL = r1[0] - aL * t1;
    const aR = (r2[1] - r1[1]) / (t2 - t1);
    const bR = r1[1] - aR * t1;

    let lo = a;
    let hi = b;
    let feasible = true;
    for (const { normal, constant } of focusBoundPlanes) {
      for (const [alpha, beta] of [[aL, bL], [aR, bR]] as const) {
        const A = normal.x + normal.z * alpha;
        const B = normal.z * beta + constant;
        if (A > 1e-12) lo = Math.max(lo, -B / A);
        else if (A < -1e-12) hi = Math.min(hi, -B / A);
        else if (B < -1e-9 * Math.max(1, Math.abs(a))) {
          feasible = false;
          break;
        }
      }
      if (!feasible) break;
    }
    if (feasible && lo <= hi + 1e-9) {
      bestLo = Math.min(bestLo, lo);
      bestHi = Math.max(bestHi, hi);
    }
  }
  return bestLo <= bestHi + 1e-9 ? { near: bestLo, far: bestHi } : null;
}

export interface SectionResult {
  width: number;
  height: number;
  hfov: number;
  vfov: number;
  dfov: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

// Keep the optical axis reaching the observation plane and include its farthest
// visible edge. With yaw only, axial distance is affine in Z and independent of Y.
export function observationAxialExtent(
  depth: number, field: SectionResult, originZ: number, yawDegrees: number
) {
  const yaw = yawDegrees * Math.PI / 180;
  const cos = Math.cos(yaw);
  const axisDepth = depth / Math.max(cos, 0.1);
  if (field.width <= 0 || field.height <= 0) return axisDepth;
  const sin = Math.sin(yaw);
  const farZ = sin >= 0 ? field.maxZ : field.minZ;
  return Math.max(axisDepth, depth * cos + (farZ - originZ) * sin);
}

export function sectionVertices(planes: Plane[], depth: number) {
  const cut = depthPlane(depth);
  const points: Vector3[] = [];
  for (let i = 0; i < planes.length; i++) {
    for (let j = 0; j < i; j++) {
      const p = vertex(cut, planes[i], planes[j], planes);
      if (p) points.push(p);
    }
  }
  return points;
}

export function section(planes: Plane[], depth: number): SectionResult {
  const points = sectionVertices(planes, depth);
  if (!points.length) {
    return { width: 0, height: 0, hfov: 0, dfov: 0, vfov: 0, minZ: 0, maxZ: 0, minY: 0, maxY: 0 };
  }
  const left = Math.min(...points.map(p => p.z));
  const right = Math.max(...points.map(p => p.z));
  const top = Math.max(...points.map(p => p.y));
  const bottom = Math.min(...points.map(p => p.y));
  if (!(right > left && top > 0)) {
    return { width: 0, height: 0, hfov: 0, dfov: 0, vfov: 0, minZ: 0, maxZ: 0, minY: 0, maxY: 0 };
  }
  const degrees = 180 / Math.PI;
  let diagonal = 0;
  let maxVerticalAngle = 0;
  for (const p of points) {
    // True vertical subtended angle at this point's horizontal radius sqrt(x^2 + z^2)
    // avoids overestimating VFOV when the overlap region is off-center in Z.
    const verticalAtPoint = 2 * Math.atan2(Math.abs(p.y), Math.hypot(depth, p.z));
    if (verticalAtPoint > maxVerticalAngle) maxVerticalAngle = verticalAtPoint;
    for (const q of points) {
      diagonal = Math.max(diagonal, p.angleTo(q));
      if (q.z <= p.z) continue;
      // On the chord y = m*z + b, elevation is extremal at z = m*depth²/b.
      // Every chord lies inside the convex section, including its boundary edges.
      const m = (q.y - p.y) / (q.z - p.z);
      const b = p.y - m * p.z;
      if (b === 0) continue;
      const z = m * depth * depth / b;
      if (z > p.z && z < q.z) {
        const angle = 2 * Math.atan2(Math.abs(m * z + b), Math.hypot(depth, z));
        maxVerticalAngle = Math.max(maxVerticalAngle, angle);
      }
    }
  }
  return {
    width: right - left,
    height: top - bottom,
    hfov: (Math.atan2(right, depth) - Math.atan2(left, depth)) * degrees,
    vfov: maxVerticalAngle * degrees,
    dfov: diagonal * degrees,
    minZ: left,
    maxZ: right,
    minY: bottom,
    maxY: top
  };
}
