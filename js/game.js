(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var STAGE_W = 1080;
  var STAGE_H = 1920;
  var BASKET_Y = 1410;
  var BASKET_H = 124;
  var DROP_Y = 330;
  var RIM_OFFSET_Y = -52; // relative to basket.y

  var MAX_ACTIVE_BANANAS = 120;
  var MAX_PARTICLES = 350;
  var MAX_POPUPS = 40;
  var MAX_SPAWNS_PER_FRAME = 5;

  var SIM_USERS = [
    'banana_king', 'sarah.vibes', 'neon_wolf', 'lucky.panda', 'tok_sniper',
    'mango_queen', 'crypto_cat', 'pixel.jay', 'sunny_drops', 'midnight_owl',
    'rose_hunter', 'galaxy_rex', 'boba.tea', 'hyper_leo'
  ];

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function createGame(initialConfig, callbacks) {
    var cb = callbacks || {};
    var config = BBC.Config.normalizeConfig(initialConfig || BBC.Config.DEFAULT_CONFIG);
    var hallOfFame = BBC.Config.loadHallOfFame();

    var state = {
      config: config,
      elapsedSec: 0,
      shake: 0,
      dropX: STAGE_W / 2,
      centerDropXOverride: null,
      dropPulse: 0,
      basket: {
        x: STAGE_W / 2,
        y: BASKET_Y,
        dir: 1,
        baseWidth: config.basketWidth,
        currentWidth: config.basketWidth,
        height: BASKET_H,
        pulse: 0,
        tilt: 0,
        tiltVel: 0
      },
      bananas: [],
      spawnQueue: [],
      particles: [],
      rings: [],
      popups: [],
      banners: [],
      scores: Object.create(null),
      avatarByUser: Object.create(null),
      hallOfFame: hallOfFame,
      combo: {
        count: 0,
        timer: 0
      },
      fever: {
        active: false,
        meter: 0,
        remainingSec: 0
      },
      round: {
        number: (hallOfFame.roundsCompleted || 0) + 1,
        remainingSec: config.roundDurationSec,
        phase: 'playing', // 'playing' | 'celebrating'
        celebrateTimer: 0,
        lastTickSec: -1,
        winner: null
      },
      stats: {
        catches: 0,
        misses: 0,
        likesAccumulator: 0,
        viewerCount: 0,
        totalGifts: 0
      },
      sim: {
        active: false,
        nextEventIn: 0.6
      }
    };

    var commentCooldowns = Object.create(null);
    var spawnCounter = 0;

    function notifyState(force) {
      if (typeof cb.onStateChange === 'function') {
        cb.onStateChange(state, Boolean(force));
      }
    }

    function applyConfig(nextCfg) {
      var prevRoundDur = state.config.roundDurationSec;
      state.config = BBC.Config.normalizeConfig(nextCfg);
      state.basket.baseWidth = state.config.basketWidth;
      BBC.Audio.setOptions(state.config.soundEnabled, state.config.volume);

      if (state.config.roundDurationSec !== prevRoundDur) {
        if (state.config.roundDurationSec === 0) {
          state.round.remainingSec = 0;
        } else if (state.round.remainingSec <= 0 || state.round.remainingSec > state.config.roundDurationSec) {
          state.round.remainingSec = state.config.roundDurationSec;
        }
      }
      notifyState(true);
    }

    function getBasketLimits(widthOpt) {
      var w = widthOpt || state.basket.currentWidth;
      var margin = 46;
      return {
        left: margin + w / 2,
        right: STAGE_W - margin - w / 2
      };
    }

    function predictBasketX(secondsAhead) {
      var limits = getBasketLimits();
      var speed = getCurrentBasketSpeed();
      var x = state.basket.x;
      var dir = state.basket.dir;
      var rem = Math.max(0, secondsAhead) * speed;

      while (rem > 0.01) {
        var edge = dir > 0 ? limits.right : limits.left;
        var dist = Math.abs(edge - x);
        if (rem <= dist) {
          x += dir * rem;
          rem = 0;
        } else {
          x = edge;
          rem -= dist;
          dir *= -1;
        }
      }
      return clamp(x, limits.left, limits.right);
    }

    function getCurrentBasketSpeed() {
      var s = state.config.basketSpeed;
      if (state.config.roundDurationSec > 0 && state.round.remainingSec > 0 && state.round.remainingSec <= 30) {
        s *= 1.18; // Final 30s urgency speed-up
      }
      return s;
    }

    function addParticles(x, y, color, count, speedScale, shape) {
      for (var i = 0; i < count; i++) {
        if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
        var angle = -Math.PI + Math.random() * Math.PI * 2;
        var speed = (120 + Math.random() * 340) * (speedScale || 1);
        state.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 130,
          gravity: 560,
          size: 7 + Math.random() * 9,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          color: color,
          shape: shape || (Math.random() > 0.45 ? 'rect' : 'circle'),
          age: 0,
          life: 0.55 + Math.random() * 0.45
        });
      }
    }

    function addRing(x, y, color, startR, maxR) {
      state.rings.push({
        x: x,
        y: y,
        color: color,
        radius: startR || 28,
        growRate: ((maxR || 180) - (startR || 28)) / 0.45,
        lineWidth: 8,
        age: 0,
        life: 0.45
      });
    }

    function addPopup(x, y, text, color, fontSize, subtext) {
      if (state.popups.length >= MAX_POPUPS) state.popups.shift();
      state.popups.push({
        x: clamp(x, 120, STAGE_W - 120),
        y: y,
        vy: -115,
        text: text,
        subtext: subtext || '',
        color: color || '#fde047',
        fontSize: fontSize || 42,
        age: 0,
        life: 1.05
      });
    }

    function addBanner(title, subtitle, color, life) {
      if (state.banners.length >= 2) state.banners.shift();
      state.banners.push({
        title: title,
        subtitle: subtitle || '',
        color: color || '#fde047',
        age: 0,
        life: life || 2.4
      });
    }

    function addFeverCharge(amount) {
      if (!state.config.feverEnabled || state.fever.active || amount <= 0) return;
      state.fever.meter = Math.min(state.config.feverThreshold, state.fever.meter + amount);
      if (state.fever.meter >= state.config.feverThreshold) {
        triggerFever();
      }
    }

    function triggerFever() {
      if (!state.config.feverEnabled) return;
      state.fever.active = true;
      state.fever.meter = state.config.feverThreshold;
      state.fever.remainingSec = state.config.feverDurationSec;
      state.shake = Math.max(state.shake, 14);
      BBC.Audio.playFeverStart();
      addBanner('🔥 2× FEVER MODE! 🔥', 'WIDER BASKET & DOUBLE POINTS!', '#fde047', 2.6);
      addParticles(state.basket.x, state.basket.y - 30, '#fde047', 28, 1.3, 'star');
      notifyState(true);
    }

    function normalizeSpawnPayload(userOrPayload, coinsArg, giftNameArg, avatarArg) {
      if (typeof userOrPayload === 'object' && userOrPayload !== null) {
        return {
          user: String(userOrPayload.userName || userOrPayload.user || userOrPayload.name || 'Viewer').trim() || 'Viewer',
          coins: Number(userOrPayload.giftCoins !== undefined ? userOrPayload.giftCoins : (userOrPayload.coins !== undefined ? userOrPayload.coins : (userOrPayload.diamondCount !== undefined ? userOrPayload.diamondCount : 1))),
          giftName: String(userOrPayload.giftName || userOrPayload.gift || ''),
          avatar: String(userOrPayload.avatar || userOrPayload.profilePictureUrl || ''),
          spawnX: Number(userOrPayload.x !== undefined ? userOrPayload.x : (userOrPayload.spawnX !== undefined ? userOrPayload.spawnX : userOrPayload.dropX)),
          tierOverride: userOrPayload.tierKey || ''
        };
      }
      return {
        user: String(userOrPayload || 'Viewer').trim() || 'Viewer',
        coins: Number(coinsArg !== undefined ? coinsArg : 1),
        giftName: String(giftNameArg || ''),
        avatar: String(avatarArg || ''),
        spawnX: Number.NaN,
        tierOverride: ''
      };
    }

    function spawnBanana(userOrPayload, coinsArg, giftNameArg, avatarArg) {
      var p = normalizeSpawnPayload(userOrPayload, coinsArg, giftNameArg, avatarArg);
      if (p.avatar) state.avatarByUser[p.user] = p.avatar;
      state.spawnQueue.push(p);
      return 'q' + (state.spawnQueue.length + state.bananas.length + 1);
    }

    function spawnGiftBatch(payload) {
      var count = clamp(Math.floor(Number(payload.count || 1)), 1, 25);
      for (var i = 0; i < count; i++) {
        // Fan out multi-gift drops slightly so each banana is readable
        var spread = count > 1 ? ((i - (count - 1) / 2) * 26) : 0;
        spawnBanana({
          user: payload.user,
          coins: payload.coins,
          giftName: payload.giftName,
          avatar: payload.avatar,
          x: Number.isFinite(payload.x) ? payload.x : (getDropBaseX() + spread)
        });
      }
      state.stats.totalGifts += count;
    }

    function getDropBaseX() {
      if (Number.isFinite(state.centerDropXOverride)) {
        return clamp(state.centerDropXOverride, 120, STAGE_W - 120);
      }
      return STAGE_W / 2;
    }

    function materializeBanana(p) {
      if (state.bananas.length >= MAX_ACTIVE_BANANAS) {
        state.bananas.shift();
      }
      var tier;
      if (p.tierOverride) {
        tier = state.config.tiers.find(function (t) { return t.key === p.tierOverride; }) || BBC.Config.resolveTier(state.config, p.coins, p.giftName);
      } else {
        tier = BBC.Config.resolveTier(state.config, p.coins, p.giftName);
      }

      var baseX = Number.isFinite(p.spawnX) ? clamp(p.spawnX, 110, STAGE_W - 110) : getDropBaseX();
      var jitter = Number.isFinite(p.spawnX) ? 0 : (Math.random() - 0.5) * 18;
      var x = clamp(baseX + jitter, 100, STAGE_W - 100);
      state.dropX = getDropBaseX();
      state.dropPulse = 1;

      var banana = {
        id: 'b' + (++spawnCounter),
        user: p.user,
        avatar: p.avatar || state.avatarByUser[p.user] || '',
        giftName: p.giftName || tier.name,
        coins: p.coins,
        tier: tier,
        x: x,
        y: DROP_Y - 12,
        prevY: DROP_Y - 12,
        vx: (Math.random() - 0.5) * 28,
        vy: 140 + (tier.key === 'epic' ? 40 : tier.key === 'legendary' ? 60 : 0),
        angle: -0.25 + (Math.random() - 0.5) * 0.2,
        angVel: (Math.random() - 0.5) * 1.4,
        radius: 28 * tier.scale,
        touchedRim: false,
        rimCooldown: 0,
        minRimDist: 9999,
        trail: [],
        state: 'falling', // 'falling' | 'caught' | 'missed'
        catchTimer: 0,
        fadeAlpha: 1
      };

      state.bananas.push(banana);
      BBC.Audio.playSpawn(tier.key);

      if (tier.key === 'legendary') {
        state.shake = Math.max(state.shake, 16);
        addBanner('⚡ ' + tier.name.toUpperCase() + ' DROP! ⚡', p.user + ' sent a Legendary!', '#e879f9', 2.8);
      } else if (tier.key === 'epic') {
        addBanner('🔥 ' + tier.name.toUpperCase() + ' INCOMING!', p.user + ' dropped ' + tier.points + ' pts!', '#fb923c', 2.0);
      }
    }

    function handleLike(ev) {
      if (!state.config.likesEnabled) return;
      var user = String(ev.user || 'Viewer').trim() || 'Viewer';
      if (ev.avatar) state.avatarByUser[user] = ev.avatar;
      var count = Math.max(1, Number(ev.count || 1));
      state.stats.likesAccumulator += count;
      addFeverCharge(count * 0.25);

      var step = Math.max(1, state.config.likesPerDrop);
      var drops = Math.floor(state.stats.likesAccumulator / step);
      if (drops > 0) {
        state.stats.likesAccumulator -= drops * step;
        var capped = Math.min(drops, 4);
        for (var i = 0; i < capped; i++) {
          spawnBanana({
            user: user,
            coins: 0,
            giftName: 'Likes',
            avatar: ev.avatar || '',
            tierKey: 'mini',
            x: getDropBaseX() + (Math.random() - 0.5) * 40
          });
        }
      }
    }

    function handleChat(ev) {
      if (!state.config.commentEnabled) return;
      var user = String(ev.user || 'Viewer').trim() || 'Viewer';
      if (ev.avatar) state.avatarByUser[user] = ev.avatar;
      var text = String(ev.comment || '').trim().toLowerCase();
      var kw = String(state.config.commentKeyword || '*').trim().toLowerCase();
      if (kw !== '*' && text.indexOf(kw) === -1) return;

      var now = state.elapsedSec;
      var last = commentCooldowns[user];
      if (last !== undefined && (now - last) < state.config.commentCooldownSec) return;
      commentCooldowns[user] = now;

      // Prune stale cooldown entries occasionally
      if (Object.keys(commentCooldowns).length > 300) {
        for (var k in commentCooldowns) {
          if ((now - commentCooldowns[k]) > 180) delete commentCooldowns[k];
        }
      }

      spawnBanana({
        user: user,
        coins: 0,
        giftName: 'Chat',
        avatar: ev.avatar || '',
        tierKey: 'mini'
      });
    }

    function handleFollow(ev) {
      if (!state.config.followEnabled) return;
      var user = String(ev.user || 'Viewer').trim() || 'Viewer';
      if (ev.avatar) state.avatarByUser[user] = ev.avatar;
      addFeverCharge(state.config.followFeverBoost);
      addBanner('💚 NEW FOLLOWER!', user + ' boosted Fever!', '#4ade80', 2.0);
    }

    function resolveCatch(b) {
      b.state = 'caught';
      b.catchTimer = 0;

      state.combo.count += 1;
      state.combo.timer = 2.6;

      var mult = state.fever.active ? 2 : 1;
      var rimBonus = b.touchedRim ? (1 + state.config.rimShotBonusPct / 100) : 1;
      var earned = Math.round(b.tier.points * mult * rimBonus);

      state.scores[b.user] = (state.scores[b.user] || 0) + earned;
      state.stats.catches += 1;
      state.basket.pulse = 1;

      if (b.tier.key === 'legendary') state.shake = Math.max(state.shake, 18);
      else if (b.tier.key === 'epic') state.shake = Math.max(state.shake, 10);
      else state.shake = Math.max(state.shake, 3);

      addFeverCharge(b.tier.feverCharge);

      var burstCount = b.tier.key === 'legendary' ? 48 : b.tier.key === 'epic' ? 28 : b.tier.key === 'rare' ? 18 : 12;
      var burstColor = state.fever.active ? '#fde047' : b.tier.color;
      addParticles(b.x, state.basket.y - 36, burstColor, burstCount, b.tier.key === 'legendary' ? 1.5 : 1.0, b.tier.key === 'legendary' ? 'star' : 'rect');
      addRing(b.x, state.basket.y - 48, burstColor, 30, b.tier.key === 'legendary' ? 260 : 175);

      var label = '+' + earned.toLocaleString();
      if (state.fever.active) label += ' 2×!';
      var sub = b.touchedRim ? 'RIM SHOT! 🔥' : (state.combo.count >= 3 ? state.combo.count + '× COMBO!' : '');
      addPopup(b.x, state.basket.y - 86, label, burstColor, b.tier.key === 'legendary' ? 54 : 42, sub);

      if (b.touchedRim) BBC.Audio.playRimShot();
      else BBC.Audio.playCatch(b.tier.key, state.combo.count);

      notifyState(true);
    }

    function resolveRimCollision(b, rimX, rimY) {
      var dx = b.x - rimX;
      var dy = b.y - rimY;
      var dist = Math.hypot(dx, dy);
      var rimR = 14;
      var hitR = b.radius * 0.72 + rimR;
      b.minRimDist = Math.min(b.minRimDist, dist);

      if (dist < hitR && b.rimCooldown <= 0) {
        var nx = dist > 0.001 ? dx / dist : (b.x < state.basket.x ? -0.7 : 0.7);
        var ny = dist > 0.001 ? dy / dist : -0.7;

        // Push outside rim circle
        b.x = rimX + nx * (hitR + 2);
        b.y = rimY + ny * (hitR + 2);

        // Reflect velocity with restitution + upward pop
        var dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          var restitution = 0.72;
          b.vx = b.vx - (1 + restitution) * dot * nx + (nx * 65);
          b.vy = Math.min(-90, b.vy - (1 + restitution) * dot * ny);
          b.angVel += nx * 5.2;
          b.touchedRim = true;
          b.rimCooldown = 0.14;

          state.basket.tiltVel += (rimX < state.basket.x ? -0.9 : 0.9);
          addParticles(rimX, rimY, '#fde047', 7, 0.7, 'circle');
          BBC.Audio.playRimBounce(Math.min(1, Math.abs(dot) / 300));
        }
      }
    }

    function finishRound() {
      var sorted = getLeaderboard(1);
      var winner = sorted.length > 0 ? sorted[0] : null;
      state.round.winner = winner;
      state.round.phase = 'celebrating';
      state.round.celebrateTimer = 6.5;

      if (winner) {
        state.hallOfFame.defendingKing = {
          user: winner.user,
          score: winner.score,
          avatar: winner.avatar
        };
        if (winner.score > (state.hallOfFame.bestRoundScore || 0)) {
          state.hallOfFame.bestRoundScore = winner.score;
        }
        addParticles(STAGE_W * 0.25, 520, '#fde047', 35, 1.5, 'rect');
        addParticles(STAGE_W * 0.75, 520, '#38bdf8', 35, 1.5, 'rect');
        addParticles(STAGE_W * 0.5, 420, '#e879f9', 40, 1.6, 'star');
      }

      state.hallOfFame.roundsCompleted = (state.hallOfFame.roundsCompleted || 0) + 1;
      BBC.Config.saveHallOfFame(state.hallOfFame);
      BBC.Audio.playRoundWin();
      notifyState(true);
    }

    function startNextRound() {
      state.scores = Object.create(null);
      state.bananas.length = 0;
      state.spawnQueue.length = 0;
      state.combo.count = 0;
      state.combo.timer = 0;
      state.round.number += 1;
      state.round.remainingSec = state.config.roundDurationSec;
      state.round.phase = 'playing';
      state.round.lastTickSec = -1;
      state.round.winner = null;
      addBanner('🏁 ROUND #' + state.round.number + ' START!', 'DROP GIFTS TO CLAIM THE CROWN!', '#38bdf8', 2.2);
      notifyState(true);
    }

    function resetGame() {
      state.scores = Object.create(null);
      state.bananas.length = 0;
      state.spawnQueue.length = 0;
      state.particles.length = 0;
      state.popups.length = 0;
      state.rings.length = 0;
      state.banners.length = 0;
      state.combo.count = 0;
      state.combo.timer = 0;
      state.fever.active = false;
      state.fever.meter = 0;
      state.fever.remainingSec = 0;
      state.round.remainingSec = state.config.roundDurationSec;
      state.round.phase = 'playing';
      state.round.winner = null;
      notifyState(true);
    }

    function getLeaderboard(limit) {
      var list = [];
      for (var user in state.scores) {
        list.push({
          user: user,
          score: state.scores[user],
          avatar: state.avatarByUser[user] || ''
        });
      }
      list.sort(function (a, b) {
        return b.score - a.score;
      });
      return typeof limit === 'number' ? list.slice(0, limit) : list;
    }

    function stepSimulation(dt) {
      if (!state.sim.active || state.round.phase === 'celebrating') return;
      state.sim.nextEventIn -= dt;
      if (state.sim.nextEventIn > 0) return;

      state.sim.nextEventIn = 0.35 + Math.random() * 0.75;
      var user = SIM_USERS[Math.floor(Math.random() * SIM_USERS.length)];
      var roll = Math.random();

      if (roll < 0.25) {
        handleLike({ user: user, count: 10 });
      } else if (roll < 0.31) {
        handleFollow({ user: user });
      } else if (roll < 0.74) {
        spawnBanana(user, 1, 'Rose');
      } else if (roll < 0.91) {
        spawnBanana(user, 10, 'Panda');
      } else if (roll < 0.975) {
        spawnBanana(user, 100, 'Firework');
      } else {
        spawnBanana(user, 1000, 'Galaxy');
      }
    }

    function update(rawDt) {
      var dt = Math.min(0.05, Math.max(0.001, rawDt));
      state.elapsedSec += dt;
      state.shake *= Math.pow(0.05, dt);
      if (state.shake < 0.1) state.shake = 0;
      state.dropPulse = Math.max(0, state.dropPulse - dt * 3.5);

      // Flush spawn queue
      var spawned = 0;
      while (state.spawnQueue.length > 0 && spawned < MAX_SPAWNS_PER_FRAME) {
        materializeBanana(state.spawnQueue.shift());
        spawned += 1;
      }

      // Combo decay
      if (state.combo.timer > 0) {
        state.combo.timer -= dt;
        if (state.combo.timer <= 0) state.combo.count = 0;
      }

      // Fever update
      if (state.fever.active) {
        state.fever.remainingSec -= dt;
        if (state.fever.remainingSec <= 0) {
          state.fever.active = false;
          state.fever.meter = 0;
          state.fever.remainingSec = 0;
          notifyState(true);
        }
      }

      // Round timer & celebration loop
      if (state.round.phase === 'celebrating') {
        state.round.celebrateTimer -= dt;
        if (state.round.celebrateTimer <= 0) {
          startNextRound();
        }
      } else if (state.config.roundDurationSec > 0) {
        state.round.remainingSec = Math.max(0, state.round.remainingSec - dt);
        var ceilSec = Math.ceil(state.round.remainingSec);
        if (ceilSec > 0 && ceilSec <= 10 && ceilSec !== state.round.lastTickSec) {
          state.round.lastTickSec = ceilSec;
          BBC.Audio.playRoundTick();
        }
        if (state.round.remainingSec <= 0) {
          finishRound();
        }
      }

      // Auto-Sim traffic
      stepSimulation(dt);

      // Basket width (smoothly expands in Fever Mode)
      var targetWidth = state.basket.baseWidth * (state.fever.active ? 1.28 : 1.0);
      state.basket.currentWidth += (targetWidth - state.basket.currentWidth) * Math.min(1, dt * 8);
      state.basket.pulse *= Math.pow(0.015, dt);
      if (state.basket.pulse < 0.01) state.basket.pulse = 0;

      // Basket spring tilt
      state.basket.tiltVel += (-state.basket.tilt * 65 - state.basket.tiltVel * 11) * dt;
      state.basket.tilt += state.basket.tiltVel * dt;

      // Basket horizontal glide
      var limits = getBasketLimits();
      var speed = getCurrentBasketSpeed();
      state.basket.x += state.basket.dir * speed * dt;
      if (state.basket.x >= limits.right) {
        state.basket.x = limits.right;
        state.basket.dir = -1;
      } else if (state.basket.x <= limits.left) {
        state.basket.x = limits.left;
        state.basket.dir = 1;
      }

      // Bananas physics
      var rimY = state.basket.y + RIM_OFFSET_Y;
      var openHalfW = state.basket.currentWidth * 0.47;

      for (var i = state.bananas.length - 1; i >= 0; i--) {
        var b = state.bananas[i];
        b.prevY = b.y;
        if (b.rimCooldown > 0) b.rimCooldown -= dt;

        if (b.state === 'caught') {
          b.catchTimer += dt;
          b.x += (state.basket.x - b.x) * Math.min(1, dt * 12);
          b.y += 280 * dt;
          b.fadeAlpha = Math.max(0, 1 - b.catchTimer / 0.16);
          if (b.catchTimer >= 0.16) {
            state.bananas.splice(i, 1);
          }
          continue;
        }

        // Gravity & gentle air drag
        b.vy = Math.min(820, b.vy + 720 * dt);
        b.vx *= Math.pow(0.6, dt);

        // Predictive homing for Epic & Legendary
        if (b.tier.homing > 0 && b.y > 460 && b.y < rimY - 24 && b.state === 'falling') {
          var dy = Math.max(24, rimY - b.y);
          var eta = clamp(dy / Math.max(b.vy, 240), 0.12, 1.35);
          var targetX = predictBasketX(eta * 0.92);
          var dx = targetX - b.x;
          var desiredVx = clamp(dx * (3.6 + b.tier.homing * 2.4), -480, 480);
          b.vx += (desiredVx - b.vx) * Math.min(1, dt * (4 + b.tier.homing * 5));
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.angVel * dt;

        // Keep inside stage side margins
        if (b.x < 60) {
          b.x = 60;
          b.vx = Math.abs(b.vx) * 0.65;
        } else if (b.x > STAGE_W - 60) {
          b.x = STAGE_W - 60;
          b.vx = -Math.abs(b.vx) * 0.65;
        }

        // Store trail points for rare+
        if (b.tier.key === 'rare' || b.tier.key === 'epic' || b.tier.key === 'legendary') {
          b.trail.push({ x: b.x, y: b.y });
          if (b.trail.length > (b.tier.key === 'legendary' ? 12 : 8)) b.trail.shift();
        }

        if (b.state === 'falling') {
          // Catch plane check: crossing rimY downward inside opening
          var crossedRim = b.prevY <= rimY + 12 && b.y >= rimY - 4 && b.vy > 0;
          if (crossedRim && Math.abs(b.x - state.basket.x) <= openHalfW - 8) {
            resolveCatch(b);
            continue;
          }

          // Rim edge colliders (left & right corners)
          resolveRimCollision(b, state.basket.x - openHalfW, rimY);
          resolveRimCollision(b, state.basket.x + openHalfW, rimY);

          // Passed below basket without catch
          if (b.y > state.basket.y + 80) {
            b.state = 'missed';
            state.stats.misses += 1;
            var nearMiss = b.touchedRim || b.minRimDist < 72;
            if (nearMiss) {
              addPopup(b.x, state.basket.y + 20, b.touchedRim ? 'OFF THE RIM!' : 'SO CLOSE! 😱', '#fca5a5', 34);
            }
            BBC.Audio.playMiss(nearMiss);
          }
        } else if (b.state === 'missed') {
          b.fadeAlpha = Math.max(0, b.fadeAlpha - dt * 2.2);
          if (b.y > STAGE_H + 80 || b.fadeAlpha <= 0.02) {
            state.bananas.splice(i, 1);
          }
        }
      }

      // Particles
      for (var pIdx = state.particles.length - 1; pIdx >= 0; pIdx--) {
        var pt = state.particles[pIdx];
        pt.age += dt;
        if (pt.age >= pt.life) {
          state.particles.splice(pIdx, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vRot * dt;
      }

      // Expanding rings
      for (var rIdx = state.rings.length - 1; rIdx >= 0; rIdx--) {
        var rg = state.rings[rIdx];
        rg.age += dt;
        if (rg.age >= rg.life) {
          state.rings.splice(rIdx, 1);
          continue;
        }
        rg.radius += rg.growRate * dt;
      }

      // Popups
      for (var popIdx = state.popups.length - 1; popIdx >= 0; popIdx--) {
        var pop = state.popups[popIdx];
        pop.age += dt;
        if (pop.age >= pop.life) {
          state.popups.splice(popIdx, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= Math.pow(0.25, dt);
      }

      // Banners
      for (var bnIdx = state.banners.length - 1; bnIdx >= 0; bnIdx--) {
        var bn = state.banners[bnIdx];
        bn.age += dt;
        if (bn.age >= bn.life) {
          state.banners.splice(bnIdx, 1);
        }
      }

      notifyState(false);
    }

    function setSimActive(active) {
      state.sim.active = Boolean(active);
      state.sim.nextEventIn = 0.15;
      notifyState(true);
    }

    function setCenterDropX(x) {
      var n = Number(x);
      if (!Number.isFinite(n)) {
        state.centerDropXOverride = null;
        state.dropX = STAGE_W / 2;
        return state.dropX;
      }
      state.centerDropXOverride = clamp(n, 110, STAGE_W - 110);
      state.dropX = state.centerDropXOverride;
      return state.dropX;
    }

    function demoBananas() {
      var demo = [
        ['rose-fan', 1, 'Rose'],
        ['panda-pro', 10, 'Panda'],
        ['firework-king', 100, 'Firework'],
        ['galaxy-boss', 1000, 'Galaxy']
      ];
      demo.forEach(function (entry, idx) {
        setTimeout(function () {
          spawnBanana(entry[0], entry[1], entry[2]);
        }, idx * 450);
      });
    }

    BBC.Audio.setOptions(state.config.soundEnabled, state.config.volume);

    return {
      state: state,
      update: update,
      applyConfig: applyConfig,
      spawnBanana: spawnBanana,
      spawnGiftBatch: spawnGiftBatch,
      handleLike: handleLike,
      handleChat: handleChat,
      handleFollow: handleFollow,
      triggerFever: triggerFever,
      finishRound: finishRound,
      resetGame: resetGame,
      getLeaderboard: getLeaderboard,
      setSimActive: setSimActive,
      setCenterDropX: setCenterDropX,
      demoBananas: demoBananas
    };
  }

  BBC.Game = {
    createGame: createGame
  };
})(typeof window !== 'undefined' ? window : globalThis);
