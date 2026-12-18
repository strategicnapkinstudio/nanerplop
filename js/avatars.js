(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var MAX_CACHE = 200;
  var cache = new Map();

  var MONOGRAM_COLORS = [
    ['#f59e0b', '#b45309'],
    ['#38bdf8', '#1d4ed8'],
    ['#a855f7', '#6d28d9'],
    ['#ec4899', '#be185d'],
    ['#10b981', '#047857'],
    ['#f97316', '#c2410c'],
    ['#06b6d4', '#0e7490']
  ];

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function getMonogramPalette(userName) {
    var idx = hashString(String(userName || 'Viewer')) % MONOGRAM_COLORS.length;
    return MONOGRAM_COLORS[idx];
  }

  function getAvatar(url) {
    var key = typeof url === 'string' ? url.trim() : '';
    if (!key) return null;

    if (cache.has(key)) {
      var existing = cache.get(key);
      // Touch for LRU
      cache.delete(key);
      cache.set(key, existing);
      return existing;
    }

    if (cache.size >= MAX_CACHE) {
      var oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }

    var entry = { img: null, status: 'loading' };
    if (typeof Image !== 'undefined') {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        entry.status = 'ready';
      };
      img.onerror = function () {
        entry.status = 'error';
      };
      img.src = key;
      entry.img = img;
    } else {
      entry.status = 'error';
    }

    cache.set(key, entry);
    return entry;
  }

  function drawAvatar(ctx, url, userName, x, y, radius, borderColor) {
    var r = radius || 18;
    var entry = url ? getAvatar(url) : null;
    var ready = entry && entry.status === 'ready' && entry.img && entry.img.naturalWidth > 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.closePath();

    if (ready) {
      ctx.save();
      ctx.clip();
      try {
        ctx.drawImage(entry.img, x - r, y - r, r * 2, r * 2);
      } catch (e) {
        ready = false;
      }
      ctx.restore();
    }

    if (!ready) {
      var pal = getMonogramPalette(userName);
      var grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(1, pal[1]);
      ctx.fillStyle = grad;
      ctx.fill();

      var letter = String(userName || 'V').trim().charAt(0).toUpperCase() || 'V';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + Math.round(r * 1.05) + 'px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, x, y + 1);
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.strokeStyle = borderColor || '#fbbf24';
    ctx.stroke();
    ctx.restore();
  }

  BBC.Avatars = {
    getAvatar: getAvatar,
    drawAvatar: drawAvatar,
    getMonogramPalette: getMonogramPalette
  };
})(typeof window !== 'undefined' ? window : globalThis);
