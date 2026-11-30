// =============================================================================
// Sound — sons générés en Web Audio (aucun fichier)
// -----------------------------------------------------------------------------
// Le navigateur n'autorise le son qu'après un geste de l'utilisateur : unlock()
// est appelé au premier clic ou à la première touche (sketch.js). Avant, ou si
// Web Audio est absent, toutes les méthodes ne font rien (le jeu marche sans).
//   cry()     « Hé-ho ! » : deux notes glissées (dent de scie filtrée)
//   lost()    blatèrement d'un chameau qui se perd (grave, avec vibrato)
//   raider()  galop sourd (bruit filtré) : un pillard passe en chasse
//   stolen()  deux notes qui tombent, dissonantes : un chameau est volé
//   victory() arpège majeur ; defeat() descente mineure
//   vent      bruit filtré en continu, dont le filtre et le volume ondulent lentement
// Touche M : coupe / rétablit le son (mémorisé dans localStorage, protégé).
// =============================================================================

class Sound {
  static STORAGE_KEY = 'duneCaravan.muted.v1';
  static VOLUME = 0.7;

  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;   // tampon de bruit blanc (2 s), partagé
    this.muted = false;
    try {
      this.muted = localStorage.getItem(Sound.STORAGE_KEY) === '1';
    } catch (e) {
      // Stockage indisponible : son actif par défaut
    }
  }

  // Création du contexte audio au premier geste, puis reprise s'il est suspendu
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : Sound.VOLUME;
        this.master.connect(this.ctx.destination);
        const n = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this._startWind();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) {
      this.ctx = null;
    }
  }

  get ready() {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(Sound.STORAGE_KEY, this.muted ? '1' : '0');
    } catch (e) {
      // Pas de mémorisation : tant pis
    }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : Sound.VOLUME, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  // ---------------------------------------------------------------------------
  // Briques : note (oscillateur filtré + enveloppe) et bruit filtré
  // ---------------------------------------------------------------------------

  // Note de type `type`, de f0 à f1 Hz, à t (s, temps audio), durée dur, volume g
  _tone(type, f0, f1, t, dur, g, cutoff = 4000, vibrato = 0) {
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (vibrato > 0) {
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 7;
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(g, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter).connect(env).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Bruit filtré bref (coup sourd, souffle)
  _burst(t, dur, g, freq, type = 'lowpass') {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const env = c.createGain();
    env.gain.setValueAtTime(g, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  // Vent : bruit en boucle → passe-bande dont la fréquence et le volume ondulent
  _startWind() {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 450;
    band.Q.value = 0.8;
    const gain = c.createGain();
    gain.gain.value = 0.05;
    // Ondulations lentes (LFO) : sifflement qui monte et descend, rafales
    const lfo1 = c.createOscillator();
    const d1 = c.createGain();
    lfo1.frequency.value = 0.11;
    d1.gain.value = 220;
    lfo1.connect(d1).connect(band.frequency);
    const lfo2 = c.createOscillator();
    const d2 = c.createGain();
    lfo2.frequency.value = 0.07;
    d2.gain.value = 0.03;
    lfo2.connect(d2).connect(gain.gain);
    src.connect(band).connect(gain).connect(this.master);
    src.start();
    lfo1.start();
    lfo2.start();
  }

  // ---------------------------------------------------------------------------
  // Sons du jeu
  // ---------------------------------------------------------------------------

  cry() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone('sawtooth', 290, 400, t, 0.24, 0.22, 1500);
    this._tone('triangle', 580, 800, t, 0.24, 0.08);
    this._tone('sawtooth', 430, 290, t + 0.27, 0.4, 0.22, 1500);
    this._tone('triangle', 860, 580, t + 0.27, 0.4, 0.08);
  }

  lost() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone('sawtooth', 150, 92, t, 0.75, 0.2, 520, 9);
    this._burst(t, 0.5, 0.06, 900, 'bandpass');
  }

  raider() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    // Galop : coups sourds par trois (ta-ga-dam)
    const beats = [0, 0.1, 0.2, 0.45, 0.55, 0.65, 0.9, 1.0, 1.1];
    for (const b of beats) this._burst(t + b, 0.09, 0.5, 170);
    this._tone('square', 110, 98, t, 0.9, 0.05, 400);
  }

  stolen() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone('sawtooth', 392, 196, t, 0.7, 0.16, 1200);
    this._tone('sawtooth', 415, 207, t, 0.7, 0.12, 1200);
    this._burst(t, 0.3, 0.3, 200);
  }

  victory() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this._tone('triangle', f, f, t + i * 0.13, i === 3 ? 0.9 : 0.2, 0.25));
    this._tone('sine', 262, 262, t + 0.39, 0.9, 0.15);
  }

  defeat() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const notes = [392, 311, 262, 196];
    notes.forEach((f, i) => this._tone('triangle', f, f * 0.98, t + i * 0.28, i === 3 ? 1.0 : 0.3, 0.22, 1800));
  }
}
