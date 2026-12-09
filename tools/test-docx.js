/* Build a DOCX sample outside the browser to validate the writer.
   Run: node tools/test-docx.js */
'use strict';
const fs = require('fs');
const path = require('path');

global.window = global.window || {};

require('../assets/js/util.js');
require('../assets/js/schema.js');
require('../assets/js/docs.js');
require('../assets/js/docx.js');

const PIE = global.window.PIE;
const S = PIE.schema;
const U = PIE.util;

const record = S.emptyRecord();
record.createdAt = new Date().toISOString();
record.identity = Object.assign(record.identity, {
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
  passportNo: 'BX0123456'
});
record.contact = Object.assign(record.contact, {
  mobile: '+880 1712 345678',
  email: 'arif.rahman@example.com',
  presentAddress: 'House 14, Road 7, Dhanmondi\nDhaka 1205',
  permanentAddress: 'Village Shalikha, Magura',
  website: 'https://example.com',
  linkedin: 'in/arif-rahman'
});
record.family = Object.assign(record.family, {
  spouseName: 'Elisa Akter',
  spouseOccupation: 'School teacher',
  marriageDate: '2022-11-18',
  children: 'Ayaan Rahman — born 2024'
});
record.extra.notes = 'Software engineer with five years of experience building internal tools and document systems.';
record.extra.skills = 'JavaScript, TypeScript, Python';
record.extra.languages = 'Bangla (native), English (fluent)';
record.education = [
  { id: 'e1', degree: 'B.Sc. in Computer Science & Engineering', institution: 'BUET', board: 'BUET', year: '2019', result: '3.72 / 4.00', group: 'Computer Science' },
  { id: 'e2', degree: 'Higher Secondary Certificate', institution: 'Notre Dame College', board: 'Dhaka', year: '2014', result: 'GPA 5.00', group: 'Science' }
];
record.employment = [
  { id: 'j1', organization: 'Bengal Systems Ltd.', position: 'Software Engineer', from: 'Feb 2021', to: 'Present', responsibilities: 'Maintain the document pipeline.\nMentor junior developers.' }
];
record.custom = [{ id: 'c1', label: 'Driving licence', value: 'DK-1234567' }];

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
record.images.photo = PNG;
record.images.photoW = 300;
record.images.photoH = 360;

record.images.signature = PNG;
record.images.signatureW = 600;
record.images.signatureH = 150;
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });

const doc = PIE.docs.build('biodata', record, { lang: 'en', photo: true });
const bytes = PIE.docx.build(doc);
fs.writeFileSync(path.join(__dirname, 'out', 'biodata.docx'), Buffer.from(bytes));
console.log('biodata.docx written:', bytes.length, 'bytes');

const docBn = PIE.docs.build('sheet', record, { lang: 'bn', photo: false });
fs.writeFileSync(path.join(__dirname, 'out', 'sheet-bn.docx'), Buffer.from(PIE.docx.build(docBn)));
console.log('sheet-bn.docx written');

const cv = PIE.docs.build('cv', record, { lang: 'en', photo: true });
fs.writeFileSync(path.join(__dirname, 'out', 'cv.docx'), Buffer.from(PIE.docx.build(cv)));
console.log('cv.docx written');

const html = PIE.docs.renderHTML(doc);
fs.writeFileSync(path.join(__dirname, 'out', 'biodata.html'), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../../assets/css/print.css"><div class="print-root is-preview">' + html + '</div>');
console.log('biodata.html written');

const text = PIE.docs.textOf(record, { lang: 'en' });
fs.writeFileSync(path.join(__dirname, 'out', 'record.txt'), text);
console.log('record.txt written');

console.log('--- plain text preview ---');
console.log(text.split('\n').slice(0, 14).join('\n'));
