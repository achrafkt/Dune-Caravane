// =============================================================================
// Ui — panneau de réglages (sliders p5)
// -----------------------------------------------------------------------------
// Chaque slider écrit directement dans l'objet `params` partagé avec le jeu,
// uniquement quand on le bouge (pas de lecture à chaque frame).
// Le panneau se masque avec la touche H (il ne sera pas visible en jeu).
// =============================================================================

class Ui {
  static DEFINITIONS = [
    { key: 'followDist',    label: 'Distance de suivi',     min: 45,   max: 120, step: 1 },
    { key: 'wArrive',       label: 'Poids arrive',          min: 0,    max: 3,   step: 0.1 },
    { key: 'wSep',          label: 'Poids separate',        min: 0,    max: 4,   step: 0.1 },
    { key: 'wAvoid',        label: 'Poids évitement',       min: 0,    max: 6,   step: 0.1 },
    { key: 'avoidLookAhead', label: 'Anticipation évitement', min: 10, max: 150, step: 1 },
    { key: 'camelMaxSpeed', label: 'maxSpeed chameaux',     min: 0.5,  max: 8,   step: 0.1 },
    { key: 'camelMaxForce', label: 'maxForce chameaux',     min: 0.01, max: 1,   step: 0.01 },
    { key: 'breakDist',     label: 'Distance de rupture',   min: 50,   max: 300, step: 1 },
    { key: 'guideSpeedRatio', label: 'Vitesse guide / chameaux', min: 0.6, max: 1.5, step: 0.01 },
    { key: 'assistGuide',   label: 'Assistance du guide',   min: 0,    max: 1,   step: 0.05 },
  ];

  constructor(params, defaults) {
    this.params = params;
    this.defaults = defaults;
    this.overrides = {};
    this.panel = select('#panel');
    this.container = select('#sliders');
    this.sliders = [];

    for (const def of Ui.DEFINITIONS) this._addSlider(def);

    const button = createButton('Valeurs par défaut');
    button.parent(this.container);
    button.mousePressed(() => this.resetDefaults());
  }

  _addSlider(def) {
    const decimals = Math.max(0, -Math.floor(Math.log10(def.step)));
    const row = createDiv().addClass('row').parent(this.container);
    const label = createElement('label').parent(row);
    createSpan(def.label).parent(label);
    const value = createSpan('').addClass('value').parent(label);
    const slider = createSlider(def.min, def.max, this.params[def.key], def.step).parent(row);

    const refresh = () => {
      this.params[def.key] = Number(slider.value());
      value.html(this.params[def.key].toFixed(decimals));
    };
    slider.input(refresh);
    refresh();
    this.sliders.push({ def, slider, refresh });
  }

  // `overrides` : valeurs imposées par le niveau en cours (ex. breakDist),
  // prioritaires sur les valeurs par défaut quand on clique « Valeurs par défaut »
  resetDefaults() {
    for (const s of this.sliders) {
      const k = s.def.key;
      s.slider.value(k in this.overrides ? this.overrides[k] : this.defaults[k]);
      s.refresh();
    }
  }

  // Le jeu impose une valeur (début de niveau) : slider et params mis à jour
  setValue(key, value) {
    const s = this.sliders.find((x) => x.def.key === key);
    if (!s) { this.params[key] = value; return; }
    s.slider.value(value);
    s.refresh();
  }

  get visible() {
    return !this.panel.elt.classList.contains('hidden');
  }

  toggle() {
    this.panel.elt.classList.toggle('hidden');
  }
}
