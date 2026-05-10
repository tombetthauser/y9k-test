(() => {
    "use strict";
    const AUTO_ROTATION_RADIANS_PER_SECOND = .02;
    const ROOM_REF_HALF_RX = 4.25;
    const ROOM_HALF_RY = 3.08;
    const ROOM_REF_HALF_RZ = 5.1;
    const ROOM_WIDTH_MULTIPLIER = 2;
    const ROOM_DEPTH_MULTIPLIER = 2;
    const ROOM_HALF_RX = ROOM_REF_HALF_RX * ROOM_WIDTH_MULTIPLIER;
    const ROOM_HALF_RZ = ROOM_REF_HALF_RZ * ROOM_DEPTH_MULTIPLIER;
    const ART_QUAD_REF_HALF_RX = ROOM_REF_HALF_RX;
    const ART_QUAD_REF_HALF_RY = ROOM_HALF_RY;
    const ART_QUAD_REF_HALF_RZ = ROOM_REF_HALF_RZ;
    const CAMERA_FOV_DEG = 72;
    const OUTER_HULL_SCALE = 1.056;
    const CAM_RADIUS_MIN_ABS_FRAC_OF_M = .006;
    const CAM_RADIUS_MIN_ABS_FLOOR = .03;
    const CAM_RADIUS_MAX_FRAC_OF_M = 22;
    const CANVAS_MAX_DEVICE_PIXEL_RATIO = 2;
    const CANVAS_INTERNAL_RENDER_SCALE = 1;
    const CANVAS_INTERNAL_MAX_EDGE_PIXELS = 480;
    const LIGHT_OUTER_DIR_X = .38;
    const LIGHT_OUTER_DIR_Y = .82;
    const LIGHT_OUTER_DIR_Z = .43;
    const LIGHT_INNER_DIR_X = -.22;
    const LIGHT_INNER_DIR_Y = .72;
    const LIGHT_INNER_DIR_Z = .86;
    const LIGHT_HALF_LAMBERT_MUL = .5;
    const LIGHT_HALF_LAMBERT_ADD = .5;
    const LIGHT_INTERIOR_AMB_WALL_TEX = .64;
    const LIGHT_OUTER_DIFFUSE_WALL_TEX = .072;
    const LIGHT_INNER_DIFFUSE_WALL_TEX = .178;
    const LIGHT_INTERIOR_AMB_FLOOR = .58;
    const LIGHT_OUTER_DIFFUSE_FLOOR = .058;
    const LIGHT_INNER_DIFFUSE_FLOOR = .162;
    const LIGHT_SIDE_AXIS_X = .038;
    const LIGHT_SIDE_AXIS_Y = .026;
    const LIGHT_SIDE_AXIS_Z = .034;
    const WALL_PAINT_R = .89;
    const WALL_PAINT_G = .9;
    const WALL_PAINT_B = .93;
    const ART_SHADOW_SURFACE_INSET = .004;
    const ART_FLOAT_OFF_WALL = .038;
    const ART_SHADOW_EXPAND = 1.06;
    const ART_SHADOW_V_OFFSET_FRAC = .03;
    const ART_SHADOW_ALPHA = .13;
    const ART_LIGHTBOX_ZOOM_STEP = .085;
    const ART_LIGHTBOX_ZOOM_MIN = .25;
    const ART_LIGHTBOX_ZOOM_MAX = 8;
    const ART_LIGHTBOX_BACKDROP_ALPHA = .38;
    const CEILING_NOISE_SCALE = 2.05;
    const CEILING_TEX_MIX = .038;
    const CEILING_FIXTURE_FRAC_X = .44;
    const CEILING_FIXTURE_FRAC_Z = .38;
    const CEILING_FIXTURE_RADIUS = .34;
    const CEILING_FIXTURE_RIM_DARKEN = .11;
    const CEILING_FIXTURE_CORE_BRIGHTEN = .065;
    const ART_WHISPERS = Object.freeze([ "the hinge remembers", "borrowed light", "not for opening", "a door elsewhere", "whispers in plaster", "the frame outlasts the view", "salt on the sill", "the corridor diverges", "twelve absent clocks", "glass that eats names", "the moth negotiates", "hollow applause", "ink without author", "the stair counts backward", "velvet jurisdiction", "rain scheduled internally", "the mirror filed late", "custodial astronomy", "beeswax parliament", "the ledger hums", "provisional sanctuary", "wax imprisons footsteps", "the attic votes present", "thin jurisprudence", "ornamental gravity", "the socket dreams voltage", "archived thunder", "false noon assembled", "the lintel withholds", "paper jurisdiction" ]);
    function whisperForArtwork(id, indexFallback) {
        const u = Number(id);
        const seed = Number.isFinite(u) && u > 0 ? u : indexFallback + 1;
        const h = Math.imul(seed, 1597334677) ^ Math.imul(indexFallback + 1, 3812015641);
        const i = (h >>> 0) % ART_WHISPERS.length;
        return ART_WHISPERS[i];
    }
    const HULL_RGB_R = .155;
    const HULL_RGB_G = .132;
    const HULL_RGB_B = .098;
    const HULL_AMB = .3;
    const HULL_OUTER_DIFFUSE = .46;
    const HULL_INNER_DIFFUSE = .17;
    const HULL_LIGHT_WARM_R = 1.05;
    const HULL_LIGHT_WARM_G = 1;
    const HULL_LIGHT_WARM_B = .86;
    const HULL_AXIS_TINT_X_R = .038;
    const HULL_AXIS_TINT_X_G = .014;
    const HULL_AXIS_TINT_X_B = -.022;
    const HULL_AXIS_TINT_Y_R = -.018;
    const HULL_AXIS_TINT_Y_G = .034;
    const HULL_AXIS_TINT_Y_B = .012;
    const HULL_AXIS_TINT_Z_R = -.028;
    const HULL_AXIS_TINT_Z_G = -.016;
    const HULL_AXIS_TINT_Z_B = .036;
    function norm3(v) {
        const l = Math.hypot(v[0], v[1], v[2]);
        return l > 1e-12 ? [ v[0] / l, v[1] / l, v[2] / l ] : [ 0, 0, 0 ];
    }
    const L0 = norm3([ LIGHT_OUTER_DIR_X, LIGHT_OUTER_DIR_Y, LIGHT_OUTER_DIR_Z ]);
    const L1 = norm3([ LIGHT_INNER_DIR_X, LIGHT_INNER_DIR_Y, LIGHT_INNER_DIR_Z ]);
    const el = document.getElementById("room-config");
    if (!el) return;
    const fromServer = JSON.parse(el.textContent);
    const canvas = document.getElementById("c");
    if (canvas) {
        canvas.style.imageRendering = "pixelated";
        canvas.style.setProperty("image-rendering", "crisp-edges");
    }
    const CFG = {
        room: {
            halfRx: ROOM_HALF_RX,
            halfRy: ROOM_HALF_RY,
            halfRz: ROOM_HALF_RZ
        },
        rotationSpeed: AUTO_ROTATION_RADIANS_PER_SECOND,
        cameraFovDeg: CAMERA_FOV_DEG,
        internalResolution: {
            w: canvas.width,
            h: canvas.height
        },
        artworks: fromServer.artworks,
        assetCacheToken: fromServer.assetCacheToken || ""
    };
    function syncCanvasResolution() {
        const cssW = canvas.clientWidth;
        const cssH = canvas.clientHeight;
        if (cssW < 1 || cssH < 1) return false;
        const dpr = Math.min(window.devicePixelRatio || 1, CANVAS_MAX_DEVICE_PIXEL_RATIO);
        const scale = Math.max(.125, Math.min(2, CANVAS_INTERNAL_RENDER_SCALE));
        let bw = Math.max(1, Math.floor(cssW * dpr * scale));
        let bh = Math.max(1, Math.floor(cssH * dpr * scale));
        const maxEdge = CANVAS_INTERNAL_MAX_EDGE_PIXELS;
        if (maxEdge > 0) {
            const longEdge = Math.max(bw, bh);
            if (longEdge > maxEdge) {
                const r = maxEdge / longEdge;
                bw = Math.max(1, Math.floor(bw * r));
                bh = Math.max(1, Math.floor(bh * r));
            }
        }
        if (canvas.width === bw && canvas.height === bh) return false;
        canvas.width = bw;
        canvas.height = bh;
        CFG.internalResolution.w = bw;
        CFG.internalResolution.h = bh;
        return true;
    }
    const gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false
    });
    if (!gl) {
        document.body.innerHTML = '<p style="color:#f66;font-family:sans-serif;padding:1rem">WebGL unavailable.</p>';
        return;
    }
    let canvasNativeArtTitle = "";
    function syncCanvasNativeArtTitle(text) {
        const next = text || "";
        if (next === canvasNativeArtTitle) return;
        canvasNativeArtTitle = next;
        if (next) canvas.title = next; else canvas.removeAttribute("title");
    }
    const artLightbox = document.createElement("div");
    artLightbox.id = "room-art-lightbox";
    artLightbox.setAttribute("role", "dialog");
    artLightbox.setAttribute("aria-modal", "true");
    artLightbox.style.cssText = [ "display:none", "position:fixed", "inset:0", "z-index:100", "flex-direction:column", "align-items:center", "justify-content:center", `background:rgba(10,10,12,${ART_LIGHTBOX_BACKDROP_ALPHA})`, "cursor:zoom-out", "padding:0", "box-sizing:border-box", "touch-action:none" ].join(";");
    const artLightboxImg = document.createElement("img");
    artLightboxImg.alt = "";
    artLightboxImg.draggable = false;
    artLightboxImg.decoding = "async";
    artLightboxImg.style.cssText = [ "max-width:100vw", "max-height:100vh", "width:auto", "height:auto", "object-fit:contain", "display:block", "transform-origin:center center", "pointer-events:auto", "cursor:grab", "user-select:none", "-webkit-user-select:none" ].join(";");
    let artLightboxOpen = false;
    let artLightboxZoom = 1;
    let artLightboxPanX = 0;
    let artLightboxPanY = 0;
    let artLightboxDragging = false;
    let artLightboxDragPid = 0;
    let artLightboxDragStartX = 0;
    let artLightboxDragStartY = 0;
    let artLightboxPanStartX = 0;
    let artLightboxPanStartY = 0;
    function applyArtLightboxTransform() {
        artLightboxImg.style.transform = `translate(${artLightboxPanX}px, ${artLightboxPanY}px) scale(${artLightboxZoom})`;
    }
    function resolveArtImageUrl(url) {
        try {
            return new URL(url, window.location.href).href;
        } catch (_) {
            return url;
        }
    }
    function artTextureFetchUrl(rawUrl) {
        const abs = resolveArtImageUrl(rawUrl);
        try {
            const u = new URL(abs);
            if (u.pathname.includes("/uploads/art/")) {
                u.searchParams.set("v", CFG.assetCacheToken || String(Date.now()));
                return u.href;
            }
        } catch (_) {}
        return abs;
    }
    function openArtLightbox(url) {
        artLightboxImg.src = artTextureFetchUrl(url);
        artLightboxZoom = 1;
        artLightboxPanX = 0;
        artLightboxPanY = 0;
        applyArtLightboxTransform();
        artLightbox.style.display = "flex";
        artLightboxOpen = true;
        document.body.style.overflow = "hidden";
        artLightboxImg.style.cursor = "grab";
    }
    function closeArtLightbox() {
        artLightbox.style.display = "none";
        artLightboxImg.removeAttribute("src");
        artLightboxOpen = false;
        artLightboxDragging = false;
        document.body.style.overflow = "";
        artLightboxPanX = 0;
        artLightboxPanY = 0;
        artLightboxZoom = 1;
    }
    artLightboxImg.addEventListener("pointerdown", e => {
        if (!artLightboxOpen || e.button !== 0) return;
        e.stopPropagation();
        artLightboxDragging = true;
        artLightboxDragPid = e.pointerId;
        artLightboxDragStartX = e.clientX;
        artLightboxDragStartY = e.clientY;
        artLightboxPanStartX = artLightboxPanX;
        artLightboxPanStartY = artLightboxPanY;
        try {
            artLightboxImg.setPointerCapture(e.pointerId);
        } catch (_) {}
        artLightboxImg.style.cursor = "grabbing";
    });
    artLightboxImg.addEventListener("pointermove", e => {
        if (!artLightboxDragging || e.pointerId !== artLightboxDragPid) return;
        artLightboxPanX = artLightboxPanStartX + (e.clientX - artLightboxDragStartX);
        artLightboxPanY = artLightboxPanStartY + (e.clientY - artLightboxDragStartY);
        applyArtLightboxTransform();
    });
    function endArtLightboxPointerDrag(e) {
        if (!artLightboxDragging || e.pointerId !== artLightboxDragPid) return;
        artLightboxDragging = false;
        try {
            artLightboxImg.releasePointerCapture(artLightboxDragPid);
        } catch (_) {}
        artLightboxImg.style.cursor = "grab";
    }
    artLightboxImg.addEventListener("pointerup", endArtLightboxPointerDrag);
    artLightboxImg.addEventListener("pointercancel", endArtLightboxPointerDrag);
    artLightbox.addEventListener("click", e => {
        if (e.target === artLightbox) closeArtLightbox();
    });
    artLightbox.addEventListener("wheel", e => {
        if (!artLightboxOpen) return;
        e.preventDefault();
        const step = Math.sign(e.deltaY) * ART_LIGHTBOX_ZOOM_STEP;
        const factor = 1 + step;
        let z = artLightboxZoom * factor;
        z = Math.max(ART_LIGHTBOX_ZOOM_MIN, Math.min(ART_LIGHTBOX_ZOOM_MAX, z));
        artLightboxZoom = z;
        applyArtLightboxTransform();
    }, {
        passive: false
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && artLightboxOpen) {
            e.preventDefault();
            closeArtLightbox();
        }
    });
    artLightbox.appendChild(artLightboxImg);
    document.body.appendChild(artLightbox);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    function identity4(out) {
        out.fill(0);
        out[0] = out[5] = out[10] = out[15] = 1;
        return out;
    }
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
    function perspective4(out, fovyDeg, aspect, near, far) {
        const f = 1 / Math.tan(fovyDeg * Math.PI / 180 / 2);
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
    function mul4v4(m, v4) {
        const x = v4[0];
        const y = v4[1];
        const z = v4[2];
        const w = v4[3];
        return [ m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w ];
    }
    function sub3(a, b) {
        return [ a[0] - b[0], a[1] - b[1], a[2] - b[2] ];
    }
    function dot3(a, b) {
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    }
    function cross3(a, b) {
        return [ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] ];
    }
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
    function mulM4Point3(m, p3) {
        const v = mul4v4(m, [ p3[0], p3[1], p3[2], 1 ]);
        return [ v[0] / v[3], v[1] / v[3], v[2] / v[3] ];
    }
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
            const msg = gl.getShaderInfoLog(sh) || "shader error";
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
            const msg = gl.getProgramInfoLog(p) || "link error";
            gl.deleteProgram(p);
            throw new Error(msg);
        }
        return p;
    }
    const GLSL_HASH_VNOISE = `\nfloat hash(vec2 p){\n  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);\n}\nfloat vnoise(vec2 p){\n  vec2 i = floor(p);\n  vec2 f = fract(p);\n  float a = hash(i);\n  float b = hash(i + vec2(1.0, 0.0));\n  float c = hash(i + vec2(0.0, 1.0));\n  float d = hash(i + vec2(1.0, 1.0));\n  vec2 u = f * f * (3.0 - 2.0 * f);\n  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);\n}`;
    const GLSL_INTERIOR_WALL_SHADE = `\n  vec3 n = normalize(vNw);\n  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  float amb = ${LIGHT_INTERIOR_AMB_WALL_TEX};\n  float axisFacing = ${LIGHT_SIDE_AXIS_X} * n.x * n.x + ${LIGHT_SIDE_AXIS_Y} * n.y * n.y + ${LIGHT_SIDE_AXIS_Z} * n.z * n.z;\n  float shade = amb + ${LIGHT_OUTER_DIFFUSE_WALL_TEX} * h0 * h0 + ${LIGHT_INNER_DIFFUSE_WALL_TEX} * h1 * h1 + axisFacing;`;
    const GLSL_INTERIOR_FLOOR_SHADE = `\n  vec3 n = normalize(vNw);\n  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  float axisFacing = ${LIGHT_SIDE_AXIS_X} * n.x * n.x + ${LIGHT_SIDE_AXIS_Y} * n.y * n.y + ${LIGHT_SIDE_AXIS_Z} * n.z * n.z;\n  float shade = ${LIGHT_INTERIOR_AMB_FLOOR} + ${LIGHT_OUTER_DIFFUSE_FLOOR} * h0 * h0 + ${LIGHT_INNER_DIFFUSE_FLOOR} * h1 * h1 + axisFacing;`;
    const vsSolid = `\nattribute vec3 aPos;\nattribute vec3 aNorm;\nuniform mat4 uMVP;\nuniform mat3 uN;\nvarying vec3 vNw;\nvoid main(){\n  vNw = uN * aNorm;\n  gl_Position = uMVP * vec4(aPos, 1.0);\n}`;
    const fsSolid = `\nprecision mediump float;\nvarying vec3 vNw;\nuniform vec3 uBaseColor;\nuniform vec3 uL0;\nuniform vec3 uL1;\nvoid main(){\n  ${GLSL_INTERIOR_WALL_SHADE}\n  gl_FragColor = vec4(uBaseColor * shade, 1.0);\n}`;
    const fsArtShadow = `\nprecision mediump float;\nvarying vec3 vNw;\nuniform vec3 uL0;\nuniform vec3 uL1;\nuniform float uShadowAlpha;\nvoid main(){\n  ${GLSL_INTERIOR_WALL_SHADE}\n  float a = uShadowAlpha * clamp(shade * 1.05, 0.45, 1.35);\n  gl_FragColor = vec4(0.0, 0.0, 0.0, a);\n}`;
    const vsTex = `\nattribute vec3 aPos;\nattribute vec3 aNorm;\nattribute vec2 aUv;\nuniform mat4 uMVP;\nuniform mat3 uN;\nvarying vec2 vUv;\nvarying vec3 vNw;\nvoid main(){\n  vUv = aUv;\n  vNw = uN * aNorm;\n  gl_Position = uMVP * vec4(aPos, 1.0);\n}`;
    const fsTex = `\nprecision mediump float;\nvarying vec2 vUv;\nvarying vec3 vNw;\nuniform sampler2D uTex;\nuniform vec3 uL0;\nuniform vec3 uL1;\nvoid main(){\n  vec4 t = texture2D(uTex, vUv);\n  ${GLSL_INTERIOR_WALL_SHADE}\n  gl_FragColor = vec4(t.rgb * shade, t.a);\n}`;
    const vsHull = `\nattribute vec3 aPos;\nattribute vec3 aNorm;\nuniform mat4 uMVP;\nuniform mat3 uN;\nvarying vec3 vNw;\nvoid main(){\n  vNw = uN * aNorm;\n  gl_Position = uMVP * vec4(aPos, 1.0);\n}`;
    const fsHull = `\nprecision mediump float;\nvarying vec3 vNw;\nuniform vec3 uHullRgb;\nuniform vec3 uL0;\nuniform vec3 uL1;\nvoid main(){\n  vec3 n = normalize(vNw);\n  float h0 = dot(n, uL0) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  float h1 = dot(n, uL1) * ${LIGHT_HALF_LAMBERT_MUL} + ${LIGHT_HALF_LAMBERT_ADD};\n  vec3 tint = uHullRgb;\n  tint += vec3(${HULL_AXIS_TINT_X_R}, ${HULL_AXIS_TINT_X_G}, ${HULL_AXIS_TINT_X_B}) * n.x;\n  tint += vec3(${HULL_AXIS_TINT_Y_R}, ${HULL_AXIS_TINT_Y_G}, ${HULL_AXIS_TINT_Y_B}) * n.y;\n  tint += vec3(${HULL_AXIS_TINT_Z_R}, ${HULL_AXIS_TINT_Z_G}, ${HULL_AXIS_TINT_Z_B}) * n.z;\n  float shade = ${HULL_AMB} + ${HULL_OUTER_DIFFUSE} * h0 * h0 + ${HULL_INNER_DIFFUSE} * h1 * h1;\n  vec3 rgb = tint * shade * vec3(${HULL_LIGHT_WARM_R}, ${HULL_LIGHT_WARM_G}, ${HULL_LIGHT_WARM_B});\n  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);\n}`;
    const vsFloor = `\nattribute vec3 aPos;\nattribute vec3 aNorm;\nuniform mat4 uMVP;\nuniform mat3 uN;\nvarying vec3 vNw;\nvarying vec2 vXZ;\nvoid main(){\n  vXZ = aPos.xz;\n  vNw = uN * aNorm;\n  gl_Position = uMVP * vec4(aPos, 1.0);\n}`;
    const fsFloor = `\nprecision mediump float;\nvarying vec3 vNw;\nvarying vec2 vXZ;\nuniform vec3 uL0;\nuniform vec3 uL1;\n${GLSL_HASH_VNOISE}\nfloat grit(vec2 p){\n  float v = 0.0;\n  v += 0.52 * vnoise(p * 3.2);\n  v += 0.28 * vnoise(p * 11.0);\n  v += 0.13 * vnoise(p * 37.0);\n  v += 0.07 * vnoise(p * 113.0);\n  return v;\n}\nvoid main(){\n  vec2 p = vXZ * 3.8;\n  float g = grit(p);\n  vec3 base = mix(vec3(0.34, 0.34, 0.35), vec3(0.52, 0.52, 0.53), g);\n  base *= mix(0.92, 1.06, vnoise(p * 61.0));\n  ${GLSL_INTERIOR_FLOOR_SHADE}\n  gl_FragColor = vec4(base * shade, 1.0);\n}`;
    const vsCeiling = `\nattribute vec3 aPos;\nattribute vec3 aNorm;\nuniform mat4 uMVP;\nuniform mat3 uN;\nvarying vec3 vNw;\nvarying vec2 vXZ;\nvoid main(){\n  vXZ = aPos.xz;\n  vNw = uN * aNorm;\n  gl_Position = uMVP * vec4(aPos, 1.0);\n}`;
    const fsCeiling = `\nprecision mediump float;\nvarying vec3 vNw;\nvarying vec2 vXZ;\nuniform vec3 uBaseColor;\nuniform vec3 uL0;\nuniform vec3 uL1;\n${GLSL_HASH_VNOISE}\nfloat ceilGrain(vec2 p){\n  float v = 0.62 * vnoise(p * 2.8);\n  v += 0.28 * vnoise(p * 13.0);\n  v += 0.10 * vnoise(p * 47.0);\n  return v;\n}\nfloat fixtureDisk(vec2 p, vec2 ctr, float rad){\n  float d = length(p - ctr);\n  float inside = 1.0 - smoothstep(rad * 0.98, rad * 1.14, d);\n  float rim = smoothstep(rad * 0.56, rad * 0.8, d) * (1.0 - smoothstep(rad * 0.8, rad * 1.05, d));\n  float core = 1.0 - smoothstep(0.0, rad * 0.55, d);\n  return inside * (core * ${CEILING_FIXTURE_CORE_BRIGHTEN} - rim * ${CEILING_FIXTURE_RIM_DARKEN});\n}\nvoid main(){\n  vec2 p = vXZ * ${CEILING_NOISE_SCALE};\n  float grain = ceilGrain(p);\n  vec3 base = uBaseColor * mix(${1 - CEILING_TEX_MIX}, ${1 + CEILING_TEX_MIX}, grain);\n  ${GLSL_INTERIOR_WALL_SHADE}\n  vec2 c0 = vec2(${-ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${-ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});\n  vec2 c1 = vec2(${ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${-ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});\n  vec2 c2 = vec2(${-ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});\n  vec2 c3 = vec2(${ROOM_HALF_RX * CEILING_FIXTURE_FRAC_X}, ${ROOM_HALF_RZ * CEILING_FIXTURE_FRAC_Z});\n  float fix =\n    fixtureDisk(vXZ, c0, ${CEILING_FIXTURE_RADIUS}) +\n    fixtureDisk(vXZ, c1, ${CEILING_FIXTURE_RADIUS}) +\n    fixtureDisk(vXZ, c2, ${CEILING_FIXTURE_RADIUS}) +\n    fixtureDisk(vXZ, c3, ${CEILING_FIXTURE_RADIUS});\n  vec3 rgb = base * shade + vec3(fix);\n  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);\n}`;
    const progSolid = program(vsSolid, fsSolid);
    const progArtShadow = program(vsSolid, fsArtShadow);
    const progHull = program(vsHull, fsHull);
    const progFloor = program(vsFloor, fsFloor);
    const progCeiling = program(vsCeiling, fsCeiling);
    const progTex = program(vsTex, fsTex);
    const hullU = {
        prog: progHull,
        aPos: gl.getAttribLocation(progHull, "aPos"),
        aNorm: gl.getAttribLocation(progHull, "aNorm"),
        uMVP: gl.getUniformLocation(progHull, "uMVP"),
        uN: gl.getUniformLocation(progHull, "uN"),
        uHullRgb: gl.getUniformLocation(progHull, "uHullRgb"),
        uL0: gl.getUniformLocation(progHull, "uL0"),
        uL1: gl.getUniformLocation(progHull, "uL1")
    };
    const solid = {
        prog: progSolid,
        aPos: gl.getAttribLocation(progSolid, "aPos"),
        aNorm: gl.getAttribLocation(progSolid, "aNorm"),
        uMVP: gl.getUniformLocation(progSolid, "uMVP"),
        uN: gl.getUniformLocation(progSolid, "uN"),
        uBaseColor: gl.getUniformLocation(progSolid, "uBaseColor"),
        uL0: gl.getUniformLocation(progSolid, "uL0"),
        uL1: gl.getUniformLocation(progSolid, "uL1")
    };
    const shadowU = {
        prog: progArtShadow,
        aPos: gl.getAttribLocation(progArtShadow, "aPos"),
        aNorm: gl.getAttribLocation(progArtShadow, "aNorm"),
        uMVP: gl.getUniformLocation(progArtShadow, "uMVP"),
        uN: gl.getUniformLocation(progArtShadow, "uN"),
        uL0: gl.getUniformLocation(progArtShadow, "uL0"),
        uL1: gl.getUniformLocation(progArtShadow, "uL1"),
        uShadowAlpha: gl.getUniformLocation(progArtShadow, "uShadowAlpha")
    };
    const floorU = {
        prog: progFloor,
        aPos: gl.getAttribLocation(progFloor, "aPos"),
        aNorm: gl.getAttribLocation(progFloor, "aNorm"),
        uMVP: gl.getUniformLocation(progFloor, "uMVP"),
        uN: gl.getUniformLocation(progFloor, "uN"),
        uL0: gl.getUniformLocation(progFloor, "uL0"),
        uL1: gl.getUniformLocation(progFloor, "uL1")
    };
    const ceilingU = {
        prog: progCeiling,
        aPos: gl.getAttribLocation(progCeiling, "aPos"),
        aNorm: gl.getAttribLocation(progCeiling, "aNorm"),
        uMVP: gl.getUniformLocation(progCeiling, "uMVP"),
        uN: gl.getUniformLocation(progCeiling, "uN"),
        uBaseColor: gl.getUniformLocation(progCeiling, "uBaseColor"),
        uL0: gl.getUniformLocation(progCeiling, "uL0"),
        uL1: gl.getUniformLocation(progCeiling, "uL1")
    };
    const texP = {
        prog: progTex,
        aPos: gl.getAttribLocation(progTex, "aPos"),
        aNorm: gl.getAttribLocation(progTex, "aNorm"),
        aUv: gl.getAttribLocation(progTex, "aUv"),
        uMVP: gl.getUniformLocation(progTex, "uMVP"),
        uN: gl.getUniformLocation(progTex, "uN"),
        uTex: gl.getUniformLocation(progTex, "uTex"),
        uL0: gl.getUniformLocation(progTex, "uL0"),
        uL1: gl.getUniformLocation(progTex, "uL1")
    };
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
    function buildWalls(rx, ry, rz) {
        const pos = [];
        const eps = .002;
        pushQuadPN(pos, -rx, -ry, -rz + eps, rx, -ry, -rz + eps, rx, ry, -rz + eps, -rx, ry, -rz + eps, 0, 0, 1);
        pushQuadPN(pos, rx, -ry, rz - eps, -rx, -ry, rz - eps, -rx, ry, rz - eps, rx, ry, rz - eps, 0, 0, -1);
        pushQuadPN(pos, -rx + eps, -ry, rz, -rx + eps, -ry, -rz, -rx + eps, ry, -rz, -rx + eps, ry, rz, 1, 0, 0);
        pushQuadPN(pos, rx - eps, -ry, -rz, rx - eps, -ry, rz, rx - eps, ry, rz, rx - eps, ry, -rz, -1, 0, 0);
        return new Float32Array(pos);
    }
    function buildCeiling(rx, ry, rz) {
        const pos = [];
        const eps = .002;
        pushQuadPN(pos, -rx, ry - eps, -rz, rx, ry - eps, -rz, rx, ry - eps, rz, -rx, ry - eps, rz, 0, -1, 0);
        return new Float32Array(pos);
    }
    function buildFloor(rx, ry, rz) {
        const pos = [];
        const eps = .002;
        pushQuadPN(pos, -rx, -ry + eps, rz, rx, -ry + eps, rz, rx, -ry + eps, -rz, -rx, -ry + eps, -rz, 0, 1, 0);
        return new Float32Array(pos);
    }
    function rotateHalfAxes(uAxis, vAxis, rad) {
        if (rad === 0 || !Number.isFinite(rad)) {
            return {
                u: uAxis,
                v: vAxis
            };
        }
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        return {
            u: [ c * uAxis[0] - s * vAxis[0], c * uAxis[1] - s * vAxis[1], c * uAxis[2] - s * vAxis[2] ],
            v: [ s * uAxis[0] + c * vAxis[0], s * uAxis[1] + c * vAxis[1], s * uAxis[2] + c * vAxis[2] ]
        };
    }
    function artQuadRoomSpace(wall, u, v, uh, vh, rx, ry, rz, surfaceInset, rotationRad) {
        const hx = uh * 2 * ART_QUAD_REF_HALF_RX;
        const hz = uh * 2 * ART_QUAD_REF_HALF_RZ;
        const hy = vh * 2 * ART_QUAD_REF_HALF_RY;
        const rot = rotationRad || 0;
        function cornersFrom(cx, cy, cz, uAxis, vAxis) {
            const cu = [ [ cx - uAxis[0] - vAxis[0], cy - uAxis[1] - vAxis[1], cz - uAxis[2] - vAxis[2] ], [ cx + uAxis[0] - vAxis[0], cy + uAxis[1] - vAxis[1], cz + uAxis[2] - vAxis[2] ], [ cx + uAxis[0] + vAxis[0], cy + uAxis[1] + vAxis[1], cz + uAxis[2] + vAxis[2] ], [ cx - uAxis[0] + vAxis[0], cy - uAxis[1] + vAxis[1], cz - uAxis[2] + vAxis[2] ] ];
            return cu;
        }
        if (wall === "north") {
            const cx = -rx + u * (2 * rx);
            const cy = -ry + v * (2 * ry);
            const cz = -rz + surfaceInset;
            const ra = rotateHalfAxes([ hx, 0, 0 ], [ 0, hy, 0 ], rot);
            return {
                corners: cornersFrom(cx, cy, cz, ra.u, ra.v),
                uvs: new Float32Array([ 0, 0, 1, 0, 1, 1, 0, 1 ]),
                normal: [ 0, 0, 1 ]
            };
        }
        if (wall === "south") {
            const cx = -rx + u * (2 * rx);
            const cy = -ry + v * (2 * ry);
            const cz = rz - surfaceInset;
            const ra = rotateHalfAxes([ hx, 0, 0 ], [ 0, hy, 0 ], rot);
            return {
                corners: cornersFrom(cx, cy, cz, ra.u, ra.v),
                uvs: new Float32Array([ 1, 0, 0, 0, 0, 1, 1, 1 ]),
                normal: [ 0, 0, -1 ]
            };
        }
        if (wall === "west") {
            const cz = -rz + u * (2 * rz);
            const cy = -ry + v * (2 * ry);
            const cx = -rx + surfaceInset;
            const ra = rotateHalfAxes([ 0, 0, hz ], [ 0, hy, 0 ], rot);
            return {
                corners: cornersFrom(cx, cy, cz, ra.u, ra.v),
                uvs: new Float32Array([ 0, 0, 1, 0, 1, 1, 0, 1 ]),
                normal: [ 1, 0, 0 ]
            };
        }
        if (wall === "east") {
            const cz = -rz + u * (2 * rz);
            const cy = -ry + v * (2 * ry);
            const cx = rx - surfaceInset;
            const ra = rotateHalfAxes([ 0, 0, hz ], [ 0, hy, 0 ], rot);
            return {
                corners: cornersFrom(cx, cy, cz, ra.u, ra.v),
                uvs: new Float32Array([ 1, 0, 0, 0, 0, 1, 1, 1 ]),
                normal: [ -1, 0, 0 ]
            };
        }
        if (wall === "floor") {
            const floorEps = .002;
            const cx = -rx + u * (2 * rx);
            const cz = rz - v * (2 * rz);
            const cy = -ry + floorEps + surfaceInset;
            const hzF = vh * 2 * ART_QUAD_REF_HALF_RZ;
            const ra = rotateHalfAxes([ hx, 0, 0 ], [ 0, 0, -hzF ], rot);
            return {
                corners: cornersFrom(cx, cy, cz, ra.u, ra.v),
                uvs: new Float32Array([ 0, 0, 1, 0, 1, 1, 0, 1 ]),
                normal: [ 0, 1, 0 ]
            };
        }
        return {
            corners: [],
            uvs: new Float32Array(8),
            normal: [ 0, 1, 0 ]
        };
    }
    function bufferUploadArtQuad(corners, uvs, nx, ny, nz) {
        const posInterleaved = new Float32Array(48);
        let ii = 0;
        const uvFor = ci => [ uvs[ci * 2], uvs[ci * 2 + 1] ];
        const triIdx = [ [ 0, 1, 2 ], [ 0, 2, 3 ] ];
        for (const [i0, i1, i2] of triIdx) {
            for (const idx of [ i0, i1, i2 ]) {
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
    function bufferUploadPosNormMesh(corners, nx, ny, nz) {
        const data = new Float32Array(36);
        let ii = 0;
        const triIdx = [ [ 0, 1, 2 ], [ 0, 2, 3 ] ];
        for (const [i0, i1, i2] of triIdx) {
            for (const idx of [ i0, i1, i2 ]) {
                const cr = corners[idx];
                data[ii++] = cr[0];
                data[ii++] = cr[1];
                data[ii++] = cr[2];
                data[ii++] = nx;
                data[ii++] = ny;
                data[ii++] = nz;
            }
        }
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return buf;
    }
    function computeVHalfFromImageAspect(wall, uHalf, imgW, imgH) {
        if (!Number.isFinite(imgW) || !Number.isFinite(imgH) || imgW < 1 || imgH < 1 || !Number.isFinite(uHalf)) {
            return uHalf;
        }
        const ar = imgW / imgH;
        if (wall === "north" || wall === "south") {
            return uHalf * (ART_QUAD_REF_HALF_RX / ART_QUAD_REF_HALF_RY) / ar;
        }
        if (wall === "east" || wall === "west") {
            return uHalf * (ART_QUAD_REF_HALF_RZ / ART_QUAD_REF_HALF_RY) / ar;
        }
        if (wall === "floor") {
            return uHalf * (ART_QUAD_REF_HALF_RX / ART_QUAD_REF_HALF_RZ) / ar;
        }
        return uHalf * (ART_QUAD_REF_HALF_RX / ART_QUAD_REF_HALF_RY) / ar;
    }
    function loadTextureWithMeta(url) {
        return new Promise((resolve, reject) => {
            const img = new Image;
            img.crossOrigin = "anonymous";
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
                resolve({
                    tex: tex,
                    w: img.naturalWidth,
                    h: img.naturalHeight
                });
            };
            img.onerror = () => reject(new Error("texture " + url));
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
    const pitchLim = Math.PI / 2 - .12;
    const orbitSens = .0048;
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
    function eyeFromOrbit() {
        const cp = Math.cos(camPitch);
        const x = camRadius * cp * Math.sin(camYaw);
        const y = camRadius * Math.sin(camPitch);
        const z = camRadius * cp * Math.cos(camYaw);
        return [ x, y, z ];
    }
    let eyeNow = eyeFromOrbit();
    canvas.addEventListener("pointerdown", e => {
        if (e.button !== 0) return;
        dragging = true;
        dragPid = e.pointerId;
        lastPx = e.clientX;
        lastPy = e.clientY;
        syncCanvasNativeArtTitle("");
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", e => {
        if (dragging && e.pointerId === dragPid) {
            const dx = e.clientX - lastPx;
            const dy = e.clientY - lastPy;
            lastPx = e.clientX;
            lastPy = e.clientY;
            camYaw -= dx * orbitSens;
            camPitch -= dy * orbitSens;
            camPitch = Math.max(-pitchLim, Math.min(pitchLim, camPitch));
            canvas.style.cursor = "grabbing";
            return;
        }
        updateHoverCursor(e.clientX, e.clientY);
    });
    function endDrag(e) {
        if (e.pointerId !== dragPid) return;
        dragging = false;
        try {
            canvas.releasePointerCapture(dragPid);
        } catch (_) {}
        updateHoverCursor(lastPx, lastPy);
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("wheel", e => {
        if (artLightboxOpen) return;
        e.preventDefault();
        const step = Math.sign(e.deltaY) * .085;
        const factor = 1 + step;
        let next = camRadius * factor;
        const minMag = camRadiusMinAbs();
        const maxMag = camRadiusMaxAbs();
        camRadius = Math.max(minMag, Math.min(maxMag, next));
    }, {
        passive: false
    });
    const arts = [];
    const artInsetTex = ART_SHADOW_SURFACE_INSET + ART_FLOAT_OFF_WALL;
    Promise.all(CFG.artworks.map((a, artIdx) => {
        const urlRaw = a.image_url ? String(a.image_url).trim() : "";
        if (urlRaw === "") {
            return Promise.resolve(null);
        }
        return loadTextureWithMeta(artTextureFetchUrl(urlRaw)).then(({tex: tex, w: w, h: h}) => {
            const wall = a.wall;
            const uHalf = Number(a.u_half);
            const vHalf = computeVHalfFromImageAspect(wall, uHalf, w, h);
            const rotRad = (Number(a.rotation_deg) || 0) * Math.PI / 180;
            const texLay = artQuadRoomSpace(wall, a.u_center, a.v_center, uHalf, vHalf, rx, ry, rz, artInsetTex, rotRad);
            const nx = texLay.normal[0];
            const ny = texLay.normal[1];
            const nz = texLay.normal[2];
            const buf = bufferUploadArtQuad(texLay.corners, texLay.uvs, nx, ny, nz);
            let shadowBuf = null;
            if (wall !== "floor") {
                const vSh = Math.max(.004, Math.min(.996, a.v_center - ART_SHADOW_V_OFFSET_FRAC));
                const suh = uHalf * ART_SHADOW_EXPAND;
                const svh = vHalf * ART_SHADOW_EXPAND;
                const shadowLay = artQuadRoomSpace(wall, a.u_center, vSh, suh, svh, rx, ry, rz, ART_SHADOW_SURFACE_INSET, rotRad);
                shadowBuf = bufferUploadPosNormMesh(shadowLay.corners, nx, ny, nz);
            }
            return {
                cornersRoom: texLay.corners,
                imageUrl: a.image_url,
                tooltip: whisperForArtwork(a.id, artIdx),
                tex: tex,
                buf: buf,
                shadowBuf: shadowBuf
            };
        }).catch(() => null);
    })).then(built => {
        for (const b of built) {
            if (b) arts.push(b);
        }
    }).catch(e => {
        console.error(e);
        document.body.insertAdjacentHTML("beforeend", '<p style="color:#f90;font-family:sans-serif;padding:1rem">Some textures failed (offline/CORS). Room still runs.</p>');
    }).finally(() => {
        requestAnimationFrame(loop);
    });
    let angle = 0;
    let last = performance.now();
    canvas.addEventListener("click", ev => {
        const hit = pick(ev.clientX, ev.clientY);
        if (hit && hit.imageUrl) openArtLightbox(hit.imageUrl);
    });
    canvas.addEventListener("pointerleave", () => {
        canvas.style.cursor = "grab";
        syncCanvasNativeArtTitle("");
    });
    function worldEyeToRoomModel(wx, wy, wz, roomAngleRad) {
        const c = Math.cos(-roomAngleRad);
        const s = Math.sin(-roomAngleRad);
        return [ c * wx - s * wz, wy, s * wx + c * wz ];
    }
    function isEyeInsideRoomInterior(wx, wy, wz, roomAngleRad, hrx, hry, hrz) {
        const m = .06;
        const [mx, my, mz] = worldEyeToRoomModel(wx, wy, wz, roomAngleRad);
        return Math.abs(mx) <= hrx - m && Math.abs(my) <= hry - m && Math.abs(mz) <= hrz - m;
    }
    function syncCameraAndRoomMatrices() {
        syncCanvasResolution();
        const aspect = canvas.height > 0 ? canvas.width / canvas.height : 1;
        perspective4(proj, CFG.cameraFovDeg, aspect, .08, 160);
        eyeNow = eyeFromOrbit();
        lookAt4(view, eyeNow[0], eyeNow[1], eyeNow[2], 0, 0, 0, 0, 1, 0);
        rotateY4(model, angle);
        mul4(vp, proj, view);
        mul4(mvp, vp, model);
        invert4(invPV, vp);
    }
    function rayDirFromPixel(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const ndx = (clientX - rect.left) / rect.width * 2 - 1;
        const ndy = -((clientY - rect.top) / rect.height * 2 - 1);
        const pFar = mul4v4(invPV, [ ndx, ndy, 1, 1 ]);
        const farW = [ pFar[0] / pFar[3], pFar[1] / pFar[3], pFar[2] / pFar[3] ];
        return norm3(sub3(farW, eyeNow));
    }
    function rayPickArtworks(origin, dir) {
        let best = Infinity;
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
                hit = {
                    imageUrl: a.imageUrl,
                    tooltip: a.tooltip
                };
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
            canvas.style.cursor = "grab";
            syncCanvasNativeArtTitle("");
            return;
        }
        const dir = rayDirFromPixel(clientX, clientY);
        const hit = rayPickArtworks(eyeNow, dir);
        if (hit) {
            canvas.style.cursor = "pointer";
            syncCanvasNativeArtTitle(hit.tooltip);
        } else {
            canvas.style.cursor = "grab";
            syncCanvasNativeArtTitle("");
        }
    }
    function bindMvpNormLights(u) {
        gl.uniformMatrix4fv(u.uMVP, false, mvp);
        gl.uniformMatrix3fv(u.uN, false, norm9);
        gl.uniform3fv(u.uL0, L0);
        gl.uniform3fv(u.uL1, L1);
    }
    function drawPosNormTriangles24(buf, aPosLoc, aNormLoc, vertexCount) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(aPosLoc);
        gl.vertexAttribPointer(aPosLoc, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(aNormLoc);
        gl.vertexAttribPointer(aNormLoc, 3, gl.FLOAT, false, 24, 12);
        gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    }
    function loop(now) {
        const dt = Math.min(.05, (now - last) / 1e3);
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
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.useProgram(progArtShadow);
        bindMvpNormLights(shadowU);
        gl.uniform1f(shadowU.uShadowAlpha, ART_SHADOW_ALPHA);
        for (const a of arts) {
            if (a.shadowBuf) drawPosNormTriangles24(a.shadowBuf, shadowU.aPos, shadowU.aNorm, 6);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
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