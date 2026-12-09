/* Personal Info Editor — application shell.
   Loads the local record, keeps it saved, and wires the toolbar and exports. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = PIE.util;
  var S = PIE.schema;

  var state = (PIE.state = { record: null });
  var saveTimer = null;
  var saveChain = Promise.resolve();
  var saveErrorShown = false;
  var exportTemplate = 'biodata';
  var wired = false;
  var els = {};

  function el(id) { return document.getElementById(id); }

  /* ------------------------------------------------------------- saving */

  function setSaving() {
    PIE.ui.setSaveState('saving', 'Saving…');
  }

  function saveNow() {
    if (!state.record) return Promise.resolve(false);
    clearTimeout(saveTimer);
    saveTimer = null;
    var record = state.record;
    record.updatedAt = new Date().toISOString();
    setSaving();
    saveChain = saveChain.then(function () {
      return PIE.store.save(record);
    }).then(function () {
      PIE.ui.setSaveState('saved', 'Saved ' + U.formatTime(new Date()));
      PIE.ui.updateMeta();
      saveErrorShown = false;
      return true;
    }).catch(function (err) {
      PIE.ui.setSaveState('error', 'Not saved');
      PIE.ui.updateMeta();
      if (!saveErrorShown) {
        saveErrorShown = true;
        PIE.ui.toast('This browser is not storing data. Download a JSON backup now.', { icon: 'info', duration: 6000 });
      }
      console.error('Save failed', err);
      return false;
    });
    return saveChain;
  }

  function scheduleSave(immediate) {
    if (!state.record) return;
    if (immediate) {
      saveNow();
      return;
    }
    setSaving();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 650);
  }

  /* ------------------------------------------------------------- entries */

  function addEntry(sectionId) {
    var section = S.section(sectionId);
    if (!section || section.kind !== 'list') return;
    var entry = { id: U.uid('entry') };
    section.fields.forEach(function (field) { entry[field.key] = ''; });
    state.record[sectionId].push(entry);
    PIE.ui.renderSectionById(sectionId);
    scheduleSave();
    var sectionEl = document.getElementById('section-' + sectionId);
    var lastEntry = sectionEl && sectionEl.querySelector('.entry:last-child');
    if (lastEntry) {
      lastEntry.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      var firstInput = lastEntry.querySelector('input, textarea');
      if (firstInput) setTimeout(function () { firstInput.focus(); }, 60);
    }
  }

  function removeEntry(sectionId, index) {
    var list = state.record[sectionId];
    if (!Array.isArray(list) || !list[index]) return;
    var removed = list[index];
    list.splice(index, 1);
    PIE.ui.renderSectionById(sectionId);
    scheduleSave();
    PIE.ui.toast('Entry removed', {
      actionLabel: 'Undo',
      duration: 6000,
      onAction: function () {
        list.splice(index, 0, removed);
        PIE.ui.renderSectionById(sectionId);
        scheduleSave(true);
      }
    });
  }

  function moveEntry(sectionId, index, direction) {
    var list = state.record[sectionId];
    if (!Array.isArray(list)) return;
    var next = index + direction;
    if (next < 0 || next >= list.length) return;
    var item = list.splice(index, 1)[0];
    list.splice(next, 0, item);
    PIE.ui.renderSectionById(sectionId);
    scheduleSave();
  }

  /* ------------------------------------------------------------- exports */

  function selectedTemplate() {
    var input = document.querySelector('input[name="export-template"]:checked');
    return input ? input.value : 'biodata';
  }

  function renderTemplates() {
    var list = el('template-list');
    list.innerHTML = S.templates.map(function (template) {
      return '<label class="template-option">' +
        '<input type="radio" name="export-template" value="' + template.id + '"' + (template.id === exportTemplate ? ' checked' : '') + '>' +
        '<span class="template-card">' +
          '<strong>' + U.escapeHtml(template.name) + '</strong>' +
          '<span class="bn" lang="bn">' + U.escapeHtml(template.bn) + '</span>' +
          '<small>' + U.escapeHtml(template.desc) + '</small>' +
          '<span class="template-note">' + U.escapeHtml(template.note) + '</span>' +
        '</span>' +
      '</label>';
    }).join('');
    list.querySelectorAll('input[name="export-template"]').forEach(function (input) {
      input.addEventListener('change', function () {
        exportTemplate = input.value;
        updateExportPreview();
      });
    });
  }

  function currentDoc() {
    return PIE.docs.build(exportTemplate, state.record, {
      lang: el('export-lang').value,
      photo: el('export-photo').checked
    });
  }

  function updateExportPreview() {
    var doc = currentDoc();
    el('export-file').textContent = doc.filename + ' · PDF, DOCX, TXT or JSON';
    var photoToggle = el('export-photo');
    var hasPhoto = !!state.record.images.photo;
    photoToggle.disabled = !hasPhoto;
    photoToggle.parentElement.title = hasPhoto ? '' : 'Save a photograph in section 03 first';
    if (!hasPhoto) photoToggle.checked = false;
  }

  function openExport() {
    exportTemplate = exportTemplate || 'biodata';
    renderTemplates();
    el('export-lang').value = 'en';
    el('export-photo').checked = !!state.record.images.photo;
    updateExportPreview();
    PIE.ui.openModal('modal-export');
  }

  function exportJson() {
    var payload = {
      app: 'personal-info-editor',
      schema: S.version,
      exportedAt: new Date().toISOString(),
      appearance: PIE.theme.getAppearance(),
      record: state.record
    };
    var filename = U.slug(S.displayName(state.record)) + '-backup-' + U.todayISO() + '.json';
    U.download(filename, JSON.stringify(payload, null, 2), 'application/json');
    PIE.ui.toast('JSON backup downloaded — keep it somewhere safe', { duration: 4000 });
    PIE.ui.closeModal('modal-export');
  }

  function exportAs(format) {
    if (!state.record) return;
    if (format === 'json') {
      exportJson();
      return;
    }
    if (!S.hasAnything(state.record)) {
      PIE.ui.toast('Add a few details first — a document needs something to print', { icon: 'info', duration: 4200 });
      return;
    }
    var doc = currentDoc();
    if (format === 'print') {
      PIE.ui.closeAllModals();
      PIE.docs.print(doc).then(function () {
        PIE.ui.toast('In the print dialog, choose “Save as PDF”', { icon: 'info', duration: 5200 });
      });
      return;
    }
    if (format === 'docx') {
      try {
        var bytes = PIE.docx.build(doc);
        U.download(doc.filename + '.docx', new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        PIE.ui.toast('Word document downloaded');
        PIE.ui.closeModal('modal-export');
      } catch (err) {
        console.error(err);
        PIE.ui.toast('The Word file could not be built — try the PDF version', { icon: 'info', duration: 4200 });
      }
      return;
    }
    if (format === 'txt') {
      var text = PIE.docs.textOf(state.record, { lang: el('export-lang').value });
      U.download(doc.filename + '.txt', text, 'text/plain;charset=utf-8');
      PIE.ui.toast('Text file downloaded');
      PIE.ui.closeModal('modal-export');
    }
  }

  /* ------------------------------------------------------------- import */

  function importFromFile(file) {
    if (!file) return;
    U.readFileAsText(file).then(function (text) {
      var parsed;
      try { parsed = JSON.parse(text); } catch (err) { throw new Error('That file is not valid JSON.'); }
      var candidate = parsed && parsed.record ? parsed.record : parsed;
      if (!candidate || typeof candidate !== 'object' || (!candidate.identity && !candidate.contact)) {
        throw new Error('This JSON does not look like a Personal Info Editor backup.');
      }
      var restored = S.normalize(candidate);
      return PIE.ui.confirm({
        eyebrow: 'Restore backup',
        title: 'Replace this record?',
        text: 'The backup ' + (file.name || 'file') + ' will replace everything currently in this browser. Download a backup of the current record first if you are unsure.',
        okLabel: 'Replace with backup'
      }).then(function (ok) {
        if (!ok) return;
        state.record = restored;
        if (parsed && parsed.appearance) PIE.theme.setAppearance(parsed.appearance);
        PIE.ui.renderAll();
        scheduleSave(true);
        PIE.ui.toast('Backup restored');
      });
    }).catch(function (err) {
      PIE.ui.toast(err.message || 'The backup could not be read', { icon: 'info', duration: 5000 });
    }).finally(function () {
      el('file-import').value = '';
    });
  }

  /* ------------------------------------------------------------- sample */

  function sampleRecord() {
    var record = S.emptyRecord();
    record.identity = {
      fullNameEn: 'Arif Rahman',
      fullNameBn: 'আরিফ রহমান',
      nickname: 'Arif',
      fatherName: 'Abdul Rahman',
      motherName: 'Rokeya Begum',
      dob: '1996-04-12',
      gender: 'Male',
      maritalStatus: 'Married',
      nationality: 'Bangladeshi',
      religion: 'Islam',
      bloodGroup: 'B+',
      nid: '1234567890123',
      passportNo: 'BX0123456',
      birthCertNo: '19961234567890123',
      tin: ''
    };
    record.contact = {
      mobile: '+880 1712 345678',
      altMobile: '',
      email: 'arif.rahman@example.com',
      altEmail: '',
      presentAddress: 'House 14, Road 7, Dhanmondi\nDhaka 1205',
      permanentAddress: 'Village Shalikha, Post Shalikha\nUpazila Shalikha, Magura',
      website: 'https://example.com',
      facebook: 'arif.rahman',
      linkedin: 'in/arif-rahman'
    };
    record.family = {
      spouseName: 'Elisa Akter',
      spouseOccupation: 'School teacher',
      marriageDate: '2022-11-18',
      fatherInLaw: 'Moinul Islam',
      motherInLaw: 'Salma Begum',
      children: 'Ayaan Rahman — born 2024'
    };
    record.extra = {
      skills: 'JavaScript, TypeScript, Python\nDocument automation and data cleanup',
      languages: 'Bangla (native), English (fluent)',
      hobbies: 'Reading, cycling',
      notes: 'Software engineer with five years of experience building internal tools and document systems. Comfortable working directly with non-technical teams.'
    };
    record.education = [
      {
        id: U.uid('entry'), degree: 'B.Sc. in Computer Science & Engineering', institution: 'Bangladesh University of Engineering and Technology',
        board: 'BUET', year: '2019', result: '3.72 out of 4.00', group: 'Computer Science'
      },
      {
        id: U.uid('entry'), degree: 'Higher Secondary Certificate', institution: 'Notre Dame College, Dhaka',
        board: 'Dhaka', year: '2014', result: 'GPA 5.00 out of 5.00', group: 'Science'
      }
    ];
    record.employment = [
      {
        id: U.uid('entry'), organization: 'Bengal Systems Ltd.', position: 'Software Engineer',
        from: 'Feb 2021', to: 'Present',
        responsibilities: 'Maintain the internal document pipeline; rebuilt the template engine used by operations teams; mentor two junior developers.'
      }
    ];
    record.custom = [
      { id: U.uid('entry'), label: 'Driving licence', value: 'DK-1234567 (valid to 2029)' }
    ];
    return record;
  }

  function loadSample() {
    var apply = function () {
      state.record = S.normalize(sampleRecord());
      PIE.ui.renderAll();
      scheduleSave(true);
      PIE.ui.toast('Example record loaded — edit or clear it any time');
    };
    if (!S.hasAnything(state.record)) {
      apply();
      return;
    }
    PIE.ui.confirm({
      eyebrow: 'Example record',
      title: 'Replace what is here with an example?',
      text: 'The example shows how the fields and exports look. Anything currently in this browser will be replaced.',
      okLabel: 'Load example'
    }).then(function (ok) { if (ok) apply(); });
  }

  /* ------------------------------------------------------------- reset */

  function resetRecord() {
    PIE.ui.confirm({
      eyebrow: 'Danger zone',
      title: 'Clear this browser’s copy?',
      text: 'Every field, photograph and signature stored in this browser will be deleted. This cannot be undone. A downloaded JSON backup is not affected.',
      okLabel: 'Delete everything',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      PIE.store.clear().then(function () {
        state.record = S.emptyRecord();
        PIE.ui.renderAll();
        scheduleSave(true);
        PIE.ui.closeModal('modal-about');
        PIE.ui.toast('The browser copy was cleared');
      });
    });
  }

  /* ------------------------------------------------------------- init */

  function wire() {
    if (wired) return;
    wired = true;
    el('btn-theme').addEventListener('click', function () {
      PIE.theme.open();
    });
    el('btn-export').addEventListener('click', openExport);
    el('btn-restore').addEventListener('click', function () { el('file-import').click(); });
    el('file-import').addEventListener('change', function () {
      importFromFile(this.files && this.files[0]);
    });
    el('btn-load-sample').addEventListener('click', loadSample);
    el('btn-reset').addEventListener('click', resetRecord);
    el('brand').addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    el('export-lang').addEventListener('change', updateExportPreview);
    el('export-photo').addEventListener('change', updateExportPreview);
    document.querySelectorAll('#modal-export [data-format]').forEach(function (button) {
      button.addEventListener('click', function () {
        exportAs(button.getAttribute('data-format'));
      });
    });

    document.addEventListener('keydown', function (event) {
      var mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      var key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        saveNow().then(function (ok) {
          if (ok) PIE.ui.toast('Saved to this browser');
        });
      } else if (key === 'k') {
        event.preventDefault();
        el('search').focus();
        el('search').select();
      } else if (key === 'e') {
        event.preventDefault();
        openExport();
      }
    });

    el('about-storage').textContent = PIE.store.modeLabel();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && saveTimer) saveNow();
    });
    window.addEventListener('pagehide', function () {
      if (saveTimer) saveNow();
    });
  }

  function boot() {
    PIE.theme.init();
    els = {};

    PIE.store.init().then(function () {
      el('about-storage').textContent = PIE.store.modeLabel();
    }).then(function () {
      return PIE.store.load();
    }).then(function (raw) {
      state.record = S.normalize(raw);
      PIE.ui.init();
      PIE.images.init();
      PIE.ui.renderAll();
      wire();
      PIE.ui.updateMeta();
      PIE.ui.setSaveState('saved', raw ? 'Restored' : 'Ready');

      if (PIE.store.mode === 'memory') {
        PIE.ui.toast('This browser is blocking local storage. Use Chrome, Edge or Firefox, or serve the folder from a local server.', { icon: 'info', duration: 7000 });
      }
    }).catch(function (err) {
      console.error('Could not start the editor', err);
      var fallback = S.emptyRecord();
      state.record = fallback;
      PIE.ui.init();
      PIE.images.init();
      PIE.ui.renderAll();
      wire();
      PIE.ui.setSaveState('error', 'Storage unavailable');
      PIE.ui.toast('Local storage is unavailable. The editor works, but data will not survive a refresh.', { icon: 'info', duration: 7000 });
    });
  }

  PIE.app = {
    boot: boot,
    scheduleSave: scheduleSave,
    saveNow: saveNow,
    addEntry: addEntry,
    removeEntry: removeEntry,
    moveEntry: moveEntry,
    exportJson: exportJson,
    loadSample: loadSample
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
