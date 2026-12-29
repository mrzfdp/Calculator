/* Hinomori 3D - main engine: state machine, combat, camera, rendering.
   Logic classes are THREE-free so they can run headless in tests. */
window.H3 = window.H3 || {};

H3.CONFIG = {
    GRAVITY: 24,
    ARENA: H3.ARENA,

    PLAYER: {
        maxHp: 100,
        speed: 9.5,
        jumpVel: 9.8,
        comboWindow: 0.8,
        swing: [0.34, 0.10, 0.22, 0.13],
        dmg: [22, 24, 30],
        swingRange: 4.0,
        swingDot: 0.30,
        dashSpeed: 27,
        dashDur: 0.22,
        dashCd: 0.65,
        guardDur: 0.5,
        parryStart: 0.05,
        parryEnd: 0.24,
        hurtTime: 0.4,
        hitFlashTime: 0.12
    },

    ENEMY: {
        bandit: { hp: 62, speed: 3.3, dmg: 12, range: 2.9, windup: 0.45, active: 0.14, recover: 0.55, score: 100 },
        guard: { hp: 110, speed: 2.7, dmg: 15, range: 3.0, windup: 0.55, active: 0.14, recover: 0.65,
                 guardHp: 80, blocks: true, score: 150 },
        archer: { hp: 52, speed: 2.7, dmg: 10, minRange: 8, maxRange: 17, windup: 0.7, active: 0.10,
                  recover: 0.85, shoot: true, score: 130 }
    },

    BOSS: {
        hp: 720, speed: 3.8, dmg: 24, lungeDmg: 34, score: 1000
    }
};

/* ---------------- Player ---------------- */
H3.Player = function (game) {
    var C = H3.CONFIG.PLAYER;
    this.game = game;
    this.pos = { x: 0, y: 0, z: 8 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;                     // faces +z, away from the default camera
    this.maxHp = C.maxHp;
    this.hp = C.maxHp;
    this.state = 'idle';
    this.t = 0;
    this.swing = 0;
    this.comboStep = 0;
    this.comboTimer = 0;
    this.attackHitDone = false;
    this.dashTimer = 0;
    this.dashCd = 0;
    this.dashDir = { x: 0, z: 1 };
    this.guardTimer = 0;
    this.parryActive = false;
    this.hurtTimer = 0;
    this.hitFlash = 0;
    this.invuln = 0;
    this.dead = false;
    this.lastChanceUsed = false;
    this.finisherT = 0;
    this._pendingFinisher = null;
    this.counterTimer = 0;
    this.counterHitDone = false;
};

H3.Player.prototype.canAct = function () {
    return !this.dead && this.state !== 'hurt' && this.state !== 'finisher' &&
        this.state !== 'attack1' && this.state !== 'attack2' && this.state !== 'attack3' &&
        this.state !== 'counter';
};

H3.Player.prototype.forward = function () {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
};

H3.Player.prototype.update = function (dt, input) {
    var C = H3.CONFIG.PLAYER;
    var g = this.game;
    this.t += dt;
    if (this.dead) return;

    this.comboTimer -= dt;
    this.dashCd -= dt;
    this.invuln -= dt;
    this.hitFlash -= dt;
    this.hurtTimer -= dt;

    if (this.state === 'hurt') {
        this.vel.x *= (1 - 3 * dt); this.vel.z *= (1 - 3 * dt);
        if (this.hurtTimer <= 0) this.state = 'idle';
    } else if (this.state === 'dash') {
        this.dashTimer -= dt;
        this.vel.x = this.dashDir.x * C.dashSpeed;
        this.vel.z = this.dashDir.z * C.dashSpeed;
        if (this.dashTimer <= 0) { this.state = 'idle'; this.vel.x *= 0.4; this.vel.z *= 0.4; }
    } else if (this.state === 'finisher') {
        this.finisherT += dt / 0.65;
        this.vel.x *= (1 - 4 * dt); this.vel.z *= (1 - 4 * dt);
        if (this._pendingFinisher && this.finisherT > 0.35 && this.finisherT < 0.6) {
            var tgt = this._pendingFinisher;
            this._pendingFinisher = null;
            g.applyFinisher(tgt, this);
        }
        if (this.finisherT >= 1) this.state = 'idle';
    } else if (this.state === 'counter') {
        this.counterTimer -= dt;
        this.swing = 1 - this.counterTimer / 0.35;
        if (!this.counterHitDone && this.swing > 0.45) {
            this.counterHitDone = true;
            g.playerCounterHit(this);
        }
        if (this.counterTimer <= 0) this.state = 'idle';
    } else if (this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
        this.swing += dt / C.swing[0];
        this.vel.x *= (1 - 5 * dt); this.vel.z *= (1 - 5 * dt);
        // mark the exact moment the blade touches
        if (!this.attackHitDone && this.swing >= C.swing[1] / C.swing[0]) {
            this.attackHitDone = true;
            g.playerAttackHit(this);
        }
        if (this.swing >= 1) { this.state = 'idle'; this.swing = 0; }
    } else {
        // movement (camera-space -> world-space)
        var mv = input.getMove();
        var cam = g.camYaw;
        var wx = Math.sin(cam) * mv.z + Math.cos(cam) * mv.x;
        var wz = Math.cos(cam) * mv.z - Math.sin(cam) * mv.x;
        var wlen = Math.sqrt(wx * wx + wz * wz);
        if (wlen > 0.15) {
            wx /= wlen; wz /= wlen;
            this.yaw = Math.atan2(wx, wz);
            this.vel.x = H3.lerp(this.vel.x, wx * C.speed, Math.min(1, 10 * dt));
            this.vel.z = H3.lerp(this.vel.z, wz * C.speed, Math.min(1, 10 * dt));
            this.state = 'run';
        } else {
            this.vel.x = H3.lerp(this.vel.x, 0, Math.min(1, 10 * dt));
            this.vel.z = H3.lerp(this.vel.z, 0, Math.min(1, 10 * dt));
            if (this.state === 'run') this.state = 'idle';
        }

        if (input.consume('jump') && this.pos.y <= 0.01) {
            this.vel.y = C.jumpVel;
            this.state = 'jump';
            g.audio.jump();
        }

        if (input.isDown('guard')) {
            if (this.state !== 'guard') {
                this.state = 'guard';
                this.guardTimer = 0;
                this.parryActive = false;
            }
            this.guardTimer += dt;
            this.parryActive = this.guardTimer >= C.parryStart && this.guardTimer <= C.parryEnd;
        } else if (this.state === 'guard') {
            if (this.guardTimer >= C.guardDur) this.state = 'idle';
        }
    }

    // action presses
    if (this.canAct() || this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
        if (input.consume('attack')) {
            if (g.tryCounter(this)) {
                this.state = 'counter';
                this.counterTimer = 0.35;
                this.counterHitDone = false;
                this.swing = 0;
                g.slowmo(0.35, 0.45);
                g.flashScreen(0.5, 0.15);
            } else if (g.finisherTarget && g.finisherTarget.state !== 'dead' &&
                       this.canAct() && H3.dist3(g.finisherTarget.pos.x, g.finisherTarget.pos.z, this.pos.x, this.pos.z) < 4.2) {
                var tgt = g.finisherTarget;
                g.finisherTarget = null;
                this.startFinisher(tgt);
            } else if (this.state === 'attack1' || this.state === 'attack2' || this.state === 'attack3') {
                if (this.comboTimer > 0 && this.comboStep < 3) this._startSwing();
            } else if (this.state === 'guard') {
                this.state = 'idle';
                this._startSwing();
            } else if (this.pos.y <= 0.01) {
                this._startSwing();
            }
        }
        if (input.consume('dash') && this.dashCd <= 0 && this.state !== 'guard') {
            this.state = 'dash';
            this.dashTimer = C.dashDur;
            this.dashCd = C.dashCd;
            var f = this.forward();
            var mv2 = input.getMove();
            if (Math.abs(mv2.x) + Math.abs(mv2.z) > 0.3) {
                var cam2 = g.camYaw;
                this.dashDir.x = Math.sin(cam2) * mv2.z + Math.cos(cam2) * mv2.x;
                this.dashDir.z = Math.cos(cam2) * mv2.z - Math.sin(cam2) * mv2.x;
                var dl = Math.sqrt(this.dashDir.x * this.dashDir.x + this.dashDir.z * this.dashDir.z) || 1;
                this.dashDir.x /= dl; this.dashDir.z /= dl;
            } else {
                this.dashDir.x = f.x; this.dashDir.z = f.z;
            }
            this.invuln = Math.max(this.invuln, C.dashDur + 0.05);
            g.audio.dash();
            if (g.three) g.particles.burst(this.pos.x, 1.4, this.pos.z, 8, {
                color: 0xb8c4d0, speedMin: 2, speedMax: 7, gravity: -1, lifeMin: 0.2, lifeMax: 0.5, sizeMin: 0.5, sizeMax: 1.2
            });
        }
    }

    // physics
    this.vel.y -= H3.CONFIG.GRAVITY * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;
    if (this.pos.y <= 0) {
        this.pos.y = 0;
        this.vel.y = 0;
        if (this.state === 'jump') this.state = 'idle';
    }
    var R = H3.CONFIG.ARENA - 2;
    var d = Math.sqrt(this.pos.x * this.pos.x + this.pos.z * this.pos.z);
    if (d > R) {
        this.pos.x = this.pos.x / d * R;
        this.pos.z = this.pos.z / d * R;
    }
};

H3.Player.prototype._startSwing = function () {
    var C = H3.CONFIG.PLAYER;
    this.comboStep = this.comboTimer > 0 ? Math.min(3, this.comboStep + 1) : 1;
    this.state = 'attack' + this.comboStep;
    this.swing = 0;
    this.attackHitDone = false;
    this.game.audio.swing();
    if (this.game.three) this.game.spawnSlashFx(this);
};

H3.Player.prototype.takeDamage = function (dmg, srcPos) {
    var C = H3.CONFIG.PLAYER;
    var g = this.game;
    if (this.dead || this.invuln > 0) return;

    if (this.state === 'guard') {
        if (this.parryActive) {
            this.parryActive = false;
            this.invuln = 0.7;
            g.audio.perfect();
            g.flashScreen(0.4, 0.1);
            if (g.three) g.particles.burst(this.pos.x, 1.8, this.pos.z, 14, {
                angle: 0, spread: 1.4, color: 0xffd54a, speedMin: 5, speedMax: 14, gravity: -3, lifeMin: 0.2, lifeMax: 0.45
            });
            return;
        }
        dmg *= 0.25;
        g.audio.guardClang();
        if (g.three) g.particles.burst(this.pos.x, 1.8, this.pos.z, 8, {
            color: 0xcfd8e0, speedMin: 4, speedMax: 12, gravity: -6, lifeMin: 0.15, lifeMax: 0.35
        });
    }

    this.hp -= dmg;
    this.hitFlash = C.hitFlashTime;
    if (srcPos) {
        var dx = this.pos.x - srcPos.x, dz = this.pos.z - srcPos.z;
        var l = Math.sqrt(dx * dx + dz * dz) || 1;
        this.vel.x = dx / l * 8;
        this.vel.z = dz / l * 8;
    }
    this.hurtTimer = C.hurtTime;
    this.state = 'hurt';
    this.comboStep = 0;
    this.comboTimer = 0;
    g.audio.hurt();
    g.shake(8);
    if (g.three) g.particles.burst(this.pos.x, 1.7, this.pos.z, 10, {
        color: 0xc0392b, speedMin: 3, speedMax: 12, gravity: -9, lifeMin: 0.25, lifeMax: 0.5
    });

    if (this.hp <= 0) {
        this.hp = 0;
        g.triggerLastChance(this);
    }
};

H3.Player.prototype.startFinisher = function (target) {
    this.state = 'finisher';
    this.finisherT = 0;
    this._pendingFinisher = target;
    var g = this.game;
    g.hitstop(0.28);
    g.slowmo(0.7, 0.4);
    g.flashScreen(0.85, 0.4);
    g.audio.finisher();
    g.shake(14);
    if (g.three) g.particles.burst(this.pos.x, 1.8, this.pos.z, 26, {
        color: 0xffe9a0, speedMin: 6, speedMax: 22, gravity: -6, lifeMin: 0.25, lifeMax: 0.6
    });
};

H3.Player.prototype.die = function () {
    this.dead = true;
    this.state = 'dead';
    this.game.audio.defeat();
    this.game.onPlayerDead();
};

/* ---------------- Enemy ---------------- */
H3.Enemy = function (type, x, z, game) {
    var cfg = H3.CONFIG.ENEMY[type];
    this.game = game;
    this.type = type;
    this.cfg = cfg;
    this.pos = { x: x, y: 0, z: z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.maxGuardHp = cfg.guardHp || 0;
    this.guardHp = cfg.guardHp || 0;
    this.blocks = !!cfg.blocks;
    this.state = 'chase';
    this.t = H3.rand(0, 5);
    this.timer = 0;
    this.atkProgress = 0;
    this.finisherT = 0;
    this.hitFlash = 0;
    this.moving = false;
    this.deadFade = 1;
    this.opportunity = false;
    this._resolved = false;
    this.atkCd = H3.rand(0.6, 1.6);
};

H3.Enemy.prototype.forward = function () {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
};

H3.Enemy.prototype.update = function (dt, game) {
    var cfg = this.cfg;
    var p = game.player;
    this.t += dt;
    this.hitFlash -= dt;
    this.atkCd -= dt;

    if (this.state === 'dead') {
        this.deadFade -= dt * 1.4;
        this.vel.x *= (1 - 3 * dt); this.vel.z *= (1 - 3 * dt);
        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        return;
    }

    this.timer -= dt;
    var dx = p.pos.x - this.pos.x;
    var dz = p.pos.z - this.pos.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 0.01) this.yaw = Math.atan2(dx, dz);

    switch (this.state) {
        case 'chase':
            this.moving = false;
            if (cfg.shoot) {
                if (dist < cfg.minRange) {
                    this.vel.x = -Math.sin(this.yaw) * cfg.speed;
                    this.vel.z = -Math.cos(this.yaw) * cfg.speed;
                    this.moving = true;
                } else if (dist > cfg.maxRange) {
                    this.vel.x = Math.sin(this.yaw) * cfg.speed;
                    this.vel.z = Math.cos(this.yaw) * cfg.speed;
                    this.moving = true;
                } else if (this.atkCd <= 0) {
                    this.state = 'telegraph';
                    this.timer = cfg.windup;
                    this._resolved = false;
                } else {
                    this.vel.x = 0; this.vel.z = 0;
                }
            } else {
                if (dist > cfg.range * 0.8) {
                    this.vel.x = Math.sin(this.yaw) * cfg.speed;
                    this.vel.z = Math.cos(this.yaw) * cfg.speed;
                    this.moving = true;
                } else if (this.atkCd <= 0) {
                    this.state = 'telegraph';
                    this.timer = cfg.windup;
                    this._resolved = false;
                } else {
                    this.vel.x = 0; this.vel.z = 0;
                }
            }
            break;

        case 'telegraph':
            this.vel.x = 0; this.vel.z = 0;
            if (this.timer <= 0) {
                this.state = 'attack';
                this.timer = cfg.active;
                this.atkProgress = 0;
            }
            break;

        case 'attack':
            this.atkProgress = 1 - this.timer / cfg.active;
            this.vel.x = 0; this.vel.z = 0;
            if (!this._resolved) {
                this._resolved = true;
                if (cfg.shoot) {
                    game.spawnArrow(this.pos.x, 1.5, this.pos.z, p.pos.x, 1.2, p.pos.z, cfg.dmg);
                } else if (dist < cfg.range + 0.7) {
                    game.enemyAttackHit(this, cfg.dmg);
                }
            }
            if (this.timer <= 0) {
                this._resolved = false;
                this.state = 'recover';
                this.timer = cfg.recover;
                this.atkCd = H3.rand(0.8, 1.8);
            }
            break;

        case 'recover':
            this.vel.x = 0; this.vel.z = 0;
            if (this.timer <= 0) { this.state = 'chase'; this.opportunity = false; }
            break;

        case 'hurt':
            this.vel.x *= (1 - 4 * dt); this.vel.z *= (1 - 4 * dt);
            if (this.timer <= 0) this.state = 'chase';
            break;

        case 'stagger':
            this.vel.x *= (1 - 3 * dt); this.vel.z *= (1 - 3 * dt);
            if (this.timer <= 0) { this.state = 'chase'; this.opportunity = false; }
            break;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    var R = H3.CONFIG.ARENA - 1.5;
    var d = Math.sqrt(this.pos.x * this.pos.x + this.pos.z * this.pos.z);
    if (d > R) { this.pos.x = this.pos.x / d * R; this.pos.z = this.pos.z / d * R; }
};

H3.Enemy.prototype.takeDamage = function (dmg, game, opts) {
    if (this.state === 'dead') return;

    if (this.blocks && this.guardHp > 0 && this.state !== 'stagger' && this.state !== 'hurt') {
        this.guardHp -= dmg * 0.9;
        game.audio.guardClang();
        game.shake(4);
        if (game.three) game.particles.burst(this.pos.x, 1.8, this.pos.z, 8, {
            color: 0xffb347, speedMin: 4, speedMax: 12, gravity: -6, lifeMin: 0.15, lifeMax: 0.35
        });
        if (this.guardHp <= 0) {
            this.guardHp = 0;
            this.state = 'stagger';
            this.timer = 1.1;
            this.opportunity = true;
            game.audio.hit();
            game.shake(6);
        }
        return;
    }

    this.hp -= dmg;
    this.hitFlash = 0.12;
    game.audio.hit();
    if (game.three) game.particles.burst(this.pos.x, 1.7, this.pos.z, 8, {
        color: 0xffe9a0, speedMin: 4, speedMax: 14, gravity: -7, lifeMin: 0.15, lifeMax: 0.35
    });

    if (this.hp <= 0) {
        this.hp = 0;
        this.state = 'dead';
        this.deadFade = 0.7;
        this.vel.x = -Math.sin(this.yaw) * 4;
        this.vel.z = -Math.cos(this.yaw) * 4;
        this._deathFx(game);
        return;
    }

    if (this.state !== 'stagger' && this.state !== 'telegraph') {
        this.state = 'hurt';
        this.timer = 0.28;
        this.vel.x = -Math.sin(this.yaw) * 5;
        this.vel.z = -Math.cos(this.yaw) * 5;
    }

    if (this.hp / this.maxHp < 0.2 && this.state !== 'stagger') this.opportunity = true;
};

H3.Enemy.prototype._deathFx = function (game) {
    if (game.three) game.particles.burst(this.pos.x, 1.6, this.pos.z, 20, {
        color: 0xc0392b, speedMin: 5, speedMax: 18, gravity: -9, lifeMin: 0.3, lifeMax: 0.7
    });
    game.flashScreen(0.5, 0.15);
};

/* ---------------- Boss ---------------- */
H3.Boss = function (game) {
    var C = H3.CONFIG.BOSS;
    this.game = game;
    this.cfg = C;
    var a = H3.rand(0, Math.PI * 2);
    this.pos = { x: Math.cos(a) * 18, y: 0, z: Math.sin(a) * 18 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.maxHp = C.hp;
    this.hp = C.hp;
    this.state = 'idle';
    this.t = 0;
    this.timer = 1.2;
    this.swing = 0;
    this.comboStep = 0;
    this.dashDir = { x: 0, z: 0 };
    this.strike = { x: 0, z: 0 };
    this.hitFlash = 0;
    this.invuln = 0;
    this.phase2 = false;
    this.dead = false;
    this.deathT = 0;
    this._resolved = false;
    this.vanishFade = 0;
};

H3.Boss.prototype.forward = function () {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
};

H3.Boss.prototype.update = function (dt, game) {
    var C = this.cfg;
    var p = game.player;
    this.t += dt;
    this.hitFlash -= dt;
    this.invuln -= dt;

    if (this.dead) {
        this.deathT += dt;
        this.vel.x *= (1 - 3 * dt); this.vel.z *= (1 - 3 * dt);
        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        return;
    }

    this.timer -= dt;
    var dx = p.pos.x - this.pos.x;
    var dz = p.pos.z - this.pos.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 0.01) this.yaw = Math.atan2(dx, dz);

    switch (this.state) {
        case 'idle':
        case 'approach':
            if (dist > 12) {
                this.vel.x = Math.sin(this.yaw) * C.speed;
                this.vel.z = Math.cos(this.yaw) * C.speed;
                this.state = 'approach';
            } else {
                this.vel.x = 0; this.vel.z = 0;
                if (this.timer <= 0) {
                    if (this.phase2 && Math.random() < 0.45) this._startVanish();
                    else if (!this.phase2 && Math.random() < 0.35) this._startDash(dx, dz);
                    else this._startCombo();
                }
            }
            break;

        case 'combo':
            this.swing += dt / 0.5;
            this.vel.x = 0; this.vel.z = 0;
            if (!this._resolved && this.swing > 0.08) {
                this._resolved = true;
                if (dist < 4.6) game.enemyAttackHit(this, C.dmg);
            }
            if (this.swing >= 1) {
                this._resolved = false;
                this.comboStep++;
                if (this.comboStep >= 3) {
                    this.comboStep = 0;
                    this.state = 'recover';
                    this.timer = 1.0;
                } else {
                    this.swing = 0;
                }
            }
            break;

        case 'telegraph_dash':
            this.vel.x = 0; this.vel.z = 0;
            if (this.timer <= 0) {
                this.state = 'dash';
                this._resolved = false;
                game.audio.swoosh();
            }
            break;

        case 'dash':
            this.vel.x = this.dashDir.x * 20;
            this.vel.z = this.dashDir.z * 20;
            if (!this._resolved && dist < 2.2) {
                this._resolved = true;
                game.enemyAttackHit(this, C.dmg);
                game.shake(10);
            }
            if (this.pos.x * this.pos.x + this.pos.z * this.pos.z > (H3.CONFIG.ARENA - 3) * (H3.CONFIG.ARENA - 3) || this.timer <= -1) {
                this._resolved = false;
                this.state = 'recover';
                this.timer = 1.1;
            }
            this.timer -= dt;
            break;

        case 'vanish':
            this.vel.x = 0; this.vel.z = 0;
            this.vanishFade = Math.min(1, this.vanishFade + dt * 2);
            if (game.three) game.particles.burst(this.pos.x, 1.8, this.pos.z, 1, {
                color: 0xc8ccdc, speedMin: 1, speedMax: 4, gravity: 0.5, lifeMin: 0.5, lifeMax: 0.9, sizeMin: 1, sizeMax: 2.4
            });
            if (this.timer <= 0) {
                this.strike.x = H3.clamp(p.pos.x + H3.rand(-10, 10), -H3.CONFIG.ARENA + 4, H3.CONFIG.ARENA - 4);
                this.strike.z = H3.clamp(p.pos.z + H3.rand(-10, 10), -H3.CONFIG.ARENA + 4, H3.CONFIG.ARENA - 4);
                game.spawnTelegraph(this.strike.x, this.strike.z);
                this.state = 'telegraph';
                this.timer = 1.05;
            }
            break;

        case 'telegraph':
            this.vel.x = 0; this.vel.z = 0;
            this.vanishFade = Math.max(0, this.vanishFade - dt * 2);
            if (this.timer <= 0) {
                this.pos.x = this.strike.x;
                this.pos.z = this.strike.z;
                this.vanishFade = 0;
                if (game.three) game.particles.burst(this.pos.x, 1.8, this.pos.z, 22, {
                    color: 0xc8ccdc, speedMin: 3, speedMax: 12, gravity: 0.5, lifeMin: 0.3, lifeMax: 0.8
                });
                game.audio.ash();
                this.state = 'lunge';
                this.swing = 0;
                this.timer = 0.6;
                this._resolved = false;
            }
            break;

        case 'lunge':
            this.swing += dt / 0.6;
            this.vel.x = 0; this.vel.z = 0;
            if (!this._resolved && this.swing > 0.45) {
                this._resolved = true;
                if (dist < 4.5) game.enemyAttackHit(this, C.lungeDmg);
                game.shake(16);
                game.flashScreen(0.6, 0.2);
            }
            if (this.timer <= 0) {
                this._resolved = false;
                this.state = 'recover';
                this.timer = 1.3;
            }
            break;

        case 'recover':
            this.vel.x *= (1 - 4 * dt); this.vel.z *= (1 - 4 * dt);
            if (this.timer <= 0) {
                this.state = 'idle';
                this.timer = H3.rand(0.7, 1.4);
            }
            break;

        case 'hurt':
            this.vel.x *= (1 - 4 * dt); this.vel.z *= (1 - 4 * dt);
            if (this.timer <= 0) {
                this.state = 'recover';
                this.timer = 0.7;
            }
            break;

        case 'phase2':
            this.vel.x = 0; this.vel.z = 0;
            if (game.three) game.particles.burst(this.pos.x, 1.8, this.pos.z, 1, {
                color: 0xc8ccdc, speedMin: 2, speedMax: 10, gravity: 0.3, lifeMin: 0.6, lifeMax: 1.2, sizeMin: 1, sizeMax: 2.8
            });
            if (this.timer <= 0) {
                this.state = 'idle';
                this.timer = H3.rand(0.6, 1.1);
            }
            break;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    var R = H3.CONFIG.ARENA - 2;
    var d = Math.sqrt(this.pos.x * this.pos.x + this.pos.z * this.pos.z);
    if (d > R) { this.pos.x = this.pos.x / d * R; this.pos.z = this.pos.z / d * R; }
};

H3.Boss.prototype._startCombo = function () {
    this.state = 'combo';
    this.comboStep = 0;
    this.swing = 0;
    this.timer = 0.5;
    this._resolved = false;
    this.game.audio.swoosh();
    if (this.game.three) this.game.spawnSlashFxAt(this.pos.x, 1.6, this.pos.z, this.yaw);
};

H3.Boss.prototype._startDash = function (dx, dz) {
    this.state = 'telegraph_dash';
    var l = Math.sqrt(dx * dx + dz * dz) || 1;
    this.dashDir.x = dx / l;
    this.dashDir.z = dz / l;
    this.timer = 0.5;
    if (this.game.three) this.game.particles.burst(this.pos.x, 1.6, this.pos.z, 8, {
        color: 0xc8ccdc, speedMin: 1, speedMax: 5, gravity: 0.4, lifeMin: 0.3, lifeMax: 0.6
    });
};

H3.Boss.prototype._startVanish = function () {
    this.state = 'vanish';
    this.timer = 0.8;
    this.vanishFade = 0;
    this.game.audio.ash();
    if (this.game.three) this.game.particles.burst(this.pos.x, 1.8, this.pos.z, 18, {
        color: 0xc8ccdc, speedMin: 4, speedMax: 15, gravity: 0.5, lifeMin: 0.4, lifeMax: 0.9
    });
};

H3.Boss.prototype.takeDamage = function (dmg, game, opts) {
    if (this.dead || this.invuln > 0 || this.state === 'phase2' || this.state === 'vanish') return;

    if (!(opts && opts.counter) && this.state !== 'hurt' && this.state !== 'recover' &&
        this.state !== 'lunge' && Math.random() < 0.25) {
        game.audio.guardClang();
        if (game.three) game.particles.burst(this.pos.x, 1.9, this.pos.z, 10, {
            color: 0xffd54a, speedMin: 5, speedMax: 16, gravity: -6, lifeMin: 0.15, lifeMax: 0.35
        });
        game.player.vel.x = (game.player.pos.x < this.pos.x ? -6 : 6);
        game.player.vel.z = (game.player.pos.z < this.pos.z ? -6 : 6);
        return;
    }

    this.hp -= dmg;
    this.hitFlash = 0.12;
    game.audio.bossHit();
    game.shake(5);
    if (game.three) game.particles.burst(this.pos.x, 1.8, this.pos.z, 10, {
        color: 0xffb347, speedMin: 5, speedMax: 16, gravity: -7, lifeMin: 0.15, lifeMax: 0.4
    });

    if (this.hp <= this.maxHp * 0.5 && !this.phase2) {
        this.hp = this.maxHp * 0.5;
        this.phase2 = true;
        this.state = 'phase2';
        this.timer = 1.6;
        this.invuln = 1.8;
        game.audio.bossRoar();
        game.shake(20);
        game.flashScreen(0.9, 0.6);
        game.slowmo(0.9, 0.5);
        if (game.three) {
            for (var i = 0; i < 40; i++) {
                game.particles.burst(this.pos.x, 1.8, this.pos.z, 1, {
                    color: 0xc8ccdc, speedMin: 5, speedMax: 20, gravity: 0.5, lifeMin: 0.5, lifeMax: 1.2, sizeMin: 1, sizeMax: 2.8
                });
            }
        }
    } else if (this.state !== 'hurt' && (this.state === 'lunge' || this.state === 'dash')) {
        this.state = 'hurt';
        this.timer = 0.6;
        this.vel.x = (this.pos.x < game.player.pos.x ? -4 : 4);
        this.vel.z = (this.pos.z < game.player.pos.z ? -4 : 4);
    }

    if (this.hp <= 0) {
        this.hp = 0;
        this.die();
    }
};

H3.Boss.prototype.die = function () {
    this.dead = true;
    this.state = 'dead';
    this.vel.x = (this.pos.x < this.game.player.pos.x ? -5 : 5);
    this.vel.z = (this.pos.z < this.game.player.pos.z ? -5 : 5);
    this.game.audio.finisher();
    this.game.shake(18);
    this.game.flashScreen(1, 0.8);
    this.game.slowmo(1.6, 0.35);
    if (this.game.three) {
        for (var i = 0; i < 60; i++) {
            this.game.particles.burst(this.pos.x + H3.rand(-2, 2), 1.8 + H3.rand(-1.5, 1), this.pos.z + H3.rand(-2, 2), 1, {
                color: 0xe74c3c, speedMin: 6, speedMax: 24, gravity: -6, lifeMin: 0.4, lifeMax: 1.2
            });
        }
    }
};

H3.lerp = function (a, b, t) { return a + (b - a) * Math.min(1, Math.max(0, t)); };

/* ---------------- Game ---------------- */
H3.Game = function (canvas3d, overlay, touchLayer) {
    this.canvas3d = canvas3d;
    this.overlay = overlay;
    this.ctx = overlay ? overlay.getContext('2d') : null;
    this.three = !!(window.THREE);
    this.input = new H3.Input(touchLayer, canvas3d);
    this.audio = new H3.Audio();

    this.time = 0;
    this.state = 'title';
    this.uiIndex = 0;

    this.camYaw = 0;
    this.camPos = { x: 0, y: 8, z: 14 };
    this.camLook = { x: 0, y: 1.4, z: 0 };
    this.shakeAmt = 0;
    this.flash = 0;
    this.flashDecay = 5;
    this.hitstopT = 0;
    this.slowmoT = 0;
    this.slowmoScale = 1;

    this.scene = null;
    this.sceneIndex = 0;
    this.waveIndex = 0;
    this.waveQueue = null;
    this.waveDelay = 0;
    this.levelClearT = 0;
    this.clearText = '';
    this.nextScene = null;
    this.score = 0;

    this.enemies = [];
    this.arrows = [];
    this.boss = null;
    this.player = new H3.Player(this);
    this.finisherTarget = null;
    this.qte = null;

    // three.js objects
    this.renderer = null;
    this.scene3d = null;
    this.camera3d = null;
    this.actors = {};        // player / enemies[] / boss meshes
    this.fx = [];            // slash arcs, telegraph rings
    this.particles = (H3.Particles3) ? new H3.Particles3() : null;

    if (this.three) {
        try {
            this._initThree();
        } catch (e) {
            // WebGL unavailable in this environment: delegate to the
            // guaranteed 2D fallback engine so the game never breaks.
            this.three = false;
            this.initError = String(e && e.message ? e.message : e);
            console.error('Hinomori 3D init failed, using 2D fallback:', this.initError);
        }
    }
    if (!this.three && H3.FB && H3.FB.Game) {
        this._delegateToFallback();
        return;
    }
    this._bindInput();
};

/* When WebGL is unavailable, hand every public entry point over to the
   self-contained 2D fallback engine (same combat loop, same input/audio). */
H3.Game.prototype._delegateToFallback = function () {
    var fb = this.fbGame = new H3.FB.Game(this.canvas3d, this.input, this.audio);
    var self = this;
    var delegates = ['update', 'render', 'step', 'start', 'startGame', 'toTitle',
        'togglePause', 'pause', 'resume', 'selectMenu', 'qteSuccess',
        'spawnBoss', 'processWaveQueue'];
    for (var i = 0; i < delegates.length; i++) {
        (function (name) {
            self[name] = function () { return fb[name].apply(fb, arguments); };
        })(delegates[i]);
    }
};

H3.Game.prototype._initThree = function () {
    var C = H3.CONFIG;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas3d, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.scene3d = new THREE.Scene();
    this.camera3d = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
    this.particles.setScene(this.scene3d);

    var self = this;
    function resize() {
        var w = window.innerWidth, h = window.innerHeight;
        self.renderer.setSize(w, h, false);
        self.canvas3d.style.width = w + 'px';
        self.canvas3d.style.height = h + 'px';
        if (self.overlay) {
            self.overlay.width = w;
            self.overlay.height = h;
            self.overlay.style.width = w + 'px';
            self.overlay.style.height = h + 'px';
        }
        if (self.camera3d) {
            self.camera3d.aspect = w / h;
            self.camera3d.updateProjectionMatrix();
        }
    }
    window.addEventListener('resize', resize);
    resize();

    // title backdrop
    H3.buildWorld(this, 'village');
    this._buildActorMeshes();
};

H3.Game.prototype._buildActorMeshes = function () {
    if (!this.three) return;
    var samurai = H3.createSamurai({ kimono: 0x2f4257, leg: 0x1c2430, skin: 0xe8c39e, helmet: true, helmetColor: 0x2a2a33, crest: 0xc9a227, obi: 0x8a1f1f });
    this.actors.player = samurai;
    this.scene3d.add(samurai.group);
    this.actors.playerShadow = H3.makeShadow();
    this.scene3d.add(this.actors.playerShadow);
};

H3.Game.prototype._bindInput = function () {
    var self = this;
    this.canvas3d.addEventListener('pointerdown', function (e) {
        if (self.state === 'title') {
            self.selectMenu();
        } else if (self.state === 'qte') {
            self.qteSuccess();
        } else if (self.state === 'victory' || self.state === 'defeat') {
            self.toTitle();
        }
    });
    window.addEventListener('keydown', function (e) {
        if (self.state === 'title') {
            if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') {
                self.uiIndex = (self.uiIndex + 1) % 2;
                self.audio.menuMove();
            } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') {
                self.selectMenu();
            }
        } else if (self.state === 'qte') {
            self.qteSuccess();
        } else if (self.state === 'victory' || self.state === 'defeat') {
            if (e.code === 'Enter' || e.code === 'Space') self.toTitle();
        } else if (e.code === 'KeyT') {
            self.toTitle();
        } else if (e.code === 'Escape' || e.code === 'KeyP') {
            self.togglePause();
        }
    });
    window.addEventListener('pointerdown', function () {
        self.audio.init();
        self.audio.resume();
    }, { once: false });
};

H3.Game.prototype.selectMenu = function () {
    this.audio.menuSelect();
    if (this.uiIndex === 0) this.startGame();
    else this.flashScreen(0.6, 0.4);
};

/* ---------- state transitions ---------- */
H3.Game.prototype.startGame = function () {
    this.sceneIndex = 0;
    this.score = 0;
    this.enemies = [];
    this.arrows = [];
    this.boss = null;
    this.player = new H3.Player(this);
    this.player.pos.x = 0;
    this.player.pos.z = 8;
    this.particles.clear();
    this.loadScene(0);
    this.state = 'playing';
};

H3.Game.prototype.loadScene = function (i) {
    this.sceneIndex = i;
    this.scene = H3.SCENES3[i];
    this.enemies = [];
    this.arrows = [];
    this.boss = null;
    this.finisherTarget = null;
    this.waveIndex = 0;
    // per-scene wave ranges: village 0-2, bamboo 2-5, temple 5-7
    var starts = [0, 2, 5];
    var counts = [2, 3, 2];
    this.sceneWaves = H3.WAVES3.slice(starts[i], starts[i] + counts[i]);
    this.waveQueue = this.sceneWaves[0].slice();
    this.waveDelay = 0.8;
    if (this.three) {
        H3.buildWorld(this, this.scene.id);
        // rebuild enemy/boss meshes for the new scene
        this._clearEnemyMeshes();
    }
    this.camYaw = Math.PI;
    this.audio.startMusic(this.scene.music);
    this.flashScreen(0.8, 0.5);
};

H3.Game.prototype._clearEnemyMeshes = function () {
    if (!this.three) return;
    for (var i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].mesh) this.scene3d.remove(this.enemies[i].mesh.group);
    }
    if (this.boss && this.boss.mesh) this.scene3d.remove(this.boss.mesh.group);
    this.enemies = [];
    this.boss = null;
};

H3.Game.prototype.pause = function () { if (this.state === 'playing') this.state = 'paused'; };
H3.Game.prototype.resume = function () { if (this.state === 'paused') this.state = 'playing'; };
H3.Game.prototype.togglePause = function () {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
};

H3.Game.prototype.toTitle = function () {
    this.state = 'title';
    this.enemies = [];
    this.arrows = [];
    this.boss = null;
    this.finisherTarget = null;
    this.qte = null;
    this.player = new H3.Player(this);
    this.particles.clear();
    this.audio.stopMusic();
    if (this.three) this._clearEnemyMeshes();
};

/* ---------- effects ---------- */
H3.Game.prototype.shake = function (v) { this.shakeAmt = Math.min(22, this.shakeAmt + v); };
H3.Game.prototype.flashScreen = function (v, decay) {
    this.flash = Math.max(this.flash, v);
    this.flashDecay = decay || 4;
};
H3.Game.prototype.hitstop = function (t) { this.hitstopT = Math.max(this.hitstopT, t); };
H3.Game.prototype.slowmo = function (t, scale) {
    this.slowmoT = Math.max(this.slowmoT, t);
    this.slowmoScale = scale;
};

/* ---------- combat ---------- */
H3.Game.prototype.playerAttackHit = function (player) {
    var C = H3.CONFIG.PLAYER;
    var dmg = C.dmg[player.comboStep - 1] || C.dmg[0];
    var f = player.forward();
    var hitAny = false;

    var i;
    for (i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state === 'dead') continue;
        var dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < C.swingRange) {
            var dot = (f.x * dx + f.z * dz) / (dist + 0.001);
            if (dot > C.swingDot) {
                e.takeDamage(dmg, this);
                hitAny = true;
                this.score += 10;
            }
        }
    }
    if (this.boss && !this.boss.dead) {
        var bdx = this.boss.pos.x - player.pos.x, bdz = this.boss.pos.z - player.pos.z;
        var bdist = Math.sqrt(bdx * bdx + bdz * bdz);
        if (bdist < C.swingRange + 1.2) {
            var bdot = (f.x * bdx + f.z * bdz) / (bdist + 0.001);
            if (bdot > C.swingDot) {
                this.boss.takeDamage(dmg, this);
                hitAny = true;
            }
        }
    }

    if (hitAny) {
        this.audio.cut();
        this.shake(6);
        this.hitstop(0.05);
    } else {
        this.audio.swoosh();
    }
};

H3.Game.prototype.playerCounterHit = function (player) {
    var C = H3.CONFIG.PLAYER;
    var f = player.forward();
    this.audio.perfect();
    this.flashScreen(0.7, 0.3);
    this.shake(10);

    var i;
    for (i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state === 'dead') continue;
        var dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < C.swingRange + 0.8) {
            var dot = (f.x * dx + f.z * dz) / (dist + 0.001);
            if (dot > 0.15) {
                e.takeDamage(90, this);
                e.opportunity = true;
                if (e.state === 'hurt') { e.state = 'stagger'; e.timer = 1.2; }
                this.score += 50;
            }
        }
    }
    if (this.boss && !this.boss.dead) {
        var bdx = this.boss.pos.x - player.pos.x, bdz = this.boss.pos.z - player.pos.z;
        var bdist = Math.sqrt(bdx * bdx + bdz * bdz);
        if (bdist < C.swingRange + 1.6) {
            var bdot = (f.x * bdx + f.z * bdz) / (bdist + 0.001);
            if (bdot > 0.15) {
                this.boss.takeDamage(110, this, { counter: true });
                this.score += 100;
            }
        }
    }
};

H3.Game.prototype.tryCounter = function (player) {
    var i;
    for (i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state !== 'telegraph') continue;
        var dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 6 && e.timer <= 0.25) return true;
    }
    if (this.boss && !this.boss.dead) {
        var b = this.boss;
        var bdx = b.pos.x - player.pos.x, bdz = b.pos.z - player.pos.z;
        var bdist = Math.sqrt(bdx * bdx + bdz * bdz);
        if (bdist < 8) {
            if (b.state === 'combo' && b.swing < 0.28) return true;
            if (b.state === 'lunge' && b.swing < 0.3) return true;
            if (b.state === 'telegraph_dash') return true;
        }
    }
    return false;
};

H3.Game.prototype.enemyAttackHit = function (src, dmg) {
    var p = this.player;
    if (p.dead) return;
    var dx = p.pos.x - src.pos.x, dz = p.pos.z - src.pos.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 3.2) {
        p.takeDamage(dmg, src.pos);
    } else if (this.three) {
        this.particles.burst((src.pos.x + p.pos.x) / 2, 1.6, (src.pos.z + p.pos.z) / 2, 4, {
            color: 0xc8ccdc, speedMin: 2, speedMax: 6, gravity: -5, lifeMin: 0.15, lifeMax: 0.35
        });
    }
};

H3.Game.prototype.applyFinisher = function (target, player) {
    if (!target || target.state === 'dead') return;
    if (target === this.boss) {
        target.die();
        this.finisherTarget = null;
        this.score += H3.CONFIG.BOSS.score;
        return;
    }
    target.hp = 0;
    target.state = 'dead';
    target.deadFade = 0.7;
    target._deathFx(this);
    target.vel.x = Math.sin(player.yaw) * 7;
    target.vel.z = Math.cos(player.yaw) * 7;
    this.finisherTarget = null;
    this.score += 150;
    this.hitstop(0.2);
    if (this.three) this.particles.burst(target.pos.x, 1.6, target.pos.z, 24, {
        color: 0xffe9a0, speedMin: 6, speedMax: 22, gravity: -7, lifeMin: 0.3, lifeMax: 0.7
    });
};

H3.Game.prototype.triggerLastChance = function (player) {
    if (player.lastChanceUsed) {
        player.die();
        return;
    }
    this.state = 'qte';
    this.qte = { timer: 1.8, total: 1.8 };
};

H3.Game.prototype.qteSuccess = function () {
    if (this.state !== 'qte' || !this.qte) return;
    this.qte = null;
    var p = this.player;
    p.hp = Math.max(p.hp, p.maxHp * 0.3);
    p.lastChanceUsed = true;
    p.invuln = 2.0;
    p.state = 'idle';
    p.vel.x = 0; p.vel.z = 0;
    this.state = 'playing';
    this.audio.qteOk();
    this.flashScreen(1, 0.8);
    this.shake(10);
    this.slowmo(0.6, 0.5);
    if (this.three) this.particles.burst(p.pos.x, 1.8, p.pos.z, 30, {
        color: 0xffd54a, speedMin: 4, speedMax: 16, gravity: -5, lifeMin: 0.3, lifeMax: 0.7
    });
};

H3.Game.prototype.onPlayerDead = function () {
    var self = this;
    setTimeout(function () {
        if (self.state !== 'qte') self.state = 'defeat';
    }, 600);
};

/* ---------- arrows ---------- */
H3.Game.prototype.spawnArrow = function (x, y, z, tx, ty, tz, dmg) {
    var dx = tx - x, dy = ty - y, dz = tz - z;
    var l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    var speed = 24;
    this.arrows.push({
        x: x, y: y, z: z,
        vx: dx / l * speed, vy: dy / l * speed - 4, vz: dz / l * speed,
        dmg: dmg, life: 4
    });
    this.audio.arrow();
};

H3.Game.prototype._removeArrow = function (i) {
    var ar = this.arrows[i];
    if (ar.mesh) {
        this.scene3d.remove(ar.mesh);
        ar.mesh.geometry.dispose();
        ar.mesh.material.dispose();
        ar.mesh = null;
    }
    this.arrows.splice(i, 1);
};

/* ---------- fx (three only) ---------- */
H3.Game.prototype.spawnSlashFx = function (player) {
    var f = player.forward();
    this.spawnSlashFxAt(player.pos.x + f.x * 1.2, 1.5, player.pos.z + f.z * 1.2, player.yaw);
};

H3.Game.prototype.spawnSlashFxAt = function (x, y, z, yaw) {
    if (!this.three) return;
    var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(new THREE.RingGeometry(0.6, 2.4, 16, 1, -1.2, 2.4), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = -yaw;
    mesh.rotation.x = -Math.PI / 2.6;
    this.scene3d.add(mesh);
    this.fx.push({ mesh: mesh, life: 0.22, maxLife: 0.22, kind: 'slash', grow: 14 });
};

H3.Game.prototype.spawnTelegraph = function (x, z) {
    if (!this.three) return;
    var mat = new THREE.MeshBasicMaterial({ color: 0xe74c3c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.4, 32), mat);
    mesh.position.set(x, 0.12, z);
    mesh.rotation.x = -Math.PI / 2;
    this.scene3d.add(mesh);
    this.fx.push({ mesh: mesh, life: 1.05, maxLife: 1.05, kind: 'telegraph', grow: 9 });
};

/* ---------- update ---------- */
H3.Game.prototype.update = function (rawDt) {
    var dt = Math.min(rawDt, 0.05);
    this.time += dt;

    this.shakeAmt = Math.max(0, this.shakeAmt - 40 * dt);
    this.flash = Math.max(0, this.flash - this.flashDecay * dt);
    if (this.slowmoT > 0) this.slowmoT -= dt;

    if (this.hitstopT > 0) {
        this.hitstopT -= dt;
        return;
    }

    // camera drag
    if (Math.abs(this.input.dragDX) > 0.01) {
        this.camYaw -= this.input.dragDX * 0.004;
        this.input.dragDX = 0;
    }

    var scale = this.slowmoT > 0 ? this.slowmoScale : 1;
    var sdt = dt * scale;

    if (this.state === 'qte') {
        this.qte.timer -= dt;
        if (this.qte.timer <= 0) {
            this.qte = null;
            this.audio.qteFail();
            this.player.die();
        }
        return;
    }

    if (this.state !== 'playing') return;

    if (this.input.consume('pause')) this.pause();

    this.player.update(sdt, this.input);
    if (this.three) this.particles.update(sdt);

    // finisher target selection
    this.finisherTarget = null;
    var i;
    for (i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state !== 'dead' && e.opportunity &&
            H3.dist3(e.pos.x, e.pos.z, this.player.pos.x, this.player.pos.z) < 4.5 &&
            this.player.canAct()) {
            this.finisherTarget = e;
            break;
        }
    }

    for (i = 0; i < this.enemies.length; i++) {
        var en = this.enemies[i];
        en.update(sdt, this);
        if (en.state === 'dead' && en.deadFade <= 0) {
            if (en.mesh) this.scene3d.remove(en.mesh.group);
            this.enemies.splice(i, 1);
            i--;
        }
    }

    if (this.boss) {
        this.boss.update(sdt, this);
        if (this.boss.dead && this.boss.deathT > 2.2) {
            this.boss = null;
            this.state = 'victory';
            this.audio.victory();
        }
    }

    // arrows
    for (i = 0; i < this.arrows.length; i++) {
        var ar = this.arrows[i];
        ar.life -= dt;
        ar.vy -= H3.CONFIG.GRAVITY * 0.7 * dt;
        ar.x += ar.vx * dt;
        ar.y += ar.vy * dt;
        ar.z += ar.vz * dt;
        var onGround = ar.y <= 0.05;
        if (onGround) ar.y = 0.05;
        var pdx = ar.x - this.player.pos.x, pdz = ar.z - this.player.pos.z;
        var pdist = Math.sqrt(pdx * pdx + pdz * pdz);
        if (!this.player.dead && pdist < 1.1 && Math.abs(ar.y - this.player.pos.y) < 2.2) {
            this.player.takeDamage(ar.dmg, { x: ar.x, z: ar.z });
            this._removeArrow(i);
            i--;
            continue;
        }
        if (ar.life <= 0 || pdist > H3.CONFIG.ARENA + 10 || (onGround && ar.life > 3)) {
            this._removeArrow(i);
            i--;
        }
    }

    // wave & scene progression
    if (this.levelClearT > 0) {
        this.levelClearT -= dt;
        if (this.levelClearT <= 0) {
            this.levelClearT = 0;
            this.clearText = '';
            if (this.nextScene !== null) {
                var next = this.nextScene;
                this.nextScene = null;
                this.loadScene(next);
            } else if (this.scene && this.scene.id === 'temple' && !this.boss) {
                this.spawnBoss();
            }
        }
    } else if (this.enemies.length === 0 && this.arrows.length === 0) {
        if (this.waveQueue.length > 0) {
            // spawning handled by processWaveQueue
        } else if (this.waveIndex + 1 < this.sceneWaves.length) {
            this.waveIndex++;
            this.waveQueue = this.sceneWaves[this.waveIndex].slice();
            this.waveDelay = 0.5;
            this.levelClearT = 1.4;
            this.clearText = 'WAVE ' + (this.waveIndex + 1) + ' — INCOMING';
        } else if (this.scene.id === 'temple') {
            this.levelClearT = 0.01;
            this.clearText = 'A WAITING SWORDSMAN...';
        } else if (this.sceneIndex + 1 < H3.SCENES3.length) {
            this.nextScene = this.sceneIndex + 1;
            this.levelClearT = 2.6;
            this.clearText = 'JOURNEY CONTINUES';
        } else {
            this.state = 'victory';
            this.audio.victory();
        }
    }

    // camera follow
    var camTargetX = this.player.pos.x + Math.sin(this.camYaw) * 11;
    var camTargetZ = this.player.pos.z + Math.cos(this.camYaw) * 11;
    this.camPos.x = H3.lerp(this.camPos.x, camTargetX, Math.min(1, 5 * sdt));
    this.camPos.z = H3.lerp(this.camPos.z, camTargetZ, Math.min(1, 5 * sdt));
    this.camPos.y = H3.lerp(this.camPos.y, 6.5, Math.min(1, 5 * sdt));
    this.camLook.x = H3.lerp(this.camLook.x, this.player.pos.x, Math.min(1, 8 * sdt));
    this.camLook.z = H3.lerp(this.camLook.z, this.player.pos.z, Math.min(1, 8 * sdt));
    this.camLook.y = H3.lerp(this.camLook.y, 1.5, Math.min(1, 8 * sdt));
};

H3.Game.prototype.spawnBoss = function () {
    this.boss = new H3.Boss(this);
    if (this.three) {
        this.boss.mesh = H3.createBoss();
        this.scene3d.add(this.boss.mesh.group);
    }
    this.audio.startMusic('boss');
    this.audio.bossRoar();
    this.shake(16);
    this.flashScreen(0.9, 0.8);
    this.slowmo(1.0, 0.5);
    if (this.three) this.particles.burst(this.boss.pos.x, 1.8, this.boss.pos.z, 30, {
        color: 0xc8ccdc, speedMin: 4, speedMax: 18, gravity: 0.5, lifeMin: 0.4, lifeMax: 1.0
    });
};

H3.Game.prototype.processWaveQueue = function (dt) {
    if (this.state !== 'playing') return;
    if (this.waveDelay > 0) {
        this.waveDelay -= dt;
        return;
    }
    if (this.waveQueue.length === 0) return;
    if (this.enemies.length > 0 || (this.boss && !this.boss.dead)) return;
    while (this.waveQueue.length > 0) {
        var spec = this.waveQueue.shift();
        var e = new H3.Enemy(spec.type, spec.x, spec.z, this);
        if (this.three) {
            e.mesh = H3.createEnemy(spec.type);
            this.scene3d.add(e.mesh.group);
        }
        this.enemies.push(e);
        if (this.three) this.particles.burst(e.pos.x, 1.5, e.pos.z, 10, {
            color: 0xc8ccdc, speedMin: 2, speedMax: 7, gravity: 0.4, lifeMin: 0.3, lifeMax: 0.6
        });
    }
};

/* ---------- render ---------- */
H3.Game.prototype._render3D = function () {
    if (!this.three) return;
    var dt = 1 / 60;

    // actors
    var p = this.player;
    var pa = this.actors.player;
    if (pa) {
        pa.group.position.set(p.pos.x, p.pos.y, p.pos.z);
        pa.group.rotation.y = p.yaw;
        H3.animateActor(pa, p.state, p.t, { swing: p.swing, speed: p.state === 'run' ? 1 : 0 });
        var flash = p.hitFlash > 0 ? H3.clamp(p.hitFlash / 0.12, 0, 1) : 0;
        for (var m = 0; m < pa.materials.length; m++) {
            pa.materials[m].emissive = pa.materials[m].emissive || new THREE.Color(0x000000);
            if (flash > 0) pa.materials[m].emissive.setRGB(flash, flash, flash);
            else pa.materials[m].emissive.setRGB(0, 0, 0);
        }
        this.actors.playerShadow.position.set(p.pos.x, 0.02, p.pos.z);
        this.actors.playerShadow.scale.setScalar(1 - H3.clamp(p.pos.y / 12, 0, 0.6));
    }

    var i;
    for (i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (!e.mesh) continue;
        var ea = e.mesh;
        ea.group.position.set(e.pos.x, e.pos.y, e.pos.z);
        ea.group.rotation.y = e.yaw;
        if (e.state === 'dead') {
            var df = H3.clamp(e.deadFade, 0, 1);
            ea.group.rotation.x = -Math.PI / 2;
            ea.group.position.y = 0.4;
            for (var em = 0; em < ea.materials.length; em++) ea.materials[em].opacity = df;
        } else {
            ea.group.rotation.x = 0;
            for (var em2 = 0; em2 < ea.materials.length; em2++) ea.materials[em2].opacity = 1;
            var te = e.state === 'telegraph' ? 1 : 0;
            if (e.hitFlash > 0) te = 1;
            for (var em3 = 0; em3 < ea.materials.length; em3++) {
                ea.materials[em3].emissive = ea.materials[em3].emissive || new THREE.Color(0x000000);
                ea.materials[em3].emissive.setRGB(te * 0.6, te * 0.15, te * 0.1);
            }
            H3.animateActor(ea, e.state, e.t, { swing: e.atkProgress, speed: e.moving ? 1 : 0 });
        }
    }

    if (this.boss && this.boss.mesh) {
        var ba = this.boss.mesh;
        var b = this.boss;
        ba.group.position.set(b.pos.x, b.pos.y, b.pos.z);
        ba.group.rotation.y = b.yaw;
        ba.group.visible = b.state !== 'vanish' && b.state !== 'telegraph';
        if (b.state === 'dead') {
            var bd = H3.clamp(b.deathT / 2.2, 0, 1);
            ba.group.rotation.x = -Math.PI / 2;
            ba.group.position.y = 0.8;
            for (var bm = 0; bm < ba.materials.length; bm++) ba.materials[bm].opacity = Math.max(0, 1 - bd);
        } else {
            ba.group.rotation.x = 0;
            for (var bm2 = 0; bm2 < ba.materials.length; bm2++) ba.materials[bm2].opacity = 1;
            var tb = (b.state === 'telegraph_dash' || b.state === 'lunge') ? 1 : 0;
            if (b.hitFlash > 0) tb = 1;
            for (var bm3 = 0; bm3 < ba.materials.length; bm3++) {
                ba.materials[bm3].emissive = ba.materials[bm3].emissive || new THREE.Color(0x000000);
                ba.materials[bm3].emissive.setRGB(tb * 0.5, tb * 0.1, tb * 0.1);
            }
            H3.animateActor(ba, b.state === 'approach' ? 'run' : b.state, b.t, { swing: b.swing, speed: b.state === 'approach' ? 1 : 0 });
        }
    }

    // arrows
    for (i = 0; i < this.arrows.length; i++) {
        var ar = this.arrows[i];
        if (!ar.mesh) {
            var am = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.2), H3.mat(0xc9a26a));
            ar.mesh = am;
            this.scene3d.add(am);
        }
        ar.mesh.position.set(ar.x, ar.y, ar.z);
        ar.mesh.lookAt(ar.x + ar.vx, ar.y + ar.vy, ar.z + ar.vz);
    }

    // fx
    for (i = this.fx.length - 1; i >= 0; i--) {
        var fx = this.fx[i];
        fx.life -= dt;
        var k = fx.life / fx.maxLife;
        if (k <= 0) {
            this.scene3d.remove(fx.mesh);
            fx.mesh.geometry.dispose();
            fx.mesh.material.dispose();
            this.fx.splice(i, 1);
            continue;
        }
        var grow = 1 + (1 - k) * fx.grow;
        fx.mesh.scale.setScalar(grow);
        fx.mesh.material.opacity = (fx.kind === 'slash' ? k : Math.min(1, k * 2)) * 0.9;
    }

    // camera with shake
    var sx = (Math.random() * 2 - 1) * this.shakeAmt;
    var sy = (Math.random() * 2 - 1) * this.shakeAmt;
    this.camera3d.position.set(
        this.camPos.x + sx * 0.4,
        this.camPos.y + sy * 0.4,
        this.camPos.z + sx * 0.4
    );
    this.camera3d.lookAt(this.camLook.x, this.camLook.y, this.camLook.z);

    this.renderer.render(this.scene3d, this.camera3d);
};

/* combined render: 3D world + 2D overlay. The overlay also runs in
   fallback mode (WebGL unavailable) so errors stay visible. */
H3.Game.prototype.render = function () {
    if (this.three) this._render3D();

    var ctx = this.ctx;
    if (ctx) {
        var W = this.overlay.width, H = this.overlay.height;
        ctx.clearRect(0, 0, W, H);
        this._drawUI(ctx, W, H);
        if (this.flash > 0) {
            ctx.fillStyle = 'rgba(255,255,255,' + this.flash + ')';
            ctx.fillRect(0, 0, W, H);
        }
    }
};

/* ---------------- 2D overlay UI ---------------- */
H3.Game.prototype._drawUI = function (ctx, W, H) {
    var p = this.player;

    if (this.initError || this.renderError) {
        ctx.fillStyle = '#100808';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e74c3c';
        ctx.font = 'bold ' + Math.round(H * 0.06) + 'px sans-serif';
        ctx.fillText('3D RENDERING UNAVAILABLE', W / 2, H * 0.42);
        ctx.fillStyle = '#e8dfc8';
        ctx.font = Math.round(H * 0.026) + 'px sans-serif';
        ctx.fillText(this.initError || this.renderError, W / 2, H * 0.5);
        ctx.fillText('This environment does not support WebGL.', W / 2, H * 0.56);
        return;
    }

    if (this.state === 'title') {
        ctx.fillStyle = 'rgba(8,6,10,0.45)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        var bob = Math.sin(this.time * 2) * 6;
        ctx.fillStyle = '#e8dfc8';
        ctx.font = 'bold ' + Math.round(H * 0.11) + 'px Georgia, serif';
        ctx.fillText('HINOMORI', W / 2, H * 0.3 + bob);
        ctx.fillStyle = '#c9a227';
        ctx.font = Math.round(H * 0.026) + 'px sans-serif';
        ctx.fillText('— A SAMURAI ACTION GAME —', W / 2, H * 0.36);
        var items = ['START JOURNEY', 'HOW TO PLAY'];
        for (var i = 0; i < items.length; i++) {
            var sel = i === this.uiIndex;
            ctx.font = (sel ? 'bold ' : '') + Math.round(H * 0.045) + 'px sans-serif';
            ctx.globalAlpha = sel ? (0.7 + Math.sin(this.time * 5) * 0.3) : 1;
            ctx.fillStyle = sel ? '#ffd54a' : '#b8ad92';
            ctx.fillText(items[i], W / 2, H * 0.52 + i * H * 0.09);
        }
        ctx.globalAlpha = 1;
        return;
    }

    if (this.state === 'paused') {
        ctx.fillStyle = 'rgba(8,6,10,0.7)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e8dfc8';
        ctx.font = 'bold ' + Math.round(H * 0.09) + 'px Georgia, serif';
        ctx.fillText('PAUSED', W / 2, H * 0.45);
        ctx.fillStyle = '#b8ad92';
        ctx.font = Math.round(H * 0.028) + 'px sans-serif';
        ctx.fillText('ESC / BACK — resume   ·   T — quit to title', W / 2, H * 0.53);
    }
    if (this.state === 'victory') {
        ctx.fillStyle = 'rgba(10,8,12,0.75)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd54a';
        ctx.font = 'bold ' + Math.round(H * 0.085) + 'px Georgia, serif';
        ctx.fillText('THE TEMPLE IS CLEAR', W / 2, H * 0.44);
        ctx.fillStyle = '#e8dfc8';
        ctx.font = Math.round(H * 0.03) + 'px sans-serif';
        ctx.fillText('Tap / ENTER to return to the title', W / 2, H * 0.53);
    }
    if (this.state === 'defeat') {
        ctx.fillStyle = 'rgba(20,4,4,0.75)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e74c3c';
        ctx.font = 'bold ' + Math.round(H * 0.085) + 'px Georgia, serif';
        ctx.fillText('FALLEN', W / 2, H * 0.44);
        ctx.fillStyle = '#e8dfc8';
        ctx.font = Math.round(H * 0.03) + 'px sans-serif';
        ctx.fillText('Tap / ENTER to try again', W / 2, H * 0.53);
    }

    if (this.state === 'playing' || this.state === 'paused' || this.state === 'qte' || this.state === 'levelclear' || this.state === 'transition') {
        this._drawHUD(ctx, W, H);
    }
    if (this.state === 'qte') this._drawQTE(ctx, W, H);
    if (this.levelClearT > 0 && this.state === 'playing') this._drawBanner(ctx, W, H);
};

H3.Game.prototype._drawHUD = function (ctx, W, H) {
    var p = this.player;
    var bw = Math.round(W * 0.34), bh = Math.round(H * 0.032);
    var bx = Math.round(W * 0.03), by = H - Math.round(H * 0.09);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 6, by - 6, bw + 12, bh + 12);
    ctx.fillStyle = '#2a1414';
    ctx.fillRect(bx, by, bw, bh);
    var frac = H3.clamp(p.hp / p.maxHp, 0, 1);
    ctx.fillStyle = frac < 0.25 ? '#e74c3c' : '#2e8b57';
    ctx.fillRect(bx, by, bw * frac, bh);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = 'bold ' + Math.round(H * 0.022) + 'px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SAMURAI', bx, by - 10);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(W * 0.02, H * 0.03, W * 0.34, H * 0.09);
    ctx.fillStyle = '#e8dfc8';
    ctx.font = 'bold ' + Math.round(H * 0.03) + 'px sans-serif';
    ctx.fillText(this.scene ? this.scene.name : '', W * 0.035, H * 0.075);
    ctx.font = Math.round(H * 0.02) + 'px sans-serif';
    ctx.fillStyle = '#a89f86';
    if (this.boss && !this.boss.dead) ctx.fillText('BOSS DUELS', W * 0.035, H * 0.105);
    else if (this.scene) ctx.fillText('WAVE ' + Math.min(this.waveIndex + 1, this.sceneWaves ? this.sceneWaves.length : 1) + ' OF ' + (this.sceneWaves ? this.sceneWaves.length : 1), W * 0.035, H * 0.105);

    if (p.comboTimer > 0 && p.comboStep > 1) {
        ctx.globalAlpha = H3.clamp(p.comboTimer / 0.8, 0, 1) * 0.6 + 0.35;
        ctx.fillStyle = '#ffd54a';
        ctx.font = 'bold ' + Math.round(H * 0.06) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.comboStep + ' HITS', W / 2, H * 0.13);
        ctx.globalAlpha = 1;
    }

    if (this.boss && !this.boss.dead) {
        var bbw = W - W * 0.36, bbx = W * 0.18, bby = H * 0.03, bbh = H * 0.022;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(bbx - 6, bby - 6, bbw + 12, bbh + 24);
        ctx.fillStyle = '#3a1414';
        ctx.fillRect(bbx, bby, bbw, bbh);
        var bf = H3.clamp(this.boss.hp / this.boss.maxHp, 0, 1);
        ctx.fillStyle = this.boss.phase2 ? '#c0392b' : '#8e2a1e';
        ctx.fillRect(bbx, bby, bbw * bf, bbh);
        ctx.fillStyle = '#ffd54a';
        ctx.font = 'bold ' + Math.round(H * 0.018) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('THE RED SAMURAI  ·  ' + (this.boss.phase2 ? 'PHASE 2' : 'PHASE 1'), W / 2, bby - 8);
    }

    if (!p.lastChanceUsed && p.hp > 0 && p.hp / p.maxHp < 0.3) {
        ctx.globalAlpha = 0.18 + Math.sin(this.time * 5) * 0.12;
        ctx.fillStyle = '#ff4a3a';
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
    }

    if (this.finisherTarget && this.state === 'playing') {
        var pulse = 0.6 + Math.sin(this.time * 10) * 0.4;
        var tx = this.overlay.width / 2, ty = H * 0.78;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#ffd54a';
        ctx.font = 'bold ' + Math.round(H * 0.035) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TAP ATTACK — FINISH', tx, ty);
        ctx.globalAlpha = 1;
    }
};

H3.Game.prototype._drawQTE = function (ctx, W, H) {
    if (!this.qte) return;
    var remain = H3.clamp(this.qte.timer / this.qte.total, 0, 1);
    ctx.fillStyle = 'rgba(10,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.8 + Math.sin(this.time * 12) * 0.2;
    ctx.fillStyle = '#e74c3c';
    ctx.font = 'bold ' + Math.round(H * 0.07) + 'px Georgia, serif';
    ctx.fillText('LAST CHANCE', W / 2, H * 0.3);
    ctx.globalAlpha = 1;
    var cx = W / 2, cy = H * 0.52, R = H * 0.12;
    ctx.lineWidth = H * 0.015;
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = remain > 0.3 ? '#ffd54a' : '#e74c3c';
    ctx.beginPath();
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + Math.round(H * 0.055) + 'px sans-serif';
    ctx.fillText('TAP ANY BUTTON', cx, cy + R * 0.1);
    ctx.fillStyle = '#e8dfc8';
    ctx.font = Math.round(H * 0.025) + 'px sans-serif';
    ctx.fillText('One chance per fight', cx, cy + R * 0.6);
};

H3.Game.prototype._drawBanner = function (ctx, W, H) {
    var t = this.levelClearT;
    var a = H3.clamp(t / 0.4, 0, 1) * H3.clamp((2.4 - t) / 0.4, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd54a';
    ctx.font = 'bold ' + Math.round(H * 0.06) + 'px sans-serif';
    ctx.fillText(this.clearText || 'WAVE CLEAR', W / 2, H * 0.45);
    if (this.nextScene !== null && this.nextScene !== undefined) {
        ctx.fillStyle = '#e8dfc8';
        ctx.font = Math.round(H * 0.03) + 'px sans-serif';
        ctx.fillText(H3.SCENES3[this.nextScene].name, W / 2, H * 0.53);
    }
    ctx.restore();
};

/* ---------- loop ---------- */
H3.Game.prototype.step = function (ts) {
    var self = this;
    if (this._lastTs === undefined) this._lastTs = ts;
    var dt = (ts - this._lastTs) / 1000;
    this._lastTs = ts;

    this.processWaveQueue(dt);
    this.update(dt);
    try {
        this.render();
    } catch (e) {
        // never let a render error freeze the loop; keep logic alive and report
        if (!this.renderError) {
            this.renderError = String(e && e.message ? e.message : e);
            console.error('Hinomori render error:', this.renderError);
        }
    }

    requestAnimationFrame(function (t) { self.step(t); });
};

H3.Game.prototype.start = function () {
    requestAnimationFrame(function (t) { this.step(t); }.bind(this));
};

/* ---------- boot ---------- */
(function boot3() {
    function start() {
        var canvas3d = document.getElementById('game3d');
        var overlay = document.getElementById('overlay');
        var touch = document.getElementById('touch');
        if (!canvas3d) return;
        var game = new H3.Game(canvas3d, overlay, touch);
        game.start();
        window.HinomoriGame = {
            game: game,
            togglePause: function () { game.togglePause(); },
            toTitle: function () { game.toTitle(); }
        };
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
