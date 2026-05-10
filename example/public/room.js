/* global WebGLRenderingContext */
(() => {
  'use strict';

  // ===========================================================================
  // Tunables (ALL_CAPS). PHP/JSON → `CFG.artworks` only; everything else is here.
  // ===========================================================================

  // --- Room motion & dimensions ---
  /** Radians per second (~6.283 = full turn). Feeds `CFG.rotationSpeed` in `loop()`. */
  const AUTO_ROTATION_RADIANS_PER_SECOND = 0.02;
  const ROOM_HALF_RX = 4.25;
  const ROOM_HALF_RY = 3.08;
  const ROOM_HALF_RZ = 5.1;

  // --- Camera, hull shell, orbit zoom, canvas DPR ---
  const CAMERA_FOV_DEG = 72;
  const OUTER_HULL_SCALE = 1.056;
  /** Signed orbit radius: zoom snaps across a thin shell around r = 0 when crossing the origin. */
  const CAM_RADIUS_MIN_ABS_FRAC_OF_M = 0.006;
  const CAM_RADIUS_MIN_ABS_FLOOR = 0.03;
  const CAM_RADIUS_MAX_FRAC_OF_M = 22;
  const CANVAS_MAX_DEVICE_PIXEL_RATIO = 2;
  /**
   * Applied after layout × DPR: backing-store width/height are multiplied by this.
   * Values below 1 (e.g. 0.5) lower render resolution for chunkier pixels; canvas still fills the window.
   */
  const CANVAS_INTERNAL_RENDER_SCALE = 1;

  // --- Interior lighting (world-space dirs → normalized `L0` / `L1` below) ---
  /** World-space light directions before normalization → `L0` (outer key) / `L1` (inner fill). */
  const LIGHT_OUTER_DIR_X = 0.38;
  const LIGHT_OUTER_DIR_Y = 0.82;
  const LIGHT_OUTER_DIR_Z = 0.43;
  const LIGHT_INNER_DIR_X = -0.22;
  const LIGHT_INNER_DIR_Y = 0.72;
  const LIGHT_INNER_DIR_Z = 0.86;

  /** Half-Lambert: `dot(n,L) * MUL + ADD`, then squared in shaders. */
  const LIGHT_HALF_LAMBERT_MUL = 0.5;
  const LIGHT_HALF_LAMBERT_ADD = 0.5;

  /** Walls + textured art (`fsSolid` / `fsTex`): ambient + outer·h₀² + inner·h₁² + axisFacing */
  const LIGHT_INTERIOR_AMB_WALL_TEX = 0.64;
  const LIGHT_OUTER_DIFFUSE_WALL_TEX = 0.072;
  const LIGHT_INNER_DIFFUSE_WALL_TEX = 0.178;

  /** Concrete floor (`fsFloor`) */
  const LIGHT_INTERIOR_AMB_FLOOR = 0.58;
  const LIGHT_OUTER_DIFFUSE_FLOOR = 0.058;
  const LIGHT_INNER_DIFFUSE_FLOOR = 0.162;

  /**
   * World normal axes × squared components → east/west vs north/south vs ceiling/floor read slightly different (same ± pairing shares tone).
   * Keeps outer-ish shading from feeling identical on every plane.
   */
  const LIGHT_SIDE_AXIS_X = 0.038;
  const LIGHT_SIDE_AXIS_Y = 0.026;
  const LIGHT_SIDE_AXIS_Z = 0.034;

  const WALL_PAINT_R = 0.89;
  const WALL_PAINT_G = 0.9;
  const WALL_PAINT_B = 0.93;

  /** Ceiling (`fsCeiling`): faint plaster grain + four decorative recessed disks (not tied to scene lights). */
  const CEILING_NOISE_SCALE = 2.05;
  const CEILING_TEX_MIX = 0.038;
  const CEILING_FIXTURE_FRAC_X = 0.44;
  const CEILING_FIXTURE_FRAC_Z = 0.38;
  const CEILING_FIXTURE_RADIUS = 0.34;
  const CEILING_FIXTURE_RIM_DARKEN = 0.11;
  const CEILING_FIXTURE_CORE_BRIGHTEN = 0.065;

  /** Hover copy for art quads; index chosen from artwork `id` (see `whisperForArtwork`). */
  const ART_WHISPERS = Object.freeze([
    'the hinge remembers',
    'borrowed light',
    'not for opening',
    'a door elsewhere',
    'whispers in plaster',
    'the frame outlasts the view',
    'salt on the sill',
    'the corridor diverges',
    'twelve absent clocks',
    'glass that eats names',
    'the moth negotiates',
    'hollow applause',
    'ink without author',
    'the stair counts backward',
    'velvet jurisdiction',
    'rain scheduled internally',
    'the mirror filed late',
    'custodial astronomy',
    'beeswax parliament',
    'the ledger hums',
    'provisional sanctuary',
    'wax imprisons footsteps',
    'the attic votes present',
    'thin jurisprudence',
    'ornamental gravity',
    'the socket dreams voltage',
    'archived thunder',
    'false noon assembled',
    'the lintel withholds',
    'paper jurisdiction',
  ]);

  /** @param {number} id @param {number} indexFallback */
  function whisperForArtwork(id, indexFallback) {
    const u = Number(id);
    const seed = Number.isFinite(u) && u > 0 ? u : indexFallback + 1;
    const h = Math.imul(seed, 1597334677) ^ Math.imul(indexFallback + 1, 3812015641);
    const i = (h >>> 0) % ART_WHISPERS.length;
    return ART_WHISPERS[i];
  }

  /** Warm dark charcoal for the outer hull (slightly higher R than B). */
  const HULL_RGB_R = 0.155;
  const HULL_RGB_G = 0.132;
  const HULL_RGB_B = 0.098;

  /** Exterior hull shading (lit): lower ambient + keyed outer light reads as moody warm gray outside. */
  const HULL_AMB = 0.3;
  const HULL_OUTER_DIFFUSE = 0.46;
  const HULL_INNER_DIFFUSE = 0.17;

  /** Hull-only warm bias after lighting (does not affect interior shaders). */
  const HULL_LIGHT_WARM_R = 1.05;
  const HULL_LIGHT_WARM_G = 1.0;
  const HULL_LIGHT_WARM_B = 0.86;

  /**
   * Signed-axis tint (model space): smaller deltas so faces separate without cooling the shell.
   */
  const HULL_AXIS_TINT_X_R = 0.038;
  const HULL_AXIS_TINT_X_G = 0.014;
  const HULL_AXIS_TINT_X_B = -0.022;
  const HULL_AXIS_TINT_Y_R = -0.018;
  const HULL_AXIS_TINT_Y_G = 0.034;
  const HULL_AXIS_TINT_Y_B = 0.012;
  const HULL_AXIS_TINT_Z_R = -0.028;
  const HULL_AXIS_TINT_Z_G = -0.016;
  const HULL_AXIS_TINT_Z_B = 0.036;

  /** @param {number[]} v */
  function norm3(v) {
    const l = Math.hypot(v[0], v[1], v[2]);
    return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0];
  }

  const L0 = norm3([LIGHT_OUTER_DIR_X, LIGHT_OUTER_DIR_Y, LIGHT_OUTER_DIR_Z]);
  const L1 = norm3([LIGHT_INNER_DIR_X, LIGHT_INNER_DIR_Y, LIGHT_INNER_DIR_Z]);

  const el = document.getElementById('room-config');
  if (!el) return;

  /** From PHP / MySQL: image quads only (wall, URLs, placement). */
  /** @type {{ artworks: Array<{ id:number, wall:string, image_url:string, link_url:string,
   *     u_center:number, v_center:number, u_half:number, v_half:number, sort_order:number }> }} */
  const fromServer = JSON.parse(el.textContent);

  const canvas = document.getElementById('c');
  const CFG = {
    room: { halfRx: ROOM_HALF_RX, halfRy: ROOM_HALF_RY, halfRz: ROOM_HALF_RZ },
    rotationSpeed: AUTO_ROTATION_RADIANS_PER_SECOND,
    cameraFovDeg: CAMERA_FOV_DEG,
    internalResolution: { w: canvas.width, h: canvas.height },
    artworks: fromServer.artworks,
  };

  /** Match WebGL buffer size to laid-out CSS size × DPR (must run before projection / picking). */
  function syncCanvasResolution() {
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 1 || cssH < 1) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, CANVAS_MAX_DEVICE_PIXEL_RATIO);
    const scale = Math.max(0.125, Math.min(2, CANVAS_INTERNAL_RENDER_SCALE));
    const bw = Math.max(1, Math.floor(cssW * dpr * scale));
    const bh = Math.max(1, Math.floor(cssH * dpr * scale));
    if (canvas.width === bw && canvas.height === bh) return false;
    canvas.width = bw;
    canvas.height = bh;
    CFG.internalResolution.w = bw;
    CFG.internalResolution.h = bh;
    return true;
  }

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) {
    document.body.innerHTML = '<p style="color:#f66;font-family:sans-serif;padding:1rem">WebGL unavailable.</p>';
    return;
  }

  /** Native canvas `title` only updates when text changes so pointermove spam doesn’t reset the UA tooltip timer. */
  let canvasNativeArtTitle = '';
  /** @param {string} text */
  function syncCanvasNativeArtTitle(text) {
    const next = text || '';
    if (next === canvasNativeArtTitle) return;
    canvasNativeArtTitle = next;
    if (next) canvas.title = next;
    else canvas.removeAttribute('title');
  }

  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);

  /** @param {Float32Array} out */
  function identity4(out) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  }

  /** @param {Float32Array} out @param {Float32Array} a @param {Float32Array} b */
  function mul4(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4 + 0];
      const b1 = b[c * 4 + 1];
      const b2 = b[c * 4 + 2];
      const b3 = b[c * 4 + 3];
      out[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  /** @param {Float32Array} out */
  function perspective4(out, fovyDeg, aspect, near, far) {
    const f = 1 / Math.tan((fovyDeg * Math.PI) / 180 / 2);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function lookAt4(out, eyex, eyey, eyez, cx, cy, cz, upx, upy, upz) {
    let z0 = eyex - cx;
    let z1 = eyey - cy;
    let z2 = eyez - cz;
    let len = Math.hypot(z0, z1, z2);
    z0 /= len;
    z1 /= len;
    z2 /= len;
    let x0 = upy * z2 - upz * z1;
    let x1 = upz * z0 - upx * z2;
    let x2 = upx * z1 - upy * z0;
    len = Math.hypot(x0, x1, x2);
    x0 /= len;
    x1 /= len;
    x2 /= len;
    const y0 = z1 * x2 - z2 * x1;
    const y1 = z2 * x0 - z0 * x2;
    const y2 = z0 * x1 - z1 * x0;
    out[0] = x0;
    out[1] = y0;
    out[2] = z0;
    out[3] = 0;
    out[4] = x1;
    out[5] = y1;
    out[6] = z1;
    out[7] = 0;
    out[8] = x2;
    out[9] = y2;
    out[10] = z2;
    out[11] = 0;
    out[12] = -(x0 * eyex + x1 * eyey + x2 * eyez);
    out[13] = -(y0 * eyex + y1 * eyey + y2 * eyez);
    out[14] = -(z0 * eyex + z1 * eyey + z2 * eyez);
    out[15] = 1;
    return out;
  }

  /** @param {Float32Array} out */
  function rotateY4(out, rad) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    out.fill(0);
    out[0] = c;
    out[2] = -s;
    out[5] = 1;
    out[8] = s;
    out[10] = c;
    out[15] = 1;
    return out;
  }

  function invert4(out, m) {
    const m00 = m[0];
    const m01 = m[1];
    const m02 = m[2];
    const m03 = m[3];
    const m10 = m[4];
    const m11 = m[5];
    const m12 = m[6];
    const m13 = m[7];
    const m20 = m[8];
    const m21 = m[9];
    const m22 = m[10];
    const m23 = m[11];
    const m30 = m[12];
    const m31 = m[13];
    const m32 = m[14];
    const m33 = m[15];

    const b00 = m00 * m11 - m01 * m10;
    const b01 = m00 * m12 - m02 * m10;
    const b02 = m00 * m13 - m03 * m10;
    const b03 = m01 * m12 - m02 * m11;
    const b04 = m01 * m13 - m03 * m11;
    const b05 = m02 * m13 - m03 * m12;
    const b06 = m20 * m31 - m21 * m30;
    const b07 = m20 * m32 - m22 * m30;
    const b08 = m20 * m33 - m23 * m30;
    const b09 = m21 * m32 - m22 * m31;
    const b10 = m21 * m33 - m23 * m31;
    const b11 = m22 * m33 - m23 * m32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (det === 0) {
      identity4(out);
      return out;
    }
    det = 1 / det;

    out[0] = (m11 * b11 - m12 * b10 + m13 * b09) * det;
    out[1] = (-m01 * b11 + m02 * b10 - m03 * b09) * det;
    out[2] = (m31 * b05 - m32 * b04 + m33 * b03) * det;
    out[3] = (-m21 * b05 + m22 * b04 - m23 * b03) * det;
    out[4] = (-m10 * b11 + m12 * b08 - m13 * b07) * det;
    out[5] = (m00 * b11 - m02 * b08 + m03 * b07) * det;
    out[6] = (-m30 * b05 + m32 * b02 - m33 * b01) * det;
    out[7] = (m20 * b05 - m22 * b02 + m23 * b01) * det;
    out[8] = (m10 * b10 - m11 * b08 + m13 * b06) * det;
    out[9] = (-m00 * b10 + m01 * b08 - m03 * b06) * det;
    out[10] = (m30 * b04 - m31 * b02 + m33 * b00) * det;
    out[11] = (-m20 * b04 + m21 * b02 - m23 * b00) * det;
    out[12] = (-m10 * b09 + m11 * b07 - m12 * b06) * det;
    out[13] = (m00 * b09 - m01 * b07 + m02 * b06) * det;
    out[14] = (-m30 * b03 + m31 * b01 - m32 * b00) * det;
    out[15] = (m20 * b03 - m21 * b01 + m22 * b00) * det;
    return out;
  }

  /** @param {Float32Array} m @param {number[]} v4 */
  function mul4v4(m, v4) {
    const x = v4[0];
    const y = v4[1];
    const z = v4[2];
    const w = v4[3];
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12] * w,
      m[1] * x + m[5] * y + m[9] * z + m[13] * w,
      m[2] * x + m[6] * y + m[10] * z + m[14] * w,
      m[3] * x + m[7] * y + m[11] * z + m[15] * w,
    ];
  }

  /** @param {number[]} a @param {number[]} b */
  function sub3(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  /** @param {number[]} a @param {number[]} b */
  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  /** @param {number[]} a @param {number[]} b */
  function cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  /** @param {number[]} o @param {number[]} d @param {number[]} v0 @param {number[]} v1 @param {number[]} v2 */
  function rayTri(o, d, v0, v1, v2) {
    const EPS = 1e-7;
    const e1 = sub3(v1, v0);
    const e2 = sub3(v2, v0);
    const p = cross3(d, e2);
    const det = dot3(e1, p);
    if (Math.abs(det) < EPS) return null;
    const invDet = 1 / det;
    const tvec = sub3(o, v0);
    const u = dot3(tvec, p) * invDet;
    if (u < 0 || u > 1) return null;
    const q = cross3(tvec, e1);
    const v = dot3(d, q) * invDet;
    if (v < 0 || u + v > 1) return null;
    const t = dot3(e2, q) * invDet;
    return t > EPS ? t : null;
  }

  /** @param {Float32Array} m @param {number[]} p3 */
  function mulM4Point3(m, p3) {
    const v = mul4v4(m, [p3[0], p3[1], p3[2], 1]);
    return [v[0] / v[3], v[1] / v[3], v[2] / v[3]];
  }

  /** @param {Float32Array} m @param {Float32Array} out9 column-major 3x3 */
  function normalMat9FromModel4(m, out9) {
    out9[0] = m[0];
    out9[1] = m[1];
    out9[2] = m[2];
    out9[3] = m[4];
    out9[4] = m[5];
    out9[5] = m[6];
    out9[6] = m[8];
    out9[7] = m[9];
    out9[8] = m[10];
  }

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh) || 'shader error';
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  function program(vsSrc, fsSrc) {
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(p) || 'link error';
      gl.deleteProgram(p);
      throw new Error(msg);
    }
    return p;
  }

  /** Shared 2D value noise (floor + ceiling fragment shaders). */
  const GLSL_HASH_VNOISE = `
float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float vnoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`;

  /** Interior wall / art / ceiling lighting (same constants as `LIGHT_*_WALL_TEX`). */
  const GLSL_INTERIOR_WALL_SHADE = `
  vec3 n = normalize(vNw);
  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  float amb = ${LIGHT_INTERIOR_AMB_WALL_TEX};
  float axisFacing = ${LIGHT_SIDE_AXIS_X} * n.x * n.x + ${LIGHT_SIDE_AXIS_Y} * n.y * n.y + ${LIGHT_SIDE_AXIS_Z} * n.z * n.z;
  float shade = amb + ${LIGHT_OUTER_DIFFUSE_WALL_TEX} * h0 * h0 + ${LIGHT_INNER_DIFFUSE_WALL_TEX} * h1 * h1 + axisFacing;`;

  /** Floor-specific ambient + diffuse scalars. */
  const GLSL_INTERIOR_FLOOR_SHADE = `
  vec3 n = normalize(vNw);
  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  float axisFacing = ${LIGHT_SIDE_AXIS_X} * n.x * n.x + ${LIGHT_SIDE_AXIS_Y} * n.y * n.y + ${LIGHT_SIDE_AXIS_Z} * n.z * n.z;
  float shade = ${LIGHT_INTERIOR_AMB_FLOOR} + ${LIGHT_OUTER_DIFFUSE_FLOOR} * h0 * h0 + ${LIGHT_INNER_DIFFUSE_FLOOR} * h1 * h1 + axisFacing;`;

  const vsSolid = `
attribute vec3 aPos;
attribute vec3 aNorm;
uniform mat4 uMVP;
uniform mat3 uN;
varying vec3 vNw;
void main(){
  vNw = uN * aNorm;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

  const fsSolid = `
precision mediump float;
varying vec3 vNw;
uniform vec3 uBaseColor;
uniform vec3 uL0;
uniform vec3 uL1;
void main(){
  ${GLSL_INTERIOR_WALL_SHADE}
  gl_FragColor = vec4(uBaseColor * shade, 1.0);
}`;

  const vsTex = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uMVP;
uniform mat3 uN;
varying vec2 vUv;
varying vec3 vNw;
void main(){
  vUv = aUv;
  vNw = uN * aNorm;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

  const fsTex = `
precision mediump float;
varying vec2 vUv;
varying vec3 vNw;
uniform sampler2D uTex;
uniform vec3 uL0;
uniform vec3 uL1;
void main(){
  vec4 t = texture2D(uTex, vUv);
  ${GLSL_INTERIOR_WALL_SHADE}
  gl_FragColor = vec4(t.rgb * shade, t.a);
}`;

  const vsHull = `
attribute vec3 aPos;
attribute vec3 aNorm;
uniform mat4 uMVP;
uniform mat3 uN;
varying vec3 vNw;
void main(){
  vNw = uN * aNorm;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

  const fsHull = `
precision mediump float;
varying vec3 vNw;
uniform vec3 uHullRgb;
uniform vec3 uL0;
uniform vec3 uL1;
void main(){
  vec3 n = normalize(vNw);
  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};
  vec3 tint = uHullRgb;
  tint += vec3(${HULL_AXIS_TINT_X_R}, ${HULL_AXIS_TINT_X_G}, ${HULL_AXIS_TINT_X_B}) * n.x;
  tint += vec3(${HULL_AXIS_TINT_Y_R}, ${HULL_AXIS_TINT_Y_G}, ${HULL_AXIS_TINT_Y_B}) * n.y;
  tint += vec3(${HULL_AXIS_TINT_Z_R}, ${HULL_AXIS_TINT_Z_G}, ${HULL_AXIS_TINT_Z_B}) * n.z;
  float shade = ${HULL_AMB} + ${HULL_OUTER_DIFFUSE} * h0 * h0 + ${HULL_INNER_DIFFUSE} * h1 * h1;
  vec3 rgb = tint * shade * vec3(${HULL_LIGHT_WARM_R}, ${HULL_LIGHT_WARM_G}, ${HULL_LIGHT_WARM_B});
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}`;

  const vsFloor = `
attribute vec3 aPos;
attribute vec3 aNorm;
uniform mat4 uMVP;
uniform mat3 uN;
varying vec3 vNw;
varying vec2 vXZ;
void main(){
  vXZ = aPos.xz;
  vNw = uN * aNorm;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

  const fsFloor = `
precision mediump float;
varying vec3 vNw;
varying vec2 vXZ;
uniform vec3 uL0;
uniform vec3 uL1;
${GLSL_HASH_VNOISE}
float grit(vec2 p){
  float v = 0.0;
  v += 0.52 * vnoise(p * 3.2);
  v += 0.28 * vnoise(p * 11.0);
  v += 0.13 * vnoise(p * 37.0);
  v += 0.07 * vnoise(p * 113.0);
  return v;
}
void main(){
  vec2 p = vXZ * 3.8;
  float g = grit(p);
  vec3 base = mix(vec3(0.34, 0.34, 0.35), vec3(0.52, 0.52, 0.53), g);
  base *= mix(0.92, 1.06, vnoise(p * 61.0));
  ${GLSL_INTERIOR_FLOOR_SHADE}
  gl_FragColor = vec4(base * shade, 1.0);
}`;

  const vsCeiling = `
attribute vec3 aPos;
attribute vec3 aNorm;
uniform mat4 uMVP;
uniform mat3 uN;
varying vec3 vNw;
varying vec2 vXZ;
void main(){
  vXZ = aPos.xz;
  vNw = uN * aNorm;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

  const fsCeiling = `
precision mediump float;
varying vec3 vNw;
varying vec2 vXZ;
uniform vec3 uBaseColor;
uniform vec3 uL0;
uniform vec3 uL1;
${GLSL_HASH_VNOISE}
float ceilGrain(vec2 p){
  float v = 0.62 * vnoise(p * 2.8);
  v += 0.28 * vnoise(p * 13.0);
  v += 0.10 * vnoise(p * 47.0);
  return v;
}
float fixtureDisk(vec2 p, vec2 ctr, float rad){
  float d = length(p - ctr);
  float inside = 1.0 - smoothstep(rad * 0.98, rad * 1.14, d);
  float rim = smoothstep(rad * 0.56, rad * 0.8, d) * (1.0 - smoothstep(rad * 0.8, rad * 1.05, d));
  float core = 1.0 - smoothstep(0.0, rad * 0.55, d);
  return inside * (core * ${CEILING_FIXTURE_CORE_BRIGHTEN} - rim * ${CEILING_FIXTURE_RIM_DARKEN});
}
void main(){
  vec2 p = vXZ * ${CEILING_NOISE_SCALE};
  float grain = ceilGrain(p);
  vec3 base = uBaseColor * mix(${1.0 - CEILING_TEX_MIX}, ${1.0 + CEILING_TEX_MIX}, grain);
  ${GLSL_INTERIOR_WALL_SHADE}
  vec2 c0 = vec2(${-ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${-ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});
  vec2 c1 = vec2(${ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${-ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});
  vec2 c2 = vec2(${-ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});
  vec2 c3 = vec2(${ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});
  float fix =
    fixtureDisk(vXZ, c0, ${CEILING_FIXTURE_RADIUS}) +
    fixtureDisk(vXZ, c1, ${CEILING_FIXTURE_RADIUS}) +
    fixtureDisk(vXZ, c2, ${CEILING_FIXTURE_RADIUS}) +
    fixtureDisk(vXZ, c3, ${CEILING_FIXTURE_RADIUS});
  vec3 rgb = base * shade + vec3(fix);
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}`;

  const progSolid = program(vsSolid, fsSolid);
  const progHull = program(vsHull, fsHull);
  const progFloor = program(vsFloor, fsFloor);
  const progCeiling = program(vsCeiling, fsCeiling);
  const progTex = program(vsTex, fsTex);
  const hullU = {
    prog: progHull,
    aPos: gl.getAttribLocation(progHull, 'aPos'),
    aNorm: gl.getAttribLocation(progHull, 'aNorm'),
    uMVP: gl.getUniformLocation(progHull, 'uMVP'),
    uN: gl.getUniformLocation(progHull, 'uN'),
    uHullRgb: gl.getUniformLocation(progHull, 'uHullRgb'),
    uL0: gl.getUniformLocation(progHull, 'uL0'),
    uL1: gl.getUniformLocation(progHull, 'uL1'),
  };
  const solid = {
    prog: progSolid,
    aPos: gl.getAttribLocation(progSolid, 'aPos'),
    aNorm: gl.getAttribLocation(progSolid, 'aNorm'),
    uMVP: gl.getUniformLocation(progSolid, 'uMVP'),
    uN: gl.getUniformLocation(progSolid, 'uN'),
    uBaseColor: gl.getUniformLocation(progSolid, 'uBaseColor'),
    uL0: gl.getUniformLocation(progSolid, 'uL0'),
    uL1: gl.getUniformLocation(progSolid, 'uL1'),
  };
  const floorU = {
    prog: progFloor,
    aPos: gl.getAttribLocation(progFloor, 'aPos'),
    aNorm: gl.getAttribLocation(progFloor, 'aNorm'),
    uMVP: gl.getUniformLocation(progFloor, 'uMVP'),
    uN: gl.getUniformLocation(progFloor, 'uN'),
    uL0: gl.getUniformLocation(progFloor, 'uL0'),
    uL1: gl.getUniformLocation(progFloor, 'uL1'),
  };
  const ceilingU = {
    prog: progCeiling,
    aPos: gl.getAttribLocation(progCeiling, 'aPos'),
    aNorm: gl.getAttribLocation(progCeiling, 'aNorm'),
    uMVP: gl.getUniformLocation(progCeiling, 'uMVP'),
    uN: gl.getUniformLocation(progCeiling, 'uN'),
    uBaseColor: gl.getUniformLocation(progCeiling, 'uBaseColor'),
    uL0: gl.getUniformLocation(progCeiling, 'uL0'),
    uL1: gl.getUniformLocation(progCeiling, 'uL1'),
  };
  const texP = {
    prog: progTex,
    aPos: gl.getAttribLocation(progTex, 'aPos'),
    aNorm: gl.getAttribLocation(progTex, 'aNorm'),
    aUv: gl.getAttribLocation(progTex, 'aUv'),
    uMVP: gl.getUniformLocation(progTex, 'uMVP'),
    uN: gl.getUniformLocation(progTex, 'uN'),
    uTex: gl.getUniformLocation(progTex, 'uTex'),
    uL0: gl.getUniformLocation(progTex, 'uL0'),
    uL1: gl.getUniformLocation(progTex, 'uL1'),
  };

  /** Push two triangles; each vertex: px,py,pz,nx,ny,nz */
  function pushQuadPN(arr, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) {
    const pushV = (x, y, z) => {
      arr.push(x, y, z, nx, ny, nz);
    };
    pushV(ax, ay, az);
    pushV(bx, by, bz);
    pushV(cx, cy, cz);
    pushV(ax, ay, az);
    pushV(cx, cy, cz);
    pushV(dx, dy, dz);
  }

  /** Slightly larger closed box; seen from outside when camera wraps the room (depth in front of inner cavity). */
  function buildOuterHull(rx, ry, rz) {
    const scale = OUTER_HULL_SCALE;
    const ox = rx * scale;
    const oy = ry * scale;
    const oz = rz * scale;
    const pos = [];
    pushQuadPN(pos, -ox, -oy, -oz, ox, -oy, -oz, ox, oy, -oz, -ox, oy, -oz, 0, 0, -1);
    pushQuadPN(pos, -ox, -oy, oz, ox, -oy, oz, ox, oy, oz, -ox, oy, oz, 0, 0, 1);
    pushQuadPN(pos, -ox, -oy, -oz, -ox, -oy, oz, -ox, oy, oz, -ox, oy, -oz, -1, 0, 0);
    pushQuadPN(pos, ox, -oy, oz, ox, -oy, -oz, ox, oy, -oz, ox, oy, oz, 1, 0, 0);
    pushQuadPN(pos, -ox, -oy, oz, ox, -oy, oz, ox, -oy, -oz, -ox, -oy, -oz, 0, -1, 0);
    pushQuadPN(pos, -ox, oy, -oz, ox, oy, -oz, ox, oy, oz, -ox, oy, oz, 0, 1, 0);
    return new Float32Array(pos);
  }

  /** Four vertical walls only; ceiling is separate (`buildCeiling` + `fsCeiling`). */
  function buildWalls(rx, ry, rz) {
    const pos = [];
    const eps = 0.002;
    pushQuadPN(pos, -rx, -ry, -rz + eps, rx, -ry, -rz + eps, rx, ry, -rz + eps, -rx, ry, -rz + eps, 0, 0, 1);
    pushQuadPN(pos, rx, -ry, rz - eps, -rx, -ry, rz - eps, -rx, ry, rz - eps, rx, ry, rz - eps, 0, 0, -1);
    pushQuadPN(pos, -rx + eps, -ry, rz, -rx + eps, -ry, -rz, -rx + eps, ry, -rz, -rx + eps, ry, rz, 1, 0, 0);
    pushQuadPN(pos, rx - eps, -ry, -rz, rx - eps, -ry, rz, rx - eps, ry, rz, rx - eps, ry, -rz, -1, 0, 0);
    return new Float32Array(pos);
  }

  function buildCeiling(rx, ry, rz) {
    const pos = [];
    const eps = 0.002;
    pushQuadPN(pos, -rx, ry - eps, -rz, rx, ry - eps, -rz, rx, ry - eps, rz, -rx, ry - eps, rz, 0, -1, 0);
    return new Float32Array(pos);
  }

  function buildFloor(rx, ry, rz) {
    const pos = [];
    const eps = 0.002;
    pushQuadPN(pos, -rx, -ry + eps, rz, rx, -ry + eps, rz, rx, -ry + eps, -rz, -rx, -ry + eps, -rz, 0, 1, 0);
    return new Float32Array(pos);
  }

  /** @returns {{ corners: number[][], uvs: Float32Array, normal: number[] }} */
  function artQuadRoomSpace(wall, u, v, uh, vh, rx, ry, rz) {
    const eps = 0.02;
    const hx = uh * 2 * rx;
    const hz = uh * 2 * rz;
    const hy = vh * 2 * ry;

    function cornersFrom(cx, cy, cz, uAxis, vAxis) {
      const cu = [
        [cx - uAxis[0] - vAxis[0], cy - uAxis[1] - vAxis[1], cz - uAxis[2] - vAxis[2]],
        [cx + uAxis[0] - vAxis[0], cy + uAxis[1] - vAxis[1], cz + uAxis[2] - vAxis[2]],
        [cx + uAxis[0] + vAxis[0], cy + uAxis[1] + vAxis[1], cz + uAxis[2] + vAxis[2]],
        [cx - uAxis[0] + vAxis[0], cy - uAxis[1] + vAxis[1], cz - uAxis[2] + vAxis[2]],
      ];
      return cu;
    }

    if (wall === 'north') {
      const cx = -rx + u * (2 * rx);
      const cy = -ry + v * (2 * ry);
      const cz = -rz + eps;
      return {
        corners: cornersFrom(cx, cy, cz, [hx, 0, 0], [0, hy, 0]),
        uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        normal: [0, 0, 1],
      };
    }
    if (wall === 'south') {
      const cx = -rx + u * (2 * rx);
      const cy = -ry + v * (2 * ry);
      const cz = rz - eps;
      return {
        corners: cornersFrom(cx, cy, cz, [hx, 0, 0], [0, hy, 0]),
        uvs: new Float32Array([1, 0, 0, 0, 0, 1, 1, 1]),
        normal: [0, 0, -1],
      };
    }
    if (wall === 'west') {
      const cz = -rz + u * (2 * rz);
      const cy = -ry + v * (2 * ry);
      const cx = -rx + eps;
      return {
        corners: cornersFrom(cx, cy, cz, [0, 0, hz], [0, hy, 0]),
        uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        normal: [1, 0, 0],
      };
    }
    if (wall === 'east') {
      const cz = -rz + u * (2 * rz);
      const cy = -ry + v * (2 * ry);
      const cx = rx - eps;
      return {
        corners: cornersFrom(cx, cy, cz, [0, 0, hz], [0, hy, 0]),
        uvs: new Float32Array([1, 0, 0, 0, 0, 1, 1, 1]),
        normal: [-1, 0, 0],
      };
    }
    return { corners: [], uvs: new Float32Array(8), normal: [0, 1, 0] };
  }

  /** One textured quad: pos + norm + uv interleaved (stride 32), two triangles. */
  function bufferUploadArtQuad(corners, uvs, nx, ny, nz) {
    const posInterleaved = new Float32Array(48);
    let ii = 0;
    const uvFor = (ci) => [uvs[ci * 2], uvs[ci * 2 + 1]];
    const triIdx = [
      [0, 1, 2],
      [0, 2, 3],
    ];
    for (const [i0, i1, i2] of triIdx) {
      for (const idx of [i0, i1, i2]) {
        const cr = corners[idx];
        const uv = uvFor(idx);
        posInterleaved[ii++] = cr[0];
        posInterleaved[ii++] = cr[1];
        posInterleaved[ii++] = cr[2];
        posInterleaved[ii++] = nx;
        posInterleaved[ii++] = ny;
        posInterleaved[ii++] = nz;
        posInterleaved[ii++] = uv[0];
        posInterleaved[ii++] = uv[1];
      }
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, posInterleaved, gl.STATIC_DRAW);
    return buf;
  }

  function loadTexture(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.bindTexture(gl.TEXTURE_2D, null);
        resolve(tex);
      };
      img.onerror = () => reject(new Error('texture ' + url));
      img.src = url;
    });
  }

  const rx = CFG.room.halfRx;
  const ry = CFG.room.halfRy;
  const rz = CFG.room.halfRz;
  const m = Math.max(rx, ry, rz);

  const wallGeom = buildWalls(rx, ry, rz);
  const wallBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, wallBuf);
  gl.bufferData(gl.ARRAY_BUFFER, wallGeom, gl.STATIC_DRAW);

  const ceilingGeom = buildCeiling(rx, ry, rz);
  const ceilingBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ceilingBuf);
  gl.bufferData(gl.ARRAY_BUFFER, ceilingGeom, gl.STATIC_DRAW);

  const floorGeom = buildFloor(rx, ry, rz);
  const floorBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
  gl.bufferData(gl.ARRAY_BUFFER, floorGeom, gl.STATIC_DRAW);

  const hullGeom = buildOuterHull(rx, ry, rz);
  const hullBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, hullBuf);
  gl.bufferData(gl.ARRAY_BUFFER, hullGeom, gl.STATIC_DRAW);

  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const model = new Float32Array(16);
  const vp = new Float32Array(16);
  const mvp = new Float32Array(16);
  const invPV = new Float32Array(16);
  const norm9 = new Float32Array(9);

  const baseX = m * 2.15;
  const baseY = m * 1.35;
  const baseZ = m * 2.55;
  let camRadius = Math.hypot(baseX, baseY, baseZ);
  let camYaw = Math.atan2(baseX, baseZ);
  let camPitch = Math.asin(Math.max(-1, Math.min(1, baseY / camRadius)));
  const pitchLim = Math.PI / 2 - 0.12;
  const orbitSens = 0.0048;
  let dragging = false;
  let dragPid = 0;
  let lastPx = 0;
  let lastPy = 0;

  function camRadiusMinAbs() {
    return Math.max(m * CAM_RADIUS_MIN_ABS_FRAC_OF_M, CAM_RADIUS_MIN_ABS_FLOOR);
  }

  function camRadiusMaxAbs() {
    return m * CAM_RADIUS_MAX_FRAC_OF_M;
  }

  /** @returns {number[]} Signed radius: negative = eye past origin along same yaw/pitch (through room). */
  function eyeFromOrbit() {
    const cp = Math.cos(camPitch);
    const x = camRadius * cp * Math.sin(camYaw);
    const y = camRadius * Math.sin(camPitch);
    const z = camRadius * cp * Math.cos(camYaw);
    return [x, y, z];
  }

  /** written each frame + used by pick */
  let eyeNow = eyeFromOrbit();

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragPid = e.pointerId;
    lastPx = e.clientX;
    lastPy = e.clientY;
    syncCanvasNativeArtTitle('');
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging && e.pointerId === dragPid) {
      const dx = e.clientX - lastPx;
      const dy = e.clientY - lastPy;
      lastPx = e.clientX;
      lastPy = e.clientY;
      const yawDir = camRadius < 0 ? -1 : 1;
      camYaw -= dx * orbitSens * yawDir;
      camPitch -= dy * orbitSens;
      camPitch = Math.max(-pitchLim, Math.min(pitchLim, camPitch));
      canvas.style.cursor = 'grabbing';
      return;
    }
    updateHoverCursor(e.clientX, e.clientY);
  });

  function endDrag(e) {
    if (e.pointerId !== dragPid) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(dragPid);
    } catch (_) {
      /* ignore */
    }
    updateHoverCursor(lastPx, lastPy);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const step = Math.sign(e.deltaY) * 0.085;
      const factor = 1 + step;
      let next = camRadius * factor;
      const minMag = camRadiusMinAbs();
      const maxMag = camRadiusMaxAbs();

      if (camRadius > 0 && next < minMag) {
        next = -minMag;
      } else if (camRadius < 0 && next > -minMag) {
        next = minMag;
      }

      if (Math.abs(next) > maxMag) next = Math.sign(next) * maxMag;
      camRadius = next;
    },
    { passive: false },
  );

  /** @type {{ cornersRoom: number[][], link: string, tooltip: string, tex: WebGLTexture|null, buf: WebGLBuffer|null }[]} */
  const arts = [];

  for (const a of CFG.artworks) {
    const { corners, uvs, normal } = artQuadRoomSpace(
      a.wall,
      a.u_center,
      a.v_center,
      a.u_half,
      a.v_half,
      rx,
      ry,
      rz,
    );
    const nx = normal[0];
    const ny = normal[1];
    const nz = normal[2];
    const buf = bufferUploadArtQuad(corners, uvs, nx, ny, nz);
    arts.push({
      cornersRoom: corners,
      link: a.link_url,
      tooltip: whisperForArtwork(a.id, arts.length),
      tex: null,
      buf,
    });
  }

  Promise.all(CFG.artworks.map((a, i) => loadTexture(a.image_url).then((tex) => {
    arts[i].tex = tex;
  })))
    .catch((e) => {
      console.error(e);
      document.body.insertAdjacentHTML('beforeend', '<p style="color:#f90;font-family:sans-serif;padding:1rem">Some textures failed (offline/CORS). Room still runs.</p>');
    })
    .finally(() => {
      requestAnimationFrame(loop);
    });

  let angle = 0;
  let last = performance.now();

  canvas.addEventListener('click', (ev) => {
    const hit = pick(ev.clientX, ev.clientY);
    if (hit && hit.link) window.open(hit.link, '_blank', 'noopener,noreferrer');
  });

  canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = 'grab';
    syncCanvasNativeArtTitle('');
  });

  /** Inverse room spin: world → model axes (room is Ry(angle) at origin). */
  function worldEyeToRoomModel(wx, wy, wz, roomAngleRad) {
    const c = Math.cos(-roomAngleRad);
    const s = Math.sin(-roomAngleRad);
    return [c * wx - s * wz, wy, s * wx + c * wz];
  }

  /** Art links only work when the camera sits inside the inner box (not orbiting outside). */
  function isEyeInsideRoomInterior(wx, wy, wz, roomAngleRad, hrx, hry, hrz) {
    const m = 0.06;
    const [mx, my, mz] = worldEyeToRoomModel(wx, wy, wz, roomAngleRad);
    return Math.abs(mx) <= hrx - m && Math.abs(my) <= hry - m && Math.abs(mz) <= hrz - m;
  }

  function syncCameraAndRoomMatrices() {
    syncCanvasResolution();
    const aspect = canvas.height > 0 ? canvas.width / canvas.height : 1;
    perspective4(proj, CFG.cameraFovDeg, aspect, 0.08, 160);
    eyeNow = eyeFromOrbit();
    lookAt4(view, eyeNow[0], eyeNow[1], eyeNow[2], 0, 0, 0, 0, 1, 0);
    rotateY4(model, angle);
    mul4(vp, proj, view);
    mul4(mvp, vp, model);
    invert4(invPV, vp);
  }

  /** World-space ray direction through pixel (camera at `eyeNow`). Caller must have called `syncCameraAndRoomMatrices`. */
  function rayDirFromPixel(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndy = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const pFar = mul4v4(invPV, [ndx, ndy, 1, 1]);
    const farW = [pFar[0] / pFar[3], pFar[1] / pFar[3], pFar[2] / pFar[3]];
    return norm3(sub3(farW, eyeNow));
  }

  /** @param {number[]} origin @param {number[]} dir */
  function rayPickArtworks(origin, dir) {
    let best = Infinity;
    /** @type {{ link: string, tooltip: string } | null} */
    let hit = null;
    for (const a of arts) {
      const v0w = mulM4Point3(model, a.cornersRoom[0]);
      const v1w = mulM4Point3(model, a.cornersRoom[1]);
      const v2w = mulM4Point3(model, a.cornersRoom[2]);
      const v3w = mulM4Point3(model, a.cornersRoom[3]);
      const t1 = rayTri(origin, dir, v0w, v1w, v2w);
      const t2 = rayTri(origin, dir, v0w, v2w, v3w);
      const t = Math.min(t1 == null ? Infinity : t1, t2 == null ? Infinity : t2);
      if (t < best) {
        best = t;
        hit = { link: a.link, tooltip: a.tooltip };
      }
    }
    return best < Infinity ? hit : null;
  }

  function pick(clientX, clientY) {
    syncCameraAndRoomMatrices();
    if (!isEyeInsideRoomInterior(eyeNow[0], eyeNow[1], eyeNow[2], angle, rx, ry, rz)) return null;
    const dir = rayDirFromPixel(clientX, clientY);
    return rayPickArtworks(eyeNow, dir);
  }

  function updateHoverCursor(clientX, clientY) {
    syncCameraAndRoomMatrices();
    if (!isEyeInsideRoomInterior(eyeNow[0], eyeNow[1], eyeNow[2], angle, rx, ry, rz)) {
      canvas.style.cursor = 'grab';
      syncCanvasNativeArtTitle('');
      return;
    }
    const dir = rayDirFromPixel(clientX, clientY);
    const hit = rayPickArtworks(eyeNow, dir);
    if (hit) {
      canvas.style.cursor = 'pointer';
      syncCanvasNativeArtTitle(hit.tooltip);
    } else {
      canvas.style.cursor = 'grab';
      syncCanvasNativeArtTitle('');
    }
  }

  /** @param {{ uMVP: WebGLUniformLocation | null, uN: WebGLUniformLocation | null, uL0: WebGLUniformLocation | null, uL1: WebGLUniformLocation | null }} u */
  function bindMvpNormLights(u) {
    gl.uniformMatrix4fv(u.uMVP, false, mvp);
    gl.uniformMatrix3fv(u.uN, false, norm9);
    gl.uniform3fv(u.uL0, L0);
    gl.uniform3fv(u.uL1, L1);
  }

  /** Interleaved vec3 position + vec3 normal per vertex (stride 24). */
  function drawPosNormTriangles24(buf, aPosLoc, aNormLoc, vertexCount) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aNormLoc);
    gl.vertexAttribPointer(aNormLoc, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    angle += CFG.rotationSpeed * dt;

    syncCameraAndRoomMatrices();
    normalMat9FromModel4(model, norm9);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(progHull);
    bindMvpNormLights(hullU);
    gl.uniform3f(hullU.uHullRgb, HULL_RGB_R, HULL_RGB_G, HULL_RGB_B);
    drawPosNormTriangles24(hullBuf, hullU.aPos, hullU.aNorm, hullGeom.length / 6);

    gl.useProgram(progSolid);
    bindMvpNormLights(solid);
    gl.uniform3f(solid.uBaseColor, WALL_PAINT_R, WALL_PAINT_G, WALL_PAINT_B);
    drawPosNormTriangles24(wallBuf, solid.aPos, solid.aNorm, wallGeom.length / 6);

    gl.useProgram(progCeiling);
    bindMvpNormLights(ceilingU);
    gl.uniform3f(ceilingU.uBaseColor, WALL_PAINT_R, WALL_PAINT_G, WALL_PAINT_B);
    drawPosNormTriangles24(ceilingBuf, ceilingU.aPos, ceilingU.aNorm, ceilingGeom.length / 6);

    gl.useProgram(progFloor);
    bindMvpNormLights(floorU);
    drawPosNormTriangles24(floorBuf, floorU.aPos, floorU.aNorm, floorGeom.length / 6);

    const strideArt = 32;
    gl.useProgram(progTex);
    bindMvpNormLights(texP);
    for (const a of arts) {
      if (!a.tex) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, a.buf);
      gl.enableVertexAttribArray(texP.aPos);
      gl.vertexAttribPointer(texP.aPos, 3, gl.FLOAT, false, strideArt, 0);
      gl.enableVertexAttribArray(texP.aNorm);
      gl.vertexAttribPointer(texP.aNorm, 3, gl.FLOAT, false, strideArt, 12);
      gl.enableVertexAttribArray(texP.aUv);
      gl.vertexAttribPointer(texP.aUv, 2, gl.FLOAT, false, strideArt, 24);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.uniform1i(texP.uTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    requestAnimationFrame(loop);
  }
})();
