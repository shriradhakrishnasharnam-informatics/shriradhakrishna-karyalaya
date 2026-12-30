/*
 * Shriradhakrishnasharnam Informatics — Shriradhakrishna Software Ecosystem
 * Copyright (C) 2026 Shriradhakrishnasharnam Informatics
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * See LICENSE for full AGPLv3 terms and NOTICE for trademark & commercial licensing.
 */

window.ShriradhakrishnaArchive = (function () {
  'use strict';

  const t = (k) => ShriradhakrishnaI18n.t(k);
  let containerEl = null;
  let activeTab = 'extract'; // extract | create | convert
  let currentZip = null;
  let currentZipName = '';
  let zipEntries = [];
  let createQueue = []; // { name, bytes }
  let archiveName = 'shri-archive.zip';
  let compression = 'DEFLATE';
  let convType = 'images-pdf';

  function render() {
    if (!containerEl) containerEl = document.getElementById('view-archive');
    if (!containerEl) return;

    containerEl.innerHTML = `
      <div class="module-header">
        <h1>${ShriradhakrishnaUI.esc(t('archive.title'))}</h1>
      </div>

      <div class="tabs">
        <button type="button" class="tab-btn ${activeTab === 'extract' ? 'active' : ''}" data-ar-tab="extract">${ShriradhakrishnaUI.esc(t('archive.tabExtract'))}</button>
        <button type="button" class="tab-btn ${activeTab === 'create' ? 'active' : ''}" data-ar-tab="create">${ShriradhakrishnaUI.esc(t('archive.tabCreate'))}</button>
        <button type="button" class="tab-btn ${activeTab === 'convert' ? 'active' : ''}" data-ar-tab="convert">${ShriradhakrishnaUI.esc(t('archive.tabConvert'))}</button>
      </div>

      ${activeTab === 'extract' ? `
        <div class="card">
          <div class="row between mb-1">
            <div class="row">
              <button type="button" class="btn btn-primary btn-sm" id="ar-open-zip">${ShriradhakrishnaUI.esc(t('archive.openZip'))}</button>
              <input type="file" id="ar-zip-inp" accept=".zip,.docx,.odt,.xlsx,.pptx,.epub" style="display:none" />
              ${currentZip ? `<span class="badge badge-info">${ShriradhakrishnaUI.esc(currentZipName)} (${zipEntries.length})</span>` : ''}
            </div>
            ${currentZip ? `<button type="button" class="btn btn-sm" id="ar-extract-all">${ShriradhakrishnaUI.esc(t('archive.extractAll'))}</button>` : ''}
          </div>
          ${!currentZip ? `<div class="empty-state">${ShriradhakrishnaUI.esc(t('archive.emptyZip'))}</div>` : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>${ShriradhakrishnaUI.esc(t('common.name'))}</th><th>${ShriradhakrishnaUI.esc(t('common.size'))}</th><th>${ShriradhakrishnaUI.esc(t('common.actions'))}</th></tr></thead>
                <tbody>
                  ${zipEntries.map((e, i) => `
                    <tr>
                      <td class="mono">${e.dir ? '📁 ' : '📄 '}${ShriradhakrishnaUI.esc(e.name)}</td>
                      <td class="muted">${e.dir ? '—' : ShriradhakrishnaUI.formatBytes(e.size)}</td>
                      <td>
                        ${e.dir ? '' : `
                          <button type="button" class="btn btn-sm" data-zip-prev="${i}">${ShriradhakrishnaUI.esc(t('common.preview'))}</button>
                          <button type="button" class="btn btn-sm" data-zip-dl="${i}">${ShriradhakrishnaUI.esc(t('common.download'))}</button>
                        `}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      ` : activeTab === 'create' ? `
        <div class="card">
          <div class="grid-2 mb-1">
            <div>
              <label class="field-label">${ShriradhakrishnaUI.esc(t('archive.archiveName'))}</label>
              <input type="text" id="ar-create-name" class="input" value="${ShriradhakrishnaUI.esc(archiveName)}" />
            </div>
            <div>
              <label class="field-label">${ShriradhakrishnaUI.esc(t('archive.compression'))}</label>
              <select id="ar-comp-sel" class="select">
                <option value="DEFLATE" ${compression === 'DEFLATE' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.compDeflate'))}</option>
                <option value="STORE" ${compression === 'STORE' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.compStore'))}</option>
              </select>
            </div>
          </div>
          <div class="row mb-1">
            <button type="button" class="btn btn-sm" id="ar-add-local">+ ${ShriradhakrishnaUI.esc(t('archive.addLocalFiles'))}</button>
            <input type="file" id="ar-local-inp" multiple style="display:none" />
            <button type="button" class="btn btn-sm" id="ar-add-ws">+ ${ShriradhakrishnaUI.esc(t('archive.addWorkspaceFiles'))}</button>
            <button type="button" class="btn btn-primary btn-sm" id="ar-build-zip" ${createQueue.length ? '' : 'disabled'}>${ShriradhakrishnaUI.esc(t('archive.createZip'))}</button>
          </div>
          ${!createQueue.length ? `<div class="empty-state">${ShriradhakrishnaUI.esc(t('archive.addLocalFiles'))}</div>` : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>${ShriradhakrishnaUI.esc(t('common.name'))}</th><th>${ShriradhakrishnaUI.esc(t('common.size'))}</th><th></th></tr></thead>
                <tbody>
                  ${createQueue.map((q, i) => `
                    <tr>
                      <td class="mono">${ShriradhakrishnaUI.esc(q.name)}</td>
                      <td class="muted">${ShriradhakrishnaUI.formatBytes(q.bytes.length)}</td>
                      <td><button type="button" class="btn btn-sm" data-cq-del="${i}">✕</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      ` : `
        <div class="card">
          <label class="field-label">${ShriradhakrishnaUI.esc(t('archive.convType'))}</label>
          <select id="cv-type-sel" class="select mb-2" style="max-width:460px;">
            <option value="images-pdf" ${convType === 'images-pdf' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convImagesPdf'))}</option>
            <option value="files-zip" ${convType === 'files-zip' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convFilesZip'))}</option>
            <option value="doc-html" ${convType === 'doc-html' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convDocToHtml'))}</option>
            <option value="doc-txt" ${convType === 'doc-txt' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convDocToTxt'))}</option>
            <option value="doc-md" ${convType === 'doc-md' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convDocToMd'))}</option>
            <option value="md-html" ${convType === 'md-html' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convMdToHtml'))}</option>
            <option value="html-md" ${convType === 'html-md' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convHtmlToMd'))}</option>
            <option value="html-txt" ${convType === 'html-txt' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convHtmlToTxt'))}</option>
            <option value="xlsx-csv" ${convType === 'xlsx-csv' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convXlsxToCsv'))}</option>
            <option value="xlsx-json" ${convType === 'xlsx-json' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convXlsxToJson'))}</option>
            <option value="csv-xlsx" ${convType === 'csv-xlsx' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convCsvToXlsx'))}</option>
            <option value="csv-json" ${convType === 'csv-json' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convCsvToJson'))}</option>
            <option value="json-csv" ${convType === 'json-csv' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convJsonToCsv'))}</option>
            <option value="json-xlsx" ${convType === 'json-xlsx' ? 'selected' : ''}>${ShriradhakrishnaUI.esc(t('archive.convJsonToXlsx'))}</option>
          </select>
          <div>
            <input type="file" id="cv-file-inp" class="input" multiple style="max-width:460px;" />
          </div>
          <div class="mt-2">
            <button type="button" class="btn btn-primary" id="cv-run-btn">${ShriradhakrishnaUI.esc(t('archive.convRun'))}</button>
          </div>
        </div>
      `}
    `;

    bindEvents();
  }

  function bindEvents() {
    containerEl.querySelectorAll('[data-ar-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.getAttribute('data-ar-tab'); render(); });
    });

    if (activeTab === 'extract') {
      const zi = document.getElementById('ar-zip-inp');
      document.getElementById('ar-open-zip').addEventListener('click', () => zi.click());
      zi.addEventListener('change', () => { if (zi.files[0]) openZipFile(zi.files[0]); zi.value = ''; });

      const exAll = document.getElementById('ar-extract-all');
      if (exAll) {
        exAll.addEventListener('click', async () => {
          for (const e of zipEntries) {
            if (e.dir) continue;
            const b = await currentZip.getBytes(e.name);
            ShriradhakrishnaUI.downloadBytes(b, e.name.split('/').pop());
          }
          ShriradhakrishnaUI.toast(t('msg.exported'), 'success');
        });
      }

      containerEl.querySelectorAll('[data-zip-dl]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const e = zipEntries[parseInt(btn.getAttribute('data-zip-dl'), 10)];
          const bytes = await currentZip.getBytes(e.name);
          ShriradhakrishnaUI.downloadBytes(bytes, e.name.split('/').pop());
        });
      });

      containerEl.querySelectorAll('[data-zip-prev]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const e = zipEntries[parseInt(btn.getAttribute('data-zip-prev'), 10)];
          const ext = ShriradhakrishnaUI.getExt(e.name);
          const bytes = await currentZip.getBytes(e.name);
          if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
            const url = URL.createObjectURL(new Blob([bytes]));
            ShriradhakrishnaUI.showModal({ title: e.name, wide: true, hideCancel: true, bodyHtml: `<img src="${url}" style="max-width:100%;max-height:70vh;display:block;margin:auto;" />` });
          } else if (['txt', 'md', 'json', 'xml', 'csv', 'html', 'htm', 'js', 'css', 'svg', 'opf', 'ncx'].includes(ext) || bytes.length < 150000) {
            const txt = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
            ShriradhakrishnaUI.showModal({ title: e.name, wide: true, hideCancel: true, bodyHtml: `<pre class="mono" style="white-space:pre-wrap;max-height:65vh;overflow:auto;">${ShriradhakrishnaUI.esc(txt.slice(0, 40000))}</pre>` });
          } else {
            ShriradhakrishnaUI.toast(t('archive.previewUnavailable'), 'info');
          }
        });
      });
    } else if (activeTab === 'create') {
      document.getElementById('ar-create-name').addEventListener('input', (e) => { archiveName = e.target.value; });
      document.getElementById('ar-comp-sel').addEventListener('change', (e) => { compression = e.target.value; });

      const li = document.getElementById('ar-local-inp');
      document.getElementById('ar-add-local').addEventListener('click', () => li.click());
      li.addEventListener('change', async () => {
        for (const f of li.files) {
          const buf = await ShriradhakrishnaUI.readFileAsArrayBuffer(f);
          createQueue.push({ name: f.name, bytes: new Uint8Array(buf) });
        }
        li.value = '';
        render();
      });

      document.getElementById('ar-add-ws').addEventListener('click', async () => {
        const wsFiles = await ShriradhakrishnaDB.listFiles();
        const enc = new TextEncoder();
        wsFiles.forEach((f) => {
          const ext = f.type === 'doc' ? 'html' : (f.type === 'note' ? 'md' : 'json');
          const content = typeof f.content === 'string' ? f.content : JSON.stringify(f.content, null, 2);
          createQueue.push({ name: `${ShriradhakrishnaUI.safeFilename(f.name)}.${ext}`, bytes: enc.encode(content) });
        });
        render();
        ShriradhakrishnaUI.toast(`${wsFiles.length} workspace items added`, 'info');
      });

      containerEl.querySelectorAll('[data-cq-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          createQueue.splice(parseInt(btn.getAttribute('data-cq-del'), 10), 1);
          render();
        });
      });

      document.getElementById('ar-build-zip').addEventListener('click', async () => {
        const zip = ShriZip.create();
        createQueue.forEach((q) => zip.file(q.name, q.bytes));
        const blob = await zip.generate({ compression });
        const name = archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`;
        ShriradhakrishnaUI.downloadBlob(blob, name);
        ShriradhakrishnaUI.toast(t('msg.exported'), 'success');
      });
    } else {
      document.getElementById('cv-type-sel').addEventListener('change', (e) => { convType = e.target.value; });
      document.getElementById('cv-run-btn').addEventListener('click', async () => {
        const files = Array.from(document.getElementById('cv-file-inp').files || []);
        if (!files.length) { ShriradhakrishnaUI.toast(t('msg.needInput'), 'warning'); return; }
        const first = files[0];
        const base = ShriradhakrishnaUI.safeFilename(ShriradhakrishnaUI.baseName(first.name), 'converted');
        try {
          if (convType === 'images-pdf') {
            const blob = await ShriradhakrishnaPdf.imagesToPdf(files);
            ShriradhakrishnaUI.downloadBlob(blob, `${base}-combined.pdf`);
          } else if (convType === 'files-zip') {
            const zip = ShriZip.create();
            for (const f of files) zip.file(f.name, new Uint8Array(await ShriradhakrishnaUI.readFileAsArrayBuffer(f)));
            ShriradhakrishnaUI.downloadBlob(await zip.generate({ compression: 'DEFLATE' }), `${base}.zip`);
          } else if (convType.startsWith('doc-')) {
            const buf = await ShriradhakrishnaUI.readFileAsArrayBuffer(first);
            const html = ShriradhakrishnaUI.getExt(first.name) === 'odt' ? await ShriOOXML.importOdt(buf) : await ShriOOXML.importDocx(buf);
            if (convType === 'doc-html') ShriradhakrishnaUI.downloadText(`<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>${html}</body></html>`, `${base}.html`, 'text/html');
            else if (convType === 'doc-md') ShriradhakrishnaUI.downloadText(ShriradhakrishnaUI.htmlToMarkdown(html), `${base}.md`, 'text/markdown');
            else {
              const div = document.createElement('div');
              div.innerHTML = html;
              ShriradhakrishnaUI.downloadText(div.innerText || div.textContent || '', `${base}.txt`);
            }
          } else if (convType === 'md-html') {
            ShriradhakrishnaUI.downloadText(`<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>${ShriradhakrishnaUI.markdownToHtml(await ShriradhakrishnaUI.readFileAsText(first))}</body></html>`, `${base}.html`, 'text/html');
          } else if (convType === 'html-md') {
            ShriradhakrishnaUI.downloadText(ShriradhakrishnaUI.htmlToMarkdown(ShriradhakrishnaUI.sanitizeHtml(await ShriradhakrishnaUI.readFileAsText(first))), `${base}.md`, 'text/markdown');
          } else if (convType === 'html-txt') {
            const div = document.createElement('div');
            div.innerHTML = ShriradhakrishnaUI.sanitizeHtml(await ShriradhakrishnaUI.readFileAsText(first));
            ShriradhakrishnaUI.downloadText(div.innerText || '', `${base}.txt`);
          } else if (convType === 'xlsx-csv' || convType === 'xlsx-json') {
            const sh = (await ShriOOXML.importXlsx(await ShriradhakrishnaUI.readFileAsArrayBuffer(first)))[0];
            if (convType === 'xlsx-csv') ShriradhakrishnaUI.downloadText(ShriOOXML.toDelimited(sh.rows, ','), `${base}.csv`, 'text/csv');
            else {
              const head = sh.rows[0] || [];
              const objs = sh.rows.slice(1).map((r) => { const o = {}; head.forEach((h, i) => { o[h || `col_${i + 1}`] = r[i] || ''; }); return o; });
              ShriradhakrishnaUI.downloadText(JSON.stringify(objs, null, 2), `${base}.json`, 'application/json');
            }
          } else if (convType === 'csv-xlsx' || convType === 'csv-json') {
            const rows = ShriOOXML.parseDelimited(await ShriradhakrishnaUI.readFileAsText(first), ',');
            if (convType === 'csv-xlsx') ShriradhakrishnaUI.downloadBlob(await ShriOOXML.exportXlsx([{ name: 'Sheet1', rows }]), `${base}.xlsx`);
            else {
              const head = rows[0] || [];
              const objs = rows.slice(1).filter((r) => r.some((x) => x.trim())).map((r) => { const o = {}; head.forEach((h, i) => { o[h || `col_${i + 1}`] = r[i] || ''; }); return o; });
              ShriradhakrishnaUI.downloadText(JSON.stringify(objs, null, 2), `${base}.json`, 'application/json');
            }
          } else if (convType === 'json-csv' || convType === 'json-xlsx') {
            const arr = JSON.parse(await ShriradhakrishnaUI.readFileAsText(first));
            if (!Array.isArray(arr) || !arr.length) throw new Error('JSON must be an array of objects');
            const cols = Array.from(new Set(arr.flatMap((o) => Object.keys(o || {}))));
            const rows = [cols, ...arr.map((o) => cols.map((c) => (o && o[c] != null ? String(o[c]) : '')))];
            if (convType === 'json-csv') ShriradhakrishnaUI.downloadText(ShriOOXML.toDelimited(rows, ','), `${base}.csv`, 'text/csv');
            else ShriradhakrishnaUI.downloadBlob(await ShriOOXML.exportXlsx([{ name: 'Sheet1', rows }]), `${base}.xlsx`);
          }
          ShriradhakrishnaUI.toast(t('msg.exported'), 'success');
        } catch (err) {
          ShriradhakrishnaUI.toast(err.message, 'error');
        }
      });
    }
  }

  async function openZipFile(file) {
    try {
      currentZip = await ShriZip.load(await ShriradhakrishnaUI.readFileAsArrayBuffer(file));
      currentZipName = file.name;
      zipEntries = currentZip.list();
      activeTab = 'extract';
      render();
      ShriradhakrishnaUI.toast(`${t('msg.imported')}: ${file.name}`, 'success');
    } catch (err) {
      ShriradhakrishnaUI.toast(`${t('msg.invalidFile')}: ${err.message}`, 'error');
    }
  }

  return { render, openZipFile };
})();
