/* Model, document and escaping checks that can run in Node.
   Run: node tools/test-model.js */
'use strict';
const assert = require('assert');
global.window = global.window || {};

require('../assets/js/util.js');
require('../assets/js/schema.js');
require('../assets/js/ui.js');
require('../assets/js/docs.js');
require('../assets/js/docx.js');
require('../assets/js/theme.js');

const PIE = global.window.PIE;
const S = PIE.schema;
const U = PIE.util;
const D = PIE.docs;

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let checks = 0;
function ok(label, condition) {
  checks += 1;
  if (!condition) throw new Error('FAILED: ' + label);
  console.log('ok ' + checks + ' — ' + label);
}

// Normalisation of hostile / partial input.
const weird = S.normalize({
  identity: { fullNameEn: 'Test', fatherName: null, dob: 1990 },
  education: [{ degree: 'BSc', year: 2020 }, null, 'nope'],
  images: { photo: 'data:image/png;base64,AAA', photoW: '640' },
  contact: 'not an object'
});
ok('name kept', weird.identity.fullNameEn === 'Test');
ok('null coerced to empty string', weird.identity.fatherName === '');
ok('number coerced to string', weird.identity.dob === '1990');
ok('contact object rebuilt', typeof weird.contact === 'object' && weird.contact.mobile === '');
ok('list entries normalised', weird.education.length === 3 && weird.education[0].year === '2020');
ok('generated ids', typeof weird.education[1].id === 'string' && weird.education[1].id.length > 0);
ok('image dimensions coerced', weird.images.photoW === 640 && weird.images.photoH === 0);
ok('schema version', weird.schema === S.version);

ok('normalize(null) gives empty record', S.completeness(S.normalize(null)) === 0);
ok('displayName fallback', S.displayName(S.emptyRecord()) === 'Untitled record');

// Every template must build with an empty record and with a filled one.
const empty = S.emptyRecord();
S.templates.forEach((template) => {
  ['en', 'bn'].forEach((lang) => {
    const doc = D.build(template.id, empty, { lang, photo: true });
    ok(`${template.id}/${lang} builds with empty record`, doc.blocks.length > 0);
    const html = D.renderHTML(doc);
    ok(`${template.id}/${lang} HTML non-empty`, html.indexOf('doc-head') !== -1);
    const bytes = PIE.docx.build(doc);
    ok(`${template.id}/${lang} DOCX builds`, bytes.length > 500);
    const txt = D.textOf(empty, { lang });
    ok(`${template.id}/${lang} text builds`, txt.length > 0);
  });
});

// Escaping: values must never become markup.
const evil = S.emptyRecord();
evil.identity.fullNameEn = '<img src=x onerror=alert(1)>';
evil.identity.fatherName = 'A & B "quoted" </w:t>';
evil.contact.email = 'x@y.z';
const evilDoc = D.build('biodata', evil, { lang: 'en', photo: false });
const evilHtml = D.renderHTML(evilDoc);
ok('HTML escaped', evilHtml.indexOf('<img src=x') === -1 && evilHtml.indexOf('&lt;img') !== -1);
const evilDocx = PIE.docx.build(evilDoc);
const decoded = Buffer.from(evilDocx).toString('utf8');
ok('XML escaped', decoded.indexOf('&lt;img src=x') !== -1 && decoded.indexOf('<img src=x') === -1);
ok('quotes escaped in DOCX', decoded.indexOf('&quot;quoted&quot;') !== -1);

// Photo support and unsupported photo handling.
const withPhoto = S.normalize(empty);
withPhoto.identity.fullNameEn = 'Photo Test';
withPhoto.images.photo = PNG;
withPhoto.images.photoW = 1;
withPhoto.images.photoH = 1;
const photoDoc = D.build('cv', withPhoto, { lang: 'en', photo: true });
const photoZip = Buffer.from(PIE.docx.build(photoDoc)).toString('utf8');
ok('PNG photo embedded', photoZip.indexOf('word/media/image1.png') !== -1);
ok('image relationship present', photoZip.indexOf('rIdImg') !== -1);

const withSignature = S.normalize(withPhoto);
withSignature.images.signature = PNG;
withSignature.images.signatureW = 600;
withSignature.images.signatureH = 150;
const signatureDoc = D.build('biodata', withSignature, { lang: 'en', photo: true });
const signatureHtml = D.renderHTML(signatureDoc);
ok('signature in print HTML', signatureHtml.indexOf('alt="Signature"') !== -1);
const signatureZip = Buffer.from(PIE.docx.build(signatureDoc)).toString('utf8');
ok('signature PNG embedded', signatureZip.indexOf('word/media/image2.png') !== -1);
ok('signature relationship present', signatureZip.indexOf('rIdSig') !== -1);
ok('both image relationships', signatureZip.indexOf('rIdImg') !== -1 && signatureZip.indexOf('rIdSig') !== -1);

const webp = S.normalize(withPhoto);
webp.images.photo = 'data:image/webp;base64,AAAA';
const webpDoc = D.build('cv', webp, { lang: 'en', photo: true });
const webpBytes = PIE.docx.build(webpDoc);
const webpZip = Buffer.from(webpBytes).toString('utf8');
ok('unsupported photo dropped', webpZip.indexOf('word/media/') === -1);
ok('unsupported photo still builds', webpBytes.length > 500);

// Completeness rises with data.
const emptyPct = S.completeness(empty);
const filled = S.normalize(empty);
filled.identity.fullNameEn = 'A';
filled.contact.mobile = '1';
const filledPct = S.completeness(filled);
ok('completeness increases', filledPct > emptyPct);

// Slugs and filenames.
ok('slug strips path characters', U.slug('../../etc/passwd') === 'etc-passwd');
ok('bangla slug kept', /^[\u0980-\u09FFa-z0-9-]+$/.test(U.slug('আরিফ রহমান')));
ok('filename pattern', /^[a-z0-9\u0980-\u09FF-]+-biodata-\d{4}-\d{2}-\d{2}$/.test(D.build('biodata', filled, {}).filename));

// Interface markup can be rendered without a DOM, which catches template slips.
const uiRecord = S.normalize({
  identity: { fullNameEn: 'Render Test', gender: 'Female' },
  contact: { email: 'render@example.com' },
  images: { photo: 'data:image/png;base64,' + PNG.split(',')[1], photoW: 600, photoH: 750 },
  education: [{ id: 'e1', degree: 'B.Sc.', institution: 'DU', year: '2020' }],
  employment: [{ id: 'j1', organization: 'Acme', position: 'Engineer' }],
  custom: [{ id: 'c1', label: 'Licence', value: 'X-1' }]
});
global.window.PIE.state = { record: uiRecord };
const sectionHtml = S.sections.map((section) => PIE.ui._renderSectionHTML(section.id));
ok('every section renders markup', sectionHtml.every((html) => html.length > 100));
ok('field path present', sectionHtml[0].indexOf('data-path="identity.fullNameEn"') !== -1);
ok('copy button labelled', sectionHtml[0].indexOf('aria-label="Copy Full name"') !== -1);
ok('selected option kept', sectionHtml[0].indexOf('<option value="Female" selected>Female</option>') !== -1);
ok('education entry rendered', sectionHtml[3].indexOf('data-path="education.0.degree"') !== -1);
ok('employment entry rendered', sectionHtml[4].indexOf('data-path="employment.0.position"') !== -1);
ok('custom entry rendered', sectionHtml[7].indexOf('data-path="custom.0.label"') !== -1);
ok('photo preview rendered', sectionHtml[2].indexOf('<img src="data:image/png;base64,') !== -1);
ok('image actions rendered', sectionHtml[2].indexOf('data-action="crop-image"') !== -1);
ok('no undefined in markup', sectionHtml.every((html) => html.indexOf('undefined') === -1));

// Appearance: every preset must be readable, and bad values must fall back.
const T = PIE.theme;
const defaults = T._sanitize(null);
const defaultTokens = T._tokens(defaults);
ok('default text contrast', T._contrast(defaultTokens['--ink'], defaultTokens['--sheet']) >= 4.5);
ok('default accent contrast', T._contrast(defaultTokens['--on-accent'], defaultTokens['--accent']) >= 4.5);

Object.keys(T.presets).forEach((key) => {
  const tokens = T._tokens(T._sanitize({ preset: key }));
  ok(`${key} preset text is readable`, T._contrast(tokens['--ink'], tokens['--sheet']) >= 4.5);
  ok(`${key} preset button text is readable`, T._contrast(tokens['--on-accent'], tokens['--accent']) >= 4.5);
});

const custom = T._sanitize({ background: '#222', sheet: '#fafafa', ink: '#111', accent: '#c40' });
ok('short hex expanded', custom.background === '#222222' && custom.accent === '#cc4400');
ok('custom sanitized', custom.preset === 'custom' && custom.headings === 'serif');
ok('sans heading switches serif token', T._tokens(Object.assign({}, custom, { headings: 'sans' }))['--serif'] === 'var(--sans)');
ok('bad colour falls back', T._sanitize({ sheet: 'not-a-colour' }).sheet === T._sanitize(null).sheet);
ok('appearance keeps headings', T._sanitize({ preset: 'night', headings: 'sans' }).headings === 'sans');

// Applying a theme writes the CSS variables the stylesheet consumes.
const applied = {};
global.document = {
  documentElement: {
    style: {
      setProperty(name, value) { applied[name] = value; },
      removeProperty(name) { delete applied[name]; }
    },
    setAttribute(name, value) { applied['@' + name] = value; }
  }
};
global.localStorage = {
  value: null,
  getItem() { return this.value; },
  setItem(key, value) { this.value = value; }
};
T.setAppearance({ preset: 'night' });
ok('theme applies background', applied['--paper'] === '#101310');
ok('theme sets dark scheme', applied['@data-theme'] === 'dark');
ok('theme derives readable text', T._contrast(applied['--ink'], applied['--sheet']) >= 4.5);
ok('theme persists', String(global.localStorage.value).indexOf('#101310') !== -1);
T.setAppearance({ preset: 'paper', headings: 'sans' });
ok('sans headings token applied', applied['--serif'] === 'var(--sans)');
ok('theme back to light', applied['@data-theme'] === 'light');

console.log('\nAll ' + checks + ' model checks passed.');
