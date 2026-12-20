import * as THREE from 'three';

const _hdrCache = new WeakMap();

/**
 * c79 Hardened Packed 32-bit Floating-Point HDR Format Probe (R11F_G11F_B10F) + TBDR Invalidation:
 * - Probes WebGL2 EXT_color_buffer_float + R11F_G11F_B10F FBO completeness ONCE per renderer:
 *   1) Non-MSAA R11F_G11F_B10F texture FBO completeness + gl.clear() + gl.getError() === NO_ERROR
 *   2) Full combined 2x MSAA (R11F_G11F_B10F color RB + DEPTH_COMPONENT24 depth RB) FBO completeness
 *      + ACTUAL gl.blitFramebuffer(COLOR_BUFFER_BIT | DEPTH_BUFFER_BIT) resolve into
 *      (R11F_G11F_B10F texture + DEPTH_COMPONENT24 texture) — guards against iOS Safari / Android
 *      Adreno & Mali drivers that allow MSAA storage yet fail blitFramebuffer resolve!
 *   3) Graceful fallback chain: R11F_G11F_B10F -> RGBA16F (HalfFloat) -> RGBA8 (UnsignedByte).
 */
export function resolvePackedHdrFormat(renderer) {
  const defaultHalf = {
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    msaaFormat: THREE.RGBAFormat,
    msaaType: THREE.HalfFloatType,
    isR11F: false,
    isR11FMsaa: false,
    isHalfFloat: true,
    label: 'RGBA16F'
  };
  if (!renderer) return defaultHalf;
  const cached = _hdrCache.get(renderer);
  if (cached) return cached;

  const gl = renderer.getContext();
  if (!renderer.capabilities?.isWebGL2 || !gl) {
    _hdrCache.set(renderer, defaultHalf);
    return defaultHalf;
  }

  // Must enable EXT_color_buffer_float explicitly so R11F_G11F_B10F & RGBA16F are color-renderable in WebGL2!
  const hasCbf = Boolean(renderer.extensions.get('EXT_color_buffer_float'));
  const hasHalfCbf = hasCbf || Boolean(renderer.extensions.get('EXT_color_buffer_half_float'));

  const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const prevReadFbo = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const prevRb = gl.getParameter(gl.RENDERBUFFER_BINDING);
  while (gl.getError() !== gl.NO_ERROR) {}

  let isR11F = false;
  let isR11FMsaa = false;
  let isHalfFloat = hasHalfCbf;

  // 1. Probe non-MSAA R11F_G11F_B10F texture FBO completeness + clear
  if (hasCbf) {
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    try {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, 4, 4, 0, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status === gl.FRAMEBUFFER_COMPLETE) {
        gl.clearBufferfv(gl.COLOR, 0, new Float32Array([0.5, 0.5, 0.5, 1.0]));
        isR11F = gl.getError() === gl.NO_ERROR;
      }
    } catch {
      isR11F = false;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
    }
  }

  // 2. Probe FULL 2x MSAA (R11F_G11F_B10F + DEPTH24) -> (R11F_G11F_B10F + DEPTH24) blitFramebuffer resolve!
  if (isR11F) {
    const msaaFbo = gl.createFramebuffer();
    const msaaColorRb = gl.createRenderbuffer();
    const msaaDepthRb = gl.createRenderbuffer();
    const resFbo = gl.createFramebuffer();
    const resColorTex = gl.createTexture();
    const resDepthTex = gl.createTexture();
    try {
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaaColorRb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, gl.R11F_G11F_B10F, 4, 4);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaaDepthRb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, gl.DEPTH_COMPONENT24, 4, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaColorRb);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaaDepthRb);
      const msaaStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

      gl.bindTexture(gl.TEXTURE_2D, resColorTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, 4, 4, 0, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, null);
      gl.bindTexture(gl.TEXTURE_2D, resDepthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 4, 4, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, resColorTex, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, resDepthTex, 0);
      const resStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

      if (msaaStatus === gl.FRAMEBUFFER_COMPLETE && resStatus === gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resFbo);
        gl.blitFramebuffer(0, 0, 4, 4, 0, 0, 4, 4, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        isR11FMsaa = gl.getError() === gl.NO_ERROR;
      }
    } catch {
      isR11FMsaa = false;
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.deleteFramebuffer(msaaFbo);
      gl.deleteRenderbuffer(msaaColorRb);
      gl.deleteRenderbuffer(msaaDepthRb);
      gl.deleteFramebuffer(resFbo);
      gl.deleteTexture(resColorTex);
      gl.deleteTexture(resDepthTex);
    }
  }

  // 3. Fallback verification for RGBA16F on older mobile GPUs without EXT_color_buffer_float
  if (!isR11F && isHalfFloat) {
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    try {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      isHalfFloat = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
    } catch {
      isHalfFloat = false;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
    }
  }

  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, prevFbo);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevReadFbo);
  gl.bindTexture(gl.TEXTURE_2D, prevTex);
  gl.bindRenderbuffer(gl.RENDERBUFFER, prevRb);
  while (gl.getError() !== gl.NO_ERROR) {}

  const fallbackType = isHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const res = {
    format: isR11F ? THREE.RGBFormat : THREE.RGBAFormat,
    type: isR11F ? THREE.UnsignedInt101111Type : fallbackType,
    msaaFormat: isR11FMsaa ? THREE.RGBFormat : THREE.RGBAFormat,
    msaaType: isR11FMsaa ? THREE.UnsignedInt101111Type : fallbackType,
    isR11F,
    isR11FMsaa,
    isHalfFloat,
    label: isR11F && isR11FMsaa ? 'R11F_G11F_B10F(all)' : isR11F ? 'R11F(single)+RGBA16F(msaa)' : isHalfFloat ? 'RGBA16F' : 'RGBA8'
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

/**
 * c79 TBDR Tile-Store Hint (Apple Silicon Metal / iOS Safari / Android Adreno & Mali):
 * Three.js gates gl.invalidateFramebuffer behind `/OculusBrowser/` only, causing Apple/Mobile TBDR GPUs
 * to flush discardable 2xMSAA renderbuffers & mirror depth buffers back to DRAM (MTLStoreActionStore).
 * Calling gl.invalidateFramebuffer on discardable attachments after resolve / before unbind signals
 * MTLStoreActionDontCare with zero visual difference and 100% core WebGL2 safety!
 */
const _invColorDepth = [0x8CE0, 0x8D00]; // COLOR_ATTACHMENT0, DEPTH_ATTACHMENT
const _invDepthOnly = [0x8D00];          // DEPTH_ATTACHMENT

export function invalidateDiscardableAttachments(renderer, renderTarget) {
  const gl = renderer?.getContext?.();
  if (!gl || !gl.invalidateFramebuffer || !renderTarget) return;
  const props = renderer.properties?.get?.(renderTarget);
  if (!props) return;

  if (renderTarget.samples > 0 && props.__webglMultisampledFramebuffer) {
    // Invalidate resolved MSAA scratch color + depth renderbuffers (never read again after blit!)
    const prevRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, props.__webglMultisampledFramebuffer);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, renderTarget.depthBuffer ? _invColorDepth : [_invColorDepth[0]]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevRead);
  } else if (renderTarget.depthBuffer && !renderTarget.depthTexture && props.__webglFramebuffer) {
    // Invalidate non-MSAA discardable depth renderbuffer (e.g. 512x512 planar mirror depth!)
    const prevRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, props.__webglFramebuffer);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, _invDepthOnly);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevRead);
  }
}
