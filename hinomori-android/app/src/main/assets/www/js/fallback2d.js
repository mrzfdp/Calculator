/* Hinomori - guaranteed 2D fallback game.
   Used automatically when WebGL is unavailable or the 3D render fails,
   so the game is never broken. Same combat loop: combo, finisher,
   counter, last-chance QTE, two-phase boss. */
window.H3 = window.H3 || {};

H3.FB = {};

H3.FB.CONFIG = {
    W: 1280, H: 720,
    GROUND_Y: 600,
    ARENA_LEFT: -160, ARENA_RIGHT: 1660,
    GRAVITY: 2200,
    PLAYER: {
        maxHp: 100, speed: 270, jumpVel: 660, comboWindow: 0.8,
        swing: [0.34, 0.10, 0.22, 0.13], dmg: [24, 26, 32],
        dashSpeed: 820, dashDur: 0.22, dashCd: 0.65,
        guardDur: 0.5, parryStart: 0.05, parryEnd: 0.24,
        hurtTime: 0.4, hitFlashTime: 0.12
    },
    ENEMY: {
        bandit: { hp: 62, speed: 125, dmg: 12, range: 95, windup: 0.45, active: 0.14, recover: 0.55 },
        guard: { hp: 110, speed: 95, dmg: 15, range: 98, windup: 0.55, active: 0.14, recover: 0.65, guardHp: 80, blocks: true },
        archer: { hp: 52, speed: 95, dmg: 10, range: 430, minRange: 230, windup: 0.7, active: 0.10, recover: 0.85, shoot: true }
    },
    BOSS: { hp: 720, speed: 135, dmg: 24, lungeDmg: 34 }
};

H3.FB.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
H3.FB.lerp = function (a, b, t) { return a + (b - a) * Math.min(1, Math.max(0, t)); };
H3.FB.rand = function (a, b) { return a + Math.random() * (b - a); };
H3.FB.choice = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
H3.FB.aabb = function (ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
};
H3.FB.approach = function (cur, target, step) {
    if (cur < target) return Math.min(cur + step, target);
    return Math.max(cur - step, target);
};
H3.FB.dist = function (ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
};
H3.FB.mix = function (c1, c2, t) {
    var a = H3.FB.hex(c1), b = H3.FB.hex(c2);
    return 'rgb(' + Math.round(H3.FB.lerp(a[0], b[0], t)) + ',' +
        Math.round(H3.FB.lerp(a[1], b[1], t)) + ',' +
        Math.round(H3.FB.lerp(a[2], b[2], t)) + ')';
};
H3.FB.hex = function (c) {
    if (c.charAt(0) !== '#') return [128, 128, 128];
    if (c.length === 4) return [parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16), parseInt(c[3] + c[3], 16)];
    return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)];
};

H3.FB.Particles = function () { this.list = []; };
H3.FB.Particles.prototype.spawn = function (o) {
    this.list.push({
        x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0,
        life: o.life || 0.6, maxLife: o.life || 0.6, size: o.size || 4,
        color: o.color || '#fff', gravity: o.gravity || 0,
        type: o.type || 'spark', rot: o.rot || 0
    });
};
H3.FB.Particles.prototype.burst = function (x, y, count, opts) {
    for (var i = 0; i < count; i++) {
        var a = opts.angle !== undefined ? opts.angle + H3.FB.rand(-opts.spread, opts.spread) : H3.FB.rand(0, Math.PI * 2);
        var sp = H3.FB.rand(opts.speedMin || 60, opts.speedMax || 320);
        this.spawn({
            x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.lift || 0),
            life: H3.FB.rand(opts.lifeMin || 0.25, opts.lifeMax || 0.7),
            size: H3.FB.rand(opts.sizeMin || 2, opts.sizeMax || 6),
            color: H3.FB.choice(opts.colors || ['#fff']),
            gravity: opts.gravity === undefined ? 900 : opts.gravity,
            type: opts.type || 'spark'
        });
    }
};
H3.FB.Particles.prototype.update = function (dt) {
    var l = this.list;
    for (var i = l.length - 1; i >= 0; i--) {
        var p = l[i];
        p.life -= dt;
        if (p.life <= 0) { l.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
    }
};
H3.FB.Particles.prototype.draw = function (ctx, camX) {
    var l = this.list;
    for (var i = 0; i < l.length; i++) {
        var p = l[i];
        var t = H3.FB.clamp(p.life / p.maxLife, 0, 1);
        var x = Math.round(p.x - camX);
        ctx.globalAlpha = t;
        ctx.fillStyle = p.color;
        if (p.type === 'ring') {
            ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, 4 * t);
            ctx.beginPath(); ctx.arc(x, Math.round(p.y), (1 - t) * p.size, 0, Math.PI * 2); ctx.stroke();
        } else if (p.type === 'slash') {
            ctx.strokeStyle = p.color; ctx.lineWidth = 3 * t + 1;
            ctx.beginPath(); ctx.arc(x, Math.round(p.y), p.size, p.rot, p.rot + 1.6); ctx.stroke();
        } else {
            ctx.fillRect(x - p.size / 2, Math.round(p.y - p.size / 2), p.size, p.size);
        }
    }
    ctx.globalAlpha = 1;
};
H3.FB.Particles.prototype.clear = function () { this.list.length = 0; };

/* ---------------- Player ---------------- */
H3.FB.Player = function (game) {
    var C = H3.FB.CONFIG.PLAYER;
    this.game = game;
    this.x = 400; this.y = H3.FB.CONFIG.GROUND_Y;
    this.vx = 0; this.vy = 0; this.facing = 1;
    this.maxHp = C.maxHp; this.hp = C.maxHp;
    this.state = 'idle'; this.t = 0; this.swingT = 0;
    this.comboStep = 0; this.comboTimer = 0; this.attackHitDone = false;
    this.dashTimer = 0; this.dashCd = 0; this.dashDir = 1;
    this.guardTimer = 0; this.parryActive = false;
    this.hurtTimer = 0; this.hitFlash = 0; this.invuln = 0;
    this.dead = false; this.lastChanceUsed = false;
    this.finisherT = 0; this._pendingFinisher = null;
    this.counterTimer = 0; this.counterHitDone = false;
    this.kimono = '#2f4257';
};
H3.FB.Player.prototype.canAct = function () {
    return !this.dead && this.state !== 'hurt' && this.state !== 'finisher' &&
        this.state !== 'attack1' && this.state !== 'attack2' && this.state !== 'attack3' &&
        this.state !== 'counter';
};
H3.FB.Player.prototype.update = function (dt, input) {
    var C = H3.FB.CONFIG.PLAYER, g = this.game;
    this.t += dt;
    if (this.dead) return;
    this.comboTimer -= dt; this.dashCd -= dt; this.invuln -= dt;
    this.hitFlash -= dt; this.hurtTimer -= dt;

    if (this.state === 'hurt') {
        this.vx *= (1 - 3 * dt);
        if (this.hurtTimer <= 0) this.state = 'idle';
    } else if (this.state === 'dash') {
        this.dashTimer -= dt;
        this.vx = this.dashDir * C.dashSpeed;
        if (this.dashTimer <= 0) { this.state = 'idle'; this.vx *= 0.4; }
    } else if (this.state === 'finisher') {
        this.finisherT += dt / 0.65;
        this.vx *= (1 - 4 * dt);
        if (this._pendingFinisher && this.finisherT > 0.35 && this.finisherT < 0.6) {
            var tgt = this._pendingFinisher; this._pendingFinisher = null;
            g.applyFinisher(tgt, this);
        }
        if (this.finisherT >= 1) this.state = 'idle';
    } else if (this.state === 'counter') {
        this.counterTimer -= dt;
        this.swingT = 1 - this.counterTimer / 0.35;
        if (!this.counterHitDone && this.swingT > 0.45) { this.counterHitDone = true; g.playerCounterHit(this); }
        if (this.counterTimer <= 0) this.state = 'idle';
    } else if (this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
        this.swingT += dt / C.swing[0];
        this.vx *= (1 - 5 * dt);
        if (!this.attackHitDone && this.swingT >= C.swing[1] / C.swing[0]) {
            this.attackHitDone = true; g.playerAttackHit(this);
        }
        if (this.swingT >= 1) { this.state = 'idle'; this.swingT = 0; }
    } else {
        var move = 0;
        if (input.isDown('left')) move -= 1;
        if (input.isDown('right')) move += 1;
        if (move === 0 && input.move && Math.abs(input.move.x) > 0.3) move = input.move.x > 0 ? 1 : -1;
        if (move !== 0) {
            this.facing = move;
            this.vx = H3.FB.approach(this.vx, move * C.speed, C.speed * 12 * dt);
            if (this.state !== 'jump') this.state = 'run';
        } else {
            this.vx = H3.FB.approach(this.vx, 0, C.speed * 10 * dt);
            if (this.state === 'run') this.state = 'idle';
        }
        if (input.consume('jump') && this.y >= H3.FB.CONFIG.GROUND_Y - 1) {
            this.vy = -C.jumpVel; this.state = 'jump'; g.audio.jump();
        }
        if (input.isDown('guard')) {
            if (this.state !== 'guard') { this.state = 'guard'; this.guardTimer = 0; this.parryActive = false; }
            this.guardTimer += dt;
            this.parryActive = this.guardTimer >= C.parryStart && this.guardTimer <= C.parryEnd;
            this.vx = H3.FB.approach(this.vx, 0, C.speed * 8 * dt);
        } else if (this.state === 'guard') {
            if (this.guardTimer >= C.guardDur) this.state = 'idle';
        }
    }

    if (this.canAct() || this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
        if (input.consume('attack')) {
            if (g.tryCounter(this)) {
                this.state = 'counter'; this.counterTimer = 0.35; this.counterHitDone = false; this.swingT = 0;
                g.slowmo(0.35, 0.45); g.flashScreen(0.5, 0.15);
            } else if (g.finisherTarget && g.finisherTarget.state !== 'dead' &&
                       this.canAct() && Math.abs(g.finisherTarget.x - this.x) < 150) {
                var t = g.finisherTarget; g.finisherTarget = null; this.startFinisher(t);
            } else if (this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
                if (this.comboTimer > 0 && this.comboStep < 3) this._startSwing();
            } else if (this.state === 'guard') {
                this.state = 'idle'; this._startSwing();
            } else if (this.y >= H3.FB.CONFIG.GROUND_Y - 1) {
                this._startSwing();
            }
        }
        if (input.consume('dash') && this.dashCd <= 0 && this.state !== 'guard') {
            this.state = 'dash'; this.dashTimer = C.dashDur; this.dashCd = C.dashCd;
            this.dashDir = input.isDown('left') ? -1 : input.isDown('right') ? 1 : this.facing;
            this.invuln = Math.max(this.invuln, C.dashDur + 0.05);
            g.audio.dash();
        }
    }

    this.vy += H3.FB.CONFIG.GRAVITY * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.y >= H3.FB.CONFIG.GROUND_Y) {
        this.y = H3.FB.CONFIG.GROUND_Y; this.vy = 0;
        if (this.state === 'jump') this.state = 'idle';
    }
    this.x = H3.FB.clamp(this.x, H3.FB.CONFIG.ARENA_LEFT + 40, H3.FB.CONFIG.ARENA_RIGHT - 40);
};
H3.FB.Player.prototype._startSwing = function () {
    var C = H3.FB.CONFIG.PLAYER;
    this.comboStep = this.comboTimer > 0 ? Math.min(3, this.comboStep + 1) : 1;
    this.state = 'attack' + this.comboStep;
    this.swingT = 0; this.attackHitDone = false;
    this.game.audio.swing();
};
H3.FB.Player.prototype.attackHitbox = function () {
    var w = 118, h = 108;
    var x = this.facing > 0 ? this.x + 14 : this.x - 14 - w;
    return { x: x, y: this.y - 108, w: w, h: h };
};
H3.FB.Player.prototype.takeDamage = function (dmg, srcX) {
    var C = H3.FB.CONFIG.PLAYER, g = this.game;
    if (this.dead || this.invuln > 0) return;
    if (this.state === 'guard') {
        if (this.parryActive) {
            this.parryActive = false; this.invuln = 0.7;
            g.audio.perfect(); g.flashScreen(0.4, 0.1);
            g.particles.burst(this.x + this.facing * 30, this.y - 95, 14, {
                angle: this.facing > 0 ? -0.6 : Math.PI + 0.6, spread: 1.4,
                colors: ['#ffe9a0', '#ffd54a'], speedMin: 120, speedMax: 340, gravity: 300
            });
            return;
        }
        dmg *= 0.25; g.audio.guardClang();
    }
    this.hp -= dmg; this.hitFlash = C.hitFlashTime;
    var dir = (this.x - srcX) >= 0 ? 1 : -1;
    this.vx = dir * 260; this.hurtTimer = C.hurtTime; this.state = 'hurt';
    this.comboStep = 0; this.comboTimer = 0;
    g.audio.hurt(); g.shake(8);
    g.particles.burst(this.x, this.y - 95, 10, { colors: ['#c0392b', '#e74c3c'], speedMin: 80, speedMax: 260 });
    if (this.hp <= 0) { this.hp = 0; g.triggerLastChance(this); }
};
H3.FB.Player.prototype.startFinisher = function (target) {
    this.state = 'finisher'; this.finisherT = 0; this._pendingFinisher = target;
    var g = this.game;
    g.hitstop(0.28); g.slowmo(0.7, 0.4); g.flashScreen(0.85, 0.4);
    g.audio.finisher(); g.shake(14);
    g.particles.burst(this.x + this.facing * 55, this.y - 90, 26, {
        angle: this.facing > 0 ? -0.7 : Math.PI + 0.7, spread: 1.8,
        colors: ['#fff', '#ffe9a0', '#e74c3c'], speedMin: 150, speedMax: 520, gravity: 800, type: 'slash'
    });
};
H3.FB.Player.prototype.die = function () {
    this.dead = true; this.state = 'dead';
    this.game.audio.defeat(); this.game.onPlayerDead();
};

/* ---------------- Enemy ---------------- */
H3.FB.Enemy = function (type, x, game) {
    var cfg = H3.FB.CONFIG.ENEMY[type];
    this.game = game; this.type = type; this.cfg = cfg;
    this.x = x; this.y = H3.FB.CONFIG.GROUND_Y; this.vx = 0; this.facing = -1;
    this.maxHp = cfg.hp; this.hp = cfg.hp;
    this.maxGuardHp = cfg.guardHp || 0; this.guardHp = cfg.guardHp || 0;
    this.blocks = !!cfg.blocks;
    this.state = 'chase'; this.t = H3.FB.rand(0, 5); this.timer = 0;
    this.atkProgress = 0; this.finisherT = 0; this.hitFlash = 0;
    this.moving = false; this.deadFade = 1; this.opportunity = false;
    this._resolved = false; this.atkCd = H3.FB.rand(0.6, 1.6);
    this.kimono = type === 'bandit' ? '#5a4a3a' : type === 'guard' ? '#3a3f4a' : '#4a4a3a';
};
H3.FB.Enemy.prototype.update = function (dt, game) {
    var cfg = this.cfg, p = game.player;
    this.t += dt; this.hitFlash -= dt; this.atkCd -= dt;
    if (this.state === 'dead') { this.deadFade -= dt * 1.4; this.vx *= (1 - 3 * dt); this.x += this.vx * dt; return; }
    this.timer -= dt;
    var dx = p.x - this.x, adx = Math.abs(dx);
    this.facing = dx >= 0 ? 1 : -1;
    switch (this.state) {
        case 'chase':
            this.moving = false;
            if (cfg.shoot) {
                if (adx < cfg.minRange) { this.x -= this.facing * cfg.speed * dt; this.moving = true; }
                else if (adx > cfg.range) { this.x += this.facing * cfg.speed * dt; this.moving = true; }
                else if (this.atkCd <= 0) { this.state = 'telegraph'; this.timer = cfg.windup; this._resolved = false; }
            } else {
                if (adx > cfg.range * 0.8) { this.x += this.facing * cfg.speed * dt; this.moving = true; }
                else if (this.atkCd <= 0) { this.state = 'telegraph'; this.timer = cfg.windup; this._resolved = false; }
            }
            this.vx = this.moving ? this.facing * cfg.speed : 0;
            this.x += this.vx * dt;
            break;
        case 'telegraph':
            this.vx = 0;
            if (this.timer <= 0) { this.state = 'attack'; this.timer = cfg.active; this.atkProgress = 0; }
            break;
        case 'attack':
            this.atkProgress = 1 - this.timer / cfg.active;
            this.vx = 0;
            if (!this._resolved) {
                this._resolved = true;
                if (cfg.shoot) game.spawnArrow(this.x + this.facing * 30, this.y - 100, this.facing, cfg.dmg);
                else { var hb = this.attackHitbox(); game.enemyAttackHit(this, hb, cfg.dmg); }
            }
            if (this.timer <= 0) { this._resolved = false; this.state = 'recover'; this.timer = cfg.recover; this.atkCd = H3.FB.rand(0.8, 1.8); }
            break;
        case 'recover':
            this.vx = 0;
            if (this.timer <= 0) { this.state = 'chase'; this.opportunity = false; }
            break;
        case 'hurt':
            this.vx *= (1 - 4 * dt); this.x += this.vx * dt;
            if (this.timer <= 0) this.state = 'chase';
            break;
        case 'stagger':
            this.vx *= (1 - 3 * dt); this.x += this.vx * dt;
            if (this.timer <= 0) { this.state = 'chase'; this.opportunity = false; }
            break;
    }
    this.x = H3.FB.clamp(this.x, H3.FB.CONFIG.ARENA_LEFT + 30, H3.FB.CONFIG.ARENA_RIGHT - 30);
};
H3.FB.Enemy.prototype.attackHitbox = function () {
    var w = 92, h = 96;
    var x = this.facing > 0 ? this.x + 6 : this.x - 6 - w;
    return { x: x, y: this.y - 100, w: w, h: h };
};
H3.FB.Enemy.prototype.takeDamage = function (dmg, game) {
    if (this.state === 'dead') return;
    if (this.blocks && this.guardHp > 0 && this.state !== 'stagger' && this.state !== 'hurt') {
        this.guardHp -= dmg * 0.9;
        game.audio.guardClang(); game.shake(4);
        g_particles(game, this.x + this.facing * 34, this.y - 100, 8, ['#cfd8e0', '#ffb347']);
        if (this.guardHp <= 0) {
            this.guardHp = 0; this.state = 'stagger'; this.timer = 1.1; this.opportunity = true;
            game.audio.hit(); game.shake(6);
        }
        return;
    }
    this.hp -= dmg; this.hitFlash = 0.12;
    game.audio.hit();
    g_particles(game, this.x + this.facing * 20, this.y - 95, 8, ['#fff', '#ffe9a0']);
    if (this.hp <= 0) {
        this.hp = 0; this.state = 'dead'; this.deadFade = 0.7;
        this.vx = this.facing * -180;
        g_particles(game, this.x, this.y - 85, 20, ['#c0392b', '#8e2a1e', '#fff']);
        game.flashScreen(0.5, 0.15);
        return;
    }
    if (this.state !== 'stagger' && this.state !== 'telegraph') {
        this.state = 'hurt'; this.timer = 0.28;
        this.vx = (this.x < game.player.x ? -1 : 1) * 160;
    }
    if (this.hp / this.maxHp < 0.2 && this.state !== 'stagger') this.opportunity = true;
};
function g_particles(game, x, y, n, colors) {
    game.particles.burst(x, y, n, { colors: colors, speedMin: 100, speedMax: 320, gravity: 600 });
}

/* ---------------- Boss ---------------- */
H3.FB.Boss = function (game) {
    var C = H3.FB.CONFIG.BOSS;
    this.game = game; this.cfg = C;
    this.x = H3.FB.CONFIG.ARENA_RIGHT - 220; this.y = H3.FB.CONFIG.GROUND_Y;
    this.vx = 0; this.facing = -1;
    this.maxHp = C.hp; this.hp = C.hp;
    this.state = 'idle'; this.t = 0; this.timer = 1.2;
    this.swingT = 0; this.comboStep = 0; this.dashDir = 0;
    this.strikeX = 0; this.hitFlash = 0; this.invuln = 0;
    this.phase2 = false; this.dead = false; this.deathT = 0;
    this._resolved = false;
};
H3.FB.Boss.prototype.update = function (dt, game) {
    var C = this.cfg, p = game.player;
    this.t += dt; this.hitFlash -= dt; this.invuln -= dt;
    if (this.dead) { this.deathT += dt; this.vx *= (1 - 3 * dt); this.x += this.vx * dt; return; }
    this.timer -= dt;
    var dx = p.x - this.x, adx = Math.abs(dx);
    this.facing = dx >= 0 ? 1 : -1;
    switch (this.state) {
        case 'idle': case 'approach':
            if (adx > 330) { this.x += this.facing * C.speed * dt; this.vx = this.facing * C.speed; this.state = 'approach'; }
            else {
                this.vx = 0;
                if (this.timer <= 0) {
                    if (this.phase2 && Math.random() < 0.45) this._startVanish();
                    else if (!this.phase2 && Math.random() < 0.35) this._startDash(dx);
                    else this._startCombo();
                }
            }
            break;
        case 'combo':
            this.swingT += dt / 0.5; this.vx = 0;
            if (!this._resolved) {
                this._resolved = true;
                game.enemyAttackHit(this, { x: this.facing > 0 ? this.x + 20 : this.x - 132, y: this.y - 130, w: 124, h: 130 }, C.dmg);
            }
            if (this.swingT >= 1) {
                this._resolved = false; this.comboStep++;
                if (this.comboStep >= 3) { this.comboStep = 0; this.state = 'recover'; this.timer = 1.0; }
                else this.swingT = 0;
            }
            break;
        case 'telegraph_dash':
            this.vx = 0;
            if (this.timer <= 0) { this.state = 'dash'; this._resolved = false; game.audio.swoosh(); }
            break;
        case 'dash':
            this.vx = this.dashDir * 620; this.x += this.vx * dt;
            if (!this._resolved && Math.abs(this.x - p.x) < 70) {
                this._resolved = true;
                game.enemyAttackHit(this, { x: this.x - 70, y: this.y - 130, w: 140, h: 130 }, C.dmg);
                game.shake(10);
            }
            if (this.x < H3.FB.CONFIG.ARENA_LEFT + 80 || this.x > H3.FB.CONFIG.ARENA_RIGHT - 80) {
                this._resolved = false; this.state = 'recover'; this.timer = 1.1;
                this.x = H3.FB.clamp(this.x, H3.FB.CONFIG.ARENA_LEFT + 120, H3.FB.CONFIG.ARENA_RIGHT - 120);
            }
            break;
        case 'vanish':
            this.vx = 0; this.invuln = Math.max(this.invuln, 0.1);
            game.particles.burst(this.x, this.y - 90, 1, { colors: ['rgba(200,205,215,0.5)'], type: 'ash', speedMin: 20, speedMax: 90, gravity: -40, lifeMin: 0.5, lifeMax: 0.9, sizeMin: 5, sizeMax: 12 });
            if (this.timer <= 0) {
                this.strikeX = H3.FB.clamp(p.x + H3.FB.rand(-320, 320), H3.FB.CONFIG.ARENA_LEFT + 150, H3.FB.CONFIG.ARENA_RIGHT - 150);
                game.particles.spawn({ x: this.strikeX, y: H3.FB.CONFIG.GROUND_Y - 10, life: 1.0, size: 130, color: 'rgba(231,76,60,0.9)', type: 'ring' });
                game.particles.spawn({ x: this.strikeX, y: H3.FB.CONFIG.GROUND_Y - 10, life: 1.0, size: 90, color: 'rgba(255,180,120,0.7)', type: 'ring' });
                this.state = 'telegraph'; this.timer = 1.05;
            }
            break;
        case 'telegraph':
            this.vx = 0;
            if (this.timer <= 0) {
                this.x = this.strikeX; this.facing = p.x >= this.x ? 1 : -1;
                game.particles.burst(this.x, this.y - 80, 22, { colors: ['rgba(200,205,215,0.6)'], type: 'ash', speedMin: 60, speedMax: 240, gravity: 60 });
                game.audio.ash();
                this.state = 'lunge'; this.swingT = 0; this.timer = 0.6; this._resolved = false;
            }
            break;
        case 'lunge':
            this.swingT += dt / 0.6; this.vx = 0;
            if (!this._resolved && this.swingT > 0.45) {
                this._resolved = true;
                game.enemyAttackHit(this, { x: this.x - 80, y: this.y - 150, w: 160, h: 150 }, C.lungeDmg);
                game.shake(16); game.flashScreen(0.6, 0.2);
            }
            if (this.timer <= 0) { this._resolved = false; this.state = 'recover'; this.timer = 1.3; }
            break;
        case 'recover':
            this.vx *= (1 - 4 * dt); this.x += this.vx * dt;
            if (this.timer <= 0) { this.state = 'idle'; this.timer = H3.FB.rand(0.7, 1.4); }
            break;
        case 'hurt':
            this.vx *= (1 - 4 * dt); this.x += this.vx * dt;
            if (this.timer <= 0) { this.state = 'recover'; this.timer = 0.7; }
            break;
        case 'phase2':
            this.vx = 0;
            if (this.timer <= 0) { this.state = 'idle'; this.timer = H3.FB.rand(0.6, 1.1); }
            break;
    }
    this.x = H3.FB.clamp(this.x, H3.FB.CONFIG.ARENA_LEFT + 60, H3.FB.CONFIG.ARENA_RIGHT - 60);
};
H3.FB.Boss.prototype._startCombo = function () {
    this.state = 'combo'; this.comboStep = 0; this.swingT = 0; this.timer = 0.5; this._resolved = false;
    this.game.audio.swoosh();
};
H3.FB.Boss.prototype._startDash = function (dx) {
    this.state = 'telegraph_dash'; this.dashDir = dx >= 0 ? 1 : -1; this.timer = 0.5;
};
H3.FB.Boss.prototype._startVanish = function () {
    this.state = 'vanish'; this.timer = 0.8;
    this.game.audio.ash();
    this.game.particles.burst(this.x, this.y - 90, 18, { colors: ['rgba(200,205,215,0.6)'], type: 'ash', speedMin: 80, speedMax: 300, gravity: 30 });
};
H3.FB.Boss.prototype.takeDamage = function (dmg, game, opts) {
    if (this.dead || this.invuln > 0 || this.state === 'phase2') return;
    if (!(opts && opts.counter) && this.state !== 'hurt' && this.state !== 'recover' && this.state !== 'lunge' && Math.random() < 0.25) {
        game.audio.guardClang();
        game.particles.burst(this.x + this.facing * 40, this.y - 110, 10, { colors: ['#ffd54a', '#fff', '#e74c3c'], speedMin: 120, speedMax: 360 });
        game.player.vx = (game.player.x < this.x ? -1 : 1) * 200;
        return;
    }
    this.hp -= dmg; this.hitFlash = 0.12;
    game.audio.bossHit(); game.shake(5);
    game.particles.burst(this.x + this.facing * 30, this.y - 110, 10, { colors: ['#fff', '#ffb347', '#e74c3c'], speedMin: 120, speedMax: 380 });
    if (this.hp <= this.maxHp * 0.5 && !this.phase2) {
        this.hp = this.maxHp * 0.5; this.phase2 = true; this.state = 'phase2'; this.timer = 1.6; this.invuln = 1.8;
        game.audio.bossRoar(); game.shake(20); game.flashScreen(0.9, 0.6); game.slowmo(0.9, 0.5);
        for (var i = 0; i < 40; i++) game.particles.burst(this.x, this.y - 80, 1, { colors: ['rgba(200,205,215,0.6)'], type: 'ash', speedMin: 100, speedMax: 400, gravity: -80 });
    } else if (this.state !== 'hurt' && (this.state === 'lunge' || this.state === 'dash')) {
        this.state = 'hurt'; this.timer = 0.6;
        this.vx = (this.x < game.player.x ? -1 : 1) * 120;
    }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
};
H3.FB.Boss.prototype.die = function () {
    this.dead = true; this.state = 'dead';
    this.vx = (this.x < this.game.player.x ? -1 : 1) * 120;
    this.game.audio.finisher(); this.game.shake(18); this.game.flashScreen(1, 0.8); this.game.slowmo(1.6, 0.35);
    for (var i = 0; i < 60; i++) this.game.particles.burst(this.x + H3.FB.rand(-40, 40), this.y - 80 + H3.FB.rand(-40, 20), 1, { colors: ['#e74c3c', '#fff'], speedMin: 120, speedMax: 500 });
};

/* ---------------- Drawing (procedural) ---------------- */
H3.FB.drawHuman = function (ctx, p) {
    var s = p.scale || 1, x = p.x, y = p.y, f = p.facing >= 0 ? 1 : -1;
    ctx.save(); ctx.translate(x, y); ctx.scale(f * s, s);
    var flash = p.flash || 0;
    var bodyCol = flash > 0 ? H3.FB.mix(p.bodyColor, '#ffffff', flash) : p.bodyColor;
    var skin = flash > 0 ? '#ffffff' : (p.skin || '#e8c39e');
    var hipY = -58, shoulderY = -104, headY = -126;
    ctx.strokeStyle = H3.FB.mix(p.legColor || p.bodyColor, '#000000', 0.25);
    ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(Math.sin(p.legB) * 26, 0); ctx.stroke();
    ctx.strokeStyle = H3.FB.mix(p.armorColor || p.bodyColor, '#000000', 0.3);
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(Math.sin(p.lean) * 4, shoulderY + 4);
    ctx.lineTo(Math.sin(p.lean) * 4 + Math.sin(p.armB) * 30, shoulderY + 4 + Math.cos(p.armB) * 30); ctx.stroke();
    ctx.fillStyle = bodyCol;
    ctx.beginPath(); ctx.moveTo(-13, shoulderY); ctx.lineTo(13, shoulderY); ctx.lineTo(20, hipY); ctx.lineTo(-20, hipY); ctx.closePath(); ctx.fill();
    if (p.armorColor) {
        ctx.fillStyle = p.armorColor;
        ctx.beginPath(); ctx.ellipse(-12, shoulderY + 2, 8, 7, 0, 0, Math.PI * 2); ctx.ellipse(12, shoulderY + 2, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = p.obiColor || '#7a1f1f'; ctx.fillRect(-20, hipY - 6, 40, 7);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(Math.sin(p.lean) * 3, headY + p.headTilt * 2, 11, 0, Math.PI * 2); ctx.fill();
    if (p.helmet) {
        ctx.fillStyle = p.helmetColor || '#26262e';
        ctx.beginPath(); ctx.arc(Math.sin(p.lean) * 3, headY - 2 + p.headTilt * 2, 12.5, Math.PI, 0); ctx.fill();
        ctx.fillRect(Math.sin(p.lean) * 3 - 14, headY - 4 + p.headTilt * 2, 28, 4);
        ctx.fillStyle = p.helmetCrest || '#c0392b';
        ctx.fillRect(Math.sin(p.lean) * 3 - 2, headY - 14 + p.headTilt * 2, 4, 7);
    } else {
        ctx.fillStyle = '#1c1410';
        ctx.beginPath(); ctx.arc(Math.sin(p.lean) * 3, headY - 9 + p.headTilt * 2, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(Math.sin(p.lean) * 3 - 12, headY - 4 + p.headTilt * 2, 24, 3);
    }
    if (flash <= 0) { ctx.fillStyle = '#222'; ctx.fillRect(5, headY - 1 + p.headTilt * 2, 4, 2.5); }
    ctx.strokeStyle = p.legColor || p.bodyColor; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(Math.sin(p.legF) * 26, 0); ctx.stroke();
    var handX = Math.sin(p.lean) * 4 + Math.sin(p.armF) * 32;
    var handY = shoulderY + 4 + Math.cos(p.armF) * 32;
    ctx.strokeStyle = skin; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(Math.sin(p.lean) * 4, shoulderY + 4); ctx.lineTo(handX, handY); ctx.stroke();
    if (p.sword && p.sword.visible) {
        ctx.save(); ctx.translate(handX, handY); ctx.rotate(p.sword.angle);
        ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.stroke();
        ctx.strokeStyle = p.sword.hiltColor || '#1a1a22'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(3, 2); ctx.stroke();
        ctx.fillStyle = '#c9a227'; ctx.fillRect(-4, -2, 8, 3);
        ctx.restore();
    }
    ctx.restore();
};

H3.FB.drawPlayer = function (ctx, pl) {
    var t = pl.t, pose = { x: pl.x, y: pl.y, facing: pl.facing, scale: 1, skin: '#e8c39e' };
    if (pl.state === 'run') {
        pose.legF = Math.sin(t * 14) * 0.8; pose.legB = -Math.sin(t * 14) * 0.8;
        pose.armF = Math.sin(t * 14) * 0.5 - 0.6; pose.armB = -Math.sin(t * 14) * 0.5 - 0.5; pose.lean = 0.12;
    } else if (pl.state === 'idle') {
        pose.legF = 0.12; pose.legB = -0.12;
        pose.armF = -0.85 + Math.sin(t * 3) * 0.05; pose.armB = -0.7 - Math.sin(t * 3) * 0.05; pose.lean = 0;
    } else if (pl.state === 'jump') {
        pose.legF = -0.5; pose.legB = 0.4; pose.armF = -1.6; pose.armB = -1.3; pose.lean = 0.15;
    } else if (pl.state === 'dash') {
        pose.legF = 0.9; pose.legB = -0.9; pose.armF = -1.7; pose.armB = -1.2; pose.lean = 0.35;
    } else if (pl.state === 'guard') {
        pose.legF = -0.2; pose.legB = 0.25; pose.armF = -2.15; pose.armB = -1.9; pose.lean = -0.05;
    } else if (pl.state === 'hurt') {
        pose.legF = 0.3; pose.legB = -0.3; pose.armF = -2.4; pose.armB = -2.2; pose.lean = -0.25;
    } else if (pl.state === 'attack1' || pl.state === 'attack2' || pl.state === 'attack3') {
        var sw = pl.swingT;
        var phase = sw < 0.34 ? (sw / 0.34) * 0.9 : 1.0;
        if (sw < 0.34) pose.armF = -2.4 + phase * 1.2;
        else { var p2 = (sw - 0.34) / 0.66; pose.armF = -1.2 + p2 * 2.9; }
        pose.armB = -1.6; pose.legF = 0.25; pose.legB = -0.25;
        pose.lean = sw < 0.34 ? -0.15 : 0.22;
    } else if (pl.state === 'finisher') {
        var fp = pl.finisherT;
        if (fp < 0.35) { pose.armF = -2.6 + fp * 5; pose.lean = -0.3 + fp * 0.8; }
        else { pose.armF = 1.4 - (fp - 0.35) * 2.5; pose.lean = 0.5; }
        pose.armB = -1.8; pose.legF = 0.3; pose.legB = -0.3;
    } else if (pl.state === 'counter') {
        pose.armF = -2.2 + pl.swingT * 3.4; pose.armB = -1.7; pose.lean = 0.2; pose.legF = 0.2;
    }
    pose.bodyColor = pl.kimono; pose.helmet = true; pose.helmetColor = '#2a2a33';
    pose.helmetCrest = '#c9a227'; pose.obiColor = '#8a1f1f';
    pose.legColor = H3.FB.mix(pl.kimono, '#000000', 0.35);
    var swordAngle;
    if (pl.state === 'attack1' || pl.state === 'attack2' || pl.state === 'attack3' || pl.state === 'finisher' || pl.state === 'counter') swordAngle = pose.armF + 0.15;
    else if (pl.state === 'guard') swordAngle = -1.1;
    else swordAngle = pose.armF - 0.5;
    pose.sword = { visible: true, angle: swordAngle, hiltColor: '#1a1a22' };
    if (pl.hitFlash > 0) pose.flash = pl.hitFlash / H3.FB.CONFIG.PLAYER.hitFlashTime;
    H3.FB.drawHuman(ctx, pose);
    if (pl.state === 'guard') {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(t * 20) * 0.15;
        ctx.strokeStyle = pl.parryActive ? '#ffd54a' : '#7fd0ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pl.x, pl.y - 80, 46, -1.6, 0.4); ctx.stroke();
        ctx.restore();
    }
};

H3.FB.drawEnemy = function (ctx, e) {
    var t = e.t, pose = { x: e.x, y: e.y, facing: e.facing, scale: 1, skin: '#d9b08c' };
    if (e.state === 'telegraph') {
        pose.legF = 0.2; pose.legB = -0.2; pose.armF = -2.3 + Math.sin(t * 26) * 0.12; pose.armB = -1.5; pose.lean = -0.12;
    } else if (e.state === 'attack') {
        var p = e.atkProgress; pose.armF = -2.4 + p * 3.0; pose.armB = -1.7; pose.lean = 0.25; pose.legF = 0.3; pose.legB = -0.3;
    } else if (e.state === 'stagger') {
        pose.armF = -2.6; pose.armB = -2.4; pose.lean = -0.4 + Math.sin(t * 20) * 0.08; pose.legF = -0.2; pose.legB = 0.3;
    } else if (e.state === 'hurt') {
        pose.armF = -2.5; pose.armB = -2.3; pose.lean = -0.3; pose.legF = -0.15; pose.legB = 0.25;
    } else if (e.state === 'dead') {
        ctx.save(); ctx.globalAlpha = Math.max(0, e.deadFade);
        ctx.translate(e.x, e.y); ctx.scale(e.facing, 1); ctx.translate(0, -18); ctx.rotate(-1.35);
        H3.FB.drawHuman(ctx, { x: 0, y: 18, facing: 1, scale: 0.9, skin: '#d9b08c', bodyColor: e.kimono, legColor: e.kimono, armF: -1.4, armB: -1.2, legF: 0.3, legB: -0.2, lean: 0.1, helmet: e.type !== 'archer', helmetColor: '#24242c' });
        ctx.restore();
        return;
    } else {
        var spd = e.moving ? 0.9 : 0;
        pose.legF = Math.sin(t * 12) * spd; pose.legB = -Math.sin(t * 12) * spd;
        pose.armF = -0.9; pose.armB = -0.8; pose.lean = 0.05;
    }
    if (e.hitFlash > 0) pose.flash = H3.FB.clamp(e.hitFlash / 0.12, 0, 1);
    if (e.type === 'bandit') { pose.bodyColor = e.kimono; pose.helmet = false; pose.legColor = H3.FB.mix(e.kimono, '#000', 0.35); }
    else if (e.type === 'guard') { pose.bodyColor = e.kimono; pose.armorColor = '#4a4a55'; pose.helmet = true; pose.helmetColor = '#3a3a44'; pose.helmetCrest = '#8a1f1f'; pose.legColor = H3.FB.mix(e.kimono, '#000', 0.4); }
    else { pose.bodyColor = e.kimono; pose.helmet = false; pose.legColor = H3.FB.mix(e.kimono, '#000', 0.35); }
    pose.obiColor = '#5a5a5a';
    pose.sword = { visible: e.type !== 'archer', angle: pose.armF - 0.3, hiltColor: '#14141a' };
    H3.FB.drawHuman(ctx, pose);
    if (e.state === 'telegraph') {
        ctx.save(); ctx.globalAlpha = 0.4 + Math.sin(t * 26) * 0.3;
        ctx.fillStyle = e.type === 'guard' ? '#ffb347' : '#ff5a4a';
        ctx.beginPath(); ctx.arc(e.x + e.facing * 40, e.y - 110, 10, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
    if (e.hp < e.maxHp && e.state !== 'dead') {
        var bw = 56, bh = 6, bx = e.x - bw / 2, by = e.y - 152;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        ctx.fillStyle = '#e05a4a'; ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), bh);
        if (e.type === 'guard' && e.guardHp > 0) {
            ctx.fillStyle = '#ffb347'; ctx.fillRect(bx, by - 10, bw * (e.guardHp / e.maxGuardHp), 4);
        }
    }
};

H3.FB.drawBoss = function (ctx, b) {
    var t = b.t, pose = { x: b.x, y: b.y, facing: b.facing, scale: 1.35, skin: '#e0bd97' };
    if (b.state === 'combo') {
        var p = b.comboStep;
        if (p === 0) { pose.armF = -2.5 + b.swingT * 2.8; pose.lean = 0.2; }
        else if (p === 1) { pose.armF = -2.2 + b.swingT * 3.0; pose.lean = -0.1; }
        else { pose.armF = -2.6 + b.swingT * 3.6; pose.lean = 0.3; }
        pose.armB = -1.8; pose.legF = 0.3; pose.legB = -0.3;
    } else if (b.state === 'dash') {
        pose.legF = 0.9; pose.legB = -0.9; pose.armF = -1.5; pose.armB = -2.0; pose.lean = 0.4;
    } else if (b.state === 'lunge') {
        pose.armF = -2.4 + b.swingT * 3.2; pose.armB = -1.6; pose.lean = 0.45; pose.legF = 0.6; pose.legB = -0.5;
    } else if (b.state === 'telegraph' || b.state === 'telegraph_dash') {
        pose.armF = -2.3 + Math.sin(t * 22) * 0.1; pose.armB = -1.6; pose.lean = -0.1;
    } else if (b.state === 'recover') {
        pose.armF = -1.2; pose.armB = -1.0; pose.legF = 0.15; pose.legB = -0.15; pose.lean = -0.05;
    } else if (b.state === 'hurt') {
        pose.armF = -2.5; pose.armB = -2.2; pose.lean = -0.35;
    } else if (b.state === 'phase2') {
        pose.armF = -1.0 + Math.sin(t * 4) * 0.2; pose.armB = -0.8 - Math.sin(t * 4) * 0.2; pose.legF = 0.1; pose.legB = -0.1; pose.lean = 0.05;
    } else if (b.state === 'vanish') {
        pose.armF = -1.0; pose.armB = -0.8; pose.legF = 0.1; pose.legB = -0.1; pose.lean = 0;
    } else {
        pose.armF = -0.9; pose.armB = -0.8; pose.legF = Math.sin(t * 8) * 0.3; pose.legB = -Math.sin(t * 8) * 0.3; pose.lean = 0.04;
    }
    if (b.hitFlash > 0) pose.flash = H3.FB.clamp(b.hitFlash / 0.12, 0, 1);
    pose.bodyColor = b.phase2 ? '#5a1414' : '#6e1a1a';
    pose.armorColor = b.phase2 ? '#8a1c1c' : '#9c2424';
    pose.helmet = true; pose.helmetColor = b.phase2 ? '#3a0d0d' : '#4a1010';
    pose.helmetCrest = '#ffd54a'; pose.obiColor = '#ffd54a'; pose.legColor = '#3a0d0d';
    pose.sword = { visible: true, angle: pose.armF - 0.1, hiltColor: '#2a0808' };
    if (b.phase2 || b.state === 'vanish') {
        ctx.save(); ctx.globalAlpha = b.state === 'vanish' ? 0.5 : 0.3;
        for (var i = 0; i < 3; i++) {
            var a = t * 2 + i * 2.1;
            ctx.fillStyle = 'rgba(200,200,210,0.25)';
            ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 55, b.y - 80 + Math.sin(a) * 30, 7, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }
    H3.FB.drawHuman(ctx, pose);
};

H3.FB.SCENES = [
    { id: 'village', name: 'ROUSHUI VILLAGE', music: 'village',
      waves: [[{ type: 'bandit', x: 900 }, { type: 'bandit', x: 1100 }],
              [{ type: 'bandit', x: 700 }, { type: 'bandit', x: 1000 }, { type: 'bandit', x: 1250 }]] },
    { id: 'bamboo', name: 'BAMBOO FOREST', music: 'bamboo',
      waves: [[{ type: 'archer', x: 1250 }, { type: 'bandit', x: 850 }],
              [{ type: 'archer', x: 1300 }, { type: 'bandit', x: 700 }, { type: 'bandit', x: 1000 }],
              [{ type: 'guard', x: 900 }, { type: 'archer', x: 1300 }, { type: 'bandit', x: 1100 }]] },
    { id: 'temple', name: 'THE OLD TEMPLE', music: 'temple',
      waves: [[{ type: 'guard', x: 800 }, { type: 'guard', x: 1100 }],
              [{ type: 'bandit', x: 700 }, { type: 'archer', x: 1250 }, { type: 'guard', x: 1000 }]], boss: true }
];

H3.FB.makeRng = function (seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};
H3.FB.makeLayout = function (id, w) {
    var rnd = H3.FB.makeRng(id.length * 977 + 13);
    var L = { houses: [], bamboos: [], lanterns: [], stars: [], torii: [] };
    for (var i = 0; i < 5; i++) L.houses.push({ x: rnd() * w, w: 150 + rnd() * 120, h: 90 + rnd() * 50 });
    for (var j = 0; j < 7; j++) L.lanterns.push({ x: rnd() * w, y: 300 + rnd() * 180, s: 0.8 + rnd() * 0.5 });
    if (id === 'bamboo') for (var k = 0; k < 26; k++) L.bamboos.push({ x: rnd() * w, h: 240 + rnd() * 320, s: 0.7 + rnd() * 0.8 });
    if (id === 'temple') for (var m = 0; m < 4; m++) L.torii.push({ x: 200 + rnd() * (w - 400), h: 160 + rnd() * 80, s: 0.8 + rnd() * 0.5 });
    for (var n = 0; n < 30; n++) L.stars.push({ x: rnd() * w, y: rnd() * 260, r: 0.6 + rnd() * 1.4 });
    return L;
};

H3.FB.drawBackground = function (ctx, id, camX, layout, t, W, H) {
    var sky, groundTop;
    if (id === 'village') { sky = [['#1d2240', 0], ['#4a3a5e', 0.45], ['#c06a3f', 0.75], ['#e0a55c', 1]]; groundTop = '#3a3328'; }
    else if (id === 'bamboo') { sky = [['#243a30', 0], ['#3d5c47', 0.5], ['#7a9a6e', 1]]; groundTop = '#2c3a26'; }
    else { sky = [['#0a0e24', 0], ['#1a1f44', 0.6], ['#2c3158', 1]]; groundTop = '#242430'; }
    var g = ctx.createLinearGradient(0, 0, 0, H);
    for (var i = 0; i < sky.length; i++) g.addColorStop(sky[i][1], sky[i][0]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (id === 'temple') {
        ctx.fillStyle = '#f2efdc'; ctx.beginPath(); ctx.arc(W - 190, 110, 46, 0, Math.PI * 2); ctx.fill();
    }
    if (id === 'village') { ctx.fillStyle = '#f6d9a0'; ctx.beginPath(); ctx.arc(W - 260, 130, 34, 0, Math.PI * 2); ctx.fill(); }
    for (var s = 0; s < layout.stars.length; s++) {
        var st = layout.stars[s], sx = (st.x - camX * 0.1) % (W + 400);
        if (sx < -100) sx += W + 400;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + Math.sin(t * 2 + s) * 0.3) + ')';
        ctx.fillRect(sx, st.y, st.r, st.r);
    }
    var horizon = H3.FB.CONFIG.GROUND_Y - 90;
    if (id === 'village') {
        ctx.fillStyle = 'rgba(30,32,52,0.85)';
        for (var h = 0; h < layout.houses.length; h++) {
            var hh = layout.houses[h], hx = hh.x - camX * 0.25;
            hx = ((hx % (W + 300)) + W + 300) % (W + 300) - 150;
            ctx.fillRect(hx, horizon - hh.h, hh.w, hh.h + 90);
            ctx.beginPath(); ctx.moveTo(hx - 8, horizon - hh.h); ctx.lineTo(hx + hh.w / 2, horizon - hh.h - 26); ctx.lineTo(hx + hh.w + 8, horizon - hh.h); ctx.fill();
        }
    } else if (id === 'bamboo') {
        ctx.globalAlpha = 0.5;
        for (var b1 = 0; b1 < layout.bamboos.length; b1 += 2) {
            var bb = layout.bamboos[b1], bx = bb.x - camX * 0.3;
            bx = ((bx % (W + 200)) + W + 200) % (W + 200) - 100;
            ctx.fillStyle = 'rgba(30,66,44,0.9)'; ctx.fillRect(bx, horizon - bb.h, 10, bb.h);
        }
        ctx.globalAlpha = 1;
    } else {
        for (var tt = 0; tt < layout.torii.length; tt++) {
            var tr = layout.torii[tt], tx = tr.x - camX * 0.3;
            if (tx < -200 || tx > W + 200) continue;
            ctx.fillStyle = 'rgba(60,20,20,0.9)';
            ctx.fillRect(tx - tr.h * 0.35, horizon - tr.h, 12, tr.h);
            ctx.fillRect(tx + tr.h * 0.35 - 12, horizon - tr.h, 12, tr.h);
            ctx.fillRect(tx - tr.h * 0.6, horizon - tr.h - 16, tr.h * 1.2, 14);
            ctx.fillRect(tx - tr.h * 0.45, horizon - tr.h - 34, tr.h * 0.9, 10);
        }
    }
    var gg = ctx.createLinearGradient(0, H3.FB.CONFIG.GROUND_Y, 0, H);
    gg.addColorStop(0, groundTop); gg.addColorStop(1, '#141010');
    ctx.fillStyle = gg; ctx.fillRect(0, H3.FB.CONFIG.GROUND_Y, W, H - H3.FB.CONFIG.GROUND_Y);
    if (id === 'village' || id === 'bamboo') {
        for (var fl = 0; fl < layout.lanterns.length; fl++) {
            var fn = layout.lanterns[fl], fx = fn.x - camX * 0.95;
            if (fx < -80 || fx > W + 80) continue;
            ctx.fillStyle = '#2a2a2e'; ctx.fillRect(fx - 2, fn.y, 4, 70 * fn.s);
            ctx.fillStyle = '#e8a040';
            ctx.beginPath(); ctx.ellipse(fx, fn.y, 12 * fn.s, 16 * fn.s, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,170,70,0.12)';
            ctx.beginPath(); ctx.arc(fx, fn.y, 46 * fn.s, 0, Math.PI * 2); ctx.fill();
        }
    }
};

/* ---------------- Game ---------------- */
H3.FB.Game = function (canvas, input, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.audio = audio;
    var self = this;
    function resize() {
        var w = window.innerWidth, h = window.innerHeight;
        canvas.width = w; canvas.height = h;
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        self.scale = Math.min(w / H3.FB.CONFIG.W, h / H3.FB.CONFIG.H);
        self.offX = (w - H3.FB.CONFIG.W * self.scale) / 2;
        self.offY = (h - H3.FB.CONFIG.H * self.scale) / 2;
    }
    this.resize = resize;
    window.addEventListener('resize', resize);
    resize();
    this.particles = new H3.FB.Particles();
    this.time = 0;
    this.state = 'title';
    this.menuIndex = 0;
    this.camX = H3.FB.CONFIG.W / 2;
    this.shakeAmt = 0;
    this.flash = 0; this.flashDecay = 5;
    this.hitstopT = 0; this.slowmoT = 0; this.slowmoScale = 1;
    this.scene = null; this.sceneIndex = 0;
    this.waveIndex = 0; this.waveQueue = null; this.waveDelay = 0;
    this.levelClearT = 0; this.clearText = ''; this.nextScene = null;
    this.enemies = []; this.arrows = []; this.boss = null;
    this.player = new H3.FB.Player(this);
    this.finisherTarget = null; this.qte = null;
    this.titleLayout = H3.FB.makeLayout('village', 2600);
    this.bgLayout = this.titleLayout;
    this._bindInput();
};
H3.FB.Game.prototype._bindInput = function () {
    var self = this;
    this.canvas.addEventListener('pointerdown', function (e) {
        if (self.state === 'title') self.selectMenu();
        else if (self.state === 'qte') self.qteSuccess();
        else if (self.state === 'victory' || self.state === 'defeat') self.toTitle();
    });
    window.addEventListener('keydown', function (e) {
        if (self.state === 'title') {
            if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') {
                self.menuIndex = (self.menuIndex + 1) % 2; self.audio.menuMove();
            } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') self.selectMenu();
        } else if (self.state === 'qte') self.qteSuccess();
        else if (self.state === 'victory' || self.state === 'defeat') {
            if (e.code === 'Enter' || e.code === 'Space') self.toTitle();
        } else if (e.code === 'KeyT') self.toTitle();
        else if (e.code === 'Escape' || e.code === 'KeyP') self.togglePause();
    });
    window.addEventListener('pointerdown', function () { self.audio.init(); self.audio.resume(); }, { once: false });
};
H3.FB.Game.prototype.selectMenu = function () {
    this.audio.menuSelect();
    if (this.menuIndex === 0) this.startGame();
    else this.flashScreen(0.6, 0.4);
};
H3.FB.Game.prototype.startGame = function () {
    this.sceneIndex = 0;
    this.enemies = []; this.arrows = []; this.boss = null;
    this.player = new H3.FB.Player(this);
    this.particles.clear();
    this.loadScene(0);
    this.state = 'playing';
};
H3.FB.Game.prototype.loadScene = function (i) {
    this.sceneIndex = i;
    this.scene = H3.FB.SCENES[i];
    this.enemies = []; this.arrows = []; this.boss = null; this.finisherTarget = null;
    this.waveIndex = 0;
    this.waveQueue = this.scene.waves[0].slice();
    this.waveDelay = 0.8;
    this.bgLayout = H3.FB.makeLayout(this.scene.id, 2600);
    this.camX = H3.FB.clamp(this.player.x, H3.FB.CONFIG.W / 2, H3.FB.CONFIG.ARENA_RIGHT - H3.FB.CONFIG.W / 2);
    this.audio.startMusic(this.scene.music);
    this.flashScreen(0.8, 0.5);
};
H3.FB.Game.prototype.pause = function () { if (this.state === 'playing') this.state = 'paused'; };
H3.FB.Game.prototype.resume = function () { if (this.state === 'paused') this.state = 'playing'; };
H3.FB.Game.prototype.togglePause = function () {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
};
H3.FB.Game.prototype.toTitle = function () {
    this.state = 'title';
    this.enemies = []; this.arrows = []; this.boss = null;
    this.finisherTarget = null; this.qte = null;
    this.player = new H3.FB.Player(this);
    this.particles.clear();
    this.audio.stopMusic();
};
H3.FB.Game.prototype.shake = function (v) { this.shakeAmt = Math.min(24, this.shakeAmt + v); };
H3.FB.Game.prototype.flashScreen = function (v, decay) { this.flash = Math.max(this.flash, v); this.flashDecay = decay || 4; };
H3.FB.Game.prototype.hitstop = function (t) { this.hitstopT = Math.max(this.hitstopT, t); };
H3.FB.Game.prototype.slowmo = function (t, scale) { this.slowmoT = Math.max(this.slowmoT, t); this.slowmoScale = scale; };

H3.FB.Game.prototype.playerAttackHit = function (player) {
    var C = H3.FB.CONFIG.PLAYER;
    var dmg = C.dmg[player.comboStep - 1] || C.dmg[0];
    var hb = player.attackHitbox();
    var hitAny = false;
    for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state === 'dead') continue;
        if (H3.FB.aabb(hb.x, hb.y, hb.w, hb.h, e.x - 34, e.y - 120, 68, 122)) {
            e.takeDamage(dmg, this); hitAny = true;
        }
    }
    if (this.boss && !this.boss.dead &&
        H3.FB.aabb(hb.x, hb.y, hb.w, hb.h, this.boss.x - 60, this.boss.y - 150, 120, 152)) {
        this.boss.takeDamage(dmg, this); hitAny = true;
    }
    if (hitAny) { this.audio.cut(); this.shake(6); this.hitstop(0.05); }
    else this.audio.swoosh();
};
H3.FB.Game.prototype.playerCounterHit = function (player) {
    var hb = { x: player.facing > 0 ? player.x + 10 : player.x - 10 - 140, y: player.y - 120, w: 140, h: 124 };
    this.audio.perfect(); this.flashScreen(0.7, 0.3); this.shake(10);
    for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state === 'dead') continue;
        if (H3.FB.aabb(hb.x, hb.y, hb.w, hb.h, e.x - 34, e.y - 120, 68, 122)) {
            e.takeDamage(90, this); e.opportunity = true;
            if (e.state === 'hurt') { e.state = 'stagger'; e.timer = 1.2; }
        }
    }
    if (this.boss && !this.boss.dead &&
        H3.FB.aabb(hb.x, hb.y, hb.w, hb.h, this.boss.x - 60, this.boss.y - 150, 120, 152)) {
        this.boss.takeDamage(110, this, { counter: true });
    }
};
H3.FB.Game.prototype.tryCounter = function (player) {
    for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state !== 'telegraph') continue;
        if (Math.abs(e.x - player.x) < 210 && Math.abs(e.y - player.y) < 130 &&
            ((e.x - player.x) >= 0 ? player.facing > 0 : player.facing < 0) && e.timer <= 0.25) return true;
    }
    if (this.boss && !this.boss.dead) {
        var b = this.boss;
        if (Math.abs(b.x - player.x) < 260) {
            if (b.state === 'combo' && b.swingT < 0.28) return true;
            if (b.state === 'lunge' && b.swingT < 0.3) return true;
            if (b.state === 'telegraph_dash') return true;
        }
    }
    return false;
};
H3.FB.Game.prototype.enemyAttackHit = function (src, rect, dmg) {
    var p = this.player;
    if (p.dead) return;
    var px = p.x - 30, py = p.y - 120;
    if (H3.FB.aabb(px, py, 60, 122, rect.x, rect.y, rect.w, rect.h)) p.takeDamage(dmg, src.x);
};
H3.FB.Game.prototype.applyFinisher = function (target, player) {
    if (!target || target.state === 'dead') return;
    if (target === this.boss) { target.die(); this.finisherTarget = null; return; }
    target.hp = 0; target.state = 'dead'; target.deadFade = 0.7;
    target.vx = player.facing * 220; this.finisherTarget = null;
    this.hitstop(0.2);
    this.particles.burst(target.x, target.y - 85, 24, { colors: ['#fff', '#ffe9a0', '#c0392b'], speedMin: 150, speedMax: 480 });
};
H3.FB.Game.prototype.triggerLastChance = function (player) {
    if (player.lastChanceUsed) { player.die(); return; }
    this.state = 'qte'; this.qte = { timer: 1.8, total: 1.8 };
};
H3.FB.Game.prototype.qteSuccess = function () {
    if (this.state !== 'qte' || !this.qte) return;
    this.qte = null;
    var p = this.player;
    p.hp = Math.max(p.hp, p.maxHp * 0.3);
    p.lastChanceUsed = true; p.invuln = 2.0; p.state = 'idle'; p.vx = 0;
    this.state = 'playing';
    this.audio.qteOk(); this.flashScreen(1, 0.8); this.shake(10); this.slowmo(0.6, 0.5);
    this.particles.burst(p.x, p.y - 90, 30, { colors: ['#ffd54a', '#fff'], speedMin: 100, speedMax: 380 });
};
H3.FB.Game.prototype.onPlayerDead = function () {
    var self = this;
    setTimeout(function () { if (self.state !== 'qte') self.state = 'defeat'; }, 600);
};
H3.FB.Game.prototype.spawnArrow = function (x, y, dir, dmg) {
    this.arrows.push({ x: x, y: y, vx: dir * 560, vy: -120, dmg: dmg, life: 3.5 });
    this.audio.arrow();
};
H3.FB.Game.prototype.update = function (rawDt) {
    var dt = Math.min(rawDt, 0.05);
    this.time += dt;
    this.shakeAmt = Math.max(0, this.shakeAmt - 40 * dt);
    this.flash = Math.max(0, this.flash - this.flashDecay * dt);
    if (this.slowmoT > 0) this.slowmoT -= dt;
    if (this.hitstopT > 0) { this.hitstopT -= dt; return; }
    var scale = this.slowmoT > 0 ? this.slowmoScale : 1;
    var sdt = dt * scale;

    if (this.state === 'qte') {
        this.qte.timer -= dt;
        if (this.qte.timer <= 0) { this.qte = null; this.audio.qteFail(); this.player.die(); }
        return;
    }
    if (this.state !== 'playing') return;
    if (this.input.consume('pause')) this.pause();

    this.player.update(sdt, this.input);
    this.particles.update(sdt);

    this.finisherTarget = null;
    for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state !== 'dead' && e.opportunity && Math.abs(e.x - this.player.x) < 160 && this.player.canAct()) {
            this.finisherTarget = e; break;
        }
    }
    for (var j = 0; j < this.enemies.length; j++) {
        var en = this.enemies[j];
        en.update(sdt, this);
        if (en.state === 'dead' && en.deadFade <= 0) { this.enemies.splice(j, 1); j--; }
    }
    if (this.boss) {
        this.boss.update(sdt, this);
        if (this.boss.dead && this.boss.deathT > 2.2) { this.boss = null; this.state = 'victory'; this.audio.victory(); }
    }
    for (var a = 0; a < this.arrows.length; a++) {
        var ar = this.arrows[a];
        ar.life -= dt; ar.vy += 700 * dt;
        ar.x += ar.vx * dt; ar.y += ar.vy * dt;
        if (ar.y > H3.FB.CONFIG.GROUND_Y - 4) { this.arrows.splice(a, 1); a--; continue; }
        var px = this.player.x - 26;
        if (!this.player.dead && H3.FB.aabb(px, this.player.y - 118, 52, 120, ar.x - 8, ar.y - 8, 16, 16)) {
            this.player.takeDamage(ar.dmg, ar.x); this.arrows.splice(a, 1); a--; continue;
        }
        if (ar.life <= 0) { this.arrows.splice(a, 1); a--; }
    }

    if (this.levelClearT > 0) {
        this.levelClearT -= dt;
        if (this.levelClearT <= 0) {
            this.levelClearT = 0; this.clearText = '';
            if (this.nextScene !== null) { var nx = this.nextScene; this.nextScene = null; this.loadScene(nx); }
            else if (this.scene.boss && !this.boss) this.spawnBoss();
        }
    } else if (this.enemies.length === 0 && this.arrows.length === 0) {
        if (this.waveQueue.length > 0) {
            // waiting for spawn
        } else if (this.waveIndex + 1 < this.scene.waves.length) {
            this.waveIndex++;
            this.waveQueue = this.scene.waves[this.waveIndex].slice();
            this.waveDelay = 0.5;
            this.levelClearT = 1.4;
            this.clearText = 'WAVE ' + (this.waveIndex + 1) + ' — INCOMING';
        } else if (this.scene.boss) {
            this.levelClearT = 0.01;
            this.clearText = 'A WAITING SWORDSMAN...';
        } else if (this.sceneIndex + 1 < H3.FB.SCENES.length) {
            this.nextScene = this.sceneIndex + 1;
            this.levelClearT = 2.6;
            this.clearText = 'JOURNEY CONTINUES';
        } else {
            this.state = 'victory'; this.audio.victory();
        }
    }

    var targetCam = H3.FB.clamp(this.player.x, H3.FB.CONFIG.W / 2, H3.FB.CONFIG.ARENA_RIGHT - H3.FB.CONFIG.W / 2);
    this.camX = H3.FB.lerp(this.camX, targetCam, Math.min(1, 6 * sdt));
};
H3.FB.Game.prototype.spawnBoss = function () {
    this.boss = new H3.FB.Boss(this);
    this.audio.startMusic('boss');
    this.audio.bossRoar(); this.shake(16); this.flashScreen(0.9, 0.8); this.slowmo(1.0, 0.5);
    this.particles.burst(this.boss.x, this.boss.y - 90, 30, { colors: ['rgba(200,205,215,0.6)'], type: 'ash', speedMin: 100, speedMax: 380, gravity: 40 });
};
H3.FB.Game.prototype.processWaveQueue = function (dt) {
    if (this.state !== 'playing') return;
    if (this.waveDelay > 0) { this.waveDelay -= dt; return; }
    if (this.waveQueue.length === 0) return;
    if (this.enemies.length > 0 || (this.boss && !this.boss.dead)) return;
    while (this.waveQueue.length > 0) {
        var spec = this.waveQueue.shift();
        var e = new H3.FB.Enemy(spec.type, spec.x, this);
        e.facing = e.x < this.player.x ? 1 : -1;
        this.enemies.push(e);
    }
};
H3.FB.Game.prototype.render = function () {
    var ctx = this.ctx, W = H3.FB.CONFIG.W, H = H3.FB.CONFIG.H;
    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offX, this.offY);
    ctx.clearRect(0, 0, W, H);

    if (this.state === 'title') {
        H3.FB.drawBackground(ctx, 'village', Math.sin(this.time * 0.1) * 60, this.titleLayout, this.time, W, H);
        ctx.fillStyle = 'rgba(8,6,10,0.45)'; ctx.fillRect(0, 0, W, H);
        this._drawTitle(ctx, W, H);
        if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + this.flash + ')'; ctx.fillRect(0, 0, W, H); }
        ctx.restore();
        return;
    }
    if (!this.scene) { ctx.restore(); return; }

    ctx.save();
    var sx = (Math.random() * 2 - 1) * this.shakeAmt, sy = (Math.random() * 2 - 1) * this.shakeAmt;
    ctx.translate(-Math.round(this.camX) + sx, sy);

    H3.FB.drawBackground(ctx, this.scene.id, this.camX, this.bgLayout, this.time, W, H);

    var drawables = [];
    for (var i = 0; i < this.enemies.length; i++) drawables.push(this.enemies[i]);
    if (this.boss) drawables.push(this.boss);
    drawables.push(this.player);
    drawables.sort(function (a, b) { return a.y - b.y; });
    for (var d = 0; d < drawables.length; d++) {
        var obj = drawables[d];
        if (obj === this.player) H3.FB.drawPlayer(ctx, obj);
        else if (obj === this.boss) H3.FB.drawBoss(ctx, obj);
        else H3.FB.drawEnemy(ctx, obj);
    }
    for (var a = 0; a < this.arrows.length; a++) {
        var ar = this.arrows[a];
        ctx.save(); ctx.translate(ar.x, ar.y); ctx.rotate(Math.atan2(ar.vy, ar.vx));
        ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.restore();
    }
    this.particles.draw(ctx, this.camX);
    ctx.restore(); // end world transform (shake/camera)

    this._drawHUD(ctx, W, H);
    if (this.state === 'qte') this._drawQTE(ctx, W, H);
    if (this.levelClearT > 0 && this.state === 'playing') this._drawBanner(ctx, W, H);
    if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + this.flash + ')'; ctx.fillRect(0, 0, W, H); }
    ctx.restore(); // end screen transform
};
H3.FB.Game.prototype._drawTitle = function (ctx, W, H) {
    ctx.textAlign = 'center';
    var bob = Math.sin(this.time * 2) * 6;
    ctx.fillStyle = '#e8dfc8'; ctx.font = 'bold 110px Georgia, serif';
    ctx.fillText('HINOMORI', W / 2, 240 + bob);
    ctx.fillStyle = '#c9a227'; ctx.font = '20px sans-serif';
    ctx.fillText('— A SAMURAI ACTION GAME —', W / 2, 292);
    var items = ['START JOURNEY', 'HOW TO PLAY'];
    for (var i = 0; i < items.length; i++) {
        var sel = i === this.menuIndex;
        ctx.font = (sel ? 'bold ' : '') + '32px sans-serif';
        ctx.globalAlpha = sel ? (0.7 + Math.sin(this.time * 5) * 0.3) : 1;
        ctx.fillStyle = sel ? '#ffd54a' : '#b8ad92';
        ctx.fillText(items[i], W / 2, 400 + i * 76);
    }
    ctx.globalAlpha = 1;
};
H3.FB.Game.prototype._drawHUD = function (ctx, W, H) {
    var p = this.player;
    var bw = 340, bh = 22, bx = 40, by = H - 64;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx - 6, by - 6, bw + 12, bh + 12);
    ctx.fillStyle = '#2a1414'; ctx.fillRect(bx, by, bw, bh);
    var frac = H3.FB.clamp(p.hp / p.maxHp, 0, 1);
    ctx.fillStyle = frac < 0.25 ? '#e74c3c' : '#2e8b57';
    ctx.fillRect(bx, by, bw * frac, bh);
    ctx.fillStyle = '#f5f0e6'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SAMURAI', bx, by - 12);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(28, 22, 380, 56);
    ctx.fillStyle = '#e8dfc8'; ctx.font = 'bold 22px sans-serif';
    ctx.fillText(this.scene ? this.scene.name : '', 44, 52);
    ctx.font = '14px sans-serif'; ctx.fillStyle = '#a89f86';
    if (this.boss && !this.boss.dead) ctx.fillText('BOSS DUELS', 44, 76);
    else if (this.scene) ctx.fillText('WAVE ' + Math.min(this.waveIndex + 1, this.scene.waves.length) + ' OF ' + this.scene.waves.length, 44, 76);
    if (p.comboTimer > 0 && p.comboStep > 1) {
        ctx.globalAlpha = H3.FB.clamp(p.comboTimer / 0.8, 0, 1) * 0.6 + 0.35;
        ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(p.comboStep + ' HITS', W / 2, 96);
        ctx.globalAlpha = 1;
    }
    if (this.boss && !this.boss.dead) {
        var bbw = W - 400, bbx = 200, bby = 34, bbh = 16;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bbx - 6, bby - 6, bbw + 12, bbh + 26);
        ctx.fillStyle = '#3a1414'; ctx.fillRect(bbx, bby, bbw, bbh);
        ctx.fillStyle = this.boss.phase2 ? '#c0392b' : '#8e2a1e';
        ctx.fillRect(bbx, bby, bbw * (this.boss.hp / this.boss.maxHp), bbh);
        ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('THE RED SAMURAI  ·  ' + (this.boss.phase2 ? 'PHASE 2' : 'PHASE 1'), W / 2, bby - 12);
    }
    if (!p.lastChanceUsed && p.hp > 0 && p.hp / p.maxHp < 0.3) {
        ctx.globalAlpha = 0.25 + Math.sin(this.time * 5) * 0.15;
        ctx.fillStyle = '#ff4a3a'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
    }
    if (this.finisherTarget && this.state === 'playing') {
        ctx.globalAlpha = 0.6 + Math.sin(this.time * 10) * 0.4;
        ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('TAP ATTACK — FINISH', this.finisherTarget.x, this.finisherTarget.y - 180);
        ctx.globalAlpha = 1;
    }
};
H3.FB.Game.prototype._drawQTE = function (ctx, W, H) {
    if (!this.qte) return;
    var remain = H3.FB.clamp(this.qte.timer / this.qte.total, 0, 1);
    ctx.fillStyle = 'rgba(10,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.8 + Math.sin(this.time * 12) * 0.2;
    ctx.fillStyle = '#e74c3c'; ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('LAST CHANCE', W / 2, H / 2 - 120);
    ctx.globalAlpha = 1;
    var cx = W / 2, cy = H / 2 + 40, R = 120;
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = remain > 0.3 ? '#ffd54a' : '#e74c3c';
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px sans-serif';
    ctx.fillText('TAP ANY BUTTON', cx, cy + 8);
};
H3.FB.Game.prototype._drawBanner = function (ctx, W, H) {
    var t = this.levelClearT;
    var a = H3.FB.clamp(t / 0.4, 0, 1) * H3.FB.clamp((2.4 - t) / 0.4, 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 44px sans-serif';
    ctx.fillText(this.clearText || 'WAVE CLEAR', W / 2, H / 2 - 20);
    ctx.restore();
};
H3.FB.Game.prototype.step = function (ts) {
    var self = this;
    if (this._lastTs === undefined) this._lastTs = ts;
    var dt = (ts - this._lastTs) / 1000;
    this._lastTs = ts;
    this.processWaveQueue(dt);
    this.update(dt);
    this.render();
    requestAnimationFrame(function (t) { self.step(t); });
};
H3.FB.Game.prototype.start = function () {
    requestAnimationFrame(function (t) { this.step(t); }.bind(this));
};
