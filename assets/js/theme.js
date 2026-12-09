/* Personal Info Editor — appearance.
   Presets, custom colours and a small amount of colour arithmetic. Every value
   is written to CSS custom properties on <html>, so the whole interface follows.
   Exported documents deliberately keep their own black-on-white palette. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var theme = (PIE.theme = {});
  var KEY = 'pie-appearance-v1';
  var OLD_KEY = 'pie-theme';

  var PRESETS = {
    paper: { name: 'Paper', background: '#efeade', sheet: '#fbf9f3', ink: '#1b1e1a', accent: '#0d4f45' },
    sepia: { name: 'Sepia', background: '#e6dbc3', sheet: '#f8f1df', ink: '#2a2318', accent: '#7a471e' },
    night: { name: 'Night', background: '#101310', sheet: '#1a1e18', ink: '#eae6da', accent: '#83c7b6' },
    slate: { name: 'Slate', background: '#14181b', sheet: '#1c2226', ink: '#e4e9ea', accent: '#7fb6cc' }
  };

  var DEFAULTS = {
    preset: 'paper',
    headings: 'serif',
    background: PRESETS.paper.background,
    sheet: PRESETS.paper.sheet,
    ink: PRESETS.paper.ink,
    accent: PRESETS.paper.accent
  };

  var state = null;
  var els = {};
  var ready = false;

  /* ------------------------------------------------------------- colour */

  var HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

  function normalizeHex(value) {
    var match = HEX_RE.exec(String(value == null ? '' : value).trim());
    if (!match) return null;
    var raw = match[1];
    if (raw.length === 3) raw = raw.split('').map(function (c) { return c + c; }).join('');
    return '#' + raw.toLowerCase();
  }

  function channels(hex) {
    var value = normalizeHex(hex) || '#000000';
    return [
      parseInt(value.slice(1, 3), 16),
      parseInt(value.slice(3, 5), 16),
      parseInt(value.slice(5, 7), 16)
    ];
  }

  function channelHex(value) {
    return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  }

  function mix(a, b, ratio) {
    var ca = channels(a);
    var cb = channels(b);
    var t = Math.max(0, Math.min(1, ratio));
    return '#' +
      channelHex(ca[0] + (cb[0] - ca[0]) * t) +
      channelHex(ca[1] + (cb[1] - ca[1]) * t) +
      channelHex(ca[2] + (cb[2] - ca[2]) * t);
  }

  function rgba(hex, alpha) {
    var c = channels(hex);
    return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + Math.max(0, Math.min(1, alpha)) + ')';
  }

  function luminance(hex) {
    var c = channels(hex).map(function (value) {
      var channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function contrastRatio(a, b) {
    var la = luminance(a);
    var lb = luminance(b);
    var high = Math.max(la, lb);
    var low = Math.min(la, lb);
    return (high + 0.05) / (low + 0.05);
  }

  function contrastOn(background) {
    return luminance(background) > 0.34 ? '#101812' : '#f7f4ea';
  }

  function readableOn(background) {
    return contrastRatio('#141713', background) >= contrastRatio('#f7f4ea', background) ? '#141713' : '#f7f4ea';
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function matchesPreset(candidate, preset) {
    return ['background', 'sheet', 'ink', 'accent'].every(function (key) {
      return candidate[key] === preset[key];
    });
  }

  function presetFor(candidate) {
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      if (matchesPreset(candidate, PRESETS[keys[i]])) return keys[i];
    }
    return 'custom';
  }

  function sanitize(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var named = PRESETS[source.preset];
    var base = clone(DEFAULTS);
    if (named) {
      base.background = named.background;
      base.sheet = named.sheet;
      base.ink = named.ink;
      base.accent = named.accent;
    }

    ['background', 'sheet', 'ink', 'accent'].forEach(function (key) {
      var value = normalizeHex(source[key]);
      if (value) base[key] = value;
    });
    if (source.headings === 'sans' || source.headings === 'serif') base.headings = source.headings;
    base.preset = presetFor(base);
    return base;
  }

  /* ------------------------------------------------------------- tokens */

  function tokensFor(appearance) {
    var background = normalizeHex(appearance.background) || DEFAULTS.background;
    var sheet = normalizeHex(appearance.sheet) || DEFAULTS.sheet;
    var ink = normalizeHex(appearance.ink) || DEFAULTS.ink;
    var accent = normalizeHex(appearance.accent) || DEFAULTS.accent;
    var light = luminance(sheet) > 0.45;

    var rules = light ? [0.17, 0.27] : [0.22, 0.3];
    var tokens = {
      '--paper': background,
      '--sheet': sheet,
      '--sheet-2': mix(sheet, ink, light ? 0.04 : 0.055),
      '--ink': ink,
      '--ink-2': mix(ink, sheet, 0.16),
      '--muted': mix(ink, sheet, light ? 0.38 : 0.34),
      '--faint': mix(ink, sheet, light ? 0.55 : 0.49),
      '--rule': mix(sheet, ink, rules[0]),
      '--rule-2': mix(sheet, ink, rules[1]),
      '--accent': accent,
      '--accent-2': mix(accent, light ? '#000000' : '#ffffff', 0.16),
      '--accent-soft': mix(sheet, accent, light ? 0.12 : 0.17),
      '--accent-line': mix(sheet, accent, light ? 0.36 : 0.42),
      '--on-accent': contrastOn(accent),
      '--danger': light ? '#8a2f2a' : '#e29890',
      '--danger-soft': mix(sheet, light ? '#8a2f2a' : '#e29890', light ? 0.1 : 0.16),
      '--focus-row': light ? mix(sheet, '#ffffff', 0.55) : mix(sheet, '#ffffff', 0.05),
      '--hover': rgba(ink, light ? 0.04 : 0.06),
      '--shadow': '0 22px 60px -28px ' + rgba(light ? ink : '#000000', light ? 0.45 : 0.7) +
        ', 0 2px 6px ' + rgba(light ? ink : '#000000', light ? 0.06 : 0.3),
      '--serif': appearance.headings === 'sans' ? 'var(--sans)' : null
    };
    return tokens;
  }

  /* ------------------------------------------------------------- apply */

  function apply() {
    var root = document.documentElement;
    var tokens = tokensFor(state);
    Object.keys(tokens).forEach(function (name) {
      if (tokens[name] == null) root.style.removeProperty(name);
      else root.style.setProperty(name, tokens[name]);
    });
    var light = luminance(state.sheet) > 0.45;
    root.setAttribute('data-theme', light ? 'light' : 'dark');
    root.style.colorScheme = light ? 'light' : 'dark';
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      /* A blocked store only costs the preference, never the record. */
    }
  }

  function setColor(key, value, options) {
    var normalized = normalizeHex(value);
    if (!normalized) return;
    state[key] = normalized;
    state.preset = presetFor(state);
    apply();
    persist();
    syncUI(options && options.skipHex ? options.skipHex : null);
  }

  /* ------------------------------------------------------------- interface */

  var FIELDS = [
    { id: 'bg', key: 'background' },
    { id: 'sheet', key: 'sheet' },
    { id: 'ink', key: 'ink' },
    { id: 'accent', key: 'accent' }
  ];

  function renderPresets() {
    els.presets.innerHTML = Object.keys(PRESETS).map(function (key) {
      var preset = PRESETS[key];
      return '<button class="theme-preset" type="button" data-preset="' + key + '" aria-pressed="false">' +
        '<span class="theme-preset-swatch" style="--sw-bg:' + preset.background + ';--sw-sheet:' + preset.sheet +
          ';--sw-ink:' + preset.ink + ';--sw-accent:' + preset.accent + '">' +
          '<i></i><b></b><em></em>' +
        '</span>' +
        '<span class="theme-preset-name">' + preset.name + '</span>' +
      '</button>';
    }).join('');
  }

  function syncField(id) {
    var field = FIELDS.filter(function (item) { return item.id === id; })[0];
    if (!field) return;
    var color = document.getElementById('theme-' + field.id);
    var hex = document.getElementById('theme-' + field.id + '-hex');
    if (color) color.value = state[field.key];
    if (hex) hex.value = state[field.key].toUpperCase();
  }

  function syncUI(skipHex) {
    if (!ready) return;
    FIELDS.forEach(function (field) {
      if (skipHex !== field.id) syncField(field.id);
    });
    Array.prototype.forEach.call(els.headings.querySelectorAll('[data-headings]'), function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-headings') === state.headings ? 'true' : 'false');
    });
    Array.prototype.forEach.call(els.presets.querySelectorAll('[data-preset]'), function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-preset') === state.preset ? 'true' : 'false');
    });

    var ratio = contrastRatio(state.ink, state.sheet);
    els.contrast.setAttribute('data-level', ratio >= 4.5 ? 'ok' : 'warn');
    els.contrast.textContent = 'Text contrast ' + ratio.toFixed(1) + ':1 — ' +
      (ratio >= 4.5 ? 'readable.' : 'too low. Pick a darker or lighter text colour.');
    els.fix.hidden = ratio >= 4.5;
  }

  function applyPreset(key) {
    var preset = PRESETS[key];
    if (!preset) return;
    state.background = preset.background;
    state.sheet = preset.sheet;
    state.ink = preset.ink;
    state.accent = preset.accent;
    state.preset = key;
    apply();
    persist();
    syncUI();
  }

  function setHeadings(value) {
    if (value !== 'sans' && value !== 'serif') return;
    state.headings = value;
    apply();
    persist();
    syncUI();
  }

  function reset() {
    state = clone(DEFAULTS);
    apply();
    persist();
    syncUI();
    if (PIE.ui) PIE.ui.toast('Appearance reset to Paper');
  }

  function fixContrast() {
    state.ink = readableOn(state.sheet);
    state.preset = presetFor(state);
    apply();
    persist();
    syncUI();
  }

  function open() {
    syncUI();
    if (PIE.ui) PIE.ui.openModal('modal-appearance');
  }

  function load() {
    var raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (err) {
      raw = null;
    }
    if (!raw) {
      try {
        if (localStorage.getItem(OLD_KEY) === 'dark') raw = { preset: 'night' };
      } catch (err) { /* ignore */ }
    }
    state = sanitize(raw);
  }

  /* ------------------------------------------------------------- public */

  theme.presets = PRESETS;
  theme.getAppearance = function () { return clone(state); };
  theme.setAppearance = function (next) {
    state = sanitize(next);
    apply();
    persist();
    if (ready) syncUI();
  };
  theme.reset = reset;
  theme.open = open;

  theme.init = function () {
    if (ready) return;
    load();
    apply();

    els.presets = document.getElementById('theme-presets');
    els.headings = document.getElementById('theme-headings');
    els.contrast = document.getElementById('theme-contrast');
    els.fix = document.getElementById('theme-fix');

    renderPresets();

    els.presets.addEventListener('click', function (event) {
      var button = event.target.closest('[data-preset]');
      if (button) applyPreset(button.getAttribute('data-preset'));
    });
    els.headings.addEventListener('click', function (event) {
      var button = event.target.closest('[data-headings]');
      if (button) setHeadings(button.getAttribute('data-headings'));
    });
    els.fix.addEventListener('click', fixContrast);
    document.getElementById('theme-reset').addEventListener('click', reset);

    [['bg', 'background'], ['sheet', 'sheet'], ['ink', 'ink'], ['accent', 'accent']].forEach(function (pair) {
      var id = pair[0];
      var key = pair[1];
      var color = document.getElementById('theme-' + id);
      var hexInput = document.getElementById('theme-' + id + '-hex');
      color.addEventListener('input', function () { setColor(key, color.value); });
      hexInput.addEventListener('input', function () {
        var normalized = normalizeHex(hexInput.value);
        if (normalized) setColor(key, normalized, { skipHex: id });
      });
      hexInput.addEventListener('blur', function () { syncField(id); });
    });

    ready = true;
    syncUI();
  };

  theme._tokens = tokensFor;
  theme._contrast = contrastRatio;
  theme._sanitize = sanitize;
  theme._normalize = normalizeHex;
  theme._readableOn = readableOn;
})();
