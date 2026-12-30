/* Shared by all three loading screens.
   1. MANIFEST: what the opening shot needs. SIZES ARE MADE UP for this test.
   2. progress(): turns load events into one state the screens can draw.
   3. actedSource(): plays pretend events. Replace this one function with the real loader.
   4. run(): text, failed file, key press, sound and the small demo bar.

   Event shape: {stage:'download'|'textures'|'shaders', file, loadedBytes, totalBytes, done, count, failed}
   loadedBytes and totalBytes are for that one file. done and count are used after the download. */
(function () {
  'use strict';
  var MB = 1e6;
  var MANIFEST = [
    { file: 'waves.bin', name: 'the wave shapes', bytes: 9.8 * MB },
    { file: 'water.ktx2', name: 'the water surface', bytes: 12.4 * MB },
    { file: 'trawler.glb', name: 'the trawler', bytes: 18.6 * MB },
    { file: 'trawler-paint.ktx2', name: 'the trawler’s paint and rust', bytes: 31.5 * MB },
    { file: 'rain-on-deck.ogg', name: 'the sound of rain on deck', bytes: 4.3 * MB, without: 'Without it, the rain on deck is silent.' },
    { file: 'sky.ktx2', name: 'the sky and moon', bytes: 14.2 * MB },
    { file: 'spray.ktx2', name: 'the spray', bytes: 6.1 * MB }
  ];
  var TEXTURES = 38, SHADERS = 22;
  var LEGS = { download: [0, 0.6], textures: [0.6, 0.85], shaders: [0.85, 1] };
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  var query = new URLSearchParams(location.search);
  var mb = function (b) { return (b / MB).toFixed(1); };

  function progress(manifest) {
    var files = {}, s = { stage: 'download', p: 0, now: '', detail: '', failed: null, ready: false };
    manifest.forEach(function (m) { files[m.file] = { got: 0, total: m.bytes, name: m.name, without: m.without }; });
    function sum() {
      var got = 0, total = 0;
      for (var k in files) { got += files[k].got; total += files[k].total; }
      return { got: got, total: total };
    }
    return {
      state: s,
      drop: function (file) { delete files[file]; s.failed = null; },
      take: function (e) {
        var part, all;
        if (e.stage === 'download') {
          if (!files[e.file]) return s;
          files[e.file].got = e.loadedBytes; files[e.file].total = e.totalBytes;
          if (e.failed) s.failed = { file: e.file, name: files[e.file].name, bytes: e.totalBytes, without: files[e.file].without };
          else if (s.failed && s.failed.file === e.file) s.failed = null;
        }
        all = sum(); s.stage = e.stage;
        if (e.stage === 'download') {
          part = all.got / all.total;
          s.now = 'Downloading ' + files[e.file].name;
          s.detail = mb(all.got) + ' of ' + mb(all.total) + ' MB';
        } else {
          part = e.done / e.count;
          s.now = e.stage === 'textures' ? 'Preparing textures' : 'Building shaders';
          s.detail = e.done + ' of ' + e.count + '. All ' + mb(all.total) + ' MB downloaded';
        }
        s.p = LEGS[e.stage][0] + part * (LEGS[e.stage][1] - LEGS[e.stage][0]);
        s.ready = e.stage === 'shaders' && e.done >= e.count;
        return s;
      }
    };
  }

  /* About 12 seconds, with uneven speed like a real connection. */
  function actedSource(manifest, emit, failFile) {
    var DL = 7.4, TX = 10, SH = 12, t = 0, last = 0, raf = 0, waiting = null, retry = null, sent = '';
    var curve = [[0, 0], [0.5, 0.01], [1.5, 0.16], [2.4, 0.27], [2.9, 0.29], [4.4, 0.55], [5.3, 0.73], [5.8, 0.75], [7.4, 1]];
    var total = manifest.reduce(function (a, m) { return a + m.bytes; }, 0);
    var got = {}, stopped = {};
    function at(x) {
      for (var i = 1; i < curve.length; i++) if (x <= curve[i][0]) {
        var a = curve[i - 1], b = curve[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
      }
      return 1;
    }
    function download() {
      var left = at(t) * total;
      manifest.forEach(function (m) {
        var n = Math.min(m.bytes, Math.max(0, left)); left -= m.bytes;
        if (stopped[m.file] || n === (got[m.file] || 0)) return;
        if (m.file === failFile && n > m.bytes * 0.4) {
          stopped[m.file] = 1; waiting = m; got[m.file] = m.bytes * 0.4;
          emit({ stage: 'download', file: m.file, loadedBytes: got[m.file], totalBytes: m.bytes, failed: true }); return;
        }
        got[m.file] = n;
        emit({ stage: 'download', file: m.file, loadedBytes: n, totalBytes: m.bytes });
      });
    }
    function count(stage, from, to, n) {
      var d = Math.min(n, Math.floor(n * (t - from) / (to - from))), key = stage + d;
      if (key === sent) return; sent = key;
      emit({ stage: stage, file: null, loadedBytes: 0, totalBytes: 0, done: d, count: n });
    }
    function frame(now) {
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      t += dt;
      if (retry) {
        retry.t += dt;
        var m = retry.m, n = m.bytes * Math.min(1, 0.4 + 0.6 * retry.t / 1.4);
        if (retry.t >= 1.4) { retry = null; waiting = null; }
        emit({ stage: 'download', file: m.file, loadedBytes: n, totalBytes: m.bytes });
      }
      if (t <= DL || waiting) { t = Math.min(t, waiting ? DL : t); download(); }
      else if (t < TX) { download(); count('textures', DL, TX, TEXTURES); }
      else count('shaders', TX, SH, SHADERS);
      if (t < SH) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
      stop: function () { cancelAnimationFrame(raf); },
      retry: function () { if (waiting && !retry) retry = { m: waiting, t: 0 }; },
      skip: function () { waiting = null; }
    };
  }

  /* Live-made noise. Chrome only allows it after a press. No sound files. */
  var sound = (function () {
    var ac, out, low, timer;
    function begin() {
      if (ac) return true;
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ac = new AC();
      var len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), i;
      for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var src = ac.createBufferSource(), rain = ac.createBiquadFilter(), rg = ac.createGain(), lp = ac.createBiquadFilter();
      src.buffer = buf; src.loop = true;
      rain.type = 'bandpass'; rain.frequency.value = 3800; rain.Q.value = 0.4; rg.gain.value = 0.10;
      lp.type = 'lowpass'; lp.frequency.value = 210; low = ac.createGain(); low.gain.value = 0;
      out = ac.createGain(); out.gain.value = 0;
      src.connect(rain); rain.connect(rg); rg.connect(out);
      src.connect(lp); lp.connect(low); low.connect(out); out.connect(ac.destination); src.start();
      return true;
    }
    function ramp(g, v, s) { g.cancelScheduledValues(ac.currentTime); g.setTargetAtTime(v, ac.currentTime, s); }
    return {
      rain: function () { if (begin()) ramp(out.gain, 0.22, 0.8); },
      sea: function () {
        if (!begin()) return;
        ramp(out.gain, 0.3, 1); ramp(low.gain, 0.9, 1.5);
        clearTimeout(timer); timer = setTimeout(function () { if (ac) ramp(out.gain, 0, 2); }, 14000);
      },
      stop: function () { clearTimeout(timer); if (ac) { ac.close(); ac = null; } }
    };
  })();

  function run(screen) {
    var $ = function (id) { return document.getElementById(id); };
    var root = document.documentElement, src, prog, mode, lastSpoken, failShown;
    var touch = matchMedia('(hover: none)').matches;
    if (query.has('clean')) root.classList.add('clean');
    if (touch && $('hint')) $('hint').textContent = 'Silent for now. Tap to hear the rain while you wait.';
    $('ask').firstElementChild.textContent = touch ? 'Tap anywhere' : 'Press any key';

    function setMode(m) { mode = m; root.dataset.mode = m; }
    function draw(s) {
      if ($('now').textContent !== s.now) $('now').textContent = s.now;
      $('detail').textContent = s.detail;
      var say = s.failed ? '' : s.stage;
      if (say && say !== lastSpoken) { lastSpoken = say; $('say').textContent = s.now; }
      if (s.failed && failShown !== s.failed.file) {
        failShown = s.failed.file;
        $('failname').textContent = s.failed.name.charAt(0).toUpperCase() + s.failed.name.slice(1) + ' did not arrive';
        $('failfile').textContent = s.failed.file + ', ' + mb(s.failed.bytes) + ' MB. The other files are not affected.';
        $('failwhy').textContent = s.failed.without || 'We cannot start without this one.';
        $('skip').hidden = !s.failed.without;
        root.classList.add('failed'); $('retry').disabled = false;
        $('retry').focus({ preventScroll: true });
      } else if (!s.failed && failShown) { failShown = null; root.classList.remove('failed'); }
      screen.progress(s);
      if (s.ready && mode === 'loading') {
        setMode('ready'); $('sub').textContent = root.classList.contains('heard') ? 'The rest of the storm is waiting' : 'This also starts the sound'; $('say').textContent = 'Ready. ' + $('ask').textContent;
        $('ask').focus({ preventScroll: true });
        if (screen.ready) screen.ready();
      }
    }
    function start(failFile) {
      if (src) src.stop();
      sound.stop(); root.classList.remove('failed', 'heard'); lastSpoken = failShown = null;
      prog = progress(MANIFEST); setMode('loading'); screen.reset();
      src = actedSource(MANIFEST, function (e) { draw(prog.take(e)); }, failFile);
    }
    function press() {
      if (mode === 'ready') { setMode('open'); sound.sea(); if (screen.open) screen.open(); }
      else if (mode === 'loading' && screen.earlySound && !root.classList.contains('failed')) { root.classList.add('heard'); sound.rain(); }
    }
    addEventListener('keydown', function (e) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(e.key)) return;
      if (e.target.closest && e.target.closest('.bar, .fail')) return;
      if (mode !== 'open') e.preventDefault();
      press();
    });
    $('stage').addEventListener('click', function (e) { if (!e.target.closest('.fail')) press(); });
    $('retry').onclick = function () { this.disabled = true; $('failfile').textContent = 'Trying again...'; src.retry(); };
    $('skip').onclick = function () { prog.drop(failShown); src.skip(); failShown = null; root.classList.remove('failed'); };
    $('again').onclick = function () { start(); };
    $('fail').onclick = function () { start('rain-on-deck.ogg'); };
    start(query.has('fail') ? 'rain-on-deck.ogg' : undefined);

    /* The font is a bonus. It never holds up the first picture. */
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600&family=Barlow:wght@400;500&display=swap';
    document.head.appendChild(l);
  }
  window.Loading = { run: run, reduced: reduced, smooth: function (a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); } };
})();
