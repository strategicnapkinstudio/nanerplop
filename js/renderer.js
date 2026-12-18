(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var STAGE_W = 1080;
  var STAGE_H = 1920;

  var TIER_PALETTES = {
    mini: {
      start: '#d9f99d',
      mid: '#a3e635',
      end: '#65a30d',
      edge: '#365314',
      shade: '#4d7c0f',
      sheen: 'rgba(255,255,255,0.58)',
      glow: 'rgba(163, 230, 53, 0.35)'
    },
    common: {
      start: '#fef08a',
      mid: '#facc15',
      end: '#ca8a04',
      edge: '#713f12',
      shade: '#a16207',
      sheen: 'rgba(255,255,255,0.65)',
      glow: 'rgba(250, 204, 21, 0.38)'
    },
    rare: {
      start: '#bae6fd',
      mid: '#38bdf8',
      end: '#1d4ed8',
      edge: '#1e3a8a',
      shade: '#1e40af',
      sheen: 'rgba(255,255,255,0.55)',
      glow: 'rgba(56, 189, 248, 0.45)'
    },
    epic: {
      start: '#fed7aa',
      mid: '#fb923c',
      end: '#dc2626',
      edge: '#7f1d1d',
      shade: '#991b1b',
      sheen: 'rgba(255,245,230,0.5)',
      glow: 'rgba(251, 146, 60, 0.55)'
    },
    legendary: {
      start: '#fde047',
      mid: '#f472b6',
      end: '#7c3aed',
      edge: '#4c1d95',
      shade: '#6d28d9',
      sheen: 'rgba(255,255,255,0.55)',
      glow: 'rgba(232, 121, 249, 0.72)'
    }
  };

  function createAmbientMotes(count) {
    var motes = [];
    for (var i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * STAGE_W,
        y: Math.random() * STAGE_H,
        r: 2 + Math.random() * 5,
        vy: -(12 + Math.random() * 26),
        vx: (Math.random() - 0.5) * 16,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.2 + Math.random() * 0.5
      });
    }
    return motes;
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var motes = createAmbientMotes(34);
    var lastDpr = 0;

    function syncBackingSize(lowPowerMode) {
      var dpr = lowPowerMode ? 1 : Math.min(2, global.devicePixelRatio || 1);
      var targetW = Math.round(STAGE_W * dpr);
      var targetH = Math.round(STAGE_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH || dpr !== lastDpr) {
        canvas.width = targetW;
        canvas.height = targetH;
        lastDpr = dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawBackdrop(state, palette, timeSec) {
      var bgGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      bgGrad.addColorStop(0, palette.bgTop);
      bgGrad.addColorStop(0.55, palette.bgMid || palette.bgTop);
      bgGrad.addColorStop(1, palette.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Center stage glow
      var glowColor = state.fever.active ? 'rgba(250, 204, 21, 0.34)' : palette.stageGlow;
      var rad = ctx.createRadialGradient(STAGE_W / 2, 760, 40, STAGE_W / 2, 760, 760);
      rad.addColorStop(0, glowColor);
      rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      if (palette.particleStyle === 'grid') {
        drawNeonGrid(timeSec, palette.accent);
      } else if (palette.particleStyle === 'fireflies') {
        drawTropicalSilhouettes(timeSec);
      } else {
        drawCasinoSpotlights(timeSec, palette.accent);
      }

      // Ambient drifting motes
      var moteStep = state.config.lowPowerMode ? 2 : 1;
      for (var i = 0; i < motes.length; i += moteStep) {
        var m = motes[i];
        var my = ((m.y + timeSec * m.vy) % STAGE_H + STAGE_H) % STAGE_H;
        var mx = ((m.x + Math.sin(timeSec * 0.9 + m.phase) * 28) % STAGE_W + STAGE_W) % STAGE_W;
        var pulse = 0.55 + 0.45 * Math.sin(timeSec * 2.2 + m.phase);
        ctx.save();
        ctx.globalAlpha = m.alpha * pulse;
        ctx.fillStyle = state.fever.active ? '#fde047' : palette.accent;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stage floor & rail ledge (above TikTok's bottom chat overlay)
      var railY = state.basket.y + 66;
      var floorGrad = ctx.createLinearGradient(0, railY, 0, STAGE_H);
      floorGrad.addColorStop(0, palette.floorTop);
      floorGrad.addColorStop(1, palette.floorBottom);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, railY, STAGE_W, STAGE_H - railY);

      // Glowing rail line
      ctx.save();
      ctx.strokeStyle = state.fever.active ? '#fde047' : palette.accent;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(44, railY + 2);
      ctx.lineTo(STAGE_W - 44, railY + 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawTropicalSilhouettes(timeSec) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 18, 16, 0.36)';
      var swayL = Math.sin(timeSec * 0.8) * 14;
      var swayR = Math.cos(timeSec * 0.75) * 14;

      // Left palm frond silhouette
      ctx.beginPath();
      ctx.moveTo(-20, 420);
      ctx.quadraticCurveTo(160 + swayL, 350, 290 + swayL, 470);
      ctx.quadraticCurveTo(130 + swayL, 430, -20, 510);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-20, 490);
      ctx.quadraticCurveTo(120 + swayL, 490, 210 + swayL, 610);
      ctx.quadraticCurveTo(95 + swayL, 545, -20, 565);
      ctx.closePath();
      ctx.fill();

      // Right palm frond silhouette
      ctx.beginPath();
      ctx.moveTo(STAGE_W + 20, 430);
      ctx.quadraticCurveTo(STAGE_W - 160 + swayR, 360, STAGE_W - 285 + swayR, 480);
      ctx.quadraticCurveTo(STAGE_W - 125 + swayR, 435, STAGE_W + 20, 515);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawNeonGrid(timeSec, accent) {
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.12;
      ctx.lineWidth = 2;

      var horizonY = 1280;
      var spacing = 90;
      var offset = (timeSec * 55) % spacing;

      for (var y = horizonY; y < STAGE_H; y += spacing * 0.65) {
        var yy = y + offset * 0.65;
        if (yy > STAGE_H) continue;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(STAGE_W, yy);
        ctx.stroke();
      }

      for (var i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(STAGE_W / 2 + i * 70, horizonY);
        ctx.lineTo(STAGE_W / 2 + i * 210, STAGE_H);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawCasinoSpotlights(timeSec, accent) {
      ctx.save();
      for (var i = 0; i < 2; i++) {
        var dir = i === 0 ? 1 : -1;
        var originX = i === 0 ? 160 : STAGE_W - 160;
        var sweep = Math.sin(timeSec * 0.65 + i * 1.4) * 210 * dir;
        var grad = ctx.createLinearGradient(originX, 0, STAGE_W / 2 + sweep, 1450);
        grad.addColorStop(0, BBC.Config.hexToRgba(accent, 0.14));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - 40, 0);
        ctx.lineTo(originX + 40, 0);
        ctx.lineTo(STAGE_W / 2 + sweep + 210, 1480);
        ctx.lineTo(STAGE_W / 2 + sweep - 210, 1480);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawDropReticle(state, palette, timeSec) {
      if (!state.config.showDropGuide) return;
      var x = state.dropX;
      var y = 328;
      var pulse = Math.max(0, state.dropPulse);
      var r = 34 + pulse * 14 + Math.sin(timeSec * 4) * 2;

      ctx.save();
      // Subtle vertical drop guide dashed line
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.12 + pulse * 0.18;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 16]);
      ctx.beginPath();
      ctx.moveTo(x, y + 38);
      ctx.lineTo(x, state.basket.y - 68);
      ctx.stroke();
      ctx.setLineDash([]);

      // Top drop funnel ring
      ctx.globalAlpha = 0.45 + pulse * 0.45;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 4);
      ctx.lineTo(x + 12, y - 4);
      ctx.lineTo(x, y + 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawBasketBack(basket, fever, palette, timeSec) {
      var w = basket.currentWidth;
      var h = basket.height;
      var scale = 1 + basket.pulse * 0.085;
      var scaleX = scale * (1 + basket.pulse * 0.05);
      var scaleY = scale * (1 - basket.pulse * 0.04);

      ctx.save();
      ctx.translate(basket.x, basket.y);
      ctx.rotate(basket.tilt);
      ctx.scale(scaleX, scaleY);

      if (fever.active) {
        var auraAlpha = 0.36 + 0.16 * Math.sin(timeSec * 10);
        var aura = ctx.createRadialGradient(0, -10, w * 0.2, 0, -10, w * 0.92);
        aura.addColorStop(0, 'rgba(253, 224, 71, ' + auraAlpha + ')');
        aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -10, w * 0.92, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shadow under basket
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.52, w * 0.44, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back interior bowl (drawn behind falling bananas)
      var topY = -h * 0.42;
      ctx.fillStyle = '#1b0f06';
      ctx.beginPath();
      ctx.ellipse(0, topY, w * 0.47, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back rim arch
      ctx.strokeStyle = fever.active ? '#fef08a' : palette.basketRim;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(0, topY, w * 0.47, 17, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    function drawBasketFront(basket, fever, palette) {
      var w = basket.currentWidth;
      var h = basket.height;
      var scale = 1 + basket.pulse * 0.085;
      var scaleX = scale * (1 + basket.pulse * 0.05);
      var scaleY = scale * (1 - basket.pulse * 0.04);

      var topY = -h * 0.42;
      var botY = h * 0.46;
      var topHalf = w * 0.5;
      var botHalf = w * 0.37;

      ctx.save();
      ctx.translate(basket.x, basket.y);
      ctx.rotate(basket.tilt);
      ctx.scale(scaleX, scaleY);

      // Front tapered basket body
      ctx.beginPath();
      ctx.moveTo(-topHalf, topY);
      ctx.quadraticCurveTo(-topHalf * 0.96, botY * 0.55, -botHalf, botY);
      ctx.quadraticCurveTo(0, botY + 18, botHalf, botY);
      ctx.quadraticCurveTo(topHalf * 0.96, botY * 0.55, topHalf, topY);
      ctx.ellipse(0, topY, topHalf, 15, 0, 0, Math.PI, false);
      ctx.closePath();

      var bodyGrad = ctx.createLinearGradient(0, topY, 0, botY + 14);
      bodyGrad.addColorStop(0, fever.active ? '#fbbf24' : palette.basketPrimary);
      bodyGrad.addColorStop(1, fever.active ? '#b45309' : palette.basketSecondary);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();

      // Woven horizontal slats
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.lineWidth = 4;
      for (var r = 1; r <= 3; r++) {
        var ry = topY + (botY - topY) * (r * 0.27);
        ctx.beginPath();
        ctx.moveTo(-topHalf - 10, ry);
        ctx.quadraticCurveTo(0, ry + 14, topHalf + 10, ry);
        ctx.stroke();
      }

      // Vertical weave ribs
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 5;
      for (var c = -2; c <= 2; c++) {
        var tx = c * (topHalf * 0.34);
        var bx = c * (botHalf * 0.34);
        ctx.beginPath();
        ctx.moveTo(tx, topY + 6);
        ctx.lineTo(bx, botY + 14);
        ctx.stroke();
      }

      // Gloss highlight on left side
      var sheen = ctx.createLinearGradient(-topHalf, 0, -topHalf * 0.2, 0);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-topHalf, topY, topHalf * 0.85, h + 20);

      ctx.restore();

      // Outer outline
      ctx.lineWidth = 5;
      ctx.strokeStyle = fever.active ? '#fef08a' : palette.basketEdge;
      ctx.stroke();

      // Front lip rim
      var rimGrad = ctx.createLinearGradient(-topHalf, topY, topHalf, topY + 16);
      rimGrad.addColorStop(0, fever.active ? '#fef08a' : palette.basketRim);
      rimGrad.addColorStop(0.5, '#ffffff');
      rimGrad.addColorStop(1, fever.active ? '#f59e0b' : palette.basketRim);

      ctx.beginPath();
      ctx.ellipse(0, topY, topHalf + 2, 16, 0, 0, Math.PI, false);
      ctx.lineWidth = 13;
      ctx.strokeStyle = fever.active ? '#78350f' : palette.basketEdge;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, topY, topHalf + 2, 16, 0, 0, Math.PI, false);
      ctx.lineWidth = 8;
      ctx.strokeStyle = rimGrad;
      ctx.stroke();

      // Subtle rim bumper indicators at exact collision corners
      ctx.fillStyle = fever.active ? '#fef08a' : palette.basketRim;
      ctx.beginPath();
      ctx.arc(-topHalf + 4, topY, 6, 0, Math.PI * 2);
      ctx.arc(topHalf - 4, topY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawBananaShape(tierKey, timeSec) {
      var pal = TIER_PALETTES[tierKey] || TIER_PALETTES.common;

      ctx.save();
      // Glow for rare/epic/legendary
      if (tierKey === 'epic' || tierKey === 'legendary' || tierKey === 'rare') {
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = tierKey === 'legendary' ? 28 : 18;
      }

      // Banana body gradient
      var grad = ctx.createLinearGradient(-56, -24, 56, 26);
      if (tierKey === 'legendary') {
        var shift = (timeSec * 0.4) % 1;
        grad.addColorStop(0, '#fde047');
        grad.addColorStop(Math.min(0.95, 0.28 + shift * 0.15), '#38bdf8');
        grad.addColorStop(0.65, '#f472b6');
        grad.addColorStop(1, '#7c3aed');
      } else {
        grad.addColorStop(0, pal.start);
        grad.addColorStop(0.55, pal.mid);
        grad.addColorStop(1, pal.end);
      }

      // Curved banana silhouette centered around (0,0), ~118x52
      ctx.beginPath();
      ctx.moveTo(-54, 18);
      ctx.bezierCurveTo(-40, -14, -10, -28, 32, -22);
      ctx.bezierCurveTo(47, -19, 58, -11, 64, -3);
      ctx.bezierCurveTo(54, 2, 46, 7, 40, 12);
      ctx.bezierCurveTo(18, 4, -8, 6, -34, 26);
      ctx.bezierCurveTo(-44, 34, -52, 30, -54, 18);
      ctx.closePath();

      ctx.fillStyle = grad;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.edge;
      ctx.stroke();

      // Top highlight sheen
      ctx.beginPath();
      ctx.moveTo(-38, 12);
      ctx.bezierCurveTo(-24, -10, 2, -19, 34, -14);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = pal.sheen;
      ctx.stroke();

      // Bottom shading stripe
      ctx.beginPath();
      ctx.moveTo(-28, 22);
      ctx.bezierCurveTo(-6, 8, 18, 8, 38, 12);
      ctx.lineWidth = 4;
      ctx.strokeStyle = pal.shade;
      ctx.globalAlpha = 0.45;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Stem tip (right)
      ctx.fillStyle = '#6a3f12';
      ctx.strokeStyle = '#3b2106';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(58, -8);
      ctx.lineTo(69, -12);
      ctx.lineTo(66, -1);
      ctx.lineTo(56, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bottom nub (left)
      ctx.beginPath();
      ctx.arc(-53, 24, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Crown on legendary banana
      if (tierKey === 'legendary') {
        ctx.save();
        ctx.translate(2, -26);
        ctx.rotate(-0.12);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.lineTo(-16, -8);
        ctx.lineTo(-6, 0);
        ctx.lineTo(0, -12);
        ctx.lineTo(6, 0);
        ctx.lineTo(16, -8);
        ctx.lineTo(14, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    function drawBananas(bananas, timeSec) {
      for (var i = 0; i < bananas.length; i++) {
        var b = bananas[i];
        var alpha = b.fadeAlpha !== undefined ? b.fadeAlpha : 1;
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Motion trail for Rare / Epic / Legendary
        if (b.trail && b.trail.length > 1) {
          var pal = TIER_PALETTES[b.tier.key] || TIER_PALETTES.common;
          for (var t = 0; t < b.trail.length; t++) {
            var pt = b.trail[t];
            var frac = (t + 1) / b.trail.length;
            ctx.save();
            ctx.globalAlpha = alpha * frac * 0.42;
            ctx.fillStyle = b.tier.key === 'legendary'
              ? 'hsl(' + ((timeSec * 360 + t * 35) % 360) + ', 95%, 65%)'
              : pal.mid;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, (10 + b.tier.scale * 10) * frac, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // Banana sprite
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.scale(b.tier.scale, b.tier.scale);
        drawBananaShape(b.tier.key, timeSec);
        ctx.restore();

        // Viewer avatar + username tag above banana (not shown if already fading out)
        if (b.state === 'falling' || b.state === 'caught') {
          var tagY = b.y - (34 * b.tier.scale + 26);
          var tagX = Math.max(96, Math.min(STAGE_W - 96, b.x));
          drawViewerBadge(b.user, b.avatar, tagX, tagY, b.tier.color);
        }

        ctx.restore();
      }
    }

    function drawViewerBadge(user, avatar, x, y, borderColor) {
      var label = String(user || 'Viewer');
      if (label.length > 13) label = label.slice(0, 12) + '…';

      ctx.save();
      ctx.font = '800 22px Arial, Helvetica, sans-serif';
      var textW = ctx.measureText(label).width;
      var avatarR = 17;
      var pillW = avatarR * 2 + textW + 24;
      var pillH = 38;
      var left = x - pillW / 2;
      var top = y - pillH / 2;

      // Pill background
      ctx.fillStyle = 'rgba(8, 13, 24, 0.78)';
      roundRectPath(ctx, left, top, pillW, pillH, 19);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderColor || '#fbbf24';
      ctx.stroke();

      // Avatar circle
      BBC.Avatars.drawAvatar(ctx, avatar, user, left + avatarR + 3, y, avatarR - 2, borderColor);

      // Name text
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, left + avatarR * 2 + 10, y + 1);
      ctx.restore();
    }

    function roundRectPath(c, x, y, w, h, r) {
      var radius = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + radius, y);
      c.lineTo(x + w - radius, y);
      c.quadraticCurveTo(x + w, y, x + w, y + radius);
      c.lineTo(x + w, y + h - radius);
      c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      c.lineTo(x + radius, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - radius);
      c.lineTo(x, y + radius);
      c.quadraticCurveTo(x, y, x + radius, y);
      c.closePath();
    }

    function drawRings(rings) {
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        var alpha = Math.max(0, 1 - r.age / r.life);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * alpha;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawParticles(particles) {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var alpha = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        } else if (p.shape === 'star') {
          ctx.beginPath();
          for (var s = 0; s < 5; s++) {
            var a1 = (s * Math.PI * 2) / 5 - Math.PI / 2;
            var a2 = a1 + Math.PI / 5;
            if (s === 0) ctx.moveTo(Math.cos(a1) * p.size, Math.sin(a1) * p.size);
            else ctx.lineTo(Math.cos(a1) * p.size, Math.sin(a1) * p.size);
            ctx.lineTo(Math.cos(a2) * p.size * 0.45, Math.sin(a2) * p.size * 0.45);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawPopups(popups) {
      for (var i = 0; i < popups.length; i++) {
        var pop = popups[i];
        var t = pop.age / pop.life;
        var alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
        var popScale = t < 0.14 ? 0.6 + (t / 0.14) * 0.55 : 1.0;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pop.x, pop.y);
        ctx.scale(popScale, popScale);
        ctx.font = '900 ' + (pop.fontSize || 42) + 'px Arial, Helvetica, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.82)';
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color || '#fde047';
        ctx.fillText(pop.text, 0, 0);

        if (pop.subtext) {
          ctx.font = '800 24px Arial, Helvetica, sans-serif';
          ctx.lineWidth = 5;
          ctx.strokeText(pop.subtext, 0, 34);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(pop.subtext, 0, 34);
        }
        ctx.restore();
      }
    }

    function drawBanners(banners) {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var t = b.age / b.life;
        var alpha = t < 0.12 ? t / 0.12 : t > 0.78 ? (1 - t) / 0.22 : 1;
        var slideY = 470 + i * 112 - (t < 0.12 ? (1 - t / 0.12) * 24 : 0);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = '900 34px Arial, Helvetica, sans-serif';
        var tw = ctx.measureText(b.title).width;
        var boxW = Math.min(STAGE_W - 90, Math.max(460, tw + 130));
        var boxH = b.subtitle ? 92 : 68;
        var left = (STAGE_W - boxW) / 2;
        var top = slideY - boxH / 2;

        ctx.fillStyle = 'rgba(8, 12, 24, 0.86)';
        roundRectPath(ctx, left, top, boxW, boxH, 24);
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = b.color || '#fbbf24';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = b.color || '#fde047';
        ctx.fillText(b.title, STAGE_W / 2, b.subtitle ? slideY - 14 : slideY);

        if (b.subtitle) {
          ctx.font = '700 22px Arial, Helvetica, sans-serif';
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(b.subtitle, STAGE_W / 2, slideY + 20);
        }
        ctx.restore();
      }
    }

    function render(state) {
      syncBackingSize(Boolean(state.config && state.config.lowPowerMode));
      var palette = BBC.Config.getThemePalette(state.config);
      var timeSec = state.elapsedSec;

      ctx.save();
      if (state.shake > 0.2) {
        var sx = (Math.random() - 0.5) * state.shake;
        var sy = (Math.random() - 0.5) * state.shake;
        ctx.translate(sx, sy);
      }

      drawBackdrop(state, palette, timeSec);
      drawDropReticle(state, palette, timeSec);

      // Z-Layer 1: Basket Back Rim & Interior
      drawBasketBack(state.basket, state.fever, palette, timeSec);

      // Z-Layer 2: Falling Bananas (behind front basket lip)
      drawBananas(state.bananas, timeSec);

      // Z-Layer 3: Expanding Catch Rings & Particles
      drawRings(state.rings);
      drawParticles(state.particles);

      // Z-Layer 4: Basket Front Wall & Front Rim Lip
      drawBasketFront(state.basket, state.fever, palette);

      // Z-Layer 5: Popups & Banners
      drawPopups(state.popups);
      drawBanners(state.banners);

      ctx.restore();
    }

    return {
      render: render,
      STAGE_W: STAGE_W,
      STAGE_H: STAGE_H
    };
  }

  BBC.Renderer = {
    createRenderer: createRenderer,
    STAGE_W: STAGE_W,
    STAGE_H: STAGE_H,
    TIER_PALETTES: TIER_PALETTES
  };
})(typeof window !== 'undefined' ? window : globalThis);
