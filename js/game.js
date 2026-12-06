// Polandball Exit 8 - Main Game Engine & 2D Side-Scroll Renderer
(() => {
  const WORLD_W = 2800;
  const VIEW_W = 960;
  const VIEW_H = 540;
  const FLOOR_Y = 432;
  const CEIL_Y = 78;
  const PLAYER_R = 30;
  const LEFT_EXIT_X = 68;
  const RIGHT_EXIT_X = WORLD_W - 68;
  const START_X = 215;

  const STORAGE_KEY = 'polandball_exit8_save_v1';

  // Canvas & Context
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const hudExitNum = document.getElementById('hudExitNum');
  const hudFoundCount = document.getElementById('hudFoundCount');
  const hudTimer = document.getElementById('hudTimer');
  const toastEl = document.getElementById('toast');
  const guideBanner = document.getElementById('guideBanner');

  const titleModal = document.getElementById('titleModal');
  const dexModal = document.getElementById('dexModal');
  const clearModal = document.getElementById('clearModal');
  const charGrid = document.getElementById('charGrid');
  const dexGrid = document.getElementById('dexGrid');
  const dexProgress = document.getElementById('dexProgress');
  const hintToggle = document.getElementById('hintToggle');

  const btnStart = document.getElementById('btnStart');
  const btnDex = document.getElementById('btnDex');
  const btnDexHud = document.getElementById('btnDexHud');
  const btnDexClose = document.getElementById('btnDexClose');
  const btnMute = document.getElementById('btnMute');
  const btnTitle = document.getElementById('btnTitle');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const btnClearTitle = document.getElementById('btnClearTitle');

  // Persistent save data
  let saveData = loadSave();

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          found: Array.isArray(parsed.found) ? parsed.found : [],
          selectedBall: parsed.selectedBall || 'poland',
          showHints: parsed.showHints !== false,
          bestTime: typeof parsed.bestTime === 'number' ? parsed.bestTime : null,
          clears: parsed.clears || 0
        };
      }
    } catch (_) {}
    return {
      found: [],
      selectedBall: 'poland',
      showHints: true,
      bestTime: null,
      clears: 0
    };
  }

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
    } catch (_) {}
  }

  // Input state
  const keys = {
    left: false,
    right: false,
    shift: false,
    jump: false
  };

  // Game state
  const state = {
    mode: 'title', // 'title' | 'playing' | 'transition' | 'clear_walk' | 'cleared'
    exitNum: 0,
    tutorialDone: false,
    currentAnomaly: null, // anomaly object or null
    lastAnomalyId: null,
    elapsedRun: 0,
    time: 0,
    cameraX: 0,
    shake: 0,
    fadeAlpha: 0,
    fadeDir: 0, // 1 = fading out, -1 = fading in
    fadeCallback: null,
    toastTimer: 0,

    player: {
      x: START_X,
      y: FLOOR_Y - PLAYER_R,
      vy: 0,
      vx: 0,
      facing: 1, // 1 right, -1 left
      grounded: true,
      moving: false,
      stepTimer: 0,
      mood: 'normal'
    },

    // NPC walker (German businessman ball)
    walker: {
      x: 2450,
      y: FLOOR_Y - 30,
      speed: 105,
      dir: -1,
      active: true
    },

    // Special anomaly runtime states
    anomalyState: {
      flickerDark: false,
      flickerTimer: 0,
      knockTimer: 0,
      knockShake: 0,
      reichtangleActive: false,
      reichtangleX: 2720,
      stalkerActive: false,
      stalkerX: 120,
      stalkerCaught: false,
      ufoX: 2500,
      wrongSignText: '888',
      giantPosterIdx: 2
    },

    // Clear celebration particles
    fireworks: []
  };

  // Setup Canvas HiDPI
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEW_W * dpr;
    canvas.height = VIEW_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Toast notification
  function showToast(msg, type = 'info', duration = 3.2) {
    toastEl.textContent = msg;
    toastEl.className = 'toast show ' + type;
    state.toastTimer = duration;
  }

  function updateHud() {
    hudExitNum.textContent = state.exitNum;
    hudFoundCount.textContent = `${saveData.found.length} / ${window.ANOMALIES.length}`;
    hudTimer.textContent = formatTime(state.elapsedRun);

    if (state.mode === 'playing' && state.exitNum === 0 && !state.tutorialDone) {
      guideBanner.textContent = 'まずは0番出口！ふつうの通路をよく覚えて、右の曲がり角へ進もう →';
      guideBanner.classList.remove('hidden');
    } else if (state.mode === 'clear_walk') {
      guideBanner.textContent = '🎉 8番出口に到着！右の階段から外へ出よう！ →';
      guideBanner.classList.remove('hidden');
    } else {
      guideBanner.classList.add('hidden');
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  // Pick anomaly for the next corridor
  function pickNextAnomaly(exitNum) {
    // Exit 0 first time is always normal so player learns baseline
    if (exitNum === 0 && !state.tutorialDone) {
      return null;
    }
    // Exit 8 is the escape corridor (no anomaly)
    if (exitNum >= 8) {
      return null;
    }

    // 65% anomaly, 35% normal
    if (Math.random() > 0.65) {
      return null;
    }

    const pool = window.ANOMALIES.filter(a => a.id !== state.lastAnomalyId);
    // Prefer undiscovered anomalies (3x weight)
    const weighted = [];
    for (const a of pool) {
      const weight = saveData.found.includes(a.id) ? 1 : 3;
      for (let i = 0; i < weight; i++) weighted.push(a);
    }
    const chosen = weighted[Math.floor(Math.random() * weighted.length)];
    state.lastAnomalyId = chosen.id;
    return chosen;
  }

  // Setup corridor for current exitNum
  function setupCorridor(anomaly) {
    state.currentAnomaly = anomaly;
    state.player.x = START_X;
    state.player.y = FLOOR_Y - PLAYER_R;
    state.player.vy = 0;
    state.player.vx = 0;
    state.player.facing = 1;
    state.player.grounded = true;
    state.player.mood = 'normal';
    state.cameraX = 0;
    state.shake = 0;

    // Walker setup
    const aId = anomaly ? anomaly.id : null;
    state.walker.active = true;
    state.walker.x = 2480;
    state.walker.y = FLOOR_Y - 30;
    state.walker.speed = 105;
    state.walker.dir = -1;

    if (aId === 'walker_fast') {
      state.walker.speed = 360;
      state.walker.x = 2650;
    } else if (aId === 'walker_giant') {
      state.walker.speed = 65;
      state.walker.x = 2350;
    } else if (aId === 'walker_stare') {
      state.walker.x = 1540;
      state.walker.speed = 0;
    } else if (aId === 'walker_reverse') {
      state.walker.x = 460;
      state.walker.dir = 1;
      state.walker.speed = 95;
    } else if (aId === 'walker_ussr') {
      state.walker.speed = 88;
      state.walker.x = 2380;
    } else if (aId === 'walker_happy') {
      state.walker.speed = 140;
    } else if (aId === 'flag_upside_down') {
      state.walker.speed = 100;
      state.walker.x = 2350;
    } else if (aId === 'doppelganger') {
      state.walker.speed = 100;
      state.walker.x = 2350;
    } else if (aId === 'chase_reichtangle') {
      state.walker.active = false;
    }

    // Anomaly specific state
    state.anomalyState = {
      flickerDark: false,
      flickerTimer: 0.8,
      knockTimer: 0.6,
      knockShake: 0,
      reichtangleActive: false,
      reichtangleX: 2740,
      stalkerActive: false,
      stalkerX: 110,
      stalkerCaught: false,
      ufoX: 2450,
      wrongSignText: ['888', '???', '80', '∞'][Math.floor(Math.random() * 4)],
      giantPosterIdx: Math.floor(Math.random() * 4)
    };

    if (state.exitNum >= 8) {
      state.mode = 'clear_walk';
      state.walker.active = false;
      window.SoundFX.playCorrect();
    } else {
      state.mode = 'playing';
    }
    updateHud();
  }

  function startFadeTransition(callback) {
    if (state.mode === 'transition') return;
    state.mode = 'transition';
    state.fadeDir = 1;
    state.fadeCallback = callback;
  }

  // Handle reaching left (turn back) or right (go forward)
  function resolveChoice(wentForward) {
    const hasAnomaly = !!state.currentAnomaly;
    const isCorrect = wentForward ? !hasAnomaly : hasAnomaly;

    if (state.exitNum === 0 && !state.tutorialDone && wentForward && !hasAnomaly) {
      state.tutorialDone = true;
    }

    if (isCorrect) {
      window.SoundFX.playCorrect();
      if (hasAnomaly) {
        const a = state.currentAnomaly;
        const isNew = !saveData.found.includes(a.id);
        if (isNew) {
          saveData.found.push(a.id);
          persistSave();
          showToast(`✨ 新しい異変を発見！「${a.name}」を図鑑に登録！`, 'success', 3.6);
        } else {
          showToast(`👍 ナイス判断！異変「${a.name}」を見抜いた！`, 'success', 2.4);
        }
      } else {
        showToast('👌 異変なし！次の出口へ進もう！', 'info', 2.0);
      }

      const nextExit = state.exitNum + 1;
      startFadeTransition(() => {
        state.exitNum = nextExit;
        setupCorridor(pickNextAnomaly(nextExit));
      });
    } else {
      window.SoundFX.playWrong();
      state.player.mood = 'hurt';
      if (saveData.showHints) {
        if (hasAnomaly) {
          showToast(`❌ 0番出口に戻った… 異変あり：${state.currentAnomaly.hint}`, 'danger', 4.8);
        } else {
          showToast('❌ 0番出口に戻った… さっきの通路は「異変なし」だったよ！', 'danger', 3.6);
        }
      } else {
        showToast('❌ 0番出口に戻ってしまった…', 'danger', 2.6);
      }

      startFadeTransition(() => {
        state.exitNum = 0;
        setupCorridor(pickNextAnomaly(0));
      });
    }
  }

  // Trigger caught by dangerous anomaly (Reichtangle / Stalker)
  function triggerCaught(reasonText) {
    if (state.mode !== 'playing') return;
    window.SoundFX.playAlert();
    window.SoundFX.playWrong();
    state.player.mood = 'hurt';
    state.shake = 18;
    showToast(`💥 ${reasonText} 0番出口に戻された！`, 'danger', 4.2);

    startFadeTransition(() => {
      state.exitNum = 0;
      setupCorridor(pickNextAnomaly(0));
    });
  }

  // Clear game!
  function triggerGameClear() {
    state.mode = 'cleared';
    window.SoundFX.playClearFanfare();
    saveData.clears += 1;
    if (saveData.bestTime === null || state.elapsedRun < saveData.bestTime) {
      saveData.bestTime = state.elapsedRun;
    }
    persistSave();

    document.getElementById('clearTimeVal').textContent = formatTime(state.elapsedRun);
    document.getElementById('clearBestVal').textContent = formatTime(saveData.bestTime);
    document.getElementById('clearDexVal').textContent = `${saveData.found.length} / ${window.ANOMALIES.length}`;
    clearModal.classList.remove('hidden');
    spawnFireworks();
  }

  function spawnFireworks() {
    state.fireworks = [];
    const colors = ['#facc15', '#f43f5e', '#38bdf8', '#4ade80', '#c084fc', '#fb923c'];
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 200;
      state.fireworks.push({
        x: VIEW_W * (0.2 + Math.random() * 0.6),
        y: VIEW_H * (0.2 + Math.random() * 0.35),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        color: colors[i % colors.length],
        life: 1.5 + Math.random() * 1.5,
        size: 3 + Math.random() * 4
      });
    }
  }

  // Start a new run
  function startNewRun() {
    window.SoundFX.ensureCtx();
    window.SoundFX.startAmbient();
    titleModal.classList.add('hidden');
    clearModal.classList.add('hidden');
    dexModal.classList.add('hidden');

    state.exitNum = 0;
    state.tutorialDone = false;
    state.elapsedRun = 0;
    state.lastAnomalyId = null;
    state.fadeAlpha = 0;
    state.fadeDir = 0;
    setupCorridor(null);
  }

  // ================= UPDATE LOOP =================
  function update(dt) {
    state.time += dt;

    // Toast countdown
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) {
        toastEl.classList.remove('show');
      }
    }

    // Screen shake decay
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 32);
    }

    // Fade transitions
    if (state.fadeDir !== 0) {
      state.fadeAlpha += state.fadeDir * dt * 2.8;
      if (state.fadeDir === 1 && state.fadeAlpha >= 1) {
        state.fadeAlpha = 1;
        state.fadeDir = -1;
        if (state.fadeCallback) {
          const cb = state.fadeCallback;
          state.fadeCallback = null;
          cb();
        }
      } else if (state.fadeDir === -1 && state.fadeAlpha <= 0) {
        state.fadeAlpha = 0;
        state.fadeDir = 0;
      }
    }

    // Fireworks in clear mode
    if (state.mode === 'cleared') {
      for (const p of state.fireworks) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
      }
      if (Math.random() < dt * 1.5) spawnFireworks();
      return;
    }

    if (state.mode !== 'playing' && state.mode !== 'clear_walk') {
      return;
    }

    if (state.mode === 'playing') {
      state.elapsedRun += dt;
      hudTimer.textContent = formatTime(state.elapsedRun);
    }

    // Player horizontal movement
    const p = state.player;
    const baseSpeed = keys.shift ? 390 : 255;
    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;

    p.vx = moveDir * baseSpeed;
    p.x += p.vx * dt;
    p.moving = moveDir !== 0;
    if (moveDir !== 0) {
      p.facing = moveDir;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0 && p.grounded) {
        window.SoundFX.playBounce(keys.shift ? 1.2 : 1.0);
        p.stepTimer = keys.shift ? 0.2 : 0.29;
      }
    } else {
      p.stepTimer = 0.08;
    }

    // Jump physics
    if (keys.jump && p.grounded) {
      p.vy = -420;
      p.grounded = false;
      window.SoundFX.playJump();
    }
    p.vy += 1250 * dt;
    p.y += p.vy * dt;
    const groundY = FLOOR_Y - PLAYER_R;
    if (p.y >= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
    }

    // Clamp & Exit triggers
    if (state.mode === 'clear_walk') {
      if (p.x < 90) p.x = 90;
      if (p.x >= WORLD_W - 220) {
        triggerGameClear();
      }
    } else {
      if (p.x <= LEFT_EXIT_X) {
        p.x = LEFT_EXIT_X;
        resolveChoice(false);
        return;
      }
      if (p.x >= RIGHT_EXIT_X) {
        p.x = RIGHT_EXIT_X;
        resolveChoice(true);
        return;
      }
    }

    // Smooth camera follow
    const targetCam = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W * 0.42));
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 8);

    // Update NPC walker
    const aId = state.currentAnomaly ? state.currentAnomaly.id : null;
    if (state.walker.active) {
      if (aId === 'doppelganger') {
        // Mirror player's speed towards them!
        state.walker.x -= p.vx * 0.75 * dt;
        state.walker.x = Math.max(260, Math.min(WORLD_W - 220, state.walker.x));
      } else {
        state.walker.x += state.walker.dir * state.walker.speed * dt;
        // Loop softly if off-corridor
        if (state.walker.dir < 0 && state.walker.x < -120) {
          state.walker.x = WORLD_W + 120;
        } else if (state.walker.dir > 0 && state.walker.x > WORLD_W + 120) {
          state.walker.x = -120;
        }
      }
    }

    // Update special anomalies
    const as = state.anomalyState;

    if (aId === 'lights_flicker') {
      as.flickerTimer -= dt;
      if (as.flickerTimer <= 0) {
        as.flickerDark = !as.flickerDark;
        as.flickerTimer = as.flickerDark
          ? 0.08 + Math.random() * 0.22
          : 0.35 + Math.random() * 1.1;
        if (as.flickerDark) window.SoundFX.playBuzz();
      }
    }

    if (aId === 'door_knock') {
      as.knockTimer -= dt;
      as.knockShake = Math.max(0, as.knockShake - dt * 15);
      if (as.knockTimer <= 0) {
        as.knockShake = 6;
        as.knockTimer = 0.22 + (Math.random() < 0.35 ? 0.65 : 0);
        // Play knock sound if player is near the middle door
        if (Math.abs(p.x - 1680) < 650) {
          window.SoundFX.playKnock();
        }
      }
    }

    if (aId === 'ufo_abduct') {
      as.ufoX -= 115 * dt;
      if (as.ufoX < 280) as.ufoX = WORLD_W - 280;
    }

    if (aId === 'chase_reichtangle') {
      if (!as.reichtangleActive && p.x > 980) {
        as.reichtangleActive = true;
        as.reichtangleX = Math.min(WORLD_W - 100, p.x + 620);
        window.SoundFX.playAlert();
        p.mood = 'hurt';
        showToast('⚠️ うわっ！ライヒタングルだ！左の入口まで逃げろ！(Shiftでダッシュ)', 'danger', 3.0);
      }
      if (as.reichtangleActive) {
        as.reichtangleX -= 275 * dt; // Slightly faster than walk (255), slower than dash (390)
        state.shake = Math.max(state.shake, 3.2);
        if (Math.abs(as.reichtangleX - p.x) < 58) {
          triggerCaught('ライヒタングルに捕まった！');
        }
      }
    }

    if (aId === 'stalker_ball') {
      if (!as.stalkerActive && p.x > 640) {
        as.stalkerActive = true;
        as.stalkerX = Math.max(110, p.x - 380);
      }
      if (as.stalkerActive) {
        // Creeps closer ONLY when player faces right (away from it)
        if (p.facing === 1 && as.stalkerX < p.x - 20) {
          as.stalkerX += 165 * dt;
          if (Math.abs(p.x - as.stalkerX) < 42) {
            triggerCaught('後ろから謎のボールに「わっ！」と驚かされた！');
          }
        } else if (p.facing === -1) {
          // Player turned around! If player walks past it to escape left, let them pass safely
          if (Math.abs(p.x - as.stalkerX) < 120) {
            as.stalkerX += 60 * dt; // shyly backs off to the right
          }
        }
      }
    }
  }

  // ================= RENDERING =================
  function render() {
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    // Apply screen shake
    if (state.shake > 0.2) {
      const sx = (Math.random() - 0.5) * state.shake;
      const sy = (Math.random() - 0.5) * state.shake;
      ctx.translate(sx, sy);
    }

    const camX = state.cameraX;
    const aId = state.currentAnomaly ? state.currentAnomaly.id : null;

    // 1. Background corridor (tiles, floor, ceiling)
    drawCorridorBase(ctx, camX, aId);

    // 2. Clear mode outdoor stairs on right end
    if (state.mode === 'clear_walk' || state.mode === 'cleared') {
      drawExitStairs(ctx, camX);
    }

    // 3. Doors on wall
    drawDoors(ctx, camX, aId);

    // 4. Rule guide board near entrance
    drawRuleBoard(ctx, camX, aId);

    // 5. Posters on wall
    drawPosters(ctx, camX, aId);

    // 6. Wall graffiti anomaly
    if (aId === 'wall_graffiti') {
      drawWallGraffiti(ctx, camX);
    }

    // 7. Ceiling lights & signs
    drawCeilingAndSigns(ctx, camX, aId);

    // 8. Ceiling eyes anomaly
    if (aId === 'ceiling_eyes') {
      drawCeilingEyes(ctx, camX);
    }

    // 9. Turn-back / Forward corner zones
    drawCornerZones(ctx, camX);

    // 10. UFO anomaly
    if (aId === 'ufo_abduct') {
      drawUFO(ctx, camX);
    }

    // 11. Stalker ball anomaly
    if (aId === 'stalker_ball' && state.anomalyState.stalkerActive) {
      drawStalkerBall(ctx, camX);
    }

    // 12. NPC Walker (German businessman ball or anomaly variants)
    if (state.walker.active) {
      drawWalker(ctx, camX, aId);
    }

    // 13. Reichtangle chase anomaly
    if (aId === 'chase_reichtangle' && state.anomalyState.reichtangleActive) {
      drawReichtangle(ctx, camX);
    }

    // 14. Player Polandball
    drawPlayer(ctx, camX);

    // 15. Lighting overlays (flicker dark / rainbow disco / cozy vignette)
    drawLightingOverlay(ctx, aId);

    // 16. Clear fireworks
    if (state.mode === 'cleared') {
      for (const p of state.fireworks) {
        if (p.life <= 0) continue;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 17. Transition fade
    if (state.fadeAlpha > 0.01) {
      ctx.fillStyle = `rgba(15, 23, 42, ${Math.min(1, state.fadeAlpha)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  function drawCorridorBase(ctx, camX, aId) {
    // Ceiling strip
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, VIEW_W, CEIL_Y);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, CEIL_Y - 6, VIEW_W, 6);

    // Main tiled wall
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, CEIL_Y, VIEW_W, FLOOR_Y - CEIL_Y);

    // Subtle tile grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    const tileW = 64;
    const tileH = 44;
    const startTileX = -(camX % tileW);
    ctx.beginPath();
    for (let x = startTileX; x < VIEW_W; x += tileW) {
      ctx.moveTo(x, CEIL_Y);
      ctx.lineTo(x, FLOOR_Y);
    }
    for (let y = CEIL_Y + tileH; y < FLOOR_Y; y += tileH) {
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y);
    }
    ctx.stroke();

    // Baseboard trim
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, FLOOR_Y - 14, VIEW_W, 14);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, FLOOR_Y - 2, VIEW_W, 2);

    // Floor (clean subway grey concrete)
    const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
    floorGrad.addColorStop(0, '#cbd5e1');
    floorGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);

    // Floor perspective lines
    ctx.strokeStyle = 'rgba(100,116,139,0.28)';
    ctx.lineWidth = 2;
    const floorTile = 120;
    const fx0 = -(camX % floorTile);
    for (let x = fx0; x < VIEW_W; x += floorTile) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR_Y);
      ctx.lineTo(x - 36, VIEW_H);
      ctx.stroke();
    }

    // Yellow tactile paving blocks (点字ブロック)
    const blockY = FLOOR_Y + 34;
    const blockH = 26;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, blockY, VIEW_W, blockH);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, blockY);
    ctx.lineTo(VIEW_W, blockY);
    ctx.moveTo(0, blockY + blockH);
    ctx.lineTo(VIEW_W, blockY + blockH);
    ctx.stroke();

    // Tactile dots OR face anomaly!
    const segW = 48;
    const sx0 = -(camX % segW);
    for (let x = sx0; x < VIEW_W; x += segW) {
      ctx.strokeStyle = 'rgba(161, 98, 7, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x, blockY);
      ctx.lineTo(x, blockY + blockH);
      ctx.stroke();

      if (aId === 'floor_faces') {
        // Cute creepy eyes on every yellow block!
        const cx = x + segW * 0.5;
        const cy = blockY + blockH * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.6;
        for (const side of [-8, 8]) {
          ctx.beginPath();
          ctx.arc(cx + side, cy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(cx + side, cy, 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
        }
      } else {
        // Normal tactile ridges
        ctx.fillStyle = '#eab308';
        for (let r = 0; r < 3; r++) {
          ctx.fillRect(x + 8, blockY + 5 + r * 7, segW - 16, 3);
        }
      }
    }
  }

  function drawCornerZones(ctx, camX) {
    // Left turn-back archway
    const lx = 0 - camX;
    if (lx + 140 > 0) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(lx, CEIL_Y, 92, FLOOR_Y - CEIL_Y);
      // Warm corridor glow inside corner
      const lg = ctx.createLinearGradient(lx, 0, lx + 92, 0);
      lg.addColorStop(0, '#0f172a');
      lg.addColorStop(1, '#475569');
      ctx.fillStyle = lg;
      ctx.fillRect(lx, CEIL_Y, 84, FLOOR_Y - CEIL_Y);

      // Sign above left corner
      ctx.fillStyle = '#facc15';
      roundRect(ctx, lx + 12, CEIL_Y + 24, 118, 42, 8);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('← 引き返す', lx + 71, CEIL_Y + 50);
    }

    // Right forward archway (unless clear_walk)
    if (state.mode !== 'clear_walk' && state.mode !== 'cleared') {
      const rx = WORLD_W - 92 - camX;
      if (rx < VIEW_W + 40) {
        const rg = ctx.createLinearGradient(rx, 0, rx + 92, 0);
        rg.addColorStop(0, '#475569');
        rg.addColorStop(1, '#0f172a');
        ctx.fillStyle = rg;
        ctx.fillRect(rx, CEIL_Y, 92, FLOOR_Y - CEIL_Y);

        ctx.fillStyle = '#4ade80';
        roundRect(ctx, rx - 36, CEIL_Y + 24, 118, 42, 8);
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('進む →', rx + 23, CEIL_Y + 50);
      }
    }
  }

  function drawExitStairs(ctx, camX) {
    const sx = WORLD_W - 420 - camX;
    if (sx > VIEW_W) return;

    // Bright sky opening!
    const skyGrad = ctx.createLinearGradient(sx, CEIL_Y, sx + 420, FLOOR_Y);
    skyGrad.addColorStop(0, '#38bdf8');
    skyGrad.addColorStop(0.6, '#bae6fd');
    skyGrad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(sx, CEIL_Y, 440, FLOOR_Y - CEIL_Y);

    // Sunbeams
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(sx + 200, CEIL_Y);
    ctx.lineTo(sx + 380, CEIL_Y);
    ctx.lineTo(sx + 160, FLOOR_Y);
    ctx.lineTo(sx + 40, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Stairs going up
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e2e8f0' : '#cbd5e1';
      ctx.fillRect(sx + 120 + i * 32, FLOOR_Y - (i + 1) * 28, 300, 28);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 120 + i * 32, FLOOR_Y - (i + 1) * 28, 300, 28);
    }

    // Welcoming cheering Polandballs on the stairs!
    const cheerers = ['japan', 'usa', 'uk'];
    cheerers.forEach((cid, i) => {
      window.PBRenderer.drawBall(
        ctx,
        sx + 190 + i * 68,
        FLOOR_Y - 75 - i * 44,
        24,
        cid,
        { mood: 'happy', time: state.time + i * 0.4, moving: true, hopFreq: 8 }
      );
    });
  }

  function drawRuleBoard(ctx, camX, aId) {
    const bx = 260 - camX;
    if (bx + 210 < 0 || bx > VIEW_W) return;

    const by = 148;
    const bw = 200;
    const bh = 165;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();

    // Header bar
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, bx, by, bw, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ご案内 / RULES', bx + bw / 2, by + 21);

    ctx.fillStyle = '#1e293b';
    ctx.font = '700 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'left';
    const lines = [
      '・異変を見逃さないこと',
      '・異変を見つけたら',
      '　すぐに引き返すこと',
      '・異変が見つからなかったら',
      '　引き返さないこと',
      '・8番出口から外に出ること'
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, bx + 12, by + 54 + i * 18);
    });
    ctx.restore();
  }

  function drawDoors(ctx, camX, aId) {
    const doorPositions = aId === 'door_many'
      ? [690, 810, 930, 1340, 1580, 1700, 2020, 2140]
      : [800, 1680, 2120];

    doorPositions.forEach((worldX, idx) => {
      const dx = worldX - camX;
      if (dx + 100 < 0 || dx > VIEW_W) return;

      const dw = 78;
      const dh = 186;
      const dy = FLOOR_Y - dh;

      let shakeX = 0;
      if (aId === 'door_knock' && idx === 1) {
        shakeX = Math.sin(state.time * 65) * state.anomalyState.knockShake;
      }

      ctx.save();
      ctx.translate(dx + shakeX, dy);

      // Door frame
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-4, -4, dw + 8, dh + 4);

      if (aId === 'door_peek' && idx === 1) {
        // Dark interior gap + Finland ball peeking out!
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, dw, dh);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, 34, dh);
        ctx.clip();
        window.PBRenderer.drawBall(ctx, 26, dh - 64, 24, 'finland', {
          mood: 'normal',
          lookX: -0.2,
          time: state.time,
          moving: false
        });
        ctx.restore();
        // Slightly ajar door leaf
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(30, 0, dw - 30, dh);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(30, 0, dw - 30, dh);
      } else {
        // Closed metal maintenance door
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, 0, dw, dh);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, dw, dh);
        // Inner panel
        ctx.strokeStyle = '#64748b';
        ctx.strokeRect(10, 14, dw - 20, 70);
        // Vent slats at bottom
        ctx.fillStyle = '#475569';
        for (let v = 0; v < 4; v++) {
          ctx.fillRect(14, dh - 44 + v * 7, dw - 28, 3);
        }
        // Handle
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.8;
        roundRect(ctx, dw - 18, dh * 0.52, 10, 20, 3);
        ctx.fill();
        ctx.stroke();
      }

      // Knock comic effect text
      if (aId === 'door_knock' && idx === 1 && state.anomalyState.knockShake > 1) {
        ctx.fillStyle = '#ef4444';
        ctx.font = '900 20px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ドンドン！', dw / 2, -14);
      }

      ctx.restore();
    });
  }

  function drawPosters(ctx, camX, aId) {
    const posterXs = [580, 1020, 1460, 1900, 2340];

    posterXs.forEach((worldX, idx) => {
      const isGiant = (aId === 'poster_giant' && idx === state.anomalyState.giantPosterIdx);
      const pw = isGiant ? 210 : 126;
      const ph = isGiant ? 320 : 172;
      const px = worldX - pw / 2 - camX;
      const py = isGiant ? CEIL_Y + 14 : 144;

      if (px + pw < -20 || px > VIEW_W + 20) return;

      ctx.save();
      // Drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      roundRect(ctx, px + 4, py + 5, pw, ph, 6);
      ctx.fill();

      // Frame
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      roundRect(ctx, px, py, pw, ph, 6);
      ctx.fill();
      ctx.stroke();

      // Clip interior
      ctx.beginPath();
      roundRect(ctx, px + 4, py + 4, pw - 8, ph - 8, 4);
      ctx.clip();

      // Scale interior uniformly when giant
      const scale = pw / 126;
      ctx.translate(px, py);
      ctx.scale(scale, ph / 172);

      if (aId === 'poster_all_poland') {
        drawPosterPolandFace(ctx);
      } else {
        switch (idx) {
          case 0:
            drawPosterSpace(ctx, aId === 'poster_space');
            break;
          case 1:
            drawPosterRamen(ctx, aId === 'poster_ramen_empty');
            break;
          case 2:
            drawPosterTea(ctx, aId === 'poster_coffee');
            break;
          case 3:
            drawPosterTrain(ctx);
            break;
          case 4:
            drawPosterSecurity(ctx, worldX, aId === 'poster_eye_follow');
            break;
        }
      }

      ctx.restore();
    });
  }

  function drawPosterPolandFace(ctx) {
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(0, 0, 126, 172);
    window.PBRenderer.drawBall(ctx, 63, 88, 38, 'poland', {
      mood: 'normal',
      time: state.time,
      moving: false
    });
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POLAN!!', 63, 152);
  }

  function drawPosterSpace(ctx, isAnomaly) {
    ctx.fillStyle = isAnomaly ? '#0f172a' : '#1e3a8a';
    ctx.fillRect(0, 0, 126, 172);
    // Stars
    ctx.fillStyle = '#fef08a';
    [[20, 24], [98, 32], [35, 62], [108, 76], [62, 18]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    });

    if (isAnomaly) {
      // Rocket launching with happy Poland!
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(54, 118);
      ctx.lineTo(63, 152);
      ctx.lineTo(72, 118);
      ctx.fill();
      window.PBRenderer.drawBall(ctx, 63, 82, 26, 'poland', { mood: 'happy', time: state.time });
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAN INTO', 63, 34);
      ctx.fillText('SPACE!!', 63, 48);
    } else {
      // Normal: Sad Poland looking at moon
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(96, 44, 14, 0, Math.PI * 2);
      ctx.fill();
      window.PBRenderer.drawBall(ctx, 56, 106, 26, 'poland', { mood: 'normal', lookX: 0.2, lookY: -0.15 });
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('うちゅうへ', 63, 24);
      ctx.fillText('いけるかな？', 63, 154);
    }
  }

  function drawPosterRamen(ctx, isEmpty) {
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 126, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEmpty ? 'からっぽ…' : 'うまいラーメン', 63, 22);

    // Bowl
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(63, 122, 34, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!isEmpty) {
      // Noodles & naruto
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(63, 122, 30, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(50, 120, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(50, 120, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Empty dark bowl
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(63, 122, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    window.PBRenderer.drawBall(ctx, 63, 74, 22, 'japan', {
      mood: isEmpty ? 'hurt' : 'happy',
      time: state.time
    });
  }

  function drawPosterTea(ctx, isCoffee) {
    ctx.fillStyle = isCoffee ? '#451a03' : '#ecfdf5';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = isCoffee ? '#fbbf24' : '#065f46';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isCoffee ? 'COFFEE TIME!' : 'TEA TIME', 63, 26);
    ctx.font = '700 11px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText('3:00 PM', 63, 44);

    window.PBRenderer.drawBall(ctx, 63, 94, 25, 'uk', {
      mood: isCoffee ? 'angry' : 'normal',
      time: state.time
    });

    // Cup
    ctx.fillStyle = isCoffee ? '#78350f' : '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    roundRect(ctx, 44, 130, 38, 26, 5);
    ctx.fill();
    ctx.stroke();
  }

  function drawPosterTrain(ctx) {
    ctx.fillStyle = '#eff6ff';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 126, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S-BAHN 地下鉄', 63, 20);

    // Cute subway train icon
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    roundRect(ctx, 20, 46, 86, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(28, 54, 28, 18);
    ctx.fillRect(66, 54, 28, 18);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(20, 78, 86, 6);

    window.PBRenderer.drawBall(ctx, 63, 128, 22, 'germany', { mood: 'normal', time: state.time });
  }

  function drawPosterSecurity(ctx, worldX, eyeFollow) {
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 126, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('防犯カメラ作動中', 63, 20);

    // Giant eye icon
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(63, 92, 42, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupil (tracks player if anomaly!)
    let px = 0;
    let py = 0;
    if (eyeFollow) {
      const dx = state.player.x - worldX;
      px = Math.max(-18, Math.min(18, dx * 0.045));
      py = 6;
    }
    ctx.fillStyle = eyeFollow ? '#dc2626' : '#1e293b';
    ctx.beginPath();
    ctx.arc(63 + px, 92 + py, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(63 + px - 4, 92 + py - 4, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.font = '800 11px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText('SECURITY CAM', 63, 148);
  }

  function drawWallGraffiti(ctx, camX) {
    const items = [
      { x: 700, y: 170, text: 'ひきかえせ！', color: '#dc2626', rot: -0.08 },
      { x: 1240, y: 230, text: 'ポーランドは宇宙に行ける', color: '#2563eb', rot: 0.05 },
      { x: 1800, y: 190, text: 'うしろをみるな…', color: '#dc2626', rot: -0.05 },
      { x: 2220, y: 260, text: '8ばん出口はどこ？', color: '#7c3aed', rot: 0.07 }
    ];
    for (const g of items) {
      const gx = g.x - camX;
      if (gx < -200 || gx > VIEW_W + 200) continue;
      ctx.save();
      ctx.translate(gx, g.y);
      ctx.rotate(g.rot);
      ctx.fillStyle = g.color;
      ctx.font = '900 22px "M PLUS Rounded 1c", sans-serif';
      ctx.fillText(g.text, 0, 0);
      ctx.restore();
    }
  }

  function drawCeilingAndSigns(ctx, camX, aId) {
    // 6 fluorescent lights
    const lightXs = [400, 820, 1240, 1660, 2080, 2500];
    lightXs.forEach((lxWorld, i) => {
      const lx = lxWorld - camX;
      if (lx + 110 < 0 || lx - 110 > VIEW_W) return;

      let bulbColor = '#ffffff';
      let glowColor = 'rgba(254, 249, 195, 0.24)';
      if (aId === 'lights_rainbow') {
        const hue = (state.time * 120 + i * 60) % 360;
        bulbColor = `hsl(${hue}, 95%, 65%)`;
        glowColor = `hsla(${hue}, 95%, 65%, 0.26)`;
      } else if (aId === 'lights_flicker' && state.anomalyState.flickerDark) {
        bulbColor = '#475569';
        glowColor = 'rgba(0,0,0,0)';
      }

      // Light cone
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.moveTo(lx - 58, CEIL_Y);
      ctx.lineTo(lx + 58, CEIL_Y);
      ctx.lineTo(lx + 120, FLOOR_Y);
      ctx.lineTo(lx - 120, FLOOR_Y);
      ctx.closePath();
      ctx.fill();

      // Fixture bar
      ctx.fillStyle = '#334155';
      ctx.fillRect(lx - 62, CEIL_Y - 12, 124, 12);
      ctx.fillStyle = bulbColor;
      ctx.fillRect(lx - 56, CEIL_Y - 7, 112, 7);
    });

    // Hanging yellow subway exit signs
    const signXs = [440, 1520, 2520];
    signXs.forEach((sxWorld) => {
      const sx = sxWorld - camX;
      if (sx + 130 < 0 || sx - 130 > VIEW_W) return;

      // Hanging rods
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - 50, 0);
      ctx.lineTo(sx - 50, 32);
      ctx.moveTo(sx + 50, 0);
      ctx.lineTo(sx + 50, 32);
      ctx.stroke();

      // Yellow sign box
      ctx.fillStyle = aId === 'sign_help' ? '#ef4444' : '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      roundRect(ctx, sx - 96, 26, 192, 46, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = aId === 'sign_help' ? '#ffffff' : '#0f172a';
      ctx.font = '900 18px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';

      if (aId === 'sign_help') {
        ctx.fillText('ひきかえせ ひきかえせ', sx, 56);
      } else if (aId === 'sign_wrong_num') {
        ctx.fillText(`出口  ${state.anomalyState.wrongSignText}  →`, sx, 56);
      } else {
        ctx.fillText(`出口  ${state.exitNum}  →`, sx, 56);
      }
    });
  }

  function drawCeilingEyes(ctx, camX) {
    const eyeXs = [620, 960, 1300, 1740, 2180];
    for (const exW of eyeXs) {
      const ex = exW - camX;
      if (ex < -60 || ex > VIEW_W + 60) continue;
      // Dark crack on ceiling
      ctx.fillStyle = '#0f172a';
      roundRect(ctx, ex - 34, CEIL_Y - 10, 68, 22, 10);
      ctx.fill();
      // Tracking eyes
      const look = Math.max(-5, Math.min(5, (state.player.x - exW) * 0.015));
      for (const side of [-13, 13]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex + side, CEIL_Y + 1, 8, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(ex + side + look, CEIL_Y + 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawUFO(ctx, camX) {
    const ux = state.anomalyState.ufoX - camX;
    const uy = 148 + Math.sin(state.time * 4) * 10;
    if (ux < -120 || ux > VIEW_W + 120) return;

    ctx.save();
    // Tractor beam
    ctx.fillStyle = 'rgba(74, 222, 128, 0.24)';
    ctx.beginPath();
    ctx.moveTo(ux - 24, uy + 14);
    ctx.lineTo(ux + 24, uy + 14);
    ctx.lineTo(ux + 68, FLOOR_Y);
    ctx.lineTo(ux - 68, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Alien ball inside glass dome
    window.PBRenderer.drawBall(ctx, ux, uy - 12, 18, 'alien_ball', { mood: 'happy', time: state.time });

    // Glass dome
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ux, uy - 4, 28, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Saucer body
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(ux, uy + 4, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Blinking lights
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = ((Math.floor(state.time * 6) + i) % 2 === 0) ? '#4ade80' : '#facc15';
      ctx.beginPath();
      ctx.arc(ux + i * 18, uy + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStalkerBall(ctx, camX) {
    const sx = state.anomalyState.stalkerX - camX;
    const sy = FLOOR_Y - 28;
    if (sx < -80 || sx > VIEW_W + 80) return;

    ctx.save();
    // Shadowy mysterious Polandball
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing white eyes (looks away innocently when player looks left!)
    const playerLookingAtMe = state.player.facing === -1;
    const lookX = playerLookingAtMe ? -6 : 6;
    const lookY = playerLookingAtMe ? -5 : 0;
    ctx.fillStyle = '#ffffff';
    for (const side of [-9, 9]) {
      ctx.beginPath();
      ctx.ellipse(sx + side + lookX, sy - 4 + lookY, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (playerLookingAtMe) {
      ctx.fillStyle = '#64748b';
      ctx.font = '800 13px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♪〜', sx, sy - 38);
    }
    ctx.restore();
  }

  function drawReichtangle(ctx, camX) {
    const rx = state.anomalyState.reichtangleX - camX;
    if (rx < -200 || rx > VIEW_W + 200) return;

    const rw = 104;
    const rh = 246;
    const ry = FLOOR_Y - rh;

    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(rx, FLOOR_Y, rw * 0.65, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slight menacing wobble
    ctx.translate(rx, ry + rh / 2);
    ctx.rotate(Math.sin(state.time * 18) * 0.04);
    ctx.translate(-rw / 2, -rh / 2);

    // Classic Black-White-Red stripes (Reichtangle)
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, rw, rh / 3);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, rh / 3, rw, rh / 3);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, (rh / 3) * 2, rw, rh / 3);

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, rw, rh);

    // Tiny white glowing eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 36, 12, 12);
    ctx.fillRect(66, 36, 12, 12);

    // Speech bubble "Guten Tag..."
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    roundRect(ctx, -20, -44, 144, 34, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Guten Tag...', rw / 2, -22);

    ctx.restore();
  }

  function drawWalker(ctx, camX, aId) {
    const wx = state.walker.x - camX;
    if (wx < -220 || wx > VIEW_W + 220) return;

    if (aId === 'walker_tiny_parade') {
      // 5 tiny adorable German balls marching in a line!
      for (let i = 0; i < 5; i++) {
        window.PBRenderer.drawBall(ctx, wx + i * 38, FLOOR_Y - 14, 14, 'germany', {
          mood: 'normal',
          lookX: -0.2,
          time: state.time + i * 0.25,
          moving: true,
          hopFreq: 13
        });
      }
      return;
    }

    if (aId === 'flag_upside_down') {
      // Upside-down Polandball (white on top, red on bottom!)
      ctx.save();
      ctx.translate(wx, FLOOR_Y - 30);
      const hop = Math.abs(Math.sin(state.time * 10)) * 8;
      ctx.translate(0, -hop);
      // Draw circle upside down
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-32, -32, 64, 32);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-32, 0, 64, 32);
      ctx.restore();
      ctx.strokeStyle = '#1a1d26';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
      // Eyes
      ctx.fillStyle = '#ffffff';
      for (const sx of [-10, 10]) {
        ctx.beginPath();
        ctx.ellipse(sx - 4, -4, 6, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    let ballId = 'germany';
    let r = 30;
    let mood = 'normal';
    let lookX = state.walker.dir * 0.2;
    let moving = true;
    let hopFreq = 10;
    let extraY = 0;

    if (aId === 'walker_giant') {
      r = 108;
      hopFreq = 5;
    } else if (aId === 'walker_fast') {
      hopFreq = 22;
      mood = 'angry';
    } else if (aId === 'walker_stare') {
      moving = false;
      lookX = state.player.x < state.walker.x ? -0.22 : 0.22;
      mood = 'angry';
    } else if (aId === 'walker_ussr') {
      ballId = 'boss_ussr';
      r = 44;
    } else if (aId === 'walker_happy') {
      mood = 'happy';
      extraY = -Math.abs(Math.sin(state.time * 7)) * 48;
    } else if (aId === 'doppelganger') {
      ballId = saveData.selectedBall;
      moving = state.player.moving;
      lookX = -state.player.facing * 0.2;
    }

    const wy = FLOOR_Y - r + extraY;

    window.PBRenderer.drawBall(ctx, wx, wy, r, ballId, {
      mood,
      lookX,
      time: state.time,
      moving,
      hopFreq
    });

    // Draw cute businessman briefcase & tie for standard German ball
    if (ballId === 'germany' && r <= 36) {
      ctx.save();
      const bagX = wx + (state.walker.dir < 0 ? 22 : -22);
      const bagY = wy + 12 + Math.sin(state.time * 10) * 3;
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      roundRect(ctx, bagX - 11, bagY - 8, 22, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bagX, bagY - 8, 4, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer(ctx, camX) {
    const p = state.player;
    const px = p.x - camX;
    window.PBRenderer.drawBall(ctx, px, p.y, PLAYER_R, saveData.selectedBall, {
      mood: p.mood,
      lookX: p.facing * 0.18,
      lookY: p.grounded ? 0 : -0.14,
      time: state.time,
      moving: p.moving && p.grounded,
      hopFreq: keys.shift ? 15 : 11
    });
  }

  function drawLightingOverlay(ctx, aId) {
    if (aId === 'lights_flicker' && state.anomalyState.flickerDark) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      return;
    }

    // Subtle atmospheric vignette
    const grad = ctx.createRadialGradient(
      VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.34,
      VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ================= UI BUILDERS =================
  function buildCharSelector() {
    charGrid.innerHTML = '';
    window.PLAYABLE_BALLS.forEach(ball => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-card' + (saveData.selectedBall === ball.id ? ' selected' : '');
      const cv = document.createElement('canvas');
      cv.width = 76;
      cv.height = 76;
      window.PBRenderer.renderBallToCanvas(cv, ball.id, 'happy', 0);

      const label = document.createElement('span');
      label.textContent = ball.name;

      btn.appendChild(cv);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        saveData.selectedBall = ball.id;
        persistSave();
        buildCharSelector();
        window.SoundFX.ensureCtx();
        window.SoundFX.playBounce(1.15);
      });
      charGrid.appendChild(btn);
    });
  }

  function openDex() {
    dexGrid.innerHTML = '';
    dexProgress.textContent = `${saveData.found.length} / ${window.ANOMALIES.length} 発見！`;
    window.ANOMALIES.forEach((a, idx) => {
      const unlocked = saveData.found.includes(a.id);
      const card = document.createElement('div');
      card.className = 'dex-card' + (unlocked ? ' unlocked' : ' locked');
      const spookStars = '👻'.repeat(a.spook);
      card.innerHTML = `
        <div class="dex-head">
          <span class="dex-num">#${String(idx + 1).padStart(2, '0')}</span>
          <span class="dex-cat">${a.category}</span>
          <span class="dex-spook">${spookStars}</span>
        </div>
        <div class="dex-name">${unlocked ? a.name : '？？？？？？'}</div>
        <div class="dex-desc">${unlocked ? a.hint : 'まだ見つけていない異変だよ。通路をよく観察しよう！'}</div>
      `;
      dexGrid.appendChild(card);
    });
    dexModal.classList.remove('hidden');
  }

  // ================= INPUT EVENTS =================
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      keys.jump = true;
      if (state.mode === 'playing' || state.mode === 'clear_walk') {
        e.preventDefault();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false;
  });

  // On-screen helper buttons (mouse / touch friendly too)
  function bindHoldBtn(id, keyName) {
    const el = document.getElementById(id);
    if (!el) return;
    const down = (e) => { e.preventDefault(); keys[keyName] = true; };
    const up = (e) => { e.preventDefault(); keys[keyName] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }
  bindHoldBtn('ctrlLeft', 'left');
  bindHoldBtn('ctrlRight', 'right');
  bindHoldBtn('ctrlDash', 'shift');
  bindHoldBtn('ctrlJump', 'jump');

  // Button listeners
  hintToggle.checked = saveData.showHints;
  hintToggle.addEventListener('change', () => {
    saveData.showHints = hintToggle.checked;
    persistSave();
  });

  btnStart.addEventListener('click', startNewRun);
  btnPlayAgain.addEventListener('click', startNewRun);
  btnDex.addEventListener('click', openDex);
  btnDexHud.addEventListener('click', openDex);
  btnDexClose.addEventListener('click', () => dexModal.classList.add('hidden'));

  btnTitle.addEventListener('click', () => {
    state.mode = 'title';
    titleModal.classList.remove('hidden');
    guideBanner.classList.add('hidden');
  });
  btnClearTitle.addEventListener('click', () => {
    clearModal.classList.add('hidden');
    state.mode = 'title';
    titleModal.classList.remove('hidden');
  });

  btnMute.addEventListener('click', () => {
    const next = !window.SoundFX.isMuted();
    window.SoundFX.setMuted(next);
    btnMute.textContent = next ? '🔇 OFF' : '🔊 ON';
  });

  // Init
  buildCharSelector();
  updateHud();
  setupCorridor(null);
  state.mode = 'title';

  // Main RAF Loop
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
