export interface CameraParams {
  resWidth: number;
  resHeight: number;
  pixelSize: number; // in micrometers (um)
  focalLength: number; // f (mm)
  aperture: number; // N (f-number)
  focusDistance: number; // Working plane depth s (mm)
  cocMode: 'pixel' | 'diagonal';
  cocFactor: number;
  cocRatio: number;
  // Binocular specific
  isBinocular: boolean;
  projectorHfov: number; // Full horizontal projection angle in degrees
  projectorVfov: number; // Full vertical projection angle in degrees
  baseline: number; // Distance between cams (mm)
  cam1Tilt: number; // Degrees (0 is straight, positive tilts inward toward +Z)
  cam2Tilt: number; // Degrees (0 is straight, positive tilts inward toward -Z)
}

export interface AxialDofRange {
  focusDistance: number; // Along camera optical axis (mm)
  nearLimit: number; // Along camera optical axis (mm)
  farLimit: number; // Along camera optical axis (mm, may be Infinity)
}

export interface CalculationResults {
  sensorWidth: number;
  sensorHeight: number;
  hfov: number;
  vfov: number;
  dfov: number;
  objectWidth: number;
  objectHeight: number;
  // Thin-lens close-up reference (meaningful when focusDistance < 10 * focalLength)
  magnification: number;
  thinLensObjectWidth: number;
  thinLensObjectHeight: number;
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
  // Per-camera axial DOF aligned to the working plane x = focusDistance
  cam1AxialDof: AxialDofRange;
  cam2AxialDof: AxialDofRange;
  // Common in-focus volume extent along world depth axis X (mm)
  overlapNearDepth: number | null;
  overlapFarDepth: number | string | null;
  // Full-FOV in-focus range along X where the entire common section width is simultaneously in focus
  fullFocusNearDepth: number | null;
  fullFocusFarDepth: number | string | null;
  // Stereo results
  convergenceDist?: number | string;
  overlapWidthFocus: number;
  overlapWidthNear: number;
  overlapWidthFar: number | string;
  // System effective angular FOV
  overlapHfov: number;
  overlapHeight: number;
  overlapVfov: number;
  overlapDfov: number;
}
