/* Headless browser checks for the editor.
   Launches Chrome, drives it over CDP, and stores screenshots in tools/out.
   Run: node tools/browser-check.js [url] */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'out');
const URL = process.argv[2] || 'http://127.0.0.1:8765/';
const PORT = 9333;
const PROFILE = path.join(OUT, 'chrome-profile');

fs.mkdirSync(OUT, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-breakpad',
  '--disable-crash-reporter',
  '--no-crashpad',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + PROFILE,
  '--window-size=1440,1100',
  'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForPort() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return true;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('Chrome did not open the debugging port');
}

async function main() {
  await waitForPort();
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('No page target');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map();
  const errors = [];
  let id = 0;

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + (msg.params.exceptionDetails.text || '') + ' ' +
        (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description).join(' '));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push('log: ' + msg.params.entry.text);
    }
  };

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  const send = (method, params) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params: params || {} }));
  });

  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception && res.exceptionDetails.exception.description));
    return res.result.value;
  };

  const shot = async (name, fullPage) => {
    if (fullPage) {
      const metrics = await send('Page.getLayoutMetrics');
      const height = Math.ceil(metrics.cssContentSize.height);
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: Math.min(height, 12000), deviceScaleFactor: 1, mobile: false });
      await sleep(300);
    }
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!fullPage });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
    console.log('shot:', name);
  };

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    ready = await evaluate(`!!document.getElementById('meta-storage')`);
    if (ready) break;
  }
  if (!ready) {
    const debug = await evaluate(`({ href: location.href, ready: document.readyState, html: document.documentElement.outerHTML.slice(0, 500) })`);
    console.log('PAGE NOT READY:', JSON.stringify(debug, null, 2));
    console.log('errors so far:', errors);
    throw new Error('The editor did not finish loading');
  }
  await sleep(900);

  const summary = await evaluate(`(() => ({
    title: document.title,
    sections: document.querySelectorAll('.section').length,
    fields: document.querySelectorAll('.field').length,
    rail: document.querySelectorAll('.rail-link').length,
    mode: document.querySelector('#meta-storage').textContent,
    save: document.querySelector('#save-text').textContent,
    sampleHidden: document.querySelector('#btn-load-sample').hidden,
    bodyText: document.body.innerText.slice(0, 120)
  }))()`);
  console.log('initial:', JSON.stringify(summary, null, 2));

  await shot('01-empty.png');

  // Load the example record.
  await evaluate(`document.getElementById('btn-load-sample').click()`);
  await sleep(900);
  const loaded = await evaluate(`(() => ({
    title: document.querySelector('#record-title').textContent,
    saved: document.querySelector('#meta-saved').textContent,
    fields: document.querySelectorAll('.field').length,
    entries: document.querySelectorAll('.entry').length,
    photoActions: document.querySelectorAll('.image-actions .btn').length,
    save: document.querySelector('#save-text').textContent,
    storage: document.querySelector('#meta-storage').textContent
  }))()`);
  console.log('loaded:', JSON.stringify(loaded, null, 2));
  await shot('02-filled.png');
  await shot('02-filled-full.png', true);

  // Scroll to the images section and open the export dialog.
  await evaluate(`document.getElementById('section-images').scrollIntoView({block:'start'})`);
  await sleep(500);
  await shot('03-images.png');

  await evaluate(`document.getElementById('btn-export').click()`);
  await sleep(500);
  const exportInfo = await evaluate(`(() => ({
    visible: !document.getElementById('modal-export').hidden,
    templates: document.querySelectorAll('.template-option').length,
    filename: document.getElementById('export-file').textContent
  }))()`);
  console.log('export:', JSON.stringify(exportInfo, null, 2));
  await shot('04-export.png');
  await evaluate(`document.getElementById('modal-export').querySelector('[data-close]').click()`);

  // Search check.
  await evaluate(`(() => {
    const search = document.getElementById('search');
    search.value = 'nusrat';
    search.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(400);
  const searchInfo = await evaluate(`(() => ({
    visibleFields: Array.from(document.querySelectorAll('.field')).filter((f) => !f.hidden && !f.closest('.section').hidden && !(f.closest('.entry') && f.closest('.entry').hidden)).length,
    filterBar: !document.getElementById('filter-bar').hidden,
    filterText: document.getElementById('filter-text').textContent
  }))()`);
  console.log('search:', JSON.stringify(searchInfo, null, 2));
  await shot('05-search.png');

  // Appearance panel, Night preset, then clear the search and check the result.
  await evaluate(`document.getElementById('btn-theme').click()`);
  await sleep(450);
  await evaluate(`(() => { const p = document.querySelector('[data-preset="night"]'); if (p) p.click(); })()`);
  await sleep(350);
  await shot('06-appearance.png');
  await evaluate(`document.querySelector('#modal-appearance [data-close]').click()`);
  await evaluate(`(() => { const s = document.getElementById('search'); s.value=''; s.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await sleep(400);
  await shot('06-dark.png');

  await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
  await sleep(700);
  await shot('07-mobile.png');

  // DOCX + TXT generation in the page, without downloading.
  const docx = await evaluate(`(() => {
    const record = PIE.state.record;
    const doc = PIE.docs.build('biodata', record, {lang:'en', photo:true});
    const bytes = PIE.docx.build(doc);
    return { length: bytes.length, name: doc.filename, txt: PIE.docs.textOf(record,{lang:'en'}).length };
  })()`);
  console.log('docx-in-browser:', JSON.stringify(docx, null, 2));

  // Print root render check.
  const printCheck = await evaluate(`(() => {
    const doc = PIE.docs.build('cv', PIE.state.record, {lang:'en', photo:true});
    document.getElementById('print-root').innerHTML = PIE.docs.renderHTML(doc);
    const root = document.getElementById('print-root');
    return {
      html: root.innerHTML.length,
      imgs: root.querySelectorAll('img').length,
      tables: root.querySelectorAll('table').length,
      sections: root.querySelectorAll('.doc-section').length
    };
  })()`);
  console.log('print-root:', JSON.stringify(printCheck, null, 2));

  console.log('errors:', errors.length ? errors : 'none');
  ws.close();
  chrome.kill();
  process.exit(errors.length ? 1 : 0);
}

main().catch((err) => {
  console.error('CHECK FAILED:', err);
  try { chrome.kill(); } catch (e) { /* ignore */ }
  process.exit(1);
});
