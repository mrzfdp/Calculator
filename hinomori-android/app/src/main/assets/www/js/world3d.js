/* Hinomori 3D - world building, particles and effects */
window.H3 = window.H3 || {};

H3.SCENES3 = [
    { id: 'village', name: 'ROUSHUI VILLAGE', subtitle: 'A quiet village at dusk', music: 'village' },
    { id: 'bamboo', name: 'BAMBOO FOREST', subtitle: 'A path through the green', music: 'bamboo' },
    { id: 'temple', name: 'THE OLD TEMPLE', subtitle: 'A red-armoured swordsman awaits', music: 'temple' }
];

H3.WAVES3 = [
    // village
    [{ type: 'bandit', x: 14, z: -8 }, { type: 'bandit', x: 20, z: 6 }],
    [{ type: 'bandit', x: 10, z: -10 }, { type: 'bandit', x: 18, z: -2 }, { type: 'bandit', x: 24, z: 8 }],
    // bamboo
    [{ type: 'archer', x: 22, z: -12 }, { type: 'bandit', x: 12, z: 6 }],
    [{ type: 'archer', x: 24, z: -8 }, { type: 'bandit', x: 8, z: -6 }, { type: 'bandit', x: 16, z: 10 }],
    [{ type: 'guard', x: 14, z: 4 }, { type: 'archer', x: 24, z: -10 }, { type: 'bandit', x: 18, z: 12 }],
    // temple (then boss)
    [{ type: 'guard', x: 12, z: -6 }, { type: 'guard', x: 20, z: 8 }],
    [{ type: 'bandit', x: 10, z: -10 }, { type: 'archer', x: 24, z: -6 }, { type: 'guard', x: 16, z: 8 }]
];

H3.ARENA = 30; // play radius

H3.buildWorld = function (game, sceneId) {
    var scene = game.scene3d;
    // dispose previous
    if (game.worldGroup && game.worldGroup.parent) game.worldGroup.parent.remove(game.worldGroup);
    game.lights = [];
    game.worldGroup = new THREE.Group();
    scene.add(game.worldGroup);
    var g = game.worldGroup;

    var palette = {
        village: { sky: 0x3a3358, fog: 0x5a4a6e, ground: 0x4a4232, fogDensity: 0.012 },
        bamboo: { sky: 0x2c4a34, fog: 0x3d5c47, ground: 0x33502f, fogDensity: 0.018 },
        temple: { sky: 0x0c1030, fog: 0x1a1f44, ground: 0x2c2c38, fogDensity: 0.014 }
    }[sceneId];

    scene.background = new THREE.Color(palette.sky);
    scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity);

    // lights
    var hemi = new THREE.HemisphereLight(palette.sky, palette.ground, sceneId === 'temple' ? 0.55 : 0.85);
    g.add(hemi);
    var dir = new THREE.DirectionalLight(0xffe8c8, 0.9);
    dir.position.set(-20, 40, 15);
    g.add(dir);
    if (sceneId === 'temple') {
        var moon = new THREE.DirectionalLight(0xaab8ff, 0.5);
        moon.position.set(24, 50, -10);
        g.add(moon);
    }
    game.lights.push(hemi, dir);

    // ground
    var groundMat = H3.mat(palette.ground);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), groundMat);
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);

    // arena boundary ring (low rocks / fence feel)
    for (var i = 0; i < 28; i++) {
        var a = (i / 28) * Math.PI * 2;
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(H3.rand(0.8, 1.8), 0), H3.mat(0x3a3530));
        rock.position.set(Math.cos(a) * (H3.ARENA + 4), H3.rand(0.2, 0.8), Math.sin(a) * (H3.ARENA + 4));
        g.add(rock);
    }

    if (sceneId === 'village') {
        // huts
        for (var h = 0; h < 6; h++) {
            var a2 = H3.rand(0, Math.PI * 2);
            var r = H3.rand(H3.ARENA + 8, H3.ARENA + 22);
            var hut = new THREE.Group();
            hut.position.set(Math.cos(a2) * r, 0, Math.sin(a2) * r);
            hut.rotation.y = H3.rand(0, 3);
            var body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 5), H3.mat(0x6a5436));
            hut.add(body);
            var roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.6, 4), H3.mat(0x3a2c20));
            roof.rotation.y = Math.PI / 4;
            roof.position.y = 4.7;
            hut.add(roof);
            g.add(hut);
        }
        // trees
        for (var t = 0; t < 10; t++) {
            var ta = H3.rand(0, Math.PI * 2), tr = H3.rand(H3.ARENA + 6, H3.ARENA + 26);
            var tree = new THREE.Group();
            tree.position.set(Math.cos(ta) * tr, 0, Math.sin(ta) * tr);
            var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 3.4, 6), H3.mat(0x4a3524));
            trunk.position.y = 1.7;
            tree.add(trunk);
            var fol1 = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3, 7), H3.mat(0x2e4a2a));
            fol1.position.y = 4.2;
            tree.add(fol1);
            var fol2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.4, 7), H3.mat(0x3a5c34));
            fol2.position.y = 5.6;
            tree.add(fol2);
            g.add(tree);
        }
        // lanterns (a few with real lights)
        for (var l = 0; l < 5; l++) {
            var la = H3.rand(0, Math.PI * 2), lr = H3.rand(10, H3.ARENA - 6);
            var lan = new THREE.Group();
            lan.position.set(Math.cos(la) * lr, 0, Math.sin(la) * lr);
            var post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 6), H3.mat(0x2a2620));
            lan.add(post);
            var glow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), H3.mat(0xffa540, { basic: true, opacity: 0.95 }));
            glow.position.y = 3.0;
            lan.add(glow);
            g.add(lan);
            if (l < 3) {
                var pl = new THREE.PointLight(0xffa050, 0.9, 18, 2);
                pl.position.copy(lan.position);
                pl.position.y = 3;
                g.add(pl);
                game.lights.push(pl);
            }
        }
    } else if (sceneId === 'bamboo') {
        // bamboo as regular meshes (shared geometry + a few shared materials)
        // — avoids the instanced-color shader path entirely for max compatibility
        var bambooGeo = new THREE.CylinderGeometry(0.28, 0.38, 1, 6);
        bambooGeo.translate(0, 0.5, 0);
        var bambooMats = [
            H3.mat(0x4e8152), H3.mat(0x3d6b40), H3.mat(0x5a8f5e), H3.mat(0x457049)
        ];
        var count = 200;
        for (var b = 0; b < count; b++) {
            var ba = H3.rand(0, Math.PI * 2);
            var br = H3.rand(H3.ARENA * 0.55, H3.ARENA + 24);
            var hgt = H3.rand(7, 14);
            var stem = new THREE.Mesh(bambooGeo, bambooMats[b % bambooMats.length]);
            stem.position.set(Math.cos(ba) * br, 0, Math.sin(ba) * br);
            stem.rotation.z = H3.rand(-0.05, 0.05);
            stem.rotation.x = H3.rand(-0.05, 0.05);
            stem.scale.set(H3.rand(0.8, 1.4), hgt, H3.rand(0.8, 1.4));
            g.add(stem);
            // a small leaf cluster near the top
            var leaf = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 5), H3.mat(0x4e8152));
            leaf.position.set(stem.position.x, hgt * 0.9, stem.position.z);
            leaf.scale.set(H3.rand(0.7, 1.2), H3.rand(0.7, 1.2), H3.rand(0.7, 1.2));
            g.add(leaf);
        }
        // ground grass patches
        for (var gp = 0; gp < 14; gp++) {
            var gpa = H3.rand(0, Math.PI * 2), gpr = H3.rand(6, H3.ARENA - 4);
            var patch = new THREE.Mesh(new THREE.CircleGeometry(H3.rand(2, 5), 8), H3.mat(0x3d6b3f));
            patch.rotation.x = -Math.PI / 2;
            patch.position.set(Math.cos(gpa) * gpr, 0.03, Math.sin(gpa) * gpr);
            g.add(patch);
        }
    } else {
        // temple: torii gates, stone lanterns, moon, stars
        for (var tg = 0; tg < 3; tg++) {
            var tgx = H3.rand(-H3.ARENA * 0.7, H3.ARENA * 0.7);
            var tgz = -H3.ARENA + 6 + tg * 16;
            var torii = new THREE.Group();
            torii.position.set(tgx, 0, tgz);
            var pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7, 0.9), H3.mat(0x8c2a22));
            pillarL.position.set(-4, 3.5, 0);
            torii.add(pillarL);
            var pillarR = pillarL.clone();
            pillarR.position.set(4, 3.5, 0);
            torii.add(pillarR);
            var beam1 = new THREE.Mesh(new THREE.BoxGeometry(10, 0.7, 1.1), H3.mat(0x8c2a22));
            beam1.position.y = 6.6;
            torii.add(beam1);
            var beam2 = new THREE.Mesh(new THREE.BoxGeometry(11, 0.55, 0.9), H3.mat(0x6e1f18));
            beam2.position.y = 5.6;
            torii.add(beam2);
            g.add(torii);
        }
        // stone lanterns
        for (var sl = 0; sl < 6; sl++) {
            var sla = H3.rand(0, Math.PI * 2), slr = H3.rand(8, H3.ARENA - 6);
            var lan = new THREE.Group();
            lan.position.set(Math.cos(sla) * slr, 0, Math.sin(sla) * slr);
            var baseM = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1), H3.mat(0x4a4a55));
            baseM.position.y = 0.3;
            lan.add(baseM);
            var bodyM = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.8), H3.mat(0x5a5a68));
            bodyM.position.y = 1.3;
            lan.add(bodyM);
            var glowM = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), H3.mat(0xffb060, { basic: true, opacity: 0.95 }));
            glowM.position.y = 2.0;
            lan.add(glowM);
            g.add(lan);
            if (sl < 3) {
                var pl = new THREE.PointLight(0xffa050, 0.8, 16, 2);
                pl.position.copy(lan.position);
                pl.position.y = 2;
                g.add(pl);
                game.lights.push(pl);
            }
        }
        // moon
        var moonMesh = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 16), H3.mat(0xf2efdc, { basic: true }));
        moonMesh.position.set(-40, 46, -70);
        g.add(moonMesh);
        // stars
        var starGeo = new THREE.BufferGeometry();
        var starPos = [];
        for (var s = 0; s < 260; s++) {
            var sa = H3.rand(0, Math.PI * 2);
            var sr = H3.rand(90, 140);
            var sy = H3.rand(10, 90);
            starPos.push(Math.cos(sa) * sr, sy, Math.sin(sa) * sr);
        }
        starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
        var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, sizeAttenuation: true }));
        g.add(stars);
    }
};

/* ---------------- Particles (3D pool) ---------------- */
H3.Particles3 = function (max) {
    this.max = max || 140;
    this.list = [];
    this.pool = [];
};

H3.Particles3.prototype._get = function () {
    if (this.pool.length) return this.pool.pop();
    var m = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })
    );
    return m;
};

H3.Particles3.prototype.spawn = function (o) {
    if (this.list.length >= this.max) {
        var old = this.list.shift();
        this.pool.push(old.mesh);
    }
    var mesh = this._get();
    mesh.material.color.set(o.color === undefined ? 0xffffff : o.color);
    mesh.material.opacity = 1;
    mesh.position.set(o.x, o.y, o.z);
    mesh.scale.setScalar(o.size || 1);
    mesh.visible = true;
    if (!mesh.parent) this.scene.add(mesh);
    this.list.push({
        mesh: mesh,
        vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
        life: o.life || 0.6, maxLife: o.life || 0.6,
        gravity: o.gravity === undefined ? -9 : o.gravity,
        spin: o.spin || 0
    });
};

H3.Particles3.prototype.burst = function (x, y, z, count, opts) {
    for (var i = 0; i < count; i++) {
        var a = opts.angle === undefined ? H3.rand(0, Math.PI * 2) : opts.angle + H3.rand(-opts.spread, opts.spread);
        var sp = H3.rand(opts.speedMin || 4, opts.speedMax || 14);
        this.spawn({
            x: x, y: y, z: z,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (opts.lift || 0), vz: H3.rand(-1, 1) * sp * 0.6,
            life: H3.rand(opts.lifeMin || 0.3, opts.lifeMax || 0.8),
            size: H3.rand(opts.sizeMin || 0.6, opts.sizeMax || 1.6),
            color: opts.color || 0xffffff,
            gravity: opts.gravity === undefined ? -9 : opts.gravity
        });
    }
};

H3.Particles3.prototype.setScene = function (scene) { this.scene = scene; };

H3.Particles3.prototype.update = function (dt) {
    for (var i = this.list.length - 1; i >= 0; i--) {
        var p = this.list[i];
        p.life -= dt;
        if (p.life <= 0) {
            p.mesh.visible = false;
            this.pool.push(p.mesh);
            this.list.splice(i, 1);
            continue;
        }
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = H3.clamp(p.life / p.maxLife, 0, 1);
        if (p.mesh.position.y < 0.05) { p.mesh.position.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
    }
};

H3.Particles3.prototype.clear = function () {
    for (var i = 0; i < this.list.length; i++) {
        this.list[i].mesh.visible = false;
        this.pool.push(this.list[i].mesh);
    }
    this.list.length = 0;
};

H3.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
H3.rand = function (a, b) { return a + Math.random() * (b - a); };
H3.choice = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
H3.dist3 = function (ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    return Math.sqrt(dx * dx + dz * dz);
};
