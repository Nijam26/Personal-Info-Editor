/* Personal Info Editor — document model and print rendering.
   One set of blocks feeds three outputs: browser print (PDF), DOCX and TXT.
   Bangla is left as Unicode text so the browser and Word do the shaping. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = PIE.util;
  var S = PIE.schema;
  var docs = (PIE.docs = {});
  var esc = U.escapeHtml;

  var KICKERS = {
    en: { biodata: 'Bio-data', cv: 'Curriculum vitae', sheet: 'Information sheet' },
    bn: { biodata: 'জীবন বৃত্তান্ত', cv: 'জীবনবৃত্তান্ত', sheet: 'তথ্যপত্র' }
  };

  function lang(opts) {
    return (opts && opts.lang === 'bn') ? 'bn' : 'en';
  }

  function label(field, l) {
    return l === 'bn' ? field.labelBn : field.label;
  }

  function sectionName(section, l) {
    return l === 'bn' ? section.titleBn : section.title;
  }

  function tableHead(text, l) {
    return l === 'bn' ? (S.bn.labels[text] || text) : text;
  }

  function contactParts(record) {
    var c = record.contact;
    var parts = [];
    if (!U.isBlank(c.mobile)) parts.push(c.mobile.trim());
    if (!U.isBlank(c.email)) parts.push(c.email.trim());
    if (!U.isBlank(c.website)) parts.push(c.website.trim());
    if (!U.isBlank(c.linkedin)) parts.push('LinkedIn: ' + c.linkedin.trim());
    return parts;
  }

  function photoBlock(record, include) {
    if (!include || !record.images.photo) return null;
    return {
      dataUrl: record.images.photo,
      width: record.images.photoW || 0,
      height: record.images.photoH || 0
    };
  }

  function educationTable(record, l) {
    var entries = (record.education || []).filter(function (entry) {
      return !U.isBlank(entry.degree) || !U.isBlank(entry.institution);
    });
    if (!entries.length) return null;
    var head = ['Degree', 'Institution', 'Year', 'Result'];
    var rows = entries.map(function (entry) {
      return [
        entry.degree || '—',
        entry.institution || '',
        entry.year || '',
        entry.result || ''
      ];
    });
    return {
      type: 'table',
      head: head.map(function (h) { return tableHead(h, l); }),
      rows: rows,
      widths: [34, 38, 12, 16]
    };
  }

  function jobBlocks(record, l) {
    var entries = (record.employment || []).filter(function (entry) {
      return !U.isBlank(entry.position) || !U.isBlank(entry.organization);
    });
    if (!entries.length) return null;
    return {
      type: 'jobs',
      title: l === 'bn' ? S.bn.sections.employment : 'Experience',
      items: entries.map(function (entry) {
        var when = [entry.from, entry.to].filter(function (v) { return !U.isBlank(v); }).join(' — ');
        return {
          title: entry.position || entry.organization || 'Position',
          org: entry.organization || '',
          when: when,
          text: entry.responsibilities || ''
        };
      })
    };
  }

  function displayValue(pair) {
    var value = String(pair.value == null ? '' : pair.value).trim();
    if (pair.field && pair.field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      var date = new Date(value + 'T00:00:00');
      if (!isNaN(date.getTime())) {
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      }
    }
    return value;
  }

  function rowsFor(record, sectionId, l) {
    return S.pairs(record, sectionId).map(function (pair) {
      return [label(pair.field, l), displayValue(pair)];
    });
  }

  /* ------------------------------------------------------------- templates */

  function buildBiodata(record, opts) {
    var l = lang(opts);
    var identity = record.identity;
    var name = identity.fullNameEn || identity.fullNameBn || 'Untitled record';
    var blocks = [{
      type: 'header',
      kicker: KICKERS[l].biodata + (l === 'en' ? ' · personal data sheet' : ''),
      name: name,
      nameBn: identity.fullNameBn && identity.fullNameEn ? identity.fullNameBn : '',
      contact: contactParts(record),
      photo: photoBlock(record, opts.photo)
    }];

    var personal = rowsFor(record, 'identity', l).concat(rowsFor(record, 'contact', l));
    if (personal.length) {
      var personalTitle = sectionName(S.section('identity'), l) + (l === 'bn' ? ' ও ' : ' & ') + sectionName(S.section('contact'), l);
      blocks.push({ type: 'section', title: personalTitle, rows: personal });
    }

    var family = rowsFor(record, 'family', l);
    if (family.length) blocks.push({ type: 'section', title: sectionName(S.section('family'), l), rows: family });

    var education = educationTable(record, l);
    if (education) blocks.push({ type: 'section', title: sectionName(S.section('education'), l), table: education });

    var jobs = jobBlocks(record, l);
    if (jobs) blocks.push(jobs);

    var extra = rowsFor(record, 'extra', l);
    if (extra.length) blocks.push({ type: 'section', title: sectionName(S.section('extra'), l), rows: extra });

    blocks.push({
      type: 'signature',
      left: tableHead('Signature', l),
      right: tableHead('Date', l),
      image: record.images.signature || '',
      width: record.images.signatureW || 0,
      height: record.images.signatureH || 0
    });
    blocks.push({ type: 'note', left: 'Prepared locally · Personal Info Editor', right: U.formatDate(new Date()) });
    return blocks;
  }

  function buildCv(record, opts) {
    var l = lang(opts);
    var identity = record.identity;
    var name = identity.fullNameEn || identity.fullNameBn || 'Untitled record';
    var blocks = [{
      type: 'header',
      kicker: KICKERS[l].cv,
      name: name,
      nameBn: identity.fullNameBn && identity.fullNameEn ? identity.fullNameBn : '',
      contact: contactParts(record),
      photo: photoBlock(record, opts.photo)
    }];

    if (!U.isBlank(record.extra.notes)) {
      blocks.push({
        type: 'paragraph',
        title: tableHead('Summary', l),
        text: record.extra.notes.trim()
      });
    }

    var jobs = jobBlocks(record, l);
    if (jobs) blocks.push(jobs);

    var education = educationTable(record, l);
    if (education) blocks.push({ type: 'section', title: sectionName(S.section('education'), l), table: education });

    var skillRows = [];
    if (!U.isBlank(record.extra.skills)) skillRows.push([tableHead('Skills', l), record.extra.skills.trim()]);
    if (!U.isBlank(record.extra.languages)) skillRows.push([tableHead('Languages', l), record.extra.languages.trim()]);
    if (skillRows.length) blocks.push({ type: 'section', title: l === 'bn' ? 'দক্ষতা ও ভাষা' : 'Skills & languages', rows: skillRows });

    blocks.push({ type: 'note', left: 'Prepared locally · Personal Info Editor', right: U.formatDate(new Date()) });
    return blocks;
  }

  var LIST_WIDTHS = {
    education: [22, 29, 18, 10, 12, 9],
    employment: [24, 20, 13, 13, 30],
    custom: [30, 70]
  };

  function buildSheet(record, opts) {
    var l = lang(opts);
    var identity = record.identity;
    var blocks = [{
      type: 'header',
      kicker: KICKERS[l].sheet,
      name: identity.fullNameEn || identity.fullNameBn || 'Untitled record',
      nameBn: identity.fullNameBn && identity.fullNameEn ? identity.fullNameBn : '',
      contact: contactParts(record),
      photo: photoBlock(record, opts.photo)
    }];

    S.sections.forEach(function (section) {
      if (section.kind === 'images') return;
      if (section.kind === 'fields') {
        var rows = rowsFor(record, section.id, l);
        if (rows.length) blocks.push({ type: 'section', title: sectionName(section, l), rows: rows });
        return;
      }
      if (section.kind === 'list') {
        var list = record[section.id] || [];
        if (!list.length) return;
        var head = section.fields.map(function (f) { return label(f, l); });
        var body = list.map(function (entry) {
          return section.fields.map(function (f) { return String(entry[f.key] || '').replace(/\n+/g, ' ').trim(); });
        });
        blocks.push({
          type: 'table',
          title: sectionName(section, l),
          head: head,
          rows: body,
          widths: LIST_WIDTHS[section.id] || head.map(function () { return Math.round(100 / head.length); })
        });
      }
    });

    blocks.push({ type: 'note', left: 'Prepared locally · Personal Info Editor', right: U.formatDate(new Date()) });
    return blocks;
  }

  var builders = { biodata: buildBiodata, cv: buildCv, sheet: buildSheet };

  docs.build = function (templateId, record, opts) {
    var options = {};
    Object.keys(opts || {}).forEach(function (key) { options[key] = opts[key]; });
    if (options.photo == null) options.photo = true;
    var langCode = lang(options);
    var blocks = (builders[templateId] || buildBiodata)(record, options);
    var name = S.displayName(record);
    var fileBase = U.slug(name) + '-' + templateId + '-' + U.todayISO();
    return {
      template: templateId,
      lang: langCode,
      blocks: blocks,
      filename: fileBase,
      title: S.displayName(record),
      photo: options.photo !== false
    };
  };

  /* ------------------------------------------------------------- print HTML */

  function renderHeader(block) {
    var html = '<header class="doc-head">';
    if (block.photo) {
      html += '<figure class="doc-photo"><img src="' + esc(block.photo.dataUrl) + '" alt=""><figcaption>Photograph</figcaption></figure>';
    }
    html += '<p class="doc-kicker">' + esc(block.kicker) + '</p>';
    html += '<h1>' + esc(block.name) + '</h1>';
    if (block.nameBn) html += '<p class="doc-name-bn">' + esc(block.nameBn) + '</p>';
    if (block.contact.length) {
      html += '<p class="doc-contact">' + block.contact.map(function (part) {
        return '<span>' + esc(part) + '</span>';
      }).join('') + '</p>';
    }
    html += '</header>';
    return html;
  }

  function renderTable(table, title) {
    var html = '';
    if (title) html += '<h2>' + esc(title) + '</h2>';
    html += '<table class="grid"><colgroup>' + (table.widths || []).map(function (w) {
      return '<col style="width:' + Number(w) + '%">';
    }).join('') + '</colgroup><thead><tr>' + table.head.map(function (h) {
      return '<th>' + esc(h) + '</th>';
    }).join('') + '</tr></thead><tbody>';
    table.rows.forEach(function (row) {
      html += '<tr>' + row.map(function (cell) {
        return '<td>' + esc(cell) + '</td>';
      }).join('') + '</tr>';
    });
    html += '</tbody></table>';
    return html;
  }

  function renderBlocks(blocks) {
    return blocks.map(function (block) {
      switch (block.type) {
        case 'header':
          return renderHeader(block);
        case 'section':
          if (block.table) {
            return '<section class="doc-section">' + renderTable(block.table, block.title) + '</section>';
          }
          return '<section class="doc-section"><h2>' + esc(block.title) + '</h2><table class="kv"><tbody>' +
            block.rows.map(function (row) {
              return '<tr><td class="k">' + esc(row[0]) + '</td><td class="v' + (looksBangla(row[1]) ? ' bn' : '') + '">' + esc(row[1]) + '</td></tr>';
            }).join('') + '</tbody></table></section>';
        case 'table':
          return '<section class="doc-section">' +
            (block.title ? '<h2>' + esc(block.title) + '</h2>' : '') +
            renderTable(block, '') + '</section>';
        case 'paragraph':
          return '<section class="doc-section">' +
            (block.title ? '<h2>' + esc(block.title) + '</h2>' : '') +
            '<p class="doc-para">' + esc(block.text) + '</p></section>';
        case 'jobs':
          return '<section class="doc-section"><h2>' + esc(block.title) + '</h2>' +
            block.items.map(function (job) {
              return '<div class="job"><div class="job-head"><p class="job-title">' + esc(job.title) + '</p>' +
                (job.when ? '<span class="job-when">' + esc(job.when) + '</span>' : '') + '</div>' +
                (job.org ? '<p class="job-org">' + esc(job.org) + '</p>' : '') +
                (job.text ? '<p>' + esc(job.text) + '</p>' : '') + '</div>';
            }).join('') + '</section>';
        case 'signature':
          return '<div class="doc-sign">' +
            '<div class="sig">' + (block.image ? '<img src="' + esc(block.image) + '" alt="Signature">' : '') + esc(block.left) + '</div>' +
            '<div class="sig">' + esc(block.right) + '</div></div>';
        case 'note':
          return '<div class="doc-note"><span>' + esc(block.left) + '</span><span>' + esc(block.right) + '</span></div>';
        default:
          return '';
      }
    }).join('');
  }

  function looksBangla(text) {
    return /[\u0980-\u09FF]/.test(String(text || ''));
  }

  docs.renderHTML = function (doc) {
    return '<article class="doc doc--' + esc(doc.template) + '">' + renderBlocks(doc.blocks) + '</article>';
  };

  /* ------------------------------------------------------------- plain text */

  docs.textOf = function (record, opts) {
    var l = lang(opts);
    var lines = [];
    var name = S.displayName(record);
    lines.push(name.toUpperCase());
    if (l === 'bn') lines.push('ব্যক্তিগত তথ্য');
    lines.push(U.formatDate(new Date()));
    lines.push('');

    S.sections.forEach(function (section) {
      if (section.kind === 'images') return;
      var sectionLines = [];
      if (section.kind === 'fields') {
        S.pairs(record, section.id).forEach(function (pair) {
          sectionLines.push(label(pair.field, l) + ': ' + displayValue(pair).replace(/\n/g, ' '));
        });
      } else if (section.kind === 'list') {
        (record[section.id] || []).forEach(function (entry, index) {
          var parts = section.fields.filter(function (f) { return !U.isBlank(entry[f.key]); })
            .map(function (f) { return label(f, l) + ': ' + String(entry[f.key]).replace(/\n/g, ' '); });
          if (parts.length) sectionLines.push((index + 1) + '. ' + parts.join(' | '));
        });
      }
      if (sectionLines.length) {
        lines.push(sectionName(section, l).toUpperCase());
        lines.push(sectionLines.join('\n'));
        lines.push('');
      }
    });

    if (record.images.photo || record.images.signature) {
      lines.push('IMAGES');
      if (record.images.photo) lines.push('Photograph: saved in Personal Info Editor (' + record.images.photoW + '×' + record.images.photoH + ' px)');
      if (record.images.signature) lines.push('Signature: saved in Personal Info Editor (' + record.images.signatureW + '×' + record.images.signatureH + ' px)');
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  };

  /* ------------------------------------------------------------- printing */

  docs.print = function (doc) {
    var root = document.getElementById('print-root');
    root.innerHTML = docs.renderHTML(doc);
    var previousTitle = document.title;
    document.title = doc.filename;

    var images = Array.prototype.slice.call(root.querySelectorAll('img'));
    var loaded = images.map(function (img) {
      if (img.decode) return img.decode().catch(function () { /* keep going */ });
      return Promise.resolve();
    });

    var restore = function () {
      document.title = previousTitle;
    };
    window.addEventListener('afterprint', restore, { once: true });

    return Promise.all(loaded).then(function () {
      return PIE.util.nextFrame().then(function () {
        window.print();
      });
    }).then(function () {
      setTimeout(restore, 4000);
    });
  };

  docs.filenameFor = function (doc, extension) {
    return doc.filename + '.' + extension;
  };
})();
