/* Hinomori 3D - procedural low-poly characters (samurai, enemies, boss) */
window.H3 = window.H3 || {};

H3.mat = function (color, opts) {
    var o = opts || {};
    var m = new THREE.MeshLambertMaterial({ color: color });
    if (o.transparent) { m.transparent = true; m.opacity = o.opacity === undefined ? 1 : o.opacity; }
    if (o.basic) m = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: o.opacity === undefined ? 1 : o.opacity });
    return m;
};

/* Build a samurai-like humanoid. Faces +Z.
   Returns { group, parts: {legL, legR, armL, armR, katana, head, body}, materials: [] } */
H3.createSamurai = function (colors) {
    var c = colors || {};
    var kimono = c.kimono || 0x2f4257;
    var legCol = c.leg || 0x1c2430;
    var skin = c.skin || 0xe8c39e;
    var armor = c.armor;
    var scale = c.scale || 1;

    var group = new THREE.Group();
    var materials = [];
    function part(geo, color, x, y, z, rx, ry, rz, opts) {
        var o = opts || {};
        o.transparent = true; // characters fade on death
        var m = H3.mat(color, o);
        materials.push(m);
        var mesh = new THREE.Mesh(geo, m);
        mesh.position.set(x, y, z);
        mesh.rotation.set(rx || 0, ry || 0, rz || 0);
        group.add(mesh);
        return mesh;
    }

    // torso
    part(new THREE.BoxGeometry(1.0, 1.3, 0.62), kimono, 0, 1.75, 0);
    // obi
    part(new THREE.BoxGeometry(1.06, 0.22, 0.68), c.obi || 0x8a1f1f, 0, 1.18, 0);
    // shoulders / armor
    if (armor) {
        part(new THREE.BoxGeometry(0.44, 0.34, 0.6), armor, -0.62, 2.22, 0);
        part(new THREE.BoxGeometry(0.44, 0.34, 0.6), armor, 0.62, 2.22, 0);
    }
    // head
    var head = part(new THREE.BoxGeometry(0.44, 0.46, 0.44), skin, 0, 2.72, 0);
    // topknot
    part(new THREE.BoxGeometry(0.16, 0.16, 0.16), 0x1c1410, 0, 2.97, 0);
    // helmet
    if (c.helmet) {
        part(new THREE.BoxGeometry(0.52, 0.2, 0.52), c.helmetColor || 0x2a2a33, 0, 2.92, 0);
        part(new THREE.BoxGeometry(0.1, 0.18, 0.1), c.crest || 0xc9a227, 0, 3.06, 0);
    }

    // leg pivots at hip
    function leg(x) {
        var pivot = new THREE.Group();
        pivot.position.set(x, 1.12, 0);
        group.add(pivot);
        var m = H3.mat(legCol, { transparent: true });
        materials.push(m);
        var mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.05, 0.28), m);
        mesh.position.set(0, -0.52, 0);
        pivot.add(mesh);
        return pivot;
    }
    var legL = leg(-0.26), legR = leg(0.26);

    // arm pivots at shoulder
    function arm(x, withSword) {
        var pivot = new THREE.Group();
        pivot.position.set(x, 2.28, 0);
        group.add(pivot);
        var m = H3.mat(skin, { transparent: true });
        materials.push(m);
        var mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.24), m);
        mesh.position.set(0, -0.48, 0);
        pivot.add(mesh);
        if (withSword) {
            var km = H3.mat(0xe8edf2, { transparent: true });
            materials.push(km);
            var katana = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.1), km);
            katana.position.set(0, -0.72, 1.0);
            pivot.add(katana);
            var h = H3.mat(0x1a1a22, { transparent: true });
            materials.push(h);
            var hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.2), h);
            katana.add(hilt);
            katana.position.z = 1.0;
            return { pivot: pivot, katana: katana };
        }
        return { pivot: pivot, katana: null };
    }
    var armL = arm(-0.56, false);
    var armR = arm(0.56, true);

    group.scale.setScalar(scale);
    return { group: group, legL: legL, legR: legR, armL: armL.pivot, armR: armR, katana: armR.katana, materials: materials, isSamurai: true };
};

/* Simpler humanoid for enemies */
H3.createEnemy = function (type) {
    var colors = {
        bandit: { kimono: 0x5a4a3a, leg: 0x33291f, skin: 0xd9b08c },
        guard: { kimono: 0x3a3f4a, leg: 0x22262e, skin: 0xd9b08c, armor: 0x4a4a55, helmet: true, helmetColor: 0x3a3a44, crest: 0x8a1f1f },
        archer: { kimono: 0x4a4a3a, leg: 0x2c2c24, skin: 0xd9b08c }
    }[type];
    colors.scale = 0.95;
    var a = H3.createSamurai(colors);
    if (type === 'archer') {
        // bow instead of sword: remove katana (child of the arm pivot), add bow
        if (a.katana && a.katana.parent) a.katana.parent.remove(a.katana);
        var bm = H3.mat(0x7a5a32);
        a.materials.push(bm);
        var bow = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 12, Math.PI * 1.1), bm);
        bow.position.set(0.3, 1.85, 0.5);
        bow.rotation.x = Math.PI / 2;
        a.group.add(bow);
        a.bow = bow;
    }
    a.type = type;
    return a;
};

H3.createBoss = function () {
    return H3.createSamurai({
        kimono: 0x6e1a1a, leg: 0x3a0d0d, skin: 0xe0bd97,
        armor: 0x9c2424, helmet: true, helmetColor: 0x4a1010, crest: 0xffd54a,
        obi: 0xffd54a, scale: 1.75
    });
};

/* Animate a samurai actor. state + t (seconds) + opts {swing, speed} */
H3.animateActor = function (a, state, t, opts) {
    var o = opts || {};
    var swing = o.swing || 0;
    var walk = o.speed || 0;
    var legL = a.legL, legR = a.legR, armL = a.armL, armR = a.armRpivot ? a.armRpivot : a.armR;
    var katana = a.katana;

    legL.rotation.x = 0; legR.rotation.x = 0;
    armL.rotation.x = 0;
    if (armR && armR.pivot) armR.pivot.rotation.x = 0;
    var armRP = (a.armR && a.armR.pivot) ? a.armR.pivot : null;
    var katanaP = katana;

    if (state === 'run' || walk > 0.2) {
        var s = Math.sin(t * 12) * 0.75 * Math.min(1, walk);
        legL.rotation.x = s;
        legR.rotation.x = -s;
        armL.rotation.x = -s * 0.6;
        if (armRP) armRP.rotation.x = s * 0.6;
        a.group.rotation.z = 0.04;
    } else {
        a.group.rotation.z = 0;
    }

    if (state === 'idle') {
        var b = Math.sin(t * 3) * 0.04;
        a.group.position.y = b;
        armL.rotation.x = -0.12;
        if (armRP) armRP.rotation.x = -0.25;
        if (katanaP) katanaP.rotation.x = 0.35;
    } else if (state === 'jump') {
        legL.rotation.x = -0.5; legR.rotation.x = 0.4;
        armL.rotation.x = -1.4;
        if (armRP) armRP.rotation.x = -1.4;
        a.group.rotation.z = 0.1;
    } else if (state === 'dash') {
        legL.rotation.x = 0.9; legR.rotation.x = -0.9;
        armL.rotation.x = -1.5;
        if (armRP) armRP.rotation.x = -1.2;
        a.group.rotation.x = -0.25;
    } else if (state === 'guard') {
        armL.rotation.x = -2.4;
        if (armRP) armRP.rotation.x = -2.2;
        if (katanaP) katanaP.rotation.x = -0.2;
        legL.rotation.x = -0.15; legR.rotation.x = 0.2;
    } else if (state === 'hurt') {
        armL.rotation.x = -2.6;
        if (armRP) armRP.rotation.x = -2.4;
        a.group.rotation.x = 0.3;
        a.group.rotation.z = -0.1;
    } else if (state === 'attack1' || state === 'attack2' || state === 'attack3') {
        armL.rotation.x = -1.2;
        // slash: arm swings from raised-back to forward-down
        var ang;
        if (swing < 0.32) ang = -2.5 + (swing / 0.32) * 1.6;
        else ang = -0.9 + ((swing - 0.32) / 0.68) * 2.4;
        if (armRP) armRP.rotation.x = ang;
        if (katanaP) katanaP.rotation.x = ang * 0.3 - 0.4;
        legL.rotation.x = 0.25; legR.rotation.x = -0.25;
        a.group.rotation.x = swing < 0.32 ? 0.12 : -0.18;
    } else if (state === 'counter') {
        armL.rotation.x = -1.5;
        if (armRP) armRP.rotation.x = -2.6 + swing * 4.6;
        if (katanaP) katanaP.rotation.x = -0.8;
    } else if (state === 'finisher') {
        armL.rotation.x = -1.8;
        var fa = swing < 0.4 ? -2.9 + (swing / 0.4) * 2.2 : -0.7 - ((swing - 0.4) / 0.6) * 0.8;
        if (armRP) armRP.rotation.x = fa;
        if (katanaP) katanaP.rotation.x = fa * 0.4;
        a.group.rotation.x = swing < 0.4 ? -0.35 : 0.25;
    } else if (state === 'dead') {
        // handled by game (fall + fade)
    }
};

/* Fake blob shadow disc under an actor */
H3.makeShadow = function () {
    var m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
};
