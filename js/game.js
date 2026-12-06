// Polandball Exit 8 - Main Game Engine (2x Long Corridor & 100 Anomalies!)
(() => {
  const WORLD_W = 5400; // 2x long subway corridor for deeper exploration!
  const VIEW_W = 960;
  const VIEW_H = 540;
  const FLOOR_Y = 432;
  const CEIL_Y = 78;
  const BASE_PLAYER_R = 30;
  const LEFT_EXIT_X = 72;
  const RIGHT_EXIT_X = WORLD_W - 72;
  const START_X = 220;

  // Normal corridor layout coordinates (spaced cleanly along 5400px)
  const POSTER_XS = [760, 1660, 2560, 3460, 4360];
  const DOOR_XS = [1210, 3010, 3910];
  const LIGHT_XS = [460, 960, 1460, 1960, 2460, 2960, 3460, 3960, 4460, 4960];
  const SIGN_XS = [560, 1600, 2700, 3800, 4840];
  // Subway furniture & props
  const BENCH_XS = [1430, 3230];
  const VENDING_XS = [2010, 4110];
  const TRASH_XS = [2130, 4230];
  const CLOCK_XS = [1000, 3680];
  const EXT_XS = [1860, 4560];
  const CAM_XS = [1320, 3400];
  const EXITLIGHT_XS = [2320, 4680];
  const ROUTEMAP_X = 2780;

  const STORAGE_KEY = 'polandball_exit8_save_v2';

  // Canvas & Context
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const hudExitLabel = document.getElementById('hudExitLabel');
  const hudExitNum = document.getElementById('hudExitNum');
  const hudBrandTitle = document.getElementById('hudBrandTitle');
  const hudFoundCount = document.getElementById('hudFoundCount');
  const hudTimer = document.getElementById('hudTimer');
  const toastEl = document.getElementById('toast');
  const guideBanner = document.getElementById('guideBanner');

  const titleModal = document.getElementById('titleModal');
  const dexModal = document.getElementById('dexModal');
  const clearModal = document.getElementById('clearModal');
  const charGrid = document.getElementById('charGrid');
  const stageSelector = document.getElementById('stageSelector');
  const stage1CountEl = document.getElementById('stage1Count');
  const stage2CountEl = document.getElementById('stage2Count');
  const dexGrid = document.getElementById('dexGrid');
  const dexTitle = document.getElementById('dexTitle');
  const dexProgress = document.getElementById('dexProgress');
  const dexStageTabs = document.getElementById('dexStageTabs');
  const dexFilters = document.getElementById('dexFilters');
  const hintToggle = document.getElementById('hintToggle');

  const btnStart = document.getElementById('btnStart');
  const btnDex = document.getElementById('btnDex');
  const btnDexHud = document.getElementById('btnDexHud');
  const btnDexClose = document.getElementById('btnDexClose');
  const btnResetData = document.getElementById('btnResetData');
  const btnMute = document.getElementById('btnMute');
  const btnTitle = document.getElementById('btnTitle');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const btnClearTitle = document.getElementById('btnClearTitle');

  let currentDexFilter = 'all';
  let currentDexStage = 1;
  let saveData = loadSave();

  function getStageAnomalies(stage = saveData.stage) {
    return stage === 2 ? window.STAGE2_ANOMALIES : window.ANOMALIES;
  }

  function getStageFound(stage = saveData.stage) {
    if (!saveData.foundByStage) saveData.foundByStage = { 1: [], 2: [] };
    if (!Array.isArray(saveData.foundByStage[stage])) saveData.foundByStage[stage] = [];
    return saveData.foundByStage[stage];
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('polandball_exit8_save_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        const f1 = parsed.foundByStage && Array.isArray(parsed.foundByStage[1])
          ? parsed.foundByStage[1]
          : (Array.isArray(parsed.found) ? parsed.found : []);
        const f2 = parsed.foundByStage && Array.isArray(parsed.foundByStage[2])
          ? parsed.foundByStage[2]
          : [];
        const b1 = parsed.bestTimeByStage && typeof parsed.bestTimeByStage[1] === 'number'
          ? parsed.bestTimeByStage[1]
          : (typeof parsed.bestTime === 'number' ? parsed.bestTime : null);
        const b2 = parsed.bestTimeByStage && typeof parsed.bestTimeByStage[2] === 'number'
          ? parsed.bestTimeByStage[2]
          : null;
        return {
          stage: parsed.stage === 2 ? 2 : 1,
          foundByStage: { 1: f1, 2: f2 },
          bestTimeByStage: { 1: b1, 2: b2 },
          selectedBall: parsed.selectedBall || 'poland',
          showHints: parsed.showHints !== false,
          clears: parsed.clears || 0
        };
      }
    } catch (_) {}
    return {
      stage: 1,
      foundByStage: { 1: [], 2: [] },
      bestTimeByStage: { 1: null, 2: null },
      selectedBall: 'poland',
      showHints: true,
      clears: 0
    };
  }

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
    } catch (_) {}
  }

  // Input state
  const keys = { left: false, right: false, shift: false, jump: false };

  // Game state
  const state = {
    mode: 'title', // 'title' | 'playing' | 'transition' | 'clear_walk' | 'cleared'
    exitNum: 0,
    tutorialDone: false,
    currentAnomaly: null,
    lastAnomalyId: null,
    selectedBallId: saveData.selectedBall,
    elapsedRun: 0,
    time: 0,
    cameraX: 0,
    shake: 0,
    fadeAlpha: 0,
    fadeDir: 0,
    fadeCallback: null,
    toastTimer: 0,

    player: {
      x: START_X,
      y: FLOOR_Y - BASE_PLAYER_R,
      vy: 0,
      vx: 0,
      facing: 1,
      grounded: true,
      moving: false,
      stepTimer: 0,
      mood: 'normal'
    },

    walker: {
      x: 4200,
      y: FLOOR_Y - 30,
      speed: 115,
      dir: -1,
      active: true
    },

    anomalyState: {},
    fireworks: [],
    ambientParticles: []
  };

  function getPlayerRadius() {
    const aId = state.currentAnomaly ? state.currentAnomaly.id : null;
    if (aId === 'player_giant' || aId === 's2_player_giant') return 58;
    if (aId === 'player_tiny' || aId === 's2_player_tiny') return 14;
    return BASE_PLAYER_R;
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEW_W * dpr;
    canvas.height = VIEW_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function showToast(msg, type = 'info', duration = 3.2) {
    toastEl.textContent = msg;
    toastEl.className = 'toast show ' + type;
    state.toastTimer = duration;
  }

  function updateHud() {
    const isS2 = saveData.stage === 2;
    const list = getStageAnomalies();
    const found = getStageFound();

    if (hudExitLabel) hudExitLabel.textContent = isS2 ? '号車' : '出口';
    if (hudBrandTitle) hudBrandTitle.textContent = isS2 ? 'ポーランドボール 8番のりば' : 'ポーランドボール 8番出口';
    hudExitNum.textContent = state.exitNum;
    hudFoundCount.textContent = `${found.length} / ${list.length}`;
    hudTimer.textContent = formatTime(state.elapsedRun);

    if (stage1CountEl) stage1CountEl.textContent = `異変 ${getStageFound(1).length} / ${window.ANOMALIES.length}`;
    if (stage2CountEl) stage2CountEl.textContent = `異変 ${getStageFound(2).length} / ${window.STAGE2_ANOMALIES.length}`;

    if (state.mode === 'playing' && state.exitNum === 0 && !state.tutorialDone) {
      guideBanner.textContent = isS2
        ? 'まずは0号車！車内のようすをよく覚えて、右の連結ドアへ進もう →（Shiftでダッシュ）'
        : 'まずは0番出口！長い通路をよく観察して、右の曲がり角へ進もう →（Shiftでダッシュ）';
      guideBanner.classList.remove('hidden');
    } else if (state.mode === 'clear_walk') {
      guideBanner.textContent = isS2
        ? '🎉 8号車に到着！右の8番のりばホームへ降りよう！ →'
        : '🎉 8番出口に到着！右の階段から外の青空へ出よう！ →';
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

  function pickNextAnomaly(exitNum) {
    if (exitNum === 0 && !state.tutorialDone) return null;
    if (exitNum >= 8) return null;

    // 68% anomaly, 32% normal
    if (Math.random() > 0.68) return null;

    const allList = getStageAnomalies();
    const foundList = getStageFound();

    // Until all 120 anomalies in this stage are found, never repeat an already-discovered anomaly!
    const undiscovered = allList.filter(a => !foundList.includes(a.id));
    let pool = undiscovered.length > 0
      ? undiscovered.filter(a => a.id !== state.lastAnomalyId)
      : allList.filter(a => a.id !== state.lastAnomalyId);
    if (pool.length === 0) {
      pool = undiscovered.length > 0 ? undiscovered : allList;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    state.lastAnomalyId = chosen.id;
    return chosen;
  }

  function initParticlesForAnomaly(aId) {
    state.ambientParticles = [];
    const isSnow = aId === 'corridor_snow' || aId === 's2_snow_inside';
    const isBubble = aId === 'corridor_bubbles' || aId === 's2_bubbles_inside';
    const isPlunger = aId === 'falling_plunger' || aId === 's2_plunger_rain';
    if (isSnow || isBubble || isPlunger) {
      const count = isPlunger ? 28 : 75;
      for (let i = 0; i < count; i++) {
        state.ambientParticles.push({
          x: Math.random() * WORLD_W,
          y: CEIL_Y + Math.random() * (FLOOR_Y - CEIL_Y),
          vy: isBubble ? -(24 + Math.random() * 35) : (40 + Math.random() * 65),
          vx: (Math.random() - 0.5) * 30,
          r: isSnow ? 2.5 + Math.random() * 3.5 : 8 + Math.random() * 11,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() * 360
        });
      }
    }
  }

  function setupCorridor(anomaly) {
    state.currentAnomaly = anomaly;
    state.selectedBallId = saveData.selectedBall;
    const aId = anomaly ? anomaly.id : null;
    const pr = getPlayerRadius();

    state.player.x = START_X;
    state.player.y = FLOOR_Y - pr;
    state.player.vy = 0;
    state.player.vx = 0;
    state.player.facing = 1;
    state.player.grounded = true;
    state.player.mood = 'normal';
    state.cameraX = 0;
    state.shake = 0;

    // Walker / Conductor setup
    state.walker.active = true;
    state.walker.x = 4200;
    state.walker.y = FLOOR_Y - 30;
    state.walker.speed = 115;
    state.walker.dir = -1;

    if (aId === 'walker_none' || aId === 's2_cond_none' ||
        aId === 'chase_reichtangle' || aId === 'chase_boulder' ||
        aId === 'chase_alien_king' || aId === 'chase_napoleon' ||
        aId === 's2_chase_reich' || aId === 's2_chase_slime' ||
        aId === 's2_chase_alien' || aId === 's2_chase_napoleon') {
      state.walker.active = false;
    } else if (aId === 'walker_fast' || aId === 's2_cond_fast') {
      state.walker.speed = 420;
      state.walker.x = 4900;
    } else if (aId === 'walker_giant') {
      state.walker.speed = 70;
      state.walker.x = 3900;
    } else if (aId === 'walker_stare' || aId === 'walker_sleeping') {
      state.walker.x = 2750;
      state.walker.speed = 0;
    } else if (aId === 'walker_reverse' || aId === 's2_cond_reverse') {
      state.walker.x = 620;
      state.walker.dir = 1;
      state.walker.speed = 110;
    } else if (aId === 'walker_ussr') {
      state.walker.speed = 95;
      state.walker.x = 3900;
    } else if (aId === 'walker_happy') {
      state.walker.speed = 155;
    } else if (aId === 'doppelganger' || aId === 's2_doppelganger') {
      state.walker.x = 3400;
      state.walker.speed = 110;
    }

    state.anomalyState = {
      flickerDark: false,
      flickerTimer: 0.7,
      knockTimer: 0.5,
      knockShake: 0,
      chaseActive: false,
      chaseX: WORLD_W - 140,
      stalkerActive: false,
      stalkerX: 120,
      ufoX: 4600,
      hussarX: 5200,
      catX: 3500,
      wrongSignText: ['888', '???', '80', '∞'][Math.floor(Math.random() * 4)],
      targetPosterIdx: Math.floor(Math.random() * 5),
      targetDoorIdx: Math.floor(Math.random() * 3),
      targetLightIdx: 2 + Math.floor(Math.random() * 6),
      glitchNum: state.exitNum
    };

    initParticlesForAnomaly(aId);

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

  function resolveChoice(wentForward) {
    const hasAnomaly = !!state.currentAnomaly;
    const isCorrect = wentForward ? !hasAnomaly : hasAnomaly;
    const isS2 = saveData.stage === 2;
    const zeroLabel = isS2 ? '0号車' : '0番出口';

    if (state.exitNum === 0 && !state.tutorialDone && wentForward && !hasAnomaly) {
      state.tutorialDone = true;
    }

    if (isCorrect) {
      window.SoundFX.playCorrect();
      if (hasAnomaly) {
        const a = state.currentAnomaly;
        const foundList = getStageFound();
        const total = getStageAnomalies().length;
        const isNew = !foundList.includes(a.id);
        if (isNew) {
          foundList.push(a.id);
          persistSave();
          if (foundList.length >= total) {
            window.SoundFX.playClearFanfare();
            showToast(`🏆 祝・ステージ${saveData.stage} 全${total}種類の異変を完全コンプリート！！`, 'success', 5.0);
          } else {
            showToast(`✨ 新発見！「${a.name}」(★${a.diff}) を図鑑に登録！ (${foundList.length}/${total})`, 'success', 3.6);
          }
        } else {
          showToast(`👍 ナイス判断！異変「${a.name}」を見抜いた！`, 'success', 2.4);
        }
      } else {
        showToast(isS2 ? '👌 異変なし！次の車両へ進もう！' : '👌 異変なし！次の出口へ進もう！', 'info', 2.0);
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
          showToast(`❌ ${zeroLabel}へ逆戻り… 異変(★${state.currentAnomaly.diff})：${state.currentAnomaly.hint}`, 'danger', 5.0);
        } else {
          showToast(`❌ ${zeroLabel}へ逆戻り… さっきの${isS2 ? '車両' : '通路'}は「異変なし」だったよ！`, 'danger', 3.6);
        }
      } else {
        showToast(`❌ ${zeroLabel}に戻ってしまった…`, 'danger', 2.6);
      }

      startFadeTransition(() => {
        state.exitNum = 0;
        setupCorridor(pickNextAnomaly(0));
      });
    }
  }

  function triggerCaught(reasonText) {
    if (state.mode !== 'playing') return;
    const zeroLabel = saveData.stage === 2 ? '0号車' : '0番出口';
    window.SoundFX.playAlert();
    window.SoundFX.playWrong();
    state.player.mood = 'hurt';
    state.shake = 18;
    showToast(`💥 ${reasonText} ${zeroLabel}に戻された！`, 'danger', 4.2);

    startFadeTransition(() => {
      state.exitNum = 0;
      setupCorridor(pickNextAnomaly(0));
    });
  }

  function triggerGameClear() {
    state.mode = 'cleared';
    window.SoundFX.playClearFanfare();
    saveData.clears += 1;
    const st = saveData.stage;
    if (saveData.bestTimeByStage[st] === null || state.elapsedRun < saveData.bestTimeByStage[st]) {
      saveData.bestTimeByStage[st] = state.elapsedRun;
    }
    persistSave();

    const clearHeading = document.getElementById('clearHeading');
    const clearSub = document.getElementById('clearSub');
    if (clearHeading) {
      clearHeading.textContent = st === 2 ? '8番のりばに到着！電車から脱出できたよ！' : '8番出口から脱出できたよ！';
    }
    if (clearSub) {
      clearSub.textContent = st === 2 ? 'おめでとう！青い空のホームで仲間が待っていたよ！' : 'おめでとう！外の青空がまぶしいね！';
    }

    document.getElementById('clearTimeVal').textContent = formatTime(state.elapsedRun);
    document.getElementById('clearBestVal').textContent = formatTime(saveData.bestTimeByStage[st]);
    document.getElementById('clearDexVal').textContent = `${getStageFound(st).length} / ${getStageAnomalies(st).length}`;
    clearModal.classList.remove('hidden');
    spawnFireworks();
  }

  function spawnFireworks() {
    state.fireworks = [];
    const colors = ['#facc15', '#f43f5e', '#38bdf8', '#4ade80', '#c084fc', '#fb923c'];
    for (let i = 0; i < 65; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 210;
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

    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) toastEl.classList.remove('show');
    }

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 32);
    }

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

    if (state.mode !== 'playing' && state.mode !== 'clear_walk') return;

    if (state.mode === 'playing') {
      state.elapsedRun += dt;
      hudTimer.textContent = formatTime(state.elapsedRun);
    }

    const aId = state.currentAnomaly ? state.currentAnomaly.id : null;
    const p = state.player;
    const pr = getPlayerRadius();

    // Horizontal movement (faster for comfortable 2x long corridor)
    const baseSpeed = keys.shift ? 450 : 285;
    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;
    if (aId === 'player_reverse_ctrl' || aId === 's2_reverse_ctrl') moveDir = -moveDir;

    if (aId === 'player_slippery' || aId === 's2_floor_ice') {
      // Ice physics!
      const targetVx = moveDir * baseSpeed;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 2.2);
    } else {
      p.vx = moveDir * baseSpeed;
    }

    p.x += p.vx * dt;
    p.moving = Math.abs(p.vx) > 20;
    if (moveDir !== 0) {
      p.facing = moveDir;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0 && p.grounded) {
        window.SoundFX.playBounce(keys.shift ? 1.2 : 1.0);
        p.stepTimer = keys.shift ? 0.19 : 0.27;
      }
    } else {
      p.stepTimer = 0.08;
    }

    // Jump physics (with Moon Gravity anomaly!)
    const isMoon = aId === 'player_moon_gravity' || aId === 's2_moon_gravity';
    const gravity = isMoon ? 380 : 1250;
    const jumpPower = isMoon ? -360 : -430;
    if (keys.jump && p.grounded) {
      p.vy = jumpPower;
      p.grounded = false;
      window.SoundFX.playJump();
    }
    p.vy += gravity * dt;
    p.y += p.vy * dt;
    const groundY = FLOOR_Y - pr;
    if (p.y >= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
    }
    if (p.y < CEIL_Y + pr) {
      p.y = CEIL_Y + pr;
      p.vy = Math.max(0, p.vy);
    }

    // Exit triggers
    if (state.mode === 'clear_walk') {
      if (p.x < 90) p.x = 90;
      if (p.x >= WORLD_W - 220) triggerGameClear();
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

    // Smooth camera
    const targetCam = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W * 0.42));
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 8.5);

    // Update NPC Walker / Conductor
    if (state.walker.active) {
      if (aId === 'doppelganger' || aId === 's2_doppelganger') {
        state.walker.x -= p.vx * 0.78 * dt;
        state.walker.x = Math.max(260, Math.min(WORLD_W - 220, state.walker.x));
      } else {
        state.walker.x += state.walker.dir * state.walker.speed * dt;
        if (state.walker.dir < 0 && state.walker.x < -140) state.walker.x = WORLD_W + 140;
        else if (state.walker.dir > 0 && state.walker.x > WORLD_W + 140) state.walker.x = -140;
      }
    }

    // Update ambient particles (snow / bubbles / plungers)
    for (const pt of state.ambientParticles) {
      pt.x += (pt.vx + Math.sin(state.time * 2 + pt.phase) * 18) * dt;
      pt.y += pt.vy * dt;
      if (pt.vy > 0 && pt.y > FLOOR_Y) {
        pt.y = CEIL_Y;
        pt.x = Math.random() * WORLD_W;
      } else if (pt.vy < 0 && pt.y < CEIL_Y) {
        pt.y = FLOOR_Y;
        pt.x = Math.random() * WORLD_W;
      }
    }

    // Special anomaly updates
    const as = state.anomalyState;

    if (aId === 's2_earthquake') {
      state.shake = Math.max(state.shake, 5.5);
    }

    if (aId === 'lights_flicker' || aId === 's2_light_flicker') {
      as.flickerTimer -= dt;
      if (as.flickerTimer <= 0) {
        as.flickerDark = !as.flickerDark;
        as.flickerTimer = as.flickerDark
          ? 0.08 + Math.random() * 0.22
          : 0.35 + Math.random() * 1.0;
        if (as.flickerDark) window.SoundFX.playBuzz();
      }
    }

    if (aId === 'door_knock' || aId === 's2_door_knock') {
      as.knockTimer -= dt;
      as.knockShake = Math.max(0, as.knockShake - dt * 15);
      if (as.knockTimer <= 0) {
        as.knockShake = 6;
        as.knockTimer = 0.22 + (Math.random() < 0.35 ? 0.65 : 0);
        const knockDoorX = saveData.stage === 2 ? window.Stage2Renderer.DOOR_XS[1] : DOOR_XS[1];
        if (Math.abs(p.x - knockDoorX) < 750) window.SoundFX.playKnock();
      }
    }

    if (aId === 'ufo_abduct') {
      as.ufoX -= 130 * dt;
      if (as.ufoX < 280) as.ufoX = WORLD_W - 280;
    }

    if (aId === 'hussar_flyby') {
      as.hussarX -= 290 * dt;
      if (as.hussarX < -200) as.hussarX = WORLD_W + 200;
    }

    if (aId === 'cat_ball' || aId === 's2_cat_ball') {
      as.catX -= 85 * dt;
      if (as.catX < 200) as.catX = WORLD_W - 200;
    }

    if (aId === 'hud_exit_glitch') {
      if (Math.floor(state.time * 12) % 2 === 0) {
        as.glitchNum = Math.floor(Math.random() * 10);
      }
    }

    // Chase anomalies (Stage 1 & Stage 2)
    if (aId === 'chase_reichtangle' || aId === 'chase_boulder' ||
        aId === 'chase_alien_king' || aId === 'chase_napoleon' ||
        aId === 's2_chase_reich' || aId === 's2_chase_slime' ||
        aId === 's2_chase_alien' || aId === 's2_chase_napoleon') {
      if (!as.chaseActive && p.x > 1550) {
        as.chaseActive = true;
        as.chaseX = Math.min(WORLD_W - 100, p.x + 680);
        window.SoundFX.playAlert();
        p.mood = 'hurt';
        const labels = {
          chase_reichtangle: '⚠️ うわっ！ライヒタングルだ！左の入口まで逃げろ！(Shiftでダッシュ)',
          s2_chase_reich: '⚠️ うわっ！ライヒタングル車掌だ！左の車両へ逃げろ！(Shiftでダッシュ)',
          chase_boulder: '⚠️ 巨大スライムボールが転がってきた！左へダッシュ！',
          s2_chase_slime: '⚠️ 車内に巨大スライムボールが転がってきた！左へダッシュ！',
          chase_alien_king: '⚠️ エイリアンキング襲来！左の入口まで逃げろ！(Shiftでダッシュ)',
          s2_chase_alien: '⚠️ エイリアンキングが乗車してきた！左へ逃げろ！(Shiftでダッシュ)',
          chase_napoleon: '⚠️ ナポレオンが突撃してきた！左へ逃げろ！(Shiftでダッシュ)',
          s2_chase_napoleon: '⚠️ ナポレオンが車内を突撃してきた！左へ逃げろ！(Shiftでダッシュ)'
        };
        showToast(labels[aId], 'danger', 3.4);
      }
      if (as.chaseActive) {
        const chaseSpeed = (aId === 'chase_napoleon' || aId === 's2_chase_napoleon') ? 320 : 300;
        as.chaseX -= chaseSpeed * dt;
        state.shake = Math.max(state.shake, 3.0);
        if (Math.abs(as.chaseX - p.x) < 62) {
          const caughtMsg = {
            chase_reichtangle: 'ライヒタングルに捕まった！',
            s2_chase_reich: 'ライヒタングル車掌に捕まった！',
            chase_boulder: '巨大スライムボールに押しつぶされた！',
            s2_chase_slime: '巨大スライムボールに押しつぶされた！',
            chase_alien_king: 'エイリアンキングのビームに当たった！',
            s2_chase_alien: 'エイリアンキングのビームに当たった！',
            chase_napoleon: 'ナポレオンの突撃に吹っ飛ばされた！',
            s2_chase_napoleon: 'ナポレオンの突撃に吹っ飛ばされた！'
          };
          triggerCaught(caughtMsg[aId]);
        }
      }
    }

    if (aId === 'stalker_ball' || aId === 's2_stalker') {
      if (!as.stalkerActive && p.x > 900) {
        as.stalkerActive = true;
        as.stalkerX = Math.max(110, p.x - 420);
      }
      if (as.stalkerActive) {
        if (p.facing === 1 && as.stalkerX < p.x - 20) {
          as.stalkerX += 195 * dt;
          if (Math.abs(p.x - as.stalkerX) < 42) {
            triggerCaught('後ろから謎のボールに「わっ！」と驚かされた！');
          }
        } else if (p.facing === -1 && Math.abs(p.x - as.stalkerX) < 130) {
          as.stalkerX += 70 * dt;
        }
      }
    }
  }

  // ================= RENDERING =================
  function render() {
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    const aId = state.currentAnomaly ? state.currentAnomaly.id : null;

    // Subtle dizzy sway anomaly
    if (aId === 'screen_flip_subtle' || aId === 's2_sway') {
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.rotate(Math.sin(state.time * 1.4) * 0.045);
      ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
    }

    // Screen shake
    if (state.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    const camX = state.cameraX;

    if (saveData.stage === 2) {
      // ===== STAGE 2: SUBWAY TRAIN CAR (8番のりば) =====
      const S2 = window.Stage2Renderer;
      S2.drawTrainBase(ctx, camX, aId, state);
      S2.drawWindows(ctx, camX, aId, state);
      S2.drawDoorsAndLED(ctx, camX, aId, state);
      if (state.mode === 'clear_walk' || state.mode === 'cleared') {
        S2.drawPlatformClear(ctx, camX, state);
      }
      S2.drawSeatsAndPassengers(ctx, camX, aId, state);
      S2.drawCarPropsAndLights(ctx, camX, aId, state);
      S2.drawStrapsAndAds(ctx, camX, aId, state);
      S2.drawStage2CornerZones(ctx, camX, aId, state);

      if (aId === 's2_gift') drawMysteryGift(ctx, camX);
      if (aId === 's2_party') drawBallParty(ctx, camX);
      if (aId === 's2_cat_ball') drawCatBall(ctx, camX);
      if (aId === 's2_stalker' && state.anomalyState.stalkerActive) drawStalkerBall(ctx, camX);

      S2.drawConductor(ctx, camX, aId, state);
    } else {
      // ===== STAGE 1: SUBWAY CORRIDOR (8番出口) =====
      drawCorridorBase(ctx, camX, aId);
      if (state.mode === 'clear_walk' || state.mode === 'cleared') {
        drawExitStairs(ctx, camX);
      }
      if (aId === 'wall_windows') drawWallWindows(ctx, camX);
      if (aId === 'wall_cracks') drawWallCracks(ctx, camX);
      drawDoors(ctx, camX, aId);
      drawRuleBoard(ctx, camX, aId);
      drawPosters(ctx, camX, aId);
      drawSubwayProps(ctx, camX, aId);
      if (aId === 'wall_graffiti') drawWallGraffiti(ctx, camX);
      drawCeilingAndSigns(ctx, camX, aId);
      if (aId === 'ceiling_eyes') drawCeilingEyes(ctx, camX);
      drawCornerZones(ctx, camX, aId);
      if (aId === 'floor_puddle') drawFloorPuddle(ctx, camX);
      if (aId === 'mystery_gift') drawMysteryGift(ctx, camX);
      if (aId === 'ball_party') drawBallParty(ctx, camX);
      if (aId === 'ufo_abduct') drawUFO(ctx, camX);
      if (aId === 'hussar_flyby') drawHussarFlyby(ctx, camX);
      if (aId === 'cat_ball') drawCatBall(ctx, camX);
      if (aId === 'stalker_ball' && state.anomalyState.stalkerActive) drawStalkerBall(ctx, camX);
      if (state.walker.active) drawWalker(ctx, camX, aId);
    }

    // 12. Chasers (shared between Stage 1 & 2)
    if (state.anomalyState.chaseActive) drawChaser(ctx, camX, aId);

    // 13. Player
    drawPlayer(ctx, camX, aId);

    // 14. Ambient particles (snow / bubbles / plungers)
    drawAmbientParticles(ctx, camX, aId);

    // 15. Mini progress indicator bar along top edge of corridor
    drawMiniProgress(ctx);

    // 16. Lighting & color overlays
    drawLightingOverlay(ctx, aId);

    // 17. Clear fireworks
    if (state.mode === 'cleared') {
      for (const p of state.fireworks) {
        if (p.life <= 0) continue;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 18. Fade
    if (state.fadeAlpha > 0.01) {
      ctx.fillStyle = `rgba(15, 23, 42, ${Math.min(1, state.fadeAlpha)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  function drawMiniProgress(ctx) {
    if (state.mode !== 'playing' && state.mode !== 'clear_walk') return;
    const bw = 180;
    const bh = 7;
    const bx = VIEW_W - bw - 14;
    const by = VIEW_H - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fill();
    const ratio = Math.max(0, Math.min(1, state.player.x / WORLD_W));
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(bx + ratio * bw, by + bh / 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawCorridorBase(ctx, camX, aId) {
    // Ceiling
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, VIEW_W, CEIL_Y);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, CEIL_Y - 6, VIEW_W, 6);

    // Wall
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, CEIL_Y, VIEW_W, FLOOR_Y - CEIL_Y);

    // Polka dot wall anomaly
    if (aId === 'wall_polka') {
      const colors = ['#fca5a5', '#93c5fd', '#fde047', '#86efac', '#d8b4fe'];
      const step = 90;
      const startX = -(camX % step);
      for (let x = startX; x < VIEW_W + step; x += step) {
        const colIdx = Math.floor((x + camX) / step);
        for (let row = 0; row < 4; row++) {
          ctx.fillStyle = colors[(Math.abs(colIdx) + row) % colors.length];
          ctx.beginPath();
          ctx.arc(x + (row % 2) * 45, CEIL_Y + 42 + row * 84, 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Tile grid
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

    // Baseboard
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, FLOOR_Y - 14, VIEW_W, 14);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, FLOOR_Y - 2, VIEW_W, 2);

    // Floor
    if (aId === 'floor_red_carpet') {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, FLOOR_Y + 8, VIEW_W, 5);
      ctx.fillRect(0, VIEW_H - 14, VIEW_W, 5);
    } else if (aId === 'player_slippery') {
      const iceGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
      iceGrad.addColorStop(0, '#bae6fd');
      iceGrad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
    } else {
      const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
      floorGrad.addColorStop(0, '#cbd5e1');
      floorGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
    }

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

    // Tactile paving blocks
    const blockY = FLOOR_Y + 34;
    const blockH = 26;
    const segW = 48;
    const sx0 = -(camX % segW);
    const isBlue = aId === 'floor_tactile_blue';

    for (let x = sx0; x < VIEW_W; x += segW) {
      const worldX = x + camX;
      // Missing tactile block section anomaly
      if (aId === 'floor_tactile_missing' && worldX > 1900 && worldX < 3100) {
        continue;
      }

      ctx.fillStyle = isBlue ? '#3b82f6' : '#facc15';
      ctx.fillRect(x, blockY, segW, blockH);
      ctx.strokeStyle = isBlue ? '#1d4ed8' : '#ca8a04';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x, blockY, segW, blockH);

      if (aId === 'floor_faces') {
        const cx = x + segW * 0.5;
        const cy = blockY + blockH * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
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
        ctx.fillStyle = isBlue ? '#60a5fa' : '#eab308';
        for (let r = 0; r < 3; r++) {
          ctx.fillRect(x + 8, blockY + 5 + r * 7, segW - 16, 3);
        }
      }
    }
  }

  function drawWallWindows(ctx, camX) {
    const winXs = [1050, 2150, 3250, 4650];
    for (const wxW of winXs) {
      const wx = wxW - camX;
      if (wx + 120 < 0 || wx > VIEW_W) continue;
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(wx, 142, 110, 120);
      // Fluffy cloud
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(wx + 40, 195, 16, 0, Math.PI * 2);
      ctx.arc(wx + 58, 190, 20, 0, Math.PI * 2);
      ctx.arc(wx + 76, 197, 14, 0, Math.PI * 2);
      ctx.fill();
      // Window frame
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 5;
      ctx.strokeRect(wx, 142, 110, 120);
      ctx.beginPath();
      ctx.moveTo(wx + 55, 142);
      ctx.lineTo(wx + 55, 262);
      ctx.moveTo(wx, 202);
      ctx.lineTo(wx + 110, 202);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawWallCracks(ctx, camX) {
    const crackXs = [620, 1380, 2240, 3140, 4120, 4780];
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    for (const cxW of crackXs) {
      const cx = cxW - camX;
      if (cx < -100 || cx > VIEW_W + 100) continue;
      ctx.beginPath();
      ctx.moveTo(cx, 130);
      ctx.lineTo(cx + 18, 175);
      ctx.lineTo(cx - 12, 220);
      ctx.lineTo(cx + 22, 275);
      ctx.lineTo(cx + 4, 330);
      ctx.moveTo(cx + 18, 175);
      ctx.lineTo(cx + 52, 198);
      ctx.moveTo(cx - 12, 220);
      ctx.lineTo(cx - 45, 245);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFloorPuddle(ctx, camX) {
    const px = 2150 - camX;
    if (px < -180 || px > VIEW_W + 180) return;
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.52)';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, FLOOR_Y + 24, 120, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Reflection sparkle
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.ellipse(px - 36, FLOOR_Y + 20, 28, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMysteryGift(ctx, camX) {
    const gx = 2820 - camX;
    if (gx < -80 || gx > VIEW_W + 80) return;
    const gy = FLOOR_Y - 56;
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    roundRect(ctx, gx - 28, gy, 56, 56, 6);
    ctx.fill();
    ctx.stroke();
    // Yellow ribbon
    ctx.fillStyle = '#facc15';
    ctx.fillRect(gx - 6, gy, 12, 56);
    ctx.fillRect(gx - 28, gy + 22, 56, 12);
    // Bow
    ctx.beginPath();
    ctx.ellipse(gx - 12, gy - 6, 12, 7, -0.3, 0, Math.PI * 2);
    ctx.ellipse(gx + 12, gy - 6, 12, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawBallParty(ctx, camX) {
    const baseX = 2620 - camX;
    if (baseX < -280 || baseX > VIEW_W + 280) return;
    const guests = ['japan', 'usa', 'uk', 'france'];
    guests.forEach((gid, i) => {
      const gx = baseX + i * 74;
      const bounce = Math.abs(Math.sin(state.time * 7 + i * 0.9)) * 28;
      window.PBRenderer.drawBall(ctx, gx, FLOOR_Y - 26 - bounce, 26, gid, {
        mood: 'happy',
        time: state.time + i,
        moving: true
      });
    });
  }

  function drawCornerZones(ctx, camX, aId) {
    const swapped = aId === 'exit_sign_swap';

    // Left corner
    const lx = 0 - camX;
    if (lx + 150 > 0) {
      const lg = ctx.createLinearGradient(lx, 0, lx + 92, 0);
      lg.addColorStop(0, '#0f172a');
      lg.addColorStop(1, '#475569');
      ctx.fillStyle = lg;
      ctx.fillRect(lx, CEIL_Y, 84, FLOOR_Y - CEIL_Y);

      ctx.fillStyle = swapped ? '#4ade80' : '#facc15';
      roundRect(ctx, lx + 12, CEIL_Y + 24, 124, 42, 8);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(swapped ? '← 進む' : '← 引き返す', lx + 74, CEIL_Y + 50);
    }

    // Right corner
    if (state.mode !== 'clear_walk' && state.mode !== 'cleared') {
      const rx = WORLD_W - 92 - camX;
      if (rx < VIEW_W + 40) {
        const rg = ctx.createLinearGradient(rx, 0, rx + 92, 0);
        rg.addColorStop(0, '#475569');
        rg.addColorStop(1, '#0f172a');
        ctx.fillStyle = rg;
        ctx.fillRect(rx, CEIL_Y, 92, FLOOR_Y - CEIL_Y);

        ctx.fillStyle = swapped ? '#facc15' : '#4ade80';
        roundRect(ctx, rx - 42, CEIL_Y + 24, 124, 42, 8);
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(swapped ? '引き返す →' : '進む →', rx + 20, CEIL_Y + 50);
      }
    }
  }

  function drawExitStairs(ctx, camX) {
    const sx = WORLD_W - 420 - camX;
    if (sx > VIEW_W) return;

    const skyGrad = ctx.createLinearGradient(sx, CEIL_Y, sx + 420, FLOOR_Y);
    skyGrad.addColorStop(0, '#38bdf8');
    skyGrad.addColorStop(0.6, '#bae6fd');
    skyGrad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(sx, CEIL_Y, 440, FLOOR_Y - CEIL_Y);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(sx + 200, CEIL_Y);
    ctx.lineTo(sx + 380, CEIL_Y);
    ctx.lineTo(sx + 160, FLOOR_Y);
    ctx.lineTo(sx + 40, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e2e8f0' : '#cbd5e1';
      ctx.fillRect(sx + 120 + i * 32, FLOOR_Y - (i + 1) * 28, 300, 28);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 120 + i * 32, FLOOR_Y - (i + 1) * 28, 300, 28);
    }

    ['japan', 'usa', 'uk'].forEach((cid, i) => {
      window.PBRenderer.drawBall(
        ctx, sx + 190 + i * 68, FLOOR_Y - 75 - i * 44, 24, cid,
        { mood: 'happy', time: state.time + i * 0.4, moving: true, hopFreq: 8 }
      );
    });
  }

  function drawRuleBoard(ctx, camX, aId) {
    const bx = 265 - camX;
    if (bx + 210 < 0 || bx > VIEW_W) return;
    const by = 148, bw = 204, bh = 165;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();

    if (aId === 'rule_board_blank') {
      ctx.restore();
      return;
    }

    ctx.fillStyle = aId === 'rule_board_scary' ? '#7f1d1d' : '#0f172a';
    roundRect(ctx, bx, by, bw, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 14px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(aId === 'rule_board_english' ? 'POLANDBALL RULES' : 'ご案内 / RULES', bx + bw / 2, by + 21);

    ctx.fillStyle = aId === 'rule_board_scary' ? '#dc2626' : '#1e293b';
    ctx.font = '700 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'left';

    let lines = [
      '・異変を見逃さないこと',
      '・異変を見つけたら',
      '　すぐに引き返すこと',
      '・異変が見つからなかったら',
      '　引き返さないこと',
      '・8番出口から外に出ること'
    ];
    if (aId === 'rule_board_scary') {
      lines = [
        '・異変を見ても無視すること',
        '・絶対に引き返さないこと',
        '・ずっとここにいること',
        '・8番出口なんてないよ',
        '・後ろをふりむくな…',
        '・ひきかえすな'
      ];
    } else if (aId === 'rule_board_english') {
      lines = [
        '- Do not overlook anomalies',
        '- If you find anomalies,',
        '  turn back immediately!',
        '- If not, go forward.',
        '- Go out from Exit 8!',
        '  (POLAN CAN INTO EXIT 8)'
      ];
    }

    lines.forEach((line, i) => ctx.fillText(line, bx + 11, by + 54 + i * 18));
    ctx.restore();
  }

  function drawDoors(ctx, camX, aId) {
    if (aId === 'door_none') return;

    const doorPositions = aId === 'door_many'
      ? [640, 1020, 1340, 1880, 2240, 2760, 3120, 3660, 4040, 4560, 4800, 5020]
      : DOOR_XS;

    doorPositions.forEach((worldX, idx) => {
      const dx = worldX - camX;
      if (dx + 110 < 0 || dx > VIEW_W) return;

      const isTiny = (aId === 'door_tiny' && idx === state.anomalyState.targetDoorIdx);
      const dw = isTiny ? 38 : 78;
      const dh = isTiny ? 86 : 186;
      const dy = FLOOR_Y - dh;

      let shakeX = 0;
      if (aId === 'door_knock' && idx === 1) {
        shakeX = Math.sin(state.time * 65) * state.anomalyState.knockShake;
      }

      ctx.save();
      ctx.translate(dx + shakeX, dy);

      ctx.fillStyle = '#64748b';
      ctx.fillRect(-4, -4, dw + 8, dh + 4);

      if (aId === 'door_open_dark' && idx === state.anomalyState.targetDoorIdx) {
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, dw, dh);
      } else if (aId === 'door_peek' && idx === 1) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, dw, dh);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, 34, dh);
        ctx.clip();
        window.PBRenderer.drawBall(ctx, 26, dh - 64, 24, 'finland', {
          mood: 'normal', lookX: -0.2, time: state.time, moving: false
        });
        ctx.restore();
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(30, 0, dw - 30, dh);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(30, 0, dw - 30, dh);
      } else {
        const isRed = (aId === 'door_red' && idx === state.anomalyState.targetDoorIdx);
        ctx.fillStyle = isRed ? '#dc2626' : '#94a3b8';
        ctx.fillRect(0, 0, dw, dh);
        ctx.strokeStyle = isRed ? '#7f1d1d' : '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, dw, dh);

        if (!isTiny) {
          ctx.strokeStyle = isRed ? '#991b1b' : '#64748b';
          ctx.strokeRect(10, 14, dw - 20, 70);
          ctx.fillStyle = isRed ? '#7f1d1d' : '#475569';
          for (let v = 0; v < 4; v++) ctx.fillRect(14, dh - 44 + v * 7, dw - 28, 3);
        }

        // Handle (left side if door_handle_left anomaly!)
        const handleX = aId === 'door_handle_left' ? 8 : dw - (isTiny ? 12 : 18);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.8;
        roundRect(ctx, handleX, dh * 0.52, isTiny ? 6 : 10, isTiny ? 12 : 20, 3);
        ctx.fill();
        ctx.stroke();
      }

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
    const list = aId === 'poster_6th' ? [...POSTER_XS, 4860] : POSTER_XS;

    list.forEach((worldX, idx) => {
      const isGiant = (aId === 'poster_giant' && idx === state.anomalyState.targetPosterIdx);
      const pw = isGiant ? 210 : 126;
      const ph = isGiant ? 320 : 172;
      const px = worldX - pw / 2 - camX;
      let py = isGiant ? CEIL_Y + 14 : 144;

      if (aId === 'poster_moving' && idx === state.anomalyState.targetPosterIdx) {
        py += Math.sin(state.time * 2.5) * 42;
      }

      if (px + pw < -40 || px > VIEW_W + 40) return;

      ctx.save();
      // Center transform for upside-down or tilted anomalies
      ctx.translate(px + pw / 2, py + ph / 2);
      if (aId === 'poster_upside_down' && idx === state.anomalyState.targetPosterIdx) {
        ctx.rotate(Math.PI);
      } else if (aId === 'poster_tilted') {
        ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.16);
      }
      ctx.translate(-pw / 2, -ph / 2);

      // Shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      roundRect(ctx, 4, 5, pw, ph, 6);
      ctx.fill();

      // Frame
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      roundRect(ctx, 0, 0, pw, ph, 6);
      ctx.fill();
      ctx.stroke();

      if (aId === 'poster_missing' && idx === state.anomalyState.targetPosterIdx) {
        ctx.restore();
        return;
      }

      ctx.beginPath();
      roundRect(ctx, 4, 4, pw - 8, ph - 8, 4);
      ctx.clip();
      ctx.scale(pw / 126, ph / 172);

      if (aId === 'poster_all_poland') {
        drawPosterPolandFace(ctx);
      } else {
        // Poster swap anomaly swaps #1 (ramen) and #2 (tea)
        let typeIdx = idx;
        if (aId === 'poster_swap') {
          if (idx === 1) typeIdx = 2;
          else if (idx === 2) typeIdx = 1;
        }
        switch (typeIdx) {
          case 0:
            drawPosterSpace(ctx, aId === 'poster_space', aId === 'poster_moon_cheese');
            break;
          case 1:
            drawPosterRamen(ctx, aId === 'poster_ramen_empty', aId === 'poster_ramen_giant_egg');
            break;
          case 2:
            drawPosterTea(ctx, aId === 'poster_coffee', aId === 'poster_tea_time_wrong');
            break;
          case 3:
            drawPosterTrain(ctx, aId === 'poster_train_delay');
            break;
          case 4:
            drawPosterSecurity(ctx, worldX, aId === 'poster_eye_follow', aId === 'poster_blink');
            break;
          default:
            drawPosterPolandFace(ctx);
            break;
        }
      }
      ctx.restore();
    });
  }

  function drawPosterPolandFace(ctx) {
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(0, 0, 126, 172);
    window.PBRenderer.drawBall(ctx, 63, 88, 38, 'poland', { mood: 'normal', time: state.time });
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POLAN!!', 63, 152);
  }

  function drawPosterSpace(ctx, isSpaceSuccess, isMoonCheese) {
    ctx.fillStyle = isSpaceSuccess ? '#0f172a' : '#1e3a8a';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#fef08a';
    [[20, 24], [98, 32], [35, 62], [108, 76], [62, 18]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    });

    if (isSpaceSuccess) {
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
      ctx.fillText('うちゅうへ', 63, 32);
      ctx.fillText('いけたよ!!', 63, 48);
    } else {
      if (isMoonCheese) {
        // Wedge of Swiss cheese instead of round moon!
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(76, 52);
        ctx.lineTo(114, 52);
        ctx.lineTo(106, 26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ca8a04';
        ctx.beginPath();
        ctx.arc(96, 44, 3.5, 0, Math.PI * 2);
        ctx.arc(105, 42, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(96, 44, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      window.PBRenderer.drawBall(ctx, 56, 106, 26, 'poland', { mood: 'normal', lookX: 0.2, lookY: -0.15 });
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('うちゅうへ', 63, 24);
      ctx.fillText('いけるかな？', 63, 154);
    }
  }

  function drawPosterRamen(ctx, isEmpty, isMega) {
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 126, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEmpty ? 'からっぽ…' : isMega ? 'メガ盛り！！' : 'うまいラーメン', 63, 22);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(63, 122, 34, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (isMega) {
      // Huge overflowing mountain of noodles!
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(63, 114, 36, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(46, 98, 9, 0, Math.PI * 2);
      ctx.arc(80, 98, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(46, 98, 5, 0, Math.PI * 2);
      ctx.arc(80, 98, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (!isEmpty) {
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
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(63, 122, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    window.PBRenderer.drawBall(ctx, 63, isMega ? 62 : 74, 21, 'japan', {
      mood: isEmpty ? 'hurt' : 'happy', time: state.time
    });
  }

  function drawPosterTea(ctx, isCoffee, isWrongTime) {
    ctx.fillStyle = isCoffee ? '#451a03' : '#ecfdf5';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = isCoffee ? '#fbbf24' : '#065f46';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isCoffee ? 'COFFEE TIME!' : 'TEA TIME', 63, 26);
    ctx.fillStyle = isWrongTime ? '#dc2626' : (isCoffee ? '#fbbf24' : '#065f46');
    ctx.font = '800 11px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText(isWrongTime ? '3:33 AM' : '3:00 PM', 63, 44);

    window.PBRenderer.drawBall(ctx, 63, 94, 25, 'uk', {
      mood: isCoffee ? 'angry' : 'normal', time: state.time
    });

    ctx.fillStyle = isCoffee ? '#78350f' : '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    roundRect(ctx, 44, 130, 38, 26, 5);
    ctx.fill();
    ctx.stroke();
  }

  function drawPosterTrain(ctx, isDelayed) {
    ctx.fillStyle = isDelayed ? '#fef2f2' : '#eff6ff';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = isDelayed ? '#dc2626' : '#1d4ed8';
    ctx.fillRect(0, 0, 126, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isDelayed ? '999分 おくれ！' : 'S-BAHN 地下鉄', 63, 20);

    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    roundRect(ctx, 20, 46, 86, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isDelayed ? '#ef4444' : '#38bdf8';
    ctx.fillRect(28, 54, 28, 18);
    ctx.fillRect(66, 54, 28, 18);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(20, 78, 86, 6);

    window.PBRenderer.drawBall(ctx, 63, 128, 22, 'germany', {
      mood: isDelayed ? 'hurt' : 'normal', time: state.time
    });
  }

  function drawPosterSecurity(ctx, worldX, eyeFollow, eyeBlink) {
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, 126, 172);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 126, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('防犯カメラ作動中', 63, 20);

    const blinkingNow = eyeBlink && (state.time % 2.4 > 2.18);
    if (blinkingNow) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(24, 92);
      ctx.quadraticCurveTo(63, 108, 102, 92);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(63, 92, 42, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      let px = 0, py = 0;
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
    }

    ctx.fillStyle = '#1e293b';
    ctx.font = '800 11px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText('SECURITY CAM', 63, 148);
  }

  // ================= SUBWAY PROPS & FURNITURE =================
  function drawSubwayProps(ctx, camX, aId) {
    drawRouteMap(ctx, camX, aId);
    drawWallClocks(ctx, camX, aId);
    drawSecurityCameras(ctx, camX, aId);
    drawExitLights(ctx, camX, aId);
    drawExtinguishers(ctx, camX, aId);
    drawVendingMachines(ctx, camX, aId);
    drawTrashBins(ctx, camX, aId);
    drawBenches(ctx, camX, aId);
  }

  function drawRouteMap(ctx, camX, aId) {
    const mx = ROUTEMAP_X - camX;
    if (mx + 220 < 0 || mx - 20 > VIEW_W) return;
    const my = 152, mw = 196, mh = 112;
    const glitch = aId === 'routemap_glitch';

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    roundRect(ctx, mx, my, mw, mh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = glitch ? '#dc2626' : '#0284c7';
    roundRect(ctx, mx, my, mw, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(glitch ? 'ループ線（でられない）' : 'ポーランドボール地下鉄線', mx + mw / 2, my + 18);

    // Line bar
    ctx.strokeStyle = glitch ? '#dc2626' : '#facc15';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(mx + 22, my + 60);
    ctx.lineTo(mx + mw - 22, my + 60);
    ctx.stroke();

    // Station dots
    const stations = glitch ? ['8', '8', '8', '8', '∞'] : ['0', '2', '4', '6', '8'];
    stations.forEach((st, i) => {
      const sx = mx + 24 + i * 37;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(sx, my + 60, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 10px "M PLUS Rounded 1c", sans-serif';
      ctx.fillText(st, sx, my + 64);
    });

    ctx.fillStyle = glitch ? '#dc2626' : '#475569';
    ctx.font = '800 11px "M PLUS Rounded 1c", sans-serif';
    ctx.fillText(glitch ? 'ずっと ループ ちゅう…' : '現在地：地下通路 → 8番出口', mx + mw / 2, my + 96);
    ctx.restore();
  }

  function drawWallClocks(ctx, camX, aId) {
    CLOCK_XS.forEach((cxW, idx) => {
      const cx = cxW - camX;
      if (cx < -130 || cx > VIEW_W + 130) return;
      const isGiant = (aId === 'clock_giant' && idx === 0);
      const r = isGiant ? 88 : 28;
      const cy = isGiant ? 210 : 148;

      ctx.save();
      ctx.fillStyle = aId === 'clock_blood_red' ? '#dc2626' : '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = isGiant ? 6 : 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tick marks
      ctx.strokeStyle = aId === 'clock_blood_red' ? '#fef2f2' : '#334155';
      ctx.lineWidth = isGiant ? 3 : 1.5;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r * 0.78, cy + Math.sin(ang) * r * 0.78);
        ctx.lineTo(cx + Math.cos(ang) * r * 0.92, cy + Math.sin(ang) * r * 0.92);
        ctx.stroke();
      }

      // Hands
      const speedMul = aId === 'clock_fast' ? 14 : 0.15;
      const minAng = state.time * speedMul - Math.PI / 2;
      const hrAng = state.time * speedMul * 0.12 - Math.PI / 4;
      ctx.strokeStyle = aId === 'clock_blood_red' ? '#ffffff' : '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineWidth = isGiant ? 6 : 2.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(hrAng) * r * 0.5, cy + Math.sin(hrAng) * r * 0.5);
      ctx.stroke();

      ctx.lineWidth = isGiant ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(minAng) * r * 0.74, cy + Math.sin(minAng) * r * 0.74);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawSecurityCameras(ctx, camX, aId) {
    const isRedFollow = aId === 'camera_red_follow';
    CAM_XS.forEach((cxW) => {
      const cx = cxW - camX;
      if (cx < -60 || cx > VIEW_W + 60) return;

      ctx.save();
      // Mount bracket
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 5, CEIL_Y, 10, 16);

      // Aim angle (locks onto player when anomaly!)
      let aim = 0.35;
      if (isRedFollow) {
        aim = Math.atan2(state.player.y - (CEIL_Y + 20), state.player.x - cxW);
      }
      ctx.translate(cx, CEIL_Y + 20);
      ctx.rotate(aim);

      // Camera body
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      roundRect(ctx, -12, -9, 30, 18, 4);
      ctx.fill();
      ctx.stroke();

      // Lens
      ctx.fillStyle = isRedFollow ? '#dc2626' : '#0f172a';
      ctx.fillRect(16, -6, 6, 12);

      // Status LED (normal: soft green blink, anomaly: bright glowing red!)
      const ledOn = isRedFollow || Math.floor(state.time * 2) % 2 === 0;
      if (ledOn) {
        ctx.fillStyle = isRedFollow ? '#ef4444' : '#22c55e';
        ctx.beginPath();
        ctx.arc(8, -4, isRedFollow ? 3.8 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawExitLights(ctx, camX, aId) {
    const isRedRun = aId === 'exit_light_run';
    const isBall = aId === 'exit_light_ball';

    EXITLIGHT_XS.forEach((exW) => {
      const ex = exW - camX;
      if (ex < -70 || ex > VIEW_W + 70) return;
      const ew = 68, eh = 30;
      const ey = CEIL_Y + 12;

      ctx.save();
      ctx.fillStyle = isRedRun ? '#dc2626' : '#16a34a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      roundRect(ctx, ex - ew / 2, ey, ew, eh, 4);
      ctx.fill();
      ctx.stroke();

      if (isBall) {
        window.PBRenderer.drawBall(ctx, ex, ey + eh / 2, 10, 'poland', { mood: 'happy', time: state.time });
      } else {
        // Simple running person pictogram
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        const dir = isRedRun ? -1 : 1;
        ctx.beginPath();
        ctx.arc(ex + dir * 2, ey + 9, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ex + dir * 2, ey + 13);
        ctx.lineTo(ex - dir * 2, ey + 21);
        ctx.lineTo(ex + dir * 6, ey + 26);
        ctx.moveTo(ex - dir * 2, ey + 21);
        ctx.lineTo(ex - dir * 9, ey + 25);
        ctx.moveTo(ex + dir * 1, ey + 15);
        ctx.lineTo(ex + dir * 9, ey + 17);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawExtinguishers(ctx, camX, aId) {
    EXT_XS.forEach((exW, idx) => {
      const ex = exW - camX;
      if (ex < -80 || ex > VIEW_W + 80) return;

      // Wall sign plate "消火器"
      ctx.save();
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      roundRect(ctx, ex - 22, FLOOR_Y - 122, 44, 20, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 10px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('消火器', ex, FLOOR_Y - 108);

      if (aId === 'extinguisher_missing' && idx === 0) {
        ctx.restore();
        return;
      }

      const scale = (aId === 'extinguisher_giant' && idx === 0) ? 2.4 : 1;
      const bodyColor = aId === 'extinguisher_blue' ? '#2563eb' : '#dc2626';

      ctx.translate(ex, FLOOR_Y);
      ctx.scale(scale, scale);

      // Tank
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      roundRect(ctx, -12, -52, 24, 52, 7);
      ctx.fill();
      ctx.stroke();
      // White label stripe
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -34, 20, 12);
      // Nozzle & handle
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-4, -60, 8, 9);
      ctx.beginPath();
      ctx.moveTo(4, -56);
      ctx.quadraticCurveTo(18, -56, 16, -24);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawVendingMachines(ctx, camX, aId) {
    VENDING_XS.forEach((vxW, idx) => {
      const vx = vxW - camX;
      if (vx + 110 < 0 || vx - 20 > VIEW_W) return;
      const vw = 96, vh = 176;
      const vy = FLOOR_Y - vh;

      const shakeX = (aId === 'vending_shaking' && idx === 0) ? Math.sin(state.time * 55) * 4.5 : 0;
      const isRed = (aId === 'vending_red' && idx === 0);

      ctx.save();
      ctx.translate(vx + shakeX, vy);

      // Body
      ctx.fillStyle = isRed ? '#dc2626' : '#2563eb';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      roundRect(ctx, 0, 0, vw, vh, 8);
      ctx.fill();
      ctx.stroke();

      // Showcase window
      ctx.fillStyle = '#f8fafc';
      roundRect(ctx, 8, 12, vw - 16, 84, 5);
      ctx.fill();
      ctx.stroke();

      // Drinks OR Polandballs inside!
      if (aId === 'vending_ball_inside' && idx === 0) {
        const balls = ['poland', 'japan', 'usa', 'uk', 'france', 'italy'];
        balls.forEach((bid, bIdx) => {
          const col = bIdx % 3;
          const row = Math.floor(bIdx / 3);
          window.PBRenderer.drawBall(ctx, 22 + col * 26, 36 + row * 38, 11, bid, {
            mood: 'happy', time: state.time + bIdx
          });
        });
      } else {
        const canColors = ['#ef4444', '#facc15', '#38bdf8', '#4ade80'];
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 4; col++) {
            ctx.fillStyle = canColors[(row + col) % canColors.length];
            roundRect(ctx, 14 + col * 18, 20 + row * 38, 12, 22, 3);
            ctx.fill();
            // Price button / sold out lamp
            ctx.fillStyle = aId === 'vending_soldout' ? '#dc2626' : '#22c55e';
            ctx.fillRect(14 + col * 18, 45 + row * 38, 12, 5);
          }
        }
      }

      // Label bar
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(aId === 'vending_soldout' ? 'ぜんぶ売切' : 'DRINK', vw / 2, 116);

      // Pickup flap
      ctx.fillStyle = '#1e293b';
      roundRect(ctx, 12, 126, vw - 24, 34, 5);
      ctx.fill();

      ctx.restore();
    });
  }

  function drawTrashBins(ctx, camX, aId) {
    TRASH_XS.forEach((txW, idx) => {
      const tx = txW - camX;
      if (tx < -60 || tx > VIEW_W + 60) return;
      const bw = 44, bh = 58;
      const by = FLOOR_Y - bh;

      ctx.save();
      ctx.translate(tx, by);

      // Overflowing trash anomaly
      if (aId === 'trash_overflow' && idx === 0) {
        const colors = ['#ef4444', '#38bdf8', '#facc15', '#4ade80', '#e2e8f0'];
        [[-14, -8], [-2, -16], [12, -10], [22, -4], [-20, 48], [48, 50]].forEach(([ox, oy], i) => {
          ctx.fillStyle = colors[i % colors.length];
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(bw / 2 + ox, oy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }

      // Peeking Swedenball anomaly
      if (aId === 'trash_peek' && idx === 0) {
        window.PBRenderer.drawBall(ctx, bw / 2, -6 + Math.sin(state.time * 3) * 3, 18, 'sweden', {
          mood: 'normal', lookX: -0.15, time: state.time
        });
      }

      // Bin body
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      roundRect(ctx, 0, 0, bw, bh, 5);
      ctx.fill();
      ctx.stroke();
      // Top slot
      ctx.fillStyle = '#334155';
      roundRect(ctx, 8, 8, bw - 16, 12, 4);
      ctx.fill();
      // Recycle stripe
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(6, 28, bw - 12, 8);
      ctx.restore();
    });
  }

  function drawBenches(ctx, camX, aId) {
    BENCH_XS.forEach((bxW, idx) => {
      if (aId === 'bench_missing' && idx === 0) return;

      const isLong = (aId === 'bench_long' && idx === 0);
      const isUpsideDown = (aId === 'bench_upside_down' && idx === 0);
      const bw = isLong ? 270 : 124;
      const bh = 52;
      const bx = bxW - bw / 2 - camX;
      if (bx + bw < -30 || bx > VIEW_W + 30) return;

      ctx.save();
      ctx.translate(bx + bw / 2, FLOOR_Y - bh / 2);
      if (isUpsideDown) ctx.scale(1, -1);
      ctx.translate(-bw / 2, -bh / 2);

      // Iron legs
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 12, 8, bh - 12);
      ctx.fillRect(bw - 18, 12, 8, bh - 12);

      // Wooden backrest
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      roundRect(ctx, 0, 0, bw, 16, 4);
      ctx.fill();
      ctx.stroke();

      // Wooden seat
      ctx.fillStyle = '#f59e0b';
      roundRect(ctx, -4, 24, bw + 8, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Sitting Switzerlandball anomaly!
      if (aId === 'bench_poland_sit' && idx === 0) {
        window.PBRenderer.drawBall(ctx, bx + bw / 2, FLOOR_Y - 46, 24, 'swiss_ball', {
          mood: 'happy', time: state.time, moving: false
        });
      }
    });
  }

  function drawWallGraffiti(ctx, camX) {
    const items = [
      { x: 960, y: 170, text: 'ひきかえせ！', color: '#dc2626', rot: -0.08 },
      { x: 2040, y: 230, text: 'ポーランドは宇宙に行ける', color: '#2563eb', rot: 0.05 },
      { x: 3200, y: 190, text: 'うしろをみるな…', color: '#dc2626', rot: -0.05 },
      { x: 4600, y: 250, text: '8ばん出口はどこ？', color: '#7c3aed', rot: 0.07 }
    ];
    for (const g of items) {
      const gx = g.x - camX;
      if (gx < -240 || gx > VIEW_W + 240) continue;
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
    // 10 fluorescent lights
    LIGHT_XS.forEach((lxWorld, i) => {
      const lx = lxWorld - camX;
      if (lx + 130 < 0 || lx - 130 > VIEW_W) return;

      const isOut = (aId === 'lights_one_out' && i === state.anomalyState.targetLightIdx);
      const isFalling = (aId === 'lights_falling' && i === state.anomalyState.targetLightIdx);

      let bulbColor = '#ffffff';
      let glowColor = 'rgba(254, 249, 195, 0.22)';
      if (isOut || (aId === 'lights_flicker' && state.anomalyState.flickerDark)) {
        bulbColor = '#334155';
        glowColor = 'rgba(0,0,0,0)';
      } else if (aId === 'lights_rainbow') {
        const hue = (state.time * 120 + i * 45) % 360;
        bulbColor = `hsl(${hue}, 95%, 65%)`;
        glowColor = `hsla(${hue}, 95%, 65%, 0.25)`;
      } else if (aId === 'lights_red') {
        bulbColor = '#ef4444';
        glowColor = 'rgba(239, 68, 68, 0.25)';
      }

      if (!isFalling) {
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.moveTo(lx - 58, CEIL_Y);
        ctx.lineTo(lx + 58, CEIL_Y);
        ctx.lineTo(lx + 120, FLOOR_Y);
        ctx.lineTo(lx - 120, FLOOR_Y);
        ctx.closePath();
        ctx.fill();
      }

      ctx.save();
      if (isFalling) {
        ctx.translate(lx - 56, CEIL_Y - 6);
        ctx.rotate(0.45 + Math.sin(state.time * 3) * 0.08);
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 0, 124, 12);
        ctx.fillStyle = bulbColor;
        ctx.fillRect(6, 5, 112, 7);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx - 62, CEIL_Y - 12, 124, 12);
        ctx.fillStyle = bulbColor;
        ctx.fillRect(lx - 56, CEIL_Y - 7, 112, 7);
      }
      ctx.restore();
    });

    // Hanging yellow subway exit signs
    SIGN_XS.forEach((sxWorld) => {
      const sx = sxWorld - camX;
      if (sx + 130 < 0 || sx - 130 > VIEW_W) return;

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - 50, 0);
      ctx.lineTo(sx - 50, 32);
      ctx.moveTo(sx + 50, 0);
      ctx.lineTo(sx + 50, 32);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, 49);
      if (aId === 'sign_upside_down') ctx.rotate(Math.PI);

      let bg = '#facc15';
      let fg = '#0f172a';
      if (aId === 'sign_help') { bg = '#ef4444'; fg = '#ffffff'; }
      else if (aId === 'sign_color_blue') { bg = '#3b82f6'; fg = '#ffffff'; }

      ctx.fillStyle = bg;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      roundRect(ctx, -96, -23, 192, 46, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = fg;
      ctx.font = '900 18px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';

      if (aId === 'sign_help') {
        ctx.fillText('ひきかえせ ひきかえせ', 0, 7);
      } else if (aId === 'sign_wrong_num') {
        ctx.fillText(`出口  ${state.anomalyState.wrongSignText}  →`, 0, 7);
      } else if (aId === 'hud_exit_glitch') {
        ctx.fillText(`出口  ${state.anomalyState.glitchNum}  →`, 0, 7);
      } else if (aId === 'sign_arrow_left') {
        ctx.fillText(`←  出口  ${state.exitNum}`, 0, 7);
      } else {
        ctx.fillText(`出口  ${state.exitNum}  →`, 0, 7);
      }
      ctx.restore();
    });
  }

  function drawCeilingEyes(ctx, camX) {
    const eyeXs = [820, 1520, 2220, 2920, 3620, 4320];
    for (const exW of eyeXs) {
      const ex = exW - camX;
      if (ex < -60 || ex > VIEW_W + 60) continue;
      ctx.fillStyle = '#0f172a';
      roundRect(ctx, ex - 34, CEIL_Y - 10, 68, 22, 10);
      ctx.fill();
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
    ctx.fillStyle = 'rgba(74, 222, 128, 0.24)';
    ctx.beginPath();
    ctx.moveTo(ux - 24, uy + 14);
    ctx.lineTo(ux + 24, uy + 14);
    ctx.lineTo(ux + 68, FLOOR_Y);
    ctx.lineTo(ux - 68, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    window.PBRenderer.drawBall(ctx, ux, uy - 12, 18, 'alien_ball', { mood: 'happy', time: state.time });
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ux, uy - 4, 28, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(ux, uy + 4, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawHussarFlyby(ctx, camX) {
    const hx = state.anomalyState.hussarX - camX;
    const hy = 185 + Math.sin(state.time * 5) * 20;
    if (hx < -140 || hx > VIEW_W + 140) return;
    window.PBRenderer.drawBall(ctx, hx, hy, 44, 'boss_hussar', {
      mood: 'happy', lookX: -0.2, time: state.time, moving: true
    });
  }

  function drawCatBall(ctx, camX) {
    const cx = state.anomalyState.catX - camX;
    const cy = FLOOR_Y - 24;
    if (cx < -80 || cx > VIEW_W + 80) return;
    ctx.save();
    // Cute cat ears
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 6, cy - 20);
      ctx.lineTo(cx + side * 20, cy - 38);
      ctx.lineTo(cx + side * 24, cy - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    window.PBRenderer.drawBall(ctx, cx, cy, 24, 'poland', { mood: 'happy', lookX: -0.2, time: state.time, moving: true });
    ctx.fillStyle = '#ea580c';
    ctx.font = '900 13px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('にゃー♪', cx, cy - 42);
    ctx.restore();
  }

  function drawStalkerBall(ctx, camX) {
    const sx = state.anomalyState.stalkerX - camX;
    const sy = FLOOR_Y - 28;
    if (sx < -80 || sx > VIEW_W + 80) return;

    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

  function drawChaser(ctx, camX, aId) {
    const cx = state.anomalyState.chaseX - camX;
    if (cx < -220 || cx > VIEW_W + 220) return;

    if (aId === 'chase_reichtangle' || aId === 's2_chase_reich') {
      const rw = 104, rh = 246, ry = FLOOR_Y - rh;
      ctx.save();
      ctx.translate(cx, ry + rh / 2);
      ctx.rotate(Math.sin(state.time * 18) * 0.04);
      ctx.translate(-rw / 2, -rh / 2);
      ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, rw, rh / 3);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, rh / 3, rw, rh / 3);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(0, (rh / 3) * 2, rw, rh / 3);
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, rw, rh);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(26, 36, 12, 12); ctx.fillRect(66, 36, 12, 12);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5;
      roundRect(ctx, -20, -44, 144, 34, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.font = '900 15px "M PLUS Rounded 1c", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Guten Tag...', rw / 2, -22);
      ctx.restore();
    } else if (aId === 'chase_boulder' || aId === 's2_chase_slime') {
      ctx.save();
      ctx.translate(cx, FLOOR_Y - 76);
      ctx.rotate(-state.time * 6);
      window.PBRenderer.drawBall(ctx, 0, 0, 76, 'slime_ball', { mood: 'angry', time: state.time });
      ctx.restore();
    } else if (aId === 'chase_alien_king' || aId === 's2_chase_alien') {
      window.PBRenderer.drawBall(ctx, cx, FLOOR_Y - 68, 66, 'boss_alien_king', {
        mood: 'angry', lookX: -0.22, time: state.time, moving: true
      });
    } else if (aId === 'chase_napoleon' || aId === 's2_chase_napoleon') {
      window.PBRenderer.drawBall(ctx, cx, FLOOR_Y - 56, 56, 'boss_napoleon', {
        mood: 'angry', lookX: -0.22, time: state.time, moving: true, hopFreq: 18
      });
    }
  }

  function drawWalker(ctx, camX, aId) {
    const wx = state.walker.x - camX;
    if (wx < -240 || wx > VIEW_W + 240) return;

    if (aId === 'walker_tiny_parade') {
      for (let i = 0; i < 5; i++) {
        window.PBRenderer.drawBall(ctx, wx + i * 38, FLOOR_Y - 14, 14, 'germany', {
          mood: 'normal', lookX: -0.2, time: state.time + i * 0.25, moving: true, hopFreq: 13
        });
      }
      return;
    }

    if (aId === 'walker_twins') {
      for (const ox of [-22, 26]) {
        window.PBRenderer.drawBall(ctx, wx + ox, FLOOR_Y - 30, 30, 'germany', {
          mood: 'normal', lookX: -0.2, time: state.time, moving: true
        });
      }
      return;
    }

    if (aId === 'walker_stack') {
      for (let i = 0; i < 3; i++) {
        window.PBRenderer.drawBall(ctx, wx, FLOOR_Y - 26 - i * 48, 26, 'germany', {
          mood: 'normal', lookX: -0.2, time: state.time + i * 0.2, moving: true
        });
      }
      return;
    }

    if (aId === 'flag_upside_down' || aId === 'walker_upside_flag') {
      ctx.save();
      ctx.translate(wx, FLOOR_Y - 30);
      const hop = Math.abs(Math.sin(state.time * 10)) * 8;
      ctx.translate(0, -hop);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.clip();
      if (aId === 'flag_upside_down') {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-32, -32, 64, 32);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(-32, 0, 64, 32);
      } else {
        // Upside-down Germany (Gold-Red-Black instead of Black-Red-Gold!)
        ctx.fillStyle = '#facc15'; ctx.fillRect(-32, -32, 64, 21);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(-32, -11, 64, 22);
        ctx.fillStyle = '#111827'; ctx.fillRect(-32, 11, 64, 22);
      }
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
    let r = 30;
    let mood = 'normal';
    let lookX = state.walker.dir * 0.2;
    let moving = true;
    let hopFreq = 10;
    let extraY = 0;

    if (aId === 'walker_giant') { r = 108; hopFreq = 5; }
    else if (aId === 'walker_fast') { hopFreq = 22; mood = 'angry'; }
    else if (aId === 'walker_stare') { moving = false; lookX = state.player.x < state.walker.x ? -0.22 : 0.22; mood = 'angry'; }
    else if (aId === 'walker_sleeping') { moving = false; mood = 'happy'; }
    else if (aId === 'walker_ussr') { ballId = 'boss_ussr'; r = 44; }
    else if (aId === 'walker_happy') { mood = 'happy'; extraY = -Math.abs(Math.sin(state.time * 7)) * 48; }
    else if (aId === 'walker_floating') { extraY = -85 + Math.sin(state.time * 4) * 14; moving = false; }
    else if (aId === 'walker_france') { ballId = 'france'; }
    else if (aId === 'walker_usa') { ballId = 'usa'; }
    else if (aId === 'walker_japan') { ballId = 'japan'; }
    else if (aId === 'walker_israel') { ballId = 'israel_cube'; }
    else if (aId === 'walker_viking') { ballId = 'viking_ball'; }
    else if (aId === 'walker_mummy') { ballId = 'egypt_mummy'; }
    else if (aId === 'walker_pirate') { ballId = 'pirate_ball'; }
    else if (aId === 'doppelganger') { ballId = saveData.selectedBall; moving = state.player.moving; lookX = -state.player.facing * 0.2; }

    const wy = FLOOR_Y - r + extraY;

    ctx.save();
    if (aId === 'walker_ceiling') {
      ctx.translate(wx, CEIL_Y + r);
      ctx.scale(1, -1);
      window.PBRenderer.drawBall(ctx, 0, 0, r, ballId, { mood, lookX, time: state.time, moving });
      ctx.restore();
      return;
    }
    if (aId === 'walker_rolling') {
      ctx.translate(wx, wy);
      ctx.rotate(-state.time * 8);
      window.PBRenderer.drawBall(ctx, 0, 0, r, ballId, { mood, lookX, time: state.time, moving: false });
      ctx.restore();
      return;
    }

    window.PBRenderer.drawBall(ctx, wx, wy, r, ballId, {
      mood, lookX, time: state.time, moving, hopFreq,
      ghost: aId === 'walker_ghost'
    });

    if (aId === 'walker_sleeping') {
      ctx.fillStyle = '#334155';
      ctx.font = '900 18px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Zzz…', wx + 20, wy - 36 - Math.sin(state.time * 3) * 5);
    }

    // Briefcase for normal German walker (unless walker_no_bag!)
    if (ballId === 'germany' && r <= 36 && aId !== 'walker_no_bag') {
      const bagX = wx + (state.walker.dir < 0 ? 22 : -22);
      const bagY = wy + 12 + Math.sin(state.time * 10) * 3;
      ctx.fillStyle = aId === 'walker_bag_red' ? '#dc2626' : '#78350f';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      roundRect(ctx, bagX - 11, bagY - 8, 22, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bagX, bagY - 8, 4, Math.PI, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer(ctx, camX, aId) {
    const p = state.player;
    const pr = getPlayerRadius();
    const px = p.x - camX;

    if (aId === 'player_shadow_missing' || aId === 's2_shadow_missing') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, FLOOR_Y - 1);
      ctx.clip();
      window.PBRenderer.drawBall(ctx, px, p.y, pr, saveData.selectedBall, {
        mood: p.mood, lookX: p.facing * 0.18, lookY: p.grounded ? 0 : -0.14,
        time: state.time, moving: p.moving && p.grounded, hopFreq: keys.shift ? 15 : 11
      });
      ctx.restore();
    } else {
      window.PBRenderer.drawBall(ctx, px, p.y, pr, saveData.selectedBall, {
        mood: p.mood, lookX: p.facing * 0.18, lookY: p.grounded ? 0 : -0.14,
        time: state.time, moving: p.moving && p.grounded, hopFreq: keys.shift ? 15 : 11
      });
    }

    // Accessories anomalies on player!
    if (aId === 'player_sunglasses' || aId === 's2_player_shades') {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 22 + p.facing * 4, p.y - 11, 18, 11);
      ctx.fillRect(px + 4 + p.facing * 4, p.y - 11, 18, 11);
      ctx.fillRect(px - 4 + p.facing * 4, p.y - 8, 8, 3);
      ctx.restore();
    }
    if (aId === 'player_crown' || aId === 's2_player_crown') {
      ctx.save();
      const cy = p.y - pr - 4;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px - 16, cy);
      ctx.lineTo(px - 18, cy - 18);
      ctx.lineTo(px - 7, cy - 8);
      ctx.lineTo(px, cy - 22);
      ctx.lineTo(px + 7, cy - 8);
      ctx.lineTo(px + 18, cy - 18);
      ctx.lineTo(px + 16, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (aId === 's2_player_hat') {
      ctx.save();
      const hy = p.y - pr - 2;
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      roundRect(ctx, px - 20, hy - 14, 40, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px - 18, hy - 5, 36, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 24, hy - 1, 48, 4);
      ctx.restore();
    }
  }

  function drawAmbientParticles(ctx, camX, aId) {
    const isSnow = aId === 'corridor_snow' || aId === 's2_snow_inside';
    const isBubble = aId === 'corridor_bubbles' || aId === 's2_bubbles_inside';
    const isPlunger = aId === 'falling_plunger' || aId === 's2_plunger_rain';

    for (const pt of state.ambientParticles) {
      const px = pt.x - camX;
      if (px < -40 || px > VIEW_W + 40) continue;
      if (isSnow) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(px, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (isBubble) {
        ctx.strokeStyle = `hsla(${pt.hue}, 90%, 65%, 0.85)`;
        ctx.fillStyle = `hsla(${pt.hue}, 90%, 85%, 0.25)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (isPlunger) {
        ctx.save();
        ctx.translate(px, pt.y);
        ctx.rotate(Math.sin(state.time * 4 + pt.phase) * 0.5);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(-3, -24, 6, 26);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(0, 4, 12, Math.PI, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawLightingOverlay(ctx, aId) {
    if ((aId === 'lights_flicker' || aId === 's2_light_flicker') && state.anomalyState.flickerDark) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      return;
    }
    if (aId === 'lights_red' || aId === 's2_light_red') {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (aId === 'screen_sepia' || aId === 's2_sepia') {
      ctx.fillStyle = 'rgba(120, 75, 20, 0.28)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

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
        state.selectedBallId = ball.id;
        persistSave();
        buildCharSelector();
        window.SoundFX.ensureCtx();
        window.SoundFX.playBounce(1.15);
      });
      charGrid.appendChild(btn);
    });
  }

  function updateStageSelectorUI() {
    if (!stageSelector) return;
    stageSelector.querySelectorAll('.stage-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.stage) === saveData.stage);
    });
    updateHud();
  }

  if (stageSelector) {
    stageSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.stage-btn');
      if (!btn) return;
      saveData.stage = Number(btn.dataset.stage) === 2 ? 2 : 1;
      persistSave();
      updateStageSelectorUI();
      setupCorridor(null);
      state.mode = 'title';
      window.SoundFX.ensureCtx();
      window.SoundFX.playBounce(1.2);
    });
  }

  function renderDexCards() {
    dexGrid.innerHTML = '';
    const list = getStageAnomalies(currentDexStage);
    const found = getStageFound(currentDexStage);

    if (dexTitle) {
      dexTitle.textContent = currentDexStage === 2
        ? '📖 異変図鑑（ステージ2：地下鉄車内 120種）'
        : '📖 異変図鑑（ステージ1：地下通路 120種）';
    }
    dexProgress.textContent = `${found.length} / ${list.length} 発見！`;

    if (dexStageTabs) {
      dexStageTabs.querySelectorAll('.dex-stage-tab').forEach(t => {
        t.classList.toggle('active', Number(t.dataset.stage) === currentDexStage);
      });
    }

    const diffLabel = { 1: '★1 かんたん', 2: '★2 ふつう', 3: '★3 むずかしい' };

    list.forEach((a, idx) => {
      const unlocked = found.includes(a.id);
      if (currentDexFilter === 'd1' && a.diff !== 1) return;
      if (currentDexFilter === 'd2' && a.diff !== 2) return;
      if (currentDexFilter === 'd3' && a.diff !== 3) return;
      if (currentDexFilter === 'unfound' && unlocked) return;

      const card = document.createElement('div');
      card.className = `dex-card diff-${a.diff}` + (unlocked ? ' unlocked' : ' locked');
      card.innerHTML = `
        <div class="dex-head">
          <span class="dex-num">#${String(idx + 1).padStart(3, '0')}</span>
          <span class="dex-cat">${a.category}</span>
          <span class="dex-diff d${a.diff}">${diffLabel[a.diff]}</span>
        </div>
        <div class="dex-name">${unlocked ? a.name : '？？？？？？'}</div>
        <div class="dex-desc">${unlocked ? a.hint : 'まだ見つけていない異変だよ。よく観察して探してみよう！'}</div>
      `;
      dexGrid.appendChild(card);
    });
  }

  function openDex() {
    currentDexStage = saveData.stage;
    renderDexCards();
    dexModal.classList.remove('hidden');
  }

  if (dexStageTabs) {
    dexStageTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.dex-stage-tab');
      if (!tab) return;
      currentDexStage = Number(tab.dataset.stage) === 2 ? 2 : 1;
      renderDexCards();
    });
  }

  if (dexFilters) {
    dexFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      currentDexFilter = btn.dataset.filter;
      dexFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderDexCards();
    });
  }

  // ================= INPUT EVENTS =================
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      keys.jump = true;
      if (state.mode === 'playing' || state.mode === 'clear_walk') e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false;
  });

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

  if (btnResetData) {
    btnResetData.addEventListener('click', () => {
      const stageName = currentDexStage === 2 ? 'ステージ2（地下鉄車内）' : 'ステージ1（地下通路）';
      const ok = window.confirm(`${stageName}の見つけた異変図鑑とベストタイムをリセットして、未発見（0 / 120）に戻しますか？`);
      if (!ok) return;
      saveData.foundByStage[currentDexStage] = [];
      saveData.bestTimeByStage[currentDexStage] = null;
      state.lastAnomalyId = null;
      if (currentDexStage === 1) {
        try { localStorage.removeItem('polandball_exit8_save_v1'); } catch (_) {}
      }
      persistSave();
      updateHud();
      renderDexCards();
      showToast(`🗑 ${stageName}のデータをリセットしました！（0 / 120）`, 'info', 3.0);
    });
  }

  btnTitle.addEventListener('click', () => {
    state.mode = 'title';
    updateStageSelectorUI();
    titleModal.classList.remove('hidden');
    guideBanner.classList.add('hidden');
  });
  btnClearTitle.addEventListener('click', () => {
    clearModal.classList.add('hidden');
    state.mode = 'title';
    updateStageSelectorUI();
    titleModal.classList.remove('hidden');
  });

  btnMute.addEventListener('click', () => {
    const next = !window.SoundFX.isMuted();
    window.SoundFX.setMuted(next);
    btnMute.textContent = next ? '🔇 OFF' : '🔊 ON';
  });

  // Init
  buildCharSelector();
  updateStageSelectorUI();
  setupCorridor(null);
  state.mode = 'title';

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
