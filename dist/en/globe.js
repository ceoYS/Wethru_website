(() => {
  "use strict";
  const canvas = document.querySelector(".en-map canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx || !window.ResizeObserver || !window.IntersectionObserver) {
    const fallback = new Image();
    fallback.src = "korea.webp";
    fallback.alt = "World routes to Seoul, South Korea";
    canvas.replaceWith(fallback);
    return;
  }

  // Natural Earth 1:110m land. Each row stores the occupied longitude intervals
  // on a latitude ring, starting at 76.8° S and moving north in 1.2° steps.
  const coast = [
    [7,20,29,66],
    [8,24,34,72],
    [10,11,14,16,18,27,37,78],
    [19,20,22,23,27,29,40,85],
    [21,22,28,29,30,31,44,65,65,91],
    [30,31,31,33,51,53,53,69,70,96],
    [32,33,33,35,62,64,64,73,75,99],
    [35,36,69,77,80,101],
    [37,38,74,77,86,88,90,91,91,97,97,106],
    [39,40,79,81,96,97,107,108],
    [],
    [45,46],
    [],
    [],
    [],
    [],
    [],
    [],
    [53,54,54,55],
    [53,54,54,56],
    [54,56,56,57],
    [55,58,62,64],
    [56,59],
    [57,62,136,137],
    [59,64],
    [60,65],
    [62,66,203,205],
    [63,64,64,69,207,209],
    [66,71,199,200,214,215],
    [66,72,202,204,218,220],
    [67,75,205,206,224,225],
    [69,76,228,230],
    [70,80,211,212,213,214,232,234],
    [71,82,213,220,236,237],
    [73,83,216,223,239,240],
    [74,84,203,204,217,218,218,227],
    [76,89,138,144,205,212,219,221,221,231],
    [77,90,140,147,208,215,221,234],
    [78,93,142,150,211,238],
    [79,94,143,153,214,241],
    [80,96,144,155,216,244],
    [81,98,145,158,218,247],
    [82,99,146,160,220,249],
    [83,100,147,161,170,171,222,251],
    [84,102,148,165,171,174,224,253],
    [85,107,150,166,172,176,227,255],
    [86,108,151,167,174,177,229,256,268,269],
    [86,109,151,168,175,179,233,257,269,270],
    [87,111,152,170,177,181,237,257],
    [87,112,152,172,178,182,240,259,283,284],
    [86,113,153,175,179,184,243,254,256,260,286,287],
    [85,114,155,177,182,185,245,255,259,262],
    [84,115,156,179,185,187,248,249,251,256,260,262],
    [84,115,157,179,186,187,252,257,261,263],
    [84,116,158,180,255,256,256,257,262,263],
    [84,118,159,181,280,281],
    [84,119,159,181,246,247,250,251,270,272,280,281],
    [84,120,160,181,243,244,246,247,248,249,253,254,265,267,270,271],
    [83,121,160,182,238,243,264,271,279,280],
    [82,120,160,182,237,238,264,272,273,274],
    [82,119,160,183,236,238,249,250,263,271,276,277],
    [83,118,159,183,235,238,245,247,249,250,250,252,255,256,258,259,260,261,261,269,276,277],
    [83,84,84,113,159,184,235,238,242,248,250,252,264,267],
    [83,110,110,112,158,185,234,237,242,248,250,251,251,253,259,262],
    [84,108,158,186,233,237,241,248,250,251],
    [85,109,158,187,233,236,241,249,254,255,257,258],
    [85,108,159,189,232,234,235,237,243,249],
    [86,108,158,189,230,232,234,236,244,248],
    [86,107,143,145,148,149,155,190,229,231,234,236,245,248],
    [85,102,141,151,153,190,233,234,246,247,253,254],
    [85,101,139,191,216,217,232,233,250,251,252,254],
    [80,83,84,100,138,190,215,216,230,232,252,253],
    [78,79,79,81,86,89,90,98,137,190,211,213,214,215,229,230,235,236,249,250],
    [78,80,86,89,90,92,136,184,186,190,210,213,229,230,233,236,248,249,249,250,250,251],
    [76,79,88,89,134,182,188,189,208,212,227,228,231,236],
    [76,79,133,181,182,183,207,212,226,228,228,235,244,245,246,247],
    [72,79,132,179,181,186,206,211,225,234],
    [70,78,132,177,179,187,204,209,223,232,241,243],
    [64,74,131,175,178,187,202,210,219,221,222,230,240,242],
    [62,73,81,83,86,87,90,91,130,173,176,188,201,209,218,227,238,240],
    [19,20,60,66,71,73,85,88,129,171,174,187,199,209,216,225,227,229],
    [58,65,70,73,81,83,128,170,172,186,198,209,213,224],
    [17,18,58,64,78,80,127,169,170,186,194,208,211,224,224,227],
    [57,64,75,78,126,167,169,185,192,209,209,228],
    [53,54,56,63,126,165,167,181,189,227,229,230],
    [54,63,125,162,164,174,174,175,182,183,186,226,227,228],
    [51,52,53,62,74,75,124,160,162,173,178,225],
    [49,50,52,62,72,74,124,158,160,170,172,223],
    [48,49,50,62,72,73,124,156,156,157,157,167,169,221],
    [47,48,49,66,69,70,70,72,124,166,167,218],
    [46,47,48,71,122,141,143,149,150,152,153,216],
    [45,70,120,137,141,143,151,212,219,220],
    [44,71,120,133,150,209,216,217,218,219],
    [41,71,119,131,148,205,210,211,214,219],
    [40,71,122,129,146,203,207,209,214,217],
    [39,69,114,119,126,127,129,130,134,135,138,153,156,199,200,201,204,206,212,214],
    [38,68,68,69,112,118,128,129,132,133,135,150,153,195,200,202,209,210],
    [37,68,110,116,121,122,126,127,129,131,133,148,150,193,194,195,196,198,206,207],
    [36,68,108,114,119,120,123,125,126,129,130,131,132,145,147,148,148,190,191,196,202,203],
    [35,68,106,114,117,118,119,121,124,129,133,134,138,142,144,145,145,193,199,200],
    [34,67,104,112,116,118,120,127,134,139,141,190,191,192,195,198],
    [34,67,68,70,107,115,117,125,130,135,137,188,192,193],
    [33,70,105,113,114,123,125,126,127,133,136,186],
    [32,66,66,67,68,69,72,73,102,124,125,132,133,182,184,185],
    [31,32,33,62,62,65,68,71,98,179,180,181],
    [30,31,31,61,64,65,67,69,98,175],
    [28,29,29,64,65,66,93,94,97,171,171,172],
    [27,52,53,64,91,94,95,166,167,168,174,175],
    [24,25,26,50,51,63,86,88,89,92,93,162,162,163,169,171],
    [23,24,25,48,50,61,84,86,87,88,93,95,96,156,156,157,165,167],
    [8,9,24,47,49,58,84,85,90,91,91,92,96,151,160,163],
    [10,11,22,43,48,55,81,82,87,89,89,91,93,147,155,159],
    [10,11,12,13,21,40,47,53,78,79,79,80,86,88,92,144,151,154],
    [8,9,9,10,10,12,18,38,44,49,50,51,80,82,83,85,88,139,147,148],
    [7,12,12,14,16,36,43,47,48,49,78,83,85,86,88,140,143,144,146,147],
    [6,12,12,35,42,44,53,56,75,80,82,136,137,138,139,143],
    [6,34,41,42,43,44,51,54,72,77,78,133,133,138],
    [7,33,35,36,40,42,42,43,48,52,70,74,75,133],
    [2,3,5,33,34,35,37,41,46,50,56,59,68,72,73,77,77,78,79,128],
    [0,1,1,4,5,32,36,38,39,40,43,49,53,54,55,57,66,70,70,73,75,122],
    [0,2,6,30,30,32,35,38,41,48,63,72,74,82,82,116],
    [0,1,5,21,22,23,25,26,27,29,29,31,33,35,39,47,60,67,71,72,72,74,74,76,77,78,78,110],
    [5,12,14,16,16,17,17,18,19,24,24,25,25,26,28,29,31,33,37,38,38,46,58,62,62,63,73,74,74,100,100,101,103,105],
    [6,8,17,21,23,25,25,31,36,43,43,44,57,58,65,66,68,70,70,86,86,94],
    [15,16,16,19,19,20,21,22,24,28,33,41,60,61,65,66,66,67,67,68,68,80,83,86],
    [14,16,18,19,21,22,22,23,23,24,31,38,57,58,63,73,74,75],
    [13,14,28,37,53,54,60,66],
    [14,15,15,16,17,18,20,21,26,34,50,51,57,62,67,68],
    [12,13,16,17,18,20,21,31,54,56],
    [12,13,17,18,19,28,34,35,35,36],
    [14,15,15,17,18,26,30,32,43,44,44,45],
    [12,13,14,16,16,23,28,29,38,39],
    [11,14,15,20,20,21],
    [11,13,15,17],
    [],
    []
  ];
  const { sin, cos, PI } = Math;
  const rad = PI / 180;
  const tilt = 24 * rad;
  const north = sin(tilt), up = cos(tilt);
  const cx = 330, cy = 300, radius = 249;
  const xyz = (lon, lat) => [
    cos(lat * rad) * sin(lon * rad), sin(lat * rad), cos(lat * rad) * cos(lon * rad)
  ];
  const rings = [];
  coast.forEach((runs, row) => {
    const lat = (row - 64) * 1.2;
    const dots = [];
    const step = 360 / Math.round(300 * cos(lat * rad));
    for (let i = 0; i < runs.length; i += 2) {
      for (let j = runs[i]; j < runs[i + 1]; j++) dots.push(...xyz(j * step - 180, lat));
    }
    if (dots.length) {
      const light = Math.max(.28, 1 - Math.abs(lat - 36) / 96);
      rings.push({ land: Float32Array.from(dots), color: `rgba(139,195,255,${light})` });
    }
  });
  const grid = [];
  for (let lon = 0; lon < 360; lon += 15) {
    grid.push(Array.from({ length: 61 }, (_, i) => xyz(lon, i * 3 - 90)));
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    grid.push(Array.from({ length: 121 }, (_, i) => xyz(i * 3, lat)));
  }

  const seoul = xyz(126.978, 37.5665);
  const cities = [
    ["New York", -74.006, 40.7128], ["London", -0.1276, 51.5072],
    ["Tokyo", 139.6917, 35.6895], ["Singapore", 103.8198, 1.3521],
    ["Sydney", 151.2093, -33.8688], ["Delhi", 77.209, 28.6139]
  ];
  // Interpolate on the great circle and raise each route above the sphere.
  const routes = cities.map(([, lon, lat]) => {
    const start = xyz(lon, lat);
    const angle = Math.acos(start.reduce((d, v, i) => d + v * seoul[i], 0));
    return Array.from({ length: 81 }, (_, i) => {
      const t = i / 80;
      const lift = 1 + Math.sin(PI * t) * Math.min(.185, angle * .34);
      return start.map((v, k) => lift *
        (v * sin((1 - t) * angle) + seoul[k] * sin(t * angle)) / sin(angle));
    });
  });

  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const controls = canvas.parentElement.querySelector("figcaption");
  const toggle = controls.querySelector(".motion-button");
  const locate = controls.querySelector(".locate-button");
  const picker = controls.querySelector("select");
  cities.forEach(([name], i) => picker.add(new Option(name + " → Seoul", String(i))));
  let selected = -1;
  let paused = media.matches, visible = false, frame = 0, lastTime = 0, elapsed = 0;
  let angle = 115 * rad, drag = null;
  let s, c, x, y;
  function project(point) {
    const z = point[2] * c + point[0] * s;
    x = point[0] * c - point[2] * s;
    y = z * north - point[1] * up;
    const shown = z * up + point[1] * north >= 0 || x*x + y*y > 1.00001;
    x = cx + x * radius;
    y = cy + y * radius;
    return shown;
  }

  function path(points, end = points.length, start = 0) {
    let drawing = false;
    for (let i = start; i < end; i++) {
      if (!project(points[i])) { drawing = false; continue; }
      if (drawing) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      drawing = true;
    }
  }

  function light(size) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(.28, "#80c8ffad");
    gradient.addColorStop(1, "#2a70ff00");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
    ctx.beginPath();
    ctx.arc(x, y, size * .17, 0, PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
  }

  function draw() {
    s = sin(angle);
    c = cos(angle);
    ctx.clearRect(0, 0, 660, 600);
    ctx.beginPath();
    for (const line of grid) path(line);
    ctx.lineWidth = .7;
    ctx.strokeStyle = "#85bcff30";
    ctx.stroke();
    for (const { land, color } of rings) {
      ctx.fillStyle = color;
      for (let i = 0; i < land.length; i += 3) {
        const z = land[i + 2] * c + land[i] * s;
        const depth = z * up + land[i + 1] * north;
        if (depth <= 0) continue;
        const size = .85 + depth * 2.1;
        const px = cx + radius * (land[i] * c - land[i + 2] * s);
        const py = cy + radius * (z * north - land[i + 1] * up);
        ctx.fillRect(px - size / 2, py - size / 2, size, size);
      }
    }
    ctx.lineCap = "round";
    routes.forEach((route, i) => {
      if (selected >= 0 && selected !== i) return;
      ctx.beginPath();
      path(route);
      ctx.lineWidth = 1.45;
      ctx.strokeStyle = "#a4d5ffac";
      ctx.stroke();
      const head = Math.floor(((elapsed / 3.4 + i * .37 + .2) % 1) * 80);
      ctx.beginPath();
      path(route, head + 1, Math.max(head - 9, 0));
      ctx.strokeStyle = "#dff7ff";
      ctx.lineWidth = 2;
      ctx.stroke();
      if (project(route[head])) light(11);
      if (project(route[0])) light(selected === i ? 24 : 14);
    });
    if (project(seoul)) {
      light(40);
      for (const edge of [14, 23]) {
        ctx.beginPath();
        ctx.arc(x, y, edge, 0, 2 * PI);
        ctx.strokeStyle = edge === 14 ? "#cde7ff" : "#9cd6ff7a";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    } else {
      x = cx; y = 550;
    }
    const dx = x > 475 ? "calc(-100% - 16px)" : "16px";
    locate.style.transform = "translate(" + (x * scale) + "px," + (y * scale) + "px) translate(" + dx + ", -50%)";
  }

  let scale;
  function resize() {
    const width = canvas.getBoundingClientRect().width;
    if (!width) return;
    scale = width / 660;
    const pixels = Math.min(1.7, devicePixelRatio) * scale;
    canvas.width = Math.round(660 * pixels);
    canvas.height = Math.round(600 * pixels);
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
    draw();
  }
  function tick(time) {
    const dt = lastTime ? Math.min(.05, (time - lastTime) / 1000) : 0;
    lastTime = time;
    elapsed += dt;
    // Keep the destination in view while the Earth turns. Drag to see the far side.
    if (selected === -1) angle = (115 + 38 * sin(elapsed * .128)) * rad;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
    toggle.setAttribute("aria-label", paused ? "Play rotation" : "Pause rotation");
    toggle.classList.toggle("paused", paused);
  }
  function center() {
    angle = 115 * rad;
    elapsed = 0;
    picker.value = "";
    selected = -1;
    draw();
  }
  picker.addEventListener("change", () => {
    if (!picker.value) {
      center();
      return;
    }
    selected = Number(picker.value);
    const longitude = cities[selected][1];
    // Choose the near midpoint even when the route crosses the date line.
    angle = (126.978 + ((longitude - 126.978 + 540) % 360 - 180) / 2) * rad;
    elapsed = 1;
    draw();
  });
  function turn(value) {
    paused = true;
    schedule();
    angle = value;
    draw();
  }
  toggle.addEventListener("click", () => {
    if (paused && selected === -1) center();
    paused = !paused;
    schedule();
  });
  locate.addEventListener("click", center);
  canvas.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    turn(angle + (e.key === "ArrowLeft" ? 1 : -1) * 12 * rad);
  });
  canvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { x: e.clientX, angle, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id || Math.abs(e.clientX - drag.x) < 3) return;
    turn(drag.angle - (e.clientX - drag.x) / (radius * scale));
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  media.addEventListener("change", () => { paused = media.matches; schedule(); });
  document.addEventListener("visibilitychange", schedule);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(canvas);
  canvas.tabIndex = 0;
  resize();
  controls.hidden = false;
  schedule();
})();
