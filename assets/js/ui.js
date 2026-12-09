/* Personal Info Editor — rendering and small interactions.
   Fields are rendered from PIE.schema; the DOM is the single source of what the
   user sees, the record object is the single source of truth. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = PIE.util;
  var S = PIE.schema;
  var esc = U.escapeHtml;

  var ui = (PIE.ui = {});
  var els = {};
  var activeModal = null;
  var confirmResolver = null;
  var observer = null;

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------------------------------------- rendering */

  function fieldControl(field, value, id, path) {
    var attrs = ' id="' + id + '" data-path="' + esc(path) + '" autocomplete="off"';
    if (field.inputmode) attrs += ' inputmode="' + esc(field.inputmode) + '"';
    if (field.lang) attrs += ' lang="' + esc(field.lang) + '"';
    if (field.mono) attrs += ' spellcheck="false"';

    if (field.type === 'select') {
      var options = (field.options || []).map(function (opt) {
        var selected = String(value) === String(opt) ? ' selected' : '';
        return '<option value="' + esc(opt) + '"' + selected + '>' + (opt === '' ? '—' : esc(opt)) + '</option>';
      }).join('');
      return '<select' + attrs + '>' + options + '</select>';
    }
    if (field.type === 'textarea') {
      return '<textarea' + attrs + ' rows="' + (field.rows || 2) + '" placeholder="' + esc(field.placeholder || '') + '" spellcheck="' + (field.lang === 'bn' ? 'true' : 'false') + '">' + esc(value) + '</textarea>';
    }
    var type = ['email', 'tel', 'url', 'date'].indexOf(field.type) >= 0 ? field.type : 'text';
    if (field.mono) attrs += ' class="mono"';
    return '<input type="' + type + '"' + attrs + ' value="' + esc(value) + '" placeholder="' + esc(field.placeholder || '') + '" spellcheck="false">';
  }

  function fieldRow(field, value, path) {
    var id = 'f-' + path.replace(/[^a-zA-Z0-9_-]/g, '_');
    var classes = ['field'];
    if (field.type === 'select') classes.push('field--select');
    if (field.wide) classes.push('field--wide');
    return '' +
      '<div class="' + classes.join(' ') + '" data-search="' + esc((field.label + ' ' + field.labelBn + ' ' + (field.placeholder || '')).toLowerCase()) + '">' +
        '<label class="field-label" for="' + id + '">' + esc(field.label) +
          '<span class="bn" lang="bn">' + esc(field.labelBn) + '</span>' +
        '</label>' +
        '<div class="field-value">' + fieldControl(field, value, id, path) + '</div>' +
        '<button class="copy-btn" type="button" data-action="copy-field" data-path="' + esc(path) + '" ' +
          'aria-label="Copy ' + esc(field.label) + '" title="Copy ' + esc(field.label) + '">' + icon('copy') + '</button>' +
      '</div>';
  }

  function sectionHeader(section, withCopy) {
    return '' +
      '<header class="section-head">' +
        '<div>' +
          '<div class="section-kicker"><span class="section-no">Section ' + section.no + '</span></div>' +
          '<h2 id="h-' + section.id + '">' + esc(section.title) + '</h2>' +
          '<p class="section-hint">' + esc(section.hint) + '</p>' +
        '</div>' +
        (withCopy ? '<button class="btn btn-quiet" type="button" data-action="copy-section" data-section="' + section.id + '">' +
          icon('copy') + ' Copy section</button>' : '') +
      '</header>';
  }

  function renderFields(section, record) {
    var values = record[section.id] || {};
    return '' +
      '<section class="section" id="section-' + section.id + '" data-section="' + section.id + '" aria-labelledby="h-' + section.id + '">' +
        sectionHeader(section, true) +
        '<div class="fields">' +
          section.fields.map(function (field) {
            return fieldRow(field, values[field.key] || '', section.id + '.' + field.key);
          }).join('') +
        '</div>' +
      '</section>';
  }

  function entryTitle(section, entry, index) {
    var first = section.fields[0];
    var value = first ? String(entry[first.key] || '').trim() : '';
    return value || (section.itemTitle + ' ' + (index + 1));
  }

  function renderList(section, record) {
    var list = Array.isArray(record[section.id]) ? record[section.id] : [];
    var body;
    if (!list.length) {
      body = '<p class="empty-note">' + esc(section.blankLabel) + ' Use the button below to add one.</p>';
    } else {
      body = '<div class="entries">' + list.map(function (entry, index) {
        var title = entryTitle(section, entry, index);
        return '' +
          '<article class="entry" data-index="' + index + '" aria-label="' + esc(title) + '">' +
            '<div class="entry-head">' +
              '<span class="entry-index">' + String(index + 1).padStart(2, '0') + ' · ' + esc(title) + '</span>' +
              '<div class="entry-actions">' +
                '<button class="icon-btn" type="button" data-action="move-entry" data-section="' + section.id + '" data-index="' + index + '" data-dir="-1" aria-label="Move up" title="Move up">' + icon('up') + '</button>' +
                '<button class="icon-btn" type="button" data-action="move-entry" data-section="' + section.id + '" data-index="' + index + '" data-dir="1" aria-label="Move down" title="Move down">' + icon('down') + '</button>' +
                '<button class="icon-btn" type="button" data-action="remove-entry" data-section="' + section.id + '" data-index="' + index + '" aria-label="Remove" title="Remove">' + icon('trash') + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="fields">' +
              section.fields.map(function (field) {
                return fieldRow(field, entry[field.key] || '', section.id + '.' + index + '.' + field.key);
              }).join('') +
            '</div>' +
          '</article>';
      }).join('') + '</div>';
    }
    return '' +
      '<section class="section" id="section-' + section.id + '" data-section="' + section.id + '" aria-labelledby="h-' + section.id + '">' +
        sectionHeader(section, false) +
        body +
        '<div class="add-row"><button class="btn" type="button" data-action="add-entry" data-section="' + section.id + '">' +
          icon('plus') + ' ' + esc(section.addLabel) + '</button></div>' +
      '</section>';
  }

  function imageSlot(kind, record) {
    var isPhoto = kind === 'photo';
    var dataUrl = record.images[kind] || '';
    var width = record.images[kind + 'W'] || 0;
    var height = record.images[kind + 'H'] || 0;
    var title = isPhoto ? 'Photograph' : 'Signature';
    var hint = isPhoto ? 'JPG, PNG or WebP' : 'PNG with clean background';
    var emptyLabel = isPhoto ? 'Add a photograph' : 'Add a signature';
    var frame = dataUrl
      ? '<img src="' + esc(dataUrl) + '" alt="' + esc(title) + '" class="' + (isPhoto ? 'photo' : 'signature') + '">'
      : '<button class="image-empty" type="button" data-action="pick-image" data-kind="' + kind + '">' +
          icon('image') + '<span>' + esc(emptyLabel) + '</span><small>or drop a file here</small></button>';

    var meta = dataUrl
      ? width + ' × ' + height + ' px · ' + (isPhoto ? 'JPEG' : 'transparent PNG')
      : 'No image yet';

    var actions = dataUrl
      ? '<button class="btn" type="button" data-action="crop-image" data-kind="' + kind + '">' + icon('crop') + ' Crop &amp; resize</button>' +
        '<button class="btn btn-quiet" type="button" data-action="download-image" data-kind="' + kind + '">' + icon('download') + ' Save</button>' +
        '<button class="btn btn-quiet" type="button" data-action="remove-image" data-kind="' + kind + '">' + icon('trash') + ' Remove</button>'
      : '<button class="btn" type="button" data-action="pick-image" data-kind="' + kind + '">' + icon('upload') + ' Choose file</button>';

    return '' +
      '<article class="image-slot">' +
        '<div class="image-slot-head"><h3>' + esc(title) + '</h3><span>' + esc(hint) + '</span></div>' +
        '<div class="image-frame" data-drop="' + kind + '">' + frame + '</div>' +
        '<p class="image-meta">' + esc(meta) + '</p>' +
        '<div class="image-actions">' + actions + '</div>' +
      '</article>';
  }

  function renderImages(section, record) {
    return '' +
      '<section class="section" id="section-' + section.id + '" data-section="' + section.id + '" aria-labelledby="h-' + section.id + '">' +
        sectionHeader(section, false) +
        '<div class="image-board">' + imageSlot('photo', record) + imageSlot('signature', record) + '</div>' +
      '</section>';
  }

  function renderSection(section) {
    var record = PIE.state.record;
    if (section.kind === 'images') return renderImages(section, record);
    if (section.kind === 'list') return renderList(section, record);
    return renderFields(section, record);
  }

  ui.renderAll = function () {
    var record = PIE.state.record;
    els.sections.innerHTML = S.sections.map(renderSection).join('');
    els.rail.innerHTML = S.sections.map(function (section) {
      return '<li><button class="rail-link" type="button" data-target="section-' + section.id + '">' +
        '<span class="num">' + section.no + '</span><span>' + esc(section.title) + '</span></button></li>';
    }).join('');

    autoGrowAll();
    updateMeta();
    updateTitle();
    setupObserver();
    ui.applyFilter(els.search.value || '');
  };

  ui.renderSectionById = function (id) {
    var section = S.section(id);
    var el = document.getElementById('section-' + id);
    if (!section || !el) return;
    var wrapper = document.createElement('div');
    wrapper.innerHTML = renderSection(section);
    el.replaceWith(wrapper.firstElementChild);
    autoGrowAll();
    updateMeta();
    setupObserver();
    ui.applyFilter(els.search.value || '');
  };

  function autoGrow(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = Math.max(34, el.scrollHeight) + 'px';
  }

  function autoGrowAll() {
    qa('textarea', els.sections).forEach(autoGrow);
  }

  function updateTitle() {
    var record = PIE.state.record;
    els.title.textContent = S.displayName(record);
    document.title = S.displayName(record) === 'Untitled record' ? 'Personal Info Editor' : S.displayName(record) + ' — Personal Info Editor';
    els.recordId.textContent = U.formatDate(record.createdAt);
  }
  ui.updateTitle = updateTitle;

  function updateMeta() {
    var record = PIE.state.record;
    els.metaStorage.textContent = PIE.store.modeLabel();
    els.metaSaved.textContent = record.updatedAt ? U.formatTime(record.updatedAt) : '—';
    els.sample.hidden = S.hasAnything(record);
  }

  ui.updateMeta = updateMeta;

  function setupObserver() {
    if (observer) observer.disconnect();
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var id = entry.target.getAttribute('data-section');
        qa('.rail-link', els.rail).forEach(function (link) {
          link.setAttribute('aria-current', link.getAttribute('data-target') === 'section-' + id ? 'true' : 'false');
        });
      });
    }, { rootMargin: '-90px 0px -55% 0px', threshold: 0 });
    qa('.section', els.sections).forEach(function (section) { observer.observe(section); });
  }

  /* ------------------------------------------------------------- searching */

  ui.applyFilter = function (raw) {
    var query = String(raw || '').trim().toLowerCase();
    var visible = 0;
    qa('.section', els.sections).forEach(function (section) {
      var anyVisible = false;
      var rows = qa('.field', section);
      rows.forEach(function (row) {
        var control = q('input, textarea, select', row);
        var value = control ? control.value : '';
        var hit = !query || (row.getAttribute('data-search') + ' ' + value).toLowerCase().indexOf(query) >= 0;
        row.hidden = !hit;
        if (hit) { anyVisible = true; visible += 1; }
      });
      qa('.entry', section).forEach(function (entry) {
        var entryVisible = qa('.field', entry).some(function (row) { return !row.hidden; });
        entry.hidden = !entryVisible;
        if (entryVisible) anyVisible = true;
      });
      var sectionVisible = query ? anyVisible : true;
      section.hidden = !sectionVisible;
      var empty = q('.empty-note', section);
      if (empty) empty.hidden = !!query;
      var addRow = q('.add-row', section);
      if (addRow) addRow.hidden = !!query;
    });

    els.filterBar.hidden = !query;
    if (query) {
      els.filterText.textContent = visible + (visible === 1 ? ' field matches ' : ' fields match ') + '“' + raw.trim() + '”';
    } else {
      autoGrowAll();
    }
    return visible;
  };

  /* ------------------------------------------------------------- save state */

  ui.setSaveState = function (state, text) {
    els.saveState.setAttribute('data-state', state);
    els.saveText.textContent = text;
  };

  /* ------------------------------------------------------------- modals */

  ui.openModal = function (id) {
    var modal = document.getElementById(id);
    if (!modal) return;
    if (activeModal && activeModal !== modal) ui.closeModal(activeModal.id);
    modal.hidden = false;
    activeModal = modal;
    document.body.style.overflow = 'hidden';
    var focusable = q('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])', modal);
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
    modal.dispatchEvent(new CustomEvent('modal:open'));
  };

  ui.closeModal = function (id) {
    var modal = typeof id === 'string' ? document.getElementById(id) : id;
    if (!modal) return;
    modal.hidden = true;
    if (activeModal === modal) activeModal = null;
    if (!qa('.modal:not([hidden])').length) document.body.style.overflow = '';
    if (modal.id === 'modal-confirm' && confirmResolver) {
      confirmResolver(false);
      confirmResolver = null;
    }
    modal.dispatchEvent(new CustomEvent('modal:close'));
  };

  ui.closeAllModals = function () {
    qa('.modal:not([hidden])').forEach(function (modal) { ui.closeModal(modal); });
  };

  ui.confirm = function (options) {
    return new Promise(function (resolve) {
      confirmResolver = resolve;
      var modal = document.getElementById('modal-confirm');
      document.getElementById('confirm-title').textContent = options.title || 'Are you sure?';
      document.getElementById('confirm-eyebrow').textContent = options.eyebrow || 'Please confirm';
      document.getElementById('confirm-text').textContent = options.text || '';
      var ok = document.getElementById('confirm-ok');
      var cancel = document.getElementById('confirm-cancel');
      ok.textContent = options.okLabel || 'Continue';
      ok.className = 'btn ' + (options.danger ? 'btn-danger' : 'btn-primary');
      cancel.textContent = options.cancelLabel || 'Cancel';
      ui.openModal('modal-confirm');
      var onOk = function () {
        cleanup();
        ui.closeModal('modal-confirm');
        resolve(true);
      };
      var onCancel = function () {
        cleanup();
        ui.closeModal('modal-confirm');
        resolve(false);
      };
      function cleanup() {
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        modal.removeEventListener('modal:close', cleanup);
        confirmResolver = null;
      }
      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      // Escape or a backdrop click closes the dialog without using the buttons.
      modal.addEventListener('modal:close', cleanup);
    });
  };

  /* ------------------------------------------------------------- toasts */

  ui.toast = function (message, options) {
    var opts = options || {};
    var node = document.createElement('div');
    node.className = 'toast';
    node.innerHTML = icon(opts.icon || 'check') + '<span>' + esc(message) + '</span>';
    if (opts.actionLabel) {
      var action = document.createElement('button');
      action.type = 'button';
      action.className = 'toast-action';
      action.textContent = opts.actionLabel;
      node.appendChild(action);
      node.classList.add('toast--action');
      action.addEventListener('click', function () {
        if (typeof opts.onAction === 'function') opts.onAction();
        node.remove();
      });
    }
    els.toasts.appendChild(node);
    var life = opts.duration || 2800;
    setTimeout(function () {
      node.style.opacity = '0';
      node.style.transform = 'translateY(6px)';
      setTimeout(function () { node.remove(); }, 180);
    }, life);
    return node;
  };

  /* ------------------------------------------------------------- copy */

  function copyValueFromPath(path) {
    var value = U.getPath(PIE.state.record, path);
    return value == null ? '' : String(value);
  }

  function flashCopy(button) {
    if (!button) return;
    var original = button.innerHTML;
    button.classList.add('is-done');
    button.innerHTML = icon('check');
    setTimeout(function () {
      button.classList.remove('is-done');
      button.innerHTML = original;
    }, 1200);
  }

  ui.copyField = function (path, button) {
    var value = copyValueFromPath(path);
    if (!value.trim()) {
      ui.toast('That field is empty', { icon: 'info' });
      return;
    }
    U.copyText(value).then(function () {
      flashCopy(button);
      ui.toast('Copied — ready to paste');
    }).catch(function () {
      ui.toast('The browser blocked the clipboard. Select the text and press Ctrl+C.', { icon: 'info', duration: 4200 });
    });
  };

  function sectionAsText(sectionId) {
    var record = PIE.state.record;
    var section = S.section(sectionId);
    if (!section) return '';
    var lines = [];
    if (section.kind === 'fields') {
      S.pairs(record, sectionId).forEach(function (pair) {
        lines.push(pair.label + ': ' + pair.value.replace(/\n/g, ' '));
      });
    } else if (section.kind === 'list') {
      (record[sectionId] || []).forEach(function (entry) {
        var parts = section.fields.filter(function (f) { return !U.isBlank(entry[f.key]); })
          .map(function (f) { return f.label + ': ' + String(entry[f.key]).replace(/\n/g, ' '); });
        if (parts.length) lines.push('— ' + parts.join(' · '));
      });
    }
    return section.title.toUpperCase() + '\n' + lines.join('\n');
  }

  ui.copySection = function (sectionId) {
    var text = sectionAsText(sectionId);
    if (!text || text.split('\n').length <= 1) {
      ui.toast('This section is empty', { icon: 'info' });
      return;
    }
    U.copyText(text).then(function () {
      ui.toast('Section copied');
    }).catch(function () {
      ui.toast('The browser blocked the clipboard', { icon: 'info' });
    });
  };

  ui.copyEverything = function () {
    var text = PIE.docs.textOf(PIE.state.record, { lang: 'en' });
    U.copyText(text).then(function () {
      ui.toast('The whole record is on the clipboard');
    }).catch(function () {
      ui.toast('The browser blocked the clipboard', { icon: 'info' });
    });
  };

  /* ------------------------------------------------------------- events */

  function findFieldControl(el) {
    return el.closest('.field') && q('input, textarea, select', el.closest('.field'));
  }

  function syncFieldControl(control) {
    if (!control || !control.dataset.path) return;
    U.setPath(PIE.state.record, control.dataset.path, control.value);
    if (control.tagName === 'TEXTAREA') autoGrow(control);
    PIE.app.scheduleSave();
    if (control.dataset.path === 'identity.fullNameEn' || control.dataset.path === 'identity.fullNameBn') {
      ui.updateTitle();
    }
    updateMeta();
    if (els.search.value.trim()) ui.applyFilter(els.search.value);
  }

  function handleAction(action, el) {
    switch (action) {
      case 'copy-field':
        ui.copyField(el.getAttribute('data-path'), el);
        break;
      case 'copy-section':
        ui.copySection(el.getAttribute('data-section'));
        break;
      case 'add-entry':
        PIE.app.addEntry(el.getAttribute('data-section'));
        break;
      case 'remove-entry':
        PIE.app.removeEntry(el.getAttribute('data-section'), Number(el.getAttribute('data-index')));
        break;
      case 'move-entry':
        PIE.app.moveEntry(el.getAttribute('data-section'), Number(el.getAttribute('data-index')), Number(el.getAttribute('data-dir')));
        break;
      case 'pick-image':
        PIE.images.pick(el.getAttribute('data-kind'));
        break;
      case 'crop-image':
        PIE.images.openCrop(el.getAttribute('data-kind'));
        break;
      case 'remove-image':
        PIE.images.remove(el.getAttribute('data-kind'));
        break;
      case 'download-image':
        PIE.images.download(el.getAttribute('data-kind'));
        break;
      case 'backup-json':
        PIE.app.exportJson();
        break;
      case 'open-about':
        ui.openModal('modal-about');
        break;
      default:
        break;
    }
  }

  ui.init = function () {
    if (els.sections) return;
    els = {
      sections: document.getElementById('sections'),
      rail: document.getElementById('rail-nav'),
      title: document.getElementById('record-title'),
      recordId: document.getElementById('record-id'),
      toast: document.getElementById('toast-region'),
      toasts: document.getElementById('toast-region'),
      search: document.getElementById('search'),
      filterBar: document.getElementById('filter-bar'),
      filterText: document.getElementById('filter-text'),
      saveState: document.getElementById('save-state'),
      saveText: document.getElementById('save-text'),
      metaStorage: document.getElementById('meta-storage'),
      metaSaved: document.getElementById('meta-saved'),
      sample: document.getElementById('btn-load-sample')
    };

    document.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        event.preventDefault();
        handleAction(actionEl.getAttribute('data-action'), actionEl);
        return;
      }
      var closeBtn = event.target.closest('[data-close]');
      if (closeBtn) {
        var modal = closeBtn.closest('.modal');
        if (modal) ui.closeModal(modal.id);
        return;
      }
      if (event.target.classList.contains('modal')) {
        ui.closeModal(event.target.id);
        return;
      }
      var railLink = event.target.closest('.rail-link');
      if (railLink) {
        var target = document.getElementById(railLink.getAttribute('data-target'));
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          qa('.rail-link', els.rail).forEach(function (link) {
            link.setAttribute('aria-current', link === railLink ? 'true' : 'false');
          });
        }
      }
    });

    document.addEventListener('input', function (event) {
      if (event.target.matches('[data-path]')) syncFieldControl(event.target);
    });
    document.addEventListener('change', function (event) {
      if (event.target.matches('select[data-path]')) syncFieldControl(event.target);
    });

    els.search.addEventListener('input', function () { ui.applyFilter(els.search.value); });
    document.getElementById('btn-clear-filter').addEventListener('click', function () {
      els.search.value = '';
      ui.applyFilter('');
      els.search.focus();
    });
    document.getElementById('btn-copy-all').addEventListener('click', ui.copyEverything);
    document.getElementById('btn-about').addEventListener('click', function () { ui.openModal('modal-about'); });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && activeModal) {
        event.preventDefault();
        ui.closeModal(activeModal.id);
      }
    });

    // Drag and drop images straight onto a slot.
    document.addEventListener('dragover', function (event) {
      if (event.target.closest && event.target.closest('.image-frame')) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }
    });
    document.addEventListener('drop', function (event) {
      var frame = event.target.closest && event.target.closest('.image-frame');
      if (!frame) return;
      event.preventDefault();
      var file = event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) PIE.images.acceptFile(frame.getAttribute('data-drop'), file);
    });
  };

  ui.el = function (name) { return els[name]; };
  ui.refresh = function () { ui.renderAll(); };
  ui._renderSectionHTML = function (id) {
    var section = S.section(id);
    return section ? renderSection(section) : '';
  };
})();
