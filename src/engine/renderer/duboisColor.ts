/**
 * Dubois (2001) photometric Red/Cyan anaglyph color-space utilities.
 * Used both in GLSL shaders and to harmonize interactive SVG/Canvas close-up
 * overlays when 3D: ON is active so zero retinal rivalry occurs on controls.
 */

export const DIEGETIC_PALETTE = {
  charcoalDeep: '#0B0D0F',
  charcoalPanel: '#14171B',
  steelDark: '#262B31',
  steelMid: '#5C646D',
  steelLight: '#8C96A0',
  silverAged: '#C9D1D9',
  boneWhite: '#E2DDD2',
  parchment: '#CFC6B4',
  amberMuted: '#D8C89E',
  phosphorSoft: '#B7CEBE',
  copperOxidized: '#9E8268',
  alertMuted: '#B87A6A',
} as const;

// Dubois Red (Left) + Cyan (Right) matrices for standard sRGB displays
const DUBOIS_LEFT: readonly number[] = [
  0.4561, 0.500484, 0.176381,
  -0.0400822, -0.0378246, -0.0157589,
  -0.0152161, -0.0205971, -0.00546856,
];

const DUBOIS_RIGHT: readonly number[] = [
  -0.0434706, -0.0879388, -0.00155529,
  0.378476, 0.73364, -0.0184503,
  -0.0721527, -0.112961, 1.2264,
];

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Applies the zero-disparity Dubois projection (L = R = color) to an SVG/Canvas
 * color when 3D: ON is enabled. Because close-up interactive surfaces sit at
 * convergence C0 = 0.50, projecting both eyes with the exact Dubois sum keeps
 * luminance balanced across both red and cyan lenses without ghosting.
 */
export function toDuboisOverlayColor(hex: string, anaglyphEnabled: boolean): string {
  if (!anaglyphEnabled) return hex;
  const [r8, g8, b8] = parseHex(hex);
  const r = srgbToLinear(r8 / 255);
  const g = srgbToLinear(g8 / 255);
  const b = srgbToLinear(b8 / 255);

  const outR =
    (DUBOIS_LEFT[0] + DUBOIS_RIGHT[0]) * r +
    (DUBOIS_LEFT[1] + DUBOIS_RIGHT[1]) * g +
    (DUBOIS_LEFT[2] + DUBOIS_RIGHT[2]) * b;
  const outG =
    (DUBOIS_LEFT[3] + DUBOIS_RIGHT[3]) * r +
    (DUBOIS_LEFT[4] + DUBOIS_RIGHT[4]) * g +
    (DUBOIS_LEFT[5] + DUBOIS_RIGHT[5]) * b;
  const outB =
    (DUBOIS_LEFT[6] + DUBOIS_RIGHT[6]) * r +
    (DUBOIS_LEFT[7] + DUBOIS_RIGHT[7]) * g +
    (DUBOIS_LEFT[8] + DUBOIS_RIGHT[8]) * b;

  const fr = Math.round(linearToSrgb(outR) * 255);
  const fg = Math.round(linearToSrgb(outG) * 255);
  const fb = Math.round(linearToSrgb(outB) * 255);
  return `rgb(${fr}, ${fg}, ${fb})`;
}
