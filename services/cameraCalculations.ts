
import { CameraParams, CalculationResults } from '../types';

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

  const nearVal = (H * s) / (H + (s - f));
  let farVal: number;
  if (s >= H) {
    farVal = Infinity;
  } else {
    const denominator = H - (s - f);
    farVal = denominator <= 0 ? Infinity : (H * s) / denominator;
  }

  // 6. Stereo Overlap Calculation
  const getOverlapWidth = (dist: number): number => {
    if (!isBinocular || dist <= 0) return 2 * dist * tanH;
    
    const t1 = -cam1Tilt * (Math.PI / 180);
    const lCamRightEdge = -baseline/2 + dist * Math.tan(t1 + hRadHalf);
    const lCamLeftEdge = -baseline/2 + dist * Math.tan(t1 - hRadHalf);
    
    const t2 = cam2Tilt * (Math.PI / 180);
    const rCamLeftEdge = baseline/2 - dist * Math.tan(t2 + hRadHalf);
    const rCamRightEdge = baseline/2 - dist * Math.tan(t2 - hRadHalf);
    
    const overlapMax = Math.min(lCamRightEdge, rCamRightEdge);
    const overlapMin = Math.max(lCamLeftEdge, rCamLeftEdge);
    
    return Math.max(0, overlapMax - overlapMin);
  };

  const overlapWidthFocus = getOverlapWidth(focusDistance);
  const overlapWidthNear = getOverlapWidth(nearVal);
  const overlapWidthFar = farVal === Infinity ? "Infinity" : getOverlapWidth(farVal);

  // 系统等效 HFOV
  const overlapHfov = isBinocular 
    ? (2 * Math.atan(overlapWidthFocus / (2 * focusDistance)) * 180) / Math.PI 
    : hfov;

  // 重要修正：系统等效 DFOV
  // 基于重合矩形 (overlapWidthFocus x objectHeight) 的对角线
  const overlapDiagonalSize = Math.sqrt(Math.pow(overlapWidthFocus, 2) + Math.pow(objectHeight, 2));
  const overlapDfov = isBinocular
    ? (2 * Math.atan(overlapDiagonalSize / (2 * focusDistance)) * 180) / Math.PI
    : dfov;

  // Dimensions at limits
  const nearFovWidth = 2 * nearVal * tanH;
  const nearFovHeight = 2 * nearVal * tanV;
  const farFovWidth = farVal === Infinity ? "∞" : 2 * farVal * tanH;
  const farFovHeight = farVal === Infinity ? "∞" : 2 * farVal * tanV;

  const totalDof = farVal === Infinity ? Infinity : farVal - nearVal;

  let convergenceDist: number | string = "Parallel";
  if (isBinocular) {
    const t1 = Math.tan(cam1Tilt * Math.PI / 180);
    const t2 = Math.tan(cam2Tilt * Math.PI / 180);
    if (t1 + t2 > 0) {
      convergenceDist = baseline / (t1 + t2);
    } else {
      convergenceDist = "Parallel";
    }
  }

  return {
    sensorWidth,
    sensorHeight,
    hfov,
    vfov,
    dfov,
    objectWidth,
    objectHeight,
    nearLimit: nearVal.toFixed(2),
    farLimit: farVal === Infinity ? "Infinity" : farVal.toFixed(2),
    totalDof: totalDof === Infinity ? "Infinity" : totalDof.toFixed(2),
    hyperfocal: H,
    coc,
    spatialResolution,
    nearFovWidth,
    nearFovHeight,
    farFovWidth: typeof farFovWidth === 'number' ? farFovWidth.toFixed(1) : farFovWidth,
    farFovHeight: typeof farFovHeight === 'number' ? farFovHeight.toFixed(1) : farFovHeight,
    convergenceDist: typeof convergenceDist === 'number' ? convergenceDist.toFixed(1) : convergenceDist,
    overlapWidthFocus,
    overlapWidthNear,
    overlapWidthFar: typeof overlapWidthFar === 'number' ? overlapWidthFar.toFixed(1) : overlapWidthFar,
    overlapHfov,
    overlapDfov
  };
};
