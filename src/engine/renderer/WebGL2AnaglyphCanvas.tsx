import { useEffect, useRef, useState } from 'preact/hooks';
import type { SceneAssetPair, NormalizedRect } from '../../cases/types';
import { VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE } from './shaders';
import { loadSceneTexturePair } from './proceduralScenes';

export interface WebGL2AnaglyphProps {
  scene: SceneAssetPair;
  anaglyphEnabled: boolean;
  stereoScale: number;
  flashlightOn: boolean;
  ambientLevel?: number;
  lightRadius?: number;
  dustAmount?: number;
  pannable?: boolean;
  initialPan?: number;
  interactiveLight?: boolean;
  debugCoords?: boolean;
  className?: string;
  onPanChange?: (pan: number) => void;
  onInteraction?: () => void;
}

interface DebugSelection {
  rect: NormalizedRect;
  point: { x: number; y: number };
}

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

/** Exact mirror of GLSL screenToSceneUv for pixel-accurate hotspot & ?debug=coords mapping */
export function screenToSceneUvJs(
  screenX01: number,
  screenY01: number,
  viewW: number,
  viewH: number,
  texW: number,
  texH: number,
  pan: number
): { u: number; v: number } {
  const viewAspect = viewW / Math.max(viewH, 1);
  const texAspect = texW / Math.max(texH, 1);
  let u = screenX01;
  let v = screenY01;

  if (texAspect > viewAspect) {
    const visibleWidth = viewAspect / texAspect;
    const maxPanOffset = Math.max(0, 1 - visibleWidth);
    u = u * visibleWidth + Math.max(0, Math.min(1, pan)) * maxPanOffset;
  } else {
    const visibleHeight = texAspect / viewAspect;
    const offsetY = (1 - visibleHeight) * 0.5;
    v = v * visibleHeight + offsetY;
  }
  return {
    u: Math.max(0, Math.min(1, u)),
    v: Math.max(0, Math.min(1, v)),
  };
}

export function WebGL2AnaglyphCanvas({
  scene,
  anaglyphEnabled,
  stereoScale,
  flashlightOn,
  ambientLevel = 0.2,
  lightRadius = 0.54,
  dustAmount = 0.85,
  pannable = false,
  initialPan = 0.5,
  interactiveLight = true,
  debugCoords = false,
  className = '',
  onPanChange,
  onInteraction,
}: WebGL2AnaglyphProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [debugSel, setDebugSel] = useState<DebugSelection | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);

  // Live mutable ref read inside the 60fps RAF loop (zero React re-renders per frame)
  const liveRef = useRef({
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    ambientLevel,
    lightRadius,
    dustAmount,
    convergencePlane: scene.convergencePlane,
    maxStereoSeparation: scene.maxStereoSeparation,
    pannable,
    interactiveLight,
    debugCoords,
    pan: initialPan,
    targetPan: initialPan,
    panVelocity: 0,
    lightUvX: 0.5,
    lightUvY: 0.5,
    targetLightX: 0.5,
    targetLightY: 0.5,
    lightSmoothOn: flashlightOn ? 1 : 0,
    parallaxX: 0,
    parallaxY: 0,
    texW: 1920,
    texH: 1080,
    dragging: false,
    lastClientX: 0,
    debugDragStart: null as { u: number; v: number } | null,
  });

  useEffect(() => {
    const st = liveRef.current;
    st.anaglyphEnabled = anaglyphEnabled;
    st.stereoScale = stereoScale;
    st.flashlightOn = flashlightOn;
    st.ambientLevel = ambientLevel;
    st.lightRadius = lightRadius;
    st.dustAmount = dustAmount;
    st.convergencePlane = scene.convergencePlane;
    st.maxStereoSeparation = scene.maxStereoSeparation;
    st.pannable = pannable;
    st.interactiveLight = interactiveLight;
    st.debugCoords = debugCoords;
  }, [
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    ambientLevel,
    lightRadius,
    dustAmount,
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

  // Core WebGL2 initialization & render loop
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
    let lastNotifiedPan = liveRef.current.pan;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      const st = liveRef.current;

      // Apply inertial pan smoothing
      if (!st.dragging && Math.abs(st.panVelocity) > 0.0001) {
        st.targetPan = Math.max(0, Math.min(1, st.targetPan + st.panVelocity * dt));
        st.panVelocity *= Math.pow(0.04, dt);
      }
      st.pan += (st.targetPan - st.pan) * Math.min(1, dt * 11);
      if (Math.abs(st.pan - lastNotifiedPan) > 0.004) {
        lastNotifiedPan = st.pan;
        onPanChange?.(st.pan);
      }

      // Smooth flashlight tracking
      st.lightUvX += (st.targetLightX - st.lightUvX) * Math.min(1, dt * 14);
      st.lightUvY += (st.targetLightY - st.lightUvY) * Math.min(1, dt * 14);

      // Gentle 2.5D head parallax derived from pointer/light position
      const aimPx = (st.lightUvX - 0.5) * 2.0;
      const aimPy = (st.lightUvY - 0.5) * 2.0;
      st.parallaxX += (aimPx - st.parallaxX) * Math.min(1, dt * 4.5);
      st.parallaxY += (aimPy - st.parallaxY) * Math.min(1, dt * 4.5);

      const targetLightVal = st.flashlightOn ? 1.0 : 0.0;
      st.lightSmoothOn += (targetLightVal - st.lightSmoothOn) * Math.min(1, dt * 16);

      // Very subtle organic tungsten flicker
      const flicker =
        0.975 +
        0.015 * Math.sin(elapsed * 7.3) +
        0.01 * Math.sin(elapsed * 19.1);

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
        gl.uniform2f(uniforms.uParallax, st.parallaxX, st.parallaxY);
        gl.uniform1f(uniforms.uTime, elapsed);
        gl.uniform1f(uniforms.uAnaglyph, st.anaglyphEnabled ? 1.0 : 0.0);
        gl.uniform1f(uniforms.uConvergence, st.convergencePlane);
        gl.uniform1f(
          uniforms.uStereoSeparation,
          st.maxStereoSeparation * st.stereoScale
        );
        gl.uniform2f(uniforms.uLightUv, st.lightUvX, 1.0 - st.lightUvY);
        gl.uniform1f(uniforms.uLightOn, st.lightSmoothOn);
        gl.uniform1f(uniforms.uLightRadius, st.lightRadius);
        gl.uniform1f(uniforms.uAmbientLevel, st.ambientLevel);
        gl.uniform1f(uniforms.uFlicker, flicker);
        gl.uniform1f(uniforms.uDustAmount, st.dustAmount);
        gl.uniform2f(uniforms.uShakeOffset, 0.0, 0.0);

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
  }, [onPanChange]);

  // Upload scene textures whenever scene.rgb / scene.depth changes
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

  const updatePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x01 = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y01 = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    if (liveRef.current.interactiveLight) {
      liveRef.current.targetLightX = x01;
      liveRef.current.targetLightY = y01;
    }
    return { x01, y01, rect };
  };

  const handlePointerDown = (e: PointerEvent) => {
    onInteraction?.();
    const info = updatePointer(e.clientX, e.clientY);
    if (!info) return;

    const st = liveRef.current;
    // Shift+drag (or normal drag when debugCoords is active) captures normalized UV box
    if (st.debugCoords && e.shiftKey) {
      const uv = screenToSceneUvJs(
        info.x01,
        info.y01,
        info.rect.width,
        info.rect.height,
        st.texW,
        st.texH,
        st.pan
      );
      st.debugDragStart = uv;
      setDebugSel({
        point: { x: Number(uv.u.toFixed(4)), y: Number(uv.v.toFixed(4)) },
        rect: {
          x: Number(uv.u.toFixed(4)),
          y: Number(uv.v.toFixed(4)),
          w: 0,
          h: 0,
        },
      });
      (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
      return;
    }

    if (st.pannable) {
      st.dragging = true;
      st.lastClientX = e.clientX;
      st.panVelocity = 0;
      (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: PointerEvent) => {
    const info = updatePointer(e.clientX, e.clientY);
    if (!info) return;
    const st = liveRef.current;

    if (st.debugCoords) {
      const uv = screenToSceneUvJs(
        info.x01,
        info.y01,
        info.rect.width,
        info.rect.height,
        st.texW,
        st.texH,
        st.pan
      );
      if (st.debugDragStart) {
        const minX = Math.min(st.debugDragStart.u, uv.u);
        const minY = Math.min(st.debugDragStart.v, uv.v);
        const maxX = Math.max(st.debugDragStart.u, uv.u);
        const maxY = Math.max(st.debugDragStart.v, uv.v);
        setDebugSel({
          point: { x: Number(uv.u.toFixed(4)), y: Number(uv.v.toFixed(4)) },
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
          point: { x: Number(uv.u.toFixed(4)), y: Number(uv.v.toFixed(4)) },
          rect: prev?.rect ?? { x: 0, y: 0, w: 0, h: 0 },
        }));
      }
    }

    if (st.dragging && st.pannable) {
      onInteraction?.();
      const dx = e.clientX - st.lastClientX;
      st.lastClientX = e.clientX;
      const panDelta = -dx / Math.max(360, info.rect.width * 0.72);
      st.targetPan = Math.max(0, Math.min(1, st.targetPan + panDelta));
      st.panVelocity = panDelta * 26;
    }
  };

  const handlePointerUp = () => {
    liveRef.current.dragging = false;
    liveRef.current.debugDragStart = null;
  };

  const copyDebugRect = async () => {
    if (!debugSel) return;
    const payload = JSON.stringify(debugSel.rect);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 1500);
    } catch {
      // Fallback ignored in headless contexts
    }
  };

  return (
    <div className={`webgl-stage ${className}`}>
      <canvas
        ref={canvasRef}
        className="webgl-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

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
