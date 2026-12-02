/* =========================================================
   finale.js — Cierre de la home: "ranuk.dev" hecho de letras.
   WebGPU: las posiciones se calculan en la placa de video; el cursor las dispersa.
   Sin WebGPU se dibuja el mismo nombre quieto en un canvas 2D.
   También: títulos que se decodifican y luz del cursor en las tarjetas.
   ========================================================= */
(function () {
  'use strict';
  const CHARS = '01{}[]<>/=+*;:#$%&abcdefghijkmnoprstuvxyz';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Luz en tarjetas ----
  if (matchMedia('(hover:hover)').matches) {
    document.addEventListener('pointermove', (e) => {
      const c = e.target.closest && e.target.closest('.project-card,.pricing-card,.experience-card,.tri-modal-card,.skill-card');
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--cx', `${e.clientX - r.left}px`);
      c.style.setProperty('--cy', `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  // ---- Títulos que se decodifican una vez ----
  function decode(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (w.nextNode()) if (w.currentNode.data.trim()) nodes.push([w.currentNode, w.currentNode.data, '']);
    el.classList.add('decodificando');
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / 750);
      let alive = false;
      for (const n of nodes) {
        if (n[2] && n[0].data !== n[2]) continue;   // otro script (idioma) lo cambió
        const cut = Math.floor(n[1].length * k);
        n[2] = k === 1 ? n[1] : n[1].slice(0, cut) + [...n[1].slice(cut)].map((c) => c === ' ' || c === '\n' ? c : CHARS[Math.random() * CHARS.length | 0]).join('');
        n[0].data = n[2]; alive = true;
      }
      if (k < 1 && alive) requestAnimationFrame(step); else el.classList.remove('decodificando');
    })(t0);
  }
  if (!still && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); decode(e.target); }
    }), { threshold: 0.6 });
    document.querySelectorAll('.section-title').forEach((t) => io.observe(t));
  }

  // ---- Cierre ----
  const cv = document.getElementById('finale');
  if (!cv) return;
  let started = false;
  new IntersectionObserver((es, o) => {
    if (es[0].isIntersecting && !started) { started = true; o.disconnect(); start(); }
  }, { rootMargin: '400px' }).observe(cv);

  /** Puntos del nombre en píxeles del canvas: [x, y, tono] */
  function points(W, H, step) {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const x = c.getContext('2d', { willReadFrequently: true });
    let size = H * 0.8;
    const font = () => { x.font = `800 ${size}px Inter, system-ui, sans-serif`; };
    font();
    size *= Math.min(1, (W * 0.94) / x.measureText('ranuk.dev').width); font();
    x.textBaseline = 'middle';
    const a = x.measureText('ranuk.').width, x0 = (W - x.measureText('ranuk.dev').width) / 2;
    x.fillText('ranuk.dev', x0, H * 0.48);
    const d = x.getImageData(0, 0, W, H).data, out = [];
    for (let j = 0; j < H; j += step) for (let i = 0; i < W; i += step) {
      if (d[(j * W + i) * 4 + 3] > 130) out.push([i, j, i > x0 + a ? 1 : 0]);
    }
    return out;
  }

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
    return dpr;
  }

  function flat() {
    const dpr = size(), x = cv.getContext('2d');
    if (!x) return;
    const step = Math.round(5 * dpr);
    x.font = `600 ${step * 1.25}px "Fira Code", monospace`;
    for (const [i, j, t] of points(cv.width, cv.height, step)) {
      x.fillStyle = t ? '#6fffd1' : '#dfe7ef';
      x.fillText(CHARS[(i * 7 + j * 13) % CHARS.length], i, j);
    }
  }

  const WGSL = `
struct P { home: vec2f, pos: vec2f, vel: vec2f, seed: f32, tone: f32 };
struct U { size: vec2f, mouse: vec2f, time: f32, dt: f32, glyph: f32, radius: f32, kick: f32, light: f32, n: f32, pad: f32 };
@group(0) @binding(0) var<storage, read_write> ps: array<P>;
@group(0) @binding(1) var<uniform> u: U;
@compute @workgroup_size(64) fn sim(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= arrayLength(&ps)) { return; }
  var p = ps[i];
  let w = vec2f(sin(u.time * 1.3 + p.seed * 40.0), cos(u.time * 1.1 + p.seed * 57.0)) * u.glyph * 0.12;
  var f = (p.home + w - p.pos) * (26.0 + p.seed * 18.0);
  let d = p.pos - u.mouse; let l = max(length(d), 1.0);
  let q = max(0.0, 1.0 - l / u.radius);
  f += d / l * q * q * u.radius * 260.0 + vec2f(-d.y, d.x) / l * q * u.radius * 60.0;
  f += normalize(p.home - u.size * 0.5 + vec2f(0.01)) * u.kick * u.size.x * (4.0 + p.seed * 12.0);
  p.vel = (p.vel + f * u.dt) * exp(-5.5 * u.dt);
  p.pos += p.vel * u.dt;
  ps[i] = p;
}
@group(0) @binding(2) var<storage, read> pr: array<P>;
@group(0) @binding(3) var atlas: texture_2d<f32>;
@group(0) @binding(4) var smp: sampler;
struct V { @builtin(position) c: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> V {
  let p = pr[i]; let k = vec2f(f32(v & 1u), f32(v >> 1u));
  let xy = p.pos + (k - 0.5) * u.glyph;
  let g = floor(fract(p.seed * 91.7 + floor(u.time * 0.35 + p.seed * 9.0) * 0.618) * u.n);
  let sp = clamp(length(p.vel) / (u.size.x * 0.35), 0.0, 1.0);
  let base = mix(mix(vec3f(0.87, 0.91, 0.94), vec3f(0.09, 0.14, 0.2), u.light), mix(vec3f(0.44, 1.0, 0.82), vec3f(0.0, 0.5, 0.4), u.light), p.tone);
  var o: V;
  o.c = vec4f(xy / u.size * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0);
  o.uv = vec2f((g + k.x) / u.n, k.y);
  o.col = vec4f(mix(base, vec3f(1.0, 0.54, 0.36), sp), 0.85 + 0.15 * p.seed);
  return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let a = textureSample(atlas, smp, v.uv).a * v.col.a;
  return vec4f(v.col.rgb * a, a);
}`;

  async function gpu() {
    if (still || !navigator.gpu) return false;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'low-power' });
    if (!ad) return false;
    const dev = await ad.requestDevice();
    await (document.fonts && document.fonts.ready);
    const fmt = navigator.gpu.getPreferredCanvasFormat();
    const mod = dev.createShaderModule({ code: WGSL });
    const C = GPUShaderStage;
    const lc = dev.createBindGroupLayout({ entries: [
      { binding: 0, visibility: C.COMPUTE, buffer: { type: 'storage' } },
      { binding: 1, visibility: C.COMPUTE, buffer: {} }] });
    const lr = dev.createBindGroupLayout({ entries: [
      { binding: 1, visibility: C.VERTEX, buffer: {} },
      { binding: 2, visibility: C.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility: C.FRAGMENT, texture: {} },
      { binding: 4, visibility: C.FRAGMENT, sampler: {} }] });
    const pl = (l) => dev.createPipelineLayout({ bindGroupLayouts: [l] });
    const pc = await dev.createComputePipelineAsync({ layout: pl(lc), compute: { module: mod, entryPoint: 'sim' } });
    const pr = await dev.createRenderPipelineAsync({ layout: pl(lr), vertex: { module: mod, entryPoint: 'vs' },
      fragment: { module: mod, entryPoint: 'fs', targets: [{ format: fmt, blend: {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }] },
      primitive: { topology: 'triangle-strip' } });

    const A = 48, at = Object.assign(document.createElement('canvas'), { width: A * CHARS.length, height: A });
    const ax = at.getContext('2d');
    ax.font = `600 ${A * 0.8}px "Fira Code", monospace`; ax.textAlign = 'center'; ax.textBaseline = 'middle'; ax.fillStyle = '#fff';
    [...CHARS].forEach((c, i) => ax.fillText(c, (i + 0.5) * A, A / 2));
    const tex = dev.createTexture({ size: [at.width, A], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    dev.queue.copyExternalImageToTexture({ source: at }, { texture: tex, premultipliedAlpha: true }, [at.width, A]);
    const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });

    const ctx = cv.getContext('webgpu');
    if (!ctx) return false;
    ctx.configure({ device: dev, format: fmt, alphaMode: 'premultiplied' });
    const ub = dev.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    let buf, gc, gr, n = 0, dpr = 1, step = 4;
    function build() {
      dpr = size();
      step = Math.max(3, Math.round((cv.clientWidth < 600 ? 2.6 : 4) * dpr));
      const pts = points(cv.width, cv.height, step);
      n = pts.length;
      const d = new Float32Array(Math.max(1, n) * 8);
      pts.forEach(([x, y, t], i) => d.set([x, y, Math.random() * cv.width, Math.random() * cv.height, 0, 0, Math.random(), t], i * 8));
      if (buf) buf.destroy();
      buf = dev.createBuffer({ size: d.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(buf, 0, d);
      gc = dev.createBindGroup({ layout: lc, entries: [{ binding: 0, resource: { buffer: buf } }, { binding: 1, resource: { buffer: ub } }] });
      gr = dev.createBindGroup({ layout: lr, entries: [{ binding: 1, resource: { buffer: ub } }, { binding: 2, resource: { buffer: buf } }, { binding: 3, resource: tex.createView() }, { binding: 4, resource: smp }] });
    }
    build();
    let wide = cv.clientWidth;
    new ResizeObserver(() => { if (Math.abs(cv.clientWidth - wide) > 2) { wide = cv.clientWidth; build(); } }).observe(cv);

    let mx = -1e5, my = -1e5, kick = 0, vis = false, raf = 0, last = 0, lost = false;
    const at2 = (e) => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) * dpr; my = (e.clientY - r.top) * dpr; };
    addEventListener('pointermove', (e) => { if (vis) at2(e); }, { passive: true });
    cv.addEventListener('pointerdown', (e) => { at2(e); kick = 1; });
    cv.addEventListener('pointerleave', () => { mx = my = -1e5; });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') mx = my = -1e5; }, { passive: true });
    dev.lost.then(() => { lost = true; });
    const u = new Float32Array(12);
    function frame(now) {
      raf = 0;
      if (!vis || lost || document.hidden) return;
      const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
      const light = 0;   // el sitio es oscuro en ambos temas
      u.set([cv.width, cv.height, mx, my, now / 1000, dt, step * 1.75, 70 * dpr, kick, light, CHARS.length, 0]);
      kick *= 0.82; if (kick < 0.02) kick = 0;
      dev.queue.writeBuffer(ub, 0, u);
      const en = dev.createCommandEncoder();
      const c = en.beginComputePass(); c.setPipeline(pc); c.setBindGroup(0, gc); c.dispatchWorkgroups(Math.ceil(n / 64)); c.end();
      const r = en.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
      r.setPipeline(pr); r.setBindGroup(0, gr); r.draw(4, n); r.end();
      dev.queue.submit([en.finish()]);
      raf = requestAnimationFrame(frame);
    }
    const go = () => { if (vis && !raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
    new IntersectionObserver((es) => { vis = es[0].isIntersecting; go(); }).observe(cv);
    document.addEventListener('visibilitychange', go);
    cv.dataset.gpu = String(n);
    return true;
  }

  function start() {
    gpu().catch((e) => { console.warn('[finale]', e); return false; }).then((ok) => { if (!ok) flat(); });
  }
})();
