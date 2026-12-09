/* Personal Info Editor — tiny DOCX writer.
   Builds a WordprocessingML package and zips it with stored (uncompressed)
   entries. No libraries: a few hundred lines instead of a megabyte of JS.
   The generated file is standard .docx and opens in Word, LibreOffice and
   Google Docs. Bangla stays real Unicode text. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var U = PIE.util;

  var CONTENT_WIDTH = 9638; // A4 width minus 2 cm margins, in twips

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function textRuns(text) {
    var lines = String(text == null ? '' : text).split('\n');
    return lines.map(function (line, index) {
      return (index ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + esc(line) + '</w:t>';
    }).join('');
  }

  function run(text, props) {
    var p = props || {};
    if (text == null || text === '') return '';
    var rPr = [];
    var font = p.font || 'Georgia';
    if (p.mono) font = 'Cascadia Mono';
    rPr.push('<w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:cs="Nirmala UI"/>');
    if (p.bold) rPr.push('<w:b/>');
    if (p.italic) rPr.push('<w:i/>');
    if (p.caps) rPr.push('<w:caps/>');
    if (p.color) rPr.push('<w:color w:val="' + p.color + '"/>');
    if (p.size) rPr.push('<w:sz w:val="' + Math.round(p.size * 2) + '"/><w:szCs w:val="' + Math.round(p.size * 2) + '"/>');
    if (p.spacing) rPr.push('<w:spacing w:val="' + Math.round(p.spacing) + '"/>');
    return '<w:r><w:rPr>' + rPr.join('') + '</w:rPr>' + textRuns(text) + '</w:r>';
  }

  function para(content, props) {
    var p = props || {};
    var pPr = [];
    if (p.align) pPr.push('<w:jc w:val="' + p.align + '"/>');
    if (p.before != null || p.after != null || p.line) {
      pPr.push('<w:spacing' +
        (p.before != null ? ' w:before="' + p.before + '"' : '') +
        (p.after != null ? ' w:after="' + p.after + '"' : '') +
        (p.line ? ' w:line="' + p.line + '" w:lineRule="auto"' : '') + '/>');
    }
    if (p.keepNext) pPr.push('<w:keepNext/>');
    if (p.borderBottom) {
      pPr.push('<w:pBdr><w:bottom w:val="single" w:sz="' + (p.borderBottom.sz || 4) + '" w:space="4" w:color="' + (p.borderBottom.color || 'CFC9BA') + '"/></w:pBdr>');
    }
    return '<w:p>' + (pPr.length ? '<w:pPr>' + pPr.join('') + '</w:pPr>' : '') + (content || '') + '</w:p>';
  }

  function twipWidths(percentages) {
    return percentages.map(function (pct) {
      return Math.round((CONTENT_WIDTH * Number(pct)) / 100);
    });
  }

  function cellBorders(borders) {
    if (!borders) return '';
    var sides = ['top', 'left', 'bottom', 'right'].map(function (side) {
      var spec = borders[side];
      if (!spec) return '<w:' + side + ' w:val="nil"/>';
      return '<w:' + side + ' w:val="single" w:sz="' + (spec.sz || 4) + '" w:space="0" w:color="' + (spec.color || 'auto') + '"/>';
    });
    return '<w:tcBorders>' + sides.join('') + '</w:tcBorders>';
  }

  function tableCell(content, width, options) {
    var opts = options || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + width + '" w:type="dxa"/>' +
      (opts.valign ? '<w:vAlign w:val="' + opts.valign + '"/>' : '') +
      cellBorders(opts.borders) + '</w:tcPr>' + content + '</w:tc>';
  }

  function tableShell(widths, rows, borders) {
    var grid = widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('');
    var borderXml = '<w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (side) {
        var spec = borders && borders[side];
        if (!spec) return '<w:' + side + ' w:val="nil"/>';
        return '<w:' + side + ' w:val="single" w:sz="' + (spec.sz || 4) + '" w:space="0" w:color="' + (spec.color || 'auto') + '"/>';
      }).join('') + '</w:tblBorders>';
    return '<w:tbl><w:tblPr><w:tblW w:w="' + CONTENT_WIDTH + '" w:type="dxa"/>' +
      '<w:tblLayout w:type="fixed"/>' + borderXml +
      '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="70" w:type="dxa"/>' +
      '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>' +
      '</w:tblPr><w:tblGrid>' + grid + '</w:tblGrid>' + rows.join('') + '</w:tbl>';
  }

  function kvTable(rows) {
    var widths = twipWidths([34, 66]);
    var body = rows.map(function (row, index) {
      var last = index === rows.length - 1;
      var borders = last ? { bottom: null } : { bottom: { sz: 4, color: 'E4DFD2' } };
      return '<w:tr>' +
        tableCell(para(run(row[0], { size: 8.8, color: '4D544C' }), { after: 60 }), widths[0], { borders: borders }) +
        tableCell(para(run(row[1], { size: 10 }), { after: 60 }), widths[1], { borders: borders }) +
        '</w:tr>';
    }).join('');
    return tableShell(widths, [body], null);
  }

  function cellPara(text, opts) {
    var p = opts || {};
    var props = { before: p.before || 0, after: p.after || 0 };
    var content = run(text, { size: p.size || 9.4, bold: p.bold, color: p.color, caps: p.caps, mono: p.mono, spacing: p.spacing, italic: p.italic });
    return para(content, props);
  }

  function gridTable(head, rows, percentages) {
    var widths = twipWidths(percentages);
    var headerRow = '<w:tr>' + head.map(function (label, index) {
      return tableCell(
        cellPara(label, { size: 7.6, bold: true, caps: true, color: '4D544C', mono: true, spacing: 18 }),
        widths[index],
        { borders: { bottom: { sz: 8, color: 'CFC9BA' } } }
      );
    }).join('') + '</w:tr>';
    var bodyRows = rows.map(function (row) {
      return '<w:tr>' + row.map(function (value, index) {
        return tableCell(cellPara(value, { size: 9.4 }), widths[index], {});
      }).join('') + '</w:tr>';
    }).join('');
    return tableShell(widths, [headerRow + bodyRows], {
      top: { sz: 4, color: 'CFC9BA' },
      bottom: { sz: 4, color: 'CFC9BA' },
      insideH: { sz: 4, color: 'E4DFD2' }
    });
  }

  /* ------------------------------------------------------------- blocks */

  function drawingXml(relId, widthEmu, heightEmu, name) {
    return '<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
      '<wp:extent cx="' + widthEmu + '" cy="' + heightEmu + '"/>' +
      '<wp:effectExtent l="0" t="0" r="0" b="0"/>' +
      '<wp:docPr id="' + (relId === 'rIdSig' ? 2 : 1) + '" name="' + name + '"/>' +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="0" name="' + name + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + relId + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + widthEmu + '" cy="' + heightEmu + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';
  }

  function photoRun(photo) {
    if (!photo || !photo.dataUrl) return '';
    var widthEmu = 1080000; // 30 mm
    var heightEmu = 1512000;
    if (photo.width && photo.height) {
      heightEmu = Math.round(widthEmu * (photo.height / photo.width));
      heightEmu = Math.min(heightEmu, 1512000);
    }
    return drawingXml('rIdImg', widthEmu, heightEmu, 'Photograph');
  }

  function signatureImageRun(block) {
    if (!block.image) return '';
    var widthEmu = 1620000; // 45 mm
    var heightEmu = 560000;
    if (block.width && block.height) {
      heightEmu = Math.round(widthEmu * (block.height / block.width));
      heightEmu = Math.min(heightEmu, 520000);
    }
    return drawingXml('rIdSig', widthEmu, heightEmu, 'Signature');
  }

  function headerBlock(block) {
    var left = [];
    left.push(para(run(block.kicker, { size: 7.8, caps: true, color: '4D544C', spacing: 40, mono: true }), { after: 80 }));
    left.push(para(run(block.name, { size: 22, color: '141713' }), { after: 20, line: 260 }));
    if (block.nameBn) left.push(para(run(block.nameBn, { size: 12, color: '4D544C' }), { after: 40 }));
    if (block.contact.length) left.push(para(run(block.contact.join('  ·  '), { size: 9, color: '4D544C' }), { after: 0 }));

    var content;
    if (block.photo && block.photo.dataUrl) {
      var widths = [6888, 2750];
      var leftCell = tableCell(left.join(''), widths[0], {});
      var rightCell = tableCell(
        para('<w:r><w:rPr><w:noProof/></w:rPr>' + photoRun(block.photo) + '</w:r>', { align: 'right', after: 0 }),
        widths[1],
        { valign: 'top' }
      );
      content = tableShell(widths, ['<w:tr>' + leftCell + rightCell + '</w:tr>'], null);
    } else {
      content = left.join('');
    }

    content += para('', { after: 140, borderBottom: { sz: 12, color: '141713' } });
    return content;
  }

  function sectionBlock(block) {
    var out = para(run(block.title, { size: 8.6, bold: true, caps: true, color: '141713', spacing: 32, mono: true }), {
      before: 240, after: 80, keepNext: true, borderBottom: { sz: 4, color: 'CFC9BA' }
    });
    if (block.table) {
      out += gridTable(block.table.head, block.table.rows, block.table.widths || []);
      return out;
    }
    out += kvTable(block.rows);
    return out;
  }

  function jobsBlock(block) {
    var out = para(run(block.title, { size: 8.6, bold: true, caps: true, color: '141713', spacing: 32, mono: true }), {
      before: 240, after: 80, keepNext: true, borderBottom: { sz: 4, color: 'CFC9BA' }
    });
    block.items.forEach(function (job) {
      out += para(
        run(job.title, { size: 11, bold: true }) +
        (job.when ? run('   ' + job.when, { size: 8, color: '4D544C', mono: true }) : ''),
        { before: 120, after: 20, keepNext: true }
      );
      if (job.org) out += para(run(job.org, { size: 9.4, italic: true, color: '4D544C' }), { after: 40, keepNext: true });
      if (job.text) out += para(run(job.text, { size: 9.4, color: '4D544C' }), { after: 100 });
    });
    return out;
  }

  function signatureBlock(block) {
    var widths = [4819, 4819];
    var cells = [block.left, block.right].map(function (label) {
      return '<w:tc><w:tcPr><w:tcW w:w="' + widths[0] + '" w:type="dxa"/>' +
        '<w:tcBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="141713"/></w:tcBorders>' +
        '</w:tcPr>' +
        para(run(label, { size: 7.4, caps: true, color: '4D544C', spacing: 20, mono: true }), { align: 'center', before: 140, after: 0 }) +
        '</w:tc>';
    }).join('');
    var image = block.image
      ? para('<w:r><w:rPr><w:noProof/></w:rPr>' + signatureImageRun(block) + '</w:r>', { before: 120, after: 40 })
      : '';
    return image + para('', { before: image ? 60 : 300 }) +
      '<w:tbl><w:tblPr><w:tblW w:w="' + CONTENT_WIDTH + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
      '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>' +
      '</w:tblPr><w:tblGrid><w:gridCol w:w="' + widths[0] + '"/><w:gridCol w:w="' + widths[1] + '"/></w:tblGrid>' +
      '<w:tr>' + cells + '</w:tr></w:tbl>';
  }

  function noteBlock(block) {
    return para(run(block.left + '   ·   ' + block.right, { size: 6.9, color: '8B9086', mono: true }), {
      before: 260, borderBottom: null, after: 0
    });
  }

  function renderBlocks(blocks) {
    return blocks.map(function (block) {
      switch (block.type) {
        case 'header': return headerBlock(block);
        case 'section': return sectionBlock(block);
        case 'table':
          return para(run(block.title, { size: 8.6, bold: true, caps: true, color: '141713', spacing: 32, mono: true }), {
            before: 240, after: 80, keepNext: true, borderBottom: { sz: 4, color: 'CFC9BA' }
          }) + gridTable(block.head, block.rows, block.widths || []);
        case 'paragraph':
          return (block.title ? para(run(block.title, { size: 8.6, bold: true, caps: true, spacing: 32, mono: true }), {
            before: 240, after: 80, keepNext: true, borderBottom: { sz: 4, color: 'CFC9BA' }
          }) : '') +
            para(run(block.text, { size: 9.8 }), { after: 80 });
        case 'jobs': return jobsBlock(block);
        case 'signature': return signatureBlock(block);
        case 'note': return noteBlock(block);
        default: return '';
      }
    }).join('');
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Nirmala UI" w:eastAsia="Georgia"/>' +
      '<w:sz w:val="21"/><w:szCs w:val="21"/>' +
      '<w:lang w:val="en-GB" w:eastAsia="en-GB" w:bidi="bn-BD"/>' +
      '</w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="270" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
      '</w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '</w:styles>';
  }

  function contentTypes(extensions) {
    var unique = extensions.filter(function (ext, index) {
      return ext && extensions.indexOf(ext) === index;
    });
    var defaults = unique.map(function (ext) {
      return '<Default Extension="' + ext + '" ContentType="image/' + (ext === 'png' ? 'png' : 'jpeg') + '"/>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      defaults +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '</Types>';
  }

  function rootRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '</Relationships>';
  }

  function documentRels(photoExt, signatureExt) {
    var rels = '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    if (photoExt) {
      rels += '<Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.' + photoExt + '"/>';
    }
    if (signatureExt) {
      rels += '<Relationship Id="rIdSig" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.' + signatureExt + '"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      rels +
      '</Relationships>';
  }

  function coreXml(title) {
    var now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(title) + '</dc:title>' +
      '<dc:creator>Personal Info Editor</dc:creator>' +
      '<cp:lastModifiedBy>Personal Info Editor</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified>' +
      '</cp:coreProperties>';
  }

  function documentXml(doc) {
    var photo = null;
    var signature = null;
    doc.blocks.forEach(function (block) {
      if (block.type === 'header' && block.photo && block.photo.dataUrl) photo = block.photo;
      if (block.type === 'signature' && block.image) signature = block;
    });
    var body = renderBlocks(doc.blocks) + '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>';
    var sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>' +
      '<w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>';
    return {
      xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
        '<w:body>' + body + sect + '</w:body></w:document>',
      photo: photo,
      signature: signature
    };
  }

  /* ------------------------------------------------------------- zip */

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(text) { return new TextEncoder().encode(text); }

  function dosDateTime(date) {
    var d = date || new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    var day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time, date: day };
  }

  function zip(files) {
    var chunks = [];
    var central = [];
    var offset = 0;
    var stamp = dosDateTime(new Date());

    files.forEach(function (file) {
      var nameBytes = utf8(file.name);
      var data = file.data;
      var crc = crc32(data);
      var local = new Uint8Array(30 + nameBytes.length + data.length);
      var view = new DataView(local.buffer);
      view.setUint32(0, 0x04034b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 0x0800, true);
      view.setUint16(8, 0, true);
      view.setUint16(10, stamp.time, true);
      view.setUint16(12, stamp.date, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, data.length, true);
      view.setUint32(22, data.length, true);
      view.setUint16(26, nameBytes.length, true);
      view.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);
      chunks.push(local);

      var centralHeader = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, stamp.time, true);
      cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);
      central.push(centralHeader);

      offset += local.length;
    });

    var centralSize = central.reduce(function (sum, chunk) { return sum + chunk.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var total = offset + centralSize + end.length;
    var out = new Uint8Array(total);
    var cursor = 0;
    chunks.concat(central).forEach(function (chunk) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    });
    out.set(end, cursor);
    return out;
  }

  /* ------------------------------------------------------------- public */

  function parseImage(dataUrl) {
    var mime = U.dataUrlMime(dataUrl);
    if (mime !== 'image/png' && mime !== 'image/jpeg') return null;
    var parsed = U.parseDataUrl(dataUrl);
    if (!parsed || !parsed.bytes || !parsed.bytes.length) return null;
    return { bytes: parsed.bytes, ext: mime === 'image/png' ? 'png' : 'jpeg' };
  }

  function copyBlock(block) {
    var copy = {};
    Object.keys(block).forEach(function (key) { copy[key] = block[key]; });
    return copy;
  }

  PIE.docx = {
    build: function (doc) {
      // Only JPEG and PNG images can be embedded. Anything else is dropped
      // rather than producing a corrupt package.
      var photoBytes = null;
      var photoExt = null;
      var signatureBytes = null;
      var signatureExt = null;

      var safeDoc = {
        title: doc.title,
        blocks: doc.blocks.map(function (block) {
          if (block.type === 'header' && block.photo && block.photo.dataUrl) {
            var parsed = parseImage(block.photo.dataUrl);
            if (parsed) {
              photoBytes = parsed.bytes;
              photoExt = parsed.ext;
              return block;
            }
            var noPhoto = copyBlock(block);
            noPhoto.photo = null;
            return noPhoto;
          }
          if (block.type === 'signature' && block.image) {
            var parsedSignature = parseImage(block.image);
            if (parsedSignature) {
              signatureBytes = parsedSignature.bytes;
              signatureExt = parsedSignature.ext;
              return block;
            }
            var noSignature = copyBlock(block);
            noSignature.image = '';
            return noSignature;
          }
          return block;
        })
      };

      var rendered = documentXml(safeDoc);
      var files = [
        { name: '[Content_Types].xml', data: utf8(contentTypes([photoExt, signatureExt])) },
        { name: '_rels/.rels', data: utf8(rootRels()) },
        { name: 'docProps/core.xml', data: utf8(coreXml(doc.title || 'Personal record')) },
        { name: 'word/document.xml', data: utf8(rendered.xml) },
        { name: 'word/styles.xml', data: utf8(stylesXml()) },
        { name: 'word/_rels/document.xml.rels', data: utf8(documentRels(rendered.photo ? photoExt : null, rendered.signature ? signatureExt : null)) }
      ];
      if (rendered.photo && photoBytes) {
        files.push({ name: 'word/media/image1.' + photoExt, data: photoBytes });
      }
      if (rendered.signature && signatureBytes) {
        files.push({ name: 'word/media/image2.' + signatureExt, data: signatureBytes });
      }
      return zip(files);
    },

    // Exposed for tests: the package parts, without zipping.
    _documentXml: documentXml,
    _zip: zip
  };
})();
