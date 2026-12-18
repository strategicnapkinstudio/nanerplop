(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var RECONNECT_DELAYS = [2000, 4000, 8000, 10000];
  var STREAK_TTL_MS = 25000;

  function createConnector(callbacks) {
    var cb = callbacks || {};
    var ws = null;
    var wsUrl = 'ws://localhost:21213/';
    var shouldReconnect = false;
    var reconnectAttempt = 0;
    var reconnectTimer = null;
    var status = 'disconnected';
    var streakCache = new Map();

    function setStatus(nextStatus, detail) {
      status = nextStatus;
      if (typeof cb.onStatus === 'function') {
        cb.onStatus(nextStatus, detail || '');
      }
    }

    function pruneStreaks(now) {
      if (streakCache.size < 40) return;
      streakCache.forEach(function (val, key) {
        if (now - val.ts > STREAK_TTL_MS) {
          streakCache.delete(key);
        }
      });
    }

    function extractUser(data) {
      return String(
        data.uniqueId ||
        data.nickname ||
        data.userName ||
        data.user ||
        data.name ||
        'Viewer'
      ).trim() || 'Viewer';
    }

    function extractAvatar(data) {
      return String(
        data.profilePictureUrl ||
        data.avatarUrl ||
        data.avatar ||
        ''
      ).trim();
    }

    function processGift(data, now) {
      var user = extractUser(data);
      var avatar = extractAvatar(data);
      var giftName = String(data.giftName || data.gift || 'Gift').trim();
      var coins = Number(
        data.diamondCount !== undefined ? data.diamondCount :
        data.coins !== undefined ? data.coins :
        data.giftCoins !== undefined ? data.giftCoins : 1
      );
      if (!Number.isFinite(coins) || coins < 0) coins = 1;

      var repeatCount = Math.max(1, Math.floor(Number(data.repeatCount || 1)));
      var giftType = Number(data.giftType);
      var isStreakGift = giftType === 1;
      var giftId = data.giftId !== undefined ? String(data.giftId) : giftName;
      var userKey = String(data.userId || data.uniqueId || user);
      var streakKey = userKey + '::' + giftId;

      var deltaCount = repeatCount;

      if (isStreakGift) {
        var prev = streakCache.get(streakKey);
        if (prev && (now - prev.ts) <= STREAK_TTL_MS) {
          if (repeatCount > prev.count) {
            deltaCount = repeatCount - prev.count;
            prev.count = repeatCount;
            prev.ts = now;
          } else {
            deltaCount = 0;
            prev.ts = now;
          }
        } else {
          deltaCount = repeatCount;
          streakCache.set(streakKey, { count: repeatCount, ts: now });
        }

        if (data.repeatEnd) {
          streakCache.delete(streakKey);
        }
      }

      pruneStreaks(now);

      if (deltaCount <= 0) return;

      if (typeof cb.onGift === 'function') {
        cb.onGift({
          user: user,
          avatar: avatar,
          giftName: giftName,
          coins: coins,
          count: deltaCount,
          repeatCount: repeatCount
        });
      }
      if (typeof cb.onEventLog === 'function') {
        cb.onEventLog('gift', user + ' sent ' + deltaCount + 'x ' + giftName + ' (' + coins + 'c)');
      }
    }

    function handlePayload(rawMsg, nowOpt) {
      var now = nowOpt || Date.now();
      var payload = rawMsg;
      if (typeof rawMsg === 'string') {
        try {
          payload = JSON.parse(rawMsg);
        } catch (e) {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      var eventName = String(payload.event || payload.type || '').trim();
      var data = (payload.data && typeof payload.data === 'object') ? payload.data : payload;

      // Support generic flat gift objects for manual testing
      if (!eventName && (data.giftName || data.giftCoins !== undefined || data.diamondCount !== undefined)) {
        eventName = 'gift';
      }

      switch (eventName) {
        case 'gift':
          processGift(data, now);
          break;

        case 'like': {
          var likeUser = extractUser(data);
          var likeCount = Math.max(1, Math.floor(Number(data.likeCount || data.count || 1)));
          if (typeof cb.onLike === 'function') {
            cb.onLike({
              user: likeUser,
              avatar: extractAvatar(data),
              count: likeCount
            });
          }
          break;
        }

        case 'chat': {
          var chatUser = extractUser(data);
          var comment = String(data.comment || data.message || data.text || '').trim();
          if (comment && typeof cb.onChat === 'function') {
            cb.onChat({
              user: chatUser,
              avatar: extractAvatar(data),
              comment: comment
            });
          }
          break;
        }

        case 'follow':
          if (typeof cb.onFollow === 'function') {
            cb.onFollow({
              user: extractUser(data),
              avatar: extractAvatar(data)
            });
          }
          if (typeof cb.onEventLog === 'function') {
            cb.onEventLog('follow', extractUser(data) + ' followed!');
          }
          break;

        case 'social': {
          var displayType = String(data.displayType || data.label || '').toLowerCase();
          if (displayType.indexOf('follow') !== -1 && typeof cb.onFollow === 'function') {
            cb.onFollow({
              user: extractUser(data),
              avatar: extractAvatar(data)
            });
            if (typeof cb.onEventLog === 'function') {
              cb.onEventLog('follow', extractUser(data) + ' followed!');
            }
          }
          break;
        }

        case 'roomUser':
          if (typeof cb.onViewerCount === 'function' && data.viewerCount !== undefined) {
            cb.onViewerCount(Number(data.viewerCount) || 0);
          }
          break;

        default:
          break;
      }
    }

    function clearReconnect() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function scheduleReconnect() {
      if (!shouldReconnect) return;
      clearReconnect();
      var delay = RECONNECT_DELAYS[Math.min(reconnectAttempt, RECONNECT_DELAYS.length - 1)];
      reconnectAttempt += 1;
      setStatus('reconnecting', 'Retry in ' + Math.round(delay / 1000) + 's');
      reconnectTimer = setTimeout(function () {
        openSocket();
      }, delay);
    }

    function openSocket() {
      clearReconnect();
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

      if (typeof global.WebSocket !== 'function') {
        setStatus('error', 'WebSocket unsupported');
        return;
      }

      setStatus('connecting', wsUrl);
      try {
        ws = new global.WebSocket(wsUrl);
      } catch (e) {
        setStatus('error', 'Invalid WebSocket URL');
        scheduleReconnect();
        return;
      }

      ws.onopen = function () {
        reconnectAttempt = 0;
        setStatus('connected', wsUrl);
        if (typeof cb.onEventLog === 'function') {
          cb.onEventLog('system', 'Connected to TikFinity (' + wsUrl + ')');
        }
      };

      ws.onmessage = function (ev) {
        handlePayload(ev.data, Date.now());
      };

      ws.onerror = function () {
        if (status !== 'disconnected') {
          setStatus('error', 'TikFinity not reachable');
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

    function connect(nextUrl) {
      if (nextUrl) wsUrl = String(nextUrl).trim();
      shouldReconnect = true;
      reconnectAttempt = 0;
      openSocket();
    }

    function disconnect() {
      shouldReconnect = false;
      clearReconnect();
      if (ws) {
        try {
          ws.close();
        } catch (e) {
          // Ignore
        }
        ws = null;
      }
      setStatus('disconnected', '');
    }

    function getStatus() {
      return status;
    }

    return {
      connect: connect,
      disconnect: disconnect,
      getStatus: getStatus,
      handlePayload: handlePayload,
      clearStreaks: function () {
        streakCache.clear();
      }
    };
  }

  BBC.TikFinity = {
    createConnector: createConnector
  };
})(typeof window !== 'undefined' ? window : globalThis);
