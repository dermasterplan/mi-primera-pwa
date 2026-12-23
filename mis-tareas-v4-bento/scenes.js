/* Paisajes de fondo dibujados en canvas: no dependen de internet y pesan cero.
   Cada escena usa una semilla fija, así se ve siempre igual. */
(function () {
  "use strict";

  var LIST = [
    { id: "bosque", name: "Bosque", base: "#1b2a26" },
    { id: "montana", name: "Montaña", base: "#22324a" },
    { id: "mar", name: "Mar", base: "#1a2547" },
    { id: "dunas", name: "Dunas", base: "#7a3f22" },
    { id: "noche", name: "Noche", base: "#070d1f" }
  ];

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function grad(ctx, y0, y1, stops) {
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  // Silueta de cordillera por desplazamiento de punto medio
  function ridge(ctx, w, h, baseY, amp, rough, fill, r) {
    var n = 129, pts = new Array(n);
    pts[0] = baseY + (r() - .5) * amp; pts[n - 1] = baseY + (r() - .5) * amp;
    var step = n - 1, a = amp;
    while (step > 1) {
      var half = step / 2;
      for (var i = half; i < n; i += step) pts[i] = (pts[i - half] + pts[i + half]) / 2 + (r() - .5) * a;
      a *= rough; step = half;
    }
    ctx.beginPath(); ctx.moveTo(0, h);
    for (var k = 0; k < n; k++) ctx.lineTo(k / (n - 1) * w, pts[k]);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function fog(ctx, w, y0, y1, color) {
    // niebla suave: transparente arriba, densa en el medio, se desvanece abajo
    var clear = color.replace(/,[\d.]+\)$/, ",0)");
    ctx.fillStyle = grad(ctx, y0, y1, [[0, clear], [.6, color], [1, clear]]);
    ctx.fillRect(0, y0, w, y1 - y0);
  }
  function pine(ctx, x, base, hgt, color) {
    var tiers = 4, wBase = hgt * .42;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var t = 0; t < tiers; t++) {
      var f = t / tiers, top = base - hgt * (0.38 + f * 0.62), bot = base - hgt * f * 0.78, half = wBase * (1 - f * 0.62) / 2;
      ctx.moveTo(x, top); ctx.lineTo(x + half, bot); ctx.lineTo(x - half, bot); ctx.closePath();
    }
    ctx.fill();
    ctx.fillRect(x - hgt * .015, base - hgt * .08, hgt * .03, hgt * .08);
  }

  var DRAW = {
    bosque: function (ctx, w, h, r) {
      ctx.fillStyle = grad(ctx, 0, h * .6, [[0, "#7f9a97"], [.6, "#c9d2c8"], [1, "#e4e2d2"]]);
      ctx.fillRect(0, 0, w, h);
      ridge(ctx, w, h, h * .34, h * .12, .55, "#9fb0a6", r);
      fog(ctx, w, h * .25, h * .42, "rgba(226,230,220,.55)");
      var rows = 6;
      for (var row = 0; row < rows; row++) {
        var k = row / (rows - 1);
        var base = h * (0.4 + k * 0.62), th = h * (0.07 + k * 0.17), gap = th * (0.22 + r() * 0.05);
        var g = Math.round(70 - k * 52), col = "rgb(" + Math.round(g * .62) + "," + g + "," + Math.round(g * .78) + ")";
        for (var x = -th * .3; x < w + th * .3; x += gap * (0.75 + r() * .5)) {
          var c = col;
          if (row >= 2 && r() < 0.07) c = ["#c2552b", "#d8842e", "#b6442a", "#e0a13b"][Math.floor(r() * 4)];
          pine(ctx, x, base + (r() - .5) * th * .25, th * (0.8 + r() * 0.45), c);
        }
        if (row < rows - 1) fog(ctx, w, base - th * 1.2, base + th * .1, "rgba(220,226,214," + (0.32 - k * 0.24) + ")");
      }
    },
    montana: function (ctx, w, h, r) {
      ctx.fillStyle = grad(ctx, 0, h * .7, [[0, "#6f8fbf"], [.45, "#c6cfe0"], [.75, "#f3cfb3"], [1, "#f7b99a"]]);
      ctx.fillRect(0, 0, w, h);
      var sun = ctx.createRadialGradient(w * .7, h * .46, 0, w * .7, h * .46, h * .35);
      sun.addColorStop(0, "rgba(255,236,210,.9)"); sun.addColorStop(1, "rgba(255,236,210,0)");
      ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
      var layers = [["#a9b6cf", .44, .2], ["#8797b6", .52, .18], ["#64759a", .6, .16], ["#45557a", .69, .14], ["#2b3756", .78, .12], ["#18213a", .88, .1]];
      layers.forEach(function (L, i) {
        ridge(ctx, w, h, h * L[1], h * L[2], .52, L[0], r);
        if (i < layers.length - 1) fog(ctx, w, h * (L[1] - .02), h * (L[1] + .07), "rgba(235,225,225," + (0.35 - i * 0.05) + ")");
      });
    },
    mar: function (ctx, w, h, r) {
      var hz = h * .56;
      ctx.fillStyle = grad(ctx, 0, hz, [[0, "#1d2b57"], [.45, "#6a4f86"], [.78, "#e27a6b"], [1, "#ffc38e"]]);
      ctx.fillRect(0, 0, w, hz);
      var sx = w * .5, sr = Math.min(w, h) * .09;
      var glow = ctx.createRadialGradient(sx, hz, 0, sx, hz, sr * 5);
      glow.addColorStop(0, "rgba(255,214,160,.85)"); glow.addColorStop(1, "rgba(255,214,160,0)");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, hz);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, hz); ctx.clip();
      ctx.fillStyle = "#ffe2b8"; ctx.beginPath(); ctx.arc(sx, hz + sr * .25, sr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      for (var c = 0; c < 9; c++) {
        ctx.fillStyle = "rgba(255,190,170," + (0.08 + r() * 0.12) + ")";
        var cy = h * (0.12 + r() * 0.34), cw = w * (0.2 + r() * 0.4);
        ctx.beginPath(); ctx.ellipse(r() * w, cy, cw, h * .008 + r() * h * .01, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = grad(ctx, hz, h, [[0, "#3c4a7a"], [.4, "#1f2b52"], [1, "#0b1230"]]);
      ctx.fillRect(0, hz, w, h - hz);
      for (var i = 0; i < 420; i++) {
        var y = hz + Math.pow(r(), 1.6) * (h - hz), d = (y - hz) / (h - hz);
        var spread = w * (0.06 + d * 0.5), x = sx + (r() - .5) * 2 * spread * (r() < .7 ? .45 : 1);
        var len = w * (0.01 + r() * 0.05) * (0.4 + d), near = 1 - Math.min(1, Math.abs(x - sx) / (spread + 1));
        ctx.fillStyle = "rgba(255,214,170," + (0.15 + near * 0.55) * (1 - d * .5) + ")";
        ctx.fillRect(x - len / 2, y, len, Math.max(1, h * .0016 * (0.6 + d)));
      }
    },
    dunas: function (ctx, w, h, r) {
      ctx.fillStyle = grad(ctx, 0, h * .55, [[0, "#c9765b"], [.5, "#efb48b"], [1, "#f8d9b3"]]);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,240,215,.9)"; ctx.beginPath(); ctx.arc(w * .28, h * .3, Math.min(w, h) * .06, 0, Math.PI * 2); ctx.fill();
      var cols = [["#e8a46c", "#d98b55"], ["#d48a52", "#bd7040"], ["#bb6c3c", "#9c5530"], ["#9a5330", "#7a3f22"], ["#7c3f23", "#5d2d18"]];
      cols.forEach(function (c, i) {
        var base = h * (0.46 + i * 0.12), amp = h * (0.05 + i * 0.015), ph = r() * Math.PI * 2, fr = (1.2 + r() * 1.4) * Math.PI / w;
        ctx.beginPath(); ctx.moveTo(0, h);
        for (var x = 0; x <= w; x += 4) ctx.lineTo(x, base + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 2.7 + ph * 2) * amp * .25);
        ctx.lineTo(w, h); ctx.closePath();
        ctx.fillStyle = grad(ctx, base - amp, h, [[0, c[0]], [1, c[1]]]); ctx.fill();
      });
    },
    noche: function (ctx, w, h, r) {
      ctx.fillStyle = grad(ctx, 0, h, [[0, "#050a1c"], [.55, "#122046"], [1, "#1d2d55"]]);
      ctx.fillRect(0, 0, w, h);
      for (var s = 0; s < 420; s++) {
        var y = Math.pow(r(), 1.4) * h * .7, a = 0.25 + r() * 0.75;
        ctx.fillStyle = "rgba(255,255,255," + a + ")";
        ctx.beginPath(); ctx.arc(r() * w, y, r() < .95 ? r() * 1.1 + .3 : 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (var b = 0; b < 5; b++) {
        var y0 = h * (0.18 + b * 0.05), amp = h * .06, ph = r() * 6;
        ctx.beginPath();
        for (var x = 0; x <= w; x += 6) { var yy = y0 + Math.sin(x / w * 5 + ph) * amp; if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
        ctx.strokeStyle = b % 2 ? "rgba(90,255,190,.10)" : "rgba(120,180,255,.08)";
        ctx.lineWidth = h * (0.05 + r() * 0.05); ctx.filter = "blur(" + Math.round(h * .02) + "px)"; ctx.stroke();
      }
      ctx.restore(); ctx.filter = "none";
      ridge(ctx, w, h, h * .7, h * .14, .55, "#0d1530", r);
      ridge(ctx, w, h, h * .8, h * .1, .5, "#070b1c", r);
    }
  };

  function draw(canvas, id, w, h, dpr) {
    dpr = dpr || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    (DRAW[id] || DRAW.bosque)(ctx, w, h, rng(id.length * 97 + 11));
  }
  function thumb(id, w, h) {
    var c = document.createElement("canvas");
    draw(c, id, w, h, 1);
    return c.toDataURL("image/jpeg", 0.8);
  }

  window.Scenes = { list: LIST, draw: draw, thumb: thumb };
})();
