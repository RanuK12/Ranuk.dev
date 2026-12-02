/* =========================================================
   hero-film.js — "Todo es código"
   Un solo lienzo WebGL2 para toda la home:
     1. El film de la portada, pintado como textura de video. El cursor lo aparta (misma
        curva de repulsión del motor anterior) y el clic lanza una onda.
     2. Un campo de letras tomadas del propio sitio, que flotan detrás de todas las
        secciones, esquivan el cursor y toman el color del film cuando pasan por encima.
   Reemplaza a particles.js en la home (las páginas de ranuk-it lo siguen usando).
   Sin WebGL2, con reduced-motion o con ahorro de datos queda el póster o el <video> normal.
   ========================================================= */
(function () {
  'use strict';

  var SRC = (document.currentScript && document.currentScript.src) || '';
  var asset = function (p) { return new URL('../assets/videos/' + p, SRC || location.href).href; };
  var RINGS = 4;
  var GLYPHS = '{}[]()<>/=+*;:.#$_&|!?abcdefghijklmnoprstuvxyz0123456789';
  var SPECTRUM = [[111, 255, 209], [0, 240, 255], [200, 245, 106], [255, 139, 99], [126, 166, 217]];

  var QUAD_VS = '#version 300 es\nin vec2 q;out vec2 p;uniform vec2 res;' +
    'void main(){p=(q*.5+.5)*res;p.y=res.y-p.y;gl_Position=vec4(q,0.,1.);}';

  // p, stage y mouse en px CSS con origen arriba a la izquierda
  var FILM_FS = '#version 300 es\nprecision highp float;in vec2 p;out vec4 o;' +
    'uniform sampler2D film;uniform vec4 stage;uniform vec2 mouse,vel;uniform float on,amt,mob;uniform vec4 ring[' + RINGS + '];' +
    'void main(){' +
    ' vec2 d=p-mouse;float L=length(d)+.001;float f=pow(max(0.,1.-L/210.),1.8)*on;' +
    ' vec2 sh=d/L*f*46.+vel*f*.55;float lit=f;' +
    ' for(int i=0;i<' + RINGS + ';i++){vec2 e=p-ring[i].xy;float r=length(e)+.001;float k=max(0.,1.-abs(r-ring[i].z)/46.)*ring[i].w;sh+=e/r*k*34.;lit+=k*.8;}' +
    ' vec2 uv=(p-sh-stage.xy)/stage.zw;' +
    ' vec2 c=(uv-.5)*2.;vec2 ca=sh/stage.zw*.10;' +
    ' vec3 v=vec3(texture(film,uv+ca).r,texture(film,uv).g,texture(film,uv-ca).b);' +
    ' v=max(v-.045,0.)*1.08;' +
    ' vec2 e2=(p-stage.xy)/stage.zw*2.-1.;' +
    ' float m=(1.-smoothstep(.45,1.,abs(e2.x)))*(1.-smoothstep(.50,1.,abs(e2.y)));' +
    ' m*=mix(1.-smoothstep(.55,1.08,length(e2)),1.,mob*.6);' +
    ' m*=step(abs(c.x),1.)*step(abs(c.y),1.);' +
    ' v*=(1.+lit*.55)*m*amt;' +
    ' o=vec4(v,clamp(max(v.r,max(v.g,v.b)),0.,1.)*.92);}';

  var GLY_VS = '#version 300 es\nin vec2 pos;in vec4 look;in vec3 tint;' +
    'uniform vec2 res;uniform vec4 stage;uniform sampler2D film;uniform float dpr,amt;out vec4 col;flat out float ch;' +
    'void main(){gl_Position=vec4(pos.x/res.x*2.-1.,1.-pos.y/res.y*2.,0.,1.);gl_PointSize=look.x*dpr;ch=look.y;' +
    ' vec2 uv=(pos-stage.xy)/stage.zw;float in_=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.)*amt;' +
    ' vec3 f=textureLod(film,uv,0.).rgb*in_;' +
    ' col=vec4(mix(tint,tint*.4+f*1.5,clamp(dot(f,vec3(1.2)),0.,1.)),look.z*(1.+dot(f,vec3(.9))));}';
  var GLY_FS = '#version 300 es\nprecision highp float;in vec4 col;flat in float ch;out vec4 o;uniform sampler2D atlas;uniform float cols;' +
    'void main(){vec2 c=vec2(mod(ch,cols),floor(ch/cols));float a=texture(atlas,(c+gl_PointCoord)/cols).r*col.a;o=vec4(col.rgb*a,a);}';

  function HeroFilm() {
    this.mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, vx: 0, vy: 0, on: 0, active: false };
    this.rings = [];
    this.frames = 0;
    this.ready = false;
    this.amt = 0;
    this.lastT = 0;
  }

  HeroFilm.prototype.stats = function () {
    return { gl: !!this.gl, ready: this.ready, t: this.video ? +this.video.currentTime.toFixed(2) : null,
      src: this.video ? this.video.currentSrc.split('/').pop() : null, frames: this.frames, n: this.n || 0 };
  };

  HeroFilm.prototype.init = function () {
    this.canvas = document.getElementById('hero-canvas');
    this.stageEl = document.querySelector('.hero-stage');
    this.hero = document.getElementById('hero');
    this.video = this.stageEl && this.stageEl.querySelector('video');
    if (!this.stageEl || !this.video) return;
    this.initDialog();

    var conn = navigator.connection || {};
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.reduced || conn.saveData) return;          // queda el póster

    this.mobile = window.matchMedia('(max-width: 900px)').matches;
    this.gl = this.canvas && this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (this.gl) {
      try { this.setupGL(); } catch (e) { console.warn('[hero-film]', e.message); this.gl = null; }
    }
    this.loadVideo();
    if (!this.gl) return;                               // <video> normal con máscara CSS

    this.bind();
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  };

  HeroFilm.prototype.loadVideo = function () {
    var v = this.video, self = this;
    var sources = this.mobile
      ? [['hero-film-600.mp4', 'video/mp4']]
      : [['hero-film-960.webm', 'video/webm; codecs="av01.0.08M.08"'], ['hero-film-960.mp4', 'video/mp4']];
    var start = function () {
      sources.forEach(function (s) {
        var el = document.createElement('source');
        el.src = asset(s[0]); el.type = s[1]; v.appendChild(el);
      });
      v.muted = true;
      v.load();
      v.addEventListener('loadeddata', function () {
        self.ready = true;
        document.documentElement.classList.add(self.gl ? 'hero-film-gl' : 'hero-film-plain');
      }, { once: true });
      self.play();
      // solo descodifica mientras la portada está a la vista
      new IntersectionObserver(function (en) {
        self.visible = en[0].isIntersecting;
        if (self.visible) self.play(); else v.pause();
      }, { rootMargin: '120px' }).observe(self.stageEl);
    };
    // después de load: no compite con el texto ni con las fuentes
    var go = function () { (window.requestIdleCallback || setTimeout)(start, { timeout: 700 }); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  };

  HeroFilm.prototype.play = function () {
    if (this.dialog && this.dialog.open) return;
    var pr = this.video.play();
    if (pr && pr.catch) pr.catch(function () { /* autoplay bloqueado: queda el póster */ });
  };

  HeroFilm.prototype.setupGL = function () {
    var gl = this.gl;
    var make = function (vs, fs) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
        var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p, sh);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); }
      return { p: p, u: u };
    };
    this.film = make(QUAD_VS, FILM_FS);
    this.gly = make(GLY_VS, GLY_FS);

    var tex = function (unit) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    this.tFilm = tex(0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    tex(1);
    this.drawAtlas();
    if (document.fonts && document.fonts.load) document.fonts.load('500 44px "Fira Code"').then(this.drawAtlas.bind(this)).catch(function () {});

    this.qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vaoQ = gl.createVertexArray(); gl.bindVertexArray(this.vaoQ);
    var a = gl.getAttribLocation(this.film.p, 'q'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

    this.vaoG = gl.createVertexArray(); gl.bindVertexArray(this.vaoG);
    this.gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.gb);
    var self = this;
    [['pos', 2, 0], ['look', 4, 8], ['tint', 3, 24]].forEach(function (d) {
      var l = gl.getAttribLocation(self.gly.p, d[0]); if (l < 0) return;
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, d[1], gl.FLOAT, false, 36, d[2]);
    });
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    this.canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); cancelAnimationFrame(self.raf);
      document.documentElement.classList.remove('hero-film-gl'); document.documentElement.classList.add('hero-film-plain');
    });
  };

  HeroFilm.prototype.drawAtlas = function () {
    var gl = this.gl, C = this.cols = 8, S = 64, c = document.createElement('canvas');
    c.width = c.height = C * S;
    var x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff'; x.font = '500 44px "Fira Code", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var i = 0; i < GLYPHS.length; i++) x.fillText(GLYPHS[i], (i % C + .5) * S, (Math.floor(i / C) + .5) * S);
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };

  HeroFilm.prototype.seed = function () {
    var n = Math.round(Math.min(Math.max(this.w * this.h / 5200, 80), this.mobile ? 110 : 340));
    if (this.n === n) return;
    this.n = n; this.g = [];
    for (var i = 0; i < n; i++) {
      var dep = Math.random(), c = SPECTRUM[Math.floor(Math.random() * SPECTRUM.length)];
      this.g.push({ x: Math.random() * this.w, y: Math.random() * this.h, vx: 0, vy: 0, dep: .35 + dep * .65,
        ph: Math.random() * 6.28, size: 9 + dep * 12, ch: Math.floor(Math.random() * GLYPHS.length), c: c, o: 0 });
    }
    this.buf = new Float32Array(n * 9);
  };

  HeroFilm.prototype.bind = function () {
    var self = this, m = this.mouse;
    var move = function (e) { m.tx = e.clientX; m.ty = e.clientY; if (m.x < -999) { m.x = m.tx; m.y = m.ty; } m.active = true; };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', function () { m.active = false; });
    window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') m.active = false; }, { passive: true });
    window.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      self.rings.push({ x: e.clientX, y: e.clientY + window.scrollY, r: 5, o: 1 });
      if (self.rings.length > RINGS) self.rings.shift();
    }, { passive: true });
    window.addEventListener('resize', this.resize.bind(this), { passive: true });
    document.addEventListener('visibilitychange', function () {
      cancelAnimationFrame(self.raf);
      if (!document.hidden) { self.lastT = 0; self.raf = requestAnimationFrame(self.loop); }
    });
  };

  HeroFilm.prototype.resize = function () {
    this.w = document.documentElement.clientWidth; this.h = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 1.75);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.seed();
  };

  HeroFilm.prototype.loop = function (now) {
    this.raf = requestAnimationFrame(this.loop);
    var dt = this.lastT ? Math.min((now - this.lastT) / 16.67, 3) : 1; this.lastT = now;
    var m = this.mouse, k = 1 - Math.pow(.78, dt), px = m.x, py = m.y;
    m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k;
    m.vx += ((m.x - px) - m.vx) * .3; m.vy += ((m.y - py) - m.vy) * .3;
    m.on += ((m.active ? 1 : 0) - m.on) * (1 - Math.pow(.88, dt));

    var sy = window.scrollY;
    for (var i = this.rings.length - 1; i >= 0; i--) {
      var rg = this.rings[i]; rg.r += 8.5 * dt; rg.o *= Math.pow(.955, dt);
      if (rg.o < .02) this.rings.splice(i, 1);
    }
    this.step(now, dt, sy);
    this.render(sy, dt);
    this.frames++;
  };

  // Mismo carácter que el motor anterior: deriva en gravedad cero, repulsión y ondas
  HeroFilm.prototype.step = function (now, dt, sy) {
    var m = this.mouse, w = this.w, h = this.h, b = this.buf, dsy = sy - (this.lastSy === undefined ? sy : this.lastSy);
    this.lastSy = sy;
    var fr = Math.pow(.93, dt);
    for (var i = 0; i < this.n; i++) {
      var g = this.g[i];
      g.vx += Math.sin(now * .0003 + g.ph) * .012 * g.dep * dt;
      g.vy += (Math.cos(now * .00025 + g.ph * 1.7) * .012 - .004) * g.dep * dt;
      var dx = g.x - m.x, dy = g.y - m.y, d = Math.hypot(dx, dy), glow = 0;
      if (d < 210 && d > .01) {
        var f = Math.pow((210 - d) / 210, 1.8) * m.on;
        g.vx += dx / d * f * 1.5 * dt; g.vy += dy / d * f * 1.5 * dt; glow = f;
      }
      for (var j = 0; j < this.rings.length; j++) {
        var r = this.rings[j], ex = g.x - r.x, ey = g.y - (r.y - sy), ed = Math.hypot(ex, ey), df = Math.abs(ed - r.r);
        if (df < 46 && ed > .01) { var s = (1 - df / 46) * r.o; g.vx += ex / ed * s * 2.6 * dt; g.vy += ey / ed * s * 2.6 * dt; glow = Math.max(glow, s); }
      }
      g.vx *= fr; g.vy *= fr;
      g.x += g.vx * dt; g.y += g.vy * dt - dsy * .22 * g.dep;   // paralaje al bajar
      if (g.x < -20) g.x += w + 40; else if (g.x > w + 20) g.x -= w + 40;
      if (g.y < -20) g.y += h + 40; else if (g.y > h + 20) g.y -= h + 40;
      var o = (.10 + .20 * g.dep * g.dep) * (.75 + .25 * Math.sin(now * .0012 + g.ph)) + glow * .55;
      g.o += (o - g.o) * .12 * dt;
      if (Math.random() < .0012 + glow * .02) g.ch = Math.floor(Math.random() * GLYPHS.length);
      var q = i * 9;
      b[q] = g.x; b[q + 1] = g.y; b[q + 2] = g.size * (1 + glow * .35); b[q + 3] = g.ch; b[q + 4] = g.o; b[q + 5] = 0;
      b[q + 6] = g.c[0] / 255; b[q + 7] = g.c[1] / 255; b[q + 8] = g.c[2] / 255;
    }
  };

  HeroFilm.prototype.render = function (sy, dt) {
    var gl = this.gl, v = this.video, s = this.stageEl.getBoundingClientRect();
    // el film sangra más allá de su columna para fundirse con el texto y el borde
    var z = this.mobile ? 1.12 : 1.34, fw = s.width * z, fh = fw * (900 / 960);
    var fx = s.left + s.width / 2 - fw / 2 + (this.mobile ? 0 : s.width * .05), fy = s.top + s.height / 2 - fh / 2;
    var seen = fy + fh > 0 && fy < this.h && this.ready;
    var want = seen ? Math.max(0, 1 - Math.max(0, sy - this.h * .25) / (this.h * .75)) : 0;
    this.amt += (want - this.amt) * (1 - Math.pow(.94, dt));

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tFilm);
    if (seen && v.readyState >= 2 && v.currentTime !== this.vt) {
      this.vt = v.currentTime;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
    }
    var m = this.mouse;
    if (this.amt > .004) {
      var u = this.film.u; gl.useProgram(this.film.p); gl.bindVertexArray(this.vaoQ);
      gl.uniform2f(u.res, this.w, this.h); gl.uniform4f(u.stage, fx, fy, fw, fh); gl.uniform1i(u.film, 0);
      gl.uniform2f(u.mouse, m.x, m.y); gl.uniform2f(u.vel, m.vx, m.vy); gl.uniform1f(u.on, m.on); gl.uniform1f(u.amt, this.amt);
      gl.uniform1f(u.mob, this.mobile ? 1 : 0);
      var R = new Float32Array(RINGS * 4);
      this.rings.forEach(function (r, i) { R[i * 4] = r.x; R[i * 4 + 1] = r.y - sy; R[i * 4 + 2] = r.r; R[i * 4 + 3] = r.o; });
      gl.uniform4fv(u.ring, R);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    var t = this.gly.u; gl.useProgram(this.gly.p); gl.bindVertexArray(this.vaoG);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gb); gl.bufferData(gl.ARRAY_BUFFER, this.buf, gl.DYNAMIC_DRAW);
    gl.uniform2f(t.res, this.w, this.h); gl.uniform4f(t.stage, fx, fy, fw, fh); gl.uniform1f(t.dpr, this.dpr); gl.uniform1f(t.amt, this.amt);
    gl.uniform1i(t.film, 0); gl.uniform1i(t.atlas, 1); gl.uniform1f(t.cols, this.cols);
    gl.drawArrays(gl.POINTS, 0, this.n);
  };

  // Versión completa con sonido, en <dialog> nativo; el archivo se pide recién al abrir
  HeroFilm.prototype.initDialog = function () {
    var d = this.dialog = document.getElementById('film-dialog'), btn = document.getElementById('film-open'), self = this;
    if (!d || !btn || !d.showModal) { if (btn) btn.hidden = true; return; }
    var v = d.querySelector('video');
    btn.addEventListener('click', function () {
      if (!v.src) v.src = asset('ranuk-todo-es-codigo.mp4');
      d.showModal(); self.video.pause();
      document.documentElement.classList.add('film-open');
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    });
    d.querySelector('.film-close').addEventListener('click', function () { d.close(); });
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () {
      v.pause(); document.documentElement.classList.remove('film-open');
      if (!self.reduced && self.visible) self.play();
    });
  };

  window.heroFilm = new HeroFilm();
  window.particleNetwork = window.heroFilm;   // app.js lo inicializa por este nombre
})();
