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
    return Boolean(
      window.PenguinAdMob &&
      window.PenguinAdMob.isNative()
    );
  },

  initialize() {
    const ads = window.PenguinAdMob;
    if (!ads || !ads.isNative()) return Promise.resolve(false);
    return ads.initialize();
  },

  showBanner() {
    const ads = window.PenguinAdMob;
    if (ads && ads.isNative()) return ads.showBanner();
  },

  hideBanner() {
    const ads = window.PenguinAdMob;
    if (ads && ads.isNative()) return ads.hideBanner();
  },

  showRewardedContinue(onReward) {
    const ads = window.PenguinAdMob;

    if (!ads || !ads.isNative()) {
      if (typeof onReward === "function") onReward(false);
      return;
    }

    ads.showRewardedContinue(onReward);
  },

  showInterstitialBetweenLevels(completedLevelId, onComplete) {
    const ads = window.PenguinAdMob;

    if (!ads || !ads.isNative()) {
      if (typeof onComplete === "function") onComplete();
      return;
    }

    ads.showInterstitialBetweenLevels(completedLevelId, onComplete);
  }
};
  /* =========================================================================
     3. PERSISTÊNCIA LOCAL (PROGRESSO, CRISTAIS, ITENS, TEMPOS E SENSOR)
     ========================================================================= */
  const STORAGE_KEY = "penguin_ascent_ptbr_v5";
  const PROFILE_STORAGE_KEY = "penguin_ascent_player_profile_v1";
  const MAX_LIVES = 5;
  function activateMenuAds() {
  AdBridge.initialize().then((ready) => {
    if (
      ready &&
      gameState === "title" &&
      profileScreen &&
      profileScreen.hidden
    ) {
      AdBridge.showBanner();
    }
  });
}


  function loadSave() {
    const defaults = {
      unlockedLevel: 1,
      crystals: 30,
      bestHeights: {},
      bestStars: {},
      bestTimes: {},
      bestScores: {},
      perfectFishRewardsClaimed: {},
      totalScore: 0,
      scoreRemainder: 0,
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
        bestScores: d.bestScores && typeof d.bestScores === "object" ? d.bestScores : {},
        perfectFishRewardsClaimed: (() => {
          const claimed = d.perfectFishRewardsClaimed &&
            typeof d.perfectFishRewardsClaimed === "object"
            ? { ...d.perfectFishRewardsClaimed }
            : {};
          if (d.perfectFishRewardClaimed) claimed["1"] = true;
          return claimed;
        })(),
        totalScore: Math.max(0, Math.floor(Number(d.totalScore) || 0)),
        scoreRemainder: Math.max(0, Math.floor(Number(d.scoreRemainder) || 0)) % 1000,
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

  // Reset de testes: apaga progresso e perfil. Não usar como reset de produção.
  const resetParams = new URLSearchParams(window.location.search);

  if (resetParams.get("reset-test") === "1") {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PROFILE_STORAGE_KEY);
    window.history.replaceState({}, document.title, window.location.pathname);
  } else if (resetParams.get("reset-progress") === "1") {
    // Reset normal: preserva a identidade do jogador.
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
    resultMode: null,
    resultStarted: false,
    stepTimer: null,
    stepIndex: 0,
    altitudeRatio: 0,
    levelMood: 0,

    melodyNotes: [
      783.99, 659.25, 523.25, 659.25, 783.99, 880.00, 783.99, 0,
      659.25, 783.99, 1046.50, 783.99, 880.00, 783.99, 659.25, 0,
      698.46, 880.00, 1046.50, 880.00, 783.99, 659.25, 587.33, 659.25,
      783.99, 659.25, 523.25, 587.33, 659.25, 783.99, 1046.50, 0
    ],
    bassNotes: [
      130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
      98.00, 0, 146.83, 0, 98.00, 0, 146.83, 0,
      110.00, 0, 164.81, 0, 110.00, 0, 164.81, 0,
      87.31, 0, 130.81, 0, 87.31, 0, 130.81, 0
    ],
    padChords: [
      [261.63, 329.63, 392.00],
      [196.00, 246.94, 293.66],
      [220.00, 261.63, 329.63],
      [174.61, 220.00, 261.63]
    ],

    phase2MelodyNotes: [
      587.33, 659.25, 739.99, 880.00, 739.99, 659.25, 587.33, 493.88,
      440.00, 493.88, 587.33, 659.25, 739.99, 880.00, 987.77, 880.00,
      739.99, 659.25, 587.33, 659.25, 739.99, 880.00, 1174.66, 987.77,
      880.00, 739.99, 659.25, 587.33, 493.88, 587.33, 659.25, 0
    ],
    phase2BassNotes: [
      146.83, 0, 220.00, 146.83, 0, 220.00, 164.81, 0,
      123.47, 0, 185.00, 123.47, 0, 185.00, 220.00, 0,
      98.00, 0, 146.83, 98.00, 0, 146.83, 164.81, 0,
      110.00, 0, 164.81, 110.00, 0, 164.81, 220.00, 0
    ],
    phase2PadChords: [
      [293.66, 369.99, 440.00],
      [246.94, 293.66, 369.99],
      [196.00, 246.94, 293.66],
      [220.00, 277.18, 329.63]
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

                if (context.state === "running" && this.resultMode) {
                  this.playResultTrack(this.resultMode);
                } else if (context.state === "running" &&
                           saveData.musicEnabled &&
                           !this.isPlayingMusic &&
                           !this.resultMode) {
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

        if (saveData.musicEnabled && !this.isPlayingMusic && !this.resultMode) {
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
      if (saveData.musicEnabled && !this.isPlayingMusic && !this.resultMode) {
        this.startMusic();
      } else if (!saveData.musicEnabled && this.isPlayingMusic) {
        this.stopMusic();
      }
    },

    startMusic() {
      if (this.isPlayingMusic || !saveData.musicEnabled || this.resultMode) return;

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

        const progress = Math.max(0, Math.min(1, this.altitudeRatio));
        const interval = 225 - (progress * 70);
        this.stepTimer = setTimeout(tick, interval);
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

    stopResultMusic() {
      this.resultMode = null;
      this.resultStarted = false;
    },

    playResultMusic(type) {
      this.stopMusic();
      this.resultMode = type;
      this.resultStarted = false;

      if (!saveData.musicEnabled) return;

      const ac = this.unlock();
      if (ac && ac.state === "running") {
        this.playResultTrack(type);
      }
    },

    playResultTrack(type) {
      if (
        !this.ctx ||
        this.ctx.state !== "running" ||
        !this.musicGain ||
        !saveData.musicEnabled ||
        this.resultMode !== type ||
        this.resultStarted
      ) return;

      const tracks = {
        win: [
          523.25, 659.25, 783.99, 1046.50,
          783.99, 880.00, 1046.50, 1318.51,
          1046.50, 1318.51, 1567.98, 0
        ],
        lose: [
          659.25, 587.33, 523.25, 440.00,
          392.00, 349.23, 293.66, 261.63,
          220.00, 196.00, 174.61, 0
        ],
        victory: [
          523.25, 659.25, 783.99, 1046.50,
          783.99, 1046.50, 1318.51, 1567.98,
          1318.51, 1567.98, 1760.00, 1567.98,
          1318.51, 1046.50, 1318.51, 1567.98,
          1760.00, 2093.00, 1760.00, 2093.00
        ]
      };

      const notes = tracks[type];
      if (!notes) return;

      this.resultStarted = true;

      try {
        const now = this.ctx.currentTime;
        const spacing = type === "victory" ? 0.21 : 0.18;

        notes.forEach((freq, i) => {
          if (!freq) return;

          const start = now + i * spacing;
          const duration = type === "lose" ? 0.19 : 0.15;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();

          osc.type = type === "lose" ? "triangle" : "square";
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(
            type === "victory" ? 0.085 : 0.065,
            start + 0.012
          );
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            start + duration
          );

          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(start);
          osc.stop(start + duration + 0.02);
        });
      } catch (_) {
        this.resultStarted = false;
      }
    },

    playMusicStep(idx) {
      if (!this.ctx || !this.musicGain || !saveData.musicEnabled) return;

      try {
        const now = this.ctx.currentTime;
        const progress = Math.max(0, Math.min(1, this.altitudeRatio));

        const activeMelodyNotes = this.levelMood === 1
          ? this.phase2MelodyNotes : this.melodyNotes;
        const activeBassNotes = this.levelMood === 1
          ? this.phase2BassNotes : this.bassNotes;
        const activePadChords = this.levelMood === 1
          ? this.phase2PadChords : this.padChords;


        // Transições suaves entre as camadas musicais.
        const blend = (value, start, end) => {
          const x = Math.max(0, Math.min(1, (value - start) / (end - start)));
          return x * x * (3 - 2 * x);
        };

        const bassLayer = blend(progress, 0.12, 0.38);
        const chordLayer = blend(progress, 0.35, 0.65);
        const percussionLayer = blend(progress, 0.55, 0.85);
        const extraMelodyLayer = blend(progress, 0.78, 1.0);

        // Melodia principal: presente desde o começo.
        const melFreq = activeMelodyNotes[idx];

        if (melFreq > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();

          osc.type = "square";
          osc.frequency.setValueAtTime(melFreq, now);

          const melodyVolume = 0.065 + progress * 0.035;

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(melodyVolume, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 0.17);
        }

        // Baixo entra gradualmente durante a subida.
        const bassFreq = activeBassNotes[idx];

        if (bassFreq > 0 && bassLayer > 0.001) {
          const bass = this.ctx.createOscillator();
          const bassGain = this.ctx.createGain();

          bass.type = "triangle";
          bass.frequency.setValueAtTime(bassFreq, now);

          bassGain.gain.setValueAtTime(0.0001, now);
          bassGain.gain.linearRampToValueAtTime(0.12 * bassLayer, now + 0.012);
          bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

          bass.connect(bassGain);
          bassGain.connect(this.musicGain);
          bass.start(now);
          bass.stop(now + 0.24);
        }

        // Acordes curtos aparecem no desenvolvimento da fase.
        if (idx % 8 === 0 && chordLayer > 0.001) {
          const chord = activePadChords[Math.floor(idx / 8) % activePadChords.length];

          chord.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const start = now + i * 0.025;

            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.linearRampToValueAtTime(0.025 * chordLayer, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

            osc.connect(gain);
            gain.connect(this.musicGain);
            osc.start(start);
            osc.stop(start + 0.30);
          });
        }

        // Percussão eletrônica leve entra perto da metade da subida.
        if (idx % 4 === 0 && percussionLayer > 0.001) {
          const drum = this.ctx.createOscillator();
          const drumGain = this.ctx.createGain();

          drum.type = "square";
          drum.frequency.setValueAtTime(1250, now);
          drum.frequency.exponentialRampToValueAtTime(420, now + 0.045);

          drumGain.gain.setValueAtTime(0.0001, now);
          drumGain.gain.linearRampToValueAtTime(0.035 * percussionLayer, now + 0.004);
          drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

          drum.connect(drumGain);
          drumGain.connect(this.musicGain);
          drum.start(now);
          drum.stop(now + 0.06);
        }

        // Pequenas notas extras reforçam a reta final.
        if (idx % 8 === 4 && melFreq > 0 && extraMelodyLayer > 0.001) {
          const extra = this.ctx.createOscillator();
          const extraGain = this.ctx.createGain();

          extra.type = "square";
          extra.frequency.setValueAtTime(melFreq * 2, now);

          extraGain.gain.setValueAtTime(0.0001, now);
          extraGain.gain.linearRampToValueAtTime(0.035 * extraMelodyLayer, now + 0.008);
          extraGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

          extra.connect(extraGain);
          extraGain.connect(this.musicGain);
          extra.start(now);
          extra.stop(now + 0.13);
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
    },
    playLose() {
      this.playTone(523, 440, 0.42, "square", 0.20);
      this.playTone(440, 349, 0.46, "square", 0.20, 0.40);
      this.playTone(349, 294, 0.50, "square", 0.22, 0.85);
      this.playTone(294, 220, 0.55, "square", 0.22, 1.35);
      this.playTone(220, 147, 0.65, "triangle", 0.24, 1.90);
      this.playTone(147, 65, 0.90, "triangle", 0.28, 2.55);
    },
    playWin() {
      // Melodia principal em Dó maior: fanfarra 8-bit original.
      const melody = [
        [659.25, 0.00, 0.18],
        [783.99, 0.20, 0.18],
        [1046.50, 0.40, 0.32],
        [783.99, 0.78, 0.16],
        [880.00, 0.96, 0.16],
        [783.99, 1.14, 0.16],
        [659.25, 1.32, 0.16],
        [523.25, 1.50, 0.32],
        [587.33, 1.90, 0.16],
        [659.25, 2.08, 0.16],
        [783.99, 2.26, 0.16],
        [1046.50, 2.46, 0.62]
      ];

      melody.forEach(([note, delay, duration]) => {
        this.playTone(note, note, duration, "square", 0.17, delay);
      });

      // Baixo pulsante, seguindo a harmonia.
      const bass = [
        [130.81, 0.00],
        [196.00, 0.60],
        [130.81, 1.20],
        [196.00, 1.80],
        [130.81, 2.40]
      ];

      bass.forEach(([note, delay]) => {
        this.playTone(note, note, 0.30, "triangle", 0.19, delay);
      });

      // Acordes curtos de apoio, sem competir com a melodia.
      const chords = [
        { notes: [261.63, 329.63, 392.00], delay: 0.02 },
        { notes: [196.00, 246.94, 293.66], delay: 0.82 },
        { notes: [220.00, 261.63, 329.63], delay: 1.62 },
        { notes: [261.63, 329.63, 392.00], delay: 2.48 }
      ];

      chords.forEach(({ notes, delay }) => {
        notes.forEach((note, i) => {
          this.playTone(note, note, 0.34, "triangle", 0.075, delay + i * 0.025);
        });
      });

      // Acorde final sustentado.
      [523.25, 659.25, 783.99, 1046.50].forEach((note, i) => {
        this.playTone(note, note, 0.85, "triangle", 0.11, 2.95 + i * 0.015);
      });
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
  const hudScore = document.getElementById("hud-score");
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
  const sumTotalChip = document.getElementById("sum-total-chip");
  const sumTotalScore = document.getElementById("sum-total-score");
  const sumBestScore = document.getElementById("sum-best-score");

  const ovFishResult = document.getElementById("ov-fish-result");
  const fishResultCount = document.getElementById("fish-result-count");
  const fishProgressFill = document.getElementById("fish-progress-fill");
  const fishResultStars = document.getElementById("fish-result-stars");
  const fishResultBonus = document.getElementById("fish-result-bonus");

  const btnPrimary = document.getElementById("btn-primary");
  const victoryVideo = document.getElementById("victory-video");
  const btnSkipCinematic = document.getElementById("btn-skip-cinematic");
  const btnReward = document.getElementById("btn-reward");
  const btnNavPair = document.getElementById("btn-nav-pair");
  const btnLevels = document.getElementById("btn-levels");
  const btnOptions = document.getElementById("btn-options");
  const btnRestart = document.getElementById("btn-restart");
  const btnHomeGameover = document.getElementById("btn-home-gameover");

  const optSensor = document.getElementById("opt-sensor");
  const optSensitivity = document.getElementById("opt-sensitivity");
  const optPad = document.getElementById("opt-pad");

  /* =========================================================================
     PERFIL DO JOGADOR — IDENTIDADE LOCAL INDEPENDENTE DO PROGRESSO
     ========================================================================= */
  const profileScreen = document.getElementById("profile-screen");
  const profileIntroVideo = document.getElementById("profile-intro-video");
  const profileForm = document.getElementById("profile-form");
  const profileNickname = document.getElementById("profile-nickname");
  const profileCountrySearch = document.getElementById("profile-country-search");
  const profileCountryResults = document.getElementById("profile-country-results");
  const profileCountryFlag = document.getElementById("profile-country-flag");
  const profileCountryName = document.getElementById("profile-country-name");
  const profileLoadingText = document.getElementById("profile-loading-text");
  const profileLoadingPercent = document.getElementById("profile-loading-percent");
  const profileProgressFill = document.getElementById("profile-progress-fill");
  const profileContinue = document.getElementById("profile-continue");
  const profileError = document.getElementById("profile-error");

  const COUNTRY_CODES = (
    "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
    "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
    "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO " +
    "JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ " +
    "MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA " +
    "RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO " +
    "TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
  ).split(/\s+/);

  const countryDisplayNames = new Intl.DisplayNames(["pt-BR"], { type: "region" });
  const COUNTRIES = COUNTRY_CODES
    .map(code => ({ code, name: countryDisplayNames.of(code) || code }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  let selectedCountry = null;
  let savedPlayerProfile = loadPlayerProfile();

  function loadPlayerProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return null;

      const profile = JSON.parse(raw);
      if (
        !profile ||
        typeof profile.id !== "string" ||
        typeof profile.nickname !== "string" ||
        typeof profile.countryCode !== "string" ||
        !/^[A-Z]{2}$/.test(profile.countryCode)
      ) {
        return null;
      }

      return profile;
    } catch (_) {
      return null;
    }
  }

  function createPlayerId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    }

    return "pa-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  function countryFlag(code) {
    return String.fromCodePoint(
      ...code.toUpperCase().split("").map(char => 127397 + char.charCodeAt(0))
    );
  }

  function normalizeCountrySearch(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function showProfileError(message) {
    profileError.textContent = message;
    profileError.hidden = !message;
  }

  function updateProfileContinue() {
    const nickname = profileNickname.value.trim();
    const validNickname = /^[\p{L}\p{N}_-]{3,16}$/u.test(nickname);

    profileContinue.disabled = !(
      profileProgressFill.dataset.complete === "true" &&
      validNickname &&
      selectedCountry
    );
  }

  function renderCountryResults() {
    const query = normalizeCountrySearch(profileCountrySearch.value);
    const matches = COUNTRIES
      .filter(country => {
        const name = normalizeCountrySearch(country.name);
        return !query || name.includes(query) || country.code.toLowerCase().includes(query);
      })
      .slice(0, 12);

    profileCountryResults.replaceChildren();

    matches.forEach(country => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "profile-country-option";
      option.innerHTML = `<span>${countryFlag(country.code)}</span><span>${country.name}</span>`;
      option.addEventListener("click", () => {
        selectedCountry = country;
        profileCountryFlag.textContent = countryFlag(country.code);
        profileCountryName.textContent = country.name;
        profileCountrySearch.value = country.name;
        profileCountryResults.hidden = true;
        showProfileError("");
        updateProfileContinue();
      });
      profileCountryResults.appendChild(option);
    });

    profileCountryResults.hidden = matches.length === 0;
  }

  profileCountrySearch.addEventListener("input", () => {
    selectedCountry = null;
    profileCountryFlag.textContent = "🌎";
    profileCountryName.textContent = "Selecione seu país";
    renderCountryResults();
    updateProfileContinue();
  });

  profileCountrySearch.addEventListener("focus", renderCountryResults);

  profileNickname.addEventListener("input", () => {
    showProfileError("");
    updateProfileContinue();
  });

  profileContinue.addEventListener("click", () => {
    if (profileContinue.disabled || !selectedCountry) return;

    const nickname = profileNickname.value.trim();
    if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(nickname)) {
      showProfileError("Use de 3 a 16 caracteres: letras, números, _ ou -.");
      return;
    }

    const profile = {
      id: createPlayerId(),
      nickname,
      countryCode: selectedCountry.code,
      countryName: selectedCountry.name
    };

    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      savedPlayerProfile = profile;
      profileScreen.hidden = true;
      activateMenuAds();
    } catch (_) {
      showProfileError("Não foi possível salvar seu perfil neste dispositivo.");
    }
  });

  function startProfileScreen() {
    if (!profileScreen) return;

    profileScreen.hidden = false;
    profileScreen.classList.remove("profile-video-playing", "profile-video-fallback");
    profileProgressFill.style.width = "0%";
    profileProgressFill.dataset.complete = "false";

    profileForm.hidden = true;
    profileLoadingText.textContent = savedPlayerProfile
      ? "Carregando seu perfil..."
      : "Preparando sua jornada...";

    const startTime = performance.now();
    const fallbackDuration = 8043;
    let videoPlaying = false;

    if (profileIntroVideo) {
      profileIntroVideo.pause();
      profileIntroVideo.currentTime = 0;

      profileIntroVideo.addEventListener("error", () => {
        videoPlaying = false;
        profileScreen.classList.remove("profile-video-playing");
        profileScreen.classList.add("profile-video-fallback");
      }, { once: true });

      const playAttempt = profileIntroVideo.play();

      if (playAttempt && typeof playAttempt.then === "function") {
        playAttempt.then(() => {
          videoPlaying = true;
          profileScreen.classList.remove("profile-video-fallback");
          profileScreen.classList.add("profile-video-playing");
        }).catch(() => {
          videoPlaying = false;
          profileScreen.classList.remove("profile-video-playing");
          profileScreen.classList.add("profile-video-fallback");
        });
      } else {
        videoPlaying = true;
        profileScreen.classList.add("profile-video-playing");
      }
    } else {
      profileScreen.classList.add("profile-video-fallback");
    }

    function updateLoading(now) {
      let progress;

      if (
        videoPlaying &&
        profileIntroVideo &&
        Number.isFinite(profileIntroVideo.duration) &&
        profileIntroVideo.duration > 0
      ) {
        progress = Math.min(1, profileIntroVideo.currentTime / profileIntroVideo.duration);
        if (profileIntroVideo.ended) progress = 1;
      } else {
        progress = Math.min(1, (now - startTime) / fallbackDuration);
      }

      const percent = Math.floor(progress * 100);
      profileProgressFill.style.width = percent + "%";
      profileLoadingPercent.textContent = percent + "%";

      if (progress < 1) {
        requestAnimationFrame(updateLoading);
        return;
      }

      profileProgressFill.dataset.complete = "true";
      profileLoadingText.textContent = "Sua jornada está pronta!";

      if (profileIntroVideo) profileIntroVideo.pause();

      if (savedPlayerProfile) {
        profileScreen.hidden = true;
        activateMenuAds();
      } else {
        profileForm.hidden = false;
        updateProfileContinue();
      }
    }

    requestAnimationFrame(updateLoading);
  }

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
  let perfectFishRewardEarnedThisRun = false;
  let fishCombo = 0;
  let comboTimer = 0;
  let levelCompletionHandled = false;

  // Estado da animação de transferência da pontuação.
  let scoreTransferAnimation = null;
  const SCORE_TRANSFER_DURATION = 5000;

  let activeShield = false;
  let activeMagnet = false;
  let activeSpringBoost = false;
  let activeHammer = false;
  let activeHelmet = false;
  let activeBalloonTimer = 0;
  let activeGlueTimer = 0;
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
    biteCooldown: 0,
    attackTimer: 4.8,
    lungeTimer: 0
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
  let birds = [];
  let ridingBird = null;
  let birdSpawnTimer = 2.5;
  let comboDiamonds = [];
  let extraLifePickups = [];
  let artifactPickups = [];
  let extraLifeAt3Spawned = false;
  let extraLifeAt1Spawned = false;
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
    birds = [];
    ridingBird = null;
    birdSpawnTimer = 2.5;
    comboDiamonds = [];
    extraLifePickups = [];
    artifactPickups = [];
    activeHammer = false;
    activeHelmet = false;
    activeBalloonTimer = 0;
    activeGlueTimer = 0;
    extraLifeAt3Spawned = false;
    extraLifeAt1Spawned = false;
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
    sealBoss.y = penguin.y + 360;
    sealBoss.facing = 1;
    sealBoss.stunTimer = 0;
    sealBoss.swimPhase = 0;
    sealBoss.jawOpen = 0.45;
    sealBoss.biteCooldown = 0;
    sealBoss.attackTimer = 4.8;
    sealBoss.lungeTimer = 0;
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
        segments: type === "fragile" ? createFragileSegments() : null,
        geyser: lvl.id === 4 &&
          (type === "solid" || type === "moving") &&
          Math.random() < 0.28
          ? { state: "charging", timer: 0.8 + Math.random() * 1.5 }
          : null,
        temporary: lvl.id >= 3 && lvl.id % 2 === 1 &&
          (type === "solid" || type === "moving") &&
          Math.random() < 0.12,
        tempActive: true,
        tempTimer: 4.5 + Math.random() * 3
      };
      plat.spike = (lvl.id === 7 || lvl.id === 9) &&
        type === "solid" &&
        Math.random() < (lvl.id === 7 ? 0.13 : 0.20)
        ? {
            offsetX: Math.random() < 0.5 ? 18 : width - 18
          }
        : null;

      platforms.push(plat);


      // Pingentes de gelo afiados presos sob as plataformas
      const currentIcicleChance = lvl.id === 7 ? 0.27 : lvl.icicleChance;
      const avoidSpikeIcicle = lvl.id === 7 && plat.spike;

      if (
        cursorY < startFloorY - 220 &&
        !avoidSpikeIcicle &&
        Math.random() < currentIcicleChance
      ) {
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

    // Distribuição garantida e progressiva de artefatos nas fases 2 a 10.
    if (lvl.id >= 2) {
      const artifactCount = Math.min(5, Math.ceil((lvl.id - 1) / 2));

      const safeArtifactPlatforms = platforms.filter((p) =>
        (p.type === "solid" || p.type === "fragile") &&
        !p.temporary &&
        !p.spike &&
        !p.geyser
      );

      const availableTypes = ["balloon"];

      if (icicles.length > 0) availableTypes.push("helmet");
      if (platforms.some((p) => p.type === "fragile")) {
        availableTypes.push("glue");
      }
      if (
        (lvl.id === 7 || lvl.id === 9) &&
        platforms.some((p) => p.spike)
      ) {
        availableTypes.push("hammer");
      }

      for (let i = 0; i < artifactCount && safeArtifactPlatforms.length > 0; i++) {
        let type = "balloon";

        if (i === artifactCount - 1 && availableTypes.includes("hammer")) {
          type = "hammer";
        } else if (i % 3 === 1 && availableTypes.includes("helmet")) {
          type = "helmet";
        } else if (i % 3 === 2 && availableTypes.includes("glue")) {
          type = "glue";
        }

        const platformIndex = Math.min(
          safeArtifactPlatforms.length - 1,
          Math.floor(((i + 1) * safeArtifactPlatforms.length) / (artifactCount + 1))
        );
        const plat = safeArtifactPlatforms[platformIndex];

        artifactPickups.push({
          type,
          x: plat.x + plat.width * 0.5,
          y: plat.y - 42,
          r: 13,
          bob: Math.random() * Math.PI * 2,
          collected: false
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

  function spawnExtraLifePickup() {
    extraLifePickups.push({
      x: Math.max(30, Math.min(viewW - 30, penguin.x + 55)),
      y: cameraY + 105,
      r: 16,
      bob: Math.random() * Math.PI * 2,
      delay: 2.5,
      active: false,
      collected: false,
      missed: false
    });
  }

  function findSafeExtraLifePosition() {
    const y = penguin.y - 150;
    const offsets = [55, -55, 100, -100, 0, 145, -145];

    for (const offset of offsets) {
      const x = Math.max(30, Math.min(viewW - 30, penguin.x + offset));

      const blocked = icicles.some((ic) => {
        if (ic.hit) return false;

        return (
          Math.abs(x - ic.x) < 16 + ic.w * 0.5 + 28 &&
          Math.abs(y - ic.y) < 16 + ic.h * 0.5 + 28
        );
      });

      if (!blocked) return { x, y };
    }

    // Se todos os pontos estiverem perigosos, tenta novamente no próximo quadro.
    return null;
  }

  function checkExtraLifeOpportunity() {
    if (lives > 0 && lives <= 3 && !extraLifeAt3Spawned) {
      extraLifeAt3Spawned = true;
      spawnExtraLifePickup();
    }

    if (lives > 0 && lives <= 1 && !extraLifeAt1Spawned) {
      extraLifeAt1Spawned = true;
      spawnExtraLifePickup();
    }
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
    checkExtraLifeOpportunity();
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
      const safeSpot = findSafePlatformNear(startFloorY - maxClimbedPx);
      penguin.x = safeSpot.x;
      penguin.y = safeSpot.y;
      penguin.vx = 0;
      penguin.vy = 0;
      cameraY = Math.min(0, penguin.y - viewH * 0.45);
      abyssWorldY = cameraY + viewH + 75;

      if (sealBoss.active) {
        sealBoss.y = penguin.y + 240;
        sealBoss.stunTimer = 2.8;
      }

      SoundEngine.playLose();
      SoundEngine.playResultMusic("lose");
      openOverlay("gameover_lives");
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
      const safeSpot = findSafePlatformNear(startFloorY - maxClimbedPx);
      penguin.x = safeSpot.x;
      penguin.y = safeSpot.y;
      penguin.vx = 0;
      penguin.vy = 0;
      cameraY = Math.min(0, penguin.y - viewH * 0.45);
      abyssWorldY = cameraY + viewH + 75;
      SoundEngine.playLose();
      SoundEngine.playResultMusic("lose");
      openOverlay("gameover_fall");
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
    checkExtraLifeOpportunity();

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

    lives = 3;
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
    rewardGainLabel.textContent = "💎 1.000 PONTOS = 1 DIAMANTE";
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

  function animateScoreTransfer() {
    if (!scoreTransferAnimation) return;

    const animation = scoreTransferAnimation;
    animation.startedAt = performance.now();

    sumTotalChip.hidden = false;

    sumScore.textContent = animation.levelScore.toLocaleString("pt-BR");
    sumTotalScore.textContent = animation.totalBefore.toLocaleString("pt-BR");

    function updateTransfer(now) {
      if (scoreTransferAnimation !== animation) return;
      if (gameState !== "level_clear" && gameState !== "victory") return;

      const elapsed = now - animation.startedAt;
      const progress = Math.min(1, elapsed / SCORE_TRANSFER_DURATION);

      // Suaviza o movimento sem alterar a soma real.
      const easedProgress = 1 - Math.pow(1 - progress, 3);

      const transferred = Math.round(animation.levelScore * easedProgress);
      const remaining = animation.levelScore - transferred;
      const accumulated = animation.totalBefore + transferred;

      sumScore.textContent = remaining.toLocaleString("pt-BR");
      sumTotalScore.textContent = accumulated.toLocaleString("pt-BR");

      if (progress < 1) {
        requestAnimationFrame(updateTransfer);
      } else {
        sumScore.textContent = "0";
        sumTotalScore.textContent = animation.totalAfter.toLocaleString("pt-BR");
        scoreTransferAnimation = null;
      }
    }

    requestAnimationFrame(updateTransfer);
  }


  function drawGameoverPenguin() {
    const canvas = document.getElementById("gameover-penguin");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Fundo iluminado suavemente.
    const halo = ctx.createRadialGradient(120, 103, 5, 120, 103, 108);
    halo.addColorStop(0, "rgba(170, 225, 255, 0.34)");
    halo.addColorStop(0.65, "rgba(170, 225, 255, 0.12)");
    halo.addColorStop(1, "rgba(170, 225, 255, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    // Sombra de contato.
    ctx.fillStyle = "rgba(13, 30, 50, 0.16)";
    ctx.beginPath();
    ctx.ellipse(120, 190, 57, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pés.
    const feet = ctx.createLinearGradient(0, 169, 0, 190);
    feet.addColorStop(0, "#ffd45b");
    feet.addColorStop(1, "#e99a22");
    ctx.fillStyle = feet;
    ctx.beginPath();
    ctx.ellipse(91, 181, 22, 8, -0.12, 0, Math.PI * 2);
    ctx.ellipse(149, 181, 22, 8, 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Asas baixas e arredondadas.
    const wings = ctx.createLinearGradient(42, 100, 195, 164);
    wings.addColorStop(0, "#344d6d");
    wings.addColorStop(0.55, "#172a45");
    wings.addColorStop(1, "#0a172b");
    ctx.fillStyle = wings;

    ctx.beginPath();
    ctx.moveTo(72, 105);
    ctx.bezierCurveTo(52, 103, 42, 119, 48, 145);
    ctx.bezierCurveTo(52, 162, 68, 166, 85, 147);
    ctx.bezierCurveTo(83, 132, 84, 116, 96, 108);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(168, 105);
    ctx.bezierCurveTo(188, 103, 198, 119, 192, 145);
    ctx.bezierCurveTo(188, 162, 172, 166, 155, 147);
    ctx.bezierCurveTo(157, 132, 156, 116, 144, 108);
    ctx.closePath();
    ctx.fill();

    // Corpo principal com volume.
    const body = ctx.createRadialGradient(91, 56, 8, 120, 112, 100);
    body.addColorStop(0, "#435d7b");
    body.addColorStop(0.35, "#263e5d");
    body.addColorStop(0.78, "#14243d");
    body.addColorStop(1, "#091426");

    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(120, 19);
    ctx.bezierCurveTo(158, 19, 181, 48, 181, 86);
    ctx.bezierCurveTo(188, 121, 177, 162, 153, 179);
    ctx.bezierCurveTo(137, 191, 103, 191, 87, 179);
    ctx.bezierCurveTo(63, 162, 52, 121, 59, 86);
    ctx.bezierCurveTo(59, 48, 82, 19, 120, 19);
    ctx.closePath();
    ctx.fill();

    // Reflexo suave na lateral da cabeça.
    ctx.strokeStyle = "rgba(190, 220, 245, 0.30)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(120, 84, 59, Math.PI * 1.12, Math.PI * 1.82);
    ctx.stroke();

    // Barriga branca, arredondada e volumosa.
    const belly = ctx.createRadialGradient(105, 112, 4, 120, 137, 64);
    belly.addColorStop(0, "#ffffff");
    belly.addColorStop(0.65, "#f5f8fb");
    belly.addColorStop(1, "#d5e0eb");

    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.moveTo(120, 91);
    ctx.bezierCurveTo(148, 91, 160, 116, 157, 147);
    ctx.bezierCurveTo(154, 172, 139, 181, 120, 181);
    ctx.bezierCurveTo(101, 181, 86, 172, 83, 147);
    ctx.bezierCurveTo(80, 116, 92, 91, 120, 91);
    ctx.closePath();
    ctx.fill();

    // Cachecol: faixa superior com volume.
    const scarf = ctx.createLinearGradient(0, 89, 0, 125);
    scarf.addColorStop(0, "#ff8290");
    scarf.addColorStop(0.32, "#f0526d");
    scarf.addColorStop(1, "#c92e50");

    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(65, 91);
    ctx.bezierCurveTo(84, 102, 101, 108, 120, 108);
    ctx.bezierCurveTo(139, 108, 157, 102, 175, 91);
    ctx.lineTo(174, 108);
    ctx.bezierCurveTo(156, 122, 138, 126, 120, 126);
    ctx.bezierCurveTo(101, 126, 83, 121, 66, 108);
    ctx.closePath();
    ctx.fill();

    // Costura e brilho do tecido.
    ctx.strokeStyle = "rgba(255, 205, 210, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 103);
    ctx.quadraticCurveTo(120, 128, 164, 103);
    ctx.stroke();

    // Ponta do cachecol caída para o lado.
    const scarfTail = ctx.createLinearGradient(143, 108, 164, 151);
    scarfTail.addColorStop(0, "#f45b73");
    scarfTail.addColorStop(1, "#b91f45");
    ctx.fillStyle = scarfTail;
    ctx.beginPath();
    ctx.moveTo(145, 113);
    ctx.bezierCurveTo(153, 115, 163, 111, 169, 106);
    ctx.lineTo(164, 148);
    ctx.quadraticCurveTo(155, 143, 145, 151);
    ctx.lineTo(139, 121);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 190, 200, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(150, 120);
    ctx.lineTo(155, 141);
    ctx.stroke();

    // Olhos grandes, com expressão abatida.
    ctx.fillStyle = "#fdfefe";
    ctx.beginPath();
    ctx.ellipse(98, 75, 12.5, 16, -0.12, 0, Math.PI * 2);
    ctx.ellipse(142, 75, 12.5, 16, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#101b2c";
    ctx.beginPath();
    ctx.ellipse(100, 79, 5.6, 8.5, 0, 0, Math.PI * 2);
    ctx.ellipse(140, 79, 5.6, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(97.5, 73.5, 3.2, 0, Math.PI * 2);
    ctx.arc(137.5, 73.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Sobrancelhas suaves, inclinadas para o centro.
    ctx.strokeStyle = "#101c30";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(85, 57);
    ctx.quadraticCurveTo(97, 50, 109, 59);
    ctx.moveTo(131, 59);
    ctx.quadraticCurveTo(143, 50, 155, 57);
    ctx.stroke();

    // Bochechas discretas.
    ctx.fillStyle = "rgba(242, 135, 151, 0.25)";
    ctx.beginPath();
    ctx.ellipse(78, 98, 8, 4.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(162, 98, 8, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Bico amarelo com luz e sombra.
    const beak = ctx.createLinearGradient(0, 91, 0, 112);
    beak.addColorStop(0, "#ffe17a");
    beak.addColorStop(0.55, "#ffc13c");
    beak.addColorStop(1, "#df8d20");
    ctx.fillStyle = beak;
    ctx.beginPath();
    ctx.moveTo(108, 94);
    ctx.quadraticCurveTo(120, 87, 132, 94);
    ctx.quadraticCurveTo(129, 106, 120, 111);
    ctx.quadraticCurveTo(111, 106, 108, 94);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(112, 94);
    ctx.quadraticCurveTo(120, 91, 128, 94);
    ctx.stroke();

    // Boca pequena e triste.
    ctx.strokeStyle = "#35465a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(120, 120, 6.5, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Lágrima azul translúcida.
    const tear = ctx.createLinearGradient(153, 88, 163, 110);
    tear.addColorStop(0, "#d5f5ff");
    tear.addColorStop(1, "#58bce9");
    ctx.fillStyle = tear;
    ctx.beginPath();
    ctx.moveTo(158, 88);
    ctx.bezierCurveTo(155, 96, 150, 101, 153, 106);
    ctx.bezierCurveTo(156, 112, 164, 109, 164, 103);
    ctx.bezierCurveTo(164, 98, 160, 92, 158, 88);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.ellipse(156, 101, 1.8, 3, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function setGameoverVideo(active) {
    const video = document.getElementById("gameover-video");
    if (!video) return;

    if (active) {
      video.hidden = false;
      video.currentTime = 0;

      const playback = video.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {});
      }
    } else {
      video.pause();
      video.currentTime = 0;
      video.hidden = true;
    }
  }

  function playVictoryCinematic(onComplete) {
    if (!victoryVideo || !btnSkipCinematic) {
      if (typeof onComplete === "function") onComplete();
      return;
    }

    const isFinal = currentLevelIdx === LEVELS.length - 1;
    const videoPath = isFinal
      ? "assets/videos/stage1-ending.mp4"
      : "assets/videos/win.mp4";

    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;

      victoryVideo.pause();
      victoryVideo.onended = null;
      victoryVideo.onerror = null;
      btnSkipCinematic.onclick = null;

      victoryVideo.removeAttribute("src");
      victoryVideo.load();
      victoryVideo.hidden = true;
      btnSkipCinematic.hidden = true;
      overlay.classList.remove("is-cinematic");

      if (typeof onComplete === "function") onComplete();
    };

    SoundEngine.stopMusic();
    gameState = "cinematic";
    overlay.hidden = false;
    overlay.classList.add("is-cinematic");

    victoryVideo.hidden = false;
    // O vídeo Win fica mudo: o SoundEngine controla o áudio.
    // A cinemática final da fase 10 preserva o áudio original.
    victoryVideo.muted = !isFinal;
    victoryVideo.src = videoPath;
    btnSkipCinematic.hidden = false;
    btnSkipCinematic.onclick = finish;

    victoryVideo.onended = finish;
    victoryVideo.onerror = finish;
    victoryVideo.load();

    try {
      const playback = victoryVideo.play();

      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {
          if (finished) return;

          // Tenta novamente sem áudio caso o Android bloqueie o autoplay.
          victoryVideo.muted = true;
          const mutedPlayback = victoryVideo.play();

          if (mutedPlayback && typeof mutedPlayback.catch === "function") {
            mutedPlayback.catch(finish);
          }
        });
      }
    } catch (_) {
      finish();
    }
  }

  function openOverlay(mode) {
    overlay.classList.remove("is-cinematic");
    gameState = mode;
    overlay.classList.toggle("is-title", mode === "title");
    overlay.classList.toggle("is-levels", mode === "levels");

    const isGameover = mode === "gameover_lives" || mode === "gameover_fall";
    overlay.classList.toggle("is-gameover", isGameover);

    overlay.hidden = false;
    setGameoverVideo(isGameover);

    ovGuide.hidden = true;
    ovLevels.hidden = true;
    ovOptions.hidden = true;
    ovSummary.hidden = true;
    sumBestScore.parentElement.hidden = true;
    sumTotalChip.hidden = true;
    ovRewardBox.hidden = true;
    ovFishResult.hidden = true;
    btnReward.hidden = true;
    btnNavPair.hidden = true;
    btnRestart.hidden = true;
    btnHomeGameover.hidden = true;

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
      const fishPercent = totalFishInLevel > 0
        ? Math.floor((fishCount / totalFishInLevel) * 100)
        : 0;
      const perfectFishRun =
        totalFishInLevel > 0 &&
        fishCount >= totalFishInLevel;

      ovBadge.textContent = `FASE ${lvl.id} CONCLUÍDA · ${"★".repeat(stars)}${perfectFishRun ? " · 💎" : ""}`;
      ovTitle.textContent = "CUME ALCANÇADO!";
      ovDesc.textContent =
        `Tempo: ${formatStopwatch(elapsedTimeSec)}. Peixes coletados: ${fishCount}/${totalFishInLevel} (${fishPercent}%). ` +
        (perfectFishRun
          ? (perfectFishRewardEarnedThisRun
            ? "Coleta perfeita! Você conquistou 1 diamante."
            : "Coleta perfeita! O diamante desta fase já havia sido conquistado.")
          : "Colete mais peixes para conquistar até 3 estrelas.");
      ovSummary.hidden = false;
      sumLevel.textContent = `${lvl.id}/10`;
      sumHeight.textContent = `${lvl.targetHeight}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);

      sumTotalChip.hidden = false;
      if (scoreTransferAnimation) {
        animateScoreTransfer();
      } else {
        sumTotalScore.textContent = saveData.totalScore.toLocaleString("pt-BR");
      }

      sumBestScore.textContent =
        (saveData.bestScores[lvl.id] || 0).toLocaleString("pt-BR");
      sumBestScore.parentElement.hidden = false;

      fishResultCount.textContent =
        `${fishCount} / ${totalFishInLevel} PEIXES · ${fishPercent}%`;

      fishProgressFill.style.width = `${fishPercent}%`;

      fishResultStars.innerHTML = Array.from(
        { length: 3 },
        (_, i) => `<span class="${i < stars ? "fish-star-earned" : "fish-star-empty"}">${i < stars ? "★" : "☆"}</span>`
      ).join("");

      fishResultBonus.hidden = !perfectFishRun;
      fishResultBonus.lastElementChild.textContent =
        perfectFishRewardEarnedThisRun
          ? "COLETA PERFEITA! DIAMANTE CONQUISTADO!"
          : "COLETA PERFEITA! DIAMANTE JÁ CONQUISTADO!";
      ovFishResult.hidden = false;

      renderShopItems();
      ovRewardBox.hidden = false;
      btnPrimary.textContent = `PRÓXIMA FASE (${lvl.id + 1}/10)`;
      btnNavPair.hidden = false;
    } else if (mode === "gameover_lives" || mode === "gameover_fall") {
      const lostByLives = mode === "gameover_lives";
      ovBadge.textContent = lostByLives ? `FASE ${lvl.id} · 0 VIDAS RESTANTES` : `FASE ${lvl.id} · QUEDA NO ABISMO`;
      ovTitle.textContent = "NÃO FOI DESSA VEZ!";
      ovDesc.textContent = "Nosso pinguim ainda pode continuar sua escalada.";
      ovSummary.hidden = true;
      btnPrimary.textContent = "REINICIAR FASE";
      btnReward.hidden = false;
      btnNavPair.hidden = true;
      btnHomeGameover.hidden = false;
    } else if (mode === "victory") {
      ovBadge.textContent = "10 / 10 FASES CONCLUÍDAS";
      ovTitle.textContent = "LENDA DO CUME CELESTIAL!";
      ovDesc.textContent = `Você escapou da foca-leopardo e completou todas as 10 montanhas em ${formatStopwatch(elapsedTimeSec)}!`;
      ovSummary.hidden = false;
      sumLevel.textContent = "10/10";
      sumHeight.textContent = `${lvl.targetHeight}m`;
      sumTime.textContent = formatStopwatch(elapsedTimeSec);
      sumScore.textContent = String(score);

      sumTotalChip.hidden = false;
      if (scoreTransferAnimation) {
        animateScoreTransfer();
      } else {
        sumTotalScore.textContent = saveData.totalScore.toLocaleString("pt-BR");
      }

      btnPrimary.textContent = "JOGAR DESDE A FASE 1";
      btnNavPair.hidden = false;
    }

    updateHud();
  }

  function calculateLevelStars() {
    if (totalFishInLevel <= 0) return 1;

    const percentage = fishCount / totalFishInLevel;
    if (percentage >= 0.75) return 3;
    if (percentage >= 0.50) return 2;
    return 1;
  }

  function startLevel(idx, keepScore) {
    perfectFishRewardEarnedThisRun = false;
    currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    score = 0; // Cada fase possui sua própria pontuação.
    levelCompletionHandled = false;
    dragControl.activeId = null;
    dragControl.targetX = null;

    SoundEngine.stopResultMusic();
    SoundEngine.stopMusic();
    SoundEngine.stepIndex = 0;
    SoundEngine.levelMood = currentLevelIdx;
    SoundEngine.altitudeRatio = 0;
    SoundEngine.unlock();

    AdBridge.hideBanner();
    generateLevel(currentLevelIdx);
    gameState = "playing";
    setGameoverVideo(false);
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
      setGameoverVideo(false);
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
    hudScore.textContent = score.toLocaleString("pt-BR");
    const pendingScore =
      ["playing", "paused"].includes(gameState) && !levelCompletionHandled
        ? score
        : 0;

    document.getElementById("hud-total-score").textContent =
      (saveData.totalScore + pendingScore).toLocaleString("pt-BR");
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

      const snowWind = lvl.id === 3
        ? (windWarningActive ? windNextDir * 24 : currentWindVx * 1.6)
        : currentWindVx * 1.15;

      s.x += (snowWind + Math.sin(s.sway) * 20) * dt;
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
    if (activeBalloonTimer > 0) activeBalloonTimer = Math.max(0, activeBalloonTimer - dt);
    if (activeGlueTimer > 0) activeGlueTimer = Math.max(0, activeGlueTimer - dt);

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

    // Aves voadoras nas fases ímpares 3, 5, 7 e 9.
    if ([3, 5, 7, 9].includes(lvl.id)) {
      birdSpawnTimer -= dt;

      if (birdSpawnTimer <= 0 && birds.length < 2) {
        const direction = Math.random() < 0.5 ? 1 : -1;
        birds.push({
          x: direction > 0 ? -28 : viewW + 28,
          y: Math.max(
            cameraY + 35,
            penguin.y - (55 + Math.random() * 35)
          ),
          direction,
          speed: 90 + lvl.id * 12 + Math.random() * 35,
          wingPhase: Math.random() * Math.PI * 2
        });

        birdSpawnTimer = 6.2 - lvl.id * 0.28 + Math.random() * 1.5;
      }
    } else {
      birds = [];
    }

    for (let i = birds.length - 1; i >= 0; i--) {
      const bird = birds[i];
      bird.dx = bird.direction * bird.speed * 0.60 * dt;
      bird.x += bird.dx;
      bird.wingPhase += dt * 13;

      if (
        (bird.direction > 0 && bird.x > viewW + 35) ||
        (bird.direction < 0 && bird.x < -35)
      ) {
        if (ridingBird === bird) {
          ridingBird = null;
          penguin.vy = lvl.jumpImpulse * 0.65;
        }
        birds.splice(i, 1);
      }
    }

    // O combo não expira por tempo. Só termina quando um peixe é perdido.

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
      const windEffect = lvl.id === 3 ? 1.2 : 0.7;
      penguin.vx += (desiredVx + currentWindVx * windEffect - penguin.vx) * Math.min(1, 22 * dt);
    } else {
      const windEffect = lvl.id === 3 ? 1.35 : 1;
      const targetVx = axis * maxHorizSpeed + currentWindVx * windEffect;
      penguin.vx += (targetVx - penguin.vx) * Math.min(1, 16 * dt);
    }

    if (penguin.vx < -14) penguin.facing = -1;
    else if (penguin.vx > 14) penguin.facing = 1;

    const prevY = penguin.y;
    penguin.x += penguin.vx * dt;

    if (ridingBird && birds.includes(ridingBird)) {
      penguin.x = ridingBird.x + ridingBird.offsetX;
      penguin.y = ridingBird.y - 8 - penguin.radius;
      penguin.vy = 0;
    } else {
      ridingBird = null;
      if (activeBalloonTimer > 0) {
        penguin.vy = -135;
      } else {
        penguin.vy = Math.min(920, penguin.vy + lvl.gravity * dt);
      }
      penguin.y += penguin.vy * dt;
    }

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

      if (p.temporary) {
        if (p.tempActive) {
          p.tempTimer -= dt;

          if (p.tempTimer <= 0) {
            const playerStanding =
              Math.abs((penguin.y + penguin.radius) - p.y) < 9 &&
              penguin.x + penguin.radius * 0.58 > p.x &&
              penguin.x - penguin.radius * 0.58 < p.x + p.width;

            if (playerStanding) {
              p.tempTimer = 0.25;
            } else {
              p.tempActive = false;
              p.tempTimer = 2.4;
            }
          }
        } else {
          p.tempTimer -= dt;

          if (p.tempTimer <= 0) {
            p.tempActive = true;
            p.tempTimer = 4.5 + Math.random() * 3;
          }
        }
      }

      if (lvl.id === 4 && p.geyser) {
        p.geyser.timer -= dt;

        if (p.geyser.timer <= 0) {
          if (p.geyser.state === "charging") {
            p.geyser.state = "erupting";
            p.geyser.timer = 0.8;
            spawnParticles(p.x + p.width / 2, p.y - 8, "#5eead4", 10, 0.8);
          } else if (p.geyser.state === "erupting") {
            p.geyser.state = "cooldown";
            p.geyser.timer = 2.5;
          } else {
            p.geyser.state = "charging";
            p.geyser.timer = 1.2 + Math.random() * 1.5;
          }
        }
      }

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

    // Pouso nas costas das aves: somente durante a descida.
    let landedOnBird = false;
    if (!ridingBird && penguin.vy >= 0) {
      const prevFootY = prevY + penguin.radius;
      const currFootY = penguin.y + penguin.radius;

      for (let i = 0; i < birds.length; i++) {
        const bird = birds[i];
        const birdTop = bird.y - 8;
        if (
          prevFootY <= birdTop + 4 &&
          currFootY >= birdTop &&
          penguin.x + penguin.radius * 0.55 > bird.x - 13 &&
          penguin.x - penguin.radius * 0.55 < bird.x + 13
        ) {
          penguin.y = birdTop - penguin.radius;
          penguin.vy = LEVELS[currentLevelIdx].jumpImpulse * 0.85;
          ridingBird = null;
          landedOnBird = true;
          penguin.squashX = 0.72;
          penguin.squashY = 1.30;
          SoundEngine.playJump();
          spawnParticles(penguin.x, birdTop, "#bae6fd", 7, 0.7);
          spawnParticles(penguin.x, birdTop, "#bae6fd", 5, 0.55);
          break;
        }
      }
    }

    // Colisão com plataformas (ponte vermelha: cai APENAS o segmento exato sob os pés)
    if (penguin.vy >= 0 && !landedOnBird) {
      const prevFootY = prevY + penguin.radius;
      const currFootY = penguin.y + penguin.radius;
      const footLeft = penguin.x - penguin.radius * 0.58;
      const footRight = penguin.x + penguin.radius * 0.58;

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.temporary && !p.tempActive) continue;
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

            if (landedSeg.state === "intact" && activeGlueTimer <= 0) {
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
            if (levelCompletionHandled) return;
            levelCompletionHandled = true;

            penguin.vy = lvl.jumpImpulse * 0.8;

            // Bônus proporcional à velocidade e à altura da fase.
            const TIME_BONUS_MAX = 300;
            const referenceTimeSec = (lvl.targetHeight / 100) * 10;
            const timeFactor = Math.max(
              0,
              Math.min(
                1,
                (2 * referenceTimeSec - elapsedTimeSec) / referenceTimeSec
              )
            );
            const timeBonus = Math.round(TIME_BONUS_MAX * timeFactor);
            score += timeBonus;
            const totalBeforeLevel = saveData.totalScore;
            const levelScoreForTransfer = score;
            const totalAfterLevel = totalBeforeLevel + levelScoreForTransfer;

            saveData.totalScore = totalAfterLevel;

            scoreTransferAnimation = {
              levelScore: levelScoreForTransfer,
              totalBefore: totalBeforeLevel,
              totalAfter: totalAfterLevel,
              startedAt: null
            };

            // Converte os pontos da fase e carrega o excedente.
            const accumulatedScore = saveData.scoreRemainder + score;
            const crystalsFromScore = Math.floor(accumulatedScore / 1000);
            saveData.scoreRemainder = accumulatedScore % 1000;
            saveData.crystals += crystalsFromScore;

            const earnedStars = calculateLevelStars();

            // Bônus de coleta perfeita: uma vez por fase.
            if (
              totalFishInLevel > 0 &&
              fishCount >= totalFishInLevel &&
              !saveData.perfectFishRewardsClaimed[lvl.id]
            ) {
              saveData.crystals += 1;
              saveData.perfectFishRewardsClaimed[lvl.id] = true;
              perfectFishRewardEarnedThisRun = true;
            }

            saveData.bestHeights[lvl.id] = lvl.targetHeight;
            saveData.bestScores[lvl.id] = Math.max(
              Number(saveData.bestScores[lvl.id]) || 0,
              score
            );
            saveData.bestStars[lvl.id] = Math.max(saveData.bestStars[lvl.id] || 0, earnedStars);
            const prevBestTime = saveData.bestTimes[lvl.id];
            if (!prevBestTime || elapsedTimeSec < prevBestTime) {
              saveData.bestTimes[lvl.id] = Number(elapsedTimeSec.toFixed(1));
            }
            if (lvl.id < LEVELS.length && saveData.unlockedLevel < lvl.id + 1) {
              saveData.unlockedLevel = lvl.id + 1;
            }
            persistSave();

            const isFinalStage = currentLevelIdx === LEVELS.length - 1;
            if (isFinalStage) {
              SoundEngine.playResultMusic("victory");
            } else {
              // O próprio playWin contém melodia, baixo e harmonia.
              // Evita sobrepor uma segunda composição independente.
              SoundEngine.playWin();
            }
            spawnParticles(penguin.x, penguin.y - 8, "#facc15", 30, 1.3);

            playVictoryCinematic(() => {
              AdBridge.showInterstitialBetweenLevels(lvl.id, () => {
                if (currentLevelIdx + 1 < LEVELS.length) {
                  openOverlay("level_clear");
                } else {
                  openOverlay("victory");
                }
              });
            });
            return;
          }

          if (lvl.id === 4 && p.geyser && p.geyser.state === "erupting") {
            penguin.vy = lvl.jumpImpulse * 1.35;
            p.geyser.state = "cooldown";
            p.geyser.timer = 2.5;
            penguin.squashX = 0.66;
            penguin.squashY = 1.42;
            SoundEngine.playSpring();
            spawnParticles(penguin.x, p.y - 8, "#5eead4", 20, 1.2);
          } else if (p.type === "spring") {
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

    // Espinhos coloridos nas fases 7 e 9
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p.spike || (p.temporary && !p.tempActive)) continue;

      const spikeX = p.x + p.spike.offsetX;
      const spikeY = p.y - 7;

      if (
        Math.abs(penguin.x - spikeX) < penguin.radius + 13 &&
        Math.abs((penguin.y + penguin.radius * 0.25) - spikeY) <
          penguin.radius + 8
      ) {
        if (activeHammer) {
          p.spike = null;
          activeHammer = false;
          spawnParticles(spikeX, spikeY, "#fbbf24", 16, 1);
          addPopup(spikeX, spikeY - 20, "ESPINHO QUEBRADO!", "#fbbf24");
          SoundEngine.playIceCrack();
        } else if (damagePenguin(spikeX, "ESPINHOS!", false)) {
          return;
        }
        break;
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
        if (activeHelmet) {
          activeHelmet = false;
          spawnParticles(ic.x, ic.y, "#bae6fd", 16, 1);
          addPopup(ic.x, ic.y - 20, "PINGENTE QUEBRADO!", "#bae6fd");
          SoundEngine.playIceCrack();
        } else if (damagePenguin(ic.x, "PINGENTE!", false)) {
          return;
        }
      }
    }

    // Fase 10: Foca-leopardo predadora subindo de baixo para cima + familiares jogando gelo nela
    if (sealBoss.active) {
      const bossProgress = Math.max(
        0,
        Math.min(1, maxClimbedPx / Math.max(1, lvl.targetHeight * PX_PER_METER))
      );

      // A foca começa distante e fica progressivamente mais agressiva.
      const safeGap = 360 - bossProgress * 170;
      const attackInterval = 5.2 - bossProgress * 3.0;

      sealBoss.swimPhase += dt * (4.2 + bossProgress * 3.2);
      if (sealBoss.biteCooldown > 0) {
        sealBoss.biteCooldown = Math.max(0, sealBoss.biteCooldown - dt);
      }

      const dxToPenguin = penguin.x - sealBoss.x;
      if (Math.abs(dxToPenguin) > 4) {
        sealBoss.facing = dxToPenguin >= 0 ? 1 : -1;
      }

      if (sealBoss.stunTimer > 0) {
        sealBoss.stunTimer = Math.max(0, sealBoss.stunTimer - dt);
        sealBoss.lungeTimer = 0;
        sealBoss.y += 155 * dt;
      } else {
        sealBoss.attackTimer -= dt;

        if (sealBoss.attackTimer <= 0 && sealBoss.lungeTimer <= 0) {
          sealBoss.lungeTimer = 0.52;
          sealBoss.attackTimer = attackInterval;
        }

        if (sealBoss.lungeTimer > 0) {
          sealBoss.lungeTimer = Math.max(0, sealBoss.lungeTimer - dt);
        }

        const isLunging = sealBoss.lungeTimer > 0;
        const targetGap = Math.max(82, safeGap - (isLunging ? 105 : 0));
        const desiredSealY = penguin.y + targetGap;
        const verticalFollow = isLunging ? 2.8 : 1.25 + bossProgress * 0.75;

        sealBoss.y += (desiredSealY - sealBoss.y) * Math.min(1, verticalFollow * dt);

        const sway = Math.sin(sealBoss.swimPhase * 0.45) * (isLunging ? 12 : 42);
        const desiredSealX = penguin.x + sway;
        const horizontalFollow = isLunging ? 7.5 : 2.4 + bossProgress * 2.2;

        sealBoss.x += (
          Math.max(42, Math.min(viewW - 42, desiredSealX)) - sealBoss.x
        ) * Math.min(1, horizontalFollow * dt);
      }

      const distToPenguin = Math.hypot(
        penguin.x - sealBoss.x,
        penguin.y - sealBoss.y
      );

      const targetJaw = sealBoss.stunTimer > 0
        ? 0.15
        : (sealBoss.lungeTimer > 0 || distToPenguin < 155
          ? 1.0
          : 0.32 + Math.sin(sealBoss.swimPhase * 1.4) * 0.12);

      sealBoss.jawOpen += (targetJaw - sealBoss.jawOpen) * Math.min(1, 10 * dt);

      if (distToPenguin < penguin.radius + 32 && sealBoss.stunTimer <= 0 && sealBoss.biteCooldown <= 0) {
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

        if (Math.hypot(pr.x - sealBoss.x, pr.y - sealBoss.y) < 40) {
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
      maxClimbedPx = climbedPx;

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

    for (let i = artifactPickups.length - 1; i >= 0; i--) {
      const item = artifactPickups[i];
      item.bob += dt * 3.2;

      if (Math.hypot(penguin.x - item.x, penguin.y - item.y) <= penguin.radius + item.r + 4) {
        if (item.type === "hammer") {
          activeHammer = true;
          addPopup(item.x, item.y - 20, "MARTELO!", "#fbbf24");
        } else if (item.type === "helmet") {
          activeHelmet = true;
          addPopup(item.x, item.y - 20, "CAPACETE!", "#bae6fd");
        } else if (item.type === "balloon") {
          activeBalloonTimer = 5;
          penguin.vy = -135;
          addPopup(item.x, item.y - 20, "BALÃO: 5s!", "#60a5fa");
        } else if (item.type === "glue") {
          activeGlueTimer = 8;
          addPopup(item.x, item.y - 20, "COLA: 8s!", "#facc15");
        }

        SoundEngine.playSpring();
        spawnParticles(item.x, item.y, "#fde68a", 14, 0.9);
        artifactPickups.splice(i, 1);
      } else if (item.y > cameraY + viewH + 70) {
        artifactPickups.splice(i, 1);
      }
    }

    for (let i = 0; i < extraLifePickups.length; i++) {
      const h = extraLifePickups[i];
      if (h.collected || h.missed) continue;

      if (!h.active) {
        h.delay -= dt;
        if (h.delay > 0) continue;

        // Só aparece em uma posição livre dos pingentes de gelo.
        const safePosition = findSafeExtraLifePosition();
        if (!safePosition) continue;

        h.x = safePosition.x;
        h.y = safePosition.y;
        h.active = true;
        addPopup(h.x, h.y - 25, "VIDA EXTRA!", "#fb7185");
      }

      // O coração permanece fixo no mundo do jogo.
      h.bob += dt * 4;

      if (
        lives < MAX_LIVES &&
        Math.hypot(penguin.x - h.x, penguin.y - h.y) <= penguin.radius + h.r + 5
      ) {
        h.collected = true;
        lives = Math.min(MAX_LIVES, lives + 1);
        updateHud();
        SoundEngine.playSpring();
        spawnParticles(h.x, h.y, "#fb7185", 18, 1.1);
        addPopup(h.x, h.y - 16, "+1 VIDA", "#fb7185");
      }
    }

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      if (f.collected || f.missed) continue;

      // Perder um peixe pela parte inferior encerra o combo.
      if (f.y > cameraY + viewH + 60) {
        f.missed = true;
        fishCombo = 0;
        comboTimer = 0;
        continue;
      }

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
        const pts = 25 * Math.min(5, fishCombo);
        score += pts;
        SoundEngine.playFish(fishCombo);
        spawnParticles(f.x, f.y, "#facc15", 12, 1.0);
        addPopup(f.x, f.y - 12, fishCombo > 1 ? `+${pts} (x${fishCombo})` : `+${pts}`, "#facc15");

        if (fishCombo % 5 === 0) {
          let diamondX = f.x;

          for (let attempt = 0; attempt < 20; attempt++) {
            const candidateX = 24 + Math.random() * (viewW - 48);
            if (Math.abs(candidateX - f.x) >= viewW * 0.28) {
              diamondX = candidateX;
              break;
            }
          }

          const diamondY = f.y - (75 + Math.random() * 65);

          comboDiamonds.push({
            x: diamondX,
            y: diamondY,
            r: 12,
            bob: Math.random() * Math.PI * 2,
            collected: false
          });

          addPopup(diamondX, diamondY - 18, "DIAMANTE!", "#67e8f9");
        }
      }
    }

    for (let i = comboDiamonds.length - 1; i >= 0; i--) {
      const d = comboDiamonds[i];
      if (d.collected) {
        comboDiamonds.splice(i, 1);
        continue;
      }

      d.bob += dt * 3.5;

      if (Math.hypot(penguin.x - d.x, penguin.y - d.y) <= penguin.radius + d.r) {
        d.collected = true;
        saveData.crystals += 1;
        persistSave();
        updateHud();
        SoundEngine.playSpring();
        spawnParticles(d.x, d.y, "#67e8f9", 16, 1.0);
        addPopup(d.x, d.y - 18, "+1 CRISTAL", "#67e8f9");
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
    ctx.scale(sealBoss.facing * 1.22, 1.22);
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

  function drawPenguin(x = penguin.x, y = penguin.y, displayScale = 1, idle = false, targetCtx = ctx) {
    const drawCtx = targetCtx;
    drawCtx.save();
    const idleBob = idle ? Math.sin(timeElapsed * 1.3) * 1.2 : 0;
    const facing = idle ? 1 : penguin.facing;
    const squashX = gameState === "title" || idle ? 1 : penguin.squashX;
    const squashY = gameState === "title" || idle ? 1 : penguin.squashY;
    drawCtx.translate(x, y + idleBob);
    drawCtx.scale(facing * squashX * displayScale, squashY * displayScale);
    if (invulnTimer > 0 && Math.floor(timeElapsed * 16) % 2 === 0) {
      drawCtx.globalAlpha = 0.5;
    }

    drawCtx.fillStyle = "#f97316";
    drawCtx.beginPath();
    drawCtx.ellipse(-6, 15, 6, 3.5, 0, 0, Math.PI * 2);
    drawCtx.ellipse(6, 15, 6, 3.5, 0, 0, Math.PI * 2);
    drawCtx.fill();

    drawCtx.fillStyle = "#0f172a";
    drawCtx.beginPath();
    drawCtx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
    drawCtx.fill();

    drawCtx.fillStyle = "#f8fafc";
    drawCtx.beginPath();
    drawCtx.ellipse(2.5, 2, 10.5, 13.5, 0, 0, Math.PI * 2);
    drawCtx.fill();

    drawCtx.fillStyle = "#1e293b";
    drawCtx.beginPath();
    drawCtx.ellipse(-8, 2, 4.6, 10.5, idle ? Math.sin(timeElapsed * 1.1) * 0.04 : penguin.wingAngle, 0, Math.PI * 2);
    drawCtx.fill();

    drawCtx.fillStyle = "#fb7185";
    drawCtx.beginPath();
    drawCtx.roundRect(-12, -6, 24, 5, 2.5);
    drawCtx.fill();
    const scarfFlutter = Math.sin(idle ? timeElapsed * 1.4 : penguin.scarfPhase) * (idle ? 1.2 : 3.5);
    drawCtx.beginPath();
    drawCtx.roundRect(-20, -5 + scarfFlutter * 0.45, 10, 4.5, 2);
    drawCtx.fill();

    drawCtx.fillStyle = "#ffffff";
    drawCtx.beginPath();
    drawCtx.arc(6.5, -10, 4.2, 0, Math.PI * 2);
    drawCtx.fill();

    if (!penguin.blinking) {
      drawCtx.fillStyle = "#090d16";
      drawCtx.beginPath();
      drawCtx.arc(7.8, -10, 2.1, 0, Math.PI * 2);
      drawCtx.fill();
    } else {
      drawCtx.strokeStyle = "#090d16";
      drawCtx.lineWidth = 1.6;
      drawCtx.beginPath();
      drawCtx.moveTo(3.8, -10);
      drawCtx.lineTo(9.8, -10);
      drawCtx.stroke();
    }

    drawCtx.fillStyle = "#facc15";
    drawCtx.beginPath();
    drawCtx.moveTo(11, -8);
    drawCtx.lineTo(19.5, -5.5);
    drawCtx.lineTo(11, -3);
    drawCtx.closePath();
    drawCtx.fill();

    if (activeShield) {
      drawCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      drawCtx.lineWidth = 2.5;
      drawCtx.beginPath();
      drawCtx.arc(0, 0, 23, 0, Math.PI * 2);
      drawCtx.stroke();
    }

    drawCtx.restore();
  }


  // Reutiliza o protagonista original na tela de perfil.
  window.drawPenguinForProfile = (targetCtx, x, y, scale = 1) =>
    drawPenguin(x, y, scale, true, targetCtx);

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

    if (lvl.id !== 2) {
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

    }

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
    } else if (lvl.id === 2) {
      // GELEIRA AZUL — montanhas orgânicas e cenário aberto.
      ctx.save();

      // Luz natural difusa.
      const sunGlow = ctx.createRadialGradient(
        viewW * 0.52, viewH * 0.20, 2,
        viewW * 0.52, viewH * 0.20, viewW * 0.72
      );
      sunGlow.addColorStop(0, "rgba(255, 255, 255, 0.58)");
      sunGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, viewW, viewH);

      // Cordilheira distante com contornos suaves.
      const farY = ((-cameraY * 0.07) % 150) - 75;

      const farGradient = ctx.createLinearGradient(
        0, viewH * 0.22, 0, viewH
      );
      farGradient.addColorStop(0, "#c9edfb");
      farGradient.addColorStop(1, "#78b9dc");
      ctx.fillStyle = farGradient;

      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.69 + farY);
      ctx.bezierCurveTo(
        viewW * 0.09, viewH * 0.62 + farY,
        viewW * 0.10, viewH * 0.39 + farY,
        viewW * 0.20, viewH * 0.35 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.30, viewH * 0.34 + farY,
        viewW * 0.34, viewH * 0.57 + farY,
        viewW * 0.43, viewH * 0.53 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.49, viewH * 0.50 + farY,
        viewW * 0.50, viewH * 0.27 + farY,
        viewW * 0.59, viewH * 0.26 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.70, viewH * 0.27 + farY,
        viewW * 0.73, viewH * 0.52 + farY,
        viewW * 0.82, viewH * 0.49 + farY
      );
      ctx.bezierCurveTo(
        viewW * 0.91, viewH * 0.46 + farY,
        viewW * 0.92, viewH * 0.36 + farY,
        viewW, viewH * 0.40 + farY
      );
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();

      // Neve nos cumes distantes: pontas preservadas.
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";

      function drawIcePeak(x, y, width, height) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(
          x - width * 0.12, y + height * 0.16,
          x - width * 0.28, y + height * 0.34,
          x - width * 0.50, y + height * 0.48
        );
        ctx.lineTo(x - width * 0.24, y + height * 0.40);
        ctx.lineTo(x - width * 0.08, y + height * 0.53);
        ctx.lineTo(x + width * 0.08, y + height * 0.39);
        ctx.lineTo(x + width * 0.28, y + height * 0.48);
        ctx.bezierCurveTo(
          x + width * 0.12, y + height * 0.27,
          x + width * 0.08, y + height * 0.13,
          x, y
        );
        ctx.closePath();
        ctx.fill();
      }

      drawIcePeak(viewW * 0.20, viewH * 0.35 + farY, viewW * 0.15, viewH * 0.17);
      drawIcePeak(viewW * 0.59, viewH * 0.26 + farY, viewW * 0.17, viewH * 0.20);
      drawIcePeak(viewW * 0.92, viewH * 0.36 + farY, viewW * 0.14, viewH * 0.16);

      // Pequenos bandos de pássaros voando ao fundo.
      const drawBird = (x, y, size, phase) => {
        const wing = Math.sin(phase) * size * 0.75;

        ctx.beginPath();
        ctx.moveTo(x - size, y);
        ctx.quadraticCurveTo(
          x - size * 0.48, y - wing, x, y
        );
        ctx.quadraticCurveTo(
          x + size * 0.48, y - wing, x + size, y
        );
        ctx.stroke();
      };

      ctx.save();
      ctx.strokeStyle = "rgba(35, 75, 98, 0.72)";
      ctx.lineWidth = Math.max(1.2, viewW * 0.003);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Primeiro bando: voa da esquerda para a direita.
      for (let i = 0; i < 3; i++) {
        const x = (
          timeElapsed * viewW * 0.055 +
          i * viewW * 0.045 +
          viewW * 0.12
        ) % (viewW + 50) - 25;

        const y = viewH * 0.34 +
          Math.sin(timeElapsed * 1.3 + i * 1.7) * viewH * 0.012;

        drawBird(x, y, viewW * 0.012, timeElapsed * 7 + i);
      }

      // Segundo bando: voa na direção contrária.
      for (let i = 0; i < 3; i++) {
        const x = viewW + 25 - (
          (timeElapsed * viewW * 0.042 +
          i * viewW * 0.05 +
          viewW * 0.25) % (viewW + 50)
        );

        const y = viewH * 0.41 +
          Math.sin(timeElapsed * 1.1 + i * 1.9) * viewH * 0.01;

        drawBird(x, y, viewW * 0.010, timeElapsed * 6.5 + i + 2);
      }

      ctx.restore();

      // Montanhas intermediárias com curvas mais largas e naturais.
      const midY = ((-cameraY * 0.16) % 190) - 95;

      const midGradient = ctx.createLinearGradient(
        0, viewH * 0.40, 0, viewH
      );
      midGradient.addColorStop(0, "#a8d9f2");
      midGradient.addColorStop(1, "#4d9fc9");
      ctx.fillStyle = midGradient;

      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.82 + midY);
      ctx.bezierCurveTo(
        viewW * 0.10, viewH * 0.78 + midY,
        viewW * 0.13, viewH * 0.57 + midY,
        viewW * 0.25, viewH * 0.55 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.36, viewH * 0.53 + midY,
        viewW * 0.37, viewH * 0.72 + midY,
        viewW * 0.47, viewH * 0.68 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.56, viewH * 0.65 + midY,
        viewW * 0.57, viewH * 0.43 + midY,
        viewW * 0.68, viewH * 0.44 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.80, viewH * 0.45 + midY,
        viewW * 0.82, viewH * 0.68 + midY,
        viewW * 0.91, viewH * 0.65 + midY
      );
      ctx.bezierCurveTo(
        viewW * 0.96, viewH * 0.63 + midY,
        viewW * 0.98, viewH * 0.57 + midY,
        viewW, viewH * 0.55 + midY
      );
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();

      // Neve acompanhando as curvas das montanhas.
      ctx.fillStyle = "rgba(239, 251, 255, 0.82)";

      drawIcePeak(
        viewW * 0.25, viewH * 0.55 + midY,
        viewW * 0.19, viewH * 0.15
      );
      drawIcePeak(
        viewW * 0.68, viewH * 0.44 + midY,
        viewW * 0.21, viewH * 0.17
      );

      ctx.restore();
    } else if (lvl.id === 3) {
      // FENDAS DO VENTO — cordilheira alpina durante uma forte tempestade.
      ctx.save();

      const farShift = ((-cameraY * 0.055) % 180);
      const midShift = ((-cameraY * 0.115) % 230);
      const nearShift = ((-cameraY * 0.19) % 280);
      const cloudDrift = (timeElapsed * 5) % (viewW * 1.5);

      // Céu atmosférico: azul profundo no alto e horizonte gelado.
      const sky = ctx.createLinearGradient(0, 0, 0, viewH);
      sky.addColorStop(0, "#172b43");
      sky.addColorStop(0.30, "#385873");
      sky.addColorStop(0.68, "#7898ad");
      sky.addColorStop(1, "#b9d1dc");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Claridade difusa atrás das montanhas.
      const horizonLight = ctx.createRadialGradient(
        viewW * 0.52, viewH * 0.43, 0,
        viewW * 0.52, viewH * 0.43, viewW * 0.8
      );
      horizonLight.addColorStop(0, "rgba(220, 241, 250, 0.30)");
      horizonLight.addColorStop(0.45, "rgba(175, 211, 229, 0.10)");
      horizonLight.addColorStop(1, "rgba(175, 211, 229, 0)");
      ctx.fillStyle = horizonLight;
      ctx.fillRect(0, 0, viewW, viewH);

      // Nuvens pesadas, em diferentes planos.
      function drawStormCloud(x, y, scale, alpha) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;

        const cloud = ctx.createLinearGradient(0, -35, 0, 35);
        cloud.addColorStop(0, "#526d83");
        cloud.addColorStop(0.55, "#344d65");
        cloud.addColorStop(1, "#263d55");
        ctx.fillStyle = cloud;

        ctx.beginPath();
        ctx.moveTo(-100, 12);
        ctx.bezierCurveTo(-112, -5, -91, -22, -66, -20);
        ctx.bezierCurveTo(-58, -47, -18, -52, 0, -29);
        ctx.bezierCurveTo(19, -51, 57, -40, 61, -17);
        ctx.bezierCurveTo(93, -20, 111, -2, 101, 17);
        ctx.bezierCurveTo(77, 31, 31, 25, 0, 30);
        ctx.bezierCurveTo(-40, 28, -78, 34, -100, 12);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "rgba(190, 216, 230, 0.13)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-65, -13);
        ctx.bezierCurveTo(-35, -37, -12, -31, 2, -19);
        ctx.bezierCurveTo(28, -38, 51, -28, 61, -12);
        ctx.stroke();

        ctx.restore();
      }

      drawStormCloud(viewW * 0.20 - cloudDrift * 0.20, viewH * 0.15, 0.90, 0.65);
      drawStormCloud(viewW * 0.72 - cloudDrift * 0.14, viewH * 0.23, 1.15, 0.48);
      drawStormCloud(viewW * 0.45 - cloudDrift * 0.10, viewH * 0.07, 0.72, 0.42);

      // Cordilheira distante: formas suaves e azuladas pela atmosfera.
      const farGrad = ctx.createLinearGradient(0, viewH * 0.18, 0, viewH * 0.82);
      farGrad.addColorStop(0, "#a9c5d4");
      farGrad.addColorStop(0.55, "#66869e");
      farGrad.addColorStop(1, "#49677f");
      ctx.fillStyle = farGrad;

      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.72);
      ctx.lineTo(viewW * 0.08, viewH * 0.48 + farShift);
      ctx.lineTo(viewW * 0.15, viewH * 0.54 + farShift);
      ctx.lineTo(viewW * 0.29, viewH * 0.23 + farShift);
      ctx.lineTo(viewW * 0.38, viewH * 0.43 + farShift);
      ctx.lineTo(viewW * 0.51, viewH * 0.16 + farShift);
      ctx.lineTo(viewW * 0.61, viewH * 0.39 + farShift);
      ctx.lineTo(viewW * 0.75, viewH * 0.20 + farShift);
      ctx.lineTo(viewW * 0.85, viewH * 0.45 + farShift);
      ctx.lineTo(viewW * 0.94, viewH * 0.31 + farShift);
      ctx.lineTo(viewW, viewH * 0.49 + farShift);
      ctx.lineTo(viewW, viewH);
      ctx.lineTo(0, viewH);
      ctx.closePath();
      ctx.fill();

      // Faces de sombra nas montanhas distantes.
      ctx.fillStyle = "rgba(40, 69, 94, 0.38)";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.29, viewH * 0.23 + farShift);
      ctx.lineTo(viewW * 0.38, viewH * 0.43 + farShift);
      ctx.lineTo(viewW * 0.33, viewH * 0.39 + farShift);
      ctx.lineTo(viewW * 0.27, viewH * 0.36 + farShift);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW * 0.51, viewH * 0.16 + farShift);
      ctx.lineTo(viewW * 0.61, viewH * 0.39 + farShift);
      ctx.lineTo(viewW * 0.55, viewH * 0.34 + farShift);
      ctx.lineTo(viewW * 0.48, viewH * 0.29 + farShift);
      ctx.closePath();
      ctx.fill();

      // Capas de neve nos picos distantes.
      ctx.fillStyle = "#e8f4f7";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.29, viewH * 0.23 + farShift);
      ctx.lineTo(viewW * 0.265, viewH * 0.34 + farShift);
      ctx.lineTo(viewW * 0.29, viewH * 0.315 + farShift);
      ctx.lineTo(viewW * 0.315, viewH * 0.34 + farShift);
      ctx.lineTo(viewW * 0.34, viewH * 0.37 + farShift);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW * 0.51, viewH * 0.16 + farShift);
      ctx.lineTo(viewW * 0.475, viewH * 0.29 + farShift);
      ctx.lineTo(viewW * 0.505, viewH * 0.265 + farShift);
      ctx.lineTo(viewW * 0.53, viewH * 0.30 + farShift);
      ctx.lineTo(viewW * 0.565, viewH * 0.34 + farShift);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW * 0.75, viewH * 0.20 + farShift);
      ctx.lineTo(viewW * 0.72, viewH * 0.31 + farShift);
      ctx.lineTo(viewW * 0.75, viewH * 0.29 + farShift);
      ctx.lineTo(viewW * 0.78, viewH * 0.34 + farShift);
      ctx.closePath();
      ctx.fill();

      // Montanhas intermediárias: mais escuras e com recortes naturais.
      const middleGrad = ctx.createLinearGradient(0, viewH * 0.30, 0, viewH);
      middleGrad.addColorStop(0, "#6d8ba1");
      middleGrad.addColorStop(0.48, "#496a84");
      middleGrad.addColorStop(1, "#304e69");
      ctx.fillStyle = middleGrad;

      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.70 + midShift);
      ctx.bezierCurveTo(
        viewW * 0.10, viewH * 0.58 + midShift,
        viewW * 0.12, viewH * 0.50 + midShift,
        viewW * 0.25, viewH * 0.57 + midShift
      );
      ctx.lineTo(viewW * 0.38, viewH * 0.36 + midShift);
      ctx.lineTo(viewW * 0.47, viewH * 0.53 + midShift);
      ctx.lineTo(viewW * 0.60, viewH * 0.34 + midShift);
      ctx.lineTo(viewW * 0.72, viewH * 0.56 + midShift);
      ctx.lineTo(viewW * 0.84, viewH * 0.40 + midShift);
      ctx.bezierCurveTo(
        viewW * 0.91, viewH * 0.48 + midShift,
        viewW * 0.96, viewH * 0.55 + midShift,
        viewW, viewH * 0.51 + midShift
      );
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();

      // Neve nas cristas intermediárias.
      ctx.fillStyle = "#e3f1f5";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.25, viewH * 0.57 + midShift);
      ctx.lineTo(viewW * 0.38, viewH * 0.36 + midShift);
      ctx.lineTo(viewW * 0.35, viewH * 0.48 + midShift);
      ctx.lineTo(viewW * 0.31, viewH * 0.47 + midShift);
      ctx.lineTo(viewW * 0.28, viewH * 0.54 + midShift);
      ctx.lineTo(viewW * 0.25, viewH * 0.57 + midShift);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW * 0.60, viewH * 0.34 + midShift);
      ctx.lineTo(viewW * 0.72, viewH * 0.56 + midShift);
      ctx.lineTo(viewW * 0.67, viewH * 0.50 + midShift);
      ctx.lineTo(viewW * 0.64, viewH * 0.48 + midShift);
      ctx.lineTo(viewW * 0.61, viewH * 0.43 + midShift);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW * 0.84, viewH * 0.40 + midShift);
      ctx.lineTo(viewW * 0.91, viewH * 0.52 + midShift);
      ctx.lineTo(viewW * 0.86, viewH * 0.48 + midShift);
      ctx.closePath();
      ctx.fill();

      // Cortes de sombra nas encostas para criar volume.
      ctx.strokeStyle = "rgba(20, 45, 67, 0.34)";
      ctx.lineWidth = Math.max(2, viewW * 0.012);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(viewW * 0.39, viewH * 0.43 + midShift);
      ctx.lineTo(viewW * 0.35, viewH * 0.59 + midShift);
      ctx.lineTo(viewW * 0.42, viewH * 0.68 + midShift);
      ctx.moveTo(viewW * 0.61, viewH * 0.43 + midShift);
      ctx.lineTo(viewW * 0.66, viewH * 0.61 + midShift);
      ctx.lineTo(viewW * 0.62, viewH * 0.70 + midShift);
      ctx.stroke();

      // Encostas próximas emolduram a passagem sem fechar o centro.
      const nearGrad = ctx.createLinearGradient(0, viewH * 0.55, 0, viewH);
      nearGrad.addColorStop(0, "#466780");
      nearGrad.addColorStop(1, "#203d57");
      ctx.fillStyle = nearGrad;

      ctx.beginPath();
      ctx.moveTo(0, viewH);
      ctx.lineTo(0, viewH * 0.75 + nearShift);
      ctx.bezierCurveTo(
        viewW * 0.10, viewH * 0.68 + nearShift,
        viewW * 0.15, viewH * 0.78 + nearShift,
        viewW * 0.23, viewH * 0.84 + nearShift
      );
      ctx.lineTo(viewW * 0.34, viewH);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(viewW, viewH);
      ctx.lineTo(viewW, viewH * 0.73 + nearShift);
      ctx.bezierCurveTo(
        viewW * 0.90, viewH * 0.66 + nearShift,
        viewW * 0.84, viewH * 0.77 + nearShift,
        viewW * 0.77, viewH * 0.84 + nearShift
      );
      ctx.lineTo(viewW * 0.66, viewH);
      ctx.closePath();
      ctx.fill();

      // Neve acumulada nas bordas das encostas próximas.
      ctx.strokeStyle = "rgba(226, 242, 248, 0.78)";
      ctx.lineWidth = Math.max(3, viewW * 0.014);
      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.75 + nearShift);
      ctx.bezierCurveTo(
        viewW * 0.10, viewH * 0.68 + nearShift,
        viewW * 0.15, viewH * 0.78 + nearShift,
        viewW * 0.23, viewH * 0.84 + nearShift
      );
      ctx.moveTo(viewW, viewH * 0.73 + nearShift);
      ctx.bezierCurveTo(
        viewW * 0.90, viewH * 0.66 + nearShift,
        viewW * 0.84, viewH * 0.77 + nearShift,
        viewW * 0.77, viewH * 0.84 + nearShift
      );
      ctx.stroke();

      // Névoa baixa entre as montanhas.
      const mist = ctx.createLinearGradient(0, viewH * 0.55, 0, viewH * 0.85);
      mist.addColorStop(0, "rgba(218, 239, 247, 0)");
      mist.addColorStop(0.55, "rgba(218, 239, 247, 0.17)");
      mist.addColorStop(1, "rgba(218, 239, 247, 0)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, viewH * 0.52, viewW, viewH * 0.34);

      // Pequenos flocos distantes atravessando a paisagem.
      ctx.fillStyle = "rgba(240, 250, 255, 0.42)";
      for (let i = 0; i < 24; i++) {
        const x = (i * 83 + timeElapsed * (12 + (i % 4) * 5)) % viewW;
        const y = (i * 47 + Math.sin(timeElapsed * 0.35 + i) * 8) % (viewH * 0.82);
        const r = i % 5 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    } else if (lvl.id >= 4 && lvl.id <= 10) {
      // CENÁRIOS EXCLUSIVOS DAS FASES 4 A 10.
      ctx.save();

      const t = timeElapsed;
      const parallax = (factor, range) =>
        ((-cameraY * factor) % range + range) % range;

      function drawRidge(base, amplitude, shift, color, phase = 0) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, viewH);
        ctx.lineTo(0, base + Math.sin(phase) * amplitude + shift);

        for (let x = 0; x <= viewW + 20; x += viewW / 8) {
          const y = base
            + Math.sin(x * 0.012 + phase) * amplitude
            + Math.sin(x * 0.025 + phase * 0.7) * amplitude * 0.3
            + shift;
          ctx.lineTo(x, y);
        }

        ctx.lineTo(viewW, viewH);
        ctx.closePath();
        ctx.fill();
      }

      function drawCrystal(x, y, size, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = color;
        ctx.shadowBlur = size * 0.55;

        const grad = ctx.createLinearGradient(-size * 0.5, 0, size * 0.5, 0);
        grad.addColorStop(0, "#164e63");
        grad.addColorStop(0.45, color);
        grad.addColorStop(1, "#ecfeff");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.38, -size * 0.25);
        ctx.lineTo(size * 0.27, size * 0.75);
        ctx.lineTo(-size * 0.28, size * 0.75);
        ctx.lineTo(-size * 0.4, -size * 0.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(255,255,255,0.48)";
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(0, size * 0.65);
        ctx.lineTo(-size * 0.28, size * 0.75);
        ctx.lineTo(-size * 0.4, -size * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      function drawCloud(x, y, scale, color, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 24 * scale, 0, Math.PI * 2);
        ctx.arc(x + 24 * scale, y - 10 * scale, 31 * scale, 0, Math.PI * 2);
        ctx.arc(x + 56 * scale, y, 23 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (lvl.id === 4) {
        // FASE 4 — CAVERNAS DE CRISTAL.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#071525");
        bg.addColorStop(0.55, "#102b46");
        bg.addColorStop(1, "#06111f");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        const glow = ctx.createRadialGradient(
          viewW * 0.5, viewH * 0.48, 5,
          viewW * 0.5, viewH * 0.48, viewW * 0.75
        );
        glow.addColorStop(0, "rgba(45,212,191,0.16)");
        glow.addColorStop(1, "rgba(7,21,37,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, viewW, viewH);

        // Silhuetas de rocha nas paredes.
        ctx.fillStyle = "#091827";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(viewW * 0.18, 0);
        ctx.lineTo(viewW * 0.13, viewH * 0.18);
        ctx.lineTo(viewW * 0.21, viewH * 0.34);
        ctx.lineTo(viewW * 0.12, viewH * 0.55);
        ctx.lineTo(viewW * 0.19, viewH * 0.78);
        ctx.lineTo(viewW * 0.10, viewH);
        ctx.lineTo(0, viewH);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(viewW, 0);
        ctx.lineTo(viewW * 0.82, 0);
        ctx.lineTo(viewW * 0.87, viewH * 0.2);
        ctx.lineTo(viewW * 0.79, viewH * 0.39);
        ctx.lineTo(viewW * 0.9, viewH * 0.59);
        ctx.lineTo(viewW * 0.82, viewH * 0.82);
        ctx.lineTo(viewW * 0.91, viewH);
        ctx.lineTo(viewW, viewH);
        ctx.closePath();
        ctx.fill();

        // Cristais nas paredes.
        const crystalShift = parallax(0.16, viewH);
        for (let i = 0; i < 7; i++) {
          const y = (i * viewH * 0.19 + crystalShift) % (viewH + 80) - 40;
          drawCrystal(viewW * (i % 2 ? 0.88 : 0.12), y, 24 + (i % 3) * 9,
            i % 2 ? "#a78bfa" : "#5eead4");
        }

        // Estalactites no teto.
        ctx.fillStyle = "#1e4960";
        for (let i = 0; i < 9; i++) {
          const x = i * viewW / 8;
          const h = 18 + (i % 3) * 17;
          ctx.beginPath();
          ctx.moveTo(x - 12, 0);
          ctx.lineTo(x + 12, 0);
          ctx.lineTo(x, h);
          ctx.closePath();
          ctx.fill();
        }

        // Partículas luminosas suspensas.
        for (let i = 0; i < 22; i++) {
          const x = (i * 71 + Math.sin(t + i) * 12) % viewW;
          const y = (i * 53 - t * (5 + i % 4) + viewH * 3) % viewH;
          ctx.fillStyle = `rgba(153,246,228,${0.25 + 0.35 * Math.sin(t * 2 + i) ** 2})`;
          ctx.beginPath();
          ctx.arc(x, y, i % 4 === 0 ? 2.5 : 1.3, 0, Math.PI * 2);
          ctx.fill();
        }

      } else if (lvl.id === 5) {
        // FASE 5 — GLACIAR.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#b8e8f8");
        bg.addColorStop(0.48, "#4c9fc4");
        bg.addColorStop(1, "#123e62");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        const sun = ctx.createRadialGradient(
          viewW * 0.72, viewH * 0.2, 2,
          viewW * 0.72, viewH * 0.2, viewW * 0.65
        );
        sun.addColorStop(0, "rgba(255,255,255,0.65)");
        sun.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, viewW, viewH);

        drawRidge(viewH * 0.43, 48, parallax(0.06, 150), "#b9e9f7", 1);
        drawRidge(viewH * 0.62, 65, parallax(0.14, 190), "#579fc2", 3);
        drawRidge(viewH * 0.82, 45, parallax(0.25, 230), "#1d6087", 5);

        // Fendas profundas no gelo.
        ctx.strokeStyle = "rgba(10,65,105,0.48)";
        ctx.lineWidth = 5;
        for (let i = 0; i < 5; i++) {
          const x = viewW * (0.12 + i * 0.19);
          const y = viewH * 0.59 + parallax(0.18, 100);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 12, y + 35);
          ctx.lineTo(x + 7, y + 68);
          ctx.lineTo(x - 8, y + 105);
          ctx.stroke();
        }

        // Reflexos verticais no gelo.
        ctx.strokeStyle = "rgba(224,250,255,0.24)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          const x = (i * 97 + 20) % viewW;
          const y = (i * 61 + parallax(0.1, viewH)) % viewH;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 8, y + 35 + (i % 3) * 12);
          ctx.stroke();
        }

      } else if (lvl.id === 6) {
        // FASE 6 — TEMPESTADE ÁRTICA.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#101e35");
        bg.addColorStop(0.55, "#344e69");
        bg.addColorStop(1, "#8ca9bb");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        const stormShift = (t * 13) % (viewW * 1.5);
        drawCloud(viewW * 0.18 - stormShift * 0.3, viewH * 0.2, 1.2, "#263c55", 0.8);
        drawCloud(viewW * 0.72 - stormShift * 0.22, viewH * 0.32, 1.5, "#1c3049", 0.72);
        drawCloud(viewW * 0.42 - stormShift * 0.15, viewH * 0.08, 1, "#405b73", 0.7);

        drawRidge(viewH * 0.55, 65, parallax(0.08, 170), "#718ba0", 2);
        drawRidge(viewH * 0.76, 75, parallax(0.18, 220), "#344e68", 4);
        drawRidge(viewH * 0.91, 40, parallax(0.28, 260), "#20374f", 6);

        // Rajos ocasionais, discretos.
        const flash = Math.max(0, Math.sin(t * 0.65 + 1) - 0.985) * 35;
        if (flash > 0) {
          ctx.fillStyle = `rgba(210,235,255,${flash / 100})`;
          ctx.fillRect(0, 0, viewW, viewH);
          ctx.strokeStyle = "rgba(225,245,255,0.8)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(viewW * 0.72, viewH * 0.18);
          ctx.lineTo(viewW * 0.66, viewH * 0.32);
          ctx.lineTo(viewW * 0.72, viewH * 0.32);
          ctx.lineTo(viewW * 0.62, viewH * 0.49);
          ctx.stroke();
        }

        // Neve inclinada pelo vento.
        ctx.strokeStyle = "rgba(235,248,255,0.48)";
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 35; i++) {
          const x = (i * 53 + t * 65) % viewW;
          const y = (i * 79 + t * 95) % viewH;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 9, y + 4);
          ctx.stroke();
        }

      } else if (lvl.id === 7) {
        // FASE 7 — AURORA BOREAL.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#07162b");
        bg.addColorStop(0.55, "#102e4a");
        bg.addColorStop(1, "#244d68");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        // Faixas ondulantes da aurora.
        for (let band = 0; band < 4; band++) {
          ctx.beginPath();
          for (let x = 0; x <= viewW; x += 12) {
            const y = viewH * (0.2 + band * 0.075)
              + Math.sin(x * 0.012 + t * 0.65 + band) * 23
              + Math.sin(x * 0.025 - t * 0.35) * 9;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = band % 2
            ? "rgba(74,222,128,0.18)"
            : "rgba(45,212,191,0.23)";
          ctx.lineWidth = 18 + band * 5;
          ctx.shadowColor = "#34d399";
          ctx.shadowBlur = 24;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        drawRidge(viewH * 0.62, 55, parallax(0.08, 180), "#294e69", 2);
        drawRidge(viewH * 0.79, 65, parallax(0.18, 220), "#172f4a", 5);
        drawRidge(viewH * 0.94, 35, parallax(0.28, 260), "#0b2038", 7);

        // Estrelas.
        for (let i = 0; i < 42; i++) {
          const x = (i * 79) % viewW;
          const y = (i * 47) % (viewH * 0.58);
          const a = 0.35 + 0.5 * Math.sin(t * 2 + i) ** 2;
          ctx.fillStyle = `rgba(240,250,255,${a})`;
          ctx.beginPath();
          ctx.arc(x, y, i % 6 === 0 ? 2 : 1, 0, Math.PI * 2);
          ctx.fill();
        }

      } else if (lvl.id === 8) {
        // FASE 8 — RUÍNAS CONGELADAS.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#182d48");
        bg.addColorStop(0.5, "#547d99");
        bg.addColorStop(1, "#a7d4e5");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        drawRidge(viewH * 0.52, 42, parallax(0.07, 170), "#a7cbd9", 2);
        drawRidge(viewH * 0.83, 55, parallax(0.16, 220), "#365d79", 4);

        // Templo antigo ao fundo.
        const ruinY = viewH * 0.42 + parallax(0.12, 120) * 0.35;
        ctx.fillStyle = "#304e66";
        ctx.fillRect(viewW * 0.27, ruinY, viewW * 0.46, viewH * 0.34);
        ctx.fillRect(viewW * 0.21, ruinY - 13, viewW * 0.58, 15);

        // Colunas e capitéis.
        for (let i = 0; i < 5; i++) {
          const x = viewW * (0.29 + i * 0.105);
          ctx.fillStyle = i % 2 ? "#6d91a5" : "#829fb0";
          ctx.fillRect(x, ruinY + 8, viewW * 0.035, viewH * 0.32);
          ctx.fillRect(x - 4, ruinY + 5, viewW * 0.035 + 8, 7);
          ctx.fillStyle = "rgba(220,245,255,0.35)";
          ctx.fillRect(x + 4, ruinY + 12, 3, viewH * 0.28);
        }

        // Arco central.
        ctx.strokeStyle = "#b8dce9";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(viewW * 0.5, ruinY + 62, viewW * 0.12, Math.PI, 0);
        ctx.stroke();

        // Gelo cobrindo partes das ruínas.
        ctx.strokeStyle = "rgba(210,244,255,0.72)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(viewW * 0.22, ruinY + 16);
        ctx.lineTo(viewW * 0.26, ruinY + 43);
        ctx.lineTo(viewW * 0.23, ruinY + 65);
        ctx.moveTo(viewW * 0.77, ruinY + 10);
        ctx.lineTo(viewW * 0.73, ruinY + 39);
        ctx.lineTo(viewW * 0.78, ruinY + 58);
        ctx.stroke();

      } else if (lvl.id === 9) {
        // FASE 9 — PICOS CELESTIAIS.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#23466a");
        bg.addColorStop(0.42, "#8abbd3");
        bg.addColorStop(0.72, "#d9eff7");
        bg.addColorStop(1, "#527d9b");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        const light = ctx.createRadialGradient(
          viewW * 0.52, viewH * 0.25, 2,
          viewW * 0.52, viewH * 0.25, viewW * 0.75
        );
        light.addColorStop(0, "rgba(255,255,255,0.5)");
        light.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, viewW, viewH);

        drawRidge(viewH * 0.52, 85, parallax(0.06, 180), "#d7edf5", 1);
        drawRidge(viewH * 0.72, 95, parallax(0.15, 220), "#709bb7", 3);
        drawRidge(viewH * 0.94, 55, parallax(0.27, 270), "#315b7a", 5);

        // Nuvens passando abaixo dos picos.
        drawCloud((viewW * 0.2 + t * 8) % (viewW + 160) - 80, viewH * 0.72, 1.7, "#f2fbff", 0.65);
        drawCloud((viewW * 0.75 - t * 6 + viewW) % (viewW + 180) - 90, viewH * 0.82, 2, "#eaf8ff", 0.55);
        drawCloud(viewW * 0.48, viewH * 0.62 + Math.sin(t) * 8, 1.2, "#ffffff", 0.4);

      } else if (lvl.id === 10) {
        // FASE 10 — CUME CELESTIAL.
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, "#101b3d");
        bg.addColorStop(0.42, "#435f91");
        bg.addColorStop(0.75, "#a6cde0");
        bg.addColorStop(1, "#e4f6ff");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, viewW, viewH);

        // Halo atrás do cume.
        const halo = ctx.createRadialGradient(
          viewW * 0.5, viewH * 0.38, 4,
          viewW * 0.5, viewH * 0.38, viewW * 0.55
        );
        halo.addColorStop(0, "rgba(255,246,200,0.62)");
        halo.addColorStop(0.35, "rgba(147,197,253,0.22)");
        halo.addColorStop(1, "rgba(147,197,253,0)");
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, viewW, viewH);

        // Montanhas monumentais.
        drawRidge(viewH * 0.62, 65, parallax(0.07, 190), "#9dbbd5", 2);

        ctx.fillStyle = "#365b80";
        ctx.beginPath();
        ctx.moveTo(0, viewH);
        ctx.lineTo(0, viewH * 0.85);
        ctx.lineTo(viewW * 0.23, viewH * 0.57);
        ctx.lineTo(viewW * 0.38, viewH * 0.69);
        ctx.lineTo(viewW * 0.52, viewH * 0.25);
        ctx.lineTo(viewW * 0.68, viewH * 0.66);
        ctx.lineTo(viewW * 0.84, viewH * 0.48);
        ctx.lineTo(viewW, viewH * 0.75);
        ctx.lineTo(viewW, viewH);
        ctx.closePath();
        ctx.fill();

        // Neve brilhante no pico central.
        ctx.fillStyle = "#f0fbff";
        ctx.beginPath();
        ctx.moveTo(viewW * 0.52, viewH * 0.25);
        ctx.lineTo(viewW * 0.46, viewH * 0.48);
        ctx.lineTo(viewW * 0.50, viewH * 0.44);
        ctx.lineTo(viewW * 0.54, viewH * 0.48);
        ctx.lineTo(viewW * 0.59, viewH * 0.53);
        ctx.closePath();
        ctx.fill();

        // Raios de luz suaves.
        ctx.save();
        ctx.translate(viewW * 0.5, viewH * 0.36);
        ctx.rotate(Math.sin(t * 0.2) * 0.04);
        ctx.fillStyle = "rgba(255,245,210,0.07)";
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(i * 35 - 18, viewH * 0.8);
          ctx.lineTo(i * 35 + 18, viewH * 0.8);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Estrelas e partículas do cume.
        for (let i = 0; i < 28; i++) {
          const x = (i * 83 + Math.sin(t + i) * 10) % viewW;
          const y = (i * 59 + t * (2 + i % 3)) % (viewH * 0.55);
          ctx.fillStyle = `rgba(255,255,230,${0.3 + 0.5 * Math.sin(t + i) ** 2})`;
          ctx.beginPath();
          ctx.arc(x, y, i % 5 === 0 ? 2 : 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    } else {
      // Cenário genérico de segurança para níveis não mapeados.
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

      if (lvl.id === 3) {
        const windDir = windWarningActive
          ? windNextDir
          : Math.sign(currentWindVx);

        const windStrength = windWarningActive
          ? 0.22
          : Math.min(1, Math.abs(currentWindVx) / 70);

        const drift = windDir * windStrength * 9;
        const fall = 3 + windStrength * 2;

        ctx.beginPath();
        ctx.moveTo(s.x - drift, s.y - fall);
        ctx.lineTo(s.x, s.y);
        ctx.lineWidth = Math.max(1, s.r * 0.8);
        ctx.lineCap = "round";
        ctx.strokeStyle = pal.snow;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

     ctx.save();
    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * 10 : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * 10 : 0;
    ctx.translate(shakeX, -cameraY + shakeY);

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.y < cameraY - 90 || p.y > cameraY + viewH + 110) continue;
      if (p.temporary && !p.tempActive) continue;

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
        if (p.temporary && p.tempTimer < 1.2 &&
            Math.floor(timeElapsed * 10) % 2 === 0) continue;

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

        if (p.spike) {
          ctx.save();
          ctx.translate(p.x + p.spike.offsetX, py);

          const spikeColors = ["#fb923c", "#c084fc", "#f472b6"];

          for (let j = 0; j < 3; j++) {
            const sx = (j - 1) * 10;
            ctx.beginPath();
            ctx.moveTo(sx - 6, 3);
            ctx.lineTo(sx, -14);
            ctx.lineTo(sx + 6, 3);
            ctx.closePath();
            ctx.fillStyle = spikeColors[j];
            ctx.fill();
            ctx.strokeStyle = "#581c87";
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          ctx.restore();
        }
      }
    }

    // Aves voando pelo cenário.
    for (let i = 0; i < birds.length; i++) {
      const bird = birds[i];

      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.scale(bird.direction, 1);

      // Corpo
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cabeça
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.arc(9, -5, 6, 0, Math.PI * 2);
      ctx.fill();

      // Barriga
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.ellipse(1, 3, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Asa animada
      ctx.save();
      ctx.translate(-2, -3);
      ctx.rotate(Math.sin(bird.wingPhase) * 0.65);
      ctx.fillStyle = "#64748b";
      ctx.beginPath();
      ctx.ellipse(-2, -5, 9, 4, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bico
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.moveTo(14, -5);
      ctx.lineTo(21, -3);
      ctx.lineTo(14, -1);
      ctx.closePath();
      ctx.fill();

      // Olho
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(11, -6, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Gêiseres das Cavernas de Cristal
  if (lvl.id === 4) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p.geyser || p.y < cameraY - 150 || p.y > cameraY + viewH + 100) continue;

      const gx = p.x + p.width / 2;
      const gy = p.y;
      const active = p.geyser.state === "erupting";
      const charging = p.geyser.state === "charging";
      const pulse = 0.65 + Math.sin(timeElapsed * 8 + i) * 0.2;

      ctx.save();
      ctx.globalAlpha = active ? 0.95 : charging ? pulse : 0.3;
      ctx.fillStyle = "#5eead4";
      ctx.shadowColor = "#5eead4";
      ctx.shadowBlur = active ? 22 : charging ? 12 : 3;

      ctx.beginPath();
      ctx.ellipse(gx, gy + 2, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (active) {
        const height = 65 + Math.sin(timeElapsed * 18 + i) * 10;
        ctx.globalAlpha = 0.8;
        ctx.fillRect(gx - 7, gy - height, 14, height);

        for (let j = 0; j < 4; j++) {
          const offset = Math.sin(timeElapsed * 12 + j * 2 + i) * 9;
          ctx.beginPath();
          ctx.arc(gx + offset, gy - 12 - j * 16, 3 + j * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (charging) {
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(gx, gy, 16 + pulse * 5, Math.PI, Math.PI * 2);
        ctx.strokeStyle = "#99f6e4";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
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

    const artifactIcons = {
      hammer: "🔨",
      helmet: "🪖",
      balloon: "🎈",
      glue: "🧴"
    };

    for (let i = 0; i < artifactPickups.length; i++) {
      const item = artifactPickups[i];
      if (item.y < cameraY - 60 || item.y > cameraY + viewH + 60) continue;

      ctx.save();
      ctx.translate(item.x, item.y + Math.sin(item.bob) * 5);
      ctx.shadowColor = "#fde68a";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(artifactIcons[item.type], 0, 1);
      ctx.restore();
    }

    for (let i = 0; i < comboDiamonds.length; i++) {
      const d = comboDiamonds[i];
      if (d.collected || d.y < cameraY - 60 || d.y > cameraY + viewH + 60) continue;

      ctx.save();
      ctx.translate(d.x, d.y + Math.sin(d.bob) * 6);
      ctx.rotate(Math.sin(d.bob * 0.7) * 0.12);
      ctx.shadowColor = "#67e8f9";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#22d3ee";
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ecfeff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < extraLifePickups.length; i++) {
      const h = extraLifePickups[i];
      if (h.collected || h.missed || !h.active) continue;

      ctx.save();
      ctx.translate(h.x, h.y + Math.sin(h.bob) * 5);
      ctx.scale(1.15, 1.15);
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-4, 5, -12, 0, -10, -6);
      ctx.bezierCurveTo(-8, -12, -1, -11, 0, -5);
      ctx.bezierCurveTo(1, -11, 8, -12, 10, -6);
      ctx.bezierCurveTo(12, 0, 4, 5, 0, 9);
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

    // Cortina vermelha do abismo: mantida apenas nas fases 5 a 9.
    if (lvl.id >= 5 && lvl.id <= 9) {
      const abyssGrad = ctx.createLinearGradient(0, abyssWorldY - 45, 0, abyssWorldY + 25);
      abyssGrad.addColorStop(0, "rgba(251, 113, 133, 0)");
      abyssGrad.addColorStop(1, "rgba(225, 29, 72, 0.45)");
      ctx.fillStyle = abyssGrad;
      ctx.fillRect(0, abyssWorldY - 45, viewW, 70);
    }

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
    } else if (saveData.musicEnabled && gameState !== "cinematic") {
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
      if (gameState === "playing" && ridingBird) {
        e.preventDefault();
        ridingBird = null;
        penguin.vy = LEVELS[currentLevelIdx].jumpImpulse;
        SoundEngine.playJump();
      } else if (gameState !== "playing" && gameState !== "paused") {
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
      if (ridingBird) {
        ridingBird = null;
        penguin.vy = LEVELS[currentLevelIdx].jumpImpulse;
        SoundEngine.playJump();
      }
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
    if (btnReward.disabled || !["gameover_lives", "gameover_fall"].includes(gameState)) return;
    btnReward.disabled = true;
    AdBridge.showRewardedContinue((rewarded) => {
      btnReward.disabled = false;
      if (rewarded) {
        rescueFromFall();
        gameState = "playing";
        setGameoverVideo(false);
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

  btnHomeGameover.addEventListener("click", () => {
    SoundEngine.unlock();
    openOverlay("title");
  });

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
  startProfileScreen();
  renderFrame();
  requestAnimationFrame(mainLoop);
})();



/* =========================================================
   CENÁRIO CANVAS DA TELA DE CARREGAMENTO
   Independente do Canvas principal do jogo.
   ========================================================= */
(() => {
  function initProfileScene() {
    const canvas = document.getElementById("profile-scene-canvas");
    const screen = document.getElementById("profile-screen");

    if (!canvas || !screen || canvas.dataset.initialized === "true") return;
    canvas.dataset.initialized = "true";

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 390;
    const H = 844;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let lastTime = 0;
    let snow = [];

    const rand = (min, max) => min + Math.random() * (max - min);

    function resize() {
      const rect = screen.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      snow = Array.from({ length: 65 }, () => ({
        x: rand(0, W),
        y: rand(0, H),
        r: rand(0.7, 2.1),
        speed: rand(12, 35),
        drift: rand(-8, 8),
        alpha: rand(0.35, 0.85)
      }));
    }

    function roundedPath(x, y, w, h, r) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    }

    function mountain(points, color) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    function cloud(x, y, scale, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(0, 8, 38, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(-17, 2, 17, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(3, -4, 21, 17, 0, 0, Math.PI * 2);
      ctx.ellipse(22, 4, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function pine(x, y, scale, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      ctx.fillStyle = "#735e56";
      ctx.fillRect(-3, -5, 6, 20);

      ctx.fillStyle = color;
      for (let i = 0; i < 3; i++) {
        const top = -75 + i * 23;
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.quadraticCurveTo(-13, top + 18, -25, top + 36);
        ctx.lineTo(25, top + 36);
        ctx.quadraticCurveTo(13, top + 18, 0, top);
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(255,255,255,.75)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-8, -48);
      ctx.quadraticCurveTo(0, -53, 9, -48);
      ctx.moveTo(-14, -25);
      ctx.quadraticCurveTo(0, -30, 14, -25);
      ctx.stroke();

      ctx.restore();
    }

    function penguin(time) {
      const bob = Math.sin(time * 0.0018) * 3;
      const scarfWave = Math.sin(time * 0.003) * 5;

      ctx.save();
      ctx.translate(265, 610 + bob);
      ctx.scale(0.92, 0.92);

      // Sombra no gelo
      ctx.fillStyle = "rgba(34,87,117,.18)";
      ctx.beginPath();
      ctx.ellipse(0, 105, 64, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Corpo e asas
      ctx.fillStyle = "#102746";
      ctx.beginPath();
      ctx.moveTo(-48, -18);
      ctx.bezierCurveTo(-62, -72, -37, -119, 0, -121);
      ctx.bezierCurveTo(43, -123, 59, -75, 48, -18);
      ctx.lineTo(43, 77);
      ctx.quadraticCurveTo(0, 104, -43, 77);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#1d3b5d";
      ctx.beginPath();
      ctx.moveTo(-44, -30);
      ctx.quadraticCurveTo(-75, 3, -48, 63);
      ctx.quadraticCurveTo(-30, 72, -29, 37);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(44, -30);
      ctx.quadraticCurveTo(75, 3, 48, 63);
      ctx.quadraticCurveTo(30, 72, 29, 37);
      ctx.closePath();
      ctx.fill();

      // Barriga branca
      ctx.fillStyle = "#f4fbff";
      ctx.beginPath();
      ctx.moveTo(-30, -27);
      ctx.bezierCurveTo(-29, -68, -15, -83, 0, -83);
      ctx.bezierCurveTo(22, -83, 33, -57, 32, -25);
      ctx.lineTo(27, 69);
      ctx.quadraticCurveTo(0, 88, -27, 69);
      ctx.closePath();
      ctx.fill();

      // Cabeça
      ctx.fillStyle = "#102746";
      ctx.beginPath();
      ctx.ellipse(0, -83, 43, 39, 0, 0, Math.PI * 2);
      ctx.fill();

      // Olhos
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(-15, -84, 10, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(15, -84, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#102039";
      ctx.beginPath();
      ctx.arc(-13, -82, 4.5, 0, Math.PI * 2);
      ctx.arc(17, -82, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-14, -84, 1.7, 0, Math.PI * 2);
      ctx.arc(16, -84, 1.7, 0, Math.PI * 2);
      ctx.fill();

      // Bico
      ctx.fillStyle = "#ff9c35";
      ctx.beginPath();
      ctx.moveTo(-10, -65);
      ctx.quadraticCurveTo(0, -73, 11, -65);
      ctx.lineTo(0, -52);
      ctx.closePath();
      ctx.fill();

      // Cachecol rosa
      ctx.fillStyle = "#ed83ad";
      ctx.beginPath();
      ctx.moveTo(-39, -48);
      ctx.quadraticCurveTo(0, -33, 39, -50);
      ctx.lineTo(37, -36);
      ctx.quadraticCurveTo(0, -20, -39, -35);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(31, -39);
      ctx.rotate(0.18 + scarfWave * 0.008);
      ctx.fillStyle = "#e86d9d";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(20, 10, 16, 35);
      ctx.lineTo(8, 57);
      ctx.quadraticCurveTo(0, 62, -2, 49);
      ctx.lineTo(4, 24);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Pés
      ctx.fillStyle = "#ff9635";
      ctx.beginPath();
      ctx.ellipse(-25, 83, 25, 9, -0.12, 0, Math.PI * 2);
      ctx.ellipse(25, 83, 25, 9, 0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#ffc16c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-37, 82);
      ctx.lineTo(-17, 85);
      ctx.moveTo(17, 85);
      ctx.lineTo(37, 82);
      ctx.stroke();

      ctx.restore();
    }

    function draw(time) {
      const delta = Math.min(0.04, (time - lastTime) / 1000 || 0);
      lastTime = time;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const scale = Math.max(width / W, height / H);
      const offsetX = (width - W * scale) / 2;
      const offsetY = (height - H * scale) / 2;

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // Céu
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#72c9f2");
      sky.addColorStop(0.52, "#c5edfa");
      sky.addColorStop(1, "#f4fcff");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Luz solar
      const sun = ctx.createRadialGradient(310, 130, 5, 310, 130, 100);
      sun.addColorStop(0, "rgba(255,250,220,.85)");
      sun.addColorStop(1, "rgba(255,250,220,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(205, 25, 185, 210);

      ctx.fillStyle = "rgba(255,247,215,.8)";
      ctx.beginPath();
      ctx.arc(310, 125, 31, 0, Math.PI * 2);
      ctx.fill();

      // Nuvens em movimento lento
      const cloudX = (time * 0.008) % 470;
      cloud(cloudX - 30, 150, 0.9, 0.8);
      cloud(250 - cloudX * 0.35, 235, 0.7, 0.55);
      cloud(70 + cloudX * 0.3, 95, 0.55, 0.5);

      // Montanhas distantes
      mountain([
        [0,470],[42,370],[75,405],[142,260],[207,365],
        [266,292],[330,390],[365,342],[390,390],[390,650],[0,650]
      ], "#9bcfe5");

      mountain([
        [142,260],[124,300],[144,286],[159,314],[176,287],
        [207,365],[181,340],[162,350]
      ], "#f8fdff");

      mountain([
        [266,292],[244,332],[265,318],[284,343],[301,321],
        [330,390],[302,368],[283,376]
      ], "#f8fdff");

      // Montanhas intermediárias
      mountain([
        [0,525],[47,420],[92,477],[145,360],[195,455],
        [248,390],[304,472],[351,402],[390,465],[390,720],[0,720]
      ], "#69add0");

      mountain([
        [145,360],[123,410],[145,394],[161,421],[177,397],
        [195,455],[169,435],[150,443]
      ], "#f7fdff");

      mountain([
        [351,402],[330,440],[350,426],[366,448],[379,429],
        [390,465],[373,449],[358,456]
      ], "#ffffff");

      // Encostas cobertas de neve
      mountain([
        [0,565],[52,530],[108,555],[160,515],[220,565],
        [280,520],[335,548],[390,520],[390,760],[0,760]
      ], "#e5f7fc");

      // Pinheiros
      pine(34, 594, 0.8, "#347d9c");
      pine(78, 590, 0.62, "#438ba8");
      pine(355, 580, 0.85, "#347d9c");
      pine(316, 593, 0.6, "#438ba8");

      // Gelo em primeiro plano
      const ice = ctx.createLinearGradient(0, 650, 0, H);
      ice.addColorStop(0, "#d7f2fb");
      ice.addColorStop(1, "#8fd0e9");
      ctx.fillStyle = ice;
      ctx.beginPath();
      ctx.moveTo(0, 660);
      ctx.quadraticCurveTo(75, 625, 145, 666);
      ctx.quadraticCurveTo(220, 704, 290, 650);
      ctx.quadraticCurveTo(345, 620, 390, 650);
      ctx.lineTo(390, 844);
      ctx.lineTo(0, 844);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,.65)";
      ctx.beginPath();
      ctx.moveTo(0, 718);
      ctx.quadraticCurveTo(85, 680, 160, 720);
      ctx.quadraticCurveTo(250, 755, 390, 690);
      ctx.lineTo(390, 844);
      ctx.lineTo(0, 844);
      ctx.closePath();
      ctx.fill();

      // Fendas e reflexos no gelo
      ctx.strokeStyle = "rgba(74,164,202,.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(15, 754);
      ctx.lineTo(67, 744);
      ctx.lineTo(91, 750);
      ctx.moveTo(280, 735);
      ctx.lineTo(326, 723);
      ctx.lineTo(371, 731);
      ctx.stroke();

      // Pinguim protagonista
      if (window.drawPenguinForProfile) {
        window.drawPenguinForProfile(ctx, 265, 730, 3.0);
      }

      // Neve animada
      for (const flake of snow) {
        flake.y += flake.speed * delta;
        flake.x += (flake.drift + Math.sin(time * 0.001 + flake.y) * 5) * delta;

        if (flake.y > H + 5) {
          flake.y = -5;
          flake.x = rand(0, W);
        }
        if (flake.x < -5) flake.x = W + 5;
        if (flake.x > W + 5) flake.x = -5;

        ctx.globalAlpha = flake.alpha;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(draw);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initProfileScene, { once: true });
  } else {
    initProfileScene();
  }
})();
