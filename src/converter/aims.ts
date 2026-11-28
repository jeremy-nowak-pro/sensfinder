// Pure ADS / scope conversion using Monitor Distance Match (MDM).
// All angles are in degrees at the API boundary.

const RAD = Math.PI / 180;

export type FovType = "horizontal" | "vertical";
export type AimScaling = "multiplier" | "fov_linear";

export interface FovSpec {
  fov: number;
  fovType: FovType;
  /** Aspect ratio (width / height) the FOV value refers to. */
  aspectRatio: number;
}

export interface AimSpec extends FovSpec {
  scaling: AimScaling;
}

/** MDM screen positions offered to the user: 0 = crosshair, 1 = horizontal screen edge. */
export const MDM_PRESETS = [0, 0.5625, 0.75, 1] as const;

export const SCREEN_FORMATS = [
  { label: "16:9", ratio: 16 / 9 },
  { label: "16:10", ratio: 16 / 10 },
  { label: "21:9", ratio: 64 / 27 },
  { label: "4:3", ratio: 4 / 3 },
] as const;

/**
 * Converts a FOV to the horizontal FOV seen on a screen of the given aspect ratio.
 * Assumes Hor+ scaling: the vertical FOV is fixed and the horizontal one widens.
 */
export function toHorizontalFov(spec: FovSpec, screenAspect: number): number {
  const halfTan = Math.tan((spec.fov / 2) * RAD);
  const verticalHalfTan = spec.fovType === "vertical" ? halfTan : halfTan / spec.aspectRatio;
  return (2 * Math.atan(verticalHalfTan * screenAspect)) / RAD;
}

/**
 * Sensitivity multiplier so that moving the mouse the same distance reaches
 * the same screen point (at position c) when zoomed and unzoomed.
 * Both FOVs must be horizontal and for the same screen.
 */
export function mdmMultiplier(hipHorizontalFov: number, zoomHorizontalFov: number, c: number): number {
  const tanHip = Math.tan((hipHorizontalFov / 2) * RAD);
  const tanZoom = Math.tan((zoomHorizontalFov / 2) * RAD);
  if (c === 0) return tanZoom / tanHip;
  return Math.atan(c * tanZoom) / Math.atan(c * tanHip);
}

/**
 * Translates an MDM multiplier into the value of the game's own aim setting.
 * - multiplier: the setting is applied as-is on top of the hipfire sensitivity.
 * - fov_linear: the game already scales by zoomFov / hipFov (nominal values, same
 *   reference frame), and the setting multiplies that (e.g. CS2 zoom_sensitivity_ratio).
 */
export function aimSettingValue(aim: AimSpec, hip: FovSpec, multiplier: number): number {
  switch (aim.scaling) {
    case "multiplier":
      return multiplier;
    case "fov_linear":
      return multiplier / (aim.fov / hip.fov);
  }
}

/** Full pipeline: game data + user choices → value to type into the game's aim setting. */
export function convertAim(hip: FovSpec, aim: AimSpec, c: number, screenAspect: number): number {
  const multiplier = mdmMultiplier(toHorizontalFov(hip, screenAspect), toHorizontalFov(aim, screenAspect), c);
  return aimSettingValue(aim, hip, multiplier);
}
