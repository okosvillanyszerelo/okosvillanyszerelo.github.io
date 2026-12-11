/* Pontfelhő háttér – egyszerű használat:
   <script src="alakzatok.js"></script>
   <script src="pontfelho.js"></script>
   <script>Pontfelho.start({ alakzatok: ALAKZATOK });</script>
*/
(function (global) {
  var PI = Math.PI;

  var ALAP = {
    alakzatok: [],
    szabadMp: 2.4,            // ennyi ideig kering szabadon a raj
    alakzatMp: 4.6,           // ennyi ideig tartja az alakzatot
    hatter: '#101c2c',        // háttérszín (a mozgásnyomhoz is ez kell)
    szinek: ['#ffb429', '#52c7f2'],
    pontok: 0,                // 0 = automatikus a képernyőmérethez
    kozep: [0.76, 0.5],       // alakzat helye széles képernyőn (a méret aránya)
    kozepKeskeny: [0.5, 0.3], // alakzat helye keskeny (telefon) képernyőn
    canvas: null              // ha üres, teljes oldalas háttér-vásznat készít
  };

  function start(beallitas) {
    var o = {}, k;
    for (k in ALAP) o[k] = ALAP[k];
    for (k in beallitas) o[k] = beallitas[k];

    var cv = o.canvas;
    if (!cv) {
      cv = document.createElement('canvas');
      cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
      document.body.insertBefore(cv, document.body.firstChild);
    }
    var ctx = cv.getContext('2d');
    var csokkentett = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var W = 0, H = 0, N = 0, P = [], celok = [], idx = 0, fazis = 'szabad', fazisT = 0, egér = { x: -999, y: -999 };

    // --- alakzatok betöltése pontlistává ---
    function pontokBol(g) {
      try {
        var d = g.getImageData(0, 0, 240, 240).data, pts = [];
        for (var y = 0; y < 240; y += 2) for (var x = 0; x < 240; x += 2)
          if (d[(y * 240 + x) * 4 + 3] > 128) pts.push([x / 240, y / 240]);
        return pts;
      } catch (e) { return []; }
    }
    function betolt(a) {
      return new Promise(function (kesz) {
        var c = document.createElement('canvas'); c.width = c.height = 240;
        var g = c.getContext('2d');
        g.lineWidth = 9; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#fff';
        if (a.rajz) { a.rajz(g); kesz(pontokBol(g)); return; }
        var im = new Image();
        im.onload = function () {
          var w = im.naturalWidth || 240, h = im.naturalHeight || 240, s = Math.min(210 / w, 210 / h);
          g.drawImage(im, (240 - w * s) / 2, (240 - h * s) / 2, w * s, h * s);
          kesz(pontokBol(g));
        };
        im.onerror = function () { kesz([]); };
        im.src = a.svg;
      });
    }

    // --- elrendezés ---
    function meret() {
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = o.hatter; ctx.fillRect(0, 0, W, H);
      var kell = o.pontok || Math.round(Math.min(1500, Math.max(500, W * H / 800)));
      while (P.length < kell) P.push({ x: Math.random() * W, y: Math.random() * H, vx: Math.random() - .5, vy: Math.random() - .5, tx: 0, ty: 0, van: false, c: Math.random() < .72 ? 0 : 1 });
      P.length = kell; N = kell;
      kiosztas();
    }
    function kiosztas() {
      var pts = celok[idx], sz = W > 800, m = sz ? Math.min(W * .36, H * .78) : Math.min(W * .86, H * .42);
      var kz = sz ? o.kozep : o.kozepKeskeny, cx = W * kz[0], cy = H * kz[1];
      var s = pts.map(function (_, i) { return i; }), i, j, t;
      for (i = s.length - 1; i > 0; i--) { j = (Math.random() * (i + 1)) | 0; t = s[i]; s[i] = s[j]; s[j] = t; }
      // egyenletes ritkítás: cellánként legfeljebb egy pont, így a kitöltött ikonok is jól kirajzolódnak
      var sp = Math.max(2, .75 * Math.sqrt(pts.length * 4 / (N * .92))), hasznalt = {}, ki = [];
      for (i = 0; i < s.length; i++) {
        var q = pts[s[i]], key = ((q[0] * 240 / sp) | 0) + ',' + ((q[1] * 240 / sp) | 0);
        if (!hasznalt[key]) { hasznalt[key] = 1; ki.push(q); }
      }
      for (i = 0; i < N; i++) {
        var p = P[i];
        if (i < ki.length) { p.tx = cx + (ki[i][0] - .5) * m; p.ty = cy + (ki[i][1] - .5) * m; p.van = true; }
        else p.van = false;
      }
    }

    // --- mozgás: raj (cellánkénti igazodás + összetartás) ---
    var CELLA = 70;
    function raj(dt, ido) {
      var oszl = Math.ceil(W / CELLA) + 1, sor = Math.ceil(H / CELLA) + 1, n = oszl * sor;
      var sx = new Float32Array(n), sy = new Float32Array(n), vx = new Float32Array(n), vy = new Float32Array(n), db = new Float32Array(n), i, p;
      for (i = 0; i < N; i++) {
        p = P[i]; var c = ((p.y / CELLA) | 0) * oszl + ((p.x / CELLA) | 0);
        if (c < 0 || c >= n) continue;
        sx[c] += p.x; sy[c] += p.y; vx[c] += p.vx; vy[c] += p.vy; db[c]++;
      }
      for (i = 0; i < N; i++) {
        p = P[i]; var cc = ((p.y / CELLA) | 0) * oszl + ((p.x / CELLA) | 0);
        if (cc >= 0 && cc < n && db[cc] > 1) {
          var k = db[cc];
          p.vx += ((vx[cc] / k - p.vx) * 1.6 + (sx[cc] / k - p.x) * .35) * dt;
          p.vy += ((vy[cc] / k - p.vy) * 1.6 + (sy[cc] / k - p.y) * .35) * dt;
          p.vx += (Math.random() - .5) * 40 * dt; p.vy += (Math.random() - .5) * 40 * dt;
        }
        var a = Math.sin(p.x * .004 + ido * .4) + Math.cos(p.y * .005 - ido * .3);
        p.vx += Math.cos(a * 2) * 30 * dt; p.vy += Math.sin(a * 2) * 30 * dt;
        var sp = Math.hypot(p.vx, p.vy) || 1;
        p.vx += (p.vx / sp * 85 - p.vx) * 1.2 * dt; p.vy += (p.vy / sp * 85 - p.vy) * 1.2 * dt;
      }
    }
    function lep(dt, ido) {
      var alak = fazis === 'alakzat', i, p;
      raj(dt, ido);
      for (i = 0; i < N; i++) {
        p = P[i];
        if (alak && p.van) {
          p.vx += ((p.tx - p.x) * 14 - p.vx * 5.2) * dt; p.vy += ((p.ty - p.y) * 14 - p.vy * 5.2) * dt;
        }
        var mx = p.x - egér.x, my = p.y - egér.y, md = mx * mx + my * my;
        if (md < 9000) { var m = 1 - md / 9000; p.vx += mx * m * 9 * dt; p.vy += my * m * 9 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (!(alak && p.van)) {
          if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
          if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;
        }
      }
    }
    function rajzol(nyom) {
      ctx.globalAlpha = nyom; ctx.fillStyle = o.hatter; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      var alak = fazis === 'alakzat', i, p;
      for (var c = 0; c < 2; c++) {
        ctx.fillStyle = o.szinek[c] || o.szinek[0]; ctx.beginPath();
        for (i = 0; i < N; i++) { p = P[i]; if (p.c !== c) continue; var s = (alak && p.van) ? 2.2 : 1.7; ctx.rect(p.x - s / 2, p.y - s / 2, s, s); }
        ctx.fill();
      }
    }

    var utolso = 0, ido = 0;
    function kor(ts) {
      var dt = Math.min((ts - utolso) / 1000 || .016, .05); utolso = ts; ido += dt; fazisT += dt;
      if (fazis === 'szabad' && fazisT > o.szabadMp) { fazis = 'alakzat'; fazisT = 0; kiosztas(); }
      else if (fazis === 'alakzat' && fazisT > o.alakzatMp) { fazis = 'szabad'; fazisT = 0; idx = (idx + 1) % celok.length; }
      lep(dt, ido); rajzol(.22); requestAnimationFrame(kor);
    }

    global.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); egér.x = e.clientX - r.left; egér.y = e.clientY - r.top; });
    global.addEventListener('pointerleave', function () { egér.x = egér.y = -999; });
    var rt; global.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(meret, 150); });

    Promise.all(o.alakzatok.map(betolt)).then(function (mind) {
      celok = mind.filter(function (p) { return p.length > 20; });
      if (!celok.length) { console.warn('Pontfelho: nincs használható alakzat.'); return; }
      meret();
      if (csokkentett) { // mozgáscsökkentés: egy álló alakzat
        fazis = 'alakzat'; kiosztas();
        for (var i = 0; i < 400; i++) lep(.016, i * .016);
        rajzol(1);
      } else requestAnimationFrame(kor);
    });
  }

  global.Pontfelho = { start: start };
})(window);
