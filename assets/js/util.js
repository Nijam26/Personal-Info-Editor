/* Personal Info Editor — small shared helpers. No dependencies. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = (PIE.util = {});

  U.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  };

  U.escapeHtml = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  U.debounce = function (fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  };

  U.clamp = function (n, min, max) { return Math.min(max, Math.max(min, n)); };

  U.getPath = function (obj, path) {
    return path.split('.').reduce(function (acc, key) {
      return acc == null ? undefined : acc[key];
    }, obj);
  };

  U.setPath = function (obj, path, value) {
    var keys = path.split('.');
    var last = keys.pop();
    var target = keys.reduce(function (acc, key) {
      if (acc[key] == null || typeof acc[key] !== 'object') acc[key] = {};
      return acc[key];
    }, obj);
    target[last] = value;
  };

  U.formatTime = function (date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  };

  U.formatDate = function (date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  U.todayISO = function () {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  };

  U.slug = function (text, fallback) {
    var slug = String(text || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    return slug || (fallback || 'record');
  };

  U.bytesFromBase64 = function (b64) {
    var binary = atob(b64);
    var out = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  };

  U.parseDataUrl = function (dataUrl) {
    var match = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(dataUrl || '');
    if (!match) return null;
    var mime = match[1] || 'application/octet-stream';
    var isBase64 = !!match[2];
    var payload = match[3];
    var bytes;
    if (isBase64) {
      bytes = U.bytesFromBase64(payload);
    } else {
      var text = decodeURIComponent(payload);
      bytes = new TextEncoder().encode(text);
      if (mime === 'image/svg+xml') mime = 'image/svg+xml';
    }
    return { mime: mime, bytes: bytes };
  };

  U.dataUrlMime = function (dataUrl) {
    var m = /^data:([^;,]+)/.exec(dataUrl || '');
    return m ? m[1] : '';
  };

  U.download = function (filename, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
  };

  U.copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  };

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-2000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, area.value.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      area.remove();
      ok ? resolve() : reject(new Error('Copy command was blocked'));
    });
  }

  U.readFileAsDataUrl = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error('Could not read file')); };
      reader.readAsDataURL(file);
    });
  };

  U.readFileAsText = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error('Could not read file')); };
      reader.readAsText(file);
    });
  };

  U.loadImage = function (src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('The image could not be opened')); };
      img.src = src;
    });
  };

  U.nextFrame = function () {
    return new Promise(function (resolve) { requestAnimationFrame(function () { resolve(); }); });
  };

  U.isBlank = function (value) {
    return value == null || String(value).trim() === '';
  };
})();
