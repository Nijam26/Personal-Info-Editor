/* Personal Info Editor — photograph and signature handling.
   A small purpose-built cropper: cover-frame, pan, zoom, rotate, output size,
   and background removal for signatures. Everything runs on a local canvas. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = PIE.util;
  var images = (PIE.images = {});

  var modal = null;
  var stage = null;
  var canvas = null;
  var ctx = null;
  var controls = null;
  var previewImg = null;
  var metaEl = null;
  var applyBtn = null;

  var crop = null;          // current editing session
  var raf = 0;
  var previewTimer = 0;
  var resizeBound = false;
  var MAX_SOURCE = 2400;

  var PHOTO_RATIOS = [
    { key: 'passport', label: 'Passport', sub: '35×45', ratio: 35 / 45 },
    { key: 'square', label: 'Square', sub: '1:1', ratio: 1 },
    { key: 'portrait', label: 'Portrait', sub: '3:4', ratio: 3 / 4 },
    { key: 'wide', label: 'Wide', sub: '4:3', ratio: 4 / 3 }
  ];

  function el(id) { return document.getElementById(id); }

  /* ------------------------------------------------------------- sources */

  function imageToCanvas(img) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var factor = Math.min(1, MAX_SOURCE / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * factor));
    c.height = Math.max(1, Math.round(h * factor));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  function rotatedCanvas(source, degrees) {
    var deg = ((degrees % 360) + 360) % 360;
    if (!deg) return source;
    var swap = deg === 90 || deg === 270;
    var c = document.createElement('canvas');
    c.width = swap ? source.height : source.width;
    c.height = swap ? source.width : source.height;
    var g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2);
    g.rotate((deg * Math.PI) / 180);
    g.drawImage(source, -source.width / 2, -source.height / 2);
    return c;
  }

  function inkBounds(canvasEl) {
    var w = canvasEl.width;
    var h = canvasEl.height;
    var data = canvasEl.getContext('2d').getImageData(0, 0, w, h).data;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var alpha = data[i + 3];
        if (alpha < 12) continue;
        var luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        if (luma > 244) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function trimCanvas(source, padding) {
    var box = inkBounds(source);
    if (!box) return source;
    var pad = padding == null ? 8 : padding;
    if (box.w >= source.width - 2 && box.h >= source.height - 2) return source;
    if (box.w < 24 || box.h < 12) return source;
    var x = Math.max(0, box.x - pad);
    var y = Math.max(0, box.y - pad);
    var w = Math.min(source.width - x, box.w + pad * 2);
    var h = Math.min(source.height - y, box.h + pad * 2);
    var out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d').drawImage(source, x, y, w, h, 0, 0, w, h);
    return out;
  }

  /* ------------------------------------------------------------- layout */

  function fitScale() {
    return Math.max(crop.rectW / crop.base.width, crop.rectH / crop.base.height);
  }

  function clampOffsets() {
    var w = crop.base.width * crop.scale;
    var h = crop.base.height * crop.scale;
    if (w <= crop.rectW + 0.5) crop.tx = (crop.rectW - w) / 2;
    else crop.tx = U.clamp(crop.tx, crop.rectW - w, 0);
    if (h <= crop.rectH + 0.5) crop.ty = (crop.rectH - h) / 2;
    else crop.ty = U.clamp(crop.ty, crop.rectH - h, 0);
  }

  function fitImage(keepZoom) {
    var fit = fitScale();
    if (!keepZoom) {
      crop.scale = fit;
      crop.tx = (crop.rectW - crop.base.width * fit) / 2;
      crop.ty = (crop.rectH - crop.base.height * fit) / 2;
    } else {
      crop.scale = U.clamp(crop.scale, fit, fit * 8);
    }
    clampOffsets();
    updateZoomControl();
  }

  function layout() {
    if (!crop || !stage || !canvas) return;
    var cssW = Math.max(160, stage.clientWidth - 36);
    var cssH = Math.max(220, stage.clientHeight - 36);

    var ratio = crop.ratio;
    var maxW = Math.min(cssW, 460);
    var maxH = Math.min(cssH, 460);
    var rectW, rectH;
    if (ratio >= 1) {
      rectW = Math.min(maxW, maxH * ratio);
      rectH = rectW / ratio;
    } else {
      rectH = Math.min(maxH, maxW / ratio);
      rectW = rectH * ratio;
    }
    // Small stages (narrow screens) should still show a useful frame.
    if (rectW < 120) { rectW = Math.min(maxW, 120); rectH = rectW / ratio; }

    crop.rectW = rectW;
    crop.rectH = rectH;
    crop.stageW = cssW;
    crop.stageH = cssH;

    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var previousRatio = crop.currentFitRatio;
    crop.currentFitRatio = fitScale();
    if (previousRatio && crop.scale) {
      crop.scale = U.clamp(crop.scale * (crop.currentFitRatio / previousRatio), crop.currentFitRatio, crop.currentFitRatio * 8);
    } else {
      crop.scale = crop.currentFitRatio;
    }
    clampOffsets();
    updateZoomControl();
    scheduleDraw();
  }

  function rectOrigin() {
    return {
      x: (crop.stageW - crop.rectW) / 2,
      y: (crop.stageH - crop.rectH) / 2
    };
  }

  /* ------------------------------------------------------------- drawing */

  function draw() {
    if (!crop || !ctx) return;
    var origin = rectOrigin();
    var x = origin.x + crop.tx;
    var y = origin.y + crop.ty;
    var w = crop.base.width * crop.scale;
    var h = crop.base.height * crop.scale;

    ctx.clearRect(0, 0, crop.stageW, crop.stageH);
    ctx.fillStyle = '#23261f';
    ctx.fillRect(0, 0, crop.stageW, crop.stageH);

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(crop.base, x, y, w, h);

    // Dim everything outside the crop frame.
    ctx.fillStyle = 'rgba(17, 19, 16, 0.62)';
    ctx.fillRect(0, 0, crop.stageW, origin.y);
    ctx.fillRect(0, origin.y + crop.rectH, crop.stageW, crop.stageH - origin.y - crop.rectH);
    ctx.fillRect(0, origin.y, origin.x, crop.rectH);
    ctx.fillRect(origin.x + crop.rectW, origin.y, crop.stageW - origin.x - crop.rectW, crop.rectH);

    // Rule-of-thirds guides.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 1; i < 3; i++) {
      var gx = origin.x + (crop.rectW * i) / 3;
      var gy = origin.y + (crop.rectH * i) / 3;
      ctx.moveTo(gx, origin.y);
      ctx.lineTo(gx, origin.y + crop.rectH);
      ctx.moveTo(origin.x, gy);
      ctx.lineTo(origin.x + crop.rectW, gy);
    }
    ctx.stroke();

    // Frame.
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(origin.x + 0.75, origin.y + 0.75, crop.rectW - 1.5, crop.rectH - 1.5);

    // Corner ticks.
    var t = 14;
    ctx.strokeStyle = '#cfe6dc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y + t); ctx.lineTo(origin.x, origin.y); ctx.lineTo(origin.x + t, origin.y);
    ctx.moveTo(origin.x + crop.rectW - t, origin.y); ctx.lineTo(origin.x + crop.rectW, origin.y); ctx.lineTo(origin.x + crop.rectW, origin.y + t);
    ctx.moveTo(origin.x + crop.rectW, origin.y + crop.rectH - t); ctx.lineTo(origin.x + crop.rectW, origin.y + crop.rectH); ctx.lineTo(origin.x + crop.rectW - t, origin.y + crop.rectH);
    ctx.moveTo(origin.x + t, origin.y + crop.rectH); ctx.lineTo(origin.x, origin.y + crop.rectH); ctx.lineTo(origin.x, origin.y + crop.rectH - t);
    ctx.stroke();
  }

  function scheduleDraw() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      draw();
      schedulePreview();
    });
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 90);
  }

  /* ------------------------------------------------------------- output */

  function removeBackground(imageData, threshold) {
    var d = imageData.data;
    var soft = 26;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      if (luma >= threshold) {
        d[i + 3] = 0;
      } else if (luma > threshold - soft) {
        d[i + 3] = Math.round(d[i + 3] * ((threshold - luma) / soft));
      }
    }
    return imageData;
  }

  function renderResult() {
    if (!crop) return null;
    var outW = U.clamp(Math.round(crop.outWidth) || 600, 48, 2400);
    var outH = Math.max(1, Math.round(outW * (crop.rectH / crop.rectW)));
    if (outH > 2400) {
      outH = 2400;
      outW = Math.round(outH * (crop.rectW / crop.rectH));
    }
    var out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    var g = out.getContext('2d');
    if (crop.kind === 'signature') g.clearRect(0, 0, outW, outH);
    g.imageSmoothingQuality = 'high';
    g.drawImage(
      crop.base,
      -crop.tx / crop.scale,
      -crop.ty / crop.scale,
      crop.rectW / crop.scale,
      crop.rectH / crop.scale,
      0, 0, outW, outH
    );

    if (crop.kind === 'signature' && crop.removeBg) {
      var data = g.getImageData(0, 0, outW, outH);
      removeBackground(data, crop.threshold);
      g.putImageData(data, 0, 0);
      out = trimCanvas(out, 2);
    }
    return out;
  }

  function renderPreview() {
    var out = renderResult();
    if (!out) return;
    var mime = crop.kind === 'signature' ? 'image/png' : 'image/jpeg';
    var dataUrl = out.toDataURL(mime, 0.9);
    previewImg.src = dataUrl;
    var kb = Math.round((dataUrl.length * 0.75) / 1024);
    metaEl.textContent = out.width + ' × ' + out.height + ' px · ' + (mime === 'image/png' ? 'PNG' : 'JPEG') + ' · about ' + kb + ' KB';
  }

  /* ------------------------------------------------------------- controls */

  function ratiosFor(kind) {
    if (kind === 'signature') {
      var auto = crop ? crop.base.width / crop.base.height : 3;
      return [
        { key: 'auto', label: 'Signature', sub: 'auto', ratio: U.clamp(auto, 1.2, 8) },
        { key: 'wide4', label: 'Wide', sub: '4:1', ratio: 4 },
        { key: 'wide3', label: 'Wide', sub: '3:1', ratio: 3 },
        { key: 'square', label: 'Square', sub: '1:1', ratio: 1 }
      ];
    }
    return PHOTO_RATIOS;
  }

  function buildControls() {
    var ratios = ratiosFor(crop.kind);
    var ratioButtons = ratios.map(function (r) {
      return '<button class="ratio-btn" type="button" data-ratio="' + r.ratio + '" data-ratio-key="' + r.key + '" aria-pressed="' +
        (Math.abs(r.ratio - crop.ratio) < 0.001 ? 'true' : 'false') + '">' + r.label +
        (r.sub ? ' <small>' + r.sub + '</small>' : '') + '</button>';
    }).join('');

    var bgBlock = crop.kind === 'signature'
      ? '<div class="crop-group">' +
          '<label class="crop-check"><input type="checkbox" id="crop-bg"' + (crop.removeBg ? ' checked' : '') + '> Remove paper background</label>' +
          '<div class="crop-range"><input type="range" id="crop-threshold" min="170" max="252" value="' + crop.threshold + '"></div>' +
        '</div>'
      : '';

    controls.innerHTML = '' +
      '<div class="crop-group"><span>Aspect</span><fieldset>' + ratioButtons + '</fieldset></div>' +
      '<div class="crop-group"><span>Zoom</span><div class="crop-range"><input type="range" id="crop-zoom" min="100" max="800" value="100"></div></div>' +
      '<div class="crop-group"><span>Rotation</span><div class="crop-row">' +
        '<button class="btn" type="button" data-rotate="-90">' + icon('rotate') + ' Left</button>' +
        '<button class="btn" type="button" data-rotate="90">' + icon('rotate') + ' Right</button>' +
      '</div></div>' +
      '<div class="crop-group"><span>Output width</span><div class="crop-row">' +
        '<input type="number" class="crop-number" id="crop-width" min="48" max="2400" step="10" value="' + crop.outWidth + '"><span style="font-size:11px;color:var(--muted)">px</span>' +
      '</div></div>' +
      bgBlock +
      '<div class="crop-group"><span>Result</span><div class="crop-preview"><img id="crop-preview" alt="Crop preview"></div></div>';

    previewImg = el('crop-preview');
    metaEl = el('crop-meta');

    controls.querySelectorAll('[data-ratio]').forEach(function (button) {
      button.addEventListener('click', function () {
        var ratio = parseFloat(button.getAttribute('data-ratio'));
        if (!ratio || Math.abs(ratio - crop.ratio) < 0.001) return;
        crop.ratio = ratio;
        crop.currentFitRatio = 0;
        controls.querySelectorAll('[data-ratio]').forEach(function (b) {
          b.setAttribute('aria-pressed', b === button ? 'true' : 'false');
        });
        layout();
      });
    });

    var zoom = el('crop-zoom');
    zoom.addEventListener('input', function () {
      var fit = fitScale();
      var next = fit * (Number(zoom.value) / 100);
      var baseAtCenterX = (crop.rectW / 2 - crop.tx) / crop.scale;
      var baseAtCenterY = (crop.rectH / 2 - crop.ty) / crop.scale;
      crop.scale = next;
      crop.tx = crop.rectW / 2 - baseAtCenterX * next;
      crop.ty = crop.rectH / 2 - baseAtCenterY * next;
      clampOffsets();
      scheduleDraw();
    });

    controls.querySelectorAll('[data-rotate]').forEach(function (button) {
      button.addEventListener('click', function () {
        crop.rotation = (crop.rotation + Number(button.getAttribute('data-rotate')) + 360) % 360;
        crop.base = rotatedCanvas(crop.original, crop.rotation);
        if (crop.kind === 'signature') crop.base = trimCanvas(crop.base, 8);
        crop.currentFitRatio = 0;
        fitImage(false);
        scheduleDraw();
      });
    });

    var widthInput = el('crop-width');
    widthInput.addEventListener('input', function () {
      crop.outWidth = U.clamp(Number(widthInput.value) || 600, 48, 2400);
      schedulePreview();
    });

    if (crop.kind === 'signature') {
      var bg = el('crop-bg');
      var threshold = el('crop-threshold');
      bg.addEventListener('change', function () {
        crop.removeBg = bg.checked;
        threshold.disabled = !bg.checked;
        schedulePreview();
      });
      threshold.disabled = !bg.checked;
      threshold.addEventListener('input', function () {
        crop.threshold = Number(threshold.value);
        schedulePreview();
      });
    }
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function updateZoomControl() {
    var zoom = el('crop-zoom');
    if (!zoom || !crop) return;
    var fit = fitScale();
    var value = Math.round((crop.scale / fit) * 100);
    zoom.value = String(U.clamp(value, 100, 800));
  }

  /* ------------------------------------------------------------- session */

  function attachStageOnce() {
    if (stage.dataset.bound === '1') return;
    stage.dataset.bound = '1';
    var dragging = false;
    var lastX = 0;
    var lastY = 0;

    canvas.addEventListener('pointerdown', function (event) {
      if (!crop) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      try { canvas.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (event) {
      if (!dragging || !crop) return;
      crop.tx += event.clientX - lastX;
      crop.ty += event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      clampOffsets();
      scheduleDraw();
    });
    function stop(event) {
      if (!dragging) return;
      dragging = false;
      try { canvas.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    }
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', function (event) {
      if (!crop) return;
      event.preventDefault();
      var fit = fitScale();
      var factor = Math.exp(-event.deltaY * 0.0015);
      var baseAtCenterX = (crop.rectW / 2 - crop.tx) / crop.scale;
      var baseAtCenterY = (crop.rectH / 2 - crop.ty) / crop.scale;
      var next = U.clamp(crop.scale * factor, fit, fit * 8);
      crop.scale = next;
      crop.tx = crop.rectW / 2 - baseAtCenterX * next;
      crop.ty = crop.rectH / 2 - baseAtCenterY * next;
      clampOffsets();
      updateZoomControl();
      scheduleDraw();
    }, { passive: false });
  }

  function startSession(kind, sourceCanvas) {
    var isSignature = kind === 'signature';
    var original = sourceCanvas;
    var base = isSignature ? trimCanvas(original, 8) : original;

    crop = {
      kind: kind,
      original: original,
      base: base,
      rotation: 0,
      rectW: 300,
      rectH: 300,
      stageW: 400,
      stageH: 400,
      scale: 1,
      tx: 0,
      ty: 0,
      ratio: isSignature ? U.clamp(base.width / base.height, 1.2, 8) : 35 / 45,
      currentFitRatio: 0,
      outWidth: isSignature ? 600 : 600,
      removeBg: isSignature,
      threshold: 232
    };

    el('crop-title').textContent = isSignature ? 'Frame the signature' : 'Frame the photograph';
    el('crop-eyebrow').textContent = isSignature ? 'Signature' : 'Photograph';
    el('crop-apply').textContent = isSignature ? 'Use this signature' : 'Use this photograph';
    buildControls();
    PIE.ui.openModal('modal-crop');

    requestAnimationFrame(function () {
      layout();
      fitImage(false);
      scheduleDraw();
      if (!resizeBound) {
        resizeBound = true;
        window.addEventListener('resize', function () {
          if (crop && !modal.hidden) layout();
        });
      }
    });
  }

  function loadSource(dataUrl) {
    return U.loadImage(dataUrl).then(function (img) {
      return imageToCanvas(img);
    });
  }

  /* ------------------------------------------------------------- public */

  images.openCrop = function (kind, overrideDataUrl) {
    modal = el('modal-crop');
    stage = el('crop-stage');
    canvas = el('crop-canvas');
    controls = el('crop-controls');
    applyBtn = el('crop-apply');

    var dataUrl = overrideDataUrl || PIE.state.record.images[kind];
    if (!dataUrl) {
      images.pick(kind);
      return Promise.resolve(false);
    }
    return U.loadImage(dataUrl)
      .then(function (img) {
        startSession(kind, imageToCanvas(img));
        return true;
      })
      .catch(function () {
        PIE.ui.toast('That image could not be opened', { icon: 'info' });
        return false;
      });
  };

  images.pick = function (kind) {
    var input = el(kind === 'signature' ? 'file-signature' : 'file-photo');
    if (input) {
      input.value = '';
      input.click();
    }
  };

  images.acceptFile = function (kind, file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      PIE.ui.toast('Please choose an image file', { icon: 'info' });
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      PIE.ui.toast('That image is larger than 12 MB — try a smaller file', { icon: 'info' });
      return;
    }
    U.readFileAsDataUrl(file)
      .then(function (dataUrl) {
        return images.openCrop(kind, dataUrl);
      })
      .catch(function (err) {
        PIE.ui.toast(err.message || 'The image could not be read', { icon: 'info' });
      });
  };

  images.remove = function (kind) {
    var label = kind === 'photo' ? 'photograph' : 'signature';
    PIE.ui.confirm({
      eyebrow: 'Remove image',
      title: 'Remove the ' + label + '?',
      text: 'It will be cleared from this browser’s copy of the record. Documents stop using it immediately.',
      okLabel: 'Remove',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      PIE.state.record.images[kind] = '';
      PIE.state.record.images[kind + 'W'] = 0;
      PIE.state.record.images[kind + 'H'] = 0;
      PIE.ui.renderSectionById('images');
      PIE.app.scheduleSave();
      PIE.ui.toast('The ' + label + ' was removed');
    });
  };

  images.download = function (kind) {
    var dataUrl = PIE.state.record.images[kind];
    if (!dataUrl) return;
    var parsed = U.parseDataUrl(dataUrl);
    if (!parsed || !parsed.bytes) {
      PIE.ui.toast('That image could not be read', { icon: 'info' });
      return;
    }
    var extension = parsed.mime === 'image/png' ? 'png' : 'jpg';
    var name = U.slug(PIE.schema.displayName(PIE.state.record));
    U.download(name + '-' + kind + '.' + extension, new Blob([parsed.bytes], { type: parsed.mime }), parsed.mime);
    PIE.ui.toast('Image downloaded');
  };

  /* ------------------------------------------------------------- wiring */

  images.init = function () {
    if (modal && modal.dataset.ready === '1') return;
    modal = el('modal-crop');
    modal.dataset.ready = '1';
    stage = el('crop-stage');
    canvas = el('crop-canvas');
    controls = el('crop-controls');
    applyBtn = el('crop-apply');

    el('file-photo').addEventListener('change', function () {
      images.acceptFile('photo', this.files && this.files[0]);
    });
    el('file-signature').addEventListener('change', function () {
      images.acceptFile('signature', this.files && this.files[0]);
    });

    applyBtn.addEventListener('click', function () {
      if (!crop) return;
      var out = renderResult();
      if (!out) return;
      var mime = crop.kind === 'signature' ? 'image/png' : 'image/jpeg';
      var dataUrl = out.toDataURL(mime, 0.9);
      var record = PIE.state.record;
      var kind = crop.kind;
      record.images[kind] = dataUrl;
      record.images[kind + 'W'] = out.width;
      record.images[kind + 'H'] = out.height;
      PIE.ui.closeModal('modal-crop');
      PIE.ui.renderSectionById('images');
      PIE.app.scheduleSave(true);
      PIE.ui.toast(kind === 'signature' ? 'Signature updated' : 'Photograph updated');
    });

    modal.addEventListener('modal:close', function () {
      crop = null;
    });

    attachStageOnce();
  };
})();
