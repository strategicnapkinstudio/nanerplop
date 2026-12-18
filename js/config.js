(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var STORAGE_CONFIG_KEY = 'bbc_config_v1';
  var STORAGE_HOF_KEY = 'bbc_hof_v1';
  var SYNC_CHANNEL_NAME = 'banana-basket-sync';

  var THEMES = {
    tropical: {
      id: 'tropical',
      name: 'Tropical Sunset',
      bgTop: '#160d2e',
      bgMid: '#3c1e4a',
      bgBottom: '#102926',
      stageGlow: 'rgba(251, 146, 60, 0.28)',
      accent: '#fbbf24',
      accentText: '#1e1b0b',
      hudBg: 'rgba(13, 18, 30, 0.72)',
      hudBorder: 'rgba(253, 224, 71, 0.25)',
      basketPrimary: '#cb8a47',
      basketSecondary: '#844b1d',
      basketRim: '#e8ad6a',
      basketEdge: '#4e2a0c',
      floorTop: '#1c3b2f',
      floorBottom: '#0b1915',
      particleStyle: 'fireflies'
    },
    neon: {
      id: 'neon',
      name: 'Neon Arcade',
      bgTop: '#070718',
      bgMid: '#1a0b38',
      bgBottom: '#07142b',
      stageGlow: 'rgba(56, 189, 248, 0.24)',
      accent: '#22d3ee',
      accentText: '#041c24',
      hudBg: 'rgba(9, 11, 32, 0.78)',
      hudBorder: 'rgba(34, 211, 238, 0.35)',
      basketPrimary: '#2563eb',
      basketSecondary: '#7c3aed',
      basketRim: '#22d3ee',
      basketEdge: '#083344',
      floorTop: '#17123c',
      floorBottom: '#050614',
      particleStyle: 'grid'
    },
    casino: {
      id: 'casino',
      name: 'Golden Rush',
      bgTop: '#071c15',
      bgMid: '#0d2e22',
      bgBottom: '#191408',
      stageGlow: 'rgba(250, 204, 21, 0.26)',
      accent: '#facc15',
      accentText: '#1f1602',
      hudBg: 'rgba(8, 22, 16, 0.78)',
      hudBorder: 'rgba(250, 204, 21, 0.38)',
      basketPrimary: '#d97706',
      basketSecondary: '#78350f',
      basketRim: '#fde047',
      basketEdge: '#451a03',
      floorTop: '#1c3125',
      floorBottom: '#09120c',
      particleStyle: 'bokeh'
    },
    custom: {
      id: 'custom',
      name: 'Custom White-Label',
      bgTop: '#0f172a',
      bgMid: '#1e1b4b',
      bgBottom: '#090d16',
      stageGlow: 'rgba(251, 191, 36, 0.24)',
      accent: '#fbbf24',
      accentText: '#1c1504',
      hudBg: 'rgba(11, 18, 32, 0.75)',
      hudBorder: 'rgba(255, 255, 255, 0.22)',
      basketPrimary: '#cb8a47',
      basketSecondary: '#844b1d',
      basketRim: '#fbbf24',
      basketEdge: '#4e2a0c',
      floorTop: '#1e293b',
      floorBottom: '#090d16',
      particleStyle: 'bokeh'
    }
  };

  var DEFAULT_TIERS = [
    {
      key: 'mini',
      name: 'Like / Chat',
      minCoins: 0,
      points: 1,
      feverCharge: 3,
      homing: 0,
      scale: 0.62,
      color: '#a3e635'
    },
    {
      key: 'common',
      name: 'Rose',
      minCoins: 1,
      points: 10,
      feverCharge: 6,
      homing: 0,
      scale: 0.92,
      color: '#facc15'
    },
    {
      key: 'rare',
      name: 'Panda',
      minCoins: 10,
      points: 100,
      feverCharge: 18,
      homing: 0,
      scale: 1.0,
      color: '#38bdf8'
    },
    {
      key: 'epic',
      name: 'Firework',
      minCoins: 100,
      points: 500,
      feverCharge: 45,
      homing: 0.78,
      scale: 1.12,
      color: '#fb923c'
    },
    {
      key: 'legendary',
      name: 'Galaxy',
      minCoins: 1000,
      points: 5000,
      feverCharge: 100,
      homing: 1.0,
      scale: 1.26,
      color: '#e879f9'
    }
  ];

  var DEFAULT_CONFIG = {
    gameTitle: 'BANANA BASKET',
    subtitle: 'SEND A GIFT TO DROP!',
    watermark: '',
    theme: 'tropical',
    customColors: {
      bgTop: '#0f172a',
      bgBottom: '#1e1b4b',
      accent: '#fbbf24',
      basketPrimary: '#cb8a47',
      basketSecondary: '#844b1d'
    },
    wsUrl: 'ws://localhost:21213/',
    autoConnect: true,
    hideConnBadgeWhenConnected: true,
    soundEnabled: true,
    volume: 0.65,
    roundDurationSec: 180,
    basketSpeed: 245,
    basketWidth: 220,
    feverEnabled: true,
    feverThreshold: 100,
    feverDurationSec: 15,
    rimShotBonusPct: 25,
    showDropGuide: true,
    likesEnabled: true,
    likesPerDrop: 10,
    commentEnabled: true,
    commentKeyword: 'drop',
    commentCooldownSec: 15,
    followEnabled: true,
    followFeverBoost: 15,
    remoteEnabled: true,
    remoteKey: '',
    remoteRelay: 'https://ntfy.sh',
    lowPowerMode: false,
    tiers: DEFAULT_TIERS
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function clampNum(val, min, max, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function sanitizeHex(val, fallback) {
    if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
      return val.trim();
    }
    return fallback;
  }

  function mergeConfig(base, patch) {
    var out = clone(base || DEFAULT_CONFIG);
    if (!patch || typeof patch !== 'object') return normalizeConfig(out);

    var scalarKeys = [
      'gameTitle', 'subtitle', 'watermark', 'theme',
      'wsUrl', 'autoConnect', 'hideConnBadgeWhenConnected',
      'soundEnabled', 'volume', 'roundDurationSec',
      'basketSpeed', 'basketWidth', 'feverEnabled',
      'feverThreshold', 'feverDurationSec', 'rimShotBonusPct',
      'showDropGuide', 'likesEnabled', 'likesPerDrop',
      'commentEnabled', 'commentKeyword', 'commentCooldownSec',
      'followEnabled', 'followFeverBoost',
      'remoteEnabled', 'remoteKey', 'remoteRelay', 'lowPowerMode'
    ];

    for (var i = 0; i < scalarKeys.length; i++) {
      var k = scalarKeys[i];
      if (patch[k] !== undefined) out[k] = patch[k];
    }

    if (patch.customColors && typeof patch.customColors === 'object') {
      out.customColors = Object.assign({}, out.customColors, patch.customColors);
    }

    if (Array.isArray(patch.tiers) && patch.tiers.length > 0) {
      var byKey = Object.create(null);
      for (var t = 0; t < DEFAULT_TIERS.length; t++) {
        byKey[DEFAULT_TIERS[t].key] = clone(DEFAULT_TIERS[t]);
      }
      var mergedTiers = [];
      for (var j = 0; j < patch.tiers.length; j++) {
        var pt = patch.tiers[j];
        if (!pt || typeof pt !== 'object') continue;
        var key = String(pt.key || ('tier_' + j));
        var fallbackTier = byKey[key] || DEFAULT_TIERS[Math.min(j, DEFAULT_TIERS.length - 1)];
        mergedTiers.push(Object.assign({}, fallbackTier, pt, { key: key }));
      }
      if (mergedTiers.length > 0) out.tiers = mergedTiers;
    }

    return normalizeConfig(out);
  }

  function normalizeConfig(cfg) {
    var c = clone(cfg || DEFAULT_CONFIG);
    c.gameTitle = String(c.gameTitle || DEFAULT_CONFIG.gameTitle).slice(0, 36);
    c.subtitle = String(c.subtitle || '').slice(0, 56);
    c.watermark = String(c.watermark || '').slice(0, 40);
    c.theme = THEMES[c.theme] ? c.theme : 'tropical';

    var cc = c.customColors || {};
    c.customColors = {
      bgTop: sanitizeHex(cc.bgTop, DEFAULT_CONFIG.customColors.bgTop),
      bgBottom: sanitizeHex(cc.bgBottom, DEFAULT_CONFIG.customColors.bgBottom),
      accent: sanitizeHex(cc.accent, DEFAULT_CONFIG.customColors.accent),
      basketPrimary: sanitizeHex(cc.basketPrimary, DEFAULT_CONFIG.customColors.basketPrimary),
      basketSecondary: sanitizeHex(cc.basketSecondary, DEFAULT_CONFIG.customColors.basketSecondary)
    };

    c.wsUrl = String(c.wsUrl || DEFAULT_CONFIG.wsUrl).trim() || DEFAULT_CONFIG.wsUrl;
    c.autoConnect = Boolean(c.autoConnect);
    c.hideConnBadgeWhenConnected = Boolean(c.hideConnBadgeWhenConnected);
    c.soundEnabled = Boolean(c.soundEnabled);
    c.volume = clampNum(c.volume, 0, 1, DEFAULT_CONFIG.volume);
    c.roundDurationSec = clampNum(c.roundDurationSec, 0, 3600, DEFAULT_CONFIG.roundDurationSec);
    c.basketSpeed = clampNum(c.basketSpeed, 80, 620, DEFAULT_CONFIG.basketSpeed);
    c.basketWidth = clampNum(c.basketWidth, 140, 360, DEFAULT_CONFIG.basketWidth);
    c.feverEnabled = Boolean(c.feverEnabled);
    c.feverThreshold = clampNum(c.feverThreshold, 20, 500, DEFAULT_CONFIG.feverThreshold);
    c.feverDurationSec = clampNum(c.feverDurationSec, 5, 60, DEFAULT_CONFIG.feverDurationSec);
    c.rimShotBonusPct = clampNum(c.rimShotBonusPct, 0, 200, DEFAULT_CONFIG.rimShotBonusPct);
    c.showDropGuide = Boolean(c.showDropGuide);

    c.likesEnabled = Boolean(c.likesEnabled);
    c.likesPerDrop = Math.round(clampNum(c.likesPerDrop, 1, 200, DEFAULT_CONFIG.likesPerDrop));
    c.commentEnabled = Boolean(c.commentEnabled);
    c.commentKeyword = String(c.commentKeyword || '*').trim().slice(0, 24) || '*';
    c.commentCooldownSec = clampNum(c.commentCooldownSec, 1, 120, DEFAULT_CONFIG.commentCooldownSec);
    c.followEnabled = Boolean(c.followEnabled);
    c.followFeverBoost = clampNum(c.followFeverBoost, 0, 100, DEFAULT_CONFIG.followFeverBoost);
    c.remoteEnabled = Boolean(c.remoteEnabled);
    c.remoteKey = String(c.remoteKey || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
    c.remoteRelay = String(c.remoteRelay || DEFAULT_CONFIG.remoteRelay).trim().replace(/\/+$/, '') || DEFAULT_CONFIG.remoteRelay;
    c.lowPowerMode = Boolean(c.lowPowerMode);

    if (!Array.isArray(c.tiers) || c.tiers.length === 0) {
      c.tiers = clone(DEFAULT_TIERS);
    } else {
      c.tiers = c.tiers.map(function (t, idx) {
        var def = DEFAULT_TIERS[Math.min(idx, DEFAULT_TIERS.length - 1)];
        return {
          key: String(t.key || def.key),
          name: String(t.name || def.name).slice(0, 24),
          minCoins: clampNum(t.minCoins, 0, 1000000, def.minCoins),
          points: Math.round(clampNum(t.points, 1, 1000000, def.points)),
          feverCharge: clampNum(t.feverCharge, 0, 200, def.feverCharge),
          homing: clampNum(t.homing, 0, 1, def.homing),
          scale: clampNum(t.scale, 0.45, 1.8, def.scale),
          color: sanitizeHex(t.color, def.color)
        };
      });
    }

    return c;
  }

  function getThemePalette(cfg) {
    var themeId = cfg && THEMES[cfg.theme] ? cfg.theme : 'tropical';
    var base = clone(THEMES[themeId]);
    if (themeId === 'custom' && cfg && cfg.customColors) {
      base.bgTop = cfg.customColors.bgTop;
      base.bgMid = cfg.customColors.bgTop;
      base.bgBottom = cfg.customColors.bgBottom;
      base.accent = cfg.customColors.accent;
      base.basketPrimary = cfg.customColors.basketPrimary;
      base.basketSecondary = cfg.customColors.basketSecondary;
      base.basketRim = cfg.customColors.accent;
      base.hudBorder = hexToRgba(cfg.customColors.accent, 0.36);
      base.stageGlow = hexToRgba(cfg.customColors.accent, 0.24);
    }
    return base;
  }

  function hexToRgba(hex, alpha) {
    var clean = sanitizeHex(hex, '#fbbf24').slice(1);
    var r = parseInt(clean.slice(0, 2), 16);
    var g = parseInt(clean.slice(2, 4), 16);
    var b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function toBase64Url(str) {
    var b64;
    if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(str, 'utf8').toString('base64');
    } else {
      var bytes = new TextEncoder().encode(str);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
      }
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function fromBase64Url(b64u) {
    var b64 = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function encodeConfigToQuery(cfg) {
    var clean = normalizeConfig(cfg);
    return toBase64Url(JSON.stringify(clean));
  }

  function decodeConfigFromQueryParam(paramStr) {
    if (!paramStr) return null;
    try {
      var json = fromBase64Url(paramStr);
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  function decodeConfigFromUrl(searchStr) {
    var query = searchStr !== undefined
      ? searchStr
      : (global.location ? global.location.search : '');
    var params = new URLSearchParams(query || '');
    var patch = {};
    var flags = {
      controls: params.get('controls') === '1' || params.get('test') === '1',
      demo: params.get('demo') === '1',
      embedded: params.get('embedded') === '1',
      mute: params.get('mute') === '1',
      hasCfg: false
    };

    var rawCfg = params.get('cfg');
    if (rawCfg) {
      var decoded = decodeConfigFromQueryParam(rawCfg);
      if (decoded && typeof decoded === 'object') {
        patch = decoded;
        flags.hasCfg = true;
      }
    }

    if (params.get('ws')) patch.wsUrl = params.get('ws');
    if (params.get('theme') && THEMES[params.get('theme')]) patch.theme = params.get('theme');
    if (params.get('title')) patch.gameTitle = params.get('title');
    if (params.get('mute') === '1') patch.soundEnabled = false;
    if (params.get('remote')) {
      patch.remoteKey = params.get('remote');
      patch.remoteEnabled = true;
    }
    if (params.get('lowpower') === '1') patch.lowPowerMode = true;

    return { patch: patch, flags: flags };
  }

  function loadStoredConfig() {
    try {
      if (!global.localStorage) return clone(DEFAULT_CONFIG);
      var raw = global.localStorage.getItem(STORAGE_CONFIG_KEY);
      if (!raw) return clone(DEFAULT_CONFIG);
      return mergeConfig(DEFAULT_CONFIG, JSON.parse(raw));
    } catch (e) {
      return clone(DEFAULT_CONFIG);
    }
  }

  function saveStoredConfig(cfg) {
    var clean = normalizeConfig(cfg);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(clean));
      }
    } catch (e) {
      // Ignore storage quota / private mode issues
    }
    return clean;
  }

  function loadInitialConfig(searchStr) {
    var stored = loadStoredConfig();
    var urlInfo = decodeConfigFromUrl(searchStr);
    var merged = mergeConfig(stored, urlInfo.patch);
    return {
      config: merged,
      flags: urlInfo.flags
    };
  }

  function loadHallOfFame() {
    try {
      if (!global.localStorage) {
        return { defendingKing: null, bestRoundScore: 0, roundsCompleted: 0 };
      }
      var raw = global.localStorage.getItem(STORAGE_HOF_KEY);
      if (!raw) return { defendingKing: null, bestRoundScore: 0, roundsCompleted: 0 };
      var parsed = JSON.parse(raw);
      return {
        defendingKing: parsed.defendingKing || null,
        bestRoundScore: Number(parsed.bestRoundScore || 0),
        roundsCompleted: Number(parsed.roundsCompleted || 0)
      };
    } catch (e) {
      return { defendingKing: null, bestRoundScore: 0, roundsCompleted: 0 };
    }
  }

  function saveHallOfFame(hof) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_HOF_KEY, JSON.stringify(hof));
      }
    } catch (e) {
      // Ignore
    }
  }

  function createSyncChannel(onMessage) {
    var bc = null;
    try {
      if (typeof global.BroadcastChannel === 'function') {
        bc = new global.BroadcastChannel(SYNC_CHANNEL_NAME);
        if (typeof onMessage === 'function') {
          bc.onmessage = function (ev) {
            onMessage(ev.data);
          };
        }
      }
    } catch (e) {
      bc = null;
    }

    return {
      post: function (msg) {
        try {
          if (bc) bc.postMessage(msg);
        } catch (e) {
          // Ignore
        }
      },
      close: function () {
        try {
          if (bc) bc.close();
        } catch (e) {
          // Ignore
        }
      }
    };
  }

  function ensureRemoteKey(cfg) {
    if (!cfg) return '';
    if (cfg.remoteEnabled && !cfg.remoteKey) {
      if (BBC.Remote && typeof BBC.Remote.generateRoomKey === 'function') {
        cfg.remoteKey = BBC.Remote.generateRoomKey(20);
      } else {
        var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
        var key = '';
        if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
          var arr = new Uint8Array(20);
          global.crypto.getRandomValues(arr);
          for (var i = 0; i < 20; i++) key += chars[arr[i] % chars.length];
        } else {
          for (var j = 0; j < 20; j++) key += chars[Math.floor(Math.random() * chars.length)];
        }
        cfg.remoteKey = key;
      }
      saveStoredConfig(cfg);
    }
    return cfg.remoteKey;
  }

  function resolveTier(cfg, coins, giftName) {
    var tiers = (cfg && cfg.tiers) ? cfg.tiers : DEFAULT_TIERS;
    var numericCoins = Number(coins);
    if (!Number.isFinite(numericCoins)) numericCoins = 1;

    if (giftName && numericCoins <= 0) {
      var lower = String(giftName).toLowerCase();
      for (var n = 0; n < tiers.length; n++) {
        if (tiers[n].name && tiers[n].name.toLowerCase() === lower) {
          return tiers[n];
        }
      }
    }

    // Pick highest tier whose minCoins <= numericCoins
    var sorted = tiers.slice().sort(function (a, b) {
      return a.minCoins - b.minCoins;
    });
    var chosen = sorted[0];
    for (var i = 0; i < sorted.length; i++) {
      if (numericCoins >= sorted[i].minCoins) {
        chosen = sorted[i];
      }
    }
    return chosen;
  }

  BBC.Config = {
    THEMES: THEMES,
    DEFAULT_TIERS: DEFAULT_TIERS,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    clone: clone,
    mergeConfig: mergeConfig,
    normalizeConfig: normalizeConfig,
    getThemePalette: getThemePalette,
    hexToRgba: hexToRgba,
    encodeConfigToQuery: encodeConfigToQuery,
    decodeConfigFromQueryParam: decodeConfigFromQueryParam,
    decodeConfigFromUrl: decodeConfigFromUrl,
    loadStoredConfig: loadStoredConfig,
    saveStoredConfig: saveStoredConfig,
    loadInitialConfig: loadInitialConfig,
    loadHallOfFame: loadHallOfFame,
    saveHallOfFame: saveHallOfFame,
    createSyncChannel: createSyncChannel,
    ensureRemoteKey: ensureRemoteKey,
    resolveTier: resolveTier
  };
})(typeof window !== 'undefined' ? window : globalThis);
