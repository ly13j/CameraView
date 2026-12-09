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
