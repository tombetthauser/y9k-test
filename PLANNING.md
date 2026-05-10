# PLANNING.md — Minimal PS1-ish 3D Room in the Browser

## 1. Goal

Build a **small, weird, raw** 3D scene in the browser:

- Black void with a **floating room** (box interior).
- **Images on the walls**; **click opens image URL in a new tab**.
- **Room rotates** (continuous animation).
- **PS1-adjacent aesthetic**: chunky, low-res, affine-ish feel, low poly.
- **Minimal dependencies**, mostly hand-coded.
- Served from a **Raspberry Pi Zero** (static hosting is enough).

The Pi is almost certainly **only serving HTML/JS/assets**, not doing the 3D work—that happens in each visitor’s browser (or in the browser on the Pi if you open the page locally).

---

## 2. Hard constraints to keep in mind

| Constraint | Implication |
|------------|-------------|
| Pi Zero as server | Use a tiny static server (`nginx`, `darkhttpd`, `busybox httpd`, or `python3 -m http.server`). No need for Node at runtime unless you want a build step elsewhere. |
| “Few deps” | Prefer **vanilla JS + WebGL** or **CSS 3D** over Three/Babylon unless you accept one CDN script. |
| PS1 vibe | Mostly **rendering tricks** (resolution, filtering, jitter, simple geometry), not a specific library. |
| Clicks on wall images | You need **picking**: ray vs quad in 3D, or **CSS hit targets** if using DOM/CSS 3D. |

---

## 3. Stack options (ordered by “raw / minimal”)

### Option A — Vanilla WebGL (recommended for your brief)

**What it is:** One (or a few) `.html` / `.js` files; you write shaders and buffers yourself.

**Pros:** Near-zero dependencies; full control; naturally “hand-made” and weird; easy to get PS1-ish looks with a low-res framebuffer and nearest-neighbor upscale.

**Cons:** More code for math (MVPs, normals), but one room + 4–6 quads is manageable.

**deps:** **0** (optional: a tiny matrix helper you paste in, or hand-roll 4×4 multiply).

**Pi hosting:** Static files only.

---

### Option B — WebGL + one micro-helper

Examples of small helpers (still “minimal,” not a full engine):

- **`gl-matrix`** (matrices only — still many KB; you could vendor a stripped subset).
- **`regl`** — thin functional WebGL; fewer footguns than raw GL; still not an engine.

**Pros:** Less boilerplate than raw GL; still feels code-first.

**Cons:** Not zero-dep; regl is an abstraction some purists skip.

---

### Option C — Three.js (or similar)

**Pros:** Fast to prototype; PS1-style passes exist as examples (low-res render target, `NearestFilter`, etc.).

**Cons:** Larger dependency and more “engine-shaped” than “raw weird artifact”; contradicts “as few dependencies as possible” unless you bundle/tree-shake aggressively.

**Verdict:** Good if you **prioritize speed over purity**; skip if **purity/minimalism** is top priority.

---

### Option D — CSS 3D transforms (`transform-style: preserve-3d`)

**What it is:** Walls as `<div>`s with images as backgrounds or `<img>`; outer container rotates with `@keyframes` or `requestAnimationFrame`.

**Pros:** No WebGL; trivial `<a target="_blank">` or click handlers; very Pi-friendly; extreme simplicity.

**Cons:** Harder to get **authentic** affine texture swim / software raster look; perspective is clean/modern unless you fake low-res with a small overlay canvas or heavy image/CSS tricks.

**Verdict:** Best **dependency count / simplicity**; weakest **faithful PS1 renderer** vibe unless you layer post-process tricks.

---

### Option E — 2D canvas “fake 3D” / raycasting

**What it is:** Wolfenstein-style raycaster drawing vertical strips.

**Pros:** Single canvas; very retro; can feel gritty.

**Cons:** Wall images need mapping to ray hits; more custom code for “room box” than a simple cuboid in WebGL; not everyone associates raycasting with PS1.

**Verdict:** Niche; interesting but usually **more work** than WebGL for a literal box room.

---

### Option F — WASM + native-style renderer (e.g. custom C/Rust → WASM)

**Pros:** Ultimate control; can imitate fixed-point / vertex snap exactly.

**Cons:** Toolchain complexity; overkill for “images on walls”; bigger build story.

**Verdict:** Skip unless you want the **project** to be about WASM.

---

## 4. Suggested directions (pick one)

| Priority | Pick |
|----------|------|
| Maximum raw / weird / minimal deps | **Option A** (vanilla WebGL) |
| Almost no GL boilerplate, still small | **Option B** with `regl` or a pasted minimal math util |
| Fastest ship, OK with one fat JS file | **Three.js** on CDN |
| Zero WebGL, DOM-first | **Option D** (CSS 3D) |

---

## 5. PS1 chunky aesthetic — practical checklist

Implement **some** of these (not all required):

1. **Internal resolution** — Render to a small framebuffer (e.g. **320×240** or **256×224**), display with **nearest-neighbor** scaling (`image-rendering: pixelated` on the canvas or CSS upscaling).
2. **Affine textures** — In WebGL, avoid perspective-correct interpolation tricks on textures (default perspective correction can look “too smooth”; PS1 used affine per quad — you can approximate **per-quad** UV with subdivided tris or accept modern interpolation for simplicity).
3. **Vertex snap** — Snap transformed vertices to a coarse pixel grid in the vertex shader (classic PS1 wobble).
4. **Low-res textures** — Small bitmaps, **nearest** filtering, visible pixels.
5. **Simple lighting** — Flat or one directional; optional **dither** (shader or ordered dither texture).

---

## 6. Interaction: clicking images

**WebGL path:**

- On `click`, build a **ray** from camera through NDC; **intersect** ray with each wall quad (plane + bounds).
- Store **metadata per quad**: `{ url }`. On hit, `window.open(url, '_blank')`.
- Optional: slight **cursor feedback** when hovering (repeat ray pick each frame or on `mousemove`).

**CSS 3D path:**

- Put each image in an `<a href="..." target="_blank" rel="noopener">` on the wall surface, or use `click` + `window.open`.

---

## 7. Raspberry Pi Zero server

**Needs:** Serve static files over HTTP (TLS optional via reverse proxy).

**Reasonable choices:**

- **`nginx`** — robust, low RAM if config is tiny.
- **`darkhttpd`** — minimal C static server.
- **`python3 -m http.server`** — fine for LAN experiments; not ideal for production load but OK for personal installs.

**Build pipeline:** Optional. You can develop **no-build**: edit `.js`, refresh browser. If you later minify, run minify on another machine or add Node only as a dev tool—not required on the Pi.

**Bandwidth:** Keep texture sizes small for slow Pi/network and mobile clients.

---

## 8. Client performance note

If users view the page on **another device**, almost any phone/desktop handles WebGL for one room. If you open the page **inside a browser on the Pi Zero itself**, WebGL may be **slow or unavailable**—that’s a client GPU/CPU limit, not the Pi-as-server limit.

---

## 9. Minimal file sketch (conceptual)

```
/public
  index.html      # canvas + script tag
  room.js         # GL init, shaders, geometry, loop, pick
  textures/       # low-res PNGs for walls
```

Single-file `index.html` with inline shaders is also valid for maximum “artifact” energy.

---

## 10. Summary recommendation

For **“extremely minimal / raw / weird” + few dependencies + images + rotation + links**:

1. **Primary:** **Vanilla WebGL** + low-res render target + nearest upscale + optional vertex snap shader.
2. **Alternative:** **CSS 3D** if you want almost zero graphics code and accept a less literal PS1 raster look.
3. **Avoid** heavy engines unless you consciously trade purity for velocity.
