
import { CameraParams, CalculationResults } from '../types';

import { section, viewPlanes } from './frustum';

export function centerOnFocus(params: Omit<CameraParams, 'cam1Tilt' | 'cam2Tilt'>): CameraParams {
  const tilt = Math.atan2(params.baseline / 2, params.focusDistance) * 180 / Math.PI;
  return { ...params, cam1Tilt: tilt, cam2Tilt: tilt };
}

export const calculateCameraMetrics = (params: CameraParams): CalculationResults => {
  const { 
    resWidth, resHeight, pixelSize, focalLength, aperture, 
    focusDistance, cocMode, cocFactor, cocRatio,
    isBinocular, baseline, cam1Tilt, cam2Tilt
  } = params;

  // 1. Sensor Dimensions
  const sensorWidth = (resWidth * pixelSize) / 1000;
  const sensorHeight = (resHeight * pixelSize) / 1000;
  const sensorDiagonal = Math.sqrt(Math.pow(sensorWidth, 2) + Math.pow(sensorHeight, 2));

  // 2. FOV (Degrees) - Single Camera
  const hfov = (2 * Math.atan(sensorWidth / (2 * focalLength)) * 180) / Math.PI;
  const vfov = (2 * Math.atan(sensorHeight / (2 * focalLength)) * 180) / Math.PI;
  const dfov = (2 * Math.atan(sensorDiagonal / (2 * focalLength)) * 180) / Math.PI;

  const hRadHalf = (hfov / 2) * (Math.PI / 180);
  const tanH = Math.tan(hRadHalf);
  const tanV = Math.tan((vfov / 2) * (Math.PI / 180));

  // 3. View Area (mm) at focus distance s
  const objectWidth = 2 * focusDistance * tanH;
  const objectHeight = 2 * focusDistance * tanV;

  // 4. Spatial Resolution (mm/pixel) at focus distance
  const spatialResolution = objectWidth / resWidth;

  // 5. Circle of Confusion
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

  // H includes one focal length; use the same convention in both limits.
  const nearVal = s * (H - f) / (H + s - 2 * f);
  const farVal = s >= H ? Infinity : s * (H - f) / (H - s);

  const planes = viewPlanes(params, hfov, vfov).flat();
  const focus = section(planes, s);
  const overlapWidthFocus = focus.width;
  const overlapWidthNear = section(planes, nearVal).width;
  const overlapWidthFar = farVal === Infinity ? "—" : section(planes, farVal).width;
  const overlapHfov = focus.hfov;
  const overlapDfov = focus.dfov;

  // Dimensions at limits
  const nearFovWidth = 2 * nearVal * tanH;
  const nearFovHeight = 2 * nearVal * tanV;
  const farFovWidth = farVal === Infinity ? "∞" : 2 * farVal * tanH;
  const farFovHeight = farVal === Infinity ? "∞" : 2 * farVal * tanV;

  const totalDof = farVal === Infinity ? Infinity : farVal - nearVal;

  const axisSlopeDifference = Math.tan(cam1Tilt * Math.PI / 180) + Math.tan(cam2Tilt * Math.PI / 180);
  let convergenceDist = "平行";
  if (baseline === 0) convergenceDist = axisSlopeDifference === 0 ? "光轴重合" : "0 mm";
  else if (axisSlopeDifference > 0) convergenceDist = (baseline / axisSlopeDifference).toFixed(1) + " mm";
  else if (axisSlopeDifference < 0) convergenceDist = "交于相机后方";

  return {
    sensorWidth,
    sensorHeight,
    hfov,
    vfov,
    dfov,
    objectWidth,
    objectHeight,
    nearLimit: nearVal,
    farLimit: farVal === Infinity ? "Infinity" : farVal,
    totalDof: totalDof === Infinity ? "Infinity" : totalDof.toFixed(2),
    hyperfocal: H,
    coc,
    spatialResolution,
    nearFovWidth,
    nearFovHeight,
    farFovWidth: typeof farFovWidth === 'number' ? farFovWidth.toFixed(1) : farFovWidth,
    farFovHeight: typeof farFovHeight === 'number' ? farFovHeight.toFixed(1) : farFovHeight,
    convergenceDist: convergenceDist,
    overlapWidthFocus,
    overlapWidthNear,
    overlapWidthFar: typeof overlapWidthFar === 'number' ? overlapWidthFar.toFixed(1) : overlapWidthFar,
    overlapHfov,
    overlapHeight: focus.height,
    overlapVfov: focus.vfov,
    overlapDfov
  };
};
