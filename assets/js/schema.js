/* Personal Info Editor — record shape, field definitions and wording.
   Everything the editor knows about a person's record is declared here. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});

  function field(key, label, labelBn, type, extra) {
    var def = {
      key: key,
      label: label,
      labelBn: labelBn,
      type: type || 'text'
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { def[k] = extra[k]; });
    }
    return def;
  }

  var GENDERS = ['', 'Male', 'Female', 'Other'];
  var MARITAL = ['', 'Unmarried', 'Married', 'Divorced', 'Widowed'];
  var BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

  var sections = [
    {
      id: 'identity',
      no: '01',
      title: 'Identity',
      titleBn: 'পরিচয়',
      hint: 'The names and numbers that appear on official forms.',
      kind: 'fields',
      fields: [
        field('fullNameEn', 'Full name', 'পূর্ণ নাম', 'text', { placeholder: 'As printed on your documents', wide: true }),
        field('fullNameBn', 'Full name in Bangla', 'বাংলায় পূর্ণ নাম', 'text', { lang: 'bn', placeholder: 'নথিতে যেভাবে লেখা আছে' }),
        field('nickname', 'Nickname', 'ডাকনাম', 'text', { placeholder: 'Optional' }),
        field('fatherName', 'Father’s name', 'পিতার নাম', 'text'),
        field('motherName', 'Mother’s name', 'মাতার নাম', 'text'),
        field('dob', 'Date of birth', 'জন্ম তারিখ', 'date'),
        field('gender', 'Gender', 'লিঙ্গ', 'select', { options: GENDERS }),
        field('maritalStatus', 'Marital status', 'বৈবাহিক অবস্থা', 'select', { options: MARITAL }),
        field('nationality', 'Nationality', 'জাতীয়তা', 'text', { placeholder: 'Bangladeshi' }),
        field('religion', 'Religion', 'ধর্ম', 'text', { placeholder: 'Optional' }),
        field('bloodGroup', 'Blood group', 'রক্তের গ্রুপ', 'select', { options: BLOOD }),
        field('nid', 'National ID (NID)', 'জাতীয় পরিচয়পত্র নম্বর', 'text', { inputmode: 'numeric' }),
        field('passportNo', 'Passport number', 'পাসপোর্ট নম্বর', 'text', { mono: true }),
        field('birthCertNo', 'Birth certificate number', 'জন্ম নিবন্ধন নম্বর', 'text', { mono: true }),
        field('tin', 'Tax ID (TIN)', 'করদাতা শনাক্তকরণ নম্বর', 'text', { mono: true })
      ]
    },
    {
      id: 'contact',
      no: '02',
      title: 'Contact',
      titleBn: 'যোগাযোগ',
      hint: 'Phone, mail and the two addresses that forms always ask for.',
      kind: 'fields',
      fields: [
        field('mobile', 'Mobile', 'মোবাইল', 'tel', { placeholder: '+880 1XXX XXXXXX', inputmode: 'tel' }),
        field('altMobile', 'Alternate mobile', 'বিকল্প মোবাইল', 'tel', { inputmode: 'tel' }),
        field('email', 'Email', 'ইমেইল', 'email', { placeholder: 'you@example.com', inputmode: 'email' }),
        field('altEmail', 'Alternate email', 'বিকল্প ইমেইল', 'email', { inputmode: 'email' }),
        field('presentAddress', 'Present address', 'বর্তমান ঠিকানা', 'textarea', { rows: 3, wide: true }),
        field('permanentAddress', 'Permanent address', 'স্থায়ী ঠিকানা', 'textarea', { rows: 3, wide: true }),
        field('website', 'Website', 'ওয়েবসাইট', 'url', { placeholder: 'https://' }),
        field('facebook', 'Facebook', 'ফেসবুক', 'text', { placeholder: 'Profile name or link' }),
        field('linkedin', 'LinkedIn', 'লিংকডইন', 'text', { placeholder: 'Profile name or link' })
      ]
    },
    {
      id: 'images',
      no: '03',
      title: 'Photograph & signature',
      titleBn: 'ছবি ও স্বাক্ষর',
      hint: 'Upload once, frame it, and reuse it on every document.',
      kind: 'images'
    },
    {
      id: 'education',
      no: '04',
      title: 'Education',
      titleBn: 'শিক্ষা',
      hint: 'One entry per certificate or degree, newest first is fine.',
      kind: 'list',
      addLabel: 'Add education',
      blankLabel: 'No education entries yet.',
      itemTitle: 'Degree or certificate',
      fields: [
        field('degree', 'Degree / certificate', 'ডিগ্রি / সনদ', 'text', { placeholder: 'B.Sc. in Computer Science' }),
        field('institution', 'Institution', 'প্রতিষ্ঠান', 'text', { placeholder: 'University or college' }),
        field('board', 'Board / university', 'বোর্ড / বিশ্ববিদ্যালয়', 'text'),
        field('year', 'Passing year', 'পাসের সাল', 'text', { inputmode: 'numeric', placeholder: '2024' }),
        field('result', 'Result / GPA', 'ফলাফল / জিপিএ', 'text', { placeholder: '3.75 out of 4.00' }),
        field('group', 'Group / subject', 'গ্রুপ / বিষয়', 'text', { placeholder: 'Science' })
      ]
    },
    {
      id: 'employment',
      no: '05',
      title: 'Employment',
      titleBn: 'কর্মঅভিজ্ঞতা',
      hint: 'Current or most recent position first.',
      kind: 'list',
      addLabel: 'Add position',
      blankLabel: 'No positions added yet.',
      itemTitle: 'Position',
      fields: [
        field('organization', 'Organization', 'প্রতিষ্ঠান', 'text', { placeholder: 'Company or school' }),
        field('position', 'Position', 'পদবি', 'text', { placeholder: 'Job title' }),
        field('from', 'From', 'শুরু', 'text', { placeholder: 'Jan 2021' }),
        field('to', 'To', 'শেষ', 'text', { placeholder: 'Present' }),
        field('responsibilities', 'Responsibilities', 'দায়িত্ব', 'textarea', { rows: 3, wide: true })
      ]
    },
    {
      id: 'family',
      no: '06',
      title: 'Family',
      titleBn: 'পরিবার',
      hint: 'Kept separately because marriage and visa forms ask for it.',
      kind: 'fields',
      fields: [
        field('spouseName', 'Spouse’s name', 'স্বামী / স্ত্রীর নাম', 'text'),
        field('spouseOccupation', 'Spouse’s occupation', 'স্বামী / স্ত্রীর পেশা', 'text'),
        field('marriageDate', 'Marriage date', 'বিবাহের তারিখ', 'date'),
        field('fatherInLaw', 'Father-in-law', 'শ্বশুর', 'text'),
        field('motherInLaw', 'Mother-in-law', 'শাশুড়ি', 'text'),
        field('children', 'Children', 'সন্তান', 'textarea', { rows: 2, wide: true, placeholder: 'Names and dates of birth' })
      ]
    },
    {
      id: 'extra',
      no: '07',
      title: 'Other details',
      titleBn: 'অন্যান্য তথ্য',
      hint: 'Skills, languages and anything else worth keeping.',
      kind: 'fields',
      fields: [
        field('skills', 'Skills', 'দক্ষতা', 'textarea', { rows: 3, wide: true, placeholder: 'One per line, or a short sentence' }),
        field('languages', 'Languages', 'ভাষা', 'text', { placeholder: 'Bangla (native), English (fluent)' }),
        field('hobbies', 'Hobbies', 'শখ', 'text'),
        field('notes', 'Notes / summary', 'নোট / সারসংক্ষেপ', 'textarea', { rows: 4, wide: true, placeholder: 'A short paragraph you can paste into bios or applications' })
      ]
    },
    {
      id: 'custom',
      no: '08',
      title: 'Custom fields',
      titleBn: 'কাস্টম তথ্য',
      hint: 'Anything the fixed fields miss — memberships, licenses, references.',
      kind: 'list',
      addLabel: 'Add field',
      blankLabel: 'No custom fields yet.',
      itemTitle: 'Field',
      fields: [
        field('label', 'Field name', 'তথ্যের নাম', 'text', { placeholder: 'Driving licence' }),
        field('value', 'Value', 'মান', 'textarea', { rows: 2, wide: true, placeholder: 'Number, date or note' })
      ]
    }
  ];

  var byId = {};
  sections.forEach(function (section) { byId[section.id] = section; });

  function imageDefaults() {
    return { photo: '', photoW: 0, photoH: 0, signature: '', signatureW: 0, signatureH: 0 };
  }

  function emptySection(section) {
    if (kindIsList(section)) return [];
    if (section.kind === 'images') return imageDefaults();
    var out = {};
    section.fields.forEach(function (f) { out[f.key] = ''; });
    return out;
  }

  function kindIsList(section) {
    return section.kind === 'list';
  }

  PIE.schema = {
    version: 1,
    sections: sections,
    section: function (id) { return byId[id]; },
    genders: GENDERS,
    marital: MARITAL,
    blood: BLOOD,
    kindIsList: kindIsList,

    emptyRecord: function () {
      var record = {
        schema: PIE.schema.version,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      sections.forEach(function (section) {
        record[section.id] = emptySection(section);
      });
      return record;
    },

    normalize: function (raw) {
      var base = PIE.schema.emptyRecord();
      if (!raw || typeof raw !== 'object') return base;
      base.createdAt = raw.createdAt || base.createdAt;
      base.updatedAt = raw.updatedAt || base.updatedAt;

      sections.forEach(function (section) {
        var incoming = raw[section.id];
        if (section.kind === 'images') {
          var imgs = incoming && typeof incoming === 'object' ? incoming : {};
          Object.keys(imageDefaults()).forEach(function (key) {
            var value = imgs[key];
            if (key === 'photo' || key === 'signature') base.images[key] = typeof value === 'string' ? value : '';
            else base.images[key] = Number(value) > 0 ? Number(value) : 0;
          });
          return;
        }
        if (section.kind === 'list') {
          var list = Array.isArray(incoming) ? incoming : [];
          base[section.id] = list.map(function (item) {
            var clean = {};
            section.fields.forEach(function (f) {
              var v = item ? item[f.key] : '';
              clean[f.key] = typeof v === 'string' ? v : (v == null ? '' : String(v));
            });
            clean.id = (item && item.id) || PIE.util.uid('entry');
            return clean;
          });
          return;
        }
        var values = incoming && typeof incoming === 'object' ? incoming : {};
        section.fields.forEach(function (f) {
          var v = values[f.key];
          base[section.id][f.key] = typeof v === 'string' ? v : (v == null ? '' : String(v));
        });
      });
      return base;
    },

    itemFields: function (sectionId) {
      var section = byId[sectionId];
      return section && section.fields ? section.fields : [];
    },

    /** Flat list of {section, field, path, value} for search, copy and count. */
    entries: function (record) {
      var out = [];
      sections.forEach(function (section) {
        if (section.kind === 'images' || section.kind === 'list') return;
        section.fields.forEach(function (field) {
          out.push({
            section: section,
            field: field,
            path: section.id + '.' + field.key,
            value: record[section.id] ? record[section.id][field.key] : ''
          });
        });
      });
      return out;
    },

    /** Non-empty label/value pairs for a fields section, ready for a document. */
    pairs: function (record, sectionId) {
      var section = byId[sectionId];
      if (!section || section.kind !== 'fields') return [];
      var out = [];
      section.fields.forEach(function (f) {
        var value = (record[sectionId] && record[sectionId][f.key]) || '';
        if (!PIE.util.isBlank(value)) out.push({ label: f.label, labelBn: f.labelBn, field: f, value: String(value).trim() });
      });
      return out;
    },

    completeness: function (record) {
      var total = 0;
      var done = 0;
      sections.forEach(function (section) {
        if (section.kind === 'fields') {
          section.fields.forEach(function (f) {
            total += 1;
            if (!PIE.util.isBlank(record[section.id][f.key])) done += 1;
          });
        } else if (section.kind === 'images') {
          total += 2;
          if (record.images.photo) done += 1;
          if (record.images.signature) done += 1;
        } else if (section.kind === 'list') {
          total += 1;
          if (Array.isArray(record[section.id]) && record[section.id].length) done += 1;
        }
      });
      return total ? Math.round((done / total) * 100) : 0;
    },

    displayName: function (record) {
      var name = (record.identity.fullNameEn || '').trim() || (record.identity.fullNameBn || '').trim();
      return name || 'Untitled record';
    },

    hasAnything: function (record) {
      return PIE.schema.completeness(record) > 0;
    },

    templates: [
      {
        id: 'biodata',
        name: 'Bio-data',
        bn: 'জীবন বৃত্তান্ত',
        desc: 'Formal personal data sheet with photo, family and education. For marriage, visa and official files.',
        note: 'Photo · personal details · family · education'
      },
      {
        id: 'cv',
        name: 'Curriculum vitae',
        bn: 'সিভি',
        desc: 'A clean two-page CV: summary, experience, education and skills, headed by your contact line.',
        note: 'Photo · summary · experience · education · skills'
      },
      {
        id: 'sheet',
        name: 'Information sheet',
        bn: 'তথ্যপত্র',
        desc: 'Every saved field in one plain list, made for copying into other forms and applications.',
        note: 'All fields · no photo required'
      }
    ],

    /** Bangla wording used by documents and the UI where it matters. */
    bn: {
      sections: {
        identity: 'পরিচয়',
        contact: 'যোগাযোগ',
        images: 'ছবি ও স্বাক্ষর',
        education: 'শিক্ষা',
        employment: 'কর্মঅভিজ্ঞতা',
        family: 'পরিবার',
        extra: 'অন্যান্য তথ্য',
        custom: 'কাস্টম তথ্য'
      },
      titles: {
        biodata: 'জীবন বৃত্তান্ত',
        cv: 'জীবনবৃত্তান্ত',
        sheet: 'ব্যক্তিগত তথ্যপত্র'
      },
      labels: {
        'Personal details': 'ব্যক্তিগত তথ্য',
        'Contact': 'যোগাযোগ',
        'Family': 'পরিবার',
        'Education': 'শিক্ষা',
        'Experience': 'কর্মঅভিজ্ঞতা',
        'Skills': 'দক্ষতা',
        'Languages': 'ভাষা',
        'Summary': 'সারসংক্ষেপ',
        'Signature': 'স্বাক্ষর',
        'Date': 'তারিখ',
        'Name': 'নাম',
        'Degree': 'ডিগ্রি',
        'Institution': 'প্রতিষ্ঠান',
        'Year': 'সাল',
        'Result': 'ফলাফল',
        'Position': 'পদবি',
        'Organization': 'প্রতিষ্ঠান'
      }
    }
  };
})();
