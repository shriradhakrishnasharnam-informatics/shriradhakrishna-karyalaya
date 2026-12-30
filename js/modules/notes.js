/*
 * Shriradhakrishnasharnam Informatics — Shriradhakrishna Software Ecosystem
 * Copyright (C) 2026 Shriradhakrishnasharnam Informatics
 * Founder: B. R. Shriradhakrishnasharnam
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * See LICENSE for full AGPLv3 terms and NOTICE for trademark & commercial licensing.
 */

window.ShriradhakrishnaNotes = (function () {
  'use strict';

  const t = (k) => ShriradhakrishnaI18n.t(k);
  const LARGE_JSON_THRESHOLD = 300 * 1024; // 300 KB -> fast raw mode
  const TREE_PAGE_SIZE = 100;

  let containerEl = null;
  let activeTab = 'md'; // md | json
  let splitMode = 'split'; // split | edit | preview
  let currentId = null;
  let noteName = 'Quick Notes';
  let noteTags = 'office, checklist';
  let mdText = `# श्रीराधाकृष्ण कार्यालय — Notes & Checklist

Welcome to the offline **Markdown Studio**!

- [x] Zero telemetry & zero ads
- [x] Local IndexedDB persistence
- [ ] Export workspace JSON backup

> विद्या ददाति विनयं विनयाद्याति पात्रताम्।

| Format | Support |
| --- | --- |
| \`.md\` | Live Preview & Checklists |
| \`.json\` | Non-blocking Web Worker, Lazy Tree, CSV |
| \`.svg\` | 3-Mode SVG Studio & High-DPI PNG Export |
`;

  let jsonText = JSON.stringify({
    app: 'Shriradhakrishna Karyalaya',
    org: 'Shriradhakrishnasharnam Informatics',
    license: 'GNU AGPLv3',
    offlineFirst: true,
    languages: ['hi', 'en', 'sa'],
    modules: [
      { id: 1, name: 'Document Studio', formats: '.docx,.odt,.pdf' },
      { id: 2, name: 'Spreadsheet Workspace', formats: '.xlsx,.csv' },
      { id: 3, name: 'SVG Studio', formats: '.svg,.png' },
    ],
  }, null, 2);
  let jsonFileName = 'shri-data.json';
  let jsonViewMode = 'raw'; // raw | tree
  let jsonStatus = '';
  let jsonErrorLoc = null;
  let jsonBusy = false;
  let parsedRoot = null;
  let worker = null;
  let workerReqId = 0;
  const workerCallbacks = new Map();
  let validateTimer = null;

  function ensureWorker() {
    if (worker) return worker;
    if (typeof Worker === 'undefined') return null;
    try {
      worker = new Worker('./js/workers/json-worker.js');
      worker.onmessage = (e) => {
        const msg = e.data || {};
        const cb = workerCallbacks.get(msg.id);
        if (cb) {
          workerCallbacks.delete(msg.id);
          cb(msg);
        }
      };
      worker.onerror = () => {
        // Fallback gracefully if worker blocked in file:// mode
        worker = null;
        workerCallbacks.forEach((cb) => cb({ ok: false, fallback: true }));
        workerCallbacks.clear();
      };
      return worker;
    } catch (_) {
      return null;
    }
  }

  function runWorkerTask(action, payload) {
    return new Promise((resolve) => {
      const w = ensureWorker();
      if (!w) {
        // Safe local fallback (small files / file:// / Node tests)
        try {
          if (action === 'validate') {
            const p = JSON.parse(payload.text);
            resolve({ ok: true, summary: { kind: Array.isArray(p) ? 'array' : typeof p, count: Array.isArray(p) ? p.length : (p && typeof p === 'object' ? Object.keys(p).length : 1) } });
          } else if (action === 'parse') {
            resolve({ ok: true, parsed: JSON.parse(payload.text) });
          } else if (action === 'format') {
            resolve({ ok: true, text: JSON.stringify(JSON.parse(payload.text), null, 2) });
          } else if (action === 'minify') {
            resolve({ ok: true, text: JSON.stringify(JSON.parse(payload.text)) });
          } else if (action === 'toCsv') {
            const arr = JSON.parse(payload.text);
            if (!Array.isArray(arr) || !arr.length) throw new Error('Expected a non-empty JSON array of objects');
            const cols = Array.from(new Set(arr.flatMap((o) => (o && typeof o === 'object') ? Object.keys(o) : [])));
            const rows = [cols, ...arr.map((o) => cols.map((c) => {
              const v = o ? o[c] : '';
              return typeof v === 'object' ? JSON.stringify(v) : (v == null ? '' : v);
            }))];
            resolve({ ok: true, text: ShriOOXML.toDelimited(rows, ',') });
          } else if (action === 'find') {
            const lower = (payload.text || '').toLowerCase();
            const q = (payload.query || '').toLowerCase();
            const idx = q ? lower.indexOf(q) : -1;
            resolve({ ok: true, count: idx >= 0 ? 1 : 0, firstOffset: idx });
          }
        } catch (err) {
          resolve({ ok: false, error: err.message });
        }
        return;
      }
      const id = ++workerReqId;
      workerCallbacks.set(id, resolve);
      w.postMessage({ id, action, ...payload });
    });
  }

  function updateStatusBanner() {
    const el = document.getElementById('js-status-box');
    if (!el) return;
    if (jsonBusy) {
      el.className = 'alert mb-1';
      el.textContent = 'Processing JSON in background worker…';
      return;
    }
    if (!jsonStatus) {
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.className = `alert ${jsonErrorLoc || /invalid|error/i.test(jsonStatus) ? 'alert-warning' : ''} mb-1`;
    el.textContent = jsonErrorLoc ? `${jsonStatus} (Line ${jsonErrorLoc.line}, Col ${jsonErrorLoc.col})` : jsonStatus;
  }

  // Lazy paginated DOM tree builder (renders ONLY expanded nodes, pages arrays/objects > 100 items)
  function createLazyTreeNode(key, value, depth) {
    const wrap = document.createElement('div');
    wrap.style.paddingLeft = depth > 0 ? '14px' : '0';
    wrap.style.lineHeight = '1.55';
    const isArr = Array.isArray(value);
    const isObj = value !== null && typeof value === 'object';

    const prefix = key !== null ? `<span class="json-key">"${ShriradhakrishnaUI.esc(key)}"</span>: ` : '';
    if (!isObj) {
      let cls = 'json-bool';
      let txt = String(value);
      if (typeof value === 'string') { cls = 'json-str'; txt = `"${ShriradhakrishnaUI.esc(value.length > 260 ? value.slice(0, 260) + '…' : value)}"`; }
      else if (typeof value === 'number') cls = 'json-num';
      wrap.innerHTML = `${prefix}<span class="${cls}">${txt}</span>`;
      return wrap;
    }

    const keys = isArr ? null : Object.keys(value);
    const total = isArr ? value.length : keys.length;
    if (total === 0) {
      wrap.innerHTML = `${prefix}${isArr ? '[]' : '{}'}`;
      return wrap;
    }

    const det = document.createElement('details');
    const sum = document.createElement('summary');
    sum.style.cursor = 'pointer';
    sum.innerHTML = `${prefix}${isArr ? `Array(${total})` : `{${total} keys}`}`;
    det.appendChild(sum);

    const body = document.createElement('div');
    det.appendChild(body);

    let loadedCount = 0;
    let moreBtn = null;

    const loadNextPage = () => {
      const end = Math.min(total, loadedCount + TREE_PAGE_SIZE);
      const frag = document.createDocumentFragment();
      for (let i = loadedCount; i < end; i++) {
        const childKey = isArr ? String(i) : keys[i];
        const childVal = isArr ? value[i] : value[childKey];
        frag.appendChild(createLazyTreeNode(childKey, childVal, depth + 1));
      }
      loadedCount = end;
      if (moreBtn && moreBtn.parentNode) moreBtn.parentNode.removeChild(moreBtn);
      body.appendChild(frag);
      if (loadedCount < total) {
        moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'btn btn-sm mt-1';
        moreBtn.style.marginLeft = '14px';
        moreBtn.textContent = `Load next ${Math.min(TREE_PAGE_SIZE, total - loadedCount)} items (${loadedCount}/${total})`;
        moreBtn.addEventListener('click', loadNextPage);
        body.appendChild(moreBtn);
      }
    };

    det.addEventListener('toggle', () => {
      if (det.open && loadedCount === 0) loadNextPage();
    });
    if (depth === 0) {
      det.open = true;
      loadNextPage();
    }
    wrap.appendChild(det);
    return wrap;
  }

  function render() {
    if (!containerEl) containerEl = document.getElementById('view-notes');
    if (!containerEl) return;

    const isLargeJson = jsonText.length > LARGE_JSON_THRESHOLD;

    containerEl.innerHTML = `
      <div class="module-header">
        <h1>${ShriradhakrishnaUI.esc(t('notes.title'))}</h1>
        <div class="module-actions">
          <button type="button" class="btn btn-sm" id="nt-open-btn">${ShriradhakrishnaUI.esc(t('common.open'))} (.md/.txt/.json/.xml)</button>
          <input type="file" id="nt-file-input" accept=".md,.markdown,.txt,.json,.xml,.csv" style="display:none" />
        </div>
      </div>

      <div class="tabs">
        <button type="button" class="tab-btn ${activeTab === 'md' ? 'active' : ''}" data-nt-tab="md">${ShriradhakrishnaUI.esc(t('notes.tabMd'))}</button>
        <button type="button" class="tab-btn ${activeTab === 'json' ? 'active' : ''}" data-nt-tab="json">${ShriradhakrishnaUI.esc(t('notes.tabJson'))}</button>
      </div>

      ${activeTab === 'md' ? `
        <div class="toolbar">
          <input type="text" id="md-name-inp" class="input input-inline" value="${ShriradhakrishnaUI.esc(noteName)}" style="font-weight:700;" />
          <input type="text" id="md-tags-inp" class="input input-inline" value="${ShriradhakrishnaUI.esc(noteTags)}" placeholder="${ShriradhakrishnaUI.esc(t('notes.tagsPlaceholder'))}" />
          <div class="tool-sep"></div>
          <button type="button" class="tool-btn ${splitMode === 'split' ? 'active' : ''}" data-split="split">${ShriradhakrishnaUI.esc(t('notes.splitView'))}</button>
          <button type="button" class="tool-btn ${splitMode === 'edit' ? 'active' : ''}" data-split="edit">${ShriradhakrishnaUI.esc(t('notes.editOnly'))}</button>
          <button type="button" class="tool-btn ${splitMode === 'preview' ? 'active' : ''}" data-split="preview">${ShriradhakrishnaUI.esc(t('notes.previewOnly'))}</button>
          <div class="tool-sep"></div>
          <button type="button" class="btn btn-sm" id="md-new-btn">${ShriradhakrishnaUI.esc(t('common.new'))}</button>
          <button type="button" class="btn btn-primary btn-sm" id="md-save-btn">${ShriradhakrishnaUI.esc(t('common.save'))}</button>
          <button type="button" class="btn btn-sm" id="md-dl-md">.md</button>
          <button type="button" class="btn btn-sm" id="md-dl-html">.html</button>
          <button type="button" class="btn btn-sm" id="md-dl-txt">.txt</button>
        </div>
        <div class="md-split mode-${splitMode}">
          <div class="md-editor-pane">
            <textarea id="md-textarea" class="textarea md-textarea"></textarea>
          </div>
          <div id="md-preview" class="md-preview">${ShriradhakrishnaUI.markdownToHtml(mdText)}</div>
        </div>
      ` : `
        <div class="toolbar" style="flex-wrap:wrap;gap:0.4rem;">
          <input type="text" id="js-name-inp" class="input input-inline" value="${ShriradhakrishnaUI.esc(jsonFileName)}" style="font-weight:700;max-width:190px;" />
          <button type="button" class="tool-btn" id="js-validate">${ShriradhakrishnaUI.esc(t('notes.validate'))}</button>
          <button type="button" class="tool-btn" id="js-format">${ShriradhakrishnaUI.esc(t('notes.format'))}</button>
          <button type="button" class="tool-btn" id="js-minify">${ShriradhakrishnaUI.esc(t('notes.minify'))}</button>
          <div class="tool-sep"></div>
          <button type="button" class="tool-btn ${jsonViewMode === 'raw' ? 'active' : ''}" id="js-raw-btn">${ShriradhakrishnaUI.esc(t('notes.rawView'))}</button>
          <button type="button" class="tool-btn ${jsonViewMode === 'tree' ? 'active' : ''}" id="js-tree-btn">${ShriradhakrishnaUI.esc(t('notes.treeView'))}</button>
          <div class="tool-sep"></div>
          <input type="search" id="js-find-inp" class="input input-inline" placeholder="Find in JSON…" style="max-width:160px;" />
          <button type="button" class="tool-btn" id="js-find-btn">Find</button>
          <div class="tool-sep"></div>
          <button type="button" class="tool-btn" id="js-to-csv">${ShriradhakrishnaUI.esc(t('notes.jsonToCsv'))}</button>
          <button type="button" class="tool-btn" id="js-from-csv">${ShriradhakrishnaUI.esc(t('notes.csvToJson'))}</button>
          <button type="button" class="btn btn-primary btn-sm" id="js-save-btn">${ShriradhakrishnaUI.esc(t('common.save'))}</button>
          <button type="button" class="btn btn-sm" id="js-copy">${ShriradhakrishnaUI.esc(t('common.copy'))}</button>
          <button type="button" class="btn btn-sm" id="js-dl">.json / .xml</button>
        </div>
        ${isLargeJson ? `<div class="alert mb-1">बड़ी JSON फ़ाइल (${(jsonText.length / 1024).toFixed(0)} KB) — तीव्र संपादन मोड सक्रिय (Non-blocking Web Worker)</div>` : ''}
        <div id="js-status-box" class="alert mb-1" style="${jsonStatus ? '' : 'display:none;'}"></div>
        ${jsonViewMode === 'raw'
          ? `<textarea id="js-textarea" class="textarea md-textarea" spellcheck="false" style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;"></textarea>`
          : `<div id="js-tree-box" class="json-tree" style="max-height:70vh;overflow:auto;"></div>`
        }
      `}
    `;

    // Assign large text directly via .value (avoids synchronous HTML entity escaping & DOM parse stalls!)
    if (activeTab === 'md') {
      const mta = document.getElementById('md-textarea');
      if (mta) mta.value = mdText;
    } else if (jsonViewMode === 'raw') {
      const jta = document.getElementById('js-textarea');
      if (jta) jta.value = jsonText;
    }
    updateStatusBanner();
    bindEvents();
  }

  function bindEvents() {
    containerEl.querySelectorAll('[data-nt-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        activeTab = b.getAttribute('data-nt-tab');
        render();
      });
    });

    const fi = document.getElementById('nt-file-input');
    document.getElementById('nt-open-btn').addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => {
      if (fi.files[0]) openFile(fi.files[0]);
      fi.value = '';
    });

    if (activeTab === 'md') {
      const ta = document.getElementById('md-textarea');
      const prev = document.getElementById('md-preview');
      document.getElementById('md-name-inp').addEventListener('input', (e) => { noteName = e.target.value; });
      document.getElementById('md-tags-inp').addEventListener('input', (e) => { noteTags = e.target.value; });

      const bindCheckboxes = () => {
        prev.querySelectorAll('input[data-md-line]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const idx = parseInt(cb.getAttribute('data-md-line'), 10);
            const lines = mdText.replace(/\r\n/g, '\n').split('\n');
            if (lines[idx] !== undefined) {
              lines[idx] = cb.checked
                ? lines[idx].replace(/\[ \]/, '[x]')
                : lines[idx].replace(/\[[xX]\]/, '[ ]');
              mdText = lines.join('\n');
              ta.value = mdText;
              prev.innerHTML = ShriradhakrishnaUI.markdownToHtml(mdText);
              bindCheckboxes();
            }
          });
        });
      };
      bindCheckboxes();

      ta.addEventListener('input', () => {
        mdText = ta.value;
        prev.innerHTML = ShriradhakrishnaUI.markdownToHtml(mdText);
        bindCheckboxes();
      });

      containerEl.querySelectorAll('[data-split]').forEach((b) => {
        b.addEventListener('click', () => { splitMode = b.getAttribute('data-split'); render(); });
      });

      document.getElementById('md-new-btn').addEventListener('click', newNote);
      document.getElementById('md-save-btn').addEventListener('click', async () => {
        const saved = await ShriradhakrishnaDB.saveFile({
          id: currentId || undefined,
          name: noteName.trim() || t('common.untitled'),
          type: 'note',
          tags: noteTags.split(',').map((s) => s.trim()).filter(Boolean),
          content: mdText,
          size: new TextEncoder().encode(mdText).length,
        });
        currentId = saved.id;
        ShriradhakrishnaUI.toast(t('msg.saved'), 'success');
      });

      document.getElementById('md-dl-md').addEventListener('click', () => ShriradhakrishnaUI.downloadText(mdText, `${ShriradhakrishnaUI.safeFilename(noteName)}.md`, 'text/markdown;charset=utf-8'));
      document.getElementById('md-dl-txt').addEventListener('click', () => ShriradhakrishnaUI.downloadText(mdText, `${ShriradhakrishnaUI.safeFilename(noteName)}.txt`));
      document.getElementById('md-dl-html').addEventListener('click', () => {
        const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${ShriradhakrishnaUI.esc(noteName)}</title></head><body style="max-width:780px;margin:2rem auto;font-family:sans-serif;line-height:1.8;">${ShriradhakrishnaUI.markdownToHtml(mdText)}</body></html>`;
        ShriradhakrishnaUI.downloadText(html, `${ShriradhakrishnaUI.safeFilename(noteName)}.html`, 'text/html;charset=utf-8');
      });
    } else {
      const nameInp = document.getElementById('js-name-inp');
      if (nameInp) nameInp.addEventListener('input', () => { jsonFileName = nameInp.value; });

      const ta = document.getElementById('js-textarea');
      if (ta) {
        ta.addEventListener('input', () => {
          jsonText = ta.value;
          parsedRoot = null;
          if (validateTimer) clearTimeout(validateTimer);
          validateTimer = setTimeout(async () => {
            const trimmed = jsonText.trim();
            if (!trimmed || trimmed.startsWith('<')) return;
            const res = await runWorkerTask('validate', { text: trimmed });
            if (res.ok) {
              jsonErrorLoc = null;
              jsonStatus = `Valid JSON (${res.summary.kind}: ${res.summary.count})`;
            } else {
              jsonErrorLoc = res.loc || null;
              jsonStatus = `${t('notes.invalidSyntax')}: ${res.error}`;
            }
            updateStatusBanner();
          }, 350);
        });
      }

      const treeBox = document.getElementById('js-tree-box');
      if (treeBox) {
        const buildTree = async () => {
          if (!parsedRoot) {
            treeBox.textContent = 'Parsing JSON in background worker…';
            const res = await runWorkerTask('parse', { text: jsonText });
            if (!res.ok) {
              jsonErrorLoc = res.loc || null;
              jsonStatus = `${t('notes.invalidSyntax')}: ${res.error}`;
              updateStatusBanner();
              treeBox.innerHTML = `<div class="alert alert-warning">${ShriradhakrishnaUI.esc(res.error)}</div>`;
              return;
            }
            parsedRoot = res.parsed;
          }
          treeBox.innerHTML = '';
          treeBox.appendChild(createLazyTreeNode(null, parsedRoot, 0));
        };
        buildTree();
      }

      document.getElementById('js-validate').addEventListener('click', async () => {
        const trimmed = jsonText.trim();
        if (trimmed.startsWith('<')) {
          const doc = new DOMParser().parseFromString(trimmed, 'application/xml');
          const err = doc.querySelector('parsererror');
          jsonErrorLoc = null;
          jsonStatus = err ? `${t('notes.invalidSyntax')}: ${err.textContent.slice(0, 120)}` : t('notes.validXml');
          updateStatusBanner();
          return;
        }
        jsonBusy = true; updateStatusBanner();
        const res = await runWorkerTask('validate', { text: trimmed });
        jsonBusy = false;
        if (res.ok) {
          jsonErrorLoc = null;
          jsonStatus = `${t('notes.validJson')} (${res.summary.kind}: ${res.summary.count})`;
        } else {
          jsonErrorLoc = res.loc || null;
          jsonStatus = `${t('notes.invalidSyntax')}: ${res.error}`;
        }
        updateStatusBanner();
      });

      document.getElementById('js-format').addEventListener('click', async () => {
        const trimmed = jsonText.trim();
        if (trimmed.startsWith('<')) {
          jsonText = prettyXml(trimmed);
          jsonErrorLoc = null;
          jsonStatus = t('notes.validXml');
          jsonViewMode = 'raw';
          render();
          return;
        }
        jsonBusy = true; updateStatusBanner();
        const res = await runWorkerTask('format', { text: trimmed });
        jsonBusy = false;
        if (res.ok) {
          jsonText = res.text;
          jsonErrorLoc = null;
          jsonStatus = `${t('notes.validJson')} — formatted`;
        } else {
          jsonErrorLoc = res.loc || null;
          jsonStatus = `${t('notes.invalidSyntax')}: ${res.error}`;
        }
        jsonViewMode = 'raw';
        render();
      });

      document.getElementById('js-minify').addEventListener('click', async () => {
        const trimmed = jsonText.trim();
        if (trimmed.startsWith('<')) {
          jsonText = trimmed.replace(/>\s+</g, '><');
          jsonViewMode = 'raw';
          render();
          return;
        }
        jsonBusy = true; updateStatusBanner();
        const res = await runWorkerTask('minify', { text: trimmed });
        jsonBusy = false;
        if (res.ok) { jsonText = res.text; jsonErrorLoc = null; jsonStatus = 'Minified JSON'; }
        else { jsonErrorLoc = res.loc || null; jsonStatus = `${t('notes.invalidSyntax')}: ${res.error}`; }
        jsonViewMode = 'raw';
        render();
      });

      document.getElementById('js-raw-btn').addEventListener('click', () => { jsonViewMode = 'raw'; render(); });
      document.getElementById('js-tree-btn').addEventListener('click', () => { jsonViewMode = 'tree'; render(); });

      const findBtn = document.getElementById('js-find-btn');
      if (findBtn) {
        findBtn.addEventListener('click', async () => {
          const q = (document.getElementById('js-find-inp').value || '').trim();
          if (!q) return;
          const res = await runWorkerTask('find', { text: jsonText, query: q, limit: 200 });
          if (res.ok) {
            jsonStatus = res.count ? `Found ${res.count} match(es)` : `No match for "${q}"`;
            updateStatusBanner();
            if (ta && res.firstOffset >= 0) {
              ta.focus();
              ta.setSelectionRange(res.firstOffset, res.firstOffset + q.length);
            }
          }
        });
      }

      document.getElementById('js-to-csv').addEventListener('click', async () => {
        jsonBusy = true; updateStatusBanner();
        const res = await runWorkerTask('toCsv', { text: jsonText });
        jsonBusy = false;
        if (res.ok) { jsonText = res.text; jsonErrorLoc = null; jsonStatus = 'JSON → CSV complete'; }
        else { jsonStatus = res.error; }
        jsonViewMode = 'raw';
        render();
      });

      document.getElementById('js-from-csv').addEventListener('click', () => {
        const rows = ShriOOXML.parseDelimited(jsonText, ',').filter((r) => r.some((x) => x.trim() !== ''));
        if (rows.length >= 2) {
          const head = rows[0];
          const objs = rows.slice(1).map((r) => {
            const o = {};
            head.forEach((h, i) => { o[h || `col_${i + 1}`] = r[i] || ''; });
            return o;
          });
          jsonText = JSON.stringify(objs, null, 2);
          jsonStatus = 'CSV → JSON complete';
          jsonViewMode = 'raw';
          render();
        }
      });

      document.getElementById('js-save-btn').addEventListener('click', async () => {
        const saved = await ShriradhakrishnaDB.saveFile({
          id: currentId || undefined,
          name: jsonFileName.trim() || 'shri-data.json',
          type: 'json',
          tags: ['json'],
          content: jsonText,
          size: new TextEncoder().encode(jsonText).length,
        });
        currentId = saved.id;
        ShriradhakrishnaUI.toast(t('msg.saved'), 'success');
      });

      document.getElementById('js-copy').addEventListener('click', () => ShriradhakrishnaUI.copyText(jsonText));
      document.getElementById('js-dl').addEventListener('click', () => {
        const isXml = jsonText.trim().startsWith('<');
        const fn = jsonFileName.trim() || `shri-data.${isXml ? 'xml' : 'json'}`;
        ShriradhakrishnaUI.downloadText(jsonText, fn, isXml ? 'application/xml' : 'application/json');
      });
    }
  }

  function prettyXml(xml) {
    const clean = String(xml || '').replace(/>\s+</g, '><').trim();
    let pad = 0;
    return clean.split(/(?=<)/).map((node) => {
      let indent = 0;
      if (/^<\/\w/.test(node)) pad = Math.max(0, pad - 1);
      else if (/^<\w[^>]*[^\/]>.*$/.test(node) && !/<\/\w+>$/.test(node) && !/^<\?|^<!/.test(node)) indent = 1;
      const line = '  '.repeat(pad) + node;
      pad += indent;
      return line;
    }).join('\n');
  }

  function newNote() {
    currentId = null;
    noteName = 'New Note';
    noteTags = '';
    mdText = '# New Note\n\n';
    activeTab = 'md';
    render();
  }

  async function openFile(file) {
    const ext = ShriradhakrishnaUI.getExt(file.name);
    const text = await ShriradhakrishnaUI.readFileAsText(file);
    currentId = null;
    parsedRoot = null;
    jsonErrorLoc = null;
    if (ext === 'json' || ext === 'xml' || ext === 'csv') {
      jsonText = text;
      jsonFileName = file.name || 'data.json';
      activeTab = 'json';
      jsonViewMode = 'raw'; // Always open fast raw mode immediately!
      jsonStatus = text.length > LARGE_JSON_THRESHOLD
        ? `Opened ${file.name} (${(text.length / 1024).toFixed(0)} KB) in fast mode`
        : `Opened ${file.name}`;
    } else {
      mdText = text;
      noteName = file.name.replace(/\.[^.]+$/, '');
      activeTab = 'md';
    }
    render();
  }

  function loadRecord(rec) {
    if (!rec) return;
    currentId = rec.id;
    parsedRoot = null;
    jsonErrorLoc = null;
    if (rec.type === 'json') {
      jsonText = rec.content || '{}';
      jsonFileName = rec.name || 'data.json';
      activeTab = 'json';
      jsonViewMode = 'raw';
    } else {
      noteName = rec.name || 'Untitled';
      noteTags = (rec.tags || []).join(', ');
      mdText = rec.content || '';
      activeTab = 'md';
    }
    render();
  }

  return { render, newNote, openFile, loadRecord };
})();
