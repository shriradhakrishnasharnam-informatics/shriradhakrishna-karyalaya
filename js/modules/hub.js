/*
 * Shriradhakrishnasharnam Informatics — Shriradhakrishna Software Ecosystem
 * Copyright (C) 2026 Shriradhakrishnasharnam Informatics
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * See LICENSE for full AGPLv3 terms and NOTICE for trademark & commercial licensing.
 */

window.ShriradhakrishnaHub = (function () {
  'use strict';

  const t = (k) => ShriradhakrishnaI18n.t(k);
  let activeFolder = 'all';
  let searchQuery = '';
  let containerEl = null;

  function typeBadge(type) {
    const map = {
      doc: ['DOC', 'badge-info'],
      sheet: ['SHEET', 'badge-success'],
      slide: ['SLIDE', 'badge-warning'],
      note: ['MD', 'badge'],
      json: ['JSON', 'badge-info'],
      svg: ['SVG', 'badge-success'],
    };
    const [label, cls] = map[type] || [String(type || 'FILE').toUpperCase(), 'badge'];
    return `<span class="badge ${cls}">${ShriradhakrishnaUI.esc(label)}</span>`;
  }

  async function render() {
    if (!containerEl) containerEl = document.getElementById('view-hub');
    if (!containerEl) return;
    const [files, folders, stats] = await Promise.all([
      ShriradhakrishnaDB.listFiles(),
      ShriradhakrishnaDB.listFolders(),
      ShriradhakrishnaDB.getStorageStats(),
    ]);

    const q = searchQuery.trim().toLowerCase();
    const visible = files.filter((f) => {
      if (activeFolder !== 'all' && f.folder !== activeFolder) return false;
      if (q) {
        const hay = `${f.name} ${f.type} ${(f.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    containerEl.innerHTML = `
      <div class="hub-hero">
        <div class="hub-hero-text">
          <h1>${ShriradhakrishnaUI.esc(t('hub.welcome'))}</h1>
          <p class="muted" style="margin:0 0 0.7rem 0;">${ShriradhakrishnaUI.esc(t('hub.subtitle'))}</p>
          <div class="row">
            <span class="badge badge-info">${stats.count} ${ShriradhakrishnaUI.esc(t('hub.storageUsed'))}</span>
            <span class="badge">${ShriradhakrishnaUI.formatBytes(stats.totalBytes)}</span>
          </div>
        </div>
        <div class="dropzone" id="hub-dropzone" role="button" tabindex="0">
          <span class="dropzone-icon">⬓</span>
          <div class="dropzone-title">${ShriradhakrishnaUI.esc(t('openAnyFile'))}</div>
          <div class="dropzone-sub">${ShriradhakrishnaUI.esc(t('dropHint'))}</div>
          <div class="mt-1">
            <button type="button" class="btn btn-primary btn-sm" id="hub-browse-btn">${ShriradhakrishnaUI.esc(t('hub.openFileBtn'))}</button>
          </div>
        </div>
      </div>

      <div class="grid-4 mb-2">
        <button type="button" class="quick-tile" id="hub-new-doc">
          <span class="quick-tile-icon">▤</span>
          <span class="quick-tile-label">${ShriradhakrishnaUI.esc(t('hub.newDoc'))}</span>
          <span class="muted">.docx · .odt · .pdf</span>
        </button>
        <button type="button" class="quick-tile" id="hub-new-sheet">
          <span class="quick-tile-icon">▦</span>
          <span class="quick-tile-label">${ShriradhakrishnaUI.esc(t('hub.newSheet'))}</span>
          <span class="muted">.xlsx · .csv · ₹</span>
        </button>
        <button type="button" class="quick-tile" id="hub-new-slide">
          <span class="quick-tile-icon">◫</span>
          <span class="quick-tile-label">${ShriradhakrishnaUI.esc(t('hub.newSlide'))}</span>
          <span class="muted">.pptx · PDF</span>
        </button>
        <button type="button" class="quick-tile" id="hub-new-note">
          <span class="quick-tile-icon">✎</span>
          <span class="quick-tile-label">${ShriradhakrishnaUI.esc(t('hub.newNote'))}</span>
          <span class="muted">.md · .json · .xml</span>
        </button>
      </div>

      <div class="card">
        <div class="row between mb-1">
          <h2 style="font-size:1.12rem;margin:0;">${ShriradhakrishnaUI.esc(t('hub.recentFiles'))}</h2>
          <div class="row">
            <button type="button" class="btn btn-sm" id="hub-new-folder">+ ${ShriradhakrishnaUI.esc(t('hub.newFolder'))}</button>
            <button type="button" class="btn btn-sm" id="hub-export-ws">${ShriradhakrishnaUI.esc(t('hub.exportWorkspace'))}</button>
            <button type="button" class="btn btn-sm" id="hub-import-ws">${ShriradhakrishnaUI.esc(t('hub.importWorkspace'))}</button>
            <input type="file" id="hub-import-ws-input" accept=".json,application/json" style="display:none" />
          </div>
        </div>

        <div class="folder-chips">
          <button type="button" class="chip ${activeFolder === 'all' ? 'active' : ''}" data-folder="all">${ShriradhakrishnaUI.esc(t('hub.allFolders'))}</button>
          <button type="button" class="chip ${activeFolder === 'general' ? 'active' : ''}" data-folder="general">${ShriradhakrishnaUI.esc(t('hub.generalFolder'))}</button>
          ${folders.map((d) => `
            <button type="button" class="chip ${activeFolder === d.id ? 'active' : ''}" data-folder="${ShriradhakrishnaUI.esc(d.id)}">${ShriradhakrishnaUI.esc(d.name)}</button>
          `).join('')}
        </div>

        ${visible.length === 0 ? `
          <div class="empty-state">${ShriradhakrishnaUI.esc(t('common.noFiles'))}</div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${ShriradhakrishnaUI.esc(t('common.name'))}</th>
                  <th>${ShriradhakrishnaUI.esc(t('common.type'))}</th>
                  <th>${ShriradhakrishnaUI.esc(t('common.folder'))}</th>
                  <th>${ShriradhakrishnaUI.esc(t('common.size'))}</th>
                  <th>${ShriradhakrishnaUI.esc(t('common.updated'))}</th>
                  <th>${ShriradhakrishnaUI.esc(t('common.actions'))}</th>
                </tr>
              </thead>
              <tbody>
                ${visible.map((f) => {
                  const fLabel = f.folder === 'general'
                    ? t('hub.generalFolder')
                    : ((folders.find((d) => d.id === f.folder) || {}).name || t('hub.generalFolder'));
                  return `
                    <tr>
                      <td>
                        <button type="button" class="btn btn-sm" data-open-id="${ShriradhakrishnaUI.esc(f.id)}" style="border:none;background:transparent;padding:0;font-weight:700;color:var(--accent-primary);">
                          ${ShriradhakrishnaUI.esc(f.name)}
                        </button>
                      </td>
                      <td>${typeBadge(f.type)}</td>
                      <td class="muted">${ShriradhakrishnaUI.esc(fLabel)}</td>
                      <td class="muted">${ShriradhakrishnaUI.formatBytes(f.size || 0)}</td>
                      <td class="muted">${ShriradhakrishnaUI.esc(ShriradhakrishnaI18n.formatDate(f.updatedAt))}</td>
                      <td>
                        <div class="row" style="gap:0.25rem;">
                          <button type="button" class="btn btn-sm" data-open-id="${ShriradhakrishnaUI.esc(f.id)}">${ShriradhakrishnaUI.esc(t('common.open'))}</button>
                          <button type="button" class="btn btn-sm" data-rename-id="${ShriradhakrishnaUI.esc(f.id)}" title="${ShriradhakrishnaUI.esc(t('common.rename'))}">✎</button>
                          <button type="button" class="btn btn-sm" data-dup-id="${ShriradhakrishnaUI.esc(f.id)}" title="${ShriradhakrishnaUI.esc(t('common.duplicate'))}">⧉</button>
                          <button type="button" class="btn btn-sm" data-del-id="${ShriradhakrishnaUI.esc(f.id)}" title="${ShriradhakrishnaUI.esc(t('common.delete'))}">✕</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const dz = document.getElementById('hub-dropzone');
    const browseBtn = document.getElementById('hub-browse-btn');
    const openPicker = () => document.getElementById('universal-file-input').click();
    if (browseBtn) browseBtn.addEventListener('click', (e) => { e.stopPropagation(); openPicker(); });
    if (dz) {
      dz.addEventListener('click', openPicker);
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer && e.dataTransfer.files.length) {
          routeFiles(Array.from(e.dataTransfer.files));
        }
      });
    }

    document.getElementById('hub-new-doc').addEventListener('click', () => {
      ShriradhakrishnaApp.navigate('doc');
      ShriDocStudio.newDoc();
    });
    document.getElementById('hub-new-sheet').addEventListener('click', () => {
      ShriradhakrishnaApp.navigate('sheet');
      ShriradhakrishnaSheet.newSheet();
    });
    document.getElementById('hub-new-slide').addEventListener('click', () => {
      ShriradhakrishnaApp.navigate('slide');
      ShriradhakrishnaSlides.newDeck();
    });
    document.getElementById('hub-new-note').addEventListener('click', () => {
      ShriradhakrishnaApp.navigate('notes');
      ShriradhakrishnaNotes.newNote();
    });

    document.getElementById('hub-new-folder').addEventListener('click', async () => {
      const name = await ShriradhakrishnaUI.promptDialog({ title: t('hub.newFolder'), label: t('common.name') });
      if (name) {
        await ShriradhakrishnaDB.saveFolder(name);
        ShriradhakrishnaUI.toast(t('msg.saved'), 'success');
        render();
      }
    });

    document.getElementById('hub-export-ws').addEventListener('click', async () => {
      const data = await ShriradhakrishnaDB.exportWorkspace();
      ShriradhakrishnaUI.downloadText(JSON.stringify(data, null, 2), `shriradhakrishna-karyalaya-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
      ShriradhakrishnaUI.toast(t('msg.workspaceExported'), 'success');
    });

    const impInput = document.getElementById('hub-import-ws-input');
    document.getElementById('hub-import-ws').addEventListener('click', () => impInput.click());
    impInput.addEventListener('change', async () => {
      const file = impInput.files[0];
      if (!file) return;
      try {
        const text = await ShriradhakrishnaUI.readFileAsText(file);
        const archive = JSON.parse(text);
        await ShriradhakrishnaDB.importWorkspace(archive, true);
        ShriradhakrishnaUI.toast(t('msg.workspaceImported'), 'success');
        render();
      } catch (err) {
        ShriradhakrishnaUI.toast(`${t('msg.invalidFile')}: ${err.message}`, 'error');
      } finally {
        impInput.value = '';
      }
    });

    containerEl.querySelectorAll('[data-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFolder = btn.getAttribute('data-folder');
        render();
      });
    });

    containerEl.querySelectorAll('[data-open-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const f = await ShriradhakrishnaDB.getFile(btn.getAttribute('data-open-id'));
        if (!f) return;
        if (f.type === 'doc') { ShriradhakrishnaApp.navigate('doc'); ShriDocStudio.loadRecord(f); }
        else if (f.type === 'sheet') { ShriradhakrishnaApp.navigate('sheet'); ShriradhakrishnaSheet.loadRecord(f); }
        else if (f.type === 'slide') { ShriradhakrishnaApp.navigate('slide'); ShriradhakrishnaSlides.loadRecord(f); }
        else if (f.type === 'note' || f.type === 'json') { ShriradhakrishnaApp.navigate('notes'); ShriradhakrishnaNotes.loadRecord(f); }
        else if (f.type === 'svg') { ShriradhakrishnaApp.navigate('svg'); ShriSvgStudio.loadRecord(f); }
      });
    });

    containerEl.querySelectorAll('[data-rename-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-rename-id');
        const f = await ShriradhakrishnaDB.getFile(id);
        if (!f) return;
        const name = await ShriradhakrishnaUI.promptDialog({ title: t('common.rename'), label: t('common.name'), value: f.name });
        if (name) {
          await ShriradhakrishnaDB.renameFile(id, name);
          ShriradhakrishnaUI.toast(t('msg.renamed'), 'success');
          render();
        }
      });
    });

    containerEl.querySelectorAll('[data-dup-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await ShriradhakrishnaDB.duplicateFile(btn.getAttribute('data-dup-id'));
        ShriradhakrishnaUI.toast(t('msg.duplicated'), 'success');
        render();
      });
    });

    containerEl.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await ShriradhakrishnaUI.confirmDialog({ title: t('common.delete'), message: t('msg.confirmDelete'), danger: true });
        if (ok) {
          await ShriradhakrishnaDB.deleteFile(btn.getAttribute('data-del-id'));
          ShriradhakrishnaUI.toast(t('msg.deleted'), 'info');
          render();
        }
      });
    });
  }

  async function routeFiles(fileList) {
    if (!fileList || !fileList.length) return;
    const first = fileList[0];
    const ext = ShriradhakrishnaUI.getExt(first.name);
    const mime = (first.type || '').toLowerCase();

    if (['mp3', 'wav', 'ogg', 'm4a', 'mp4', 'webm', 'mkv', 'flac', 'aac'].includes(ext) || mime.startsWith('audio/') || mime.startsWith('video/')) {
      ShriradhakrishnaApp.navigate('media');
      await ShriMedia.addFiles(fileList);
      ShriradhakrishnaUI.toast(`${t('hub.routedTo')} ${t('nav.media')}`, 'info');
      return;
    }
    if (['docx', 'odt', 'html', 'htm'].includes(ext)) {
      ShriradhakrishnaApp.navigate('doc');
      await ShriDocStudio.openFile(first);
      return;
    }
    if (['xlsx', 'csv', 'tsv'].includes(ext)) {
      ShriradhakrishnaApp.navigate('sheet');
      await ShriradhakrishnaSheet.openFile(first);
      return;
    }
    if (['pptx'].includes(ext)) {
      ShriradhakrishnaApp.navigate('slide');
      await ShriradhakrishnaSlides.openFile(first);
      return;
    }
    if (ext === 'svg' || mime === 'image/svg+xml') {
      ShriradhakrishnaApp.navigate('svg');
      await ShriSvgStudio.openFile(first);
      return;
    }
    if (['md', 'markdown', 'txt', 'json', 'xml'].includes(ext)) {
      ShriradhakrishnaApp.navigate('notes');
      await ShriradhakrishnaNotes.openFile(first);
      return;
    }
    if (['epub', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext) || mime.startsWith('image/') || mime === 'application/pdf') {
      ShriradhakrishnaApp.navigate('reader');
      await ShriReader.openFile(first);
      return;
    }
    if (ext === 'zip') {
      ShriradhakrishnaApp.navigate('archive');
      await ShriradhakrishnaArchive.openZipFile(first);
      return;
    }
    if (ext === 'shrienc') {
      ShriradhakrishnaApp.navigate('utils');
      ShriradhakrishnaUtils.openTab('encrypt');
      ShriradhakrishnaUI.toast(`${t('hub.routedTo')} ${t('utils.tabEncrypt')}`, 'info');
      return;
    }
    ShriradhakrishnaUI.toast(`${t('msg.invalidFile')}: .${ext}`, 'warning');
  }

  function setSearch(q) {
    searchQuery = q || '';
    if (document.getElementById('view-hub').classList.contains('active')) {
      render();
    }
  }

  return { render, routeFiles, setSearch };
})();
