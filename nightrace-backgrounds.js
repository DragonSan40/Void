/* Lane backgrounds: a tiny canvas-2D scene runner. No dependencies, no network.
   Usage: const bg = LaneBackground.create(canvas, themes, {mode:"full"});
          bg.set("slow");  bg.setMode("full"|"low"|"off");  bg.setActive(false);  bg.setLevel(0..1)
   A theme is {still, init(w,h,q) -> state, draw(ctx,w,h,t,dt,state,{q,level})}.
   Each draw() paints the full frame. Pauses when the tab is hidden; honours reduced motion. */
(function (root) {
  "use strict";

  function sprite(rgb, size) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d"), r = size / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, "rgba(" + rgb + ",1)");
    gr.addColorStop(0.35, "rgba(" + rgb + ",0.45)");
    gr.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function vgrad(c, h, stops) {
    var g = c.createLinearGradient(0, 0, 0, h);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function create(canvas, themes, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d", { alpha: false });
    var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    var mode = opts.mode || "full";
    var w = 1, h = 1, theme = null, state = null, key = null, pending = null;
    var raf = 0, last = 0, t = 0, fade = 1, fadeDir = 0;
    var hidden = document.hidden, asleep = false, level = 0, rt = 0;

    function eff() { return mq.matches ? "off" : mode; }
    function q() { return eff() === "low" ? 0.5 : 1; }
    function frameMs() { return eff() === "low" ? 1000 / 15 : 1000 / 30; }
    function running() { return !hidden && !asleep && eff() !== "off" && !!theme; }

    function resize() {
      var r = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      var dpr = eff() === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (theme) { state = theme.init(w, h, q()); paintOnce(); }
    }

    function load(name) {
      theme = themes[name];
      state = theme.init(w, h, q());
    }

    function render(dt) {
      if (!theme) return;
      var tt = eff() === "off" ? (theme.still || 4) : t;
      theme.draw(ctx, w, h, tt, dt, state, { q: q(), level: level });
      if (fade < 1) {
        ctx.fillStyle = "rgba(0,0,0," + (1 - fade).toFixed(3) + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }

    function paintOnce() { if (theme && !raf) render(0); }

    function tick(ts) {
      raf = requestAnimationFrame(tick);
      var el = ts - last;
      if (el < frameMs() - 2) return;
      var dt = Math.min(el, 100) / 1000;
      last = ts;
      t += dt;
      if (fadeDir) {
        fade += fadeDir * dt / (fadeDir < 0 ? 0.4 : 0.8);
        if (fadeDir < 0 && fade <= 0) { fade = 0; load(pending); fadeDir = 1; }
        else if (fadeDir > 0 && fade >= 1) { fade = 1; fadeDir = 0; }
      }
      render(dt);
    }

    function update() {
      if (running()) {
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      } else {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (!hidden && !asleep) paintOnce();
      }
    }

    function set(name) {
      if (!themes[name]) return;
      if (key === null) { key = name; load(name); fade = 1; fadeDir = 0; update(); paintOnce(); return; }
      if (name === key && !fadeDir) return;
      key = name;
      if (!raf) { load(name); fade = 1; fadeDir = 0; paintOnce(); }
      else { pending = name; fadeDir = -1; }
    }

    function onVis() { hidden = document.hidden; update(); }
    function onResize() { clearTimeout(rt); rt = setTimeout(resize, 150); }
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("resize", onResize);
    if (mq.addEventListener) mq.addEventListener("change", function () { update(); paintOnce(); });
    resize();

    return {
      set: set,
      setMode: function (m) {
        mode = m;
        if (theme) { var rr = canvas.getBoundingClientRect(); resize(); }
        update(); paintOnce();
      },
      setActive: function (on) { asleep = !on; update(); if (on) paintOnce(); },
      setLevel: function (v) { level = Math.max(0, Math.min(1, v || 0)); },
      current: function () { return key; },
      destroy: function () {
        if (raf) cancelAnimationFrame(raf);
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("resize", onResize);
      }
    };
  }

  root.LaneBackground = { create: create, sprite: sprite, vgrad: vgrad };
})(window);

/* Night Race lane themes: slow, cool, hype. Needs engine.js first. */
(function (root) {
  "use strict";
  var LB = root.LaneBackground, sprite = LB.sprite, vgrad = LB.vgrad;
  var TAU = Math.PI * 2;

  var slow = {
    still: 6,
    init: function (w, h, q) {
      var n = Math.round(26 * q), lights = [], i;
      for (i = 0; i < n; i++) {
        var dir = Math.random() < 0.55 ? -1 : 1;
        lights.push({
          x: Math.random() * w, y: h * (0.46 + Math.random() * 0.32),
          s: 30 + Math.random() * 64, v: (6 + Math.random() * 14) * dir * (w / 800),
          ph: Math.random() * TAU, c: dir < 0 ? 0 : 1, a: 0.1 + Math.random() * 0.16
        });
      }
      return { lights: lights, sp: [sprite("255,70,60", 96), sprite("255,214,150", 96)] };
    },
    draw: function (c, w, h, t, dt, s) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#070a18"], [0.55, "#150f2c"], [1, "#07060f"]]);
      c.fillRect(0, 0, w, h);
      var g = c.createLinearGradient(0, h * 0.5, 0, h * 0.78);
      g.addColorStop(0, "rgba(255,150,60,0)");
      g.addColorStop(0.5, "rgba(255,150,60,0.10)");
      g.addColorStop(1, "rgba(255,150,60,0)");
      c.fillStyle = g;
      c.fillRect(0, h * 0.5, w, h * 0.28);
      c.globalCompositeOperation = "lighter";
      for (var i = 0; i < s.lights.length; i++) {
        var l = s.lights[i];
        l.x += l.v * dt;
        if (l.x > w + l.s) l.x = -l.s;
        else if (l.x < -l.s) l.x = w + l.s;
        var y = l.y + Math.sin(t * 0.35 + l.ph) * 6;
        c.globalAlpha = l.a * (0.8 + 0.2 * Math.sin(t * 0.6 + l.ph));
        c.drawImage(s.sp[l.c], l.x - l.s / 2, y - l.s / 2, l.s, l.s);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
  };

  var cool = {
    still: 3,
    init: function (w, h) {
      var hz = h * 0.58, bld = [], x = -10;
      while (x < w + 10) {
        var bw = 20 + Math.random() * 50, bh = 20 + Math.random() * (h * 0.16), wins = [];
        var nw = Math.floor(bw * bh / 520);
        for (var k = 0; k < nw; k++) {
          wins.push({ x: 4 + Math.random() * (bw - 10), y: 4 + Math.random() * (bh - 8), ph: Math.random() * TAU, sp: 0.2 + Math.random() * 0.5 });
        }
        bld.push({ x: x, w: bw, h: bh, wins: wins });
        x += bw + Math.random() * 6;
      }
      return { hz: hz, bld: bld };
    },
    draw: function (c, w, h, t, dt, s) {
      var hz = s.hz, i;
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#04060f"], [hz / h, "#0b1c36"], [(hz / h) + 0.001, "#05080f"], [1, "#03050a"]]);
      c.fillRect(0, 0, w, h);
      // pale moon glow
      var mr = Math.min(w, h) * 0.2, mx = w * 0.5, my = hz - mr * 0.7;
      var mg = c.createRadialGradient(mx, my, 0, mx, my, mr * 1.8);
      mg.addColorStop(0, "rgba(120,230,255,0.35)");
      mg.addColorStop(0.35, "rgba(70,170,255,0.12)");
      mg.addColorStop(1, "rgba(70,170,255,0)");
      c.fillStyle = mg;
      c.fillRect(mx - mr * 2, my - mr * 2, mr * 4, mr * 4);
      // skyline
      for (i = 0; i < s.bld.length; i++) {
        var b = s.bld[i];
        c.fillStyle = "#050810";
        c.fillRect(b.x, hz - b.h, b.w, b.h);
        for (var k = 0; k < b.wins.length; k++) {
          var wn = b.wins[k], a = 0.5 + 0.5 * Math.sin(t * wn.sp + wn.ph);
          if (a > 0.45) {
            c.fillStyle = "rgba(255,200,120," + (0.18 + 0.3 * a).toFixed(3) + ")";
            c.fillRect(b.x + wn.x, hz - b.h + wn.y, 2, 2);
          }
        }
      }
      // horizon glow
      var hg = c.createLinearGradient(0, hz - 16, 0, hz + 20);
      hg.addColorStop(0, "rgba(60,220,255,0)");
      hg.addColorStop(0.5, "rgba(60,220,255,0.35)");
      hg.addColorStop(1, "rgba(60,220,255,0)");
      c.fillStyle = hg;
      c.fillRect(0, hz - 16, w, 36);
      // perspective grid
      var N = 14, span = h - hz;
      c.lineWidth = 1;
      for (i = 0; i < N; i++) {
        var z = ((i + t * 0.35) % N) / N;
        var y = hz + span * z * z;
        c.strokeStyle = "rgba(60,220,255," + (0.08 + 0.5 * z).toFixed(3) + ")";
        c.lineWidth = 0.5 + z * 1.5;
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      }
      c.lineWidth = 1;
      c.strokeStyle = "rgba(60,220,255,0.22)";
      for (var k2 = -14; k2 <= 14; k2++) {
        c.beginPath();
        c.moveTo(w / 2 + k2 * w * 0.012, hz);
        c.lineTo(w / 2 + k2 * w * 0.13, h);
        c.stroke();
      }
    }
  };

  var COLORS = ["255,40,120", "255,140,40", "255,255,255", "80,200,255"];
  var hype = {
    still: 2,
    init: function (w, h, q) {
      var n = Math.round(110 * q), p = [];
      for (var i = 0; i < n; i++) p.push({ a: Math.random() * TAU, r: Math.random(), sp: 0.5 + Math.random() * 1.2, c: i % 4 });
      return { p: p };
    },
    draw: function (c, w, h, t, dt, s, o) {
      var cx = w / 2, cy = h * 0.46, maxR = Math.sqrt(w * w + h * h) / 2 + 20;
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      var bg = c.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      bg.addColorStop(0, "#1a0310");
      bg.addColorStop(0.5, "#08010a");
      bg.addColorStop(1, "#000000");
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "lighter";
      var boost = 0.55 + o.level * 1.2;
      for (var i = 0; i < s.p.length; i++) {
        var p = s.p[i];
        p.r += p.sp * dt * boost * (0.3 + p.r * 2);
        if (p.r > 1) { p.r = 0.02; p.a = Math.random() * TAU; }
        var d0 = p.r * maxR, d1 = d0 + (6 + p.r * p.r * maxR * 0.22) * (0.8 + o.level);
        var ca = Math.cos(p.a), sa = Math.sin(p.a);
        c.strokeStyle = "rgba(" + COLORS[p.c] + "," + Math.min(0.9, p.r * 0.95).toFixed(3) + ")";
        c.lineWidth = 0.6 + p.r * 2.2;
        c.beginPath();
        c.moveTo(cx + ca * d0, cy + sa * d0);
        c.lineTo(cx + ca * d1, cy + sa * d1);
        c.stroke();
      }
      var pr = Math.min(w, h) * 0.25 * (1 + 0.08 * Math.sin(t * 5) + o.level * 0.3);
      var pg = c.createRadialGradient(cx, cy, 0, cx, cy, pr);
      pg.addColorStop(0, "rgba(255,60,130," + (0.18 + o.level * 0.2).toFixed(3) + ")");
      pg.addColorStop(1, "rgba(255,60,130,0)");
      c.fillStyle = pg;
      c.fillRect(cx - pr, cy - pr, pr * 2, pr * 2);
      c.globalCompositeOperation = "source-over";
    }
  };

  root.NightRaceThemes = { slow: slow, cool: cool, hype: hype };
})(window);

/* Night Race lane backgrounds. Lane keys match the player's lanes: slow, cool, hype.
   const bg = NRBackground.init(document.getElementById("bg"));
   bg.set("slow" | "cool" | "hype");  bg.setMode("full"|"low"|"off");  bg.setActive(false); bg.setLevel(0..1) */
window.NRBackground={init:function(canvas,mode){return LaneBackground.create(canvas,NightRaceThemes,{mode:mode||"full"});}};
