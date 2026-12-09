
export interface CameraParams {
  resWidth: number;
  resHeight: number;
  pixelSize: number; // in micrometers (um)
  focalLength: number; // f (mm)
  aperture: number; // N (f-number)
  focusDistance: number; // s (mm)
  cocMode: 'pixel' | 'diagonal';
  cocFactor: number;
  cocRatio: number;
  // Binocular specific
  isBinocular: boolean;
  projectorHfov: number; // Full horizontal projection angle in degrees
  projectorVfov: number; // Full vertical projection angle in degrees
  baseline: number; // Distance between cams (mm)
  cam1Tilt: number; // Degrees (0 is straight)
  cam2Tilt: number; // Degrees (0 is straight)
  syncCameras: boolean;
  cam2FocalLength?: number; // If not synced
}

export interface CalculationResults {
  sensorWidth: number;
  sensorHeight: number;
  hfov: number;
  vfov: number;
  dfov: number;
  objectWidth: number;
  objectHeight: number;
  nearLimit: number | string;
  farLimit: number | string;
  totalDof: number | string;
  hyperfocal: number;
  coc: number;
  spatialResolution: number; // mm/pixel at focus distance
  // Dimensions at DOF limits
  nearFovWidth: number;
  nearFovHeight: number;
  farFovWidth: number | string;
  farFovHeight: number | string;
  // Stereo results
  convergenceDist?: number | string;
  overlapWidthFocus: number;
  overlapWidthNear: number;
  overlapWidthFar: number | string;
  // 系统等效角度
  overlapHfov: number;
  overlapHeight: number;
  overlapVfov: number;
  overlapDfov: number;
}
