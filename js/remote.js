(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var DEFAULT_RELAY = 'https://ntfy.sh';
  var RECONNECT_DELAYS = [2000, 4000, 8000, 15000];
  var MAX_AGE_MS = 45000;
  var ALPHANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  function generateRoomKey(len) {
    var length = Math.max(12, Math.min(48, Number(len) || 20));
    var out = '';
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      var arr = new Uint8Array(length);
      global.crypto.getRandomValues(arr);
      for (var i = 0; i < length; i++) {
        out += ALPHANUM[arr[i] % ALPHANUM.length];
      }
      return out;
    }
    for (var j = 0; j < length; j++) {
      out += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)];
    }
    return out;
  }

  function sanitizeRoomKey(roomKey) {
    return String(roomKey || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
  }

  function buildTopic(roomKey) {
    var clean = sanitizeRoomKey(roomKey);
    if (clean.length < 8) return '';
    return 'bbc-live-' + clean;
  }

  function normalizeRelayUrl(url) {
    var raw = String(url || DEFAULT_RELAY).trim().replace(/\/+$/, '');
    if (!raw) raw = DEFAULT_RELAY;
    if (!/^https?:\/\//i.test(raw)) {
      raw = 'https://' + raw;
    }
    var wsBase = raw.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return {
      httpBase: raw,
      wsBase: wsBase
    };
  }

  function createSenderId() {
    return 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function createRemoteClient(options) {
    var opts = options || {};
    var role = String(opts.role || 'client');
    var onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : function () {};
    var onMessage = typeof opts.onMessage === 'function' ? opts.onMessage : function () {};

    var senderId = createSenderId();
    var ws = null;
    var relay = normalizeRelayUrl(DEFAULT_RELAY);
    var activeKey = '';
    var activeTopic = '';
    var shouldReconnect = false;
    var reconnectAttempt = 0;
    var reconnectTimer = null;
    var configDebounceTimer = null;
    var status = 'disconnected';

    function setStatus(next, detail) {
      status = next;
      onStatus(next, detail || '');
    }

    function clearReconnect() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function handleRawFrame(rawData) {
      var frame;
      try {
        frame = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
      } catch (e) {
        return false;
      }
      if (!frame || typeof frame !== 'object') return false;

      if (frame.event === 'open') {
        reconnectAttempt = 0;
        setStatus('connected', activeTopic);
        return true;
      }

      if (frame.event === 'keepalive') {
        return true;
      }

      if (frame.event !== 'message' || typeof frame.message !== 'string') {
        return false;
      }

      var payload;
      try {
        payload = JSON.parse(frame.message);
      } catch (e) {
        return false;
      }

      if (!payload || typeof payload !== 'object') return false;
      if (payload.senderId && payload.senderId === senderId) return false;
      if (typeof payload.ts === 'number' && Math.abs(Date.now() - payload.ts) > MAX_AGE_MS) {
        return false;
      }

      onMessage(payload);
      return true;
    }

    function scheduleReconnect() {
      if (!shouldReconnect || !activeTopic) return;
      clearReconnect();
      var delay = RECONNECT_DELAYS[Math.min(reconnectAttempt, RECONNECT_DELAYS.length - 1)];
      reconnectAttempt += 1;
      setStatus('reconnecting', 'Retry in ' + Math.round(delay / 1000) + 's');
      reconnectTimer = setTimeout(function () {
        openSocket();
      }, delay);
    }

    function closeSocketOnly() {
      if (ws) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch (e) {
          // Ignore
        }
        ws = null;
      }
    }

    function openSocket() {
      clearReconnect();
      closeSocketOnly();

      if (!activeTopic) {
        setStatus('disconnected', 'Key too short');
        return;
      }

      if (typeof global.WebSocket !== 'function') {
        setStatus('error', 'WebSocket unsupported');
        return;
      }

      var wsUrl = relay.wsBase + '/' + encodeURIComponent(activeTopic) + '/ws';
      setStatus('connecting', activeTopic);

      try {
        ws = new global.WebSocket(wsUrl);
      } catch (e) {
        setStatus('error', 'Invalid relay URL');
        scheduleReconnect();
        return;
      }

      ws.onopen = function () {
        reconnectAttempt = 0;
        setStatus('connected', activeTopic);
      };

      ws.onmessage = function (ev) {
        handleRawFrame(ev.data);
      };

      ws.onerror = function () {
        if (status !== 'disconnected') {
          setStatus('error', 'Relay connection error');
        }
      };

      ws.onclose = function () {
        ws = null;
        if (shouldReconnect) {
          scheduleReconnect();
        } else {
          setStatus('disconnected', '');
        }
      };
    }

    function connect(relayUrl, roomKey) {
      relay = normalizeRelayUrl(relayUrl);
      activeKey = sanitizeRoomKey(roomKey);
      activeTopic = buildTopic(activeKey);
      if (!activeTopic) {
        shouldReconnect = false;
        closeSocketOnly();
        clearReconnect();
        setStatus('disconnected', 'Need 8+ char room key');
        return false;
      }
      shouldReconnect = true;
      reconnectAttempt = 0;
      openSocket();
      return true;
    }

    function disconnect() {
      shouldReconnect = false;
      clearReconnect();
      clearTimeout(configDebounceTimer);
      closeSocketOnly();
      setStatus('disconnected', '');
    }

    function send(payload) {
      if (!activeTopic || typeof global.fetch !== 'function') {
        return Promise.resolve(false);
      }

      var bodyObj = Object.assign({}, payload || {}, {
        senderId: senderId,
        role: role,
        ts: Date.now()
      });

      var postUrl = relay.httpBase + '/' + encodeURIComponent(activeTopic);
      return global.fetch(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(bodyObj)
      }).then(function (res) {
        if (res && res.status === 429) {
          setStatus('rate_limited', 'Slow down briefly (429)');
          return false;
        }
        return Boolean(res && res.ok);
      }).catch(function () {
        return false;
      });
    }

    function sendConfigDebounced(config, reconnectWs, delayMs) {
      clearTimeout(configDebounceTimer);
      var wait = typeof delayMs === 'number' ? delayMs : 350;
      configDebounceTimer = setTimeout(function () {
        send({
          type: 'config',
          config: config,
          reconnectWs: Boolean(reconnectWs)
        });
      }, wait);
    }

    return {
      connect: connect,
      disconnect: disconnect,
      send: send,
      sendConfigDebounced: sendConfigDebounced,
      handleRawFrame: handleRawFrame,
      getSenderId: function () { return senderId; },
      getTopic: function () { return activeTopic; },
      getStatus: function () { return status; }
    };
  }

  BBC.Remote = {
    DEFAULT_RELAY: DEFAULT_RELAY,
    generateRoomKey: generateRoomKey,
    sanitizeRoomKey: sanitizeRoomKey,
    buildTopic: buildTopic,
    normalizeRelayUrl: normalizeRelayUrl,
    createRemoteClient: createRemoteClient
  };
})(typeof window !== 'undefined' ? window : globalThis);
