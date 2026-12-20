import * as THREE from 'three';

const _hdrCache = new WeakMap();

/**
 * c78 Packed 32-bit Floating-Point HDR Format Probe (R11F_G11F_B10F):
 * - Probes WebGL2 EXT_color_buffer_float + R11F_G11F_B10F FBO completeness ONCE per renderer
 *   for BOTH single-sample textures and 2x MSAA color renderbuffers (with clean GL cleanup).
 * - Halves VRAM & DRAM bandwidth (-50%) across ALL opaque HDR render targets (sceneRT, TAA historyRT,
 *   PlanarMirror RTs, Sky bakeRT, Bloom pyramid) while preserving full 0..65000 HDR dynamic range
 *   and 10-11 bit mantissa precision (visually identical to RGBA16F for silver-pearl HDR!).
 * - Automatically falls back to RGBAFormat + HalfFloatType if unsupported on any exotic GPU.
 */
export function resolvePackedHdrFormat(renderer) {
  if (!renderer) {
    return {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      msaaFormat: THREE.RGBAFormat,
      msaaType: THREE.HalfFloatType,
      isR11F: false,
      isR11FMsaa: false
    };
  }
  const cached = _hdrCache.get(renderer);
  if (cached) return cached;

  const fallback = {
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    msaaFormat: THREE.RGBAFormat,
    msaaType: THREE.HalfFloatType,
    isR11F: false,
    isR11FMsaa: false
  };

  if (!renderer.capabilities?.isWebGL2) {
    _hdrCache.set(renderer, fallback);
    return fallback;
  }

  // Must enable EXT_color_buffer_float explicitly so R11F_G11F_B10F is color-renderable in WebGL2!
  const hasCbf = Boolean(renderer.extensions.get('EXT_color_buffer_float'));
  if (!hasCbf) {
    _hdrCache.set(renderer, fallback);
    return fallback;
  }

  const gl = renderer.getContext();
  const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const prevRb = gl.getParameter(gl.RENDERBUFFER_BINDING);

  // Drain any prior GL errors before probing
  while (gl.getError() !== gl.NO_ERROR) {}

  let isR11F = false;
  let isR11FMsaa = false;

  // 1. Probe non-MSAA R11F_G11F_B10F texture FBO completeness
  const fbo = gl.createFramebuffer();
  const tex = gl.createTexture();
  try {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, 4, 4, 0, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    isR11F = status === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
  } catch {
    isR11F = false;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
  }

  // 2. Probe 2x MSAA R11F_G11F_B10F renderbuffer FBO completeness
  if (isR11F) {
    const msaaFbo = gl.createFramebuffer();
    const msaaRb = gl.createRenderbuffer();
    try {
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaaRb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, gl.R11F_G11F_B10F, 4, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaRb);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      isR11FMsaa = status === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
    } catch {
      isR11FMsaa = false;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(msaaFbo);
      gl.deleteRenderbuffer(msaaRb);
    }
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
  gl.bindTexture(gl.TEXTURE_2D, prevTex);
  gl.bindRenderbuffer(gl.RENDERBUFFER, prevRb);
  while (gl.getError() !== gl.NO_ERROR) {}

  const res = {
    format: isR11F ? THREE.RGBFormat : THREE.RGBAFormat,
    type: isR11F ? THREE.UnsignedInt101111Type : THREE.HalfFloatType,
    msaaFormat: isR11FMsaa ? THREE.RGBFormat : THREE.RGBAFormat,
    msaaType: isR11FMsaa ? THREE.UnsignedInt101111Type : THREE.HalfFloatType,
    isR11F,
    isR11FMsaa
  };
  _hdrCache.set(renderer, res);
  return res;
}

export function hdrTargetOpts(renderer, samples = 0) {
  const info = resolvePackedHdrFormat(renderer);
  if (samples > 0) {
    return { format: info.msaaFormat, type: info.msaaType };
  }
  return { format: info.format, type: info.type };
}
