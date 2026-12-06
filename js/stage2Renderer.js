// Stage 2 Renderer: Polandball Train 8 (8番のりば - 地下鉄車内)
// Renders the entire 5400px subway car interior + all Stage 2 specific anomalies
window.Stage2Renderer = (() => {
  const WORLD_W = 5400;
  const VIEW_W = 960;
  const VIEW_H = 540;
  const FLOOR_Y = 432;
  const CEIL_Y = 78;

  // Layout coordinates along the 5400px long subway car
  const WIN_XS = [520, 960, 1480, 1920, 2440, 2880, 3400, 3840, 4360, 4800];
  const DOOR_XS = [1180, 2140, 3100, 4060];
  const SEAT_XS = [740, 1700, 2660, 3620, 4580];
  const AD_XS = [860, 1780, 2700, 3620, 4540];
  const LIGHT_XS = [460, 960, 1460, 1960, 2460, 2960, 3460, 3960, 4460, 4960];
  const SOS_XS = [1080, 3960];
  const PRIO_XS = [610, 4450];

  const PASSENGERS = [
    { id: 'japan', prop: 'book' },
    { id: 'uk', prop: 'tea' },
    { id: 'france', prop: 'sleep' },
    { id: 'usa', prop: 'phone' },
    { id: 'italy', prop: 'pizza' }
  ];

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTrainBase(ctx, camX, aId, state) {
    // Ceiling curved interior
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, VIEW_W, CEIL_Y);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, CEIL_Y - 6, VIEW_W, 6);

    // Warm ivory train interior wall
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, CEIL_Y, VIEW_W, FLOOR_Y - CEIL_Y);

    // Subtle vertical panel seams
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    const seamW = 240;
    const sx0 = -(camX % seamW);
    ctx.beginPath();
    for (let x = sx0; x < VIEW_W; x += seamW) {
      ctx.moveTo(x, CEIL_Y);
      ctx.lineTo(x, FLOOR_Y);
    }
    ctx.stroke();

    // Accent metallic stripe below windows
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 290, VIEW_W, 12);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, FLOOR_Y - 10, VIEW_W, 10);

    // Floor
    if (aId === 's2_floor_carpet') {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, FLOOR_Y + 8, VIEW_W, 5);
      ctx.fillRect(0, VIEW_H - 14, VIEW_W, 5);
    } else if (aId === 's2_floor_ice') {
      const g = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
      g.addColorStop(0, '#bae6fd');
      g.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = g;
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
    } else {
      const g = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
      g.addColorStop(0, '#cbd5e1');
      g.addColorStop(1, '#94a3b8');
      ctx.fillStyle = g;
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
    }

    // Yellow/blue safety line along train aisle
    const lineY = FLOOR_Y + 34;
    const lineH = 22;
    const isBlue = aId === 's2_floor_line_blue';
    ctx.fillStyle = isBlue ? '#3b82f6' : '#facc15';
    ctx.fillRect(0, lineY, VIEW_W, lineH);
    ctx.strokeStyle = isBlue ? '#1d4ed8' : '#ca8a04';
    ctx.lineWidth = 2;
    ctx.strokeRect(-2, lineY, VIEW_W + 4, lineH);

    if (aId === 's2_floor_eyes') {
      const segW = 54;
      const ex0 = -(camX % segW);
      for (let x = ex0; x < VIEW_W; x += segW) {
        const cx = x + segW * 0.5;
        const cy = lineY + lineH * 0.5;
        for (const side of [-8, 8]) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx + side, cy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(cx + side, cy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Puddle anomaly
    if (aId === 's2_floor_puddle') {
      const px = 2250 - camX;
      if (px > -180 && px < VIEW_W + 180) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.52)';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(px, FLOOR_Y + 24, 125, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function drawWindows(ctx, camX, aId, state) {
    const t = state.time;
    const scrollDir = aId === 's2_win_reverse' ? -1 : 1;
    const scrollSpd = aId === 's2_win_stopped' ? 0 : (aId === 's2_win_station_pass' ? 950 : 380);
    const tunnelOffset = (t * scrollSpd * scrollDir) % 320;

    WIN_XS.forEach((wxW, idx) => {
      if (aId === 's2_win_missing' && idx === 3) return;
      const wx = wxW - camX;
      const ww = 210, wh = 128;
      const wy = 148;
      if (wx + ww < -20 || wx - 20 > VIEW_W) return;

      ctx.save();
      // Window frame & clip shape (normal rounded rect OR heart!)
      if (aId === 's2_win_hearts') {
        const cx = wx + ww / 2, cy = wy + wh / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 54);
        ctx.bezierCurveTo(cx - 88, cy + 12, cx - 84, cy - 60, cx, cy - 18);
        ctx.bezierCurveTo(cx + 84, cy - 60, cx + 88, cy + 12, cx, cy + 54);
        ctx.closePath();
      } else {
        roundRect(ctx, wx, wy, ww, wh, 14);
      }

      // Outer border
      ctx.save();
      ctx.clip();

      // Background outside window
      if (aId === 's2_win_one_black' && idx === 4) {
        ctx.fillStyle = '#020617';
        ctx.fillRect(wx, wy, ww, wh);
      } else if (aId === 's2_win_sky' || aId === 's2_win_rainbow') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(wx, wy, ww, wh);
        // Fluffy clouds
        ctx.fillStyle = '#ffffff';
        const cx = wx + ((ww - (t * 80) % (ww + 120)) + ww + 120) % (ww + 120) - 40;
        ctx.beginPath();
        ctx.arc(cx, wy + 46, 18, 0, Math.PI * 2);
        ctx.arc(cx + 22, wy + 40, 22, 0, Math.PI * 2);
        ctx.arc(cx + 42, wy + 46, 16, 0, Math.PI * 2);
        ctx.fill();
        if (aId === 's2_win_rainbow') {
          const rColors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];
          rColors.forEach((col, ri) => {
            ctx.strokeStyle = col;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(wx + ww / 2, wy + wh + 10, 95 - ri * 6, Math.PI, 0);
            ctx.stroke();
          });
        }
      } else if (aId === 's2_win_space' || aId === 's2_win_meteors') {
        ctx.fillStyle = '#020617';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#fef08a';
        for (let s = 0; s < 14; s++) {
          const sx = wx + ((s * 43 + idx * 17) % ww);
          const sy = wy + ((s * 29 + idx * 13) % wh);
          ctx.fillRect(sx, sy, 2.5, 2.5);
        }
        if (aId === 's2_win_space') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(wx + 145, wy + 52, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(wx + 145, wy + 52, 36, 9, -0.3, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // Shooting stars!
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          for (let m = 0; m < 3; m++) {
            const mx = wx + ((ww - ((t * 240 + m * 80) % (ww + 80))) );
            const my = wy + 22 + m * 34;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + 28, my - 10);
            ctx.stroke();
          }
        }
      } else if (aId === 's2_win_ocean') {
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(wx, wy, ww, wh);
        // Cute orange fish swimming
        for (let f = 0; f < 3; f++) {
          const fx = wx + ((ww - ((t * 90 + f * 75) % (ww + 60))) );
          const fy = wy + 34 + f * 32 + Math.sin(t * 4 + f) * 5;
          ctx.fillStyle = f === 1 ? '#facc15' : '#fb923c';
          ctx.beginPath();
          ctx.ellipse(fx, fy, 12, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(fx + 10, fy);
          ctx.lineTo(fx + 20, fy - 7);
          ctx.lineTo(fx + 20, fy + 7);
          ctx.closePath();
          ctx.fill();
        }
      } else if (aId === 's2_win_sunset') {
        const sg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        sg.addColorStop(0, '#f97316');
        sg.addColorStop(0.6, '#fb7185');
        sg.addColorStop(1, '#fde047');
        ctx.fillStyle = sg;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(wx + 110, wy + 84, 24, 0, Math.PI * 2);
        ctx.fill();
      } else if (aId === 's2_win_station_pass') {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(wx, wy + wh - 24, ww, 24);
        // Fast pillars rushing by
        ctx.fillStyle = '#475569';
        for (let p = -1; p < 3; p++) {
          const px = wx + p * 140 - ((tunnelOffset) % 140);
          ctx.fillRect(px, wy, 20, wh);
        }
      } else {
        // Normal dark subway tunnel rushing past!
        ctx.fillStyle = aId === 's2_win_red_tunnel' ? '#450a0a' : '#0f172a';
        ctx.fillRect(wx, wy, ww, wh);
        // Tunnel wall cables
        ctx.strokeStyle = aId === 's2_win_red_tunnel' ? '#991b1b' : '#1e293b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(wx, wy + 44); ctx.lineTo(wx + ww, wy + 44);
        ctx.moveTo(wx, wy + 86); ctx.lineTo(wx + ww, wy + 86);
        ctx.stroke();

        // Moving tunnel pillars & occasional dim tunnel lights
        for (let p = -1; p < 3; p++) {
          const px = wx + p * 160 - ((tunnelOffset + 320) % 160);
          ctx.fillStyle = aId === 's2_win_red_tunnel' ? '#7f1d1d' : '#1e293b';
          ctx.fillRect(px, wy, 18, wh);
          ctx.fillStyle = aId === 's2_win_red_tunnel' ? 'rgba(239,68,68,0.6)' : 'rgba(254, 249, 195, 0.35)';
          ctx.fillRect(px + 60, wy + 22, 34, 6);
        }
      }

      // Window extra overlay anomalies
      if (aId === 's2_win_snow') {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 18; i++) {
          const sx = wx + ((i * 23 - t * 140) % ww + ww) % ww;
          const sy = wy + ((i * 19 + t * 90) % wh);
          ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (aId === 's2_win_sakura') {
        ctx.fillStyle = '#f9a8d4';
        for (let i = 0; i < 16; i++) {
          const sx = wx + ((i * 29 - t * 120) % ww + ww) % ww;
          const sy = wy + ((i * 21 + t * 70) % wh);
          ctx.beginPath(); ctx.ellipse(sx, sy, 5, 3, t + i, 0, Math.PI * 2); ctx.fill();
        }
      } else if (aId === 's2_win_fireworks') {
        const fColors = ['#facc15', '#f43f5e', '#38bdf8', '#4ade80'];
        const fc = fColors[(idx + Math.floor(t * 2)) % fColors.length];
        const rad = ((t * 45 + idx * 17) % 40) + 6;
        ctx.strokeStyle = fc;
        ctx.lineWidth = 2.5;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(wx + 105 + Math.cos(ang) * (rad * 0.4), wy + 58 + Math.sin(ang) * (rad * 0.4));
          ctx.lineTo(wx + 105 + Math.cos(ang) * rad, wy + 58 + Math.sin(ang) * rad);
          ctx.stroke();
        }
      } else if (aId === 's2_win_giant_ball' && idx % 2 === 0) {
        window.PBRenderer.drawBall(ctx, wx + 105, wy + 86, 46, 'poland', { mood: 'happy', lookX: 0.2, time: t, moving: true });
      } else if (aId === 's2_win_eyes') {
        for (const ox of [60, 145]) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(wx + ox - 8, wy + 64, 5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(wx + ox + 8, wy + 64, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (aId === 's2_win_ufo' && idx % 2 === 1) {
        const ux = wx + 105 + Math.sin(t * 3 + idx) * 45;
        window.PBRenderer.drawBall(ctx, ux, wy + 54, 16, 'alien_ball', { mood: 'happy', time: t });
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath(); ctx.ellipse(ux, wy + 66, 32, 9, 0, 0, Math.PI * 2); ctx.fill();
      } else if (aId === 's2_win_reich_peek' && idx === 4) {
        ctx.fillStyle = '#111827'; ctx.fillRect(wx + 70, wy + 22, 70, 36);
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(wx + 70, wy + 58, 70, 36);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(wx + 70, wy + 94, 70, 36);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(wx + 86, wy + 34, 8, 8); ctx.fillRect(wx + 116, wy + 34, 8, 8);
      } else if (aId === 's2_win_dino' && idx % 3 === 1) {
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(wx + 110, wy + 118, 34, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(wx + 86, wy + 46, 18, 60);
        ctx.beginPath(); ctx.ellipse(wx + 86, wy + 46, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(wx + 80, wy + 44, 4, 0, Math.PI * 2); ctx.fill();
      } else if (aId === 's2_win_hussar' && idx % 2 === 0) {
        window.PBRenderer.drawBall(ctx, wx + 105, wy + 68, 28, 'boss_hussar', { mood: 'happy', lookX: -0.2, time: t, moving: true });
      } else if (aId === 's2_win_stamps') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath(); ctx.arc(wx + 66, wy + 70, 24, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(wx + 148, wy + 58, 19, 0, Math.PI * 2); ctx.fill();
      } else if (aId === 's2_win_cracked') {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wx + 100, wy + 60); ctx.lineTo(wx + 30, wy + 18);
        ctx.moveTo(wx + 100, wy + 60); ctx.lineTo(wx + 185, wy + 34);
        ctx.moveTo(wx + 100, wy + 60); ctx.lineTo(wx + 140, wy + 122);
        ctx.moveTo(wx + 100, wy + 60); ctx.lineTo(wx + 45, wy + 116);
        ctx.stroke();
      }

      // Glass reflection shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.beginPath();
      ctx.moveTo(wx + 16, wy); ctx.lineTo(wx + 56, wy);
      ctx.lineTo(wx + 10, wy + wh); ctx.lineTo(wx - 20, wy + wh);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      // Stroke frame
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawDoorsAndLED(ctx, camX, aId, state) {
    const doorList = aId === 's2_door_many'
      ? [640, 1180, 1660, 2140, 2620, 3100, 3580, 4060]
      : DOOR_XS;

    doorList.forEach((dxW, idx) => {
      const dx = dxW - camX;
      if (dx + 160 < 0 || dx - 40 > VIEW_W) return;
      const dw = 132, dh = 266;
      const dy = FLOOR_Y - dh;

      let shakeX = 0;
      if (aId === 's2_door_knock' && idx === 1) {
        shakeX = Math.sin(state.time * 65) * state.anomalyState.knockShake;
      }

      ctx.save();
      ctx.translate(dx + shakeX, dy);

      // Door frame
      ctx.fillStyle = '#475569';
      ctx.fillRect(-5, -5, dw + 10, dh + 5);

      const isOpen = (aId === 's2_door_open' && idx === 1);
      if (isOpen) {
        // Dark speeding tunnel visible through open doors!
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, dw, dh);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        for (let w = 0; w < 4; w++) {
          const wy = 40 + w * 55;
          ctx.beginPath();
          ctx.moveTo(10, wy);
          ctx.lineTo(dw - 10, wy);
          ctx.stroke();
        }
      } else {
        const isRed = (aId === 's2_door_red' && idx === 1);
        const leafColor = isRed ? '#dc2626' : '#cbd5e1';
        // Left & Right sliding doors
        ctx.fillStyle = leafColor;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.5;
        ctx.fillRect(0, 0, dw / 2 - 1, dh);
        ctx.strokeRect(0, 0, dw / 2 - 1, dh);
        ctx.fillRect(dw / 2 + 1, 0, dw / 2 - 1, dh);
        ctx.strokeRect(dw / 2 + 1, 0, dw / 2 - 1, dh);

        // Door windows
        for (const lx of [10, dw / 2 + 10]) {
          ctx.fillStyle = '#0f172a';
          roundRect(ctx, lx, 22, dw / 2 - 20, 96, 8);
          ctx.fill();
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // Peeking Finlandball through door glass!
        if (aId === 's2_door_peek' && idx === 1) {
          ctx.save();
          roundRect(ctx, 10, 22, dw / 2 - 20, 96, 8);
          ctx.clip();
          window.PBRenderer.drawBall(ctx, 34, 82, 22, 'finland', { mood: 'normal', time: state.time });
          ctx.restore();
        }
      }

      if (aId === 's2_door_knock' && idx === 1 && state.anomalyState.knockShake > 1) {
        ctx.fillStyle = '#ef4444';
        ctx.font = '900 18px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ドンドン！', dw / 2, -52);
      }

      // LED Display Board above door!
      const ledY = -44;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -18, ledY, dw + 36, 32, 6);
      ctx.fill();
      ctx.stroke();

      if (aId !== 's2_led_off') {
        const blinkRed = aId === 's2_led_red' && Math.floor(state.time * 6) % 2 === 0;
        ctx.fillStyle = (aId === 's2_led_turnback' || aId === 's2_led_red')
          ? (blinkRed ? '#fca5a5' : '#ef4444')
          : '#4ade80';
        ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        let txt = `次は ${state.exitNum}番のりば`;
        if (aId === 's2_led_888') txt = '次は 888番のりば';
        else if (aId === 's2_led_turnback') txt = 'ひきかえせ！';
        ctx.fillText(txt, dw / 2, ledY + 21);
      }

      ctx.restore();
    });
  }

  function drawSeatsAndPassengers(ctx, camX, aId, state) {
    SEAT_XS.forEach((sxW, idx) => {
      if (aId === 's2_seat_missing' && idx === 2) return;
      const sw = 186, sh = 74;
      const sx = sxW - sw / 2 - camX;
      if (sx + sw < -30 || sx - 30 > VIEW_W) return;
      const sy = FLOOR_Y - sh;

      // Seat cushion color
      let seatCol = '#2563eb';
      let backCol = '#1d4ed8';
      if (aId === 's2_seat_red') { seatCol = '#dc2626'; backCol = '#b91c1c'; }
      else if (aId === 's2_seat_gold') { seatCol = '#eab308'; backCol = '#ca8a04'; }

      ctx.save();
      ctx.translate(sx + sw / 2, sy + sh / 2);
      if (aId === 's2_seat_upside' && idx === 2) ctx.scale(1, -1);
      ctx.translate(-sw / 2, -sh / 2);

      // Base frame
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(8, sh - 22, sw - 16, 22);
      // Backrest
      ctx.fillStyle = backCol;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      roundRect(ctx, 0, 0, sw, 36, 6);
      ctx.fill();
      ctx.stroke();
      // Seat cushion
      ctx.fillStyle = seatCol;
      roundRect(ctx, -4, 34, sw + 8, 22, 6);
      ctx.fill();
      ctx.stroke();
      // Side armrests
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-4, 10, 8, sh - 10);
      ctx.fillRect(sw - 4, 10, 8, sh - 10);
      ctx.restore();

      // Passenger sitting on this seat!
      if (aId === 's2_pass_none') return;

      const pInfo = PASSENGERS[idx];
      let ballId = pInfo.id;
      let mood = 'normal';
      let r = 24;
      let extraY = 0;

      if (aId === 's2_pass_all_poland') ballId = 'poland';
      else if (aId === 's2_pass_ussr' && idx === 2) { ballId = 'boss_ussr'; r = 34; }
      else if (aId === 's2_pass_israel' && idx === 2) { ballId = 'israel_cube'; }
      else if (aId === 's2_pass_mummy' && idx === 2) { ballId = 'egypt_mummy'; }

      if (aId === 's2_pass_giant') r = 42;
      else if (aId === 's2_pass_tiny') r = 12;

      if (aId === 's2_pass_all_sleep' || (pInfo.prop === 'sleep' && aId !== 's2_pass_fr_jump')) {
        mood = 'happy';
      }
      if (aId === 's2_pass_fr_jump' && idx === 2) {
        mood = 'happy';
        extraY = -Math.abs(Math.sin(state.time * 8)) * 52;
      }
      if (aId === 's2_pass_it_nopizza' && idx === 4) mood = 'hurt';
      if (aId === 's2_pass_it_angry' && idx === 4) mood = 'angry';

      const lookX = aId === 's2_pass_stare'
        ? Math.max(-0.22, Math.min(0.22, (state.player.x - sxW) * 0.0012))
        : 0;

      const px = sx + sw / 2;
      const py = sy + 20 + extraY;

      ctx.save();
      if (aId === 's2_pass_upside') {
        ctx.translate(px, py);
        ctx.scale(1, -1);
        window.PBRenderer.drawBall(ctx, 0, 0, r, ballId, { mood, lookX, time: state.time, ghost: aId === 's2_pass_ghost' });
        ctx.restore();
      } else {
        window.PBRenderer.drawBall(ctx, px, py, r, ballId, { mood, lookX, time: state.time, ghost: aId === 's2_pass_ghost' });
      }

      // Passenger handheld props
      if (aId === 's2_pass_all_sleep' || (pInfo.prop === 'sleep' && aId !== 's2_pass_fr_jump')) {
        ctx.fillStyle = '#475569';
        ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Zzz', px + 18, py - 24 - Math.sin(state.time * 3) * 4);
      } else if (idx === 0 && ballId === 'japan') {
        // Japan's book (blue normal, red anomaly!)
        ctx.fillStyle = aId === 's2_pass_jp_redbook' ? '#dc2626' : '#2563eb';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        roundRect(ctx, px - 14, py + 8, 28, 18, 3);
        ctx.fill();
        ctx.stroke();
      } else if (idx === 1 && ballId === 'uk') {
        if (aId === 's2_pass_uk_ramen') {
          // Ramen bowl!
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(px + 22, py + 12, 14, 0, Math.PI); ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.fillRect(px + 10, py + 8, 24, 5);
        } else {
          // Tea cup
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2;
          roundRect(ctx, px + 18, py + 6, 14, 14, 3);
          ctx.fill();
          ctx.stroke();
        }
      } else if (idx === 3 && ballId === 'usa' && aId !== 's2_pass_us_nophone') {
        // Smartphone
        ctx.fillStyle = '#0f172a';
        roundRect(ctx, px + 18, py + 2, 12, 20, 3);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(px + 20, py + 5, 8, 14);
      } else if (idx === 4 && ballId === 'italy' && aId !== 's2_pass_it_nopizza') {
        // Pizza slice!
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 14, py + 18);
        ctx.lineTo(px + 38, py + 10);
        ctx.lineTo(px + 30, py + 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (aId === 's2_pass_it_angry') {
          // Pineapple chunks!
          ctx.fillStyle = '#fde047';
          ctx.fillRect(px + 24, py + 15, 6, 6);
        }
      }
      ctx.restore();
    });
  }

  function drawStrapsAndAds(ctx, camX, aId, state) {
    // Overhead rail
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, CEIL_Y + 12);
    ctx.lineTo(VIEW_W, CEIL_Y + 12);
    ctx.stroke();

    // 24 hanging hand straps (つり革)
    if (aId !== 's2_strap_none') {
      const strapStep = 210;
      for (let i = 0; i < 24; i++) {
        const sxW = 320 + i * strapStep;
        const sx = sxW - camX;
        if (sx < -40 || sx > VIEW_W + 40) continue;

        const swingAmp = aId === 's2_strap_swing' ? 0.55 : 0.06;
        const swingFreq = aId === 's2_strap_swing' ? 7.5 : 2.2;
        const angle = Math.sin(state.time * swingFreq + i * 0.4) * swingAmp;
        const len = aId === 's2_strap_long' ? 245 : 52;
        const isGoldOne = (aId === 's2_strap_gold_one' && i === 10);
        const strapCol = isGoldOne ? '#facc15' : (aId === 's2_strap_red' ? '#dc2626' : '#ffffff');

        ctx.save();
        ctx.translate(sx, CEIL_Y + 12);
        ctx.rotate(angle);

        // Belt
        ctx.strokeStyle = isGoldOne ? '#ca8a04' : '#334155';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, len);
        ctx.stroke();

        // Handle shape
        ctx.strokeStyle = strapCol;
        ctx.lineWidth = 4.5;
        if (aId === 's2_strap_hearts') {
          ctx.strokeStyle = '#f472b6';
          ctx.beginPath();
          ctx.arc(-6, len + 8, 7, Math.PI, 0);
          ctx.arc(6, len + 8, 7, Math.PI, 0);
          ctx.lineTo(0, len + 22);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, len);
          ctx.lineTo(-12, len + 20);
          ctx.lineTo(12, len + 20);
          ctx.closePath();
          ctx.stroke();
        }

        // Tiny Polandball hanging on strap!
        if (aId === 's2_strap_balls' && i % 3 === 1) {
          window.PBRenderer.drawBall(ctx, 0, len + 26, 13, 'poland', { mood: 'happy', time: state.time + i });
        }
        ctx.restore();
      }
    }

    // 5 Hanging ceiling ads (中吊り広告)
    AD_XS.forEach((axW, idx) => {
      if (aId === 's2_ad_missing' && idx === 2) return;
      const ax = axW - camX;
      const aw = 114, ah = 66;
      if (ax + aw < -20 || ax - aw > VIEW_W + 20) return;

      ctx.save();
      ctx.translate(ax, CEIL_Y + 46);
      if (aId === 's2_ad_upside' && idx === 2) ctx.rotate(Math.PI);

      ctx.fillStyle = aId === 's2_ad_help' ? '#dc2626' : '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -aw / 2, -ah / 2, aw, ah, 5);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      if (aId === 's2_ad_help') {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
        ctx.fillText('ひきかえせ！', 0, 5);
      } else if (aId === 's2_ad_all_poland') {
        window.PBRenderer.drawBall(ctx, 0, 0, 20, 'poland', { mood: 'normal', time: state.time });
      } else {
        switch (idx) {
          case 0: // World Travel
            ctx.fillStyle = '#0284c7';
            ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText('世界一周きっぷ', 0, -10);
            ctx.fillStyle = '#f59e0b';
            ctx.font = '800 11px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText('✈ ポーランド航空', 0, 14);
            break;
          case 1: // Sushi Express
            ctx.fillStyle = '#dc2626';
            ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText(aId === 's2_ad_sushi_empty' ? 'おすし売り切れ…' : 'おすし特急！', 0, -10);
            if (aId !== 's2_ad_sushi_empty') {
              ctx.fillStyle = '#f97316';
              roundRect(ctx, -20, 2, 40, 14, 5);
              ctx.fill();
            }
            break;
          case 2: // Space Railway
            ctx.fillStyle = '#1e3a8a';
            ctx.fillRect(-aw / 2 + 3, -ah / 2 + 3, aw - 6, ah - 6);
            ctx.fillStyle = aId === 's2_ad_space_ok' ? '#4ade80' : '#ffffff';
            ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText(aId === 's2_ad_space_ok' ? '宇宙鉄道 開通!!' : '宇宙鉄道 計画中', 0, 4);
            break;
          case 3: // Manner
            ctx.fillStyle = aId === 's2_ad_manner_angry' ? '#dc2626' : '#16a34a';
            ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText(aId === 's2_ad_manner_angry' ? 'しずかにしろ!!' : '車内マナー♪', 0, -12);
            window.PBRenderer.drawBall(ctx, 0, 10, 13, 'germany', {
              mood: aId === 's2_ad_manner_angry' ? 'angry' : 'happy', time: state.time
            });
            break;
          case 4: // Weather
            ctx.fillStyle = aId === 's2_ad_weather_storm' ? '#7f1d1d' : '#0284c7';
            ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
            ctx.fillText(aId === 's2_ad_weather_storm' ? '⚡メテオ警報⚡' : '☀ あしたは晴れ', 0, 5);
            break;
        }
      }
      ctx.restore();
    });
  }

  function drawCarPropsAndLights(ctx, camX, aId, state) {
    // Ceiling lights (10)
    LIGHT_XS.forEach((lxW, i) => {
      const lx = lxW - camX;
      if (lx + 130 < 0 || lx - 130 > VIEW_W) return;
      const isOut = (aId === 's2_light_one_out' && i === state.anomalyState.targetLightIdx);
      let bulb = '#ffffff';
      let glow = 'rgba(254, 249, 195, 0.2)';
      if (isOut || (aId === 's2_light_flicker' && state.anomalyState.flickerDark)) {
        bulb = '#334155'; glow = 'rgba(0,0,0,0)';
      } else if (aId === 's2_light_rainbow') {
        const hue = (state.time * 120 + i * 45) % 360;
        bulb = `hsl(${hue}, 95%, 65%)`;
        glow = `hsla(${hue}, 95%, 65%, 0.24)`;
      } else if (aId === 's2_light_red') {
        bulb = '#ef4444'; glow = 'rgba(239, 68, 68, 0.25)';
      }

      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(lx - 58, CEIL_Y); ctx.lineTo(lx + 58, CEIL_Y);
      ctx.lineTo(lx + 120, FLOOR_Y); ctx.lineTo(lx - 120, FLOOR_Y);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.fillRect(lx - 60, CEIL_Y - 12, 120, 12);
      ctx.fillStyle = bulb;
      ctx.fillRect(lx - 54, CEIL_Y - 7, 108, 7);
    });

    // Car number plate near left entrance & middle
    [340, 2600, 4960].forEach((nxW) => {
      const nx = nxW - camX;
      if (nx < -100 || nx > VIEW_W + 100) return;
      ctx.save();
      ctx.translate(nx, 114);
      if (aId === 's2_carnum_upside') ctx.rotate(Math.PI);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -56, -16, 112, 32, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(aId === 's2_carnum_999' ? '999号車' : `${state.exitNum}号車`, 0, 5);
      ctx.restore();
    });

    // Rule board near entrance
    const bx = 250 - camX;
    if (bx + 210 > 0 && bx < VIEW_W) {
      const by = 152, bw = 204, bh = 160;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      roundRect(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      if (aId !== 's2_rule_blank') {
        ctx.fillStyle = aId === 's2_rule_scary' ? '#7f1d1d' : '#0284c7';
        roundRect(ctx, bx, by, bw, 30, 8);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(aId === 's2_rule_english' ? 'TRAIN 8 RULES' : '車内ご案内 / 8番のりば', bx + bw / 2, by + 20);

        ctx.fillStyle = aId === 's2_rule_scary' ? '#dc2626' : '#1e293b';
        ctx.font = '700 11.5px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'left';
        let lines = [
          '・車内の異変を見逃さないこと',
          '・異変を見つけたら',
          '　左の車両へ引き返すこと',
          '・異変がなければ',
          '　右の次の車両へ進むこと',
          '・8号車に着いたら脱出！'
        ];
        if (aId === 's2_rule_scary') {
          lines = [
            '・この電車は終点がないよ',
            '・ずっと乗っていてね',
            '・引き返してもムダだよ',
            '・8番のりばには着かない',
            '・窓の外を見ないで…',
            '・おりられないよ'
          ];
        } else if (aId === 's2_rule_english') {
          lines = [
            '- Watch for anomalies!',
            '- Found one? Go LEFT!',
            '- Nothing weird? Go RIGHT!',
            '- Reach Car 8 to escape!',
            '  (POLANDBALL EXPRESS)'
          ];
        }
        lines.forEach((l, i) => ctx.fillText(l, bx + 11, by + 50 + i * 18));
      }
      ctx.restore();
    }

    // Emergency SOS buttons (2)
    SOS_XS.forEach((sxW, idx) => {
      const sx = sxW - camX;
      if (sx < -80 || sx > VIEW_W + 80) return;
      const scale = (aId === 's2_sos_giant' && idx === 0) ? 2.5 : 1;
      ctx.save();
      ctx.translate(sx, 250);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      roundRect(ctx, -18, -24, 36, 48, 5);
      ctx.fill();
      ctx.stroke();

      const blink = aId === 's2_sos_blink' && Math.floor(state.time * 8) % 2 === 0;
      ctx.fillStyle = aId === 's2_sos_blue' ? '#2563eb' : (blink ? '#fca5a5' : '#dc2626');
      ctx.beginPath();
      ctx.arc(0, 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.font = '900 9px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('非常', 0, -11);
      ctx.restore();
    });

    // Priority Seat stickers (2)
    if (aId !== 's2_prio_missing') {
      PRIO_XS.forEach((pxW) => {
        const px = pxW - camX;
        if (px < -60 || px > VIEW_W + 60) return;
        ctx.save();
        ctx.fillStyle = '#2563eb';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        roundRect(ctx, px - 22, 294, 44, 44, 6);
        ctx.fill();
        ctx.stroke();
        if (aId === 's2_prio_ball') {
          window.PBRenderer.drawBall(ctx, px, 316, 13, 'poland', { mood: 'happy', time: state.time });
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 10px "M PLUS Rounded 1c", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('優先', px, 314);
          ctx.fillText('席', px, 328);
        }
        ctx.restore();
      });
    }
  }

  function drawConductor(ctx, camX, aId, state) {
    if (!state.walker.active) return;
    const wx = state.walker.x - camX;
    if (wx < -240 || wx > VIEW_W + 240) return;

    if (aId === 's2_cond_twins') {
      for (const ox of [-24, 26]) {
        drawSingleConductor(ctx, wx + ox, FLOOR_Y - 30, 'germany', state, true);
      }
      return;
    }

    if (aId === 's2_flag_upside') {
      // Upside down Polandball walking
      ctx.save();
      ctx.translate(wx, FLOOR_Y - 30 - Math.abs(Math.sin(state.time * 10)) * 8);
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-32, -32, 64, 32);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(-32, 0, 64, 32);
      ctx.restore();
      ctx.strokeStyle = '#1a1d26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const sx of [-10, 10]) {
        ctx.beginPath(); ctx.ellipse(sx - 4, -4, 6, 7.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      return;
    }

    let ballId = 'germany';
    let showHat = aId !== 's2_cond_nohat';
    if (aId === 's2_cond_pirate') { ballId = 'pirate_ball'; showHat = false; }
    else if (aId === 's2_doppelganger') { ballId = state.selectedBallId || 'poland'; showHat = false; }

    if (aId === 's2_cond_ceiling') {
      ctx.save();
      ctx.translate(wx, CEIL_Y + 30);
      ctx.scale(1, -1);
      drawSingleConductor(ctx, 0, 0, ballId, state, showHat);
      ctx.restore();
      return;
    }

    drawSingleConductor(ctx, wx, FLOOR_Y - 30, ballId, state, showHat);
  }

  function drawSingleConductor(ctx, x, y, ballId, state, showHat) {
    window.PBRenderer.drawBall(ctx, x, y, 30, ballId, {
      mood: 'normal',
      lookX: state.walker.dir * 0.2,
      time: state.time,
      moving: true,
      hopFreq: state.walker.speed > 250 ? 20 : 10
    });
    if (showHat) {
      // Cute blue train conductor cap!
      const hop = Math.abs(Math.sin(state.time * 10)) * 7;
      ctx.save();
      ctx.translate(x, y - 28 - hop);
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      roundRect(ctx, -20, -14, 40, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-18, -5, 36, 4);
      // Visor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-24, -1, 48, 4);
      ctx.restore();
    }
  }

  function drawPlatformClear(ctx, camX, state) {
    const sx = WORLD_W - 440 - camX;
    if (sx > VIEW_W) return;

    // Bright sunny Platform 8!
    const sky = ctx.createLinearGradient(sx, CEIL_Y, sx + 440, FLOOR_Y);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.65, '#bae6fd');
    sky.addColorStop(1, '#fef9c3');
    ctx.fillStyle = sky;
    ctx.fillRect(sx, CEIL_Y, 460, FLOOR_Y - CEIL_Y);

    // Platform sign "8番のりば"
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    roundRect(ctx, sx + 110, CEIL_Y + 34, 200, 48, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 20px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('8番のりば 到着！', sx + 210, CEIL_Y + 65);

    ['japan', 'usa', 'uk'].forEach((cid, i) => {
      window.PBRenderer.drawBall(
        ctx, sx + 150 + i * 74, FLOOR_Y - 30, 26, cid,
        { mood: 'happy', time: state.time + i * 0.4, moving: true, hopFreq: 9 }
      );
    });
  }

  function drawStage2CornerZones(ctx, camX, aId, state) {
    const swapped = aId === 's2_sign_swap';
    // Left connecting gangway door
    const lx = 0 - camX;
    if (lx + 150 > 0) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(lx, CEIL_Y, 84, FLOOR_Y - CEIL_Y);
      ctx.fillStyle = swapped ? '#4ade80' : '#facc15';
      roundRect(ctx, lx + 12, CEIL_Y + 24, 128, 42, 8);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(swapped ? '← 次の車両' : '← 引き返す', lx + 76, CEIL_Y + 50);
    }

    if (state.mode !== 'clear_walk' && state.mode !== 'cleared') {
      const rx = WORLD_W - 92 - camX;
      if (rx < VIEW_W + 40) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(rx, CEIL_Y, 92, FLOOR_Y - CEIL_Y);
        ctx.fillStyle = swapped ? '#facc15' : '#4ade80';
        roundRect(ctx, rx - 46, CEIL_Y + 24, 128, 42, 8);
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(swapped ? '引き返す →' : '次の車両 →', rx + 18, CEIL_Y + 50);
      }
    }
  }

  return {
    drawTrainBase,
    drawWindows,
    drawDoorsAndLED,
    drawSeatsAndPassengers,
    drawStrapsAndAds,
    drawCarPropsAndLights,
    drawConductor,
    drawPlatformClear,
    drawStage2CornerZones,
    DOOR_XS
  };
})();
