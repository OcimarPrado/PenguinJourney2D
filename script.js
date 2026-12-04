(function () {
  "use strict";                                       
  /* =========================================================================
     1. CONFIGURAÇÃO MODULAR DAS 10 FASES (DESACOPLADA DA FÍSICA)
     ========================================================================= */
  const LEVELS = (window.PENGUIN_LEVELS || []).slice().sort((a, b) => a.id - b.id);
  if (!LEVELS.length) throw new Error('Nenhuma fase carregada (src/fases/*/level.js)');

  /* =========================================================================
     2. CAMADA MODULAR DE MONETIZAÇÃO (AdBridge — PRONTA PARA ANDROID/CAPACITOR)
     ========================================================================= */
  const AdBridge = {
    isNativeReady() {
      return Boolean(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob);
    },
    showRewardedContinue(onReward) {
      showToast("Exibindo recompensa de resgate (AdBridge)...");
      setTimeout(() => {
        showToast("Resgate ativado! +3 vidas restauradas!");
        if (typeof onReward === "function") onReward(true);
      }, 360);
    },
    showInterstitialBetweenLevels(completedLevelId, onComplete) {
      if (completedLevelId % 2 === 0) {
        showToast("Intervalo entre fases (AdBridge pronto)...");
        setTimeout(() => {
          if (typeof onComplete === "function") onComplete();
        }, 300);
      } else if (typeof onComplete === "function") {
        onComplete();
      }
    }
  };

  /* =========================================================================
     3. PERSISTÊNCIA LOCAL (PROGRESSO, CRISTAIS, ITENS, TEMPOS E SENSOR)
     ========================================================================= */
  const STORAGE_KEY = "penguin_ascent_ptbr_v5";
  const MAX_LIVES = 5;

  function loadSave() {
    const defaults = {
      unlockedLevel: 1,
      crystals: 30,
      bestHeights: {},
      bestStars: {},
      bestTimes: {},
      equipped: {
        shield: false,
        spring: false,
        magnet: false
      },
      musicEnabled: true,
      sfxEnabled: true,
      sensorEnabled: false,
      sensitivityIdx: 1,
      showTouchPad: false
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const d = JSON.parse(raw);
      return {
        unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(d.unlockedLevel) || 1)),
        crystals: Math.max(0, Number(d.crystals) || 0),
        bestHeights: d.bestHeights && typeof d.bestHeights === "object" ? d.bestHeights : {},
        bestStars: d.bestStars && typeof d.bestStars === "object" ? d.bestStars : {},
        bestTimes: d.bestTimes && typeof d.bestTimes === "object" ? d.bestTimes : {},
        equipped: {
          shield: Boolean(d.equipped && d.equipped.shield),
          spring: Boolean(d.equipped && d.equipped.spring),
          magnet: Boolean(d.equipped && d.equipped.magnet)
        },
        musicEnabled: d.musicEnabled !== false,
        sfxEnabled: d.sfxEnabled !== false,
        sensorEnabled: Boolean(d.sensorEnabled),
        sensitivityIdx: [0, 1, 2].includes(d.sensitivityIdx) ? d.sensitivityIdx : 1,
        showTouchPad: Boolean(d.showTouchPad)
      };
    } catch (_) {
      return defaults;
    }
  }

  // Reset solicitado pelo jogador: executa uma única vez por endereço.
  if (new URLSearchParams(window.location.search).get("reset-progress") === "1") {
    localStorage.removeItem(STORAGE_KEY);
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  const saveData = loadSave();

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
    } catch (_) {}
  }

  const SHOP_ITEMS = [
    {
      id: "shield",
      name: "🛡️ Escudo de Gelo",
      desc: "Absorve 1 golpe de pingente ou foca sem perder vida.",
      cost: 20
    },
    {
      id: "spring",
      name: "🚀 Super Mola",
      desc: "Impulso inicial potente e +14% de altura nos pulos.",
      cost: 25
    },
    {
      id: "magnet",
      name: "🧲 Ímã de Peixes",
      desc: "Atrai peixes dourados próximos automaticamente.",
      cost: 25
    }
  ];

  const SENSITIVITY_MODES = [
    { name: "SUAVE", dragMax: 95, tiltMax: 26, speedMul: 0.90 },
    { name: "NORMAL", dragMax: 72, tiltMax: 20, speedMul: 1.00 },
    { name: "ALTA", dragMax: 52, tiltMax: 14, speedMul: 1.15 }
  ];

  function getSensitivity() {
    return SENSITIVITY_MODES[saveData.sensitivityIdx] || SENSITIVITY_MODES[1];
  }

  function formatStopwatch(sec) {
    const safe = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    const mm = String(mins).padStart(2, "0");
    const ss = rem.toFixed(1).padStart(4, "0");
    return `${mm}:${ss}`;
  }

  /* =========================================================================
     4. MOTOR DE ÁUDIO PROCEDURAL (TRILHA SONORA + SFX — WEB AUDIO API)
     ========================================================================= */
  const SoundEngine = {
    ctx: null,
    resumePromise: null,
    masterGain: null,
    musicGain: null,
    sfxGain: null,
    isPlayingMusic: false,
    stepTimer: null,
    stepIndex: 0,
    altitudeRatio: 0,
    levelMood: 0,

    melodyNotes: [
      659.25, 0, 783.99, 880.00, 987.77, 880.00, 783.99, 659.25,
      587.33, 0, 659.25, 783.99, 659.25, 523.25, 587.33, 0,
      659.25, 783.99, 987.77, 1046.50, 987.77, 880.00, 783.99, 659.25,
      587.33, 659.25, 523.25, 493.88, 523.25, 0, 659.25, 0
    ],
    bassNotes: [
      110.00, 0, 110.00, 0, 130.81, 0, 130.81, 0,
      98.00, 0, 98.00, 0, 87.31, 0, 98.00, 0,
      110.00, 0, 110.00, 0, 146.83, 0, 146.83, 0,
      98.00, 0, 98.00, 0, 130.81, 0, 130.81, 0
    ],
    padChords: [
      [220.00, 261.63, 329.63],
      [261.63, 329.63, 392.00],
      [196.00, 246.94, 293.66],
      [174.61, 220.00, 261.63]
    ],

    unlock() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;

        if (!this.ctx) {
          this.ctx = new AudioCtx();

          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.85;
          this.masterGain.connect(this.ctx.destination);

          this.musicGain = this.ctx.createGain();
          this.musicGain.gain.value = saveData.musicEnabled ? 0.23 : 0.0001;
          this.musicGain.connect(this.masterGain);

          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.value = saveData.sfxEnabled ? 0.55 : 0.0001;
          this.sfxGain.connect(this.masterGain);
        }

        const context = this.ctx;

        if (context.state !== "running") {
          if (!this.resumePromise) {
            this.resumePromise = context.resume()
              .then(() => {
                this.resumePromise = null;

                if (context.state === "running" &&
                    saveData.musicEnabled &&
                    !this.isPlayingMusic) {
                  this.startMusic();
                }
              })
              .catch(() => {
                this.resumePromise = null;
              });
          }

          // Retorna o AudioContext imediatamente.
          // playTone() depende desse retorno síncrono.
          return context;
        }

        if (saveData.musicEnabled && !this.isPlayingMusic) {
          this.startMusic();
        }

        return context;
      } catch (_) {
        this.resumePromise = null;
        return null;
      }
    },

    updateGains() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(saveData.musicEnabled ? 0.23 : 0.0001, now, 0.08);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(saveData.sfxEnabled ? 0.55 : 0.0001, now, 0.05);
      }
      if (saveData.musicEnabled && !this.isPlayingMusic) {
        this.startMusic();
      } else if (!saveData.musicEnabled && this.isPlayingMusic) {
        this.stopMusic();
      }
    },

    startMusic() {
      if (this.isPlayingMusic || !saveData.musicEnabled) return;

      if (!this.ctx || this.ctx.state !== "running") {
        this.unlock();
        return;
      }

      this.isPlayingMusic = true;

      const tick = () => {
        if (!this.isPlayingMusic || !saveData.musicEnabled) return;

        if (!this.ctx || this.ctx.state !== "running") {
          this.stopMusic();
          this.unlock();
          return;
        }

        this.playMusicStep(this.stepIndex);
        this.stepIndex = (this.stepIndex + 1) % this.melodyNotes.length;

        const speedUp = Math.min(34, this.altitudeRatio * 28 + this.levelMood * 1.4);
        this.stepTimer = setTimeout(tick, Math.max(145, 195 - speedUp));
      };

      tick();
    },

    stopMusic() {
      this.isPlayingMusic = false;
      if (this.stepTimer) {
        clearTimeout(this.stepTimer);
        this.stepTimer = null;
      }
    },

    playMusicStep(idx) {
      if (!this.ctx || !this.musicGain || !saveData.musicEnabled) return;
      try {
        const now = this.ctx.currentTime;
        const pitchShift = this.levelMood >= 6 ? 1.05946 : 1.0;

        const melFreq = this.melodyNotes[idx];
        if (melFreq > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = this.altitudeRatio > 0.65 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(melFreq * pitchShift, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.21, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 0.26);
        }

        const bassFreq = this.bassNotes[idx];
        if (bassFreq > 0) {
          const bOsc = this.ctx.createOscillator();
          const bGain = this.ctx.createGain();
          bOsc.type = "triangle";
          bOsc.frequency.setValueAtTime(bassFreq * pitchShift, now);
          bGain.gain.setValueAtTime(0.0001, now);
          bGain.gain.linearRampToValueAtTime(0.25, now + 0.02);
          bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
          bOsc.connect(bGain);
          bGain.connect(this.musicGain);
          bOsc.start(now);
          bOsc.stop(now + 0.34);
        }

        if (idx % 8 === 0) {
          const chord = this.padChords[Math.floor(idx / 8) % this.padChords.length];
          for (let c = 0; c < chord.length; c++) {
            const pOsc = this.ctx.createOscillator();
            const pGain = this.ctx.createGain();
            pOsc.type = "sine";
            pOsc.frequency.setValueAtTime(chord[c] * pitchShift, now);
            pGain.gain.setValueAtTime(0.0001, now);
            pGain.gain.linearRampToValueAtTime(0.07, now + 0.25);
            pGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
            pOsc.connect(pGain);
            pGain.connect(this.musicGain);
            pOsc.start(now);
            pOsc.stop(now + 1.4);
          }
        }
      } catch (_) {}
    },

    playTone(freqStart, freqEnd, duration, wave, vol, delay = 0) {
      if (!saveData.sfxEnabled) return;
      const ac = this.unlock();
      if (!ac || !this.sfxGain) return;
      try {
        const t = ac.currentTime + delay;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = wave || "sine";
        osc.frequency.setValueAtTime(freqStart, t);
        if (freqEnd && freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
        }
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + duration + 0.02);
      } catch (_) {}
    },

    playJump() { this.playTone(260, 560, 0.14, "triangle", 0.22); },
    playSpring() {
      this.playTone(320, 960, 0.24, "sine", 0.28);
      this.playTone(540, 1280, 0.20, "triangle", 0.16, 0.04);
    },
    playFish(combo) {
      const boost = Math.min(1.5, 1 + combo * 0.06);
      this.playTone(660 * boost, 880 * boost, 0.10, "sine", 0.22);
      this.playTone(990 * boost, 1320 * boost, 0.14, "triangle", 0.18, 0.05);
    },
    playIceCrack() {
      this.playTone(520, 190, 0.12, "sawtooth", 0.18);
      this.playTone(340, 110, 0.22, "triangle", 0.16, 0.06);
    },
    playLifeLost() {
      this.playTone(250, 82, 0.28, "sawtooth", 0.28);
      this.playTone(170, 62, 0.30, "triangle", 0.22, 0.06);
    },
    playSealRoar() {
      this.playTone(145, 72, 0.32, "sawtooth", 0.25);
      this.playTone(110, 58, 0.36, "square", 0.14, 0.04);
    },
    playIceThrowHit() {
      this.playTone(460, 155, 0.18, "square", 0.18);
      this.playTone(260, 90, 0.25, "triangle", 0.20, 0.05);
    },
    playLevelWin() {
      [523.25, 659.25, 783.99, 1046.50].forEach((n, i) => {
        this.playTone(n, n * 1.02, 0.22, "triangle", 0.25, i * 0.08);
      });
    },
    playFall() {
      this.playTone(380, 82, 0.45, "sawtooth", 0.24);
      this.playTone(230, 58, 0.50, "triangle", 0.18, 0.05);
    }
  };

  /* =========================================================================
     5. REFERÊNCIAS DOM E DIMENSIONAMENTO RESPONSIVO MOBILE-FIRST
     ========================================================================= */
  const appEl = document.getElementById("app");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudHeight = document.getElementById("hud-height");
  const hudTime = document.getElementById("hud-time");
  const hudCrystals = document.getElementById("hud-crystals");
  const hudLivesEl = document.getElementById("hud-lives");
  const heartEls = Array.from(hudLivesEl.querySelectorAll(".heart-icon"));
  const altitudeProgress = document.getElementById("altitude-progress");

  const pillShield = document.getElementById("pill-shield");
  const pillMagnet = document.getElementById("pill-magnet");
  const pillSpring = document.getElementById("pill-spring");
  const pillWind = document.getElementById("pill-wind");
  const pillBoss = document.getElementById("pill-boss");

  const btnMusic = document.getElementById("btn-music");
  const btnSfx = document.getElementById("btn-sfx");
  const btnPause = document.getElementById("btn-pause");

  const touchPad = document.getElementById("touch-pad");
  const padLeft = document.getElementById("pad-left");
  const padRight = document.getElementById("pad-right");
  const hintPill = document.getElementById("hint-pill");
  const toastBanner = document.getElementById("toast-banner");

  const overlay = document.getElementById("overlay");
  const ovBadge = document.getElementById("ov-badge");
  const ovTitle = document.getElementById("ov-title");
  const ovDesc = document.getElementById("ov-desc");
  const ovGuide = document.getElementById("ov-guide");
  const ovLevels = document.getElementById("ov-levels");
  const ovOptions = document.getElementById("ov-options");
  const ovSummary = document.getElementById("ov-summary");
  const ovRewardBox = document.getElementById("ov-reward-box");
  const rewardGainLabel = document.getElementById("reward-gain-label");
  const rewardWalletLabel = document.getElementById("reward-wallet-label");
  const shopGrid = document.getElementById("shop-grid");

  const sumLevel = document.getElementById("sum-level");
  const sumHeight = document.getElementById("sum-height");
  const sumTime = document.getElementById("sum-time");
  const sumScore = document.getElementById("sum-score");

  const btnPrimary = document.getElementById("btn-primary");
  const btnReward = document.getElementById("btn-reward");
  const btnNavPair = document.getElementById("btn-nav-pair");
  const btnLevels = document.getElementById("btn-levels");
  const btnOptions = document.getElementById("btn-options");
  const btnRestart = document.getElementById("btn-restart");

  const optSensor = document.getElementById("opt-sensor");
  const optSensitivity = document.getElementById("opt-sensitivity");
  const optPad = document.getElementById("opt-pad");

  let viewW = 390;
  let viewH = 740;
  let dpr = 1;

  function resizeCanvas() {
    const rect = appEl.getBoundingClientRect();
    viewW = Math.max(300, Math.round(rect.width || Math.min(480, window.innerWidth || 390)));
    viewH = Math.max(460, Math.round(rect.height || window.innerHeight || 740));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();

  let toastTimer = null;
  function showToast(msg) {
    toastBanner.textContent = msg;
    toastBanner.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.hidden = true;
    }, 2200);
  }

  /* =========================================================================
     6. ESTADO DA PARTIDA, 5 VIDAS, ARMADILHAS, FOCA REALISTA E FAMILIARES
     ========================================================================= */
  const PX_PER_METER = 10;

  let gameState = "title";
  let currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, saveData.unlockedLevel - 1));
  let score = 0;
  let lives = MAX_LIVES;
  let elapsedTimeSec = 0;
  let fishCount = 0;
  let totalFishInLevel = 0;
  let fishCombo = 0;
  let comboTimer = 0;

  let activeShield = false;
  let activeMagnet = false;
  let activeSpringBoost = false;
  let invulnTimer = 0;

  let windCycleTimer = 0;
  let currentWindVx = 0;
  let windWarningActive = false;
  let windNextDir = 1;

  const sealBoss = {
    active: false,
    x: viewW * 0.5,
    y: viewH + 70,
    facing: 1,
    stunTimer: 0,
    swimPhase: 0,
    jawOpen: 0.45,
    biteCooldown: 0
  };
  let familySpawnTimer = 4.0;
  let familyAllies = [];
  let iceProjectiles = [];

  let startFloorY = viewH - 86;
  let summitWorldY = -4000;
  let maxClimbedPx = 0;
  let cameraY = 0;
  let abyssWorldY = viewH + 54;
  let timeElapsed = 0;
  let screenShake = 0;
  let continueUsed = false;

  const penguin = {
    x: viewW * 0.5,
    y: viewH - 110,
    vx: 0,
    vy: 0,
    radius: 17,
    facing: 1,
    squashX: 1,
    squashY: 1,
    wingAngle: 0,
    scarfPhase: 0,
    blinkTimer: 2.0,
    blinking: false
  };

  let platforms = [];
  let icicles = [];
  let fishes = [];
  let particles = [];
  let popups = [];
  let starsBg = [];
  let snowParticles = [];

  function createAtmosphere() {
    starsBg = [];
    for (let i = 0; i < 65; i++) {
      starsBg.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.8 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2
      });
    }
    snowParticles = [];
    for (let i = 0; i < 65; i++) {
      snowParticles.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        r: 1.2 + Math.random() * 2.5,
        vy: 38 + Math.random() * 62,
        sway: Math.random() * Math.PI * 2
      });
    }
  }
  createAtmosphere();

  /* =========================================================================
     7. CONTROLES HÍBRIDOS (TECLADO + TOQUE/ARRASTE + BOTÕES + INCLINAÇÃO)
     ========================================================================= */
  const keys = { left: false, right: false };
  const padKeys = { left: false, right: false };

  const dragControl = { activeId: null, lastX: 0, targetX: null };

  const tiltSensor = {
    supported: typeof window !== "undefined" && "DeviceOrientationEvent" in window,
    active: false,
    neutralGamma: null,
    steer: 0
  };

  function onDeviceOrientation(e) {
    if (!saveData.sensorEnabled || typeof e.gamma !== "number" || Number.isNaN(e.gamma)) return;
    if (tiltSensor.neutralGamma === null) tiltSensor.neutralGamma = e.gamma;
    const delta = Math.max(-35, Math.min(35, e.gamma - tiltSensor.neutralGamma));
    const maxDeg = getSensitivity().tiltMax;
    const deadzone = 2.2;
    if (Math.abs(delta) <= deadzone) {
      tiltSensor.steer = 0;
    } else {
      const eff = Math.min(maxDeg, Math.abs(delta) - deadzone);
      tiltSensor.steer = Math.sign(delta) * (eff / (maxDeg - deadzone));
    }
    tiltSensor.active = true;
  }

  function enableTiltSensor() {
    if (!tiltSensor.supported) {
      showToast("Sensor de inclinação indisponível neste aparelho.");
      saveData.sensorEnabled = false;
      persistSave();
      updateOptionsLabels();
      return;
    }
    const attach = () => {
      tiltSensor.neutralGamma = null;
      window.addEventListener("deviceorientation", onDeviceOrientation, true);
      saveData.sensorEnabled = true;
      persistSave();
      updateOptionsLabels();
      showToast("Inclinação / acelerômetro ativado!");
    };
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission()
        .then((s) => {
          if (s === "granted") attach();
          else {
            saveData.sensorEnabled = false;
            persistSave();
            updateOptionsLabels();
          }
        })
        .catch(() => {
          saveData.sensorEnabled = false;
          persistSave();
          updateOptionsLabels();
        });
    } else {
      attach();
    }
  }

  function disableTiltSensor() {
    window.removeEventListener("deviceorientation", onDeviceOrientation, true);
    tiltSensor.active = false;
    tiltSensor.neutralGamma = null;
    tiltSensor.steer = 0;
    saveData.sensorEnabled = false;
    persistSave();
    updateOptionsLabels();
  }

  if (saveData.sensorEnabled && tiltSensor.supported) {
    window.addEventListener("deviceorientation", onDeviceOrientation, true);
  }

  /* =========================================================================
     8. GERADOR PROCEDURAL DE FASE, 4 BLOCOS VERMELHOS E PINGENTES NAS PLATAFORMAS
     ========================================================================= */
  function choosePlatformType(weights) {
    const items = [
      ["solid", weights.solid || 0],
      ["moving", weights.moving || 0],
      ["spring", weights.spring || 0],
      ["fragile", weights.fragile || 0]
    ];
    let sum = 0;
    for (let i = 0; i < items.length; i++) sum += items[i][1];
    let rnd = Math.random() * sum;
    for (let i = 0; i < items.length; i++) {
      rnd -= items[i][1];
      if (rnd <= 0) return items[i][0];
    }
    return "solid";
  }

  function createFragileSegments() {
    return [
      { index: 0, state: "intact", timer: 0, fallY: 0, fallVy: 0 },
      { index: 1, state: "intact", timer: 0, fallY: 0, fallVy: 0 },
      { index: 2, state: "intact", timer: 0, fallY: 0, fallVy: 0 },
      { index: 3, state: "intact", timer: 0, fallY: 0, fallVy: 0 }
    ];
  }

  function generateLevel(levelIdx) {
    const lvl = LEVELS[levelIdx];
    platforms = [];
    icicles = [];
    fishes = [];
    particles = [];
    popups = [];
    familyAllies = [];
    iceProjectiles = [];

    lives = MAX_LIVES;
    fishCount = 0;
    totalFishInLevel = 0;
    fishCombo = 0;
    comboTimer = 0;
    elapsedTimeSec = 0;
    windCycleTimer = 0;
    currentWindVx = 0;
    windWarningActive = false;
    windNextDir = 1;
    invulnTimer = 0;

    activeShield = Boolean(saveData.equipped.shield);
    activeSpringBoost = Boolean(saveData.equipped.spring);
    activeMagnet = Boolean(saveData.equipped.magnet);
    saveData.equipped.shield = false;
    saveData.equipped.spring = false;
    saveData.equipped.magnet = false;
    persistSave();

    startFloorY = viewH - 86;
    summitWorldY = startFloorY - lvl.targetHeight * PX_PER_METER;
    maxClimbedPx = 0;
    cameraY = 0;
    abyssWorldY = viewH + 54;

    const jumpImp = activeSpringBoost ? lvl.jumpImpulse * 1.14 : lvl.jumpImpulse;
    const maxJumpHeight = (jumpImp * jumpImp) / (2 * lvl.gravity);
    const safeGapLimit = Math.floor(maxJumpHeight * 0.78);

    platforms.push({
      x: viewW * 0.5 - 125,
      y: startFloorY,
      width: 250,
      height: 18,
      type: "solid",
      vx: 0,
      bounce: 0,
      segments: null
    });

    penguin.x = viewW * 0.5;
    penguin.y = startFloorY - penguin.radius;
    penguin.vx = 0;
    penguin.vy = activeSpringBoost ? lvl.springImpulse : jumpImp;
    penguin.facing = 1;
    penguin.squashX = 0.78;
    penguin.squashY = 1.26;

    sealBoss.active = Boolean(lvl.hasSealBoss);
    sealBoss.x = viewW * 0.5;
    sealBoss.y = startFloorY + 95;
    sealBoss.facing = 1;
    sealBoss.stunTimer = 0;
    sealBoss.swimPhase = 0;
    sealBoss.jawOpen = 0.45;
    sealBoss.biteCooldown = 0;
    familySpawnTimer = 3.2;

    let cursorY = startFloorY;
    let prevCenterX = viewW * 0.5;

    while (cursorY > summitWorldY + 95) {
      const minG = Math.min(lvl.gapMin, safeGapLimit - 14);
      const maxG = Math.min(lvl.gapMax, safeGapLimit);
      const gap = minG + Math.random() * Math.max(10, maxG - minG);
      cursorY -= gap;

      const type = choosePlatformType(lvl.platWeights);
      const rawW = lvl.platWidthMin + Math.random() * (lvl.platWidthMax - lvl.platWidthMin);
      const width = type === "fragile" ? Math.max(112, rawW) : rawW;

      const maxHorizontalReach = Math.min(viewW * 0.44, 175);
      let centerX = prevCenterX + (Math.random() * 2 - 1) * maxHorizontalReach;
      centerX = Math.max(width * 0.5 + 12, Math.min(viewW - width * 0.5 - 12, centerX));
      prevCenterX = centerX;

      const vx = type === "moving"
        ? (Math.random() < 0.5 ? -1 : 1) * lvl.moveSpeed * (0.85 + Math.random() * 0.3)
        : 0;

      const plat = {
        x: centerX - width * 0.5,
        y: cursorY,
        width: width,
        height: 17,
        type: type,
        vx: vx,
        bounce: 0,
        segments: type === "fragile" ? createFragileSegments() : null
      };
      platforms.push(plat);

      // Pingentes de gelo afiados presos sob as plataformas
      if (cursorY < startFloorY - 220 && Math.random() < lvl.icicleChance) {
        const onLeftEdge = Math.random() < 0.5;
        const offsetX = onLeftEdge ? 14 : width - 14;
        icicles.push({
          plat: plat,
          offsetX: offsetX,
          x: plat.x + offsetX,
          y: plat.y + plat.height + 11,
          w: 14,
          h: 22,
          hit: false
        });
      }

      if (Math.random() < lvl.fishDensity) {
        totalFishInLevel += 1;
        fishes.push({
          x: centerX,
          y: cursorY - 30,
          r: 11,
          collected: false,
          bob: Math.random() * Math.PI * 2
        });
      }
    }

    const summitW = Math.min(260, viewW - 36);
    platforms.push({
      x: viewW * 0.5 - summitW * 0.5,
      y: summitWorldY,
      width: summitW,
      height: 22,
      type: "summit",
      vx: 0,
      bounce: 0,
      segments: null
    });
  }

  /* =========================================================================
     9. PARTÍCULAS, POPUPS, SISTEMA DE 5 VIDAS E RESGATE (AdBridge)
     ========================================================================= */
  function spawnParticles(x, y, color, count, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (35 + Math.random() * 140) * speedScale;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: 2 + Math.random() * 3,
        color: color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6
      });
    }
  }

  function addPopup(x, y, text, color) {
    popups.push({
      x: x,
      y: y,
      vy: -42,
      text: text,
      color: color,
      life: 0.9,
      maxLife: 0.9
    });
  }

  function findSafePlatformNear(targetY) {
    let bestPlat = platforms[0];
    let bestDist = Infinity;

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.type === "summit") continue;
      if (p.type === "fragile" && p.segments && !p.segments.some((s) => s.state === "intact")) continue;
      const d = Math.abs(p.y - targetY);
      if (d < bestDist) {
        bestDist = d;
        bestPlat = p;
      }
    }

    let spawnX = bestPlat.x + bestPlat.width * 0.5;
    if (bestPlat.type === "fragile" && bestPlat.segments) {
      const intactSeg = bestPlat.segments.find((s) => s.state === "intact");
      if (intactSeg) {
        spawnX = bestPlat.x + (intactSeg.index + 0.5) * (bestPlat.width / 4);
      }
    }

    return {
      x: Math.max(24, Math.min(viewW - 24, spawnX)),
      y: bestPlat.y - penguin.radius - 6
    };
  }

  function damagePenguin(sourceX, labelText, isSealAttack = false) {
    if (invulnTimer > 0 || gameState !== "playing") return false;

    if (activeShield) {
      activeShield = false;
      invulnTimer = 1.35;
      screenShake = 0.22;
      penguin.vy = -520;
      penguin.vx = (penguin.x >= sourceX ? 1 : -1) * 180;
      SoundEngine.playSpring();
      spawnParticles(penguin.x, penguin.y, "#38bdf8", 20, 1.15);
      addPopup(penguin.x, penguin.y - 24, "ESCUDO ABSORVEU!", "#38bdf8");
      updateStatusPills();
      return false;
    }

    lives = Math.max(0, lives - 1);
    invulnTimer = 1.5;
    screenShake = 0.35;
    fishCombo = 0;
    updateHud();

    if (isSealAttack) {
      SoundEngine.playSealRoar();
    }
    SoundEngine.playLifeLost();
    spawnParticles(penguin.x, penguin.y, "#fb7185", 20, 1.2);

    if (lives <= 0) {
      showToast("As 5 vidas acabaram! Reiniciando a fase...");
      startLevel(currentLevelIdx, false);
      return true;
    }

    const lvl = LEVELS[currentLevelIdx];
    penguin.vy = isSealAttack ? lvl.jumpImpulse * 1.18 : Math.min(penguin.vy, -460);
    penguin.vx = (penguin.x >= sourceX ? 1 : -1) * 200;
    addPopup(penguin.x, penguin.y - 24, `${labelText} (-1 ❤️ | ${lives}/${MAX_LIVES})`, "#fb7185");
    return false;
  }

  function handleAbyssFall() {
    lives = Math.max(0, lives - 1);
    fishCombo = 0;
    screenShake = 0.34;
    updateHud();

    if (lives <= 0) {
      SoundEngine.playFall();
      showToast("As 5 vidas acabaram! Reiniciando a fase...");
      startLevel(currentLevelIdx, false);
      return;
    }

    SoundEngine.playLifeLost();
    const lvl = LEVELS[currentLevelIdx];
    const safeSpot = findSafePlatformNear(startFloorY - maxClimbedPx);
    penguin.x = safeSpot.x;
    penguin.y = safeSpot.y;
    penguin.vx = 0;
    penguin.vy = lvl.jumpImpulse * 1.05;
    invulnTimer = 1.6;
    cameraY = Math.min(0, penguin.y - viewH * 0.45);
    abyssWorldY = cameraY + viewH + 75;

    if (sealBoss.active) {
      sealBoss.y = penguin.y + 240;
      sealBoss.stunTimer = 2.4;
    }

    spawnParticles(penguin.x, penguin.y, "#fb7185", 20, 1.15);
    addPopup(penguin.x, penguin.y - 24, `QUEDA! (-1 ❤️ | ${lives}/${MAX_LIVES})`, "#fb7185");
  }

  function rescueFromFall() {
    const lvl = LEVELS[currentLevelIdx];
    const safeSpot = findSafePlatformNear(startFloorY - maxClimbedPx);

    lives = Math.max(3, lives);
    penguin.x = safeSpot.x;
    penguin.y = safeSpot.y;
    penguin.vx = 0;
    penguin.vy = lvl.jumpImpulse * 1.05;
    invulnTimer = 1.6;
    cameraY = Math.min(0, penguin.y - viewH * 0.45);
    abyssWorldY = cameraY + viewH + 75;

    if (sealBoss.active) {
      sealBoss.y = penguin.y + 240;
      sealBoss.stunTimer = 2.8;
    }

    spawnParticles(penguin.x, penguin.y, "#facc15", 24, 1.2);
    addPopup(penguin.x, penguin.y - 24, "RESGATE ÁRTICO! +3 ❤️", "#facc15");
    SoundEngine.playSpring();
    updateHud();
  }

  /* =========================================================================
     10. RECOMPENSA DA FASE, LOJA RÁPIDA PARA PRÓXIMA FASE E TELAS
     ========================================================================= */
  function renderShopItems() {
    rewardGainLabel.textContent = `🎁 RECOMPENSA: +${LEVELS[currentLevelIdx].rewardCrystals} 💎`;
    rewardWalletLabel.textContent = `SALDO: ${saveData.crystals} 💎`;
    shopGrid.innerHTML = "";

    SHOP_ITEMS.forEach((item) => {
      const isEquipped = Boolean(saveData.equipped[item.id]);
      const canAfford = saveData.crystals >= item.cost;

      const row = document.createElement("div");
      row.className = "shop-item";
      row.innerHTML = `
        <div class="shop-info">
          <b>${item.name}</b>
          <span>${item.desc}</span>
        </div>
        <button type="button" class="shop-btn ${isEquipped ? "equipped" : ""}" ${(!isEquipped && !canAfford) ? "disabled" : ""}>
          ${isEquipped ? "EQUIPADO" : `${item.cost} 💎`}
        </button>
      `;

      const btn = row.querySelector("button");
      btn.addEventListener("click", () => {
        if (saveData.equipped[item.id]) {
          saveData.equipped[item.id] = false;
          saveData.crystals += item.cost;
          persistSave();
          renderShopItems();
          updateHud();
        } else if (saveData.crystals >= item.cost) {
          saveData.crystals -= item.cost;
          saveData.equipped[item.id] = true;
          persistSave();
          SoundEngine.playFish(2);
          renderShopItems();
          updateHud();
        }
      });

      shopGrid.appendChild(row);
    });
  }

  function renderLevelsGrid() {
    const displayNames = [
      "Montanha Fria",
      "Geleira Azul",
      "Floresta Gelada",
      "Cavernas",
      "Planaltos",
      "Ventania",
      "Ponte de Gelo",
      "Cristais",
      "Aurora",
      "Cume Celestial"
    ];


    ovLevels.innerHTML = "";

    LEVELS.forEach((lvl, idx) => {
      const unlocked = lvl.id <= saveData.unlockedLevel;
      const bestH = saveData.bestHeights[lvl.id] || 0;
      const bestT = saveData.bestTimes[lvl.id];
      const savedStars = Number(saveData.bestStars[lvl.id]) || 0;
      const stars = unlocked ? Math.max(0, Math.min(3, savedStars)) : 0;
      const starIcons = Array.from({ length: 3 }, (_, i) =>
        `<span class="${i < stars ? "star-earned" : "star-empty"}">${i < stars ? "★" : "☆"}</span>`
      ).join("");

      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card" + (idx === currentLevelIdx ? " is-selected" : "");
      card.disabled = !unlocked;
      card.setAttribute("aria-label", `Fase ${lvl.id}: ${displayNames[idx] || lvl.name}${unlocked ? "" : ", bloqueada"}`);

      card.innerHTML = `
        <div class="level-scene scene-${lvl.id}" aria-hidden="true">
          <img
            class="level-scene-image"
            src="assets/levels/level-${String(lvl.id).padStart(2, "0")}.webp"
            alt=""
            loading="lazy"
          >
        </div>
        <div class="level-head">
          <span>FASE ${String(lvl.id).padStart(2, "0")}</span>
          <span>${unlocked ? `${lvl.targetHeight}m` : "BLOQUEADA"}</span>
        </div>
        <div class="level-title">${displayNames[idx] || lvl.name}</div>
        <div class="level-foot">
          <span>${bestT ? `⏱ ${formatStopwatch(bestT)}` : `Rec: ${bestH}m`}</span>
          <span class="level-stars">${starIcons}</span>
        </div>
      `;

      if (unlocked) {
        card.addEventListener("click", () => startLevel(idx, false));
      }

      ovLevels.appendChild(card);
    });
  }

  function updateOptionsLabels() {
    optSensor.textContent = `INCLINAÇÃO / ACELERÔMETRO: ${saveData.sensorEnabled ? "ATIVADO" : "DESATIVADO"}`;
    optSensitivity.textContent = `SENSIBILIDADE: ${getSensitivity().name}`;
    optPad.textContent = `BOTÕES VIRTUAIS NA BASE: ${saveData.showTouchPad ? "VISÍVEIS" : "OCULTOS"}`;
    touchPad.hidden = !(saveData.showTouchPad && gameState === "playing");
    hintPill.hidden = saveData.showTouchPad && gameState === "playing";
  }

  let returnStateAfterSubmenu = "title";

  function openOverlay(mode) {
    gameState = mode;
    overlay.classList.toggle("is-title", mode === "title");
    overlay.classList.toggle("is-levels", mode === "levels");
    overlay.hidden = false;

    ovGuide.hidden = true;
    ovLevels.hidden = true;
    ovOptions.hidden = true;
    ovSummary.hidden = true;
    ovRewardBox.hidden = true;
    btnReward.hidden = true;
    btnNavPair.hidden = true;
    btnRestart.hidden = true;

    const lvl = LEVELS[currentLevelIdx];
    const currentMeters = Math.min(lvl.targetHeight, Math.max(0, Math.round(maxClimbedPx / PX_PER_METER)));
    updateOptionsLabels();

    if (mode === "title") {
      ovBadge.textContent = "SUA AVENTURA COMEÇA AQUI";
      ovTitle.textContent = "PENGUIN ASCENT";
      ovDesc.textContent = "Escale montanhas geladas. Supere desafios. Alcance o Cume Celestial.";
      ovGuide.hidden = true;
      btnPrimary.textContent = "JOGAR";
      btnNavPair.hidden = false;
    } else if (mode === "levels") {
      ovBadge.textContent = `DESBLOQUEADAS: ${saveData.unlockedLevel} / ${LEVELS.length}`;
      ovTitle.textContent = "SELECIONAR FASE";
      ovDesc.textContent = "Veja estrelas, recordes de altitude e melhor tempo salvo e escolha uma fase.";
      renderLevelsGrid();
      ovLevels.hidden = false;
      btnPrimary.textContent = "VOLTAR";
    } else if (mode === "options") {
      ovBadge.textContent = "CONTROLES & SENSORES";
      ovTitle.textContent = "OPÇÕES";
      ovDesc.textContent = "Configure arraste, botões virtuais, sensibilidade ou inclinação / acelerômetro.";
      ovOptions.hidden = false;
      btnPrimary.textContent = "CONCLUÍDO";
    } else if (mode === "paused") {
      ovBadge.textContent = `FASE ${lvl.id} · ${lvl.name.toUpperCase()} · ${lives}/${MAX_LIVES} ❤️`;
      ovTitle.textContent = "JOGO PAUSADO";
      ovDesc.textContent = lvl.desc;
      ovSummary.hidden = false;
      sumLevel.textContent = `${lvl.id}/10`;
      sumHeight.textContent = `${currentMeters}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);
      btnPrimary.textContent = "CONTINUAR";
      btnNavPair.hidden = false;
      btnRestart.hidden = false;
    } else if (mode === "level_clear") {
      const stars = calculateLevelStars();
      ovBadge.textContent = `FASE ${lvl.id} CONCLUÍDA · ${"★".repeat(stars)}`;
      ovTitle.textContent = "CUME ALCANÇADO!";
      ovDesc.textContent = `Tempo na fase: ${formatStopwatch(elapsedTimeSec)}. Equipe itens para ${LEVELS[currentLevelIdx + 1].name}!`;
      ovSummary.hidden = false;
      sumLevel.textContent = `${lvl.id}/10`;
      sumHeight.textContent = `${lvl.targetHeight}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);
      renderShopItems();
      ovRewardBox.hidden = false;
      btnPrimary.textContent = `PRÓXIMA FASE (${lvl.id + 1}/10)`;
      btnNavPair.hidden = false;
    } else if (mode === "gameover_lives" || mode === "gameover_fall") {
      const lostByLives = mode === "gameover_lives";
      ovBadge.textContent = lostByLives ? `FASE ${lvl.id} · 0 VIDAS RESTANTES` : `FASE ${lvl.id} · QUEDA NO ABISMO`;
      ovTitle.textContent = lostByLives ? "SUAS 5 VIDAS ZERARAM!" : "VOCÊ CAIU!";
      ovDesc.textContent = lostByLives
        ? "Os pingentes ou a foca zeraram suas 5 vidas. Reinicie a fase para tentar novamente!"
        : "O pinguim caiu no abismo! Reinicie a fase ou use o resgate para continuar a escalada.";
      ovSummary.hidden = false;
      sumLevel.textContent = `${lvl.id}/10`;
      sumHeight.textContent = `${currentMeters}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);
      btnPrimary.textContent = "REINICIAR FASE";
      if (!continueUsed) btnReward.hidden = false;
      btnNavPair.hidden = false;
    } else if (mode === "victory") {
      ovBadge.textContent = "10 / 10 FASES CONCLUÍDAS";
      ovTitle.textContent = "LENDA DO CUME CELESTIAL!";
      ovDesc.textContent = `Você escapou da foca-leopardo e completou todas as 10 montanhas em ${formatStopwatch(elapsedTimeSec)}!`;
      ovSummary.hidden = false;
      sumLevel.textContent = "10/10";
      sumHeight.textContent = `${lvl.targetHeight}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);
      btnPrimary.textContent = "JOGAR DESDE A FASE 1";
      btnNavPair.hidden = false;
    }

    updateHud();
  }

  function calculateLevelStars() {
    if (totalFishInLevel <= 0) return 3;
    if (fishCount >= Math.ceil(totalFishInLevel * 0.75)) return 3;
    if (fishCount >= Math.ceil(totalFishInLevel * 0.35)) return 2;
    return 1;
  }

  function startLevel(idx, keepScore) {
    currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    if (!keepScore) score = 0;
    continueUsed = false;
    dragControl.activeId = null;
    dragControl.targetX = null;

    SoundEngine.levelMood = currentLevelIdx;
    SoundEngine.altitudeRatio = 0;
    SoundEngine.unlock();

    generateLevel(currentLevelIdx);
    gameState = "playing";
    overlay.hidden = true;
    updateOptionsLabels();
    updateStatusPills();
    updateHud();
  }

  function togglePause() {
    if (gameState === "playing") {
      openOverlay("paused");
    } else if (gameState === "paused") {
      gameState = "playing";
      overlay.hidden = true;
      updateOptionsLabels();
      updateHud();
    }
  }

  /* =========================================================================
     11. ATUALIZAÇÃO DO HUD, CORAÇÕES DE VIDA E INDICADORES DE STATUS
     ========================================================================= */
  function updateStatusPills() {
    pillShield.hidden = !activeShield;
    pillMagnet.hidden = !activeMagnet;
    pillSpring.hidden = !activeSpringBoost;
    pillBoss.hidden = !(sealBoss.active && gameState === "playing");

    pillWind.hidden = !windWarningActive && Math.abs(currentWindVx) < 18;
    if (!pillWind.hidden) {
      if (windWarningActive) {
        const arrow = windNextDir > 0 ? "▶▶" : "◀◀";
        pillWind.className = "status-pill wind-warn";
        pillWind.textContent = `⚠️ AVISO DE VENTO ${arrow}`;
      } else {
        const dirLabel = currentWindVx > 0 ? "DIREITA ▶▶" : "◀◀ ESQUERDA";
        pillWind.className = "status-pill wind-alert";
        pillWind.textContent = `💨 RAJADA DE VENTO: ${dirLabel}`;
      }
    }
  }

  function updateHud() {
    const lvl = LEVELS[currentLevelIdx];
    const currentMeters = Math.min(lvl.targetHeight, Math.max(0, Math.round(maxClimbedPx / PX_PER_METER)));
    const ratio = Math.min(1, Math.max(0, currentMeters / lvl.targetHeight));

    SoundEngine.altitudeRatio = ratio;

    hudLevel.textContent = `${lvl.id}/10`;
    hudHeight.textContent = `${currentMeters}m/${lvl.targetHeight}m`;
    hudTime.textContent = formatStopwatch(elapsedTimeSec);
    hudCrystals.textContent = `💎 ${saveData.crystals}`;
    altitudeProgress.style.height = `${(ratio * 100).toFixed(1)}%`;

    hudLivesEl.setAttribute("aria-label", `${lives} de ${MAX_LIVES} vidas restantes`);
    for (let i = 0; i < heartEls.length; i++) {
      heartEls[i].classList.toggle("lost", i >= lives);
    }

    btnMusic.classList.toggle("is-on", saveData.musicEnabled);
    btnMusic.classList.toggle("is-off", !saveData.musicEnabled);
    btnMusic.textContent = saveData.musicEnabled ? "🎵 MÚSICA" : "🎵 OFF";

    btnSfx.classList.toggle("is-on", saveData.sfxEnabled);
    btnSfx.classList.toggle("is-off", !saveData.sfxEnabled);
    btnSfx.textContent = saveData.sfxEnabled ? "🔊 SFX" : "🔇 OFF";
  }

  /* =========================================================================
     12. SIMULAÇÃO FÍSICA (INCLUINDO DEMO AO VIVO NA TELA INICIAL)
     ========================================================================= */





  let demoTargetPlatform = null;
  let demoTargetSegment = null;
  let demoCurrentPlatform = null;
  let demoElapsed = 0;
  let demoLives = MAX_LIVES;
  let demoFishCollected = 0;

  function updateDemoHud() {
    hudLivesEl.setAttribute(
      "aria-label",
      `${demoLives} de ${MAX_LIVES} vidas restantes`
    );

    for (let i = 0; i < heartEls.length; i++) {
      heartEls[i].classList.toggle("lost", i >= demoLives);
    }
  }

  function resetDemoScene() {
    const equipped = { ...saveData.equipped };

    generateLevel(0);

    saveData.equipped = equipped;
    persistSave();

    demoElapsed = 0;
    demoTargetPlatform = null;
    demoTargetSegment = null;
    demoCurrentPlatform = platforms[0] || null;
    demoLives = MAX_LIVES;
    demoFishCollected = 0;
    invulnTimer = 0;

    if (demoCurrentPlatform) {
      penguin.x =
        demoCurrentPlatform.x + demoCurrentPlatform.width * 0.5;
      penguin.y = demoCurrentPlatform.y - penguin.radius;
      penguin.vy = 0;
      penguin.facing = 1;
    }

    updateDemoHud();
    cameraY = 0;
  }

  function updateDemoAttract(dt, lvl) {
    demoElapsed += dt;

    if (demoElapsed >= 15) {
      resetDemoScene();
      return;
    }

    penguin.squashX = 1;
    penguin.squashY = 1;
    penguin.scarfPhase += dt * 7;
    penguin.wingAngle = penguin.vy < 0 ? -0.5 : 0.25;

    // Plataformas vermelhas: quebram e caem como na partida real.
    for (const p of platforms) {
      if (p.type !== "fragile" || !p.segments) continue;

      for (const seg of p.segments) {
        if (seg.state === "shaking") {
          seg.timer -= dt;

          if (seg.timer <= 0) {
            seg.state = "falling";
            seg.fallVy = 95;

            spawnParticles(
              p.x + (seg.index + 0.5) * (p.width / 4),
              p.y + 8,
              "#fda4af",
              9,
              0.9
            );
          }
        } else if (seg.state === "falling") {
          seg.fallVy += 920 * dt;
          seg.fallY += seg.fallVy * dt;

          if (p.y + seg.fallY > cameraY + viewH + 80) {
            seg.state = "gone";
          }
        }
      }
    }

    // Invulnerabilidade visual da demonstração.
    if (invulnTimer > 0) {
      invulnTimer = Math.max(0, invulnTimer - dt);
    }

    // Atualiza os peixes e verifica a coleta.
    for (const f of fishes) {
      if (f.collected) continue;

      f.bob += dt * 3.8;

      const fishY = f.y + Math.sin(f.bob) * 4;
      const distance = Math.hypot(
        penguin.x - f.x,
        penguin.y - fishY
      );

      if (distance <= penguin.radius + f.r + 5) {
        f.collected = true;
        demoFishCollected++;

        spawnParticles(f.x, fishY, "#facc15", 12, 1);
        addPopup(
          f.x,
          fishY - 12,
          `+${50 * Math.min(5, demoFishCollected)}`,
          "#facc15"
        );

        SoundEngine.playFish(
          Math.min(5, demoFishCollected)
        );
      }
    }

    // Atualiza as pontas de gelo e verifica colisões.
    for (const ic of icicles) {
      if (ic.plat) {
        ic.x = ic.plat.x + ic.offsetX;
        ic.y = ic.plat.y + ic.plat.height + 11;
      }

      if (ic.hit) continue;

      const touching =
        Math.abs(penguin.x - ic.x) <
          penguin.radius + ic.w * 0.42 &&
        Math.abs(penguin.y - ic.y) <
          penguin.radius + ic.h * 0.42;

      if (touching) {
        ic.hit = true;

        if (invulnTimer <= 0) {
          demoLives = Math.max(0, demoLives - 1);
          invulnTimer = 1.5;

          screenShake = 0.25;

          spawnParticles(
            penguin.x,
            penguin.y,
            "#fb7185",
            20,
            1.2
          );

          addPopup(
            penguin.x,
            penguin.y - 25,
            "−1 VIDA",
            "#fb7185"
          );

          SoundEngine.playLifeLost();
          updateDemoHud();

          if (demoLives === 0) {
            addPopup(
              penguin.x,
              penguin.y - 55,
              "VIDAS RESTAURADAS!",
              "#facc15"
            );

            demoLives = MAX_LIVES;
            updateDemoHud();
          }
        }
      }
    }

    // Inicializa sobre a plataforma de partida.
    if (!demoCurrentPlatform) {
      demoCurrentPlatform = platforms[0] || null;

      if (!demoCurrentPlatform) return;

      penguin.x =
        demoCurrentPlatform.x + demoCurrentPlatform.width * 0.5;
      penguin.y = demoCurrentPlatform.y - penguin.radius;
      penguin.vy = 0;
    }

    // Escolhe um trampolim alcançável.
    if (!demoTargetPlatform) {
      const jumpHeight =
        (lvl.jumpImpulse * lvl.jumpImpulse) / (2 * lvl.gravity);

      let best = null;
      let bestScore = Infinity;

      let selectedSegment = null;

      for (const p of platforms) {
        if (p === demoCurrentPlatform || p.type === "summit") continue;

        const verticalGap = demoCurrentPlatform.y - p.y;

        if (
          verticalGap < 30 ||
          verticalGap > jumpHeight * 0.88
        ) continue;

        let targetX = p.x + p.width * 0.5;
        let candidateSegment = null;

        if (p.type === "fragile" && p.segments) {
          const intactSegments = p.segments.filter(
            seg => seg.state === "intact"
          );

          if (!intactSegments.length) continue;

          intactSegments.sort((a, b) => {
            const ax = p.x + (a.index + 0.5) * (p.width / 4);
            const bx = p.x + (b.index + 0.5) * (p.width / 4);
            return Math.abs(ax - penguin.x) - Math.abs(bx - penguin.x);
          });

          candidateSegment = intactSegments[0];
          targetX =
            p.x + (candidateSegment.index + 0.5) * (p.width / 4);
        }

        const horizontalGap = Math.abs(targetX - penguin.x);
        if (horizontalGap > 220) continue;

        const score =
          horizontalGap +
          Math.abs(verticalGap - jumpHeight * 0.58) * 0.30;

        if (score < bestScore) {
          bestScore = score;
          best = p;
          selectedSegment = candidateSegment;
        }
      }

      if (!best) {
        resetDemoScene();
        return;
      }

      demoTargetPlatform = best;
      demoTargetSegment = selectedSegment;
      penguin.y = demoCurrentPlatform.y - penguin.radius;

      // O trampolim amarelo aplica o impulso especial.
      penguin.vy = demoCurrentPlatform.type === "spring"
        ? lvl.springImpulse
        : lvl.jumpImpulse;
      demoCurrentPlatform.bounce = 1;
    }

    // Deslocamento horizontal em direção ao destino.
    if (demoTargetPlatform) {
      const targetX =
        demoTargetPlatform.x + demoTargetPlatform.width * 0.5;
      const dx = targetX - penguin.x;
      const speed = 270;

      penguin.x += Math.max(
        -speed * dt,
        Math.min(speed * dt, dx)
      );

      if (Math.abs(dx) > 3) {
        penguin.facing = dx < 0 ? -1 : 1;
      }
    }

    // Física do salto.
    const previousBottom = penguin.y + penguin.radius;

    penguin.vy = Math.min(
      820,
      penguin.vy + lvl.gravity * dt
    );

    penguin.y += penguin.vy * dt;

    // Aterrissa na primeira plataforma encontrada durante a descida.
    if (penguin.vy >= 0) {
      const currentBottom = penguin.y + penguin.radius;
      const footLeft = penguin.x - penguin.radius * 0.6;
      const footRight = penguin.x + penguin.radius * 0.6;

      let landedPlatform = null;
      let landedSegment = null;

      for (const p of platforms) {
        if (p.type === "summit") continue;

        const crossed =
          previousBottom <= p.y + 8 &&
          currentBottom >= p.y;

        if (!crossed) continue;

        const overlaps =
          footRight >= p.x &&
          footLeft <= p.x + p.width;

        if (!overlaps) continue;

        let candidateSegment = null;

        if (p.type === "fragile" && p.segments) {
          const segW = p.width / 4;

          candidateSegment = p.segments.find((seg) => {
            if (seg.state !== "intact" && seg.state !== "shaking") {
              return false;
            }

            const segLeft = p.x + seg.index * segW;
            const segRight = segLeft + segW;

            return footRight >= segLeft && footLeft <= segRight;
          });

          if (!candidateSegment) continue;
        }

        // Menor coordenada Y = plataforma mais alta encontrada.
        if (!landedPlatform || p.y < landedPlatform.y) {
          landedPlatform = p;
          landedSegment = candidateSegment;
        }
      }

      if (landedPlatform) {
        const p = landedPlatform;

        penguin.y = p.y - penguin.radius;
        penguin.vy = 0;

        p.bounce = 1;
        demoCurrentPlatform = p;

        if (p.type === "fragile" && landedSegment) {
          if (landedSegment.state === "intact") {
            landedSegment.state = "shaking";
            landedSegment.timer = 0.35;

            SoundEngine.playIceCrack();

            spawnParticles(
              p.x + (landedSegment.index + 0.5) * (p.width / 4),
              p.y,
              "#fecdd3",
              8,
              0.8
            );
          } else {
            SoundEngine.playJump();
          }
        } else if (p.type === "spring") {
          penguin.squashX = 0.68;
          penguin.squashY = 1.38;

          SoundEngine.playSpring();
          spawnParticles(penguin.x, p.y, "#facc15", 16, 1.15);
        } else {
          penguin.squashX = 0.76;
          penguin.squashY = 1.28;

          SoundEngine.playJump();
          spawnParticles(penguin.x, p.y, "#bae6fd", 7, 0.75);
        }

        demoTargetPlatform = null;
        demoTargetSegment = null;
      }
    }

    // Atualiza partículas e textos flutuantes.
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];

      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 280 * dt;
      pt.life -= dt;

      if (pt.life <= 0) {
        particles.splice(i, 1);
      }
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];

      pp.y += pp.vy * dt;
      pp.life -= dt;

      if (pp.life <= 0) {
        popups.splice(i, 1);
      }
    }

    // Câmera acompanha a subida.
    const desiredCamY = Math.min(
      0,
      penguin.y - viewH * 0.45
    );

    if (desiredCamY < cameraY) {
      cameraY +=
        (desiredCamY - cameraY) * Math.min(1, 5 * dt);
    }

    const climbed = Math.max(
      0,
      startFloorY - (penguin.y + penguin.radius)
    );

    if (climbed > maxClimbedPx) {
      maxClimbedPx = climbed;
    }

    if (
      penguin.y > cameraY + viewH + 60 ||
      penguin.y < summitWorldY + 180
    ) {
      resetDemoScene();
    }
  }

  function updateGame(dt) {
    timeElapsed += dt;
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt);

    const lvl = LEVELS[gameState === "title" ? 0 : currentLevelIdx];

    const activeSnow = Math.round(snowParticles.length * Math.max(0.28, lvl.snowDensity));
    for (let i = 0; i < activeSnow; i++) {
      const s = snowParticles[i];
      s.sway += dt * 1.9;
      s.x += (currentWindVx * 1.15 + Math.sin(s.sway) * 20) * dt;
      s.y += s.vy * dt;
      if (s.y > viewH) {
        s.y = -6;
        s.x = Math.random() * viewW;
      }
      if (s.x < 0) s.x += viewW;
      else if (s.x > viewW) s.x -= viewW;
    }

    if (gameState === "title") {
      updateDemoAttract(dt, lvl);
      return;
    }

    if (gameState !== "playing") {
      penguin.squashX += (1 - penguin.squashX) * 0.16;
      penguin.squashY += (1 - penguin.squashY) * 0.16;
      return;
    }

    elapsedTimeSec += dt;
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

    // Ciclo de rajadas de vento com aviso visual prévio
    if (lvl.windForce > 0) {
      windCycleTimer += dt;
      const cycleLen = 6.5;
      const cycleIndex = Math.floor(windCycleTimer / cycleLen);
      const phase = windCycleTimer % cycleLen;
      windNextDir = lvl.windGusty ? (cycleIndex % 2 === 0 ? 1 : -1) : 1;

      if (phase < 1.35) {
        windWarningActive = true;
        currentWindVx = 0;
      } else if (phase < 4.25) {
        windWarningActive = false;
        currentWindVx = windNextDir * lvl.windForce;
      } else {
        windWarningActive = false;
        currentWindVx = 0;
      }
    } else {
      windWarningActive = false;
      currentWindVx = 0;
    }
    updateStatusPills();

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) fishCombo = 0;
    }

    penguin.blinkTimer -= dt;
    if (penguin.blinkTimer <= 0) {
      if (penguin.blinking) {
        penguin.blinking = false;
        penguin.blinkTimer = 2.3 + Math.random() * 2.4;
      } else {
        penguin.blinking = true;
        penguin.blinkTimer = 0.12;
      }
    }

    const sens = getSensitivity();
    const maxHorizSpeed = 420 * sens.speedMul;

    let axis = 0;
    if (keys.left || padKeys.left) axis -= 1;
    if (keys.right || padKeys.right) axis += 1;
    if (axis === 0 && saveData.sensorEnabled && tiltSensor.active) {
      axis = tiltSensor.steer;
    }

    if (dragControl.targetX !== null && axis === 0) {
      const diffX = dragControl.targetX - penguin.x;
      const desiredVx = Math.max(-maxHorizSpeed * 1.35, Math.min(maxHorizSpeed * 1.35, diffX * 13));
      penguin.vx += (desiredVx + currentWindVx * 0.7 - penguin.vx) * Math.min(1, 22 * dt);
    } else {
      const targetVx = axis * maxHorizSpeed + currentWindVx;
      penguin.vx += (targetVx - penguin.vx) * Math.min(1, 16 * dt);
    }

    if (penguin.vx < -14) penguin.facing = -1;
    else if (penguin.vx > 14) penguin.facing = 1;

    const prevY = penguin.y;
    penguin.vy = Math.min(920, penguin.vy + lvl.gravity * dt);
    penguin.x += penguin.vx * dt;
    penguin.y += penguin.vy * dt;

    if (penguin.x < -penguin.radius) {
      penguin.x = viewW + penguin.radius;
      if (dragControl.targetX !== null) dragControl.targetX = penguin.x;
    } else if (penguin.x > viewW + penguin.radius) {
      penguin.x = -penguin.radius;
      if (dragControl.targetX !== null) dragControl.targetX = penguin.x;
    }

    // Atualiza plataformas e os 4 blocos vermelhos independentes (~0.35s)
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.bounce > 0) p.bounce = Math.max(0, p.bounce - dt * 4.5);

      if (p.type === "moving") {
        p.x += p.vx * dt;
        if (p.x < 10) {
          p.x = 10;
          p.vx = Math.abs(p.vx);
        } else if (p.x + p.width > viewW - 10) {
          p.x = viewW - 10 - p.width;
          p.vx = -Math.abs(p.vx);
        }
      } else if (p.type === "fragile" && p.segments) {
        for (let s = 0; s < 4; s++) {
          const seg = p.segments[s];
          if (seg.state === "shaking") {
            seg.timer -= dt;
            if (seg.timer <= 0) {
              seg.state = "falling";
              seg.fallVy = 95;
              spawnParticles(p.x + (s + 0.5) * (p.width / 4), p.y + 8, "#fda4af", 9, 0.9);
            }
          } else if (seg.state === "falling") {
            seg.fallVy += 920 * dt;
            seg.fallY += seg.fallVy * dt;
            if (p.y + seg.fallY > cameraY + viewH + 80) seg.state = "gone";
          }
        }
      }
    }

    // Colisão com plataformas (ponte vermelha: cai APENAS o segmento exato sob os pés)
    if (penguin.vy >= 0) {
      const prevFootY = prevY + penguin.radius;
      const currFootY = penguin.y + penguin.radius;
      const footLeft = penguin.x - penguin.radius * 0.58;
      const footRight = penguin.x + penguin.radius * 0.58;

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (prevFootY > p.y + 12 || currFootY < p.y) continue;

        if (p.type === "fragile" && p.segments) {
          const segW = p.width / 4;
          const candidateIndices = [
            Math.max(0, Math.min(3, Math.floor((penguin.x - p.x) / segW))),
            Math.max(0, Math.min(3, Math.floor((footLeft - p.x) / segW))),
            Math.max(0, Math.min(3, Math.floor((footRight - p.x) / segW)))
          ];

          let landedSeg = null;
          for (let c = 0; c < candidateIndices.length; c++) {
            const idx = candidateIndices[c];
            const seg = p.segments[idx];
            const segLeft = p.x + idx * segW;
            const segRight = segLeft + segW;
            if ((seg.state === "intact" || seg.state === "shaking") && footRight >= segLeft && footLeft <= segRight) {
              landedSeg = seg;
              break;
            }
          }

          if (landedSeg) {
            penguin.y = p.y - penguin.radius;
            penguin.vy = activeSpringBoost ? lvl.springImpulse * 0.92 : lvl.jumpImpulse;
            penguin.squashX = 0.74;
            penguin.squashY = 1.30;
            p.bounce = 1;

            if (landedSeg.state === "intact") {
              landedSeg.state = "shaking";
              landedSeg.timer = 0.35;
              SoundEngine.playIceCrack();
              spawnParticles(p.x + (landedSeg.index + 0.5) * segW, p.y, "#fecdd3", 8, 0.8);
            } else {
              SoundEngine.playJump();
            }
            break;
          }
        } else if (footRight >= p.x && footLeft <= p.x + p.width) {
          penguin.y = p.y - penguin.radius;
          p.bounce = 1;

          if (p.type === "summit") {
            penguin.vy = lvl.jumpImpulse * 0.8;
            score += 350 * lvl.id + lives * 40;
            saveData.crystals += lvl.rewardCrystals;

            const earnedStars = calculateLevelStars();
            saveData.bestHeights[lvl.id] = lvl.targetHeight;
            saveData.bestStars[lvl.id] = Math.max(saveData.bestStars[lvl.id] || 0, earnedStars);
            const prevBestTime = saveData.bestTimes[lvl.id];
            if (!prevBestTime || elapsedTimeSec < prevBestTime) {
              saveData.bestTimes[lvl.id] = Number(elapsedTimeSec.toFixed(1));
            }
            if (lvl.id < LEVELS.length && saveData.unlockedLevel < lvl.id + 1) {
              saveData.unlockedLevel = lvl.id + 1;
            }
            persistSave();

            SoundEngine.playLevelWin();
            spawnParticles(penguin.x, penguin.y - 8, "#facc15", 30, 1.3);

            AdBridge.showInterstitialBetweenLevels(lvl.id, () => {
              if (currentLevelIdx + 1 < LEVELS.length) {
                openOverlay("level_clear");
              } else {
                openOverlay("victory");
              }
            });
            return;
          }

          if (p.type === "spring") {
            penguin.vy = lvl.springImpulse;
            penguin.squashX = 0.68;
            penguin.squashY = 1.38;
            SoundEngine.playSpring();
            spawnParticles(penguin.x, p.y, "#facc15", 16, 1.15);
          } else {
            penguin.vy = activeSpringBoost ? lvl.springImpulse * 0.92 : lvl.jumpImpulse;
            penguin.squashX = 0.76;
            penguin.squashY = 1.28;
            SoundEngine.playJump();
            spawnParticles(penguin.x, p.y, "#bae6fd", 7, 0.75);
          }
          break;
        }
      }
    }

    // Pingentes de gelo presos sob as plataformas
    for (let i = 0; i < icicles.length; i++) {
      const ic = icicles[i];
      if (ic.plat) {
        ic.x = ic.plat.x + ic.offsetX;
        ic.y = ic.plat.y + ic.plat.height + 11;
      }
      if (ic.hit) continue;
      if (Math.abs(penguin.x - ic.x) < penguin.radius + ic.w * 0.42 && Math.abs(penguin.y - ic.y) < penguin.radius + ic.h * 0.42) {
        ic.hit = true;
        if (damagePenguin(ic.x, "PINGENTE!", false)) return;
      }
    }

    // Fase 10: Foca-leopardo predadora subindo de baixo para cima + familiares jogando gelo nela
    if (sealBoss.active) {
      sealBoss.swimPhase += dt * 6.0;
      if (sealBoss.biteCooldown > 0) sealBoss.biteCooldown = Math.max(0, sealBoss.biteCooldown - dt);

      const dxToPenguin = penguin.x - sealBoss.x;
      if (Math.abs(dxToPenguin) > 4) {
        sealBoss.facing = dxToPenguin >= 0 ? 1 : -1;
      }

      const desiredSealX = penguin.x + Math.sin(sealBoss.swimPhase * 0.45) * 42;
      sealBoss.x += (Math.max(42, Math.min(viewW - 42, desiredSealX)) - sealBoss.x) * Math.min(1, 3.4 * dt);

      const distToPenguin = Math.hypot(penguin.x - sealBoss.x, penguin.y - sealBoss.y);
      const targetJaw = sealBoss.stunTimer > 0
        ? 0.15
        : (distToPenguin < 140 ? 0.95 : 0.42 + Math.sin(sealBoss.swimPhase * 1.4) * 0.18);
      sealBoss.jawOpen += (targetJaw - sealBoss.jawOpen) * Math.min(1, 10 * dt);

      if (sealBoss.stunTimer > 0) {
        sealBoss.stunTimer = Math.max(0, sealBoss.stunTimer - dt);
        sealBoss.y += 155 * dt;
      } else {
        const climbChaseSpeed = 128;
        sealBoss.y -= climbChaseSpeed * dt;
        const maxGapBelow = penguin.y + 230;
        if (sealBoss.y > maxGapBelow) {
          sealBoss.y = maxGapBelow;
        }
      }

      if (distToPenguin < penguin.radius + 26 && sealBoss.stunTimer <= 0 && sealBoss.biteCooldown <= 0) {
        sealBoss.biteCooldown = 1.2;
        sealBoss.jawOpen = 1.0;
        if (damagePenguin(sealBoss.x, "MORDIDA DA FOCA!", true)) return;
      }

      familySpawnTimer -= dt;
      if (familySpawnTimer <= 0) {
        familySpawnTimer = 5.0;
        const fromLeft = sealBoss.x >= viewW * 0.5;
        const allyY = Math.min(penguin.y + 85, sealBoss.y - 38);
        familyAllies.push({
          x: fromLeft ? -26 : viewW + 26,
          targetX: fromLeft ? 28 : viewW - 28,
          y: allyY,
          fromLeft: fromLeft,
          scarfColor: Math.random() < 0.5 ? "#38bdf8" : "#34d399",
          life: 2.2,
          thrown: false
        });
      }

      for (let i = familyAllies.length - 1; i >= 0; i--) {
        const ally = familyAllies[i];
        ally.life -= dt;
        ally.x += (ally.targetX - ally.x) * Math.min(1, 8 * dt);

        if (!ally.thrown && Math.abs(ally.x - ally.targetX) < 8) {
          ally.thrown = true;
          const dx = sealBoss.x - ally.x;
          const dy = sealBoss.y - ally.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const speed = 370;
          iceProjectiles.push({
            x: ally.x + (ally.fromLeft ? 14 : -14),
            y: ally.y,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
            rot: 0
          });
        }

        if (ally.life <= 0) {
          familyAllies.splice(i, 1);
        }
      }

      for (let i = iceProjectiles.length - 1; i >= 0; i--) {
        const pr = iceProjectiles[i];
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.rot += dt * 10;

        if (Math.hypot(pr.x - sealBoss.x, pr.y - sealBoss.y) < 32) {
          sealBoss.stunTimer = 2.7;
          sealBoss.y += 76;
          score += 120;
          SoundEngine.playIceThrowHit();
          spawnParticles(sealBoss.x, sealBoss.y, "#7dd3fc", 22, 1.25);
          addPopup(sealBoss.x, sealBoss.y - 28, "GELO NA FOCA! +120", "#7dd3fc");
          iceProjectiles.splice(i, 1);
          continue;
        }

        if (pr.x < -50 || pr.x > viewW + 50 || pr.y > cameraY + viewH + 120 || pr.y < cameraY - 120) {
          iceProjectiles.splice(i, 1);
        }
      }
    }

    penguin.squashX += (1 - penguin.squashX) * Math.min(1, 14 * dt);
    penguin.squashY += (1 - penguin.squashY) * Math.min(1, 14 * dt);
    penguin.wingAngle = penguin.vy < 0 ? -0.65 : 0.35;
    penguin.scarfPhase += dt * (9 + Math.abs(penguin.vx) * 0.03 + Math.abs(currentWindVx) * 0.05);

    const climbedPx = Math.max(0, startFloorY - (penguin.y + penguin.radius));
    if (climbedPx > maxClimbedPx) {
      const deltaPx = climbedPx - maxClimbedPx;
      maxClimbedPx = climbedPx;
      score += Math.round(deltaPx * 0.25);

      const metersNow = Math.min(lvl.targetHeight, Math.round(maxClimbedPx / PX_PER_METER));
      if (metersNow > (saveData.bestHeights[lvl.id] || 0)) {
        saveData.bestHeights[lvl.id] = metersNow;
        persistSave();
      }
    }

    const desiredCamY = Math.min(0, penguin.y - viewH * 0.43);
    if (desiredCamY < cameraY) {
      cameraY += (desiredCamY - cameraY) * Math.min(1, 11 * dt);
    }

    abyssWorldY -= lvl.abyssSpeed * dt;
    const maxAbyssLag = cameraY + viewH + 56;
    if (abyssWorldY > maxAbyssLag) abyssWorldY = maxAbyssLag;

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      if (f.collected) continue;
      f.bob += dt * 3.8;

      if (activeMagnet) {
        const dx = penguin.x - f.x;
        const dy = penguin.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < 155 && d > 1) {
          f.x += (dx / d) * 290 * dt;
          f.y += (dy / d) * 290 * dt;
        }
      }

      if (Math.hypot(penguin.x - f.x, penguin.y - f.y) <= penguin.radius + f.r + 5) {
        f.collected = true;
        fishCount += 1;
        fishCombo += 1;
        comboTimer = 2.8;
        const pts = 50 * Math.min(5, fishCombo);
        score += pts;
        saveData.crystals += 2;
        persistSave();
        SoundEngine.playFish(fishCombo);
        spawnParticles(f.x, f.y, "#facc15", 12, 1.0);
        addPopup(f.x, f.y - 12, fishCombo > 1 ? `+${pts} (x${fishCombo})` : `+${pts}`, "#facc15");
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 280 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.y += pp.vy * dt;
      pp.life -= dt;
      if (pp.life <= 0) popups.splice(i, 1);
    }

    if (penguin.y - penguin.radius > abyssWorldY) {
      handleAbyssFall();
      return;
    }

    updateHud();
  }

  /* =========================================================================
     13. RENDERIZAÇÃO DA FOCA PREDADORA REALISTA (DENTES, PRESAS E GARRAS)
     ========================================================================= */
  function drawPredatorSeal() {
    if (!sealBoss.active) return;

    const flipperSwing = Math.sin(sealBoss.swimPhase) * 0.28;
    const jawAngle = sealBoss.jawOpen * 0.42;

    ctx.save();
    ctx.translate(sealBoss.x, sealBoss.y);
    ctx.scale(sealBoss.facing, 1);
    if (sealBoss.stunTimer > 0) ctx.globalAlpha = 0.78;

    // 1. Cauda traseira bifurcada com nadadeiras
    ctx.save();
    ctx.translate(-32, 6);
    ctx.rotate(Math.sin(sealBoss.swimPhase * 0.8) * 0.16);
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(-18, -14);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-20, 12);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Corpo hidrodinâmico robusto de foca-leopardo
    const bodyGrad = ctx.createLinearGradient(0, -24, 0, 22);
    bodyGrad.addColorStop(0, "#475569");
    bodyGrad.addColorStop(0.55, "#64748b");
    bodyGrad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(-4, 3, 34, 20, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Manchas escuras características de foca-leopardo no dorso
    ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
    const spots = [
      [-16, -6, 3.2], [-8, -10, 2.6], [2, -8, 3.4],
      [-20, 2, 2.5], [-10, 0, 2.8], [8, -2, 2.4]
    ];
    for (let i = 0; i < spots.length; i++) {
      ctx.beginPath();
      ctx.arc(spots[i][0], spots[i][1], spots[i][2], 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Nadadeira dianteira com GARRAS AFIADAS E CURVAS bem visíveis
    ctx.save();
    ctx.translate(-2, 11);
    ctx.rotate(flipperSwing);
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.quadraticCurveTo(10, 4, 18, 16);
    ctx.quadraticCurveTo(4, 19, -8, 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    for (let c = 0; c < 4; c++) {
      const gx = 9 + c * 2.5;
      const gy = 14 - c * 1.1;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + 5, gy + 3, gx + 7, gy + 7);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Cabeça articulada com focinho, bigodes, olhos expressivos, DENTES E PRESAS
    ctx.save();
    ctx.translate(22, -7);

    // Mandíbula inferior articulada
    ctx.save();
    ctx.rotate(jawAngle);
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(22, 4);
    ctx.quadraticCurveTo(20, 11, -2, 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    const lowerTeethX = [4, 8, 12, 16, 19];
    for (let t = 0; t < lowerTeethX.length; t++) {
      const tx = lowerTeethX[t];
      const th = t === 3 ? 6.5 : 4.2;
      ctx.beginPath();
      ctx.moveTo(tx - 1.8, 3);
      ctx.lineTo(tx, 3 - th);
      ctx.lineTo(tx + 1.8, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Interior da boca aberta
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(21, -2);
    ctx.lineTo(18, 5 + jawAngle * 10);
    ctx.lineTo(-2, 5);
    ctx.closePath();
    ctx.fill();

    // Focinho / crânio superior
    ctx.save();
    ctx.rotate(-jawAngle * 0.45);
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.quadraticCurveTo(10, -13, 24, -4);
    ctx.lineTo(22, 1);
    ctx.lineTo(-8, 2);
    ctx.closePath();
    ctx.fill();

    // Dentes superiores afiados + presas caninas longas
    ctx.fillStyle = "#ffffff";
    const upperTeethX = [3, 7, 11, 15, 19];
    for (let t = 0; t < upperTeethX.length; t++) {
      const tx = upperTeethX[t];
      const th = t === 3 ? 7.5 : 4.5;
      ctx.beginPath();
      ctx.moveTo(tx - 1.9, 0.5);
      ctx.lineTo(tx, 0.5 + th);
      ctx.lineTo(tx + 1.9, 0.5);
      ctx.closePath();
      ctx.fill();
    }

    // Narina preta
    ctx.fillStyle = "#090d16";
    ctx.beginPath();
    ctx.arc(21, -4.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Olho expressivo e ameaçador
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(6, -6, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(6.8, -6, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(10, -8);
    ctx.stroke();

    // Bigodes sensoriais
    ctx.strokeStyle = "rgba(248, 250, 252, 0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, -2);
    ctx.lineTo(27, -4);
    ctx.moveTo(16, -1);
    ctx.lineTo(27, 0);
    ctx.restore();

    ctx.restore();
    ctx.restore();

    if (sealBoss.stunTimer > 0) {
      ctx.save();
      ctx.fillStyle = "#fef08a";
      ctx.font = "800 10.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("❄️ ATORDOADA PELO GELO! ❄️", sealBoss.x, sealBoss.y - 30);
      ctx.restore();
    }
  }

  function drawPenguin(x = penguin.x, y = penguin.y, displayScale = 1, idle = false) {
    ctx.save();
    const idleBob = idle ? Math.sin(timeElapsed * 1.3) * 1.2 : 0;
    const facing = idle ? 1 : penguin.facing;
    const squashX = gameState === "title" || idle ? 1 : penguin.squashX;
    const squashY = gameState === "title" || idle ? 1 : penguin.squashY;
    ctx.translate(x, y + idleBob);
    ctx.scale(facing * squashX * displayScale, squashY * displayScale);
    if (invulnTimer > 0 && Math.floor(timeElapsed * 16) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.ellipse(-6, 15, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6, 15, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.ellipse(2.5, 2, 10.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.ellipse(-8, 2, 4.6, 10.5, idle ? Math.sin(timeElapsed * 1.1) * 0.04 : penguin.wingAngle, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.roundRect(-12, -6, 24, 5, 2.5);
    ctx.fill();
    const scarfFlutter = Math.sin(idle ? timeElapsed * 1.4 : penguin.scarfPhase) * (idle ? 1.2 : 3.5);
    ctx.beginPath();
    ctx.roundRect(-20, -5 + scarfFlutter * 0.45, 10, 4.5, 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(6.5, -10, 4.2, 0, Math.PI * 2);
    ctx.fill();

    if (!penguin.blinking) {
      ctx.fillStyle = "#090d16";
      ctx.beginPath();
      ctx.arc(7.8, -10, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "#090d16";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3.8, -10);
      ctx.lineTo(9.8, -10);
      ctx.stroke();
    }

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(11, -8);
    ctx.lineTo(19.5, -5.5);
    ctx.lineTo(11, -3);
    ctx.closePath();
    ctx.fill();

    if (activeShield) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* =========================================================================
     14. RENDERIZAÇÃO GERAL DO CENÁRIO, PLATAFORMAS, ARMADILHAS E PINGUIM
     ========================================================================= */
  function renderFrame() {
    const lvl = LEVELS[gameState === "title" ? 0 : currentLevelIdx];
    const pal = lvl.palette;

    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    for (let i = 0; i < starsBg.length; i++) {
      const st = starsBg[i];
      const sx = st.x * viewW;
      const sy = ((st.y * viewH - cameraY * 0.12) % viewH + viewH) % viewH;
      const alpha = 0.35 + 0.45 * Math.sin(timeElapsed * 2.1 + st.phase);
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.fillStyle = pal.aurora;
    ctx.beginPath();
    ctx.moveTo(0, viewH * 0.25);
    for (let x = 0; x <= viewW; x += 36) {
      ctx.lineTo(x, viewH * 0.22 + Math.sin(x * 0.009 + timeElapsed * 1.1) * 28);
    }
    ctx.lineTo(viewW, viewH * 0.44);
    ctx.lineTo(0, viewH * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (lvl.id === 1) {
      ctx.save();

      // Montanhas distantes com contornos naturais e paralaxe.
      const farY = ((-cameraY * 0.075) % 100) - 50;

      ctx.fillStyle = "#83b6d7";
      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.70 + farY);
      ctx.bezierCurveTo(
        viewW * 0.12, viewH * 0.61 + farY,
        viewW * 0.15, viewH * 0.43 + farY,
        viewW * 0.29, viewH * 0.47 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.39, viewH * 0.30 + farY,
        viewW * 0.48, viewH * 0.36 + farY,
        viewW * 0.57, viewH * 0.51 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.69, viewH * 0.37 + farY,
        viewW * 0.79, viewH * 0.40 + farY,
        viewW * 0.88, viewH * 0.52 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.94, viewH * 0.56 + farY,
        viewW * 0.98, viewH * 0.58 + farY,
        viewW, viewH * 0.56 + farY
      );
      ctx.lineTo(viewW, viewH);
      ctx.lineTo(0, viewH);
      ctx.closePath();
      ctx.fill();

      // Neve suave acompanhando as curvas dos picos.
      ctx.fillStyle = "rgba(239, 249, 255, 0.88)";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.17, viewH * 0.49 + farY);
      ctx.bezierCurveTo(
        viewW * 0.21, viewH * 0.43 + farY,
        viewW * 0.25, viewH * 0.43 + farY,
        viewW * 0.29, viewH * 0.47 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.34, viewH * 0.39 + farY,
        viewW * 0.38, viewH * 0.37 + farY,
        viewW * 0.43, viewH * 0.40 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.36, viewH * 0.40 + farY,
        viewW * 0.34, viewH * 0.47 + farY,
        viewW * 0.29, viewH * 0.50 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.24, viewH * 0.47 + farY,
        viewW * 0.21, viewH * 0.50 + farY,
        viewW * 0.17, viewH * 0.49 + farY
      );
      ctx.fill();

      // Montanhas intermediárias, mais escuras e com relevo arredondado.
      const midY = ((-cameraY * 0.17) % 145) - 72;

      ctx.fillStyle = "#245b83";
      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.80 + midY);
      ctx.bezierCurveTo(
        viewW * 0.13, viewH * 0.69 + midY,
        viewW * 0.16, viewH * 0.56 + midY,
        viewW * 0.29, viewH * 0.59 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.39, viewH * 0.49 + midY,
        viewW * 0.48, viewH * 0.54 + midY,
        viewW * 0.56, viewH * 0.67 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.68, viewH * 0.54 + midY,
        viewW * 0.79, viewH * 0.57 + midY,
        viewW * 0.87, viewH * 0.68 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.93, viewH * 0.71 + midY,
        viewW * 0.97, viewH * 0.69 + midY,
        viewW, viewH * 0.66 + midY
      );
      ctx.lineTo(viewW, viewH);
      ctx.lineTo(0, viewH);
      ctx.closePath();
      ctx.fill();

      // Faixas de neve sobre as encostas intermediárias.
      ctx.strokeStyle = "rgba(222, 242, 255, 0.72)";
      ctx.lineWidth = Math.max(5, viewW * 0.012);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.18, viewH * 0.64 + midY);
      ctx.bezierCurveTo(
        viewW * 0.22, viewH * 0.59 + midY,
        viewW * 0.25, viewH * 0.57 + midY,
        viewW * 0.30, viewH * 0.61 + midY
      );
      ctx.moveTo(viewW * 0.68, viewH * 0.60 + midY);
      ctx.bezierCurveTo(
        viewW * 0.73, viewH * 0.56 + midY,
        viewW * 0.79, viewH * 0.58 + midY,
        viewW * 0.84, viewH * 0.66 + midY
      );
      ctx.stroke();

      // Paredões laterais com silhuetas curvas.
      const wallY = ((-cameraY * 0.30) % 120) - 60;

      const wallGradient = ctx.createLinearGradient(0, 0, viewW * 0.17, 0);
      wallGradient.addColorStop(0, "#164b70");
      wallGradient.addColorStop(0.65, "#347da5");
      wallGradient.addColorStop(1, "rgba(74, 151, 190, 0.35)");

      ctx.fillStyle = wallGradient;
      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.38 + wallY);
      ctx.bezierCurveTo(
        viewW * 0.07, viewH * 0.43 + wallY,
        viewW * 0.045, viewH * 0.56 + wallY,
        viewW * 0.105, viewH * 0.65 + wallY
      );
      ctx.bezierCurveTo(
        viewW * 0.14, viewH * 0.76 + wallY,
        viewW * 0.10, viewH * 0.87 + wallY,
        viewW * 0.17, viewH
      );
      ctx.lineTo(0, viewH);
      ctx.closePath();
      ctx.fill();

      const rightWall = ctx.createLinearGradient(
        viewW, 0, viewW * 0.83, 0
      );
      rightWall.addColorStop(0, "#164b70");
      rightWall.addColorStop(0.65, "#347da5");
      rightWall.addColorStop(1, "rgba(74, 151, 190, 0.35)");

      ctx.fillStyle = rightWall;
      ctx.beginPath();
      ctx.moveTo(viewW, viewH * 0.34 + wallY);
      ctx.bezierCurveTo(
        viewW * 0.93, viewH * 0.43 + wallY,
        viewW * 0.96, viewH * 0.57 + wallY,
        viewW * 0.895, viewH * 0.67 + wallY
      );
      ctx.bezierCurveTo(
        viewW * 0.86, viewH * 0.79 + wallY,
        viewW * 0.90, viewH * 0.89 + wallY,
        viewW * 0.83, viewH
      );
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();

      // Fendas e reflexos naturais no gelo.
      ctx.strokeStyle = "rgba(190, 231, 255, 0.40)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(viewW * 0.035, viewH * 0.47 + wallY);
      ctx.bezierCurveTo(
        viewW * 0.07, viewH * 0.52 + wallY,
        viewW * 0.035, viewH * 0.58 + wallY,
        viewW * 0.085, viewH * 0.64 + wallY
      );
      ctx.moveTo(viewW * 0.96, viewH * 0.44 + wallY);
      ctx.bezierCurveTo(
        viewW * 0.92, viewH * 0.50 + wallY,
        viewW * 0.97, viewH * 0.57 + wallY,
        viewW * 0.915, viewH * 0.64 + wallY
      );
      ctx.stroke();

      // Pinheiros: tronco e galhos curvos, sem silhueta triangular.
      function drawPine(x, baseY, size) {
        ctx.save();

        ctx.strokeStyle = "#173f50";
        ctx.lineWidth = Math.max(2, size * 0.055);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, baseY);
        ctx.quadraticCurveTo(
          x + size * 0.015, baseY - size * 0.48,
          x, baseY - size
        );
        ctx.stroke();

        for (let tier = 0; tier < 4; tier++) {
          const y = baseY - size * (0.27 + tier * 0.18);
          const reach = size * (0.43 - tier * 0.065);
          const drop = size * 0.13;

          ctx.strokeStyle = "#174e58";
          ctx.lineWidth = size * (0.105 - tier * 0.012);
          ctx.beginPath();
          ctx.moveTo(x, y - size * 0.10);
          ctx.bezierCurveTo(
            x - reach * 0.34, y - size * 0.06,
            x - reach * 0.72, y + drop * 0.30,
            x - reach, y + drop
          );
          ctx.moveTo(x, y - size * 0.10);
          ctx.bezierCurveTo(
            x + reach * 0.34, y - size * 0.06,
            x + reach * 0.72, y + drop * 0.30,
            x + reach, y + drop
          );
          ctx.stroke();

          ctx.strokeStyle = "rgba(220, 244, 255, 0.88)";
          ctx.lineWidth = Math.max(1.5, size * 0.027);
          ctx.beginPath();
          ctx.moveTo(x - reach * 0.12, y - size * 0.07);
          ctx.quadraticCurveTo(
            x - reach * 0.55, y + drop * 0.05,
            x - reach * 0.91, y + drop * 0.72
          );
          ctx.moveTo(x + reach * 0.12, y - size * 0.07);
          ctx.quadraticCurveTo(
            x + reach * 0.55, y + drop * 0.05,
            x + reach * 0.91, y + drop * 0.72
          );
          ctx.stroke();
        }

        ctx.restore();
      }

      drawPine(viewW * 0.055, viewH * 0.91 + midY * 0.35, viewH * 0.22);
      drawPine(viewW * 0.13, viewH * 0.98 + midY * 0.35, viewH * 0.15);
      drawPine(viewW * 0.88, viewH * 0.97 + midY * 0.35, viewH * 0.17);
      drawPine(viewW * 0.95, viewH * 0.90 + midY * 0.35, viewH * 0.23);

      // Brilho frio e discreto nas paredes de gelo.
      const glow = 0.5 + Math.sin(timeElapsed * 1.7) * 0.12;
      ctx.fillStyle = `rgba(164, 225, 255, ${glow * 0.10})`;
      ctx.fillRect(0, 0, viewW, viewH);

      ctx.restore();
    } else {
      // Cenário original das demais fases, preservado.
      const farShift = (cameraY * 0.18) % 180;
      ctx.fillStyle = pal.mountainFar;
      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.68 + farShift * 0.2);
      ctx.lineTo(viewW * 0.25, viewH * 0.44 + farShift * 0.2);
      ctx.lineTo(viewW * 0.55, viewH * 0.66 + farShift * 0.2);
      ctx.lineTo(viewW * 0.85, viewH * 0.38 + farShift * 0.2);
      ctx.lineTo(viewW, viewH * 0.62 + farShift * 0.2);
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.mountainNear;
      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.78);
      ctx.lineTo(viewW * 0.35, viewH * 0.56);
      ctx.lineTo(viewW * 0.68, viewH * 0.76);
      ctx.lineTo(viewW, viewH * 0.52);
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();
    }

    const activeSnow = Math.round(snowParticles.length * Math.max(0.28, lvl.snowDensity));
    ctx.fillStyle = pal.snow;
    for (let i = 0; i < activeSnow; i++) {
      const s = snowParticles[i];
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (gameState === "playing" && (windWarningActive || Math.abs(currentWindVx) >= 18)) {
      const dir = windWarningActive ? windNextDir : Math.sign(currentWindVx);
      const edgeX = dir > 0 ? 12 : viewW - 12;
      ctx.save();
      ctx.strokeStyle = windWarningActive ? "rgba(250, 204, 21, 0.55)" : "rgba(251, 113, 133, 0.65)";
      ctx.lineWidth = 2.5;
      for (let wy = 110; wy < viewH - 90; wy += 75) {
        const shift = ((timeElapsed * (windWarningActive ? 60 : 180)) % 26) * dir;
        ctx.beginPath();
        ctx.moveTo(edgeX, wy);
        ctx.lineTo(edgeX + shift, wy);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * 10 : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * 10 : 0;
    ctx.translate(shakeX, -cameraY + shakeY);

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.y < cameraY - 90 || p.y > cameraY + viewH + 110) continue;

      const py = p.y + Math.sin(p.bounce * Math.PI) * 4;

      if (p.type === "fragile" && p.segments) {
        const segW = p.width / 4;
        const gap = 2;
        for (let s = 0; s < 4; s++) {
          const seg = p.segments[s];
          if (seg.state === "gone") continue;

          const bx = p.x + s * segW + gap * 0.5 + (seg.state === "shaking" ? (Math.random() - 0.5) * 5 : 0);
          const by = py + seg.fallY + (seg.state === "shaking" ? (Math.random() - 0.5) * 3 : 0);
          const bw = segW - gap;

          ctx.save();
          if (seg.state === "falling") ctx.globalAlpha = Math.max(0.15, 1 - seg.fallY / 180);

          ctx.fillStyle = "#be123c";
          ctx.beginPath();
          ctx.roundRect(bx, by + 4, bw, p.height - 4, 5);
          ctx.fill();

          ctx.fillStyle = "#fb7185";
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 7, 4);
          ctx.fill();

          if (seg.state === "shaking") {
            ctx.strokeStyle = "#fff1f2";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(bx + bw * 0.3, by + 2);
            ctx.lineTo(bx + bw * 0.55, by + 9);
            ctx.lineTo(bx + bw * 0.4, by + 15);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (p.type === "summit") {
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.roundRect(p.x, py, p.width, p.height, 10);
        ctx.fill();

        const cx = p.x + p.width * 0.5;
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, py);
        ctx.lineTo(cx, py - 56);
        ctx.stroke();

        const waveFlag = Math.sin(timeElapsed * 6) * 3;
        ctx.fillStyle = "#34d399";
        ctx.beginPath();
        ctx.moveTo(cx, py - 56);
        ctx.lineTo(cx + 34, py - 44 + waveFlag);
        ctx.lineTo(cx, py - 32);
        ctx.closePath();
        ctx.fill();
      } else {
        let topCol = pal.solidTop;
        let bodyCol = pal.solidBody;
        if (p.type === "moving") {
          topCol = "#a7f3d0";
          bodyCol = "#059669";
        } else if (p.type === "spring") {
          topCol = "#fef08a";
          bodyCol = "#ca8a04";
        }

        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.roundRect(p.x, py + 4, p.width, p.height - 4, 8);
        ctx.fill();

        ctx.fillStyle = topCol;
        ctx.beginPath();
        ctx.roundRect(p.x, py, p.width, 8, 6);
        ctx.fill();

        if (p.type === "spring") {
          ctx.fillStyle = "#facc15";
          ctx.beginPath();
          ctx.roundRect(p.x + p.width * 0.5 - 13, py - 6, 26, 7, 3.5);
          ctx.fill();
        }
      }
    }

    for (let i = 0; i < icicles.length; i++) {
      const ic = icicles[i];
      if (ic.hit || ic.y < cameraY - 60 || ic.y > cameraY + viewH + 60) continue;
      ctx.save();
      ctx.translate(ic.x, ic.y);
      ctx.fillStyle = "#fda4af";
      ctx.beginPath();
      ctx.moveTo(-ic.w * 0.5, -ic.h * 0.5);
      ctx.lineTo(ic.w * 0.5, -ic.h * 0.5);
      ctx.lineTo(0, ic.h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#e11d48";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      if (f.collected || f.y < cameraY - 60 || f.y > cameraY + viewH + 60) continue;
      const fy = f.y + Math.sin(f.bob) * 4;
      ctx.save();
      ctx.translate(f.x, fy);
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-14, -5);
      ctx.lineTo(-14, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (sealBoss.active) {
      for (let i = 0; i < familyAllies.length; i++) {
        const ally = familyAllies[i];
        ctx.save();
        ctx.translate(ally.x, ally.y);
        ctx.scale(ally.fromLeft ? 1 : -1, 1);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.ellipse(2, 1, 8, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ally.scarfColor;
        ctx.beginPath();
        ctx.roundRect(-10, -5, 20, 4, 2);
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(9, -6);
        ctx.lineTo(15, -4);
        ctx.lineTo(9, -2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < iceProjectiles.length; i++) {
        const pr = iceProjectiles[i];
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.rot);
        ctx.fillStyle = "#bae6fd";
        ctx.strokeStyle = "#0284c7";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-10, -10, 20, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      drawPredatorSeal();
    }

    drawPenguin();

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < popups.length; i++) {
      const pp = popups[i];
      ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
      ctx.fillStyle = pp.color;
      ctx.font = "800 12.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    const abyssGrad = ctx.createLinearGradient(0, abyssWorldY - 45, 0, abyssWorldY + 25);
    abyssGrad.addColorStop(0, "rgba(251, 113, 133, 0)");
    abyssGrad.addColorStop(1, "rgba(225, 29, 72, 0.45)");
    ctx.fillStyle = abyssGrad;
    ctx.fillRect(0, abyssWorldY - 45, viewW, 70);

    ctx.restore();
  }

  /* =========================================================================
     15. LOOP PRINCIPAL E EVENTOS DE ENTRADA / CICLO DE VIDA
     ========================================================================= */
  let lastTick = performance.now();
  function mainLoop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
    lastTick = now;
    updateGame(dt);
    renderFrame();
    requestAnimationFrame(mainLoop);
  }

  window.addEventListener("resize", () => resizeCanvas(), { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      SoundEngine.stopMusic();
      if (gameState === "playing") openOverlay("paused");
    } else if (saveData.musicEnabled) {
      SoundEngine.startMusic();
    }
  });

  function unlockAudioOnFirstInteraction() {
    const result = SoundEngine.unlock();

    const removeListeners = () => {
      if (SoundEngine.ctx && SoundEngine.ctx.state === "running") {
        document.removeEventListener("pointerdown", unlockAudioOnFirstInteraction, true);
        document.removeEventListener("keydown", unlockAudioOnFirstInteraction, true);
      }
    };

    if (result && typeof result.then === "function") {
      result.then(removeListeners);
    } else {
      removeListeners();
    }
  }

  document.addEventListener("pointerdown", unlockAudioOnFirstInteraction, true);
  document.addEventListener("keydown", unlockAudioOnFirstInteraction, true);

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = true;
      dragControl.targetX = null;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = true;
      dragControl.targetX = null;
    } else if (e.code === "Space" || e.code === "Enter") {
      if (gameState !== "playing" && gameState !== "paused") {
        e.preventDefault();
        btnPrimary.click();
      }
    } else if (e.code === "KeyR") {
      if (gameState === "playing" || gameState === "paused" || gameState === "gameover_lives" || gameState === "gameover_fall") {
        startLevel(currentLevelIdx, false);
      }
    } else if (e.code === "KeyP" || e.code === "Escape") {
      if (gameState === "playing" || gameState === "paused") togglePause();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    else if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });

  canvas.addEventListener("pointerdown", (e) => {
    SoundEngine.unlock();
    if (gameState !== "playing") return;
    if (e.button === 0 || e.pointerType === "touch" || e.pointerType === "pen") {
      e.preventDefault();
      dragControl.activeId = e.pointerId;
      dragControl.lastX = e.clientX;
      dragControl.targetX = penguin.x;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (gameState !== "playing") return;
    if (dragControl.activeId === e.pointerId) {
      const dx = (e.clientX - dragControl.lastX) * getSensitivity().speedMul * 1.25;
      dragControl.lastX = e.clientX;
      dragControl.targetX = Math.max(0, Math.min(viewW, (dragControl.targetX ?? penguin.x) + dx));
    }
  });

  function endDrag(e) {
    if (dragControl.activeId !== null && e.pointerId === dragControl.activeId) {
      dragControl.activeId = null;
      dragControl.targetX = null;
    }
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  function bindPadButton(el, dir) {
    const down = (e) => {
      e.preventDefault();
      SoundEngine.unlock();
      padKeys[dir] = true;
      dragControl.targetX = null;
      el.classList.add("pressed");
    };
    const up = (e) => {
      e.preventDefault();
      padKeys[dir] = false;
      el.classList.remove("pressed");
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  }
  bindPadButton(padLeft, "left");
  bindPadButton(padRight, "right");

  btnMusic.addEventListener("click", () => {
    saveData.musicEnabled = !saveData.musicEnabled;
    persistSave();
    SoundEngine.unlock();
    SoundEngine.updateGains();
    updateHud();
  });

  btnSfx.addEventListener("click", () => {
    saveData.sfxEnabled = !saveData.sfxEnabled;
    persistSave();
    SoundEngine.unlock();
    SoundEngine.updateGains();
    updateHud();
  });

  btnPause.addEventListener("click", () => {
    if (gameState === "playing" || gameState === "paused") togglePause();
  });

  btnPrimary.addEventListener("click", () => {
    SoundEngine.unlock();
    if (gameState === "title") startLevel(currentLevelIdx, false);
    else if (gameState === "victory") startLevel(0, false);
    else if (gameState === "level_clear") startLevel(currentLevelIdx + 1, true);
    else if (gameState === "gameover_lives" || gameState === "gameover_fall") startLevel(currentLevelIdx, false);
    else if (gameState === "paused") togglePause();
    else if (gameState === "levels" || gameState === "options") openOverlay(returnStateAfterSubmenu);
  });

  btnReward.addEventListener("click", () => {
    if (continueUsed) return;
    btnReward.disabled = true;
    AdBridge.showRewardedContinue((rewarded) => {
      btnReward.disabled = false;
      if (rewarded) {
        continueUsed = true;
        rescueFromFall();
        gameState = "playing";
        overlay.hidden = true;
        updateOptionsLabels();
        updateHud();
      }
    });
  });

  btnLevels.addEventListener("click", () => {
    SoundEngine.unlock();
    if (gameState !== "levels" && gameState !== "options") returnStateAfterSubmenu = gameState;
    openOverlay("levels");
  });

  btnOptions.addEventListener("click", () => {
    SoundEngine.unlock();
    if (gameState !== "levels" && gameState !== "options") returnStateAfterSubmenu = gameState;
    openOverlay("options");
  });

  btnRestart.addEventListener("click", () => startLevel(currentLevelIdx, false));

  optSensor.addEventListener("click", () => {
    if (saveData.sensorEnabled) disableTiltSensor();
    else enableTiltSensor();
  });

  optSensitivity.addEventListener("click", () => {
    saveData.sensitivityIdx = (saveData.sensitivityIdx + 1) % SENSITIVITY_MODES.length;
    persistSave();
    updateOptionsLabels();
  });

  optPad.addEventListener("click", () => {
    saveData.showTouchPad = !saveData.showTouchPad;
    persistSave();
    updateOptionsLabels();
  });

  generateLevel(0);
  openOverlay("title");
  renderFrame();
  requestAnimationFrame(mainLoop);
})();
