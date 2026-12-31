/* Hinomori — original samurai action game (single-file Web build).
   Three.js r128. Original IP. No Ghost of Tsushima / Sony / Sucker Punch content.
   All art, audio, geometry procedural. */
(function () {
'use strict';

// ============================================================
// Config & utils
// ============================================================
var CFG = {
  world: {
    arenaR: 26, groundY: 0, fogNear: 40, fogFar: 130,
    grassCount: 1400, leafCount: 40
  },
  player: {
    hp: 100, stamina: 100, staminaRegen: 16, staminaDelay: 0.5,
    moveSpeed: 7, sprintSpeed: 11, dodgeSpeed: 16, dodgeDur: 0.28,
    lightDmg: 14, heavyDmg: 30, lightCost: 10, heavyCost: 22,
    dodgeCost: 26, parryWindow: 0.2, parryCd: 0.7,
    staggerThreshold: 70, iFrameDur: 0.28,
    lightRange: 3.0, heavyRange: 3.4, heavyStagger: 1.6
  },
  enemies: {
    maxAttackers: 2
  }
};

var M = {
  clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
  lerp: function (a, b, t) { return a + (b - a) * t; },
  clamp01: function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); },
  rand: function (a, b) { return a + Math.random() * (b - a); },
  choice: function (a) { return a[(Math.random() * a.length) | 0]; },
  dist2: function (ax, az, bx, bz) { var dx = bx - ax, dz = bz - az; return dx * dx + dz * dz; },
  dist: function (ax, az, bx, bz) { return Math.sqrt(M.dist2(ax, az, bx, bz)); },
  approach: function (cur, target, step) {
    if (cur < target) return Math.min(cur + step, target);
    return Math.max(cur - step, target);
  },
  TAU: Math.PI * 2
};

// reusable vectors (no per-frame allocation)
var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

// ============================================================
// Audio — procedural WebAudio SFX
// ============================================================
var Audio = {
  ctx: null, master: null, muted: false,
  init: function () {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  resume: function () { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  tone: function (f0, f1, dur, gain, type) {
    if (!this.ctx || this.muted) return;
    type = type || 'sine';
    var t = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  },
  noise: function (dur, freq, q, gain, type) {
    if (!this.ctx || this.muted) return;
    type = type || 'bandpass';
    var t = this.ctx.currentTime;
    var len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var flt = this.ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },
  swing: function () { this.noise(0.12, 2200, 0.8, 0.2, 'highpass'); },
  heavy: function () { this.noise(0.2, 700, 0.6, 0.28, 'lowpass'); this.tone(180, 90, 0.18, 0.18, 'square'); },
  hit: function () { this.tone(420, 160, 0.1, 0.3, 'triangle'); this.noise(0.08, 900, 1, 0.2, 'bandpass'); },
  clang: function () { this.tone(1600, 700, 0.14, 0.35, 'square'); this.tone(2400, 1200, 0.1, 0.18, 'sine'); },
  parry: function () { this.tone(2200, 1100, 0.18, 0.4, 'triangle'); this.tone(3300, 1600, 0.12, 0.22, 'sine'); },
  dodge: function () { this.noise(0.16, 1600, 0.7, 0.16, 'highpass'); },
  stagger: function () { this.tone(300, 120, 0.4, 0.3, 'sawtooth'); },
  hurt: function () { this.tone(220, 80, 0.22, 0.3, 'sawtooth'); },
  step: function () { this.noise(0.05, 300, 1, 0.08, 'lowpass'); },
  death: function () { this.tone(200, 60, 0.6, 0.3, 'sawtooth'); this.noise(0.4, 500, 0.5, 0.2, 'lowpass'); },
  win: function () { this.tone(440, 660, 0.25, 0.3, 'triangle'); setTimeout(function () { Audio.tone(660, 880, 0.35, 0.3, 'triangle'); }, 200); },
  lose: function () { this.tone(330, 110, 0.6, 0.3, 'sawtooth'); }
};

// ============================================================
// Input — touch + keyboard
// ============================================================
var Input = {
  move: { x: 0, z: 0 }, // camera-space; z=-1 forward
  down: {}, pressed: {},
  map: { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'forward', KeyW: 'forward', ArrowDown: 'back', KeyS: 'back',
    KeyJ: 'light', KeyZ: 'light', KeyK: 'heavy', KeyX: 'heavy',
    KeyL: 'block', KeyC: 'block', KeySpace: 'dodge', KeyF: 'dodge',
    KeyG: 'stance', KeyE: 'stance', KeyP: 'pause', Escape: 'pause' },
  init: function () {
    var self = this;
    window.addEventListener('keydown', function (e) {
      var a = self.map[e.code];
      if (a) { if (!self.down[a]) self.pressed[a] = true; self.down[a] = true; e.preventDefault(); }
    }, { passive: false });
    window.addEventListener('keyup', function (e) {
      var a = self.map[e.code]; if (a) self.down[a] = false;
    });
    window.addEventListener('blur', function () { self.down = {}; });
  },
  isDown: function (a) { return !!this.down[a]; },
  consume: function (a) { var v = this.pressed[a]; this.pressed[a] = false; return !!v; },
  setMove: function (x, z) { this.move.x = x; this.move.z = z; },
  clear: function () { this.move.x = 0; this.move.z = 0; this.down = {}; this.pressed = {}; }
};

// ============================================================
// Globals
// ============================================================
var renderer, scene, camera, clock;
var player, enemies = [], particles = [], slashes = [], pickups = [];
var grass, grassMat, leaves, leafData;
var camYaw = 0, camPitch = 0.32, camDist = 7.5;
var hitstop = 0, slowmo = 1, flashT = 0, shakeT = 0, shakeAmt = 0;
var state = 'title'; // title, playing, paused, win, lose
var wave = 0, score = 0, waveTimer = 0, waveBanner = 0, bannerText = '';
var settings = { size: 1, opacity: 1, left: false, mute: false, invertY: false };
var playerMesh, playerGroup;

// ============================================================
// Procedural textures (canvas)
// ============================================================
function makeGroundTexture() {
  var c = document.createElement('canvas'); c.width = c.height = 256;
  var x = c.getContext('2d');
  x.fillStyle = '#3a3326'; x.fillRect(0, 0, 256, 256);
  for (var i = 0; i < 1400; i++) {
    var v = M.rand(0, 1);
    x.fillStyle = 'rgba(' + (60 + v * 30 | 0) + ',' + (52 + v * 28 | 0) + ',' + (38 + v * 20 | 0) + ',' + (0.25 + v * 0.4 | 0) + ')';
    x.fillRect(M.rand(0, 256), M.rand(0, 256), M.rand(1, 4), M.rand(1, 4));
  }
  // path
  x.strokeStyle = 'rgba(90,78,56,0.5)'; x.lineWidth = 18;
  x.beginPath(); x.moveTo(0, 128); x.bezierCurveTo(90, 100, 170, 150, 256, 120); x.stroke();
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8);
  return t;
}
function makeGlowTexture() {
  var c = document.createElement('canvas'); c.width = c.height = 64;
  var x = c.getContext('2d');
  var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function makeLeafTexture() {
  var c = document.createElement('canvas'); c.width = c.height = 32;
  var x = c.getContext('2d');
  x.fillStyle = '#c8703a';
  x.beginPath(); x.ellipse(16, 16, 12, 7, 0.5, 0, M.TAU); x.fill();
  x.strokeStyle = 'rgba(90,40,15,0.8)'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(8, 14); x.lineTo(24, 18); x.stroke();
  return new THREE.CanvasTexture(c);
}

// ============================================================
// World build
// ============================================================
function buildWorld() {
  scene.fog = new THREE.Fog(0x2a2438, CFG.world.fogNear, CFG.world.fogFar);
  scene.background = new THREE.Color(0x2a2438);

  // ground
  var gtex = makeGroundTexture();
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120),
    new THREE.MeshLambertMaterial({ map: gtex }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // duel circle
  var ring = new THREE.Mesh(new THREE.RingGeometry(5, 5.4, 48),
    new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
  scene.add(ring);

  // shrine (torii-like gate, original)
  buildShrine();
  // camp
  buildCamp();
  // scattered rocks/boulders
  for (var i = 0; i < 8; i++) {
    var r = M.rand(0.6, 1.4);
    var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshLambertMaterial({ color: 0x4a4438 }));
    rock.position.set(M.rand(-20, 20), r * 0.5, M.rand(-20, 20));
    rock.castShadow = true; rock.receiveShadow = true;
    scene.add(rock);
  }

  // lights
  var ambient = new THREE.AmbientLight(0x6a5a7a, 0.7);
  scene.add(ambient);
  var sun = new THREE.DirectionalLight(0xffd9a0, 1.1);
  sun.position.set(-18, 24, -10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  sun.shadow.camera.far = 80;
  scene.add(sun);

  // grass (InstancedMesh)
  buildGrass();
  // leaves
  buildLeaves();
}

function buildShrine() {
  var g = new THREE.Group();
  var matPillar = new THREE.MeshLambertMaterial({ color: 0x6b2424 });
  var matDark = new THREE.MeshLambertMaterial({ color: 0x3a1414 });
  var pillarGeo = new THREE.CylinderGeometry(0.25, 0.3, 3, 8);
  var p1 = new THREE.Mesh(pillarGeo, matPillar); p1.position.set(-1.5, 1.5, 0); p1.castShadow = true;
  var p2 = new THREE.Mesh(pillarGeo, matPillar); p2.position.set(1.5, 1.5, 0); p2.castShadow = true;
  g.add(p1); g.add(p2);
  // top beams
  var beamGeo = new THREE.BoxGeometry(4.2, 0.35, 0.4);
  var b1 = new THREE.Mesh(beamGeo, matDark); b1.position.set(0, 3.1, 0); b1.castShadow = true;
  var b2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.3), matDark); b2.position.set(0, 3.5, 0); b2.castShadow = true;
  g.add(b1); g.add(b2);
  g.position.set(-14, 0, -12);
  scene.add(g);
}

function buildCamp() {
  var g = new THREE.Group();
  // tent
  var matTent = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });
  var tent = new THREE.Mesh(new THREE.ConeGeometry(2, 2.2, 6), matTent);
  tent.position.set(0, 1.1, 0); tent.castShadow = true;
  g.add(tent);
  // campfire glow
  var fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, opacity: 0.8 });
  var fire = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), fireMat);
  fire.position.set(0, 0.5, 2.4);
  g.add(fire);
  var light = new THREE.PointLight(0xff7a30, 1.2, 12); light.position.set(0, 1.5, 2.4); g.add(light);
  g.userData.fire = fire; g.userData.fireLight = light;
  g.position.set(14, 0, -10);
  scene.add(g);
  campfire = g;
}
var campfire = null;

// ---- Grass (InstancedMesh + custom shader for wind + player bend) ----
function buildGrass() {
  var geo = new THREE.PlaneGeometry(0.25, 1.0, 1, 4);
  // shift pivot to base
  var pos = geo.attributes.position;
  for (var i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + 0.5);
  geo.computeBoundingSphere();

  grassMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: new THREE.Vector2(0.3, 0.1) },
      uPlayer: { value: new THREE.Vector3() },
      uPlayerRadius: { value: 3.0 },
      uColor: { value: new THREE.Color(0x4a6a38) },
      uColorTip: { value: new THREE.Color(0x6a8a48) }
    },
    vertexShader: [
      'uniform float uTime;',
      'uniform vec2 uWind;',
      'uniform vec3 uPlayer;',
      'uniform float uPlayerRadius;',
      'varying float vBend;',
      'void main() {',
      '  vec3 p = position;',
      // wind sway based on height
      '  float wind = sin(uTime * 1.5 + p.x * 0.6 + p.z * 0.4) * 0.5 + 0.5;',
      '  p.x += uWind.x * wind * 0.18 * (position.y * 0.9);',
      '  p.z += uWind.y * wind * 0.18 * (position.y * 0.9);',
      // player bend: grass leans away from player
      '  vec3 worldPos = (modelMatrix * vec4(p, 1.0)).xz;',
      '  float d = distance(worldPos, uPlayer.xz);',
      '  float push = smoothstep(uPlayerRadius, 0.0, d);',
      '  vec2 dir = normalize(worldPos - uPlayer.xz + vec2(0.001));',
      '  p.x += dir.x * push * 0.35 * (position.y);',
      '  p.z += dir.y * push * 0.35 * (position.y);',
      '  vBend = push;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uColor; uniform vec3 uColorTip;',
      'varying float vBend;',
      'void main() {',
      '  vec3 col = mix(uColor, uColorTip, vBend * 0.5);',
      '  gl_FragColor = vec4(col, 0.85);',
      '}'
    ].join('\n'),
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  grass = new THREE.InstancedMesh(geo, grassMat, CFG.world.grassCount);
  grass.frustumCulled = false;
  var dummy = new THREE.Object3D();
  var posArr = new Float32Array(CFG.world.grassCount * 3);
  for (var i = 0; i < CFG.world.grassCount; i++) {
    var a = M.rand(0, M.TAU), r = M.rand(2, CFG.world.arenaR);
    dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dummy.rotation.set(0, M.rand(0, M.TAU), M.rand(-0.1, 0.1));
    dummy.scale.set(M.rand(0.7, 1.3), M.rand(0.7, 1.4), M.rand(0.7, 1.3));
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    posArr[i * 3] = dummy.position.x; posArr[i * 3 + 1] = dummy.position.z; posArr[i * 3 + 2] = M.rand(0, 1);
  }
  grass.instanceMatrix.needsUpdate = true;
  grass.userData.positions = posArr;
  scene.add(grass);
}

function updateGrass() {
  if (!grassMat) return;
  grassMat.uniforms.uTime.value = clock.elapsedTime;
  grassMat.uniforms.uPlayer.value.copy(player.pos);
  grassMat.uniforms.uPlayer.value.y = 0;
}

// ---- Falling leaves (pooled particle system) ----
function buildLeaves() {
  var geo = new THREE.PlaneGeometry(0.3, 0.3);
  var tex = makeLeafTexture();
  var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  leaves = new THREE.InstancedMesh(geo, mat, CFG.world.leafCount);
  leaves.frustumCulled = false;
  leafData = [];
  var dummy = new THREE.Object3D();
  for (var i = 0; i < CFG.world.leafCount; i++) {
    var d = {
      x: M.rand(-CFG.world.arenaR, CFG.world.arenaR),
      y: M.rand(4, 14), z: M.rand(-CFG.world.arenaR, CFG.world.arenaR),
      vy: M.rand(-1.2, -0.6), vx: M.rand(-0.3, 0.3), vz: M.rand(-0.3, 0.3),
      rot: M.rand(0, M.TAU), rv: M.rand(-2, 2)
    };
    leafData.push(d);
    dummy.position.set(d.x, d.y, d.z); dummy.rotation.set(d.rot, d.rot, d.rot);
    dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
  scene.add(leaves);
}
function updateLeaves(dt) {
  if (!leafData) return;
  var dummy = new THREE.Object3D();
  for (var i = 0; i < leafData.length; i++) {
    var d = leafData[i];
    d.y += d.vy * dt; d.x += (d.vx + Math.sin(clock.elapsedTime + i) * 0.4) * dt;
    d.z += d.vz * dt; d.rot += d.rv * dt;
    if (d.y < 0) {
      d.y = M.rand(10, 16); d.x = M.rand(-CFG.world.arenaR, CFG.world.arenaR);
      d.z = M.rand(-CFG.world.arenaR, CFG.world.arenaR);
    }
    dummy.position.set(d.x, d.y, d.z);
    dummy.rotation.set(d.rot, d.rot + d.y * 0.1, d.rot * 0.7);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
}

// ============================================================
// Player
// ============================================================
function buildPlayer() {
  playerGroup = new THREE.Group();
  // body
  var matKimono = new THREE.MeshLambertMaterial({ color: 0x2f4257 });
  var matSkin = new THREE.MeshLambertMaterial({ color: 0xe8c39e });
  var matArmor = new THREE.MeshLambertMaterial({ color: 0x1c2430 });
  var matKatana = new THREE.MeshLambertMaterial({ color: 0xe8edf2 });
  var matObi = new THREE.MeshLambertMaterial({ color: 0x8a1f1f });

  var body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 1.0, 8), matKimono);
  body.position.y = 1.0; body.castShadow = true;
  playerGroup.add(body);
  // obi
  var obi = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 8), matObi);
  obi.position.y = 0.75; playerGroup.add(obi);
  // head
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), matSkin);
  head.position.y = 1.65; head.castShadow = true; playerGroup.add(head);
  // helmet
  var helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, M.TAU, 0, Math.PI * 0.6), new THREE.MeshLambertMaterial({ color: 0x2a2a33 }));
  helmet.position.y = 1.7; playerGroup.add(helmet);
  // crest
  var crest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.1), new THREE.MeshLambertMaterial({ color: 0xc9a227 }));
  crest.position.set(0, 1.86, 0.24); playerGroup.add(crest);

  // arms
  var armGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.6, 6);
  var armL = new THREE.Mesh(armGeo, matSkin); armL.position.set(-0.4, 1.1, 0); armL.castShadow = true;
  var armR = new THREE.Mesh(armGeo, matSkin); armR.position.set(0.4, 1.1, 0); armR.castShadow = true;
  playerGroup.add(armL); playerGroup.add(armR);
  // katana on right hand
  var katanaGroup = new THREE.Group();
  var blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.08), matKatana);
  blade.position.y = 0.55; katanaGroup.add(blade);
  var hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), matArmor);
  hilt.position.y = -0.1; katanaGroup.add(hilt);
  katanaGroup.position.set(0.4, 1.1, 0.15);
  playerGroup.add(katanaGroup);

  // blob shadow
  var blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
  playerGroup.add(blob);

  playerGroup.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  scene.add(playerGroup);

  playerMesh = { body: body, head: head, armL: armL, armR: armR, katana: katanaGroup, blob: blob };
}

var STANCES = [
  { name: 'Stone', color: 0xc9a227, vsSword: 1.0, vsSpear: 1.3, vsBrute: 1.5, light: 1.0, heavy: 1.4, stagger: 1.0, cost: 1.0, move: 1.0 },
  { name: 'Water', color: 0x6ab0d6, vsSword: 1.4, vsSpear: 1.0, vsBrute: 1.1, light: 1.1, heavy: 1.0, stagger: 1.3, cost: 0.9, move: 1.2 },
  { name: 'Wind', color: 0x9ad06a, vsSword: 1.2, vsSpear: 1.4, vsBrute: 1.0, light: 1.2, heavy: 0.9, stagger: 1.1, cost: 0.8, move: 1.4 },
  { name: 'Moon', color: 0xb09ad6, vsSword: 1.1, vsSpear: 1.1, vsBrute: 1.4, light: 0.9, heavy: 1.5, stagger: 1.2, cost: 1.1, move: 1.0 }
];

function makePlayer() {
  return {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(),
    yaw: 0,
    hp: CFG.player.hp, maxHp: CFG.player.hp,
    stamina: CFG.player.stamina, maxStamina: CFG.player.stamina,
    staminaDelay: 0,
    stagger: 0, staggerMax: CFG.player.staggerThreshold, staggerT: 0,
    state: 'idle', stateT: 0,
    stance: 0, stanceCd: 0,
    combo: 0, comboT: 0,
    attackHit: false, attackType: 'light',
    iframes: 0, parryT: 0, parryCd: 0,
    lockTarget: null,
    walkPhase: 0,
    flash: 0
  };
}

function updatePlayer(dt) {
  var p = player;
  if (p.state === 'dead') { return; }

  // timers
  if (p.staminaDelay > 0) p.staminaDelay -= dt;
  if (p.stanceCd > 0) p.stanceCd -= dt;
  if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; }
  if (p.iframes > 0) p.iframes -= dt;
  if (p.parryCd > 0) p.parryCd -= dt;
  if (p.staggerT > 0) p.staggerT -= dt;
  if (p.flash > 0) p.flash -= dt;

  // stamina regen
  if (p.staminaDelay <= 0 && (p.state === 'idle' || p.state === 'move')) {
    p.stamina = Math.min(p.maxStamina, p.stamina + CFG.player.staminaRegen * dt);
  }

  var st = STANCES[p.stance];
  var canAct = (p.state === 'idle' || p.state === 'move');

  // movement input
  var mx = Input.move.x, mz = Input.move.z;
  var speed = (Input.isDown('forward') || Input.isDown('back') ? 0 : 0) ;
  var wantSprint = Input.isDown('forward') && mz < -0.3;
  var sprint = wantSprint && p.stamina > 5 && canAct;
  var sp = (sprint ? CFG.player.sprintSpeed : CFG.player.moveSpeed) * st.move;

  if (canAct) {
    // rotate player toward movement (camera-relative)
    if (mx !== 0 || mz !== 0) {
      var ang = Math.atan2(mx, -mz);
      p.yaw = ang;
      var len = Math.sqrt(mx * mx + mz * mz);
      p.vel.x = Math.sin(ang) * len * sp;
      p.vel.z = -Math.cos(ang) * len * sp;
      p.state = 'move';
    } else {
      p.vel.x = 0; p.vel.z = 0;
      p.state = 'idle';
    }

    // soft lock-on
    updateLockOn();

    // actions
    if (Input.consume('light')) { tryAttack('light'); }
    else if (Input.consume('heavy')) { tryAttack('heavy'); }
    else if (Input.consume('dodge')) { tryDodge(); }
    else if (Input.consume('stance')) { tryStanceSwitch(); }
    else if (Input.consume('block') || Input.isDown('block')) {
      // block / parry: consume edge for parry, hold for block
      if (Input.consume('block')) { tryBlock(); }
    }
  }

  // apply velocity
  p.pos.x += p.vel.x * dt;
  p.pos.z += p.vel.z * dt;
  // clamp to arena
  var r = M.dist(p.pos.x, p.pos.z, 0, 0);
  if (r > CFG.world.arenaR) {
    var k = CFG.world.arenaR / r;
    p.pos.x *= k; p.pos.z *= k;
  }

  // state transitions
  if (p.state === 'attack') {
    p.stateT -= dt;
    var dur = p.attackType === 'heavy' ? 0.6 : 0.32;
    if (!p.attackHit && p.stateT <= dur * 0.5) {
      p.attackHit = true;
      doPlayerAttack(p.attackType);
    }
    if (p.stateT <= 0) { p.state = 'idle'; p.attackHit = false; }
  } else if (p.state === 'dodge') {
    p.stateT -= dt;
    if (p.stateT <= 0) p.state = 'idle';
  } else if (p.state === 'block') {
    p.stateT -= dt;
    if (!Input.isDown('block') || p.stamina <= 0) {
      p.state = 'idle'; p.parryT = 0;
    } else {
      // parry window
      if (p.stateT > CFG.player.parryWindow) p.parryT = 1; else p.parryT = 0;
      p.stamina = Math.max(0, p.stamina - 12 * dt);
    }
  } else if (p.state === 'stagger') {
    p.stateT -= dt;
    if (p.stateT <= 0) p.state = 'idle';
  }

  // animate mesh
  animatePlayerMesh(p, dt);
}

function updateLockOn() {
  var p = player;
  var best = null, bestD = 16;
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (e.state === 'dead') continue;
    var d = M.dist(p.pos.x, p.pos.z, e.pos.x, e.pos.z);
    if (d < bestD) {
      // check front arc
      var dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      var a = Math.atan2(dx, -dz);
      var diff = Math.abs(((a - p.yaw + Math.PI) % M.TAU) - Math.PI);
      if (diff < 1.4) { bestD = d; best = e; }
    }
  }
  p.lockTarget = best;
}

function tryAttack(type) {
  var p = player;
  if (!(p.state === 'idle' || p.state === 'move')) return;
  var st = STANCES[p.stance];
  var cost = type === 'heavy' ? CFG.player.heavyCost : CFG.player.lightCost;
  cost *= st.cost;
  if (p.stamina < cost) return;
  p.stamina -= cost; p.staminaDelay = CFG.player.staminaDelay;
  p.state = 'attack'; p.attackType = type;
  p.stateT = type === 'heavy' ? 0.6 : 0.32;
  p.attackHit = false;
  p.yaw = p.lockTarget ? Math.atan2(p.lockTarget.pos.x - p.pos.x, -(p.lockTarget.pos.z - p.pos.z)) : p.yaw;
  if (type === 'heavy') Audio.heavy(); else Audio.swing();
}

function doPlayerAttack(type) {
  var p = player;
  var st = STANCES[p.stance];
  var range = type === 'heavy' ? CFG.player.heavyRange : CFG.player.lightRange;
  var dmg = (type === 'heavy' ? CFG.player.heavyDmg : CFG.player.lightDmg) * st[type === 'heavy' ? 'heavy' : 'light'];
  var staggerMult = type === 'heavy' ? CFG.player.heavyStagger : 1.0;
  var hitAny = false;
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (e.state === 'dead') continue;
    if (M.dist(p.pos.x, p.pos.z, e.pos.x, e.pos.z) < range + e.radius) {
      // stance effectiveness
      var vs = e.arch === 'sword' ? st.vsSword : e.arch === 'spear' ? st.vsSpear : st.vsBrute;
      var dealt = dmg * vs;
      var staggerDmg = dealt * st.stagger * staggerMult * 0.8;
      e.takeDamage(dealt, staggerDmg);
      hitAny = true;
    }
  }
  if (hitAny) {
    Audio.hit();
    spawnHitFx(p.pos.x, 1.2, p.pos.z, p.yaw);
    spawnSlash(p.pos.x, 1.2, p.pos.z, p.yaw, type === 'heavy');
    shake(type === 'heavy' ? 0.5 : 0.2, type === 'heavy' ? 0.3 : 0.15);
  }
}

function tryDodge() {
  var p = player;
  if (!(p.state === 'idle' || p.state === 'move')) return;
  if (p.stamina < CFG.player.dodgeCost) return;
  p.stamina -= CFG.player.dodgeCost; p.staminaDelay = CFG.player.staminaDelay;
  p.state = 'dodge'; p.stateT = CFG.player.dodgeDur;
  p.iframes = CFG.player.iFrameDur;
  var ang = p.yaw;
  if (Input.move.x !== 0 || Input.move.z !== 0) ang = Math.atan2(Input.move.x, -Input.move.z);
  p.vel.x = Math.sin(ang) * CFG.player.dodgeSpeed;
  p.vel.z = -Math.cos(ang) * CFG.player.dodgeSpeed;
  Audio.dodge();
}

function tryBlock() {
  var p = player;
  if (!(p.state === 'idle' || p.state === 'move')) return;
  if (p.stamina < 5) return;
  p.state = 'block'; p.stateT = 0.4; p.parryT = 0;
}

function tryStanceSwitch() {
  var p = player;
  if (p.stanceCd > 0) return;
  p.stance = (p.stance + 1) % STANCES.length;
  p.stanceCd = 0.25;
  Audio.clang();
}

function takeDamage(amount) {
  var p = player;
  if (p.iframes > 0 || p.state === 'stagger' || p.state === 'dead') return;
  // block reduction
  if (p.state === 'block') {
    if (p.parryT) {
      // successful parry
      Audio.parry();
      p.stamina = Math.max(0, p.stamina - 8);
      spawnParryFx(p.pos.x, 1.3, p.pos.z);
      // stagger attackers in range
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state !== 'dead' && M.dist(p.pos.x, p.pos.z, e.pos.x, e.pos.z) < 4) {
          e.addStagger(CFG.player.staggerThreshold * 0.7);
        }
      }
      p.iframes = 0.3;
      return;
    }
    amount *= 0.35;
    p.stamina = Math.max(0, p.stamina - amount);
    Audio.clang();
  }
  p.hp -= amount;
  p.flash = 0.2;
  shake(0.3, 0.3);
  Audio.hurt();
  if (p.hp <= 0) { p.hp = 0; p.state = 'dead'; Audio.death(); setTimeout(function () { if (state === 'playing') endGame(false); }, 800); }
}

function addStagger(amount) {
  var p = player;
  if (p.state === 'dead') return;
  p.stagger += amount;
  if (p.stagger >= p.staggerMax) {
    p.stagger = 0; p.state = 'stagger'; p.stateT = 1.0;
    Audio.stagger();
  }
}

// ---- player mesh animation ----
var _tmpQ = new THREE.Quaternion();
function animatePlayerMesh(p, dt) {
  playerGroup.position.set(p.pos.x, 0, p.pos.z);
  playerGroup.rotation.y = p.yaw;
  // flash
  var flashMat = playerMesh.body.material;
  if (p.flash > 0) {
    playerMesh.body.material = flashMat; // placeholder
  }
  var bob = 0;
  if (p.state === 'move') { p.walkPhase += dt * 10; bob = Math.abs(Math.sin(p.walkPhase)) * 0.08; }
  playerMesh.body.position.y = 1.0 + bob;
  playerMesh.head.position.y = 1.65 + bob;
  playerMesh.blob.scale.setScalar(p.state === 'dodge' ? 0.7 : 1);
  playerMesh.blob.material.opacity = 0.35 * (p.state === 'dodge' ? 0.5 : 1);

  // arm + katana swing
  var sw = 0;
  if (p.state === 'attack') {
    var t = 1 - M.clamp01(p.stateT / (p.attackType === 'heavy' ? 0.6 : 0.32));
    sw = Math.sin(t * Math.PI) * (p.attackType === 'heavy' ? 2.2 : 1.4);
  } else if (p.state === 'block') {
    sw = -0.6;
  } else if (p.state === 'dodge') {
    sw = -0.4;
  }
  playerMesh.armR.rotation.x = sw;
  playerMesh.katana.rotation.x = sw;
  playerMesh.armL.rotation.x = -sw * 0.3;
}

// ============================================================
// Enemies
// ============================================================
var ENEMY_DEFS = {
  sword: { name: 'Swordsman', hp: 50, dmg: 12, range: 2.6, speed: 4.5, windup: 0.4, active: 0.12, recover: 0.5, color: 0x5a4a3a, parry: 0.4 },
  spear: { name: 'Spearman', hp: 42, dmg: 10, range: 4.2, speed: 3.8, windup: 0.55, active: 0.14, recover: 0.6, color: 0x4a5a3a, parry: 0.1 },
  brute: { name: 'Brute', hp: 90, dmg: 22, range: 2.8, speed: 2.8, windup: 0.7, active: 0.2, recover: 0.9, color: 0x4a3030, parry: 0.0, unblockable: true }
};

function spawnEnemy(arch) {
  var def = ENEMY_DEFS[arch];
  var ang = M.rand(0, M.TAU);
  var r = M.rand(10, CFG.world.arenaR - 2);
  var g = new THREE.Group();
  var matBody = new THREE.MeshLambertMaterial({ color: def.color });
  var matSkin = new THREE.MeshLambertMaterial({ color: 0xd9b08c });
  var matWeapon = new THREE.MeshLambertMaterial({ color: 0xc8ccd0 });

  var body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.0, 8), matBody); body.position.y = 1.0; body.castShadow = true;
  g.add(body);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), matSkin); head.position.y = 1.6; g.add(head);
  var armL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), matSkin); armL.position.set(-0.4, 1.05, 0); g.add(armL);
  var armR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), matSkin); armR.position.set(0.4, 1.05, 0); g.add(armR);

  var weapon;
  if (arch === 'sword') {
    weapon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.08), matWeapon);
    weapon.position.y = 0.5;
  } else if (arch === 'spear') {
    weapon = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), matWeapon);
    weapon.position.y = 0.6;
  } else {
    weapon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.14), new THREE.MeshLambertMaterial({ color: 0x8a6a3a }));
    weapon.position.y = 0.6;
  }
  var weaponGroup = new THREE.Group(); weaponGroup.add(weapon); weaponGroup.position.set(0.4, 1.05, 0.1);
  g.add(weaponGroup);

  var blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; g.add(blob);

  // telegraph indicator
  var tele = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 24), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  tele.rotation.x = -Math.PI / 2; tele.position.y = 0.05; g.add(tele);

  g.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
  scene.add(g);

  var e = {
    arch: arch, def: def, group: g, body: body, head: head, armL: armL, armR: armR, weapon: weaponGroup, blob: blob, tele: tele,
    pos: g.position, yaw: 0, vel: new THREE.Vector3(),
    hp: def.hp, maxHp: def.hp, stagger: 0, staggerMax: 70, staggerT: 0,
    state: 'idle', stateT: 0, cooldown: M.rand(0.5, 2),
    attackResolved: false, flash: 0, radius: 0.6, deadT: 0, windupFlash: 0,
    takeDamage: function (dmg, staggerDmg) { enemyTakeDamage(e, dmg, staggerDmg); }
  };
  enemies.push(e);
  return e;
}

function updateEnemies(dt) {
  for (var i = enemies.length - 1; i >= 0; i--) {
    var e = enemies[i];
    if (e.flash > 0) e.flash -= dt;
    if (e.state === 'dead') {
      e.deadT += dt;
      e.group.position.y = -0.5 * e.deadT;
      e.group.rotation.z = M.lerp(e.group.rotation.z, 1.4, dt * 3);
      if (e.deadT > 1.2) { scene.remove(e.group); disposeGroup(e.group); enemies.splice(i, 1); }
      continue;
    }
    updateEnemy(e, dt);
  }
}

function updateEnemy(e, dt) {
  var p = player;
  var dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
  var dist = Math.sqrt(dx * dx + dz * dz);
  var facing = Math.atan2(dx, -dz);
  e.yaw = facing;

  e.cooldown -= dt;
  if (e.flash > 0) e.body.material.emissive = new THREE.Color(0x661111); else e.body.material.emissive = new THREE.Color(0x000000);

  switch (e.state) {
    case 'idle':
    case 'approach':
      if (dist > e.def.range * 0.7) {
        e.state = 'approach';
        var sp = e.def.speed;
        e.vel.x = Math.sin(facing) * sp;
        e.vel.z = -Math.cos(facing) * sp;
        e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
      } else {
        e.vel.set(0, 0, 0);
        if (e.cooldown <= 0) {
          e.state = 'windup'; e.stateT = e.def.windup; e.attackResolved = false;
        }
      }
      break;
    case 'windup':
      e.stateT -= dt;
      e.windupFlash = Math.sin(e.stateT * 20) * 0.5 + 0.5;
      e.tele.material.opacity = 0.4 + e.windupFlash * 0.5;
      if (e.stateT <= 0) {
        e.state = 'attack'; e.stateT = e.def.active; e.attackResolved = false;
        e.tele.material.opacity = 0;
      }
      break;
    case 'attack':
      e.stateT -= dt;
      var sw = M.clamp01(1 - e.stateT / e.def.active);
      e.armR.rotation.x = -Math.sin(sw * Math.PI) * 2.2;
      e.weapon.rotation.x = -Math.sin(sw * Math.PI) * 2.2;
      if (!e.attackResolved && sw > 0.5) {
        e.attackResolved = true;
        doEnemyAttack(e);
      }
      if (e.stateT <= 0) { e.state = 'recover'; e.stateT = e.def.recover; e.cooldown = e.def.recover + M.rand(0.3, 1.2); }
      break;
    case 'recover':
      e.stateT -= dt;
      e.armR.rotation.x = M.lerp(e.armR.rotation.x, 0, dt * 5);
      e.weapon.rotation.x = M.lerp(e.weapon.rotation.x, 0, dt * 5);
      if (e.stateT <= 0) { e.state = 'idle'; }
      break;
    case 'stagger':
      e.stateT -= dt;
      e.staggerT -= dt;
      e.armR.rotation.x = -1.5; e.weapon.rotation.x = -1.5;
      e.group.rotation.z = Math.sin(e.staggerT * 20) * 0.05;
      if (e.stateT <= 0) { e.state = 'idle'; e.stagger = 0; e.group.rotation.z = 0; }
      break;
  }

  // apply group transform
  e.group.position.set(e.pos.x, 0, e.pos.z);
  e.group.rotation.y = e.yaw;
  e.group.rotation.z = e.state === 'stagger' ? Math.sin(e.staggerT * 20) * 0.05 : 0;
}

function doEnemyAttack(e) {
  var p = player;
  var dist = M.dist(p.pos.x, p.pos.z, e.pos.x, e.pos.z);
  if (dist > e.def.range + 0.5) return;
  // parry check
  if (p.state === 'block' && p.parryT && !e.def.unblockable) {
    if (Math.random() < e.def.parry) {
      // enemy also parries — attack whiffs
      return;
    }
    Audio.parry();
    spawnParryFx(p.pos.x, 1.3, p.pos.z);
    p.iframes = 0.25;
    return;
  }
  if (p.iframes > 0) return;
  if (p.state === 'block' && !e.def.unblockable) {
    takeDamage(e.def.dmg * 0.4);
  } else {
    takeDamage(e.def.dmg);
  }
}

function enemyTakeDamage(e, dmg, staggerDmg) {
  e.hp -= dmg;
  e.flash = 0.15;
  // stagger
  if (staggerDmg > 0) {
    e.stagger += staggerDmg;
    if (e.stagger >= e.staggerMax) {
      e.stagger = 0; e.state = 'stagger'; e.stateT = 1.1; e.staggerT = 1.1;
      Audio.stagger();
      // reward: extra damage window
      e.hp -= dmg * 0.5;
    }
  }
  if (e.hp <= 0) {
    e.hp = 0; e.state = 'dead'; e.deadT = 0;
    Audio.death();
    spawnHitFx(e.pos.x, 1.2, e.pos.z, e.yaw, true);
    score += e.arch === 'brute' ? 300 : e.arch === 'spear' ? 200 : 150;
  }
}

function disposeGroup(g) {
  g.traverse(function (o) {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
  });
}

// ============================================================
// Hit effects (pooled)
// ============================================================
var fxPool = [];
function getFx(type) {
  for (var i = 0; i < fxPool.length; i++) {
    if (fxPool[i].type === type && !fxPool[i].active) return fxPool[i];
  }
  var mesh;
  if (type === 'slash') {
    mesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 16, 1, -1.2, 2.4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  } else if (type === 'parry') {
    mesh = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.0, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  } else {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, depthWrite: false }));
  }
  scene.add(mesh);
  var fx = { type: type, mesh: mesh, active: false, t: 0, dur: 0.3, active: false };
  fxPool.push(fx);
  return fx;
}
function spawnHitFx(x, y, z, yaw, big) {
  var fx = getFx('hit');
  fx.active = true; fx.t = 0; fx.dur = big ? 0.4 : 0.25;
  fx.mesh.position.set(x, y, z);
  fx.mesh.scale.setScalar(big ? 1.4 : 1);
  fx.mesh.material.color.set(0xffb347);
}
function spawnSlash(x, y, z, yaw, heavy) {
  var fx = getFx('slash');
  fx.active = true; fx.t = 0; fx.dur = heavy ? 0.35 : 0.2;
  fx.mesh.position.set(x, y, z);
  fx.mesh.rotation.y = yaw;
  fx.mesh.rotation.z = heavy ? 0.8 : 0.6;
  fx.mesh.scale.setScalar(heavy ? 1.3 : 1);
}
function spawnParryFx(x, y, z) {
  var fx = getFx('parry');
  fx.active = true; fx.t = 0; fx.dur = 0.35;
  fx.mesh.position.set(x, y, z);
}
function updateFx(dt) {
  for (var i = 0; i < fxPool.length; i++) {
    var fx = fxPool[i];
    if (!fx.active) continue;
    fx.t += dt;
    var k = 1 - M.clamp01(fx.t / fx.dur);
    fx.mesh.material.opacity = k * 0.9;
    fx.mesh.scale.setScalar((1 + (1 - k) * 0.5) * (fx.mesh.userData.baseScale || 1));
    if (fx.t >= fx.dur) { fx.active = false; fx.mesh.visible = false; }
    else fx.mesh.visible = true;
  }
}

// ============================================================
// Waves
// ============================================================
function startWave(n) {
  wave = n;
  var count = 2 + n;
  var mix = ['sword', 'spear', 'brute'];
  for (var i = 0; i < count; i++) {
    var arch;
    if (n >= 2 && Math.random() < 0.3) arch = 'brute';
    else if (n >= 1 && Math.random() < 0.4) arch = 'spear';
    else arch = 'sword';
    var e = spawnEnemy(arch);
    e.pos.x = Math.cos((i / count) * M.TAU) * 12;
    e.pos.z = Math.sin((i / count) * M.TAU) * 12;
  }
  bannerText = 'WAVE ' + n;
  waveBanner = 1.6;
}

function updateWaves(dt) {
  if (state !== 'playing') return;
  waveTimer -= dt;
  var alive = 0;
  for (var i = 0; i < enemies.length; i++) if (enemies[i].state !== 'dead') alive++;
  if (alive === 0 && waveTimer <= 0) {
    if (wave < 5) {
      startWave(wave + 1);
      waveTimer = 2.5;
    } else {
      endGame(true);
    }
  }
  if (waveBanner > 0) waveBanner -= dt;
}

// ============================================================
// Camera
// ============================================================
function updateCamera(dt) {
  if (!player) return;
  var targetYaw = player.yaw + Math.PI; // camera behind player
  camYaw = M.lerp(camYaw, targetYaw, Math.min(1, dt * 8));
  // position behind player based on yaw
  var dist = camDist;
  var cx = player.pos.x - Math.sin(camYaw) * dist;
  var cz = player.pos.z - Math.cos(camYaw) * dist;
  // shake
  if (shakeT > 0) { shakeT -= dt; cx += M.rand(-1, 1) * shakeAmt; cz += M.rand(-1, 1) * shakeAmt; }
  camera.position.set(cx, camPitch * dist + 2.5, cz);
  camera.lookAt(player.pos.x, 1.2, player.pos.z);
}

// ============================================================
// Game loop
// ============================================================
var lastT = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastT) lastT = ts;
  var dt = (ts - lastT) / 1000;
  lastT = ts;
  dt = Math.min(dt, 0.05); // cap

  if (state !== 'playing') {
    if (renderer && scene && camera) renderer.render(scene, camera);
    return;
  }

  // hit-stop
  if (hitstop > 0) {
    hitstop -= dt;
    renderer.render(scene, camera);
    return;
  }

  var sdt = dt * slowmo;
  clock.getDelta();

  updatePlayer(sdt);
  updateEnemies(sdt);
  updateWaves(sdt);
  updateFx(sdt);
  updateGrass();
  updateLeaves(sdt);
  updateCamera(sdt);

  if (slowmo < 1) slowmo = Math.min(1, slowmo + dt * 2);
  if (flashT > 0) flashT -= dt;

  renderer.render(scene, camera);
}

function shake(amt, dur) { shakeAmt = Math.max(shakeAmt, amt); shakeT = Math.max(shakeT, dur); }

// ============================================================
// Save / load
// ============================================================
var SAVE_KEY = 'hinomori_save_v1';
function saveGame() {
  if (!player) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      hp: player.hp, stamina: player.stamina, wave: wave, stance: player.stance, score: score
    }));
  } catch (e) {}
}
function loadGame() {
  try {
    var s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      if (player) { player.hp = s.hp || player.hp; player.stamina = s.stamina || player.stamina; player.stance = s.stance || 0; }
      wave = s.wave || 0; score = s.score || 0;
      return true;
    }
  } catch (e) {}
  return false;
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }

// ============================================================
// Game flow
// ============================================================
function startGame() {
  player = makePlayer();
  if (loadGame() && player) {
    // restore hp/stamina/stance/wave
  } else {
    wave = 0; score = 0;
  }
  buildPlayer();
  startWave(wave + 1);
  state = 'playing';
  Audio.init(); Audio.resume();
  hideTitle();
}

function endGame(win) {
  state = win ? 'win' : 'lose';
  if (win) Audio.win(); else Audio.lose();
  if (win) saveGame();
  showEndScreen(win);
}

function restart() {
  // clear enemies
  for (var i = enemies.length - 1; i >= 0; i--) { scene.remove(enemies[i].group); disposeGroup(enemies[i].group); }
  enemies.length = 0;
  if (playerGroup) scene.remove(playerGroup);
  state = 'title';
  showTitle();
}

// ============================================================
// DOM / UI
// ============================================================
var el = {};
function bindDOM() {
  el.canvas = document.getElementById('game');
  el.hud = document.getElementById('hud');
  el.hpFill = document.getElementById('hpFill');
  el.staFill = document.getElementById('staFill');
  el.stance = document.getElementById('stance');
  el.banner = document.getElementById('banner');
  el.title = document.getElementById('title');
  el.startBtn = document.getElementById('startBtn');
  el.endScreen = document.getElementById('endScreen');
  el.endTitle = document.getElementById('endTitle');
  el.restartBtn = document.getElementById('restartBtn');
  el.pauseBtn = document.getElementById('pauseBtn');
  el.settingsBtn = document.getElementById('settingsBtn');
  el.settings = document.getElementById('settings');
  el.settingsClose = document.getElementById('settingsClose');
  el.sizeSlider = document.getElementById('sizeSlider');
  el.opacitySlider = document.getElementById('opacitySlider');
  el.muteChk = document.getElementById('muteChk');
  el.leftChk = document.getElementById('leftChk');
  el.resetBtn = document.getElementById('resetBtn');
  el.disclaimer = document.getElementById('disclaimer');

  el.startBtn.addEventListener('click', function () { startGame(); });
  el.restartBtn.addEventListener('click', function () { restart(); });
  el.pauseBtn.addEventListener('click', function () { togglePause(); });
  el.settingsBtn.addEventListener('click', function () { el.settings.style.display = 'flex'; });
  el.settingsClose.addEventListener('click', function () { el.settings.style.display = 'none'; saveSettings(); });
  el.sizeSlider.addEventListener('input', function () { settings.size = parseFloat(el.sizeSlider.value); applySettings(); });
  el.opacitySlider.addEventListener('input', function () { settings.opacity = parseFloat(el.opacitySlider.value); applySettings(); });
  el.muteChk.addEventListener('change', function () { settings.mute = el.muteChk.checked; Audio.muted = settings.mute; });
  el.leftChk.addEventListener('change', function () { settings.left = el.leftChk.checked; applySettings(); });
  el.resetBtn.addEventListener('click', function () { clearSave(); });

  // load settings
  try {
    var s = JSON.parse(localStorage.getItem('hinomori_settings'));
    if (s) { settings = Object.assign(settings, s); }
  } catch (e) {}
  el.sizeSlider.value = settings.size;
  el.opacitySlider.value = settings.opacity;
  el.muteChk.checked = settings.mute;
  el.leftChk.checked = settings.left;
  applySettings();
}

function applySettings() {
  Audio.muted = settings.mute;
  var pad = document.getElementById('pad');
  var btns = document.getElementById('btns');
  if (pad) pad.style.transform = 'scale(' + settings.size + ')';
  if (btns) btns.style.transform = 'scale(' + settings.size + ')';
  var ctrls = document.getElementById('touchLayer');
  if (ctrls) ctrls.style.opacity = settings.opacity;
  if (settings.left) {
    document.body.classList.add('lefthanded');
  } else {
    document.body.classList.remove('lefthanded');
  }
}

function saveSettings() {
  try { localStorage.setItem('hinomori_settings', JSON.stringify(settings)); } catch (e) {}
}

function togglePause() {
  if (state === 'playing') { state = 'paused'; }
  else if (state === 'paused') { state = 'playing'; lastT = 0; }
}

function showTitle() { el.title.style.display = 'flex'; el.endScreen.style.display = 'none'; el.hud.style.display = 'none'; }
function hideTitle() { el.title.style.display = 'none'; el.hud.style.display = 'block'; }
function showEndScreen(win) {
  el.endTitle.textContent = win ? 'THE TEMPLE IS CLEAR' : 'FALLEN';
  el.endTitle.style.color = win ? '#ffd54a' : '#e74c3c';
  el.endScreen.style.display = 'flex';
  el.hud.style.display = 'none';
}

function updateHUD() {
  if (!player) return;
  if (el.hpFill) el.hpFill.style.width = M.clamp01(player.hp / player.maxHp) * 100 + '%';
  if (el.staFill) el.staFill.style.width = M.clamp01(player.stamina / player.maxStamina) * 100 + '%';
  if (el.stance) {
    el.stance.textContent = STANCES[player.stance].name;
    el.stance.style.color = '#' + STANCES[player.stance].color.toString(16).padStart(6, '0');
  }
  if (el.banner && waveBanner > 0) {
    el.banner.style.opacity = M.clamp01(waveBanner / 1.6);
    el.banner.textContent = bannerText;
  } else if (el.banner) { el.banner.style.opacity = 0; }
}

// ============================================================
// Touch controls
// ============================================================
function bindTouch() {
  var pad = document.getElementById('pad');
  var knob = document.getElementById('knob');
  var stickId = -1, origin = { x: 0, y: 0 };
  var maxR = 50;

  function start(e) {
    var t = e.changedTouches ? e.changedTouches[0] : e;
    if (e.changedTouches && Math.abs(t.clientX - window.innerWidth / 2) > window.innerWidth / 2.2) return; // right side reserved
    stickId = t.pointerId !== undefined ? t.pointerId : 1;
    origin.x = t.clientX; origin.y = t.clientY;
    pad.style.display = 'block';
    e.preventDefault();
  }
  function move(e) {
    if (stickId < 0) return;
    var t = e.changedTouches ? e.changedTouches[0] : e;
    var dx = t.clientX - origin.x, dy = t.clientY - origin.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
    if (knob) knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    var nx = dx / maxR, ny = dy / maxR;
    if (Math.sqrt(nx * nx + ny * ny) < 0.12) { nx = 0; ny = 0; }
    Input.setMove(nx, ny);
    e.preventDefault();
  }
  function end(e) {
    if (stickId < 0) return;
    stickId = -1;
    if (knob) knob.style.transform = 'translate(0,0)';
    Input.setMove(0, 0);
  }
  pad.addEventListener('touchstart', start, { passive: false });
  pad.addEventListener('touchmove', move, { passive: false });
  pad.addEventListener('touchend', end, { passive: false });
  pad.addEventListener('touchcancel', end, { passive: false });

  // mouse fallback
  pad.addEventListener('mousedown', function (e) { start(e); });
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);

  // buttons
  bindBtn('btnLight', function () { Input.pressed.light = true; });
  bindBtn('btnHeavy', function () { Input.pressed.heavy = true; });
  bindBtn('btnDodge', function () { Input.pressed.dodge = true; });
  bindBtn('btnBlock', function () { Input.pressed.block = true; });
  bindBtn('btnStance', function () { Input.pressed.stance = true; });
}

function bindBtn(id, cb) {
  var b = document.getElementById(id);
  if (!b) return;
  var on = function (e) { e.preventDefault(); b.classList.add('active'); cb(); };
  var off = function (e) { e.preventDefault(); b.classList.remove('active'); };
  b.addEventListener('touchstart', on, { passive: false });
  b.addEventListener('touchend', off, { passive: false });
  b.addEventListener('mousedown', on);
  b.addEventListener('mouseup', off);
  b.addEventListener('mouseleave', off);
}

// ============================================================
// Init
// ============================================================
function init() {
  Input.init();
  bindDOM();
  bindTouch();

  // WebGL with WebGL2 -> WebGL1 fallback
  var ctxAttrs = { antialias: false, alpha: false, powerPreference: 'high-performance' };
  try {
    var test2 = document.createElement('canvas').getContext('webgl2');
    if (test2) ctxAttrs.webgl2 = true;
  } catch (e) {}

  try {
    renderer = new THREE.WebGLRenderer({ canvas: el.canvas, context: null, antialias: false });
    // Three.js auto-selects; force fallback handled by renderer
  } catch (e1) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: false });
    } catch (e2) {
      el.canvas.parentNode.innerHTML = '<div style="color:#fff;padding:40px;text-align:center">WebGL unavailable. This game requires WebGL.</div>';
      return;
    }
  }

  // mobile optimizations
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 6, 10);

  clock = new THREE.Clock();

  buildWorld();
  showTitle();

  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'playing') { state = 'paused'; }
    else if (!document.hidden && state === 'paused') { /* stays paused until resume */ }
  });

  // HUD update loop
  setInterval(updateHUD, 80);

  requestAnimationFrame(loop);
}

function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// boot
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})();
