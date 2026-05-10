/* global WebGLRenderingContext */
(() => {
  'use strict';

  const el = document.getElementById('room-config');
  if (!el) return;

  /** From PHP / MySQL: image quads only (wall, URLs, placement). */
  /** @type {{ artworks: Array<{ id:number, wall:string, image_url:string, link_url:string,
   *     u_center:number, v_center:number, u_half:number, v_half:number, sort_order:number }> }} */
  const fromServer = JSON.parse(el.textContent);

  /**
   * =============================================================================
   * AUTO-ROTATION SPEED — only defined here (not in the database).
   * Units: radians per second. One full turn = 2π ≈ 6.283 rad.
   * Used in `loop()` as: `angle += CFG.rotationSpeed * dt`
   * Example: 0.0004 → ~4.4 hours per full rotation at steady timestep.
   * =============================================================================
   */
  const AUTO_ROTATION_RADIANS_PER_SECOND = 0.1;

  /** Room/camera tuning (not from DB). Canvas pixel size comes from the `<canvas>` attributes in `index.php`. */
  const SCENE = {
    room: { halfRx: 2.5, halfRy: 1.8, halfRz: 3 },
    rotationSpeed: AUTO_ROTATION_RADIANS_PER_SECOND,
    cameraFovDeg: 72,
  };

  const canvas = document.getElementById('c');
  const CFG = {
    ...SCENE,
    internalResolution: { w: canvas.width, h: canvas.height },
    artworks: fromServer.artworks,
  };

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) {
    document.body.innerHTML = '<p style="color:#f66;font-family:sans-serif;padding:1rem">WebGL unavailable.</p>';
    return;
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

  /** @param {number[]} v */
  function norm3(v) {
    const l = Math.hypot(v[0], v[1], v[2]);
    return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0];
  }

  const L0 = norm3([0.38, 0.82, 0.43]);
  /** Strong interior fill — biased upward like bounce / fixture light inside the box */
  const L1 = norm3([-0.22, 0.72, 0.66]);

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
  vec3 n = normalize(vNw);
  float amb = 0.22;
  float d0 = max(dot(n, uL0), 0.0);
  float d1 = max(dot(n, uL1), 0.0);
  float shade = amb + 0.36 * d0 + 1.05 * d1;
  shade = min(shade, 1.22);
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
  vec3 n = normalize(vNw);
  float amb = 0.22;
  float d0 = max(dot(n, uL0), 0.0);
  float d1 = max(dot(n, uL1), 0.0);
  float shade = amb + 0.36 * d0 + 1.05 * d1;
  shade = min(shade, 1.22);
  gl_FragColor = vec4(t.rgb * shade, t.a);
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
}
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
  vec3 n = normalize(vNw);
  float amb = 0.18;
  float d0 = max(dot(n, uL0), 0.0);
  float d1 = max(dot(n, uL1), 0.0);
  float shade = amb + 0.34 * d0 + 1.02 * d1;
  shade = min(shade, 1.20);
  gl_FragColor = vec4(base * shade, 1.0);
}`;

  const progSolid = program(vsSolid, fsSolid);
  const progFloor = program(vsFloor, fsFloor);
  const progTex = program(vsTex, fsTex);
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

  /** Walls + ceiling only (white). Floor is separate for concrete. */
  function buildWallsAndCeiling(rx, ry, rz) {
    const pos = [];
    const eps = 0.002;
    pushQuadPN(pos, -rx, -ry, -rz + eps, rx, -ry, -rz + eps, rx, ry, -rz + eps, -rx, ry, -rz + eps, 0, 0, 1);
    pushQuadPN(pos, rx, -ry, rz - eps, -rx, -ry, rz - eps, -rx, ry, rz - eps, rx, ry, rz - eps, 0, 0, -1);
    pushQuadPN(pos, -rx + eps, -ry, rz, -rx + eps, -ry, -rz, -rx + eps, ry, -rz, -rx + eps, ry, rz, 1, 0, 0);
    pushQuadPN(pos, rx - eps, -ry, -rz, rx - eps, -ry, rz, rx - eps, ry, rz, rx - eps, ry, -rz, -1, 0, 0);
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

  const wallGeom = buildWallsAndCeiling(rx, ry, rz);
  const wallBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, wallBuf);
  gl.bufferData(gl.ARRAY_BUFFER, wallGeom, gl.STATIC_DRAW);

  const floorGeom = buildFloor(rx, ry, rz);
  const floorBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
  gl.bufferData(gl.ARRAY_BUFFER, floorGeom, gl.STATIC_DRAW);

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

  /** @returns {number[]} */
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
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragPid) return;
    const dx = e.clientX - lastPx;
    const dy = e.clientY - lastPy;
    lastPx = e.clientX;
    lastPy = e.clientY;
    camYaw -= dx * orbitSens;
    camPitch -= dy * orbitSens;
    camPitch = Math.max(-pitchLim, Math.min(pitchLim, camPitch));
  });

  function endDrag(e) {
    if (e.pointerId !== dragPid) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(dragPid);
    } catch (_) {
      /* ignore */
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const step = Math.sign(e.deltaY) * 0.085;
      camRadius *= 1 + step;
      const camRadiusMin = Math.max(m * 0.006, 0.03);
      camRadius = Math.max(camRadiusMin, Math.min(m * 22, camRadius));
    },
    { passive: false },
  );

  /** @type {{ cornersRoom: number[][], link: string, tex: WebGLTexture|null, buf: WebGLBuffer|null }[]} */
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
    arts.push({
      cornersRoom: corners,
      link: a.link_url,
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

  function syncCameraAndRoomMatrices() {
    const aspect = canvas.width / canvas.height;
    perspective4(proj, CFG.cameraFovDeg, aspect, 0.08, 160);
    eyeNow = eyeFromOrbit();
    lookAt4(view, eyeNow[0], eyeNow[1], eyeNow[2], 0, 0, 0, 0, 1, 0);
    rotateY4(model, angle);
    mul4(vp, proj, view);
    mul4(mvp, vp, model);
    invert4(invPV, vp);
  }

  function pick(clientX, clientY) {
    syncCameraAndRoomMatrices();
    const rect = canvas.getBoundingClientRect();
    const ndx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndy = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const pFar = mul4v4(invPV, [ndx, ndy, 1, 1]);
    const farW = [pFar[0] / pFar[3], pFar[1] / pFar[3], pFar[2] / pFar[3]];
    const origin = eyeNow;
    const dir = norm3(sub3(farW, origin));

    let best = Infinity;
    /** @type {{ link: string } | null} */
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
        hit = { link: a.link };
      }
    }
    return best < Infinity ? hit : null;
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

    const strideRoom = 24;
    gl.useProgram(progSolid);
    gl.uniformMatrix4fv(solid.uMVP, false, mvp);
    gl.uniformMatrix3fv(solid.uN, false, norm9);
    gl.uniform3fv(solid.uL0, L0);
    gl.uniform3fv(solid.uL1, L1);
    gl.uniform3f(solid.uBaseColor, 0.97, 0.97, 0.96);
    gl.bindBuffer(gl.ARRAY_BUFFER, wallBuf);
    gl.enableVertexAttribArray(solid.aPos);
    gl.vertexAttribPointer(solid.aPos, 3, gl.FLOAT, false, strideRoom, 0);
    gl.enableVertexAttribArray(solid.aNorm);
    gl.vertexAttribPointer(solid.aNorm, 3, gl.FLOAT, false, strideRoom, 12);
    gl.drawArrays(gl.TRIANGLES, 0, wallGeom.length / 6);

    gl.useProgram(progFloor);
    gl.uniformMatrix4fv(floorU.uMVP, false, mvp);
    gl.uniformMatrix3fv(floorU.uN, false, norm9);
    gl.uniform3fv(floorU.uL0, L0);
    gl.uniform3fv(floorU.uL1, L1);
    gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
    gl.enableVertexAttribArray(floorU.aPos);
    gl.vertexAttribPointer(floorU.aPos, 3, gl.FLOAT, false, strideRoom, 0);
    gl.enableVertexAttribArray(floorU.aNorm);
    gl.vertexAttribPointer(floorU.aNorm, 3, gl.FLOAT, false, strideRoom, 12);
    gl.drawArrays(gl.TRIANGLES, 0, floorGeom.length / 6);

    const strideArt = 32;
    gl.useProgram(progTex);
    gl.uniformMatrix4fv(texP.uMVP, false, mvp);
    gl.uniformMatrix3fv(texP.uN, false, norm9);
    gl.uniform3fv(texP.uL0, L0);
    gl.uniform3fv(texP.uL1, L1);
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
