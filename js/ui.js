(function (global) {
  'use strict';

  var BBC = global.BBC;
  var initial = BBC.Config.loadInitialConfig();
  var cfg = initial.config;
  var flags = initial.flags;

  if (flags.embedded) {
    document.body.classList.add('embedded');
  }

  var stageScaler = document.getElementById('stageScaler');
  var canvas = document.getElementById('stageCanvas');
  var connDot = document.getElementById('connDot');
  var brandTitle = document.getElementById('brandTitle');
  var timerPill = document.getElementById('timerPill');
  var roundLabel = document.getElementById('roundLabel');
  var timerValue = document.getElementById('timerValue');
  var feverOuter = document.getElementById('feverOuter');
  var feverFill = document.getElementById('feverFill');
  var feverLabel = document.getElementById('feverLabel');
  var kingPill = document.getElementById('kingPill');
  var kingName = document.getElementById('kingName');
  var giftGuideList = document.getElementById('giftGuideList');
  var freeHint = document.getElementById('freeHint');
  var leaderboardList = document.getElementById('leaderboardList');
  var chaseCallout = document.getElementById('chaseCallout');
  var ctaMain = document.getElementById('ctaMain');
  var ctaSub = document.getElementById('ctaSub');
  var watermarkTag = document.getElementById('watermarkTag');
  var winnerOverlay = document.getElementById('winnerOverlay');
  var winnerName = document.getElementById('winnerName');
  var winnerScore = document.getElementById('winnerScore');
  var winnerNext = document.getElementById('winnerNext');

  var gearBtn = document.getElementById('gearBtn');
  var quickDrawer = document.getElementById('quickDrawer');
  var drawerClose = document.getElementById('drawerClose');
  var drawerTabs = document.getElementById('drawerTabs');
  var drawerConnStatus = document.getElementById('drawerConnStatus');
  var drawerRemoteStatus = document.getElementById('drawerRemoteStatus');
  var quickWsUrl = document.getElementById('quickWsUrl');
  var quickTheme = document.getElementById('quickTheme');
  var quickTitle = document.getElementById('quickTitle');
  var quickMute = document.getElementById('quickMute');
  var btnSimToggle = document.getElementById('btnSimToggle');

  var renderer = BBC.Renderer.createRenderer(canvas);
  var drawerVisible = flags.controls;
  var lastHudStamp = '';
  var lastStatus = 'disconnected';
  var lastStatusDetail = '';

  function fitStage() {
    var vw = global.innerWidth || 1080;
    var vh = global.innerHeight || 1920;
    var scale = Math.min(vw / 1080, vh / 1920);
    stageScaler.style.transform = 'scale(' + scale.toFixed(5) + ')';
  }

  function formatTimer(sec) {
    if (sec <= 0) return '∞';
    var s = Math.ceil(sec);
    var mins = Math.floor(s / 60);
    var rem = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (rem < 10 ? '0' : '') + rem;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyThemeCssVars(activeCfg) {
    var pal = BBC.Config.getThemePalette(activeCfg);
    var root = document.documentElement.style;
    root.setProperty('--hud-bg', pal.hudBg);
    root.setProperty('--hud-border', pal.hudBorder);
    root.setProperty('--accent', pal.accent);
  }

  function renderStaticConfigHud(activeCfg) {
    applyThemeCssVars(activeCfg);
    brandTitle.textContent = activeCfg.gameTitle || 'BANANA BASKET';
    ctaMain.textContent = activeCfg.subtitle || 'SEND A GIFT TO DROP!';

    var bonusText = [];
    if (activeCfg.rimShotBonusPct > 0) bonusText.push('Rim Shot +' + activeCfg.rimShotBonusPct + '%');
    if (activeCfg.feverEnabled) bonusText.push('2× Fever');
    ctaSub.textContent = bonusText.join(' • ') || 'Catch to Score!';

    if (activeCfg.watermark) {
      watermarkTag.style.display = 'block';
      watermarkTag.textContent = activeCfg.watermark;
    } else {
      watermarkTag.style.display = 'none';
    }

    feverOuter.style.display = activeCfg.feverEnabled ? 'block' : 'none';

    // Gift guide (paid tiers only; free tier shown in hint)
    var paid = activeCfg.tiers.filter(function (t) { return t.minCoins > 0; });
    giftGuideList.innerHTML = paid.map(function (t) {
      return (
        '<div class="gift-row">' +
          '<div class="gift-name">' +
            '<span class="tier-dot" style="background:' + escapeHtml(t.color) + '"></span>' +
            '<span>' + escapeHtml(t.name) + '</span>' +
          '</div>' +
          '<span class="gift-pts">' + Number(t.points).toLocaleString() + ' pts</span>' +
        '</div>'
      );
    }).join('');

    var hints = [];
    if (activeCfg.likesEnabled) hints.push('❤️ ' + activeCfg.likesPerDrop + ' Likes');
    if (activeCfg.commentEnabled) {
      var kw = activeCfg.commentKeyword === '*' ? 'any chat' : '"' + activeCfg.commentKeyword + '"';
      hints.push('💬 ' + kw);
    }
    if (hints.length) {
      freeHint.style.display = 'block';
      freeHint.textContent = hints.join(' or ') + ' = Mini Drop!';
    } else {
      freeHint.style.display = 'none';
    }

    quickWsUrl.value = activeCfg.wsUrl;
    quickTheme.value = activeCfg.theme;
    quickTitle.value = activeCfg.gameTitle;
    quickMute.value = activeCfg.soundEnabled ? 'on' : 'off';
    updateConnectionIndicator();
  }

  function renderLeaderboardHud(state) {
    var top = game.getLeaderboard(5);
    if (top.length === 0) {
      leaderboardList.className = 'empty-lb';
      leaderboardList.textContent = 'Waiting for drops...';
      chaseCallout.style.display = 'none';
      return;
    }

    leaderboardList.className = '';
    leaderboardList.innerHTML = top.map(function (row, idx) {
      var rankClass = idx === 0 ? 'r1' : idx === 1 ? 'r2' : idx === 2 ? 'r3' : '';
      var pal = BBC.Avatars.getMonogramPalette(row.user);
      var initial = escapeHtml(row.user.charAt(0).toUpperCase() || 'V');
      var avatarInner = row.avatar
        ? '<img src="' + escapeHtml(row.avatar) + '" alt="" onerror="this.remove()" />'
        : initial;

      return (
        '<div class="score-row">' +
          '<div class="rank-badge ' + rankClass + '">#' + (idx + 1) + '</div>' +
          '<div class="lb-avatar" style="background:linear-gradient(135deg,' + pal[0] + ',' + pal[1] + ')">' + avatarInner + '</div>' +
          '<div class="lb-name">' + escapeHtml(row.user) + '</div>' +
          '<div class="lb-pts">' + Number(row.score).toLocaleString() + '</div>' +
        '</div>'
      );
    }).join('');

    if (top.length >= 2) {
      var diff = top[0].score - top[1].score + 1;
      chaseCallout.style.display = 'block';
      chaseCallout.textContent = '🔥 ' + top[1].user + ' needs ' + diff.toLocaleString() + ' pts for #1!';
    } else {
      chaseCallout.style.display = 'none';
    }
  }

  function updateHud(state, force) {
    var timerSec = state.config.roundDurationSec > 0 ? Math.ceil(state.round.remainingSec) : -1;
    var feverPct = state.fever.active
      ? Math.round((state.fever.remainingSec / Math.max(1, state.config.feverDurationSec)) * 100)
      : Math.round((state.fever.meter / Math.max(1, state.config.feverThreshold)) * 100);
    var kingUser = state.hallOfFame.defendingKing ? state.hallOfFame.defendingKing.user : '';
    var lbKey = Object.keys(state.scores).map(function (k) { return k + ':' + state.scores[k]; }).join('|');

    var stamp = [
      state.round.number,
      timerSec,
      state.round.phase,
      Math.ceil(state.round.celebrateTimer),
      state.fever.active ? 1 : 0,
      feverPct,
      kingUser,
      state.sim.active ? 1 : 0,
      lbKey
    ].join('~');

    if (!force && stamp === lastHudStamp) return;
    lastHudStamp = stamp;

    // Timer
    roundLabel.textContent = 'R' + state.round.number;
    if (state.config.roundDurationSec === 0) {
      timerValue.textContent = 'ENDLESS';
      timerPill.classList.remove('urgent');
    } else {
      timerValue.textContent = formatTimer(state.round.remainingSec);
      timerPill.classList.toggle('urgent', state.round.remainingSec > 0 && state.round.remainingSec <= 15);
    }

    // Fever
    if (state.fever.active) {
      feverFill.style.width = clampPct(feverPct) + '%';
      feverFill.classList.add('active');
      feverLabel.textContent = '🔥 2× FEVER! ' + Math.ceil(state.fever.remainingSec) + 's 🔥';
    } else {
      feverFill.style.width = clampPct(feverPct) + '%';
      feverFill.classList.remove('active');
      feverLabel.textContent = 'FEVER METER ' + clampPct(feverPct) + '%';
    }

    // Defending King
    if (kingUser) {
      kingPill.style.display = 'flex';
      kingName.textContent = 'King: ' + kingUser;
    } else {
      kingPill.style.display = 'none';
    }

    // Winner Celebration Overlay
    if (state.round.phase === 'celebrating') {
      winnerOverlay.classList.add('visible');
      if (state.round.winner) {
        winnerName.textContent = state.round.winner.user;
        winnerScore.textContent = state.round.winner.score.toLocaleString() + ' pts';
      } else {
        winnerName.textContent = 'Round Complete!';
        winnerScore.textContent = 'Drop a gift in the next round!';
      }
      winnerNext.textContent = 'Next round in ' + Math.max(1, Math.ceil(state.round.celebrateTimer)) + 's...';
    } else {
      winnerOverlay.classList.remove('visible');
    }

    // Sim button label
    btnSimToggle.textContent = state.sim.active ? '⏹ Stop Auto-Sim' : '▶ Auto-Sim Demo';

    renderLeaderboardHud(state);
  }

  function clampPct(n) {
    return Math.max(0, Math.min(100, n));
  }

  function updateConnectionIndicator() {
    connDot.className = 'conn-dot ' + lastStatus;
    if (lastStatus === 'connected' && game.state.config.hideConnBadgeWhenConnected) {
      connDot.classList.add('auto-hide');
    }
    var label = lastStatus.charAt(0).toUpperCase() + lastStatus.slice(1);
    drawerConnStatus.textContent = 'Status: ' + label + (lastStatusDetail ? ' (' + lastStatusDetail + ')' : '');
  }

  var game = BBC.Game.createGame(cfg, {
    onStateChange: function (st, force) {
      updateHud(st, force);
    }
  });

  var connector = BBC.TikFinity.createConnector({
    onStatus: function (status, detail) {
      lastStatus = status;
      lastStatusDetail = detail || '';
      updateConnectionIndicator();
    },
    onGift: function (ev) {
      game.spawnGiftBatch(ev);
    },
    onLike: function (ev) {
      game.handleLike(ev);
    },
    onChat: function (ev) {
      game.handleChat(ev);
    },
    onFollow: function (ev) {
      game.handleFollow(ev);
    },
    onViewerCount: function (count) {
      game.state.stats.viewerCount = count;
    }
  });

  if (game.state.config.autoConnect && !flags.embedded) {
    connector.connect(game.state.config.wsUrl);
  }

  if (flags.demo) {
    game.setSimActive(true);
  }

  var activeRemoteUrl = '';
  var activeRemoteKey = '';
  var activeRemoteEnabled = false;

  var remoteClient = BBC.Remote.createRemoteClient({
    role: 'stage',
    onStatus: function (status, detail) {
      if (drawerRemoteStatus) {
        var label = status.charAt(0).toUpperCase() + status.slice(1);
        drawerRemoteStatus.textContent = 'Remote: ' + label + (detail ? ' (' + detail + ')' : '');
      }
    },
    onMessage: function (msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ping') {
        remoteClient.send({
          type: 'pong',
          stage: {
            tikfinity: lastStatus,
            round: game.state.round.number,
            catches: game.state.stats.catches,
            simActive: game.state.sim.active,
            theme: game.state.config.theme,
            lowPowerMode: game.state.config.lowPowerMode
          }
        });
        return;
      }
      handleRemoteMessage(msg);
    }
  });

  function syncRemoteConnection(activeCfg) {
    if (flags.embedded) return;
    var wantEnabled = Boolean(activeCfg.remoteEnabled && activeCfg.remoteKey && activeCfg.remoteKey.length >= 8);
    var nextRelay = activeCfg.remoteRelay || BBC.Remote.DEFAULT_RELAY;
    var nextKey = activeCfg.remoteKey || '';

    if (!wantEnabled) {
      if (activeRemoteEnabled) {
        remoteClient.disconnect();
      }
      activeRemoteEnabled = false;
      activeRemoteUrl = '';
      activeRemoteKey = '';
      if (drawerRemoteStatus) drawerRemoteStatus.textContent = 'Remote: Off';
      return;
    }

    if (!activeRemoteEnabled || nextRelay !== activeRemoteUrl || nextKey !== activeRemoteKey) {
      activeRemoteEnabled = true;
      activeRemoteUrl = nextRelay;
      activeRemoteKey = nextKey;
      remoteClient.connect(nextRelay, nextKey);
    }
  }

  syncRemoteConnection(game.state.config);

  // Sync Channel + postMessage listener for Dashboard live control & preview
  function handleRemoteMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'config' && msg.config) {
      var prevWs = game.state.config.wsUrl;
      game.applyConfig(msg.config);
      BBC.Config.saveStoredConfig(game.state.config);
      renderStaticConfigHud(game.state.config);
      syncRemoteConnection(game.state.config);
      if ((msg.reconnectWs || game.state.config.wsUrl !== prevWs) && !flags.embedded) {
        connector.connect(game.state.config.wsUrl);
      }
    } else if (msg.type === 'action') {
      runRemoteAction(msg.action, msg.payload || {});
    }
  }

  function runRemoteAction(action, payload) {
    if (action === 'spawn') {
      game.spawnBanana(payload);
    } else if (action === 'likeBurst') {
      game.handleLike({ user: payload.user || 'like-fan', count: payload.count || 10 });
    } else if (action === 'follow') {
      game.handleFollow({ user: payload.user || 'new-follower' });
    } else if (action === 'fever') {
      game.triggerFever();
    } else if (action === 'simToggle') {
      game.setSimActive(typeof payload.active === 'boolean' ? payload.active : !game.state.sim.active);
    } else if (action === 'endRound') {
      game.finishRound();
    } else if (action === 'reset') {
      game.resetGame();
    } else if (action === 'connectWs' && !flags.embedded) {
      connector.connect(payload.wsUrl || game.state.config.wsUrl);
    } else if (action === 'disconnectWs' && !flags.embedded) {
      connector.disconnect();
    }
  }

  BBC.Config.createSyncChannel(function (msg) {
    handleRemoteMessage(msg);
  });

  global.addEventListener('message', function (ev) {
    handleRemoteMessage(ev.data);
  });

  // Quick Drawer Wiring
  function syncDrawerVisibility() {
    quickDrawer.classList.toggle('visible', drawerVisible);
  }

  function toggleTestPanel(force) {
    drawerVisible = typeof force === 'boolean' ? force : !drawerVisible;
    syncDrawerVisibility();
    return drawerVisible;
  }

  gearBtn.addEventListener('click', function () {
    toggleTestPanel();
  });

  drawerClose.addEventListener('click', function () {
    toggleTestPanel(false);
  });

  drawerTabs.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-tab]');
    if (!btn) return;
    var tab = btn.dataset.tab;
    drawerTabs.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    quickDrawer.querySelectorAll('.drawer-pane').forEach(function (pane) {
      pane.classList.toggle('active', pane.dataset.pane === tab);
    });
  });

  quickDrawer.addEventListener('click', function (ev) {
    var tierBtn = ev.target.closest('button[data-drop-tier]');
    if (!tierBtn) return;
    var key = tierBtn.dataset.dropTier;
    var tier = game.state.config.tiers.find(function (t) { return t.key === key; }) || game.state.config.tiers[0];
    var sampleUser = key === 'mini' ? 'like-fan' : key + '-vip';
    game.spawnBanana({
      user: sampleUser,
      coins: tier.minCoins,
      giftName: tier.name,
      tierKey: tier.key
    });
  });

  document.getElementById('btnLikeBurst').addEventListener('click', function () {
    game.handleLike({ user: 'tap-lover', count: game.state.config.likesPerDrop });
  });
  document.getElementById('btnFollowTest').addEventListener('click', function () {
    game.handleFollow({ user: 'new-follower' });
  });
  document.getElementById('btnFeverTest').addEventListener('click', function () {
    game.triggerFever();
  });
  btnSimToggle.addEventListener('click', function () {
    game.setSimActive(!game.state.sim.active);
  });
  document.getElementById('btnResetScores').addEventListener('click', function () {
    game.resetGame();
  });

  document.getElementById('btnWsConnect').addEventListener('click', function () {
    var url = quickWsUrl.value.trim();
    var next = BBC.Config.mergeConfig(game.state.config, { wsUrl: url });
    BBC.Config.saveStoredConfig(next);
    game.applyConfig(next);
    connector.connect(url);
  });
  document.getElementById('btnWsDisconnect').addEventListener('click', function () {
    connector.disconnect();
  });

  function saveQuickStylePatch(patch) {
    var next = BBC.Config.mergeConfig(game.state.config, patch);
    BBC.Config.saveStoredConfig(next);
    game.applyConfig(next);
    renderStaticConfigHud(game.state.config);
  }

  quickTheme.addEventListener('change', function () {
    saveQuickStylePatch({ theme: quickTheme.value });
  });
  quickTitle.addEventListener('input', function () {
    saveQuickStylePatch({ gameTitle: quickTitle.value });
  });
  quickMute.addEventListener('change', function () {
    saveQuickStylePatch({ soundEnabled: quickMute.value === 'on' });
  });

  // Keyboard shortcuts
  global.addEventListener('keydown', function (ev) {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT' || ev.target.tagName === 'TEXTAREA')) {
      return;
    }
    var key = ev.key.toLowerCase();
    if (key === '1') game.spawnBanana({ user: 'mini-fan', coins: 0, giftName: 'Mini', tierKey: 'mini' });
    else if (key === '2') game.spawnBanana('rose-fan', 1, 'Rose');
    else if (key === '3') game.spawnBanana('panda-pro', 10, 'Panda');
    else if (key === '4') game.spawnBanana('firework-king', 100, 'Firework');
    else if (key === '5') game.spawnBanana('galaxy-boss', 1000, 'Galaxy');
    else if (key === 'l') game.handleLike({ user: 'like-fan', count: game.state.config.likesPerDrop });
    else if (key === 'f') game.handleFollow({ user: 'new-follower' });
    else if (key === 'd') game.setSimActive(!game.state.sim.active);
    else if (key === 'r') game.resetGame();
    else if (key === 'm') saveQuickStylePatch({ soundEnabled: !game.state.config.soundEnabled });
    else if (key === 't' || key === 's') toggleTestPanel();
  });

  // Backward-compatible global API
  global.spawnBanana = game.spawnBanana;
  global.spawnBananaAt = function (x, user, coins, giftName) {
    return game.spawnBanana({ x: x, userName: user, giftCoins: coins, giftName: giftName });
  };
  global.demoBananas = game.demoBananas;
  global.resetBananaBasket = game.resetGame;
  global.resetBananaBucket = game.resetGame;
  global.setCenterDropX = game.setCenterDropX;
  global.toggleTestPanel = toggleTestPanel;

  // Main Animation Loop
  var lastTime = global.performance ? global.performance.now() : Date.now();
  function tick(now) {
    var elapsedMs = now - lastTime;
    if (game.state.config.lowPowerMode && elapsedMs < 32) {
      global.requestAnimationFrame(tick);
      return;
    }
    var dt = elapsedMs / 1000;
    lastTime = now;
    game.update(dt);
    renderer.render(game.state);
    global.requestAnimationFrame(tick);
  }

  global.addEventListener('resize', fitStage);
  fitStage();
  renderStaticConfigHud(game.state.config);
  updateHud(game.state, true);
  syncDrawerVisibility();
  global.requestAnimationFrame(tick);
})(window);
