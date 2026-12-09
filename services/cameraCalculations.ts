import { AxialDofRange, CameraParams, CalculationResults } from '../types';
import { extendsToInfinity, focusPlanes, fullFocusDepthRange, section, viewPlanes, volumeVertices } from './frustum';

export function centerOnFocus(params: Omit<CameraParams, 'cam1Tilt' | 'cam2Tilt'>): CameraParams {
  const tilt = Math.atan2(params.baseline / 2, params.focusDistance) * 180 / Math.PI;
  return { ...params, cam1Tilt: tilt, cam2Tilt: tilt };
}

function thinLensDof(focusDist: number, f: number, H: number): AxialDofRange {
  const nearLimit = (focusDist * (H - f)) / (H + focusDist - 2 * f);
  const farLimit = focusDist >= H ? Infinity : (focusDist * (H - f)) / (H - focusDist);
  return { focusDistance: focusDist, nearLimit, farLimit };
}

export const calculateCameraMetrics = (params: CameraParams): CalculationResults => {
  const {
    resWidth, resHeight, pixelSize, focalLength, aperture,
    focusDistance, cocMode, cocFactor, cocRatio,
    isBinocular, baseline, cam1Tilt, cam2Tilt
  } = params;

  // 1. Sensor Dimensions (mm)
  const sensorWidth = (resWidth * pixelSize) / 1000;
  const sensorHeight = (resHeight * pixelSize) / 1000;
  const sensorDiagonal = Math.sqrt(Math.pow(sensorWidth, 2) + Math.pow(sensorHeight, 2));

  // 2. Nominal FOV (Degrees) - Single Camera (pinhole / infinity-focus convention)
  const hfov = (2 * Math.atan(sensorWidth / (2 * focalLength)) * 180) / Math.PI;
  const vfov = (2 * Math.atan(sensorHeight / (2 * focalLength)) * 180) / Math.PI;
  const dfov = (2 * Math.atan(sensorDiagonal / (2 * focalLength)) * 180) / Math.PI;

  const hRadHalf = (hfov / 2) * (Math.PI / 180);
  const tanH = Math.tan(hRadHalf);
  const tanV = Math.tan((vfov / 2) * (Math.PI / 180));

  // 3. Nominal View Area (mm) at working distance s, plus thin-lens close-up reference
  const objectWidth = 2 * focusDistance * tanH;
  const objectHeight = 2 * focusDistance * tanV;
  const magnification = focalLength / Math.max(focusDistance - focalLength, 1e-9);
  const thinLensObjectWidth = sensorWidth / magnification;
  const thinLensObjectHeight = sensorHeight / magnification;

  // 4. Spatial Resolution (mm/pixel) at focus distance
  const spatialResolution = objectWidth / resWidth;

  // 5. Circle of Confusion (mm) & Hyperfocal Distance (mm)
  let coc: number;
  if (cocMode === 'pixel') {
    coc = (cocFactor * pixelSize) / 1000;
  } else {
    coc = sensorDiagonal / cocRatio;
  }

  const f = focalLength;
  const N = aperture;
  const s = focusDistance;
  const H = (Math.pow(f, 2) / (N * coc)) + f;

  // Nominal thin-lens DOF at object distance s
  const nominalDof = thinLensDof(s, f, H);
  const nearVal = nominalDof.nearLimit;
  const farVal = nominalDof.farLimit;

  // In binocular mode, focus each tilted camera on the working plane x = s
  // so its optical-axis focus distance is s / cos(tilt) (equals hypot(s, B/2) when centered).
  const cam1AxialFocus = isBinocular ? s / Math.cos((cam1Tilt * Math.PI) / 180) : s;
  const cam2AxialFocus = isBinocular ? s / Math.cos((cam2Tilt * Math.PI) / 180) : s;
  const cam1AxialDof = thinLensDof(cam1AxialFocus, f, H);
  const cam2AxialDof = thinLensDof(cam2AxialFocus, f, H);

  const planes = viewPlanes(params, hfov, vfov).flat();
  const focus = section(planes, s);
  const overlapWidthFocus = focus.width;
  const overlapWidthNear = section(planes, nearVal).width;
  const overlapWidthFar = farVal === Infinity ? '—' : section(planes, farVal).width;
  const overlapHfov = focus.hfov;
  const overlapDfov = focus.dfov;

  // Compute common in-focus volume extent along world depth axis X
  let overlapNearDepth: number | null = null;
  let overlapFarDepth: number | string | null = null;
  const dofPlanes = focusPlanes(params, cam1AxialDof, cam2AxialDof);
  const focusedPlanes = [...planes, ...dofPlanes];
  const focusedPoints = volumeVertices(focusedPlanes, 0, Infinity);
  if (focusedPoints.length > 0) {
    overlapNearDepth = Math.min(...focusedPoints.map(p => p.x));
    overlapFarDepth = extendsToInfinity(focusedPlanes)
      ? 'Infinity'
      : Math.max(...focusedPoints.map(p => p.x));
  }

  // Compute full-FOV in-focus depth range where the entire common section width is in focus
  const fullFocus = fullFocusDepthRange(planes, dofPlanes);
  const fullFocusNearDepth = fullFocus ? fullFocus.near : null;
  const fullFocusFarDepth = fullFocus
    ? (Number.isFinite(fullFocus.far) ? fullFocus.far : 'Infinity')
    : null;

  // Dimensions at nominal DOF limits
  const nearFovWidth = 2 * nearVal * tanH;
  const nearFovHeight = 2 * nearVal * tanV;
  const farFovWidth = farVal === Infinity ? '∞' : 2 * farVal * tanH;
  const farFovHeight = farVal === Infinity ? '∞' : 2 * farVal * tanV;

  const totalDof = farVal === Infinity ? Infinity : farVal - nearVal;

  const axisSlopeDifference = Math.tan((cam1Tilt * Math.PI) / 180) + Math.tan((cam2Tilt * Math.PI) / 180);
  let convergenceDist = '平行';
  if (baseline === 0) convergenceDist = axisSlopeDifference === 0 ? '光轴重合' : '0 mm';
  else if (axisSlopeDifference > 0) convergenceDist = (baseline / axisSlopeDifference).toFixed(1) + ' mm';
  else if (axisSlopeDifference < 0) convergenceDist = '交于相机后方';

  return {
    sensorWidth,
    sensorHeight,
    hfov,
    vfov,
    dfov,
    objectWidth,
    objectHeight,
    magnification,
    thinLensObjectWidth,
    thinLensObjectHeight,
    nearLimit: nearVal,
    farLimit: farVal === Infinity ? 'Infinity' : farVal,
    totalDof: totalDof === Infinity ? 'Infinity' : totalDof.toFixed(2),
    hyperfocal: H,
    coc,
    spatialResolution,
    nearFovWidth,
    nearFovHeight,
    farFovWidth: typeof farFovWidth === 'number' ? farFovWidth.toFixed(1) : farFovWidth,
    farFovHeight: typeof farFovHeight === 'number' ? farFovHeight.toFixed(1) : farFovHeight,
    cam1AxialDof,
    cam2AxialDof,
    overlapNearDepth,
    overlapFarDepth,
    fullFocusNearDepth,
    fullFocusFarDepth,
    convergenceDist,
    overlapWidthFocus,
    overlapWidthNear,
    overlapWidthFar: typeof overlapWidthFar === 'number' ? overlapWidthFar.toFixed(1) : overlapWidthFar,
    overlapHfov,
    overlapHeight: focus.height,
    overlapVfov: focus.vfov,
    overlapDfov
  };
};
