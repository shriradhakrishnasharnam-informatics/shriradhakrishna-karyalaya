/*
 * Shriradhakrishnasharnam Informatics — Shriradhakrishna Software Ecosystem
 * Copyright (C) 2026 Shriradhakrishnasharnam Informatics
 * Founder: B. R. Shriradhakrishnasharnam
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * See LICENSE for full AGPLv3 terms and NOTICE for trademark & commercial licensing.
 */

window.ShriSvgStudio = (function () {
  'use strict';

  const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F6B5B"/>
      <stop offset="100%" stop-color="#1E3A5F"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="48" fill="url(#bg)"/>
  <circle cx="128" cy="128" r="64" fill="none" stroke="#F2C45A" stroke-width="10"/>
  <path d="M96 128h64M128 96v64" stroke="#FFF6D5" stroke-width="10" stroke-linecap="round"/>
</svg>`;

  let containerEl = null;
  let currentId = null;
  let fileName = 'untitled-vector.svg';
  let svgText = DEFAULT_SVG;
  let viewMode = 'split'; // preview | code | split
  let backdrop = 'checker'; // checker | light | parchment | dark
  let zoomPct = 100;
  let blobUrl = null;
  let xmlStatus = '';
  let debounceTimer = null;

  /**
   * Strict SVG sanitizer stripping active script vectors before export/preview.
   * Visual preview also uses <img src="blob:..."> which disables script execution natively.
   */
  function sanitizeSvgMarkup(raw) {
    let clean = String(raw || '');
    // Remove <script> and <foreignObject> blocks
    clean = clean.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    clean = clean.replace(/<script\b[^>]*\/\s*>/gi, '');
    clean = clean.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '');
    // Remove inline event handler attributes (onload, onclick, onerror, etc.)
    clean = clean.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    // Neutralize javascript: and vbscript: URIs inside href / xlink:href
    clean = clean.replace(/((?:xlink:)?href\s*=\s*["'])\s*(?:javascript|vbscript):[^"']*/gi, '$1#');
    return clean;
  }

  function validateXml(raw) {
    if (typeof DOMParser === 'undefined') return { ok: true, viewBox: '', width: '', height: '' };
    const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
    const err = doc.querySelector('parsererror');
    if (err) {
      return { ok: false, error: (err.textContent || 'XML parse error').slice(0, 160) };
    }
    const root = doc.documentElement;
    return {
      ok: true,
      tag: root ? root.tagName : '',
      viewBox: (root && root.getAttribute('viewBox')) || '',
      width: (root && root.getAttribute('width')) || '',
      height: (root && root.getAttribute('height')) || ''
    };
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

  function updateBlobPreview() {
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (_) {} blobUrl = null; }
    const sanitized = sanitizeSvgMarkup(svgText);
    const info = validateXml(sanitized);
    if (!info.ok) {
      xmlStatus = `XML Error: ${info.error}`;
      return { ok: false, info };
    }
    xmlStatus = `Valid SVG${info.viewBox ? ` • viewBox="${info.viewBox}"` : ''}${info.width ? ` • ${info.width}×${info.height || info.width}` : ''}`;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      blobUrl = URL.createObjectURL(new Blob([sanitized], { type: 'image/svg+xml;charset=utf-8' }));
    }
    return { ok: true, info };
  }

  function backdropCss() {
    if (backdrop === 'light') return 'background:#FFFFFF;';
    if (backdrop === 'parchment') return 'background:#FBF4E4;';
    if (backdrop === 'dark') return 'background:#0F172A;';
    return 'background-color:#e2e8f0;background-image:linear-gradient(45deg,#cbd5e1 25%,transparent 25%),linear-gradient(-45deg,#cbd5e1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#cbd5e1 75%),linear-gradient(-45deg,transparent 75%,#cbd5e1 75%);background-size:20px 20px;background-position:0 0,0 10px,10px -10px,-10px 0;';
  }

  function render() {
    if (!containerEl) containerEl = document.getElementById('view-svg');
    if (!containerEl) return;
    const prev = updateBlobPreview();
    const info = prev.info || {};

    containerEl.innerHTML = `
      <div class="module-header">
        <h1>SVG Studio — वेक्टर चित्र संपादक</h1>
        <div class="module-actions">
          <button type="button" class="btn btn-sm" id="svg-new-btn">+ नया SVG</button>
          <button type="button" class="btn btn-sm" id="svg-open-btn">Open .svg</button>
          <input type="file" id="svg-file-inp" accept=".svg,image/svg+xml" style="display:none" />
          <button type="button" class="btn btn-primary btn-sm" id="svg-save-btn">Save</button>
        </div>
      </div>

      <div class="toolbar" style="flex-wrap:wrap;gap:0.4rem;">
        <input type="text" id="svg-name-inp" class="input input-inline" value="${ShriradhakrishnaUI.esc(fileName)}" style="font-weight:700;min-width:170px;" />
        <button type="button" class="tool-btn ${viewMode === 'preview' ? 'active' : ''}" data-svg-mode="preview">पूर्वावलोकन</button>
        <button type="button" class="tool-btn ${viewMode === 'code' ? 'active' : ''}" data-svg-mode="code">कोड संपादक</button>
        <button type="button" class="tool-btn ${viewMode === 'split' ? 'active' : ''}" data-svg-mode="split">विभाजित दृश्य</button>
        <div class="tool-sep"></div>
        <button type="button" class="tool-btn" id="svg-zoom-out">-</button>
        <span style="font-size:0.85rem;min-width:44px;text-align:center;">${zoomPct}%</span>
        <button type="button" class="tool-btn" id="svg-zoom-in">+</button>
        <button type="button" class="tool-btn" id="svg-zoom-fit">Fit</button>
        <div class="tool-sep"></div>
        <button type="button" class="tool-btn ${backdrop === 'checker' ? 'active' : ''}" data-svg-bg="checker">Checker</button>
        <button type="button" class="tool-btn ${backdrop === 'light' ? 'active' : ''}" data-svg-bg="light">Light</button>
        <button type="button" class="tool-btn ${backdrop === 'parchment' ? 'active' : ''}" data-svg-bg="parchment">Parchment</button>
        <button type="button" class="tool-btn ${backdrop === 'dark' ? 'active' : ''}" data-svg-bg="dark">Dark</button>
        <div class="tool-sep"></div>
        <button type="button" class="tool-btn" id="svg-format-btn">Format XML</button>
        <button type="button" class="tool-btn" id="svg-copy-btn">Copy</button>
        <button type="button" class="tool-btn" id="svg-dl-svg">Download .svg</button>
      </div>

      <div class="toolbar" style="flex-wrap:wrap;gap:0.4rem;margin-top:0.35rem;">
        <label style="font-size:0.8rem;">viewBox: <input type="text" id="svg-vb-inp" class="input input-inline" style="width:130px;" value="${ShriradhakrishnaUI.esc(info.viewBox || '')}" /></label>
        <label style="font-size:0.8rem;">W: <input type="text" id="svg-w-inp" class="input input-inline" style="width:68px;" value="${ShriradhakrishnaUI.esc(info.width || '')}" /></label>
        <label style="font-size:0.8rem;">H: <input type="text" id="svg-h-inp" class="input input-inline" style="width:68px;" value="${ShriradhakrishnaUI.esc(info.height || '')}" /></label>
        <button type="button" class="tool-btn" id="svg-apply-attrs">Apply Size</button>
        <div class="tool-sep"></div>
        <span style="font-size:0.8rem;font-weight:600;">Export PNG:</span>
        <button type="button" class="btn btn-sm" data-svg-png="180">180px</button>
        <button type="button" class="btn btn-sm" data-svg-png="192">192px</button>
        <button type="button" class="btn btn-sm" data-svg-png="512">512px</button>
        <button type="button" class="btn btn-sm" data-svg-png="1024">1024px</button>
      </div>

      <div id="svg-status" class="alert ${prev.ok ? '' : 'alert-warning'} mb-1">${ShriradhakrishnaUI.esc(xmlStatus)}</div>

      <div class="svg-studio-layout mode-${viewMode}">
        ${viewMode !== 'preview' ? `
          <div class="svg-code-pane">
            <textarea id="svg-code-ta" class="textarea md-textarea" spellcheck="false" style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;min-height:420px;"></textarea>
          </div>` : ''}
        ${viewMode !== 'code' ? `
          <div class="svg-preview-pane" id="svg-preview-pane" style="${backdropCss()}">
            ${blobUrl
              ? `<img id="svg-preview-img" src="${blobUrl}" alt="SVG Preview" style="width:${zoomPct}%;max-width:none;height:auto;display:block;margin:auto;object-fit:contain;" />`
              : `<div class="alert alert-warning">Invalid SVG XML — fix errors in Code Editor</div>`}
          </div>` : ''}
      </div>
    `;

    const ta = document.getElementById('svg-code-ta');
    if (ta) ta.value = svgText;
    bindEvents();
  }

  function bindEvents() {
    document.getElementById('svg-new-btn').addEventListener('click', newSvg);
    const fi = document.getElementById('svg-file-inp');
    document.getElementById('svg-open-btn').addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => { if (fi.files[0]) openFile(fi.files[0]); fi.value = ''; });
    document.getElementById('svg-name-inp').addEventListener('input', (e) => { fileName = e.target.value; });

    containerEl.querySelectorAll('[data-svg-mode]').forEach((b) => b.addEventListener('click', () => { viewMode = b.dataset.svgMode; render(); }));
    containerEl.querySelectorAll('[data-svg-bg]').forEach((b) => b.addEventListener('click', () => { backdrop = b.dataset.svgBg; render(); }));
    document.getElementById('svg-zoom-out').addEventListener('click', () => { zoomPct = Math.max(25, zoomPct - 25); render(); });
    document.getElementById('svg-zoom-in').addEventListener('click', () => { zoomPct = Math.min(400, zoomPct + 25); render(); });
    document.getElementById('svg-zoom-fit').addEventListener('click', () => { zoomPct = 100; render(); });

    const ta = document.getElementById('svg-code-ta');
    if (ta) {
      ta.addEventListener('input', () => {
        svgText = ta.value;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const res = updateBlobPreview();
          const st = document.getElementById('svg-status');
          if (st) { st.textContent = xmlStatus; st.className = `alert ${res.ok ? '' : 'alert-warning'} mb-1`; }
          const img = document.getElementById('svg-preview-img');
          if (img && blobUrl) img.src = blobUrl;
        }, 250);
      });
    }

    document.getElementById('svg-format-btn').addEventListener('click', () => {
      svgText = prettyXml(svgText);
      render();
    });
    document.getElementById('svg-copy-btn').addEventListener('click', () => ShriradhakrishnaUI.copyText(svgText));
    document.getElementById('svg-dl-svg').addEventListener('click', () => {
      const fn = fileName.toLowerCase().endsWith('.svg') ? fileName : `${ShriradhakrishnaUI.safeFilename(fileName)}.svg`;
      ShriradhakrishnaUI.downloadText(sanitizeSvgMarkup(svgText), fn, 'image/svg+xml;charset=utf-8');
    });
    document.getElementById('svg-save-btn').addEventListener('click', async () => {
      const saved = await ShriradhakrishnaDB.saveFile({
        id: currentId || undefined,
        name: fileName.trim() || 'vector.svg',
        type: 'svg',
        tags: ['svg', 'vector'],
        content: svgText,
        size: new TextEncoder().encode(svgText).length,
      });
      currentId = saved.id;
      ShriradhakrishnaUI.toast('SVG saved to workspace', 'success');
    });
    document.getElementById('svg-apply-attrs').addEventListener('click', () => {
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
      const root = doc.documentElement;
      if (root && !doc.querySelector('parsererror')) {
        const vb = document.getElementById('svg-vb-inp').value.trim();
        const w = document.getElementById('svg-w-inp').value.trim();
        const h = document.getElementById('svg-h-inp').value.trim();
        if (vb) root.setAttribute('viewBox', vb);
        if (w) root.setAttribute('width', w);
        if (h) root.setAttribute('height', h);
        svgText = new XMLSerializer().serializeToString(doc);
        render();
      }
    });
    containerEl.querySelectorAll('[data-svg-png]').forEach((b) => {
      b.addEventListener('click', () => exportPng(parseInt(b.dataset.svgPng, 10) || 512));
    });
  }

  function exportPng(size) {
    const clean = sanitizeSvgMarkup(svgText);
    const url = URL.createObjectURL(new Blob([clean], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      cv.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${ShriradhakrishnaUI.safeFilename(fileName.replace(/\.svg$/i, ''))}-${size}x${size}.png`;
        a.click();
        ShriradhakrishnaUI.toast(`Exported PNG ${size}×${size}`, 'success');
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      ShriradhakrishnaUI.toast('PNG export failed — check SVG XML syntax', 'error');
    };
    img.src = url;
  }

  function newSvg() {
    currentId = null;
    fileName = 'untitled-vector.svg';
    svgText = DEFAULT_SVG;
    viewMode = 'split';
    render();
  }

  async function openFile(file) {
    const text = await ShriradhakrishnaUI.readFileAsText(file);
    currentId = null;
    fileName = file.name || 'vector.svg';
    svgText = text;
    viewMode = window.innerWidth >= 768 ? 'split' : 'preview';
    render();
  }

  function loadRecord(rec) {
    if (!rec) return;
    currentId = rec.id;
    fileName = rec.name || 'vector.svg';
    svgText = rec.content || DEFAULT_SVG;
    render();
  }

  return { render, newSvg, openFile, loadRecord, sanitizeSvgMarkup, validateXml };
})();
