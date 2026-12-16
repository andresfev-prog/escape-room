import type { FitMode } from '../../cases/types';

export interface SceneLayerBox {
  /** Left offset in CSS px relative to canvas container */
  left: number;
  /** Top offset in CSS px relative to canvas container */
  top: number;
  /** Rendered width of the full scene image in CSS px */
  width: number;
  /** Rendered height of the full scene image in CSS px */
  height: number;
  /** Fraction of horizontal image width visible inside viewport [0..1] */
  visibleWidthFraction: number;
  /** Whether horizontal panning is active (scene wider than viewport in cover mode) */
  canPanHorizontally: boolean;
}

/**
 * Computes the exact CSS pixel rectangle of the full source scene texture inside
 * the viewport container, mirroring the GLSL shader's cover/contain UV math 1:1.
 * Mounting hotspot buttons and interactive close-up SVG/Canvas overlays inside a
 * container with this exact {left, top, width, height} locks normalized UV [0..1]
 * coordinates sub-pixel accurately on PC (16:9), Tablet (16:10), and Mobile (20:9).
 */
export function computeSceneLayerBox(
  viewW: number,
  viewH: number,
  texW: number,
  texH: number,
  pan: number,
  fitMode: FitMode
): SceneLayerBox {
  const safeViewW = Math.max(1, viewW);
  const safeViewH = Math.max(1, viewH);
  const viewAspect = safeViewW / safeViewH;
  const texAspect = Math.max(1, texW) / Math.max(1, texH);
  const clampedPan = Math.max(0, Math.min(1, pan));

  if (fitMode === 'contain') {
    if (viewAspect > texAspect) {
      // Ultra-wide phone (e.g. 20:9) viewing 16:9 close-up: full height, centered horizontally
      const height = safeViewH;
      const width = height * texAspect;
      const left = (safeViewW - width) * 0.5;
      return {
        left,
        top: 0,
        width,
        height,
        visibleWidthFraction: 1,
        canPanHorizontally: false,
      };
    } else {
      // Taller viewport (e.g. 16:10 tablet) viewing 16:9 close-up: full width, centered vertically
      const width = safeViewW;
      const height = width / texAspect;
      const top = (safeViewH - height) * 0.5;
      return {
        left: 0,
        top,
        width,
        height,
        visibleWidthFraction: 1,
        canPanHorizontally: false,
      };
    }
  }

  // fitMode === 'cover' (panoramic 21:9 rooms & 16:9 lobby backdrop)
  if (texAspect > viewAspect) {
    const height = safeViewH;
    const width = height * texAspect;
    const overflowX = Math.max(0, width - safeViewW);
    const left = -clampedPan * overflowX;
    return {
      left,
      top: 0,
      width,
      height,
      visibleWidthFraction: viewAspect / texAspect,
      canPanHorizontally: overflowX > 4,
    };
  } else {
    const width = safeViewW;
    const height = width / texAspect;
    const top = (safeViewH - height) * 0.5;
    return {
      left: 0,
      top,
      width,
      height,
      visibleWidthFraction: 1,
      canPanHorizontally: false,
    };
  }
}

/** Converts a pointer position in CSS pixels inside the canvas to normalized scene UV [0..1] */
export function clientToSceneUv(
  localX: number,
  localY: number,
  box: SceneLayerBox
): { u: number; v: number; inside: boolean } {
  const u = (localX - box.left) / Math.max(1, box.width);
  const v = (localY - box.top) / Math.max(1, box.height);
  const inside = u >= 0 && u <= 1 && v >= 0 && v <= 1;
  return {
    u: Math.max(0, Math.min(1, u)),
    v: Math.max(0, Math.min(1, v)),
    inside,
  };
}
