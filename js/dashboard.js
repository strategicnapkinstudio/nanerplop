(function (global) {
  'use strict';

  var BBC = global.BBC;
  var cfg = BBC.Config.loadStoredConfig();
  BBC.Config.ensureRemoteKey(cfg);
  var syncChannel = BBC.Config.createSyncChannel();

  var navTabs = document.getElementById('navTabs');
  var previewFrame = document.getElementById('previewFrame');
  var openStageLink = document.getElementById('openStageLink');
  var obsUrlBox = document.getElementById('obsUrlBox');
  var eventLog = document.getElementById('eventLog');
  var toastEl = document.getElementById('toast');

  var wsUrlInput = document.getElementById('wsUrlInput');
  var wsDot = document.getElementById('wsDot');
  var wsStatusText = document.getElementById('wsStatusText');
  var chkAutoConnect = document.getElementById('chkAutoConnect');
  var chkHideConnBadge = document.getElementById('chkHideConnBadge');
  var btnToggleSim = document.getElementById('btnToggleSim');

  var chkRemoteEnabled = document.getElementById('chkRemoteEnabled');
  var inpRemoteKey = document.getElementById('inpRemoteKey');
  var inpRemoteRelay = document.getElementById('inpRemoteRelay');
  var remoteRelayDot = document.getElementById('remoteRelayDot');
  var remoteRelayStatus = document.getElementById('remoteRelayStatus');
  var remoteStageBadge = document.getElementById('remoteStageBadge');
  var remoteStageStatus = document.getElementById('remoteStageStatus');
  var btnToggleKeyVis = document.getElementById('btnToggleKeyVis');

  var themeCards = document.getElementById('themeCards');
  var customColorBox = document.getElementById('customColorBox');
  var colBgTop = document.getElementById('colBgTop');
  var colBgBottom = document.getElementById('colBgBottom');
  var colAccent = document.getElementById('colAccent');
  var colBasket1 = document.getElementById('colBasket1');
  var colBasket2 = document.getElementById('colBasket2');
  var inpTitle = document.getElementById('inpTitle');
  var inpSubtitle = document.getElementById('inpSubtitle');
  var inpWatermark = document.getElementById('inpWatermark');
  var chkSound = document.getElementById('chkSound');
  var rngVolume = document.getElementById('rngVolume');
  var volLabel = document.getElementById('volLabel');
  var chkLowPower = document.getElementById('chkLowPower');

  var numRoundSec = document.getElementById('numRoundSec');
  var numBasketSpeed = document.getElementById('numBasketSpeed');
  var numBasketWidth = document.getElementById('numBasketWidth');
  var numRimBonus = document.getElementById('numRimBonus');
  var numFeverThresh = document.getElementById('numFeverThresh');
  var numFeverDur = document.getElementById('numFeverDur');
  var chkFeverEnabled = document.getElementById('chkFeverEnabled');
  var chkDropGuide = document.getElementById('chkDropGuide');
  var chkLikesEnabled = document.getElementById('chkLikesEnabled');
  var numLikesPerDrop = document.getElementById('numLikesPerDrop');
  var chkCommentEnabled = document.getElementById('chkCommentEnabled');
  var inpCommentKw = document.getElementById('inpCommentKw');
  var numCommentCd = document.getElementById('numCommentCd');
  var chkFollowEnabled = document.getElementById('chkFollowEnabled');
  var numFollowBoost = document.getElementById('numFollowBoost');
  var tiersTableBody = document.getElementById('tiersTableBody');

  var simRunning = false;
  var toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2000);
  }

  function appendLog(tag, msg) {
    var empty = eventLog.querySelector('.log-empty');
    if (empty) empty.remove();
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    var ss = String(now.getSeconds()).padStart(2, '0');
    var line = document.createElement('div');
    line.textContent = '[' + hh + ':' + mm + ':' + ss + '] [' + tag.toUpperCase() + '] ' + msg;
    eventLog.appendChild(line);
    while (eventLog.children.length > 60) {
      eventLog.removeChild(eventLog.firstChild);
    }
    eventLog.scrollTop = eventLog.scrollHeight;
  }

  function buildStageUrl(includeCfg) {
    var base = new URL('index.html', global.location.href).href;
    if (!includeCfg) return base;
    return base + '?cfg=' + encodeURIComponent(BBC.Config.encodeConfigToQuery(cfg));
  }

  function postToStage(msg) {
    syncChannel.post(msg);
    if (previewFrame && previewFrame.contentWindow) {
      try {
        previewFrame.contentWindow.postMessage(msg, '*');
      } catch (e) {
        // Ignore
      }
    }
  }

  var activeRemoteRelay = '';
  var activeRemoteKey = '';
  var activeRemoteEnabled = false;

  var remoteClient = BBC.Remote.createRemoteClient({
    role: 'dashboard',
    onStatus: function (status, detail) {
      remoteRelayDot.className = 'status-dot ' + status;
      var label = status.charAt(0).toUpperCase() + status.slice(1);
      remoteRelayStatus.textContent = 'Relay: ' + label + (detail && status === 'rate_limited' ? ' (' + detail + ')' : '');
      if (status === 'connected') {
        remoteClient.send({ type: 'ping' });
      }
    },
    onMessage: function (msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'pong' && msg.stage) {
        var st = msg.stage;
        remoteStageBadge.classList.add('stage-online');
        remoteStageStatus.textContent = '🟢 Stage Online • TikFinity: ' + (st.tikfinity || 'unknown') + ' • R' + (st.round || 1) + ' • ' + (st.catches || 0) + ' catches';
        appendLog('remote', 'Stage responded (TikFinity: ' + (st.tikfinity || 'unknown') + ', R' + (st.round || 1) + ')');
      }
    }
  });

  function syncRemoteClient(forceReconnect) {
    var want = Boolean(cfg.remoteEnabled && cfg.remoteKey && cfg.remoteKey.length >= 8);
    var relay = cfg.remoteRelay || BBC.Remote.DEFAULT_RELAY;
    var key = cfg.remoteKey || '';

    if (!want) {
      if (activeRemoteEnabled) remoteClient.disconnect();
      activeRemoteEnabled = false;
      activeRemoteRelay = '';
      activeRemoteKey = '';
      remoteRelayDot.className = 'status-dot';
      remoteRelayStatus.textContent = cfg.remoteEnabled ? 'Relay: Need 8+ char key' : 'Relay: Off';
      remoteStageBadge.classList.remove('stage-online');
      remoteStageStatus.textContent = 'Stage: Offline';
      return;
    }

    if (forceReconnect || !activeRemoteEnabled || relay !== activeRemoteRelay || key !== activeRemoteKey) {
      activeRemoteEnabled = true;
      activeRemoteRelay = relay;
      activeRemoteKey = key;
      remoteStageBadge.classList.remove('stage-online');
      remoteStageStatus.textContent = 'Stage: Waiting for ping...';
      remoteClient.connect(relay, key);
    }
  }

  function commitConfig(reconnectWs) {
    cfg = BBC.Config.saveStoredConfig(cfg);
    var shareUrl = buildStageUrl(true);
    obsUrlBox.textContent = shareUrl;
    openStageLink.href = shareUrl;
    postToStage({ type: 'config', config: cfg, reconnectWs: Boolean(reconnectWs) });
    if (cfg.remoteEnabled && cfg.remoteKey && cfg.remoteKey.length >= 8) {
      remoteClient.sendConfigDebounced(cfg, Boolean(reconnectWs), 350);
    }
  }

  function sendAction(action, payload) {
    postToStage({ type: 'action', action: action, payload: payload || {} });
    if (cfg.remoteEnabled && cfg.remoteKey && cfg.remoteKey.length >= 8) {
      remoteClient.send({ type: 'action', action: action, payload: payload || {} });
    }
  }

  function populateForm() {
    wsUrlInput.value = cfg.wsUrl;
    chkAutoConnect.checked = cfg.autoConnect;
    chkHideConnBadge.checked = cfg.hideConnBadgeWhenConnected;

    chkRemoteEnabled.checked = cfg.remoteEnabled;
    inpRemoteKey.value = cfg.remoteKey;
    inpRemoteRelay.value = cfg.remoteRelay;

    themeCards.querySelectorAll('.theme-card').forEach(function (card) {
      card.classList.toggle('active', card.dataset.theme === cfg.theme);
    });
    customColorBox.style.display = cfg.theme === 'custom' ? 'grid' : 'none';

    colBgTop.value = cfg.customColors.bgTop;
    colBgBottom.value = cfg.customColors.bgBottom;
    colAccent.value = cfg.customColors.accent;
    colBasket1.value = cfg.customColors.basketPrimary;
    colBasket2.value = cfg.customColors.basketSecondary;

    inpTitle.value = cfg.gameTitle;
    inpSubtitle.value = cfg.subtitle;
    inpWatermark.value = cfg.watermark;
    chkSound.checked = cfg.soundEnabled;
    rngVolume.value = Math.round(cfg.volume * 100);
    volLabel.textContent = Math.round(cfg.volume * 100) + '%';
    chkLowPower.checked = cfg.lowPowerMode;

    numRoundSec.value = cfg.roundDurationSec;
    numBasketSpeed.value = cfg.basketSpeed;
    numBasketWidth.value = cfg.basketWidth;
    numRimBonus.value = cfg.rimShotBonusPct;
    numFeverThresh.value = cfg.feverThreshold;
    numFeverDur.value = cfg.feverDurationSec;
    chkFeverEnabled.checked = cfg.feverEnabled;
    chkDropGuide.checked = cfg.showDropGuide;

    chkLikesEnabled.checked = cfg.likesEnabled;
    numLikesPerDrop.value = cfg.likesPerDrop;
    chkCommentEnabled.checked = cfg.commentEnabled;
    inpCommentKw.value = cfg.commentKeyword;
    numCommentCd.value = cfg.commentCooldownSec;
    chkFollowEnabled.checked = cfg.followEnabled;
    numFollowBoost.value = cfg.followFeverBoost;

    renderTiersTable();

    var shareUrl = buildStageUrl(true);
    obsUrlBox.textContent = shareUrl;
    openStageLink.href = shareUrl;
  }

  function renderTiersTable() {
    tiersTableBody.innerHTML = cfg.tiers.map(function (t, idx) {
      var isFree = t.key === 'mini';
      return (
        '<tr data-tier-idx="' + idx + '">' +
          '<td><strong style="color:' + t.color + '">' + t.key.toUpperCase() + '</strong></td>' +
          '<td><input type="text" data-field="name" value="' + escapeAttr(t.name) + '" maxlength="24" /></td>' +
          '<td><input type="number" data-field="minCoins" value="' + t.minCoins + '" min="0" ' + (isFree ? 'disabled' : '') + ' /></td>' +
          '<td><input type="number" data-field="points" value="' + t.points + '" min="1" /></td>' +
          '<td><input type="checkbox" data-field="homing" ' + (t.homing > 0 ? 'checked' : '') + ' /></td>' +
        '</tr>'
      );
    }).join('');
  }

  function escapeAttr(s) {
    return String(s || '').replace(/"/g, '&quot;');
  }

  // Dashboard-side TikFinity monitor for live event feed
  var dashMonitor = BBC.TikFinity.createConnector({
    onStatus: function (status, detail) {
      wsDot.className = 'status-dot ' + status;
      wsStatusText.textContent = status.charAt(0).toUpperCase() + status.slice(1) + (detail ? ' • ' + detail : '');
    },
    onEventLog: function (tag, msg) {
      appendLog(tag, msg);
    },
    onLike: function (ev) {
      appendLog('like', ev.user + ' +' + ev.count + ' likes');
    },
    onChat: function (ev) {
      appendLog('chat', ev.user + ': ' + ev.comment);
    }
  });

  // Tab navigation
  navTabs.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-tab]');
    if (!btn) return;
    var tab = btn.dataset.tab;
    navTabs.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-pane').forEach(function (p) {
      p.classList.toggle('active', p.dataset.pane === tab);
    });
  });

  // Connection buttons
  document.getElementById('btnConnectWs').addEventListener('click', function () {
    cfg.wsUrl = wsUrlInput.value.trim() || 'ws://localhost:21213/';
    commitConfig(true);
    dashMonitor.connect(cfg.wsUrl);
    sendAction('connectWs', { wsUrl: cfg.wsUrl });
    appendLog('system', 'Connecting to ' + cfg.wsUrl);
  });

  document.getElementById('btnDisconnectWs').addEventListener('click', function () {
    dashMonitor.disconnect();
    sendAction('disconnectWs');
    appendLog('system', 'Disconnected');
  });

  chkAutoConnect.addEventListener('change', function () {
    cfg.autoConnect = chkAutoConnect.checked;
    commitConfig(false);
  });
  chkHideConnBadge.addEventListener('change', function () {
    cfg.hideConnBadgeWhenConnected = chkHideConnBadge.checked;
    commitConfig(false);
  });

  // Live Remote Control handlers
  chkRemoteEnabled.addEventListener('change', function () {
    cfg.remoteEnabled = chkRemoteEnabled.checked;
    if (cfg.remoteEnabled) BBC.Config.ensureRemoteKey(cfg);
    inpRemoteKey.value = cfg.remoteKey;
    commitConfig(false);
    syncRemoteClient(true);
  });

  inpRemoteKey.addEventListener('change', function () {
    cfg.remoteKey = BBC.Remote.sanitizeRoomKey(inpRemoteKey.value);
    inpRemoteKey.value = cfg.remoteKey;
    commitConfig(false);
    syncRemoteClient(true);
  });

  inpRemoteRelay.addEventListener('change', function () {
    cfg.remoteRelay = inpRemoteRelay.value.trim() || BBC.Remote.DEFAULT_RELAY;
    inpRemoteRelay.value = cfg.remoteRelay;
    commitConfig(false);
    syncRemoteClient(true);
  });

  btnToggleKeyVis.addEventListener('click', function () {
    var hidden = inpRemoteKey.type === 'password';
    inpRemoteKey.type = hidden ? 'text' : 'password';
    btnToggleKeyVis.textContent = hidden ? 'Hide' : 'Show';
  });

  document.getElementById('btnCopyRemoteKey').addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText && cfg.remoteKey) {
      navigator.clipboard.writeText(cfg.remoteKey).then(function () {
        showToast('Secret Room Key copied!');
      });
    }
  });

  document.getElementById('btnNewRemoteKey').addEventListener('click', function () {
    cfg.remoteKey = BBC.Remote.generateRoomKey(20);
    inpRemoteKey.value = cfg.remoteKey;
    commitConfig(false);
    syncRemoteClient(true);
    showToast('New key generated — re-copy your Stage URL for OBS!');
    appendLog('remote', 'Generated new room key. Re-copy your Stage URL for OBS/LIVE Studio.');
  });

  document.getElementById('btnPingStage').addEventListener('click', function () {
    if (!cfg.remoteEnabled || !cfg.remoteKey) {
      showToast('Enable Live Remote Control first');
      return;
    }
    remoteStageBadge.classList.remove('stage-online');
    remoteStageStatus.textContent = 'Stage: Pinging...';
    remoteClient.send({ type: 'ping' });
    appendLog('remote', 'Sent ping to stage...');
  });

  document.getElementById('btnPushConfig').addEventListener('click', function () {
    if (!cfg.remoteEnabled || !cfg.remoteKey) {
      showToast('Enable Live Remote Control first');
      return;
    }
    remoteClient.send({ type: 'config', config: cfg, reconnectWs: false });
    showToast('Pushed full config to laptop stage!');
    appendLog('remote', 'Pushed full config to remote stage');
  });

  // Test drop & control buttons
  document.querySelectorAll('button[data-spawn-tier]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.dataset.spawnTier;
      var tier = cfg.tiers.find(function (t) { return t.key === key; }) || cfg.tiers[0];
      var user = key === 'mini' ? 'like-fan' : key + '-vip';
      sendAction('spawn', { userName: user, giftCoins: tier.minCoins, giftName: tier.name, tierKey: tier.key });
      appendLog('test', 'Spawned ' + tier.name + ' (' + user + ')');
    });
  });

  document.getElementById('btnTestLikes').addEventListener('click', function () {
    sendAction('likeBurst', { user: 'tap-lover', count: cfg.likesPerDrop });
    appendLog('test', 'Sent +' + cfg.likesPerDrop + ' likes');
  });
  document.getElementById('btnTestFollow').addEventListener('click', function () {
    sendAction('follow', { user: 'new-follower' });
    appendLog('test', 'Sent test follow');
  });
  document.getElementById('btnTestFever').addEventListener('click', function () {
    sendAction('fever');
    appendLog('test', 'Triggered 2× Fever Mode');
  });
  btnToggleSim.addEventListener('click', function () {
    simRunning = !simRunning;
    btnToggleSim.textContent = simRunning ? '⏹ Stop Auto-Sim Demo' : '▶ Start Auto-Sim Demo';
    sendAction('simToggle', { active: simRunning });
    appendLog('sim', simRunning ? 'Auto-Sim Demo started' : 'Auto-Sim Demo stopped');
  });
  document.getElementById('btnEndRound').addEventListener('click', function () {
    sendAction('endRound');
    appendLog('round', 'Ended round early');
  });
  document.getElementById('btnResetRound').addEventListener('click', function () {
    sendAction('reset');
    appendLog('round', 'Scores & stage reset');
  });

  // Theme & Branding inputs
  themeCards.addEventListener('click', function (ev) {
    var card = ev.target.closest('.theme-card');
    if (!card) return;
    cfg.theme = card.dataset.theme;
    themeCards.querySelectorAll('.theme-card').forEach(function (c) {
      c.classList.toggle('active', c.dataset.theme === cfg.theme);
    });
    customColorBox.style.display = cfg.theme === 'custom' ? 'grid' : 'none';
    commitConfig(false);
  });

  function bindColor(el, key) {
    el.addEventListener('input', function () {
      cfg.customColors[key] = el.value;
      cfg.theme = 'custom';
      themeCards.querySelectorAll('.theme-card').forEach(function (c) {
        c.classList.toggle('active', c.dataset.theme === 'custom');
      });
      commitConfig(false);
    });
  }
  bindColor(colBgTop, 'bgTop');
  bindColor(colBgBottom, 'bgBottom');
  bindColor(colAccent, 'accent');
  bindColor(colBasket1, 'basketPrimary');
  bindColor(colBasket2, 'basketSecondary');

  inpTitle.addEventListener('input', function () {
    cfg.gameTitle = inpTitle.value;
    commitConfig(false);
  });
  inpSubtitle.addEventListener('input', function () {
    cfg.subtitle = inpSubtitle.value;
    commitConfig(false);
  });
  inpWatermark.addEventListener('input', function () {
    cfg.watermark = inpWatermark.value;
    commitConfig(false);
  });
  chkSound.addEventListener('change', function () {
    cfg.soundEnabled = chkSound.checked;
    commitConfig(false);
  });
  rngVolume.addEventListener('input', function () {
    var v = Number(rngVolume.value) / 100;
    cfg.volume = v;
    volLabel.textContent = rngVolume.value + '%';
    commitConfig(false);
  });
  chkLowPower.addEventListener('change', function () {
    cfg.lowPowerMode = chkLowPower.checked;
    commitConfig(false);
  });

  // Gameplay & Free Engagement inputs
  function bindNum(el, key) {
    el.addEventListener('change', function () {
      cfg[key] = Number(el.value);
      commitConfig(false);
    });
  }
  bindNum(numRoundSec, 'roundDurationSec');
  bindNum(numBasketSpeed, 'basketSpeed');
  bindNum(numBasketWidth, 'basketWidth');
  bindNum(numRimBonus, 'rimShotBonusPct');
  bindNum(numFeverThresh, 'feverThreshold');
  bindNum(numFeverDur, 'feverDurationSec');
  bindNum(numLikesPerDrop, 'likesPerDrop');
  bindNum(numCommentCd, 'commentCooldownSec');
  bindNum(numFollowBoost, 'followFeverBoost');

  chkFeverEnabled.addEventListener('change', function () {
    cfg.feverEnabled = chkFeverEnabled.checked;
    commitConfig(false);
  });
  chkDropGuide.addEventListener('change', function () {
    cfg.showDropGuide = chkDropGuide.checked;
    commitConfig(false);
  });
  chkLikesEnabled.addEventListener('change', function () {
    cfg.likesEnabled = chkLikesEnabled.checked;
    commitConfig(false);
  });
  chkCommentEnabled.addEventListener('change', function () {
    cfg.commentEnabled = chkCommentEnabled.checked;
    commitConfig(false);
  });
  inpCommentKw.addEventListener('input', function () {
    cfg.commentKeyword = inpCommentKw.value || '*';
    commitConfig(false);
  });
  chkFollowEnabled.addEventListener('change', function () {
    cfg.followEnabled = chkFollowEnabled.checked;
    commitConfig(false);
  });

  tiersTableBody.addEventListener('change', function (ev) {
    var row = ev.target.closest('tr[data-tier-idx]');
    if (!row) return;
    var idx = Number(row.dataset.tierIdx);
    var field = ev.target.dataset.field;
    var tier = cfg.tiers[idx];
    if (!tier || !field) return;

    if (field === 'homing') {
      tier.homing = ev.target.checked ? (tier.key === 'legendary' ? 1.0 : 0.78) : 0;
    } else if (field === 'name') {
      tier.name = ev.target.value;
    } else {
      tier[field] = Number(ev.target.value);
    }
    commitConfig(false);
  });

  // Setup, Copy URL & Presets
  function copyObsUrl() {
    var url = buildStageUrl(true);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        showToast('OBS / LIVE Studio URL copied!');
      }).catch(function () {
        showToast('Select & copy the URL box below');
      });
    } else {
      showToast('Select & copy the URL box below');
    }
  }

  document.getElementById('btnCopyObs').addEventListener('click', copyObsUrl);
  document.getElementById('btnCopyObsTop').addEventListener('click', copyObsUrl);

  document.getElementById('btnExportJson').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'banana-basket-preset.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Preset JSON exported!');
  });

  document.getElementById('inpImportJson').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || '{}'));
        cfg = BBC.Config.mergeConfig(BBC.Config.DEFAULT_CONFIG, parsed);
        populateForm();
        commitConfig(false);
        showToast('Preset imported!');
      } catch (e) {
        showToast('Invalid JSON preset file');
      }
    };
    reader.readAsText(file);
    ev.target.value = '';
  });

  document.getElementById('btnResetDefaults').addEventListener('click', function () {
    var keepKey = cfg.remoteKey;
    cfg = BBC.Config.clone(BBC.Config.DEFAULT_CONFIG);
    cfg.remoteKey = keepKey;
    BBC.Config.ensureRemoteKey(cfg);
    populateForm();
    commitConfig(false);
    syncRemoteClient(true);
    showToast('Reset to defaults');
  });

  document.getElementById('btnReloadPreview').addEventListener('click', function () {
    previewFrame.src = 'index.html?embedded=1&mute=1&t=' + Date.now();
  });

  previewFrame.addEventListener('load', function () {
    postToStage({ type: 'config', config: cfg });
  });

  populateForm();
  syncRemoteClient(true);
})(window);
