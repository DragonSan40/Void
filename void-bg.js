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

/* Void lane themes: sleep, calm, focus. Needs engine.js first. All deliberately low-contrast and slow. */
(function (root) {
  "use strict";
  var LB = root.LaneBackground, sprite = LB.sprite, vgrad = LB.vgrad;
  var TAU = Math.PI * 2;

  var sleep = {
    still: 5,
    init: function (w, h, q) {
      var n = Math.round(170 * q), stars = [];
      for (var i = 0; i < n; i++) {
        stars.push({ x: Math.random() * w, y: Math.random() * h * 0.92, r: 0.4 + Math.random() * 1.1, ph: Math.random() * TAU, sp: 0.2 + Math.random() * 0.6, a: 0.25 + Math.random() * 0.6 });
      }
      return { stars: stars, moon: sprite("170,190,255", 256) };
    },
    draw: function (c, w, h, t, dt, s) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#010208"], [0.6, "#070b1f"], [1, "#0d1230"]]);
      c.fillRect(0, 0, w, h);
      var m = Math.min(w, h), mx = w * 0.78, my = h * 0.2;
      c.globalAlpha = 0.28;
      c.drawImage(s.moon, mx - m * 0.3, my - m * 0.3, m * 0.6, m * 0.6);
      c.globalAlpha = 1;
      c.fillStyle = "rgba(215,225,255,0.5)";
      c.beginPath(); c.arc(mx, my, m * 0.032, 0, TAU); c.fill();
      for (var i = 0; i < s.stars.length; i++) {
        var st = s.stars[i];
        st.x += dt * 0.35;
        if (st.x > w + 2) st.x = -2;
        var a = st.a * (0.55 + 0.45 * Math.sin(t * st.sp + st.ph));
        c.fillStyle = "rgba(210,220,255," + a.toFixed(3) + ")";
        c.beginPath(); c.arc(st.x, st.y, st.r, 0, TAU); c.fill();
      }
    }
  };

  var calm = {
    still: 8,
    init: function (w, h) {
      var cols = ["40,190,200", "150,120,230", "70,120,220", "110,200,170", "120,150,240"], blobs = [], i;
      for (i = 0; i < 5; i++) {
        blobs.push({ sp: sprite(cols[i], 128), r: 0.35 + Math.random() * 0.3, sx: 0.05 + Math.random() * 0.07, sy: 0.05 + Math.random() * 0.07, px: Math.random() * TAU, py: Math.random() * TAU });
      }
      return { blobs: blobs };
    },
    draw: function (c, w, h, t, dt, s) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#06151d"], [1, "#120f26"]]);
      c.fillRect(0, 0, w, h);
      var m = Math.min(w, h);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.22;
      for (var i = 0; i < s.blobs.length; i++) {
        var b = s.blobs[i];
        var x = w * (0.5 + 0.32 * Math.sin(t * b.sx + b.px));
        var y = h * (0.5 + 0.3 * Math.cos(t * b.sy + b.py));
        var d = m * b.r * 2.4;
        c.drawImage(b.sp, x - d / 2, y - d / 2, d, d);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      // slow breathing ring, 10 s cycle
      var ph = (t % 10) / 10, k = 0.5 - 0.5 * Math.cos(TAU * ph);
      var r = m * (0.16 + 0.05 * k);
      c.strokeStyle = "rgba(200,240,255," + (0.07 + 0.06 * k).toFixed(3) + ")";
      c.lineWidth = 1.5;
      c.beginPath(); c.arc(w / 2, h * 0.42, r, 0, TAU); c.stroke();
    }
  };

  var focus = {
    still: 6,
    init: function (w, h, q) {
      var n = Math.round(46 * q), motes = [];
      for (var i = 0; i < n; i++) motes.push({ x: Math.random() * w, y: Math.random() * h, r: 0.6 + Math.random() * 1.0, v: 3 + Math.random() * 6, a: 0.15 + Math.random() * 0.3, ph: Math.random() * TAU });
      return { motes: motes };
    },
    draw: function (c, w, h, t, dt, s) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#090b10"], [1, "#10141b"]]);
      c.fillRect(0, 0, w, h);
      var cx = w / 2, cy = h * 0.5, maxR = Math.sqrt(w * w + h * h) / 2;
      var P = 26, i;
      for (i = 0; i < 4; i++) {
        var p = ((t / P) + i / 4) % 1;
        var a = (1 - p) * (p < 0.08 ? p / 0.08 : 1) * 0.12;
        c.strokeStyle = "rgba(150,175,205," + a.toFixed(3) + ")";
        c.lineWidth = 1;
        c.beginPath(); c.arc(cx, cy, 20 + p * maxR * 0.6, 0, TAU); c.stroke();
      }
      for (i = 0; i < s.motes.length; i++) {
        var m = s.motes[i];
        m.y -= m.v * dt;
        if (m.y < -3) { m.y = h + 3; m.x = Math.random() * w; }
        c.fillStyle = "rgba(170,190,215," + (m.a * (0.6 + 0.4 * Math.sin(t * 0.5 + m.ph))).toFixed(3) + ")";
        c.beginPath(); c.arc(m.x, m.y, m.r, 0, TAU); c.fill();
      }
      var vg = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.25, cx, cy, maxR);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.45)");
      c.fillStyle = vg;
      c.fillRect(0, 0, w, h);
    }
  };


  /* Quiet ambient scene for the content pages (About, Credits, Privacy): drifting glow, faint rings, sparse stars. */
  var ambient = {
    still: 7,
    init: function (w, h, q) {
      var n = Math.round(80 * q), stars = [], i;
      for (i = 0; i < n; i++) stars.push({ x: Math.random() * w, y: Math.random() * h, r: 0.4 + Math.random() * 0.9, ph: Math.random() * TAU, sp: 0.2 + Math.random() * 0.5, a: 0.2 + Math.random() * 0.5 });
      return { stars: stars, a: sprite("90,110,255", 128), b: sprite("50,190,200", 128) };
    },
    draw: function (c, w, h, t, dt, s) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = vgrad(c, h, [[0, "#04050c"], [0.55, "#0a0d20"], [1, "#05060d"]]);
      c.fillRect(0, 0, w, h);
      var m = Math.min(w, h);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.2;
      var x1 = w * (0.3 + 0.12 * Math.sin(t * 0.05)), y1 = h * (0.25 + 0.08 * Math.cos(t * 0.04));
      c.drawImage(s.a, x1 - m * 0.8, y1 - m * 0.8, m * 1.6, m * 1.6);
      c.globalAlpha = 0.13;
      var x2 = w * (0.75 + 0.1 * Math.cos(t * 0.045)), y2 = h * (0.6 + 0.1 * Math.sin(t * 0.05));
      c.drawImage(s.b, x2 - m * 0.9, y2 - m * 0.9, m * 1.8, m * 1.8);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      // faint rings echoing the Void icon
      var cx = w / 2, cy = h * 0.2, r = m * 0.55;
      c.lineWidth = 1;
      c.strokeStyle = "rgba(143,164,255,0.07)"; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
      c.strokeStyle = "rgba(143,164,255,0.05)"; c.beginPath(); c.arc(cx, cy, r * 0.66, 0, TAU); c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(t * 0.02); c.setLineDash([2, 16]);
      c.strokeStyle = "rgba(143,164,255,0.09)"; c.beginPath(); c.arc(0, 0, r * 1.18, 0, TAU); c.stroke(); c.restore();
      for (var i = 0; i < s.stars.length; i++) {
        var st = s.stars[i];
        c.fillStyle = "rgba(210,220,255," + (st.a * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph))).toFixed(3) + ")";
        c.beginPath(); c.arc(st.x, st.y, st.r, 0, TAU); c.fill();
      }
    }
  };

  root.VoidThemes = { sleep: sleep, calm: calm, focus: focus, ambient: ambient };
})(window);
