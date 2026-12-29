'use strict';

// A dependency-free, original offshore training model. Coordinates are visual
// scene coordinates only. No equipment dimensions or locations are inferred.
const TwinOffshore = (() => {
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (p) => p.map((c) => c / Math.sqrt(dot(p, p)));
  const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
  const vertical = [0, 1, 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  const palette = { cream: 0xf4f5e9, gold: 0xfcb839, rust: 0xe25d2b, steel: 0x879daa,
    dark: 0x243d52, blue: 0x126993, teal: 0x157874, black: 0x192b37 };
  // Interleaved vertices carry position, pre-lit color, flow channel and
  // distance along pipe. GPU animation never changes engineering values.
  function mesh(mode) {
    const { cream, gold, rust, steel, dark, blue, teal, black } = palette;
    const data = [];
    const sun = unit([-.35, .9, .48]);
    function surface(c, n, flow = 0) {
      const exposure = .63 + .39 * Math.max(0, dot(n, sun)) + .12 * n[1] + .055 * n[0];
      return [c >> 16, (c >> 8) & 255, c & 255].map((v) => v * exposure / 255).concat(flow);
    }
    function tri(a, b, c, shade, da = 0, db = 0, dc = 0) {
      data.push(...a, ...shade, da, ...b, ...shade, db, ...c, ...shade, dc);
    }
    function box(x, y, z, w, h, depth, color) {
      const p = [x, y, z], lengths = [w / 2, h / 2, depth / 2];
      for (let i = 0; i < 3; i++) {
        for (const sign of [-1, 1]) {
          const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
          const center = add(p, axes[i], lengths[i] * sign);
          const j = (i + 1) % 3, k = (i + 2) % 3;
          const shade = surface(color, axes[i].map((v) => v * sign));
          const pt = (s, t) => add(add(center, axes[j], s * lengths[j]), axes[k], t * lengths[k]);
          const a = pt(-1, -1), b = pt(1, -1), c = pt(1, 1), d = pt(-1, 1);
          tri(a, b, c, shade);
          tri(a, c, d, shade);
        }
      }
    }
    function tube(a, b, r, color, sides = 6, flow = 0) {
      const delta = add(b, a, -1), length = Math.sqrt(dot(delta, delta));
      if (!length) return;
      const axis = unit(delta);
      const u = unit(cross(axis, Math.abs(axis[1]) > .95 ? [1, 0, 0] : vertical));
      const v = cross(axis, u);
      const point = (i) => {
        const angle = i * Math.PI * 2 / sides;
        return add(u.map((c) => c * Math.cos(angle)), v, Math.sin(angle));
      };
      const start = surface(color, axis.map((v) => -v), flow), end = surface(color, axis, flow);
      for (let i = 0; i < sides; i++) {
        const n = point(i), m = point(i + 1);
        const p = add(a, n, r), q = add(b, n, r), s = add(a, m, r), t = add(b, m, r);
        const shade = surface(color, point(i + .5), flow);
        tri(p, q, s, shade, 0, length, 0);
        tri(q, t, s, shade, length, length, 0);
        tri(a, p, s, start);
        tri(b, q, t, end, length, length, length);
      }
    }
    function post(x, z, y0, y1, radius, c, count = 8) {
      tube([x, y0, z], [x, y1, z], radius, c, count);
    }
    function route(points, c, flow, radius = .21) {
      for (let i = 1; i < points.length; i++) {
        tube(points[i - 1], points[i], radius, c, 10, flow);
        const [x, y, z] = points[i];
        box(x, y, z, 2.1 * radius, 2.1 * radius, 2.1 * radius, dark);
      }
    }
    function railing(x, z, dx, dz, y = 0) {
      const steps = Math.ceil(Math.hypot(dx, dz) / 2.8);
      for (let i = 0; i <= steps; i++) post(x + dx * i / steps, z + dz * i / steps, y, y + 1.12, .055, gold, 4);
      for (const h of [.52, 1.12]) tube([x, y + h, z], [x + dx, y + h, z + dz], .055, gold, 4);
    }
    function cabin(x, z, width, depth, base, c) {
      box(x, base + 1.6, z, width, 3.2, depth, c);
      box(x, base + 3.25, z, width + .4, .21, depth + .4, cream);
      for (let i = 1; i < width / 1.9; i++)
        box(x - width / 2 + i * 1.9, base + 1.9, z + depth / 2, 1.36, 1.05, .1, black);
      for (let i = 1; i < depth / 1.9; i++)
        box(x + width / 2, base + 1.9, z - depth / 2 + i * 1.9, .1, 1.05, 1.36, black);
    }
    function tank(x, z, r, h, c) {
      post(x, z, 0, .35, r + .25, dark, 18);
      post(x, z, .35, h, r, cream, 24);
      for (const y of [1, h - 1.3]) post(x, z, y, y + .48, r + .035, c, 24);
      post(x, z, h, h + .32, r * .36, steel, 12);
      for (const dx of [-.36, .36]) post(x + dx, z + r + .09, .35, h + .7, .06, gold);
      for (let y = .6; y < h + .7; y += .46) box(x, y, z + r + .09, .7, .06, .065, dark);
    }
    function pump(x, z) {
      box(x, .35, z, 3.9, .68, 1.9, dark);
      tube([x - 1.6, 1.36, z], [x + .6, 1.36, z], .7, teal, 12);
      for (let i = 0; i < 6; i++)
        tube([x - i * .25, 1.36, z], [x - i * .25 - .08, 1.36, z], .76, steel, 12);
      post(x + 1.25, z, .68, 2.16, .68, blue);
      tube([x + .8, 1.36, z], [x + .1, 1.36, z], .3, gold);
    }
    // Jacket, service deck, bracing and guarded perimeter.
    box(0, -1, 0, 42, 1.65, 28, dark);
    box(0, -.13, 0, 42.4, .26, 28.4, 0x6a8188);
    for (const z of [-11, 11]) {
      for (const x of [-17, -6, 6, 17]) {
        post(x, z, -8, -1, 1.18, gold);
        post(x, z, -7, -5.9, 1.23, black);
      }
      for (const x of [-17, -6, 6]) {
        tube([x, -6.8, z], [x + 11.2, -1.1, z], .26, gold);
        tube([x, -1.1, z], [x + 11.2, -6.8, z], .26, gold);
      }
    }
    for (const s of [-1, 1]) {
      for (const y of [-.34, -1.6]) {
        box(0, y, s * 14, 42, .18, .25, gold);
        box(s * 21, y, 0, .25, .18, 28, gold);
      }
      railing(-21, 14 * s, 42, 0);
      railing(21 * s, -14, 0, 28);
      for (let x = -20; x < 21; x += 2)
        box(x, -.95, s * 14.02, .18, 1.3, .2, steel);
      for (let z = -13; z < 14; z += 2)
        box(s * 21.02, -.95, z, .2, 1.3, .18, steel);
      box(0, .015, s * 12.2, 38, .02, .12, gold);
    }
    for (const x of [-18, -9, 3, 18]) box(x, .016, 0, .12, .02, 24, cream);
    // Living quarters, radio mast and raised helideck.
    cabin(-15, -5, 10, 12, .04, cream);
    cabin(-15, -5, 10, 12, 3.4, rust);
    cabin(-15, -5, 10, 12, 6.76, cream);
    railing(-20, 1, 10, 0, 10.15);
    post(-11, -6, 10, 16, .12, steel);
    for (const y of [13.8, 14.6, 15.4]) box(-11, y, -6, 1.96, .08, .08, cream);
    post(-11, -6, 16, 16.3, .15, rust);
    for (const x of [-20, -13]) for (const z of [3, 11])
      post(x, z, 0, 5.9, .31, gold);
    post(-17, 7, 5.8, 6.12, 7.8, gold, 8);
    post(-17, 7, 6.12, 6.21, 7.5, teal, 8);
    post(-17, 7, 6.21, 6.24, 5.4, cream, 32);
    post(-17, 7, 6.24, 6.27, 5.05, teal, 32);
    for (const x of [-18.45, -15.55]) box(x, 6.3, 7, .72, .06, 5.2, gold);
    box(-17, 6.3, 7, 3, .06, .74, gold);
    // Trussed derrick with machinery floor, crown and travelling block.
    const drilling = mode === 'drilling';
    const x0 = -3, z0 = -1.8;
    box(x0, .7, z0, 9, 1.4, 9, dark);
    box(x0, 1.46, z0, 9.4, .22, 9.4, gold);
    for (let i = 0; i < 6; i++) {
      const y = 1.55 + 4.08 * i, r = 4 - .44 * i;
      const c = i === 3 || i === 5 ? rust : cream;
      const corner = (j, k = 0) => {
        const size = r - k * .44;
        return [x0 + (j % 4 < 2 ? -size : size), y + 4.08 * k,
          z0 + ([0, 3].includes(j % 4) ? size : -size)];
      };
      for (let j = 0; j < 4; j++) {
        tube(corner(j), corner(j, 1), .22, c);
        tube(corner(j), corner(j + 1), .15, c);
        tube(corner(j), corner(j + 1, 1), .105, c);
        tube(corner(j + 1), corner(j, 1), .105, c);
      }
    }
    box(x0, 26.2, z0, 3.6, .75, 3.6, rust);
    railing(x0 - 1.72, z0 + 1.68, 3.44, 0, 26.6);
    box(x0, 17.8, z0, 6.8, .3, 6.8, steel);
    railing(x0 - 3.25, z0 + 3.26, 6.5, 0, 17.96);
    for (const x of [-3.45, -2.55]) post(x, z0, 13.26, 26.1, .05, black);
    box(x0, 12.6, z0, 1.5, 2.1, 1.6, gold);
    tube([x0, 11.6, z0], [x0, .6, z0], .29, steel, 10, drilling ? 5 : 0);
    for (let i = 0; i < 6; i++) post(x0, z0, 1.55 + i * .5, 1.87 + i * .5, i % 2 ? .75 : 1.1, blue);
    // Crane boom, suspended cable and hook on starboard side.
    post(13.5, -9.2, 0, 8.8, 1.45, gold, 12);
    box(12, 9.2, -9.2, 6, 2.35, 3.55, gold);
    box(13, 9.95, -7.4, 2.9, 1.24, .14, black);
    for (let i = 0; i < 5; i++) {
      const x = 13.5 + i * 3.8, y = 9.2 + i * 2.5;
      for (const z of [-9.8, -8.6]) {
        tube([x, y, z], [x + 3.8, y + 2.5, z], .125, gold);
        tube([x + 3.8, y + 2.5, z], [x, y + 1.8, -9.2], .09, gold);
        tube([x, y, z], [x, y + 1.8, -9.2], .09, gold);
      }
      tube([x, y + 1.8, -9.2], [x + 3.8, y + 4.3, -9.2], .14, gold);
    }
    tube([9.5, 10.2, -9.2], [13.5, 15, -9.2], .12, gold);
    tube([13.5, 15, -9.2], [32.5, 23.5, -9.2], .06, black);
    post(32.5, -9.2, 9, 23.5, .05, black);
    box(32.5, 9, -9.2, .6, 1.3, .68, rust);
    // Train and phase routing. Only observed channels receive flow colors.
    pump(-4, 7.6);
    pump(1, 7.6);
    tank(7.1, .7, 2.1, 8.3, gold);
    tank(14.8, 3.3, 2.8, 6.5, teal);
    tank(12.4, 9.45, 2.35, 5.2, blue);
    const path = (pts, c, id) => route(pts, c, drilling ? 0 : id);
    path([[-3, 3.5, -1.8], [-3, 3.5, 5.2], [6.9, 3.5, 5.2], [6.9, 3.5, .7]], steel, 4);
    path([[7.1, 8.3, .7], [7.1, 9.2, .7], [7.1, 9.2, -7.7], [7.1, .4, -7.7]], gold, 2);
    path([[9, 3.9, .7], [11.2, 3.9, .7], [11.2, 3.9, 3.3], [14.8, 3.9, 3.3]], teal, 1);
    path([[7.1, .86, .7], [7.1, .86, 9.45], [12.4, .86, 9.45]], blue, 3);
    for (const x of [-.1, 4]) {
      box(x, 3.5, 5.2, .8, .82, .8, rust);
      post(x, 5.2, 3.5, 4.52, .085, steel);
      post(x, 5.2, 4.52, 4.67, .51, rust, 10);
    }
    return new Float32Array(data);
  }
  const cameraUniforms = `uniform vec3 eye, lookDir, rightDir, upDir;
    uniform vec2 focal;
    uniform mediump float tick;`;
  const skyVertex = `attribute vec2 clip;
    varying vec2 uv;
    void main(){ uv=clip; gl_Position=vec4(clip,1.,1.); }`;
  // Full-screen ray/sea intersection. The moving normal field is decorative
  // and carries no sea-state or drilling-fluid information.
  const skyFragment = `precision highp float;
    ${cameraUniforms}
    varying vec2 uv;
    void main(){
      vec3 ray=normalize(lookDir + rightDir*uv.x/focal.x + upDir*uv.y/focal.y);
      vec3 haze=vec3(.76,.88,.95);
      vec3 sky=mix(haze,vec3(.16,.48,.75),pow(clamp(ray.y*1.35,0.,1.),.65));
      vec3 sun=normalize(vec3(-.45,.28,-.84));
      float light=max(0.,dot(ray,sun));
      sky+=vec3(1.,.9,.65)*(.38*pow(light,38.)+.95*pow(light,1100.));
      if(ray.y<-.001){
        float dist=(eye.y+7.)/-ray.y;
        vec2 pos=eye.xz + dist*ray.xz;
        float phase=pos.x*.56 + pos.y*1.09 + tick*.56;
        float ripple=sin(phase)*.045 + cos(phase*1.48+pos.x*.92-tick*.7)*.019;
        ripple+=sin(pos.y*5.2 + sin(pos.x*1.23+tick*.42)*2.1)*.016;
        vec3 n=normalize(vec3(.018*cos(phase+tick),1.,ripple));
        float sparkle=pow(max(0.,dot(reflect(ray,n),sun)),110.);
        vec3 sea=mix(vec3(.025,.28,.39),vec3(.12,.54,.63),clamp(-ray.y+ripple*1.6,0.,1.));
        sea+=vec3(.94,.88,.61)*sparkle*.68 + vec3(.3,.64,.77)*(ripple+.02);
        float shadow=1.-smoothstep(.9,1.2,max(abs(pos.x-3.)/21.,abs(pos.y+4.)/14.));
        sea*=1.-.49*shadow;
        sky=mix(sea,haze,smoothstep(50.,540.,dist)*.9);
      }
      gl_FragColor=vec4(sky,1.);
    }`;
  const rigVertex = `attribute vec3 position;
    attribute vec4 shade;
    attribute float offset;
    ${cameraUniforms}
    varying mediump vec3 tint;
    varying mediump float channel, distanceAlong;
    void main(){
      vec3 p=position-eye;
      float z=dot(p,lookDir);
      gl_Position=vec4(dot(p,rightDir)*focal.x,dot(p,upDir)*focal.y,z*1.0002-.2,z);
      tint=shade.rgb;
      channel=shade.a;
      distanceAlong=offset;
    }`;
  const rigFragment = `precision mediump float;
    uniform mediump float tick;
    uniform vec4 phases;
    uniform float spin;
    varying mediump vec3 tint;
    varying mediump float channel, distanceAlong;
    void main(){
      vec3 color=tint;
      if(channel>.5){
        vec3 indicator=vec3(0.);
        if(channel<1.5) indicator=phases.x*vec3(.2,1.,.63);
        else if(channel<2.5) indicator=phases.y*vec3(1.,.74,.25);
        else if(channel<3.5) indicator=phases.z*vec3(.26,.7,1.);
        else if(channel<4.5) indicator=phases.w*vec3(.54,1.,.96);
        else indicator=spin*vec3(1.,.77,.31);
        float wave=step(.37,fract(distanceAlong*.6-tick));
        color+=indicator*(.17+.52*wave);
      }
      gl_FragColor=vec4(color,1.);
    }`;

  function renderer(gl, mode) {
    const programs = [], buffers = [];
    const shader = (type, text) => {
      const id = gl.createShader(type);
      gl.shaderSource(id, text);
      gl.compileShader(id);
      if (!gl.getShaderParameter(id, gl.COMPILE_STATUS)) {
        gl.deleteShader(id);
        throw Error('3D shader unavailable.');
      }
      return id;
    };
    function drawCall(vertex, fragment, data, attributes) {
      const prog = gl.createProgram(), buffer = gl.createBuffer();
      programs.push(prog);
      buffers.push(buffer);
      for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const code = shader(type, src);
        gl.attachShader(prog, code);
        gl.deleteShader(code);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error('3D program unavailable.');
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const inputs = attributes.map(([key, size]) => [gl.getAttribLocation(prog, key), size]);
      const stride = inputs.reduce((s, [, size]) => s + size, 0), count = data.length / stride;
      const names = ['eye', 'lookDir', 'rightDir', 'upDir', 'focal', 'tick', 'phases', 'spin'];
      const u = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(prog, name)]));
      return (camera, tick, flow) => {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        let offset = 0;
        for (const [loc, size] of inputs) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
          offset += size;
        }
        gl.uniform3fv(u.eye, camera.eye);
        gl.uniform3fv(u.lookDir, camera.look);
        gl.uniform3fv(u.rightDir, camera.right);
        gl.uniform3fv(u.upDir, camera.up);
        gl.uniform2fv(u.focal, camera.focal);
        gl.uniform1f(u.tick, tick);
        if (u.phases !== null) {
          gl.uniform4f(u.phases, +flow.oil, +flow.gas, +flow.water, +flow.feed);
          gl.uniform1f(u.spin, +flow.spin);
        }
        gl.drawArrays(gl.TRIANGLES, 0, count);
        for (const [loc] of inputs) gl.disableVertexAttribArray(loc);
      };
    }
    const release = () => {
      programs.forEach((id) => gl.deleteProgram(id));
      buffers.forEach((id) => gl.deleteBuffer(id));
    };
    try {
      const sky = drawCall(skyVertex, skyFragment, new Float32Array([-1,-1, 3,-1, -1,3]), [['clip', 2]]);
      const rig = drawCall(rigVertex, rigFragment, mesh(mode), [['position', 3], ['shade', 4], ['offset', 1]]);
      return {
        draw(camera, tick, flow) {
          gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.disable(gl.DEPTH_TEST);
          sky(camera, tick, flow);
          gl.enable(gl.DEPTH_TEST);
          rig(camera, tick, flow);
        },
        release,
      };
    } catch (error) {
      release();
      throw error;
    }
  }

  // Camera conventions are +Y up, -Z forward. The orbit pivot is converted
  // into a free-flight eye on the first keyboard move to avoid a position jump.
  function basis(pose, aspect) {
    const { yaw, pitch, radius, pivot } = pose;
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const look = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const up = cross(right, look);
    const eye = add(pivot, look, -radius);
    const focal = Math.min(1.91, 1.68 * aspect);
    return { right, look, up, eye, focal: [focal / aspect, focal] };
  }
  function preset(name) {
    switch (name) {
      case 'deck': return { pivot: [4, 2.05, 11.6], yaw: -.54, pitch: .19, radius: 0 };
      case 'floor': return { pivot: [-3, 5, -1.8], yaw: .05, pitch: -.22, radius: 15 };
      case 'plant': return { pivot: [10.4, 3.1, 3.1], yaw: -.72, pitch: -.53, radius: 21 };
      default: return { pivot: [1.5, 7.2, 0], yaw: -.54, pitch: -.32, radius: 56 };
    }
  }
  function mount(site, mode) {
    const stage = site.closest('.twStage');
    const panel = document.createElement('div');
    panel.className = 'twOcean';
    panel.innerHTML = `<div class="twCamera">
      <button type="button" data-view="home">Overview</button>
      <button type="button" data-view="deck">On deck</button>
      <button type="button" data-view="floor">Drill floor</button>
      <button type="button" data-view="plant">Separation</button>
      <button type="button" data-view="cut">Cutaway</button>
      <button type="button" data-view="full" aria-label="Toggle fullscreen">⛶</button></div>
      <div class="twCanvasWrap">
      <div class="twHUD"><span></span><strong></strong><small></small></div>
      <canvas tabindex="0" aria-label="Offshore platform. Drag to look, use W A S D to move and Q E to lower or raise the camera."></canvas></div>
      <div class="twFlight">Drag to look · W A S D to move · Q / E for height
        <button type="button" aria-label="Zoom out" data-zoom="-1">−</button>
        <button type="button" aria-label="Zoom in" data-zoom="1">+</button>
      </div>`;
    const canvas = panel.querySelector('canvas');
    const hud = panel.querySelector('.twHUD');
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) return null; // The SVG view and all readings remain available.
    const renderer3d = renderer(gl, mode);
    const svg = site.querySelector('svg');
    site.prepend(panel);
    let pose = preset('home'), cut = false, frame = 0, previous = 0, dirty = true;
    let pointer = null, flow = { oil: false, gas: false, water: false, feed: false, spin: false }, active = true;
    const keys = new Set(), reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const zoom = (sign) => {
      if (pose.radius) pose.radius = clamp(pose.radius * Math.exp(-sign * .18), 6, 115);
      else pose.pivot = add(pose.pivot, basis(pose, 1).look, sign);
      dirty = true;
    };
    const highlight = (view) => {
      for (const b of panel.querySelectorAll('[data-view]')) {
        if (b.dataset.view !== 'full') b.setAttribute('aria-pressed', String(b.dataset.view === view));
      }
    };
    function change(view) {
      if (view === 'full') {
        if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
        else stage.requestFullscreen().catch(() => { panel.querySelector('[data-view=full]').hidden = true; });
        return;
      }
      cut = view === 'cut';
      site.classList.toggle('twSlice', cut);
      svg.style.display = cut ? '' : 'none';
      highlight(view);
      if (!cut) pose = preset(view);
      dirty = true;
    }
    if (!document.fullscreenEnabled) panel.querySelector('[data-view=full]').hidden = true;
    for (const b of panel.querySelectorAll('[data-view]')) b.onclick = () => change(b.dataset.view);
    for (const b of panel.querySelectorAll('[data-zoom]')) b.onclick = () => zoom(+b.dataset.zoom);
    canvas.onpointerdown = (e) => {
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      pointer = [e.clientX, e.clientY, e.pointerId];
    };
    canvas.onpointermove = (e) => {
      if (!pointer || e.pointerId !== pointer[2]) return;
      pose.yaw -= (e.clientX - pointer[0]) * .006;
      pose.pitch = clamp(pose.pitch + (e.clientY - pointer[1]) * .006, -1.44, pose.radius ? .08 : 1.44);
      pointer = [e.clientX, e.clientY, e.pointerId];
      dirty = true;
    };
    canvas.onlostpointercapture = () => { pointer = null; };
    canvas.onwheel = (e) => {
      if (document.activeElement !== canvas) return;
      e.preventDefault();
      zoom(-Math.sign(e.deltaY));
    };
    canvas.onkeydown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !/^[wasdeq]$/i.test(e.key)) return;
      keys.add(e.key.toLowerCase());
      e.preventDefault();
    };
    canvas.onkeyup = (e) => keys.delete(e.key.toLowerCase());
    canvas.onblur = () => keys.clear();
    const visible = new IntersectionObserver((entries) => { active = !!entries[0]?.isIntersecting; });
    visible.observe(site);
    const abandon = new MutationObserver(() => { if (!site.isConnected) dispose(); });
    abandon.observe(document.body, { childList: true, subtree: true });
    let ended = false;
    function dispose() {
      if (ended) return;
      ended = true;
      cancelAnimationFrame(frame);
      visible.disconnect();
      abandon.disconnect();
      renderer3d.release();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      panel.remove();
      site.classList.remove('twSlice');
      svg.style.display = '';
    }
    canvas.addEventListener('webglcontextlost', dispose, { once: true });
    function tick(now) {
      if (ended || !site.isConnected) return dispose();
      frame = requestAnimationFrame(tick);
      if (!active || cut || document.hidden || now - previous < 32) return;
      const dt = Math.min(.1, (now - previous) / 1000);
      previous = now;
      const ratio = Math.min(1.5, window.devicePixelRatio || 1);
      const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
        dirty = true;
      }
      if (!dirty && reduced.matches && !keys.size) return;
      if (keys.size) {
        const camera = basis(pose, width / height);
        const axis = (a, b) => 8 * dt * (Number(keys.has(a)) - Number(keys.has(b)));
        pose.pivot = add(add(add(camera.eye, camera.look, axis('w', 's')),
          camera.right, axis('d', 'a')), vertical, axis('e', 'q'));
        pose.radius = 0;
      }
      pose.pivot = pose.pivot.map((v, i) => clamp(v, i === 1 ? -4 : -90, 90));
      renderer3d.draw(basis(pose, width / height), reduced.matches ? 0 : (now / 1000) % 128, flow);
      dirty = false;
    }
    change('home');
    frame = requestAnimationFrame(tick);
    return {
      dispose,
      update(next, name, value, time) {
        flow = next;
        dirty = true;
        hud.children[0].textContent = name;
        hud.children[1].textContent = value;
        hud.children[2].textContent = time;
      },
    };
  }
  return { mount, basis, mesh, preset };
})();
