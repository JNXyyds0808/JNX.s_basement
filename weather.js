// The photo remains a separate, full-resolution layer. All effects use its crop coordinates.
function createWeather(canvas) {
  const ctx = canvas.getContext('2d', {alpha: true});
  if (!ctx) {
    canvas.hidden = true;
    document.getElementById('scene-motion').hidden = true;
    return {sync() {}};
  }

  const small = (navigator.deviceMemory || 8) <= 4 || navigator.hardwareConcurrency <= 4;
  const tiers = [
    {pixels: 320000, fps: 20, field: 88, rain: 220},
    {pixels: 710000, fps: 30, field: 130, rain: 480},
    {pixels: 1550000, fps: 30, field: 192, rain: 900},
  ];
  const maxTier = small || navigator.connection?.saveData ? 1 : 2;
  let tier = maxTier, quality, w, h, x0, y0, sw, sh;
  let photo, scene, still, night, time = 0, transition = 0;
  let task = 0, last = 0, frames = 0, stressed = 0, smoothWindows = 0;
  const clamp = n => Math.max(0, Math.min(1, n));
  const smooth = t => t * t * (3 - 2 * t);
  const {sin, cos, floor} = Math;

  // Smooth, non-repeating motion in a seeded density field. Change the sampling
  // coordinates over time, not the noise texture or the opacity of a static cloud.
  let seed = 22719;
  function random() {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  const table = Float32Array.from({length: 256 * 256}, random);
  function noise(x, y) {
    const u = floor(x), v = floor(y), a = smooth(x - u), b = smooth(y - v);
    const l = u & 255, r = (u + 1) & 255, t = (v & 255) << 8, d = ((v + 1) & 255) << 8;
    return (table[t + l] * (1 - a) + table[t + r] * a) * (1 - b)
      + (table[d + l] * (1 - a) + table[d + r] * a) * b;
  }
  function layer() { return document.createElement('canvas').getContext('2d'); }
  const field = layer(), reflection = layer();
  const drops = Array.from({length: tiers[2].rain}, () =>
    ({x: random(), y: random(), span: random(), speed: .8 + random() * .5}));
  let mist, lamps = [], waterY, waterBottom;
  function resize() {
    if (!photo || !canvas.clientWidth) return;
    quality = tiers[tier];
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio, Math.sqrt(quality.pixels / (width * height)));
    w = canvas.width = Math.round(width * scale);
    h = canvas.height = Math.round(height * scale);
    // Keep in step with styles.css, including the portrait fade and extra 12px of parallax.
    const portrait = matchMedia('(max-width:1000px) and (orientation:portrait)').matches;
    const narrow = matchMedia('(max-width:590px)').matches;
    const low = matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
    const ratio = photo.naturalWidth / photo.naturalHeight;
    sh = portrait ? (narrow ? Math.min(h * .75, scale * 660) : h * .78) : Math.max(h, w / ratio);
    sw = sh * ratio;
    x0 = (w - sw) * (portrait ? (narrow ? .90 : .86) : .5);
    y0 = portrait ? 0 : (h - sh) * (low ? .57 : .47);
    // Keep a warm pool around the windows under the night color grade.
    const lampX = (x0 + sw * .796) / scale - 12;
    const lampY = (y0 + sh * (scene === 'canyon' ? .556 : .592)) / scale - 12;
    const pool = 'radial-gradient(ellipse ' + (sw * .19 / scale) + 'px ' + (sh * .16 / scale)
      + 'px at ' + lampX + 'px ' + lampY + 'px, #0005, #0009 53%, #000)';
    canvas.parentElement.style.setProperty('--studio-light', pool);
    field.canvas.width = quality.field;
    field.canvas.height = Math.round(quality.field * .24);
    mist = field.createImageData(field.canvas.width, field.canvas.height);
    waterY = Math.max(0, Math.round(y0 + sh * (scene === 'lake' ? .69 : .74)));
    waterBottom = Math.min(h, Math.round(y0 + sh));
    lamps = [];
    if (!still && scene !== 'canyon' && waterBottom > waterY) {
      reflection.canvas.width = w;
      reflection.canvas.height = waterBottom - waterY;
      reflection.drawImage(photo, x0, y0 - waterY, sw, sh);
    }
    if (!still && scene === 'city') {
      // Find actual lit window clusters in the photograph, independent of viewport crop.
      const probe = layer();
      probe.canvas.width = 512;
      probe.canvas.height = 288;
      probe.drawImage(photo, 0, 0, 512, 288);
      const pixels = probe.getImageData(0, 0, 512, 288).data;
      for (let j = 12; j < 165; j += 2) {
        for (let i = 45; i < 427; i += 2) {
          if (j > 106 && i > 275) continue;
          const pos = (j * 512 + i) * 4;
          if (pixels[pos] > 130 && pixels[pos] > pixels[pos + 2] && random() < .34) {
            lamps.push([x0 + i * sw / 512, y0 + j * sh / 288, random() * 20]);
          }
        }
      }
    }
    canvas.dataset.quality = still ? 'static' : String(tier);
    paint();
  }

  // The density profiles are anchored to different depth planes and sheared by local wind.
  function fog(center, spread, slope, speed, color, opacity, edge) {
    const width = mist.width, height = mist.height, pixels = mist.data;
    const top = center - spread - Math.abs(slope), range = 2 * (spread + Math.abs(slope));
    const phase = speed * time, drift = .28 * sin(time * .17);
    for (let i = 0; i < width; i++) {
      const u = (i * w / width - x0) / sw;
      const x = 8.6 * u - phase;
      const mass = noise(x * .55, center * 33 + time * .036);
      const heightAtX = center + slope * u + spread * (.72 * mass - .36);
      const fade = smooth(clamp((edge - u) * 6)) * opacity;
      for (let j = 0; j < height; j++) {
        const k = (j * width + i) * 4;
        const v = (top + j * range / height - heightAtX) / spread;
        const weight = 1 - Math.abs(v);
        if (weight <= 0) {
          pixels[k + 3] = 0;
          continue;
        }
        const y = v * 1.6 + drift;
        const curl = noise(x * .8 + y, y + time * .055);
        const a = noise(x + curl, y + 3 * mass);
        const b = noise(x * 2.3 + curl - phase * .31, y * 2.5 + a - time * .06);
        const c = noise(x * 5.9 - b * 2, y * 5.3 + curl * 3);
        const density = clamp((a * .54 + b * .29 + c * .17 - .24) * 1.63);
        pixels[k] = color[0];
        pixels[k + 1] = color[1];
        pixels[k + 2] = color[2];
        pixels[k + 3] = 255 * smooth(weight) * density * fade;
      }
    }
    field.putImageData(mist, 0, 0);
    ctx.drawImage(field.canvas, 0, y0 + top * sh, w, sh * range);
  }

  function water(terrace) {
    const bottom = waterBottom - waterY;
    if (bottom < 1) return;
    ctx.save();
    if (terrace) {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + sh * .9);
      ctx.lineTo(x0 + sw * .62, y0 + sh * .74);
      ctx.lineTo(x0 + sw * .94, y0 + sh * .74);
      ctx.lineTo(x0 + sw, y0 + sh);
      ctx.lineTo(x0, y0 + sh);
      ctx.clip();
    }
    const base = ctx.globalAlpha;
    // Refract strips of the actual reflected lights, progressively wider toward the viewer.
    for (let y = 0; y < bottom;) {
      const depth = y / bottom;
      const band = Math.min(bottom - y, 1 + Math.round(depth * 2));
      const beat = y / sh * 86 - time * 2.2;
      const dx = (sin(beat) + sin(2.73 * beat + 1.43 * time) * .64 + cos(.45 * beat)) * (.42 + depth * 2.8);
      const dy = Math.round((.6 + 1.5 * depth) * sin(beat * 1.85 - .94 * time));
      ctx.globalAlpha = base * (terrace ? .30 : .82) * smooth(clamp(y * 14 / bottom));
      ctx.drawImage(reflection.canvas, 0, y + dy, w, band, dx, waterY + y, w, band);
      y += band;
    }
    ctx.globalAlpha = base;
    ctx.lineWidth = Math.max(.7, sh / 940);
    for (let i = 0; i < quality.field; i++) {
      const d = drops[i];
      const phase = d.span + time * (terrace ? d.speed * 1.35 : d.speed * .37);
      const age = phase % 1;
      const depth = (d.y + floor(phase) * .6517) % 1;
      const pos = (d.x + floor(phase) * .4142) % 1 + .006 * sin(time * .8 + i);
      const x = x0 + pos * sw, y = waterY + bottom * depth;
      if (x < 0 || x > w) continue;
      if (terrace && ((y - y0) / sh < .90 - Math.min(.16, pos * .26) || pos > .94)) continue;
      const glow = pos > .73 && pos < .9;
      ctx.globalAlpha = base * sin(age * Math.PI) * (glow ? .48 : .22);
      if (terrace) {
        const radius = (1 + 12 * age) * (.4 + depth);
        ctx.strokeStyle = '#b4d8e4';
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * .21, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const length = (1 + depth * 1.7) * (.4 + d.span) * sh * .009;
        ctx.fillStyle = glow ? '#ffcf8d' : '#accce2';
        ctx.fillRect(x - length / 2, y + sin(time + i) * 1.3, length, ctx.lineWidth);
      }
    }
    ctx.restore();
  }

  function rain() {
    const base = ctx.globalAlpha;
    const wind = -.123 + .037 * sin(time * .7) + .018 * sin(time * 1.54);
    const speed = Math.min(1000, Math.max(480, h));
    for (let plane = 0; plane < 3; plane++) {
      const length = [9, 18, 36][plane] * speed / 850;
      const density = quality.rain * w / Math.max(h, w);
      const start = Math.floor(density * [0, .56, .88][plane]);
      const end = Math.floor(density * [.56, .88, 1][plane]);
      ctx.lineWidth = [.62, .91, 1.32][plane];
      ctx.strokeStyle = ['#a2dbea40', '#c7e9f550', '#d9edf765'][plane];
      ctx.beginPath();
      for (let i = start; i < end; i++) {
        const d = drops[i];
        const duration = h + 100;
        const s = d.y * duration + time * d.speed * speed * [.42, .78, 1.37][plane];
        const y = s % duration - 50;
        const x = ((d.x + floor(s / duration) * .617) * w + wind * y + w) % w;
        const size = length * (.64 + d.span * .7);
        ctx.moveTo(x, y);
        ctx.lineTo(x + wind * size, y + size);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe3ac';
    for (const [x, y, phase] of lamps) {
      ctx.globalAlpha = base * smooth(clamp(.53 + .47 * sin(time * .51 + phase))) * .6;
      ctx.fillRect(x, y, sw / 600, sh / 540);
    }
    ctx.globalAlpha = base;
  }

  function paint() {
    ctx.clearRect(0, 0, w, h);
    if (still) return;
    ctx.globalAlpha = Math.min(1, transition / .68) * (night ? .98 : .92);
    if (scene === 'lake') {
      water(false);
      fog(.60, .137, -.227, .12, [160, 190, 218], .54, 1.13);
      fog(.682, .084, -.04, .195, [181, 203, 219], .52, .77);
    } else if (scene === 'canyon') {
      const light = ctx.createRadialGradient(x0 + sw * .25, y0 + sh * .54, 1,
        x0 + sw * .25, y0 + sh * .54, sw * (.32 + .07 * sin(time * .27)));
      light.addColorStop(0, 'rgba(255,198,125,' + (.18 + .08 * cos(time * .49)) + ')');
      light.addColorStop(1, 'rgba(255,210,170,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, h);
      fog(.45, .105, -.15, .074, [235, 202, 194], .34, 1.1);
      fog(.634, .118, -.115, .095, [255, 206, 177], .53, .78);
      fog(.83, .096, -.24, .161, [191, 167, 179], .42, .61);
    } else {
      water(true);
      fog(.24, .22, -.18, .09, [138, 170, 187], .22, 1);
      rain();
    }
    ctx.globalAlpha = 1;
  }

  function schedule() {
    if (!task && !still && !document.hidden && photo) task = requestAnimationFrame(step);
  }
  function step(now) {
    task = 0;
    if (still || document.hidden) return;
    const interval = 1000 / quality.fps;
    const elapsed = last ? now - last : interval;
    if (elapsed >= interval - 1) {
      const dt = Math.min(.1, elapsed / 1000);
      time += dt;
      transition += dt;
      last = now;
      const start = performance.now();
      paint();
      // Decoding and the initial cross-fade should not count as sustained overload.
      if (transition > .8 && (performance.now() - start > interval * .45 || elapsed > interval * 1.65)) stressed++;
      if (transition > .8 && ++frames === 48) {
        smoothWindows = stressed < 2 ? smoothWindows + 1 : 0;
        const next = stressed > 9 ? Math.max(0, tier - 1)
          : smoothWindows >= 4 ? Math.min(maxTier, tier + 1) : tier;
        if (tier !== next) {
          tier = next;
          smoothWindows = 0;
          resize();
        }
        stressed = frames = 0;
      }
    }
    schedule();
  }
  function suspend() {
    cancelAnimationFrame(task);
    task = last = 0;
  }
  function sync(prefs, image) {
    const changed = photo !== image || prefs.still !== still;
    if (scene !== prefs.environment) {
      transition = 0;
      frames = stressed = smoothWindows = 0;
    }
    scene = prefs.environment;
    still = prefs.still;
    night = prefs.night;
    photo = image;
    if (still) suspend();
    if (changed) resize();
    schedule();
  }
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : schedule());
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', schedule);
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  return {sync};
}
