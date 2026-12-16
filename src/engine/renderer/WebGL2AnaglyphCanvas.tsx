import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FitMode, NormalizedRect, SceneAssetPair } from '../../cases/types';
import { VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE } from './shaders';
import { loadSceneTexturePair } from './proceduralScenes';
import { clientToSceneUv, computeSceneLayerBox, type SceneLayerBox } from './projection';

export interface CameraSnapshot {
  pan: number;
  canPanHorizontally: boolean;
  /** Flashlight beam position in normalized scene UV [0..1] (top-down) */
  lightSceneU: number;
  lightSceneV: number;
  box: SceneLayerBox;
}

export interface WebGL2AnaglyphProps {
  scene: SceneAssetPair;
  fitMode?: FitMode;
  anaglyphEnabled: boolean;
  stereoScale: number;
  /** Optional extra stereo separation multiplier (e.g. aggressive 3D jumpscare pop-out) */
  stereoBoost?: number;
  flashlightOn: boolean;
  ambientLevel?: number;
  lightRadius?: number;
  dustAmount?: number;
  /** Cinematic zoom >= 1.0 */
  zoom?: number;
  /** Normalized top-down zoom focus point [0..1, 0..1] */
  zoomFocus?: [number, number];
  /** Camera shake amplitude [0..1] */
  shakeIntensity?: number;
  /** Optional override multiplier for electromagnetic light flicker */
  flickerOverride?: number;
  pannable?: boolean;
  initialPan?: number;
  /** Optional external pan nudge (e.g. clicking an idle-only directional chevron) */
  panRequest?: { target: number; seq: number } | null;
  interactiveLight?: boolean;
  debugCoords?: boolean;
  className?: string;
  children?: ComponentChildren;
  /** Shared ref updated immediately when a drag >= 12px occurs so hotspot clicks stay clean */
  wasDragRef?: { current: boolean };
  onPanChange?: (pan: number, canPanHorizontally: boolean) => void;
  onLightSceneMove?: (u: number, v: number) => void;
  onCameraSnapshot?: (snap: CameraSnapshot) => void;
  onInteraction?: () => void;
}

interface DebugSelection {
  rect: NormalizedRect;
  point: { x: number; y: number };
}

const DRAG_THRESHOLD_PX = 12;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Failed to create WebGL program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'Unknown program link error';
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

function uploadTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  source: HTMLCanvasElement | HTMLImageElement,
  existing: WebGLTexture | null
): WebGLTexture {
  const tex = existing ?? gl.createTexture();
  if (!tex) throw new Error('Failed to create WebGL texture');
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

export function WebGL2AnaglyphCanvas({
  scene,
  fitMode = 'cover',
  anaglyphEnabled,
  stereoScale,
  stereoBoost = 1.0,
  flashlightOn,
  ambientLevel = 0.2,
  lightRadius = 0.54,
  dustAmount = 0.85,
  zoom = 1.0,
  zoomFocus = [0.5, 0.5],
  shakeIntensity = 0,
  flickerOverride,
  pannable = false,
  initialPan = 0.5,
  panRequest = null,
  interactiveLight = true,
  debugCoords = false,
  className = '',
  children,
  wasDragRef,
  onPanChange,
  onLightSceneMove,
  onCameraSnapshot,
  onInteraction,
}: WebGL2AnaglyphProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayLayerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [debugSel, setDebugSel] = useState<DebugSelection | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);

  const callbacksRef = useRef({ onPanChange, onLightSceneMove, onCameraSnapshot, onInteraction });
  callbacksRef.current = { onPanChange, onLightSceneMove, onCameraSnapshot, onInteraction };

  const liveRef = useRef({
    fitMode,
    anaglyphEnabled,
    stereoScale,
    stereoBoost,
    flashlightOn,
    ambientLevel,
    lightRadius,
    dustAmount,
    zoom,
    zoomFocusX: zoomFocus[0],
    zoomFocusY: zoomFocus[1],
    shakeIntensity,
    flickerOverride,
    convergencePlane: scene.convergencePlane,
    maxStereoSeparation: scene.maxStereoSeparation,
    pannable,
    interactiveLight,
    debugCoords,
    pan: initialPan,
    targetPan: initialPan,
    panVelocity: 0,
    lightUvX: 0.5,
    lightUvY: 0.48,
    targetLightX: 0.5,
    targetLightY: 0.48,
    touchPointerActive: false,
    lastPointerWasTouch: false,
    lightSmoothOn: flashlightOn ? 1 : 0,
    parallaxX: 0,
    parallaxY: 0,
    texW: scene.aspect === '21:9' ? 2560 : 1920,
    texH: 1080,
    cssW: 1280,
    cssH: 720,
    pointerId: null as number | null,
    downClientX: 0,
    downClientY: 0,
    lastClientX: 0,
    dragging: false,
    dragExceeded: false,
    debugDragStart: null as { u: number; v: number } | null,
    lastBoxSig: '',
  });

  useEffect(() => {
    const st = liveRef.current;
    st.fitMode = fitMode;
    st.anaglyphEnabled = anaglyphEnabled;
    st.stereoScale = stereoScale;
    st.stereoBoost = stereoBoost;
    st.flashlightOn = flashlightOn;
    st.ambientLevel = ambientLevel;
    st.lightRadius = lightRadius;
    st.dustAmount = dustAmount;
    st.zoom = zoom;
    st.zoomFocusX = zoomFocus[0];
    st.zoomFocusY = zoomFocus[1];
    st.shakeIntensity = shakeIntensity;
    st.flickerOverride = flickerOverride;
    st.convergencePlane = scene.convergencePlane;
    st.maxStereoSeparation = scene.maxStereoSeparation;
    st.pannable = pannable;
    st.interactiveLight = interactiveLight;
    st.debugCoords = debugCoords;
  }, [
    fitMode,
    anaglyphEnabled,
    stereoScale,
    stereoBoost,
    flashlightOn,
    ambientLevel,
    lightRadius,
    dustAmount,
    zoom,
    zoomFocus[0],
    zoomFocus[1],
    shakeIntensity,
    flickerOverride,
    scene.convergencePlane,
    scene.maxStereoSeparation,
    pannable,
    interactiveLight,
    debugCoords,
  ]);

  useEffect(() => {
    liveRef.current.pan = initialPan;
    liveRef.current.targetPan = initialPan;
    liveRef.current.panVelocity = 0;
  }, [scene.rgb, initialPan]);

  useEffect(() => {
    if (!panRequest) return;
    liveRef.current.targetPan = Math.max(0, Math.min(1, panRequest.target));
    liveRef.current.panVelocity = 0;
  }, [panRequest]);

  // Keyboard arrow panning support for desktop accessibility
  useEffect(() => {
    if (!pannable) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        callbacksRef.current.onInteraction?.();
        liveRef.current.targetPan = Math.max(0, liveRef.current.targetPan - 0.18);
        liveRef.current.panVelocity = 0;
      } else if (e.key === 'ArrowRight') {
        callbacksRef.current.onInteraction?.();
        liveRef.current.targetPan = Math.min(1, liveRef.current.targetPan + 0.18);
        liveRef.current.panVelocity = 0;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pannable]);

  const texturesRef = useRef<{
    gl: WebGL2RenderingContext | null;
    colorTex: WebGLTexture | null;
    depthTex: WebGLTexture | null;
  }>({ gl: null, colorTex: null, depthTex: null });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setWebglError('WebGL2 is unavailable on this browser/device.');
      return;
    }
    setWebglError(null);

    let program: WebGLProgram;
    try {
      program = createProgram(gl);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Shader compilation failed');
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.useProgram(program);

    const uniforms = {
      uColorTex: gl.getUniformLocation(program, 'uColorTex'),
      uDepthTex: gl.getUniformLocation(program, 'uDepthTex'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uTexResolution: gl.getUniformLocation(program, 'uTexResolution'),
      uPan: gl.getUniformLocation(program, 'uPan'),
      uFitMode: gl.getUniformLocation(program, 'uFitMode'),
      uZoom: gl.getUniformLocation(program, 'uZoom'),
      uZoomFocus: gl.getUniformLocation(program, 'uZoomFocus'),
      uParallax: gl.getUniformLocation(program, 'uParallax'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uAnaglyph: gl.getUniformLocation(program, 'uAnaglyph'),
      uConvergence: gl.getUniformLocation(program, 'uConvergence'),
      uStereoSeparation: gl.getUniformLocation(program, 'uStereoSeparation'),
      uLightUv: gl.getUniformLocation(program, 'uLightUv'),
      uLightOn: gl.getUniformLocation(program, 'uLightOn'),
      uLightRadius: gl.getUniformLocation(program, 'uLightRadius'),
      uAmbientLevel: gl.getUniformLocation(program, 'uAmbientLevel'),
      uFlicker: gl.getUniformLocation(program, 'uFlicker'),
      uDustAmount: gl.getUniformLocation(program, 'uDustAmount'),
      uShakeOffset: gl.getUniformLocation(program, 'uShakeOffset'),
    };

    gl.uniform1i(uniforms.uColorTex, 0);
    gl.uniform1i(uniforms.uDepthTex, 1);

    texturesRef.current = { gl, colorTex: null, depthTex: null };

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      liveRef.current.cssW = Math.max(1, rect.width);
      liveRef.current.cssH = Math.max(1, rect.height);
      // Strict DPR <= 2 cap for 60 FPS on high-density mobile screens (DPR 3x)
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(2, Math.floor(rect.width * dpr));
      const nextH = Math.max(2, Math.floor(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let lastNotifiedPan = -1;
    let lastNotifiedCanPan = false;
    let lastLightEmitTs = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      const st = liveRef.current;

      // Inertial panoramic gliding
      if (!st.dragging && Math.abs(st.panVelocity) > 0.0001) {
        st.targetPan = Math.max(0, Math.min(1, st.targetPan + st.panVelocity * dt));
        st.panVelocity *= Math.pow(0.035, dt);
      }
      st.pan += (st.targetPan - st.pan) * Math.min(1, dt * 11);

      // Mobile/tablet dual flashlight: when finger lifts, softly return beam toward center
      if (st.lastPointerWasTouch && !st.touchPointerActive) {
        st.targetLightX += (0.5 - st.targetLightX) * Math.min(1, dt * 2.4);
        st.targetLightY += (0.48 - st.targetLightY) * Math.min(1, dt * 2.4);
      }

      st.lightUvX += (st.targetLightX - st.lightUvX) * Math.min(1, dt * 14);
      st.lightUvY += (st.targetLightY - st.lightUvY) * Math.min(1, dt * 14);

      const aimPx = (st.lightUvX - 0.5) * 2.0;
      const aimPy = (st.lightUvY - 0.5) * 2.0;
      st.parallaxX += (aimPx - st.parallaxX) * Math.min(1, dt * 4.5);
      st.parallaxY += (aimPy - st.parallaxY) * Math.min(1, dt * 4.5);

      const targetLightVal = st.flashlightOn ? 1.0 : 0.0;
      st.lightSmoothOn += (targetLightVal - st.lightSmoothOn) * Math.min(1, dt * 16);

      const baseFlicker =
        0.975 +
        0.015 * Math.sin(elapsed * 7.3) +
        0.01 * Math.sin(elapsed * 19.1);
      const flicker =
        st.flickerOverride !== undefined ? baseFlicker * st.flickerOverride : baseFlicker;

      // Procedural high-frequency camera shake driven by shakeIntensity [0..1]
      let shakeX = 0;
      let shakeY = 0;
      if (st.shakeIntensity > 0.001) {
        const amp = st.shakeIntensity * 0.024;
        shakeX =
          (Math.sin(elapsed * 67.0) * 0.55 + Math.cos(elapsed * 113.0) * 0.45) * amp;
        shakeY =
          (Math.cos(elapsed * 79.0) * 0.55 + Math.sin(elapsed * 127.0) * 0.45) * amp;
      }

      // Sync projected DOM overlay container 1:1 with the exact WebGL scene rectangle
      const box = computeSceneLayerBox(
        st.cssW,
        st.cssH,
        st.texW,
        st.texH,
        st.pan,
        st.fitMode
      );

      const overlayEl = overlayLayerRef.current;
      if (overlayEl) {
        const sig = `${box.left.toFixed(1)}|${box.top.toFixed(1)}|${box.width.toFixed(1)}|${box.height.toFixed(1)}`;
        if (sig !== st.lastBoxSig) {
          st.lastBoxSig = sig;
          overlayEl.style.transform = `translate3d(${box.left.toFixed(2)}px, ${box.top.toFixed(2)}px, 0)`;
          overlayEl.style.width = `${box.width.toFixed(2)}px`;
          overlayEl.style.height = `${box.height.toFixed(2)}px`;
        }
      }

      if (
        Math.abs(st.pan - lastNotifiedPan) > 0.004 ||
        box.canPanHorizontally !== lastNotifiedCanPan
      ) {
        lastNotifiedPan = st.pan;
        lastNotifiedCanPan = box.canPanHorizontally;
        callbacksRef.current.onPanChange?.(st.pan, box.canPanHorizontally);
      }

      if (now - lastLightEmitTs > 50) {
        lastLightEmitTs = now;
        const lightScene = clientToSceneUv(
          st.lightUvX * st.cssW,
          st.lightUvY * st.cssH,
          box
        );
        callbacksRef.current.onLightSceneMove?.(lightScene.u, lightScene.v);
        callbacksRef.current.onCameraSnapshot?.({
          pan: st.pan,
          canPanHorizontally: box.canPanHorizontally,
          lightSceneU: lightScene.u,
          lightSceneV: lightScene.v,
          box,
        });
      }

      if (texturesRef.current.colorTex && texturesRef.current.depthTex) {
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texturesRef.current.colorTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, texturesRef.current.depthTex);

        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform2f(uniforms.uTexResolution, st.texW, st.texH);
        gl.uniform1f(uniforms.uPan, st.pan);
        gl.uniform1f(uniforms.uFitMode, st.fitMode === 'contain' ? 1.0 : 0.0);
        gl.uniform1f(uniforms.uZoom, Math.max(1.0, st.zoom));
        gl.uniform2f(uniforms.uZoomFocus, st.zoomFocusX, st.zoomFocusY);
        gl.uniform2f(uniforms.uParallax, st.parallaxX, st.parallaxY);
        gl.uniform1f(uniforms.uTime, elapsed);
        gl.uniform1f(uniforms.uAnaglyph, st.anaglyphEnabled ? 1.0 : 0.0);
        gl.uniform1f(uniforms.uConvergence, st.convergencePlane);
        gl.uniform1f(
          uniforms.uStereoSeparation,
          st.maxStereoSeparation * st.stereoScale * st.stereoBoost
        );
        gl.uniform2f(uniforms.uLightUv, st.lightUvX, 1.0 - st.lightUvY);
        gl.uniform1f(uniforms.uLightOn, st.lightSmoothOn);
        gl.uniform1f(uniforms.uLightRadius, st.lightRadius);
        gl.uniform1f(uniforms.uAmbientLevel, st.ambientLevel);
        gl.uniform1f(uniforms.uFlicker, flicker);
        gl.uniform1f(uniforms.uDustAmount, st.dustAmount);
        gl.uniform2f(uniforms.uShakeOffset, shakeX, shakeY);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (texturesRef.current.colorTex) gl.deleteTexture(texturesRef.current.colorTex);
      if (texturesRef.current.depthTex) gl.deleteTexture(texturesRef.current.depthTex);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      texturesRef.current = { gl: null, colorTex: null, depthTex: null };
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSceneTexturePair(scene.rgb, scene.depth)
      .then((pair) => {
        if (cancelled) return;
        const { gl } = texturesRef.current;
        if (!gl) return;
        texturesRef.current.colorTex = uploadTexture(
          gl,
          0,
          pair.color,
          texturesRef.current.colorTex
        );
        texturesRef.current.depthTex = uploadTexture(
          gl,
          1,
          pair.depth,
          texturesRef.current.depthTex
        );
        liveRef.current.texW = pair.width;
        liveRef.current.texH = pair.height;
        liveRef.current.lastBoxSig = '';
      })
      .catch((err) => {
        if (!cancelled) {
          setWebglError(err instanceof Error ? err.message : 'Failed to load scene textures');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scene.rgb, scene.depth]);

  const computePointerUv = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const x01 = Math.max(0, Math.min(1, localX / Math.max(1, rect.width)));
    const y01 = Math.max(0, Math.min(1, localY / Math.max(1, rect.height)));
    if (liveRef.current.interactiveLight) {
      liveRef.current.targetLightX = x01;
      liveRef.current.targetLightY = y01;
    }
    const st = liveRef.current;
    const box = computeSceneLayerBox(
      rect.width,
      rect.height,
      st.texW,
      st.texH,
      st.pan,
      st.fitMode
    );
    const uv = clientToSceneUv(localX, localY, box);
    return { x01, y01, rect, uv };
  };

  const handlePointerDown = (e: PointerEvent) => {
    // Ignore clicks on debug panel buttons
    if ((e.target as HTMLElement | null)?.closest('.debug-coords-panel')) return;

    callbacksRef.current.onInteraction?.();
    const info = computePointerUv(e.clientX, e.clientY);
    if (!info) return;

    const st = liveRef.current;
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    st.lastPointerWasTouch = isTouch;
    if (isTouch) st.touchPointerActive = true;

    if (st.debugCoords && e.shiftKey) {
      st.debugDragStart = { u: info.uv.u, v: info.uv.v };
      setDebugSel({
        point: { x: Number(info.uv.u.toFixed(4)), y: Number(info.uv.v.toFixed(4)) },
        rect: {
          x: Number(info.uv.u.toFixed(4)),
          y: Number(info.uv.v.toFixed(4)),
          w: 0,
          h: 0,
        },
      });
      stageRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    st.pointerId = e.pointerId;
    st.downClientX = e.clientX;
    st.downClientY = e.clientY;
    st.lastClientX = e.clientX;
    st.dragging = false;
    st.dragExceeded = false;
    st.panVelocity = 0;
    if (wasDragRef) wasDragRef.current = false;
  };

  const handlePointerMove = (e: PointerEvent) => {
    const info = computePointerUv(e.clientX, e.clientY);
    if (!info) return;
    const st = liveRef.current;

    if (e.pointerType === 'mouse') {
      st.lastPointerWasTouch = false;
      callbacksRef.current.onInteraction?.();
    }

    if (st.debugCoords) {
      if (st.debugDragStart) {
        const minX = Math.min(st.debugDragStart.u, info.uv.u);
        const minY = Math.min(st.debugDragStart.v, info.uv.v);
        const maxX = Math.max(st.debugDragStart.u, info.uv.u);
        const maxY = Math.max(st.debugDragStart.v, info.uv.v);
        setDebugSel({
          point: { x: Number(info.uv.u.toFixed(4)), y: Number(info.uv.v.toFixed(4)) },
          rect: {
            x: Number(minX.toFixed(4)),
            y: Number(minY.toFixed(4)),
            w: Number((maxX - minX).toFixed(4)),
            h: Number((maxY - minY).toFixed(4)),
          },
        });
        return;
      } else {
        setDebugSel((prev) => ({
          point: { x: Number(info.uv.u.toFixed(4)), y: Number(info.uv.v.toFixed(4)) },
          rect: prev?.rect ?? { x: 0, y: 0, w: 0, h: 0 },
        }));
      }
    }

    if (st.pointerId !== e.pointerId || !st.pannable) return;

    const totalDist = Math.hypot(e.clientX - st.downClientX, e.clientY - st.downClientY);
    if (!st.dragExceeded && totalDist >= DRAG_THRESHOLD_PX) {
      st.dragExceeded = true;
      st.dragging = true;
      if (wasDragRef) wasDragRef.current = true;
      try {
        stageRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }

    if (st.dragging) {
      callbacksRef.current.onInteraction?.();
      const dx = e.clientX - st.lastClientX;
      st.lastClientX = e.clientX;
      const panDelta = -dx / Math.max(320, info.rect.width * 0.68);
      st.targetPan = Math.max(0, Math.min(1, st.targetPan + panDelta));
      st.panVelocity = panDelta * 24;
    }
  };

  const handlePointerUp = (e: PointerEvent) => {
    const st = liveRef.current;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      st.touchPointerActive = false;
    }
    if (st.pointerId === e.pointerId) {
      const wasDrag = st.dragExceeded;
      st.pointerId = null;
      st.dragging = false;
      st.dragExceeded = false;
      if (wasDrag && wasDragRef) {
        wasDragRef.current = true;
        window.setTimeout(() => {
          wasDragRef.current = false;
        }, 120);
      }
    }
    st.debugDragStart = null;
  };

  const handleWheel = (e: WheelEvent) => {
    const st = liveRef.current;
    if (!st.pannable) return;
    const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(rawDelta) < 2) return;
    callbacksRef.current.onInteraction?.();
    st.targetPan = Math.max(0, Math.min(1, st.targetPan + rawDelta * 0.00075));
    st.panVelocity = 0;
  };

  const copyDebugRect = async () => {
    if (!debugSel) return;
    const payload = JSON.stringify(debugSel.rect);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 1500);
    } catch {
      // Ignore in non-clipboard contexts
    }
  };

  return (
    <div
      ref={stageRef}
      className={`webgl-stage ${pannable ? 'is-pannable' : ''} ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <canvas ref={canvasRef} className="webgl-canvas" />

      {/* 60 FPS GPU-synced projected scene overlay layer (hotspots / close-up SVG mount) */}
      <div ref={overlayLayerRef} className="scene-projected-layer">
        {children}
      </div>

      {webglError && (
        <div className="webgl-error" role="alert">
          <strong>Renderer Notice:</strong> {webglError}
        </div>
      )}

      {debugCoords && debugSel && (
        <div className="debug-coords-panel" aria-live="polite">
          <div className="debug-coords-title">DEBUG COORDS (?debug=coords)</div>
          <div className="debug-coords-row">
            UV: <code>{debugSel.point.x.toFixed(4)}, {debugSel.point.y.toFixed(4)}</code>
          </div>
          <div className="debug-coords-row">
            Box (Shift+Drag):{' '}
            <code>
              {`{ "x": ${debugSel.rect.x}, "y": ${debugSel.rect.y}, "w": ${debugSel.rect.w}, "h": ${debugSel.rect.h} }`}
            </code>
          </div>
          <button type="button" className="debug-copy-btn" onClick={copyDebugRect}>
            {copiedToast ? 'COPIED JSON' : 'COPY RECT JSON'}
          </button>
        </div>
      )}
    </div>
  );
}
