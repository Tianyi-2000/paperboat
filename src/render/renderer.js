// WebGL renderer setup.
// The scene is rendered by post.js into an HDR multisampled target; tone mapping, grading and the sRGB
// encode happen in the final composite pass, so the renderer itself does no tone mapping and no canvas MSAA.
import * as THREE from 'three';
import { qualitySettings } from '../core/config.js';

export function createRenderer({ canvas, quality = 'high' }) {
  let q = qualitySettings(quality);
  let dprCap = Infinity; // paperboat: render/governor.js lowers this before it lowers the quality preset
  const ratio = () => Math.min(window.devicePixelRatio || 1, q.maxDpr, dprCap);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = q.shadows;
  // Basic = raw depth in a sampler2D. materials.js runs its own PCSS on it (blocker search +
  // receiver-plane depth bias + wide PCF); the stock filter is never used by paper materials.
  renderer.shadowMap.type = THREE.BasicShadowMap;

  return {
    renderer,
    /** CSS-pixel size of the canvas; pixel ratio is clamped by the quality level. */
    setSize(width, height) {
      renderer.setPixelRatio(ratio());
      renderer.setSize(width, height, false);
    },
    setQuality(level) {
      q = qualitySettings(level);
      renderer.shadowMap.enabled = q.shadows;
      renderer.setPixelRatio(ratio());
    },
    /** paperboat: cap the pixel ratio (applied on the next setSize). */
    setDprCap(x) { dprCap = x > 0 ? x : Infinity; },
    dispose() { renderer.dispose(); },
  };
}
