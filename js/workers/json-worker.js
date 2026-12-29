/*
 * Shriradhakrishnasharnam Informatics — Shriradhakrishna Software Ecosystem
 * Copyright (C) 2026 Shriradhakrishnasharnam Informatics
 * Founder: B. R. Shriradhakrishnasharnam
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * See LICENSE for full AGPLv3 terms and NOTICE for trademark & commercial licensing.
 */

'use strict';

function computeLineCol(text, offset) {
  let line = 1;
  let col = 1;
  const max = Math.min(text.length, Math.max(0, offset));
  for (let i = 0; i < max; i++) {
    if (text.charCodeAt(i) === 10) { line++; col = 1; }
    else col++;
  }
  return { line, col };
}

function parseJsonErrorLoc(text, msg) {
  const m = /position\s+(\d+)/i.exec(msg || '');
  if (m) return computeLineCol(text, parseInt(m[1], 10));
  const lm = /line\s+(\d+)\s+column\s+(\d+)/i.exec(msg || '');
  if (lm) return { line: parseInt(lm[1], 10), col: parseInt(lm[2], 10) };
  return null;
}

function summarizeRoot(parsed) {
  if (Array.isArray(parsed)) return { kind: 'array', count: parsed.length };
  if (parsed && typeof parsed === 'object') return { kind: 'object', count: Object.keys(parsed).length };
  return { kind: typeof parsed, count: 1 };
}

function toCsv(arr) {
  if (!Array.isArray(arr) || !arr.length) throw new Error('Expected a non-empty JSON array of objects');
  const colSet = new Set();
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (o && typeof o === 'object') {
      const ks = Object.keys(o);
      for (let j = 0; j < ks.length; j++) colSet.add(ks[j]);
    }
  }
  const cols = Array.from(colSet);
  const escCell = (v) => {
    const s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.map(escCell).join(',')];
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i] || {};
    lines.push(cols.map((c) => escCell(o[c])).join(','));
  }
  return lines.join('\n');
}

function findMatches(text, query, limit) {
  const maxHits = limit || 200;
  if (!query) return { count: 0, firstOffset: -1, hits: [] };
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const hits = [];
  let idx = 0;
  let total = 0;
  while ((idx = lower.indexOf(q, idx)) !== -1) {
    total++;
    if (hits.length < maxHits) hits.push(idx);
    idx += q.length || 1;
  }
  return { count: total, firstOffset: hits.length ? hits[0] : -1, hits };
}

self.onmessage = function (e) {
  const { id, action, text, query, limit } = e.data || {};
  try {
    if (action === 'validate') {
      const parsed = JSON.parse(text);
      self.postMessage({ id, ok: true, summary: summarizeRoot(parsed), bytes: text.length });
    } else if (action === 'parse') {
      const parsed = JSON.parse(text);
      self.postMessage({ id, ok: true, parsed, summary: summarizeRoot(parsed) });
    } else if (action === 'format') {
      const parsed = JSON.parse(text);
      const out = JSON.stringify(parsed, null, 2);
      self.postMessage({ id, ok: true, text: out, summary: summarizeRoot(parsed) });
    } else if (action === 'minify') {
      const parsed = JSON.parse(text);
      const out = JSON.stringify(parsed);
      self.postMessage({ id, ok: true, text: out, summary: summarizeRoot(parsed) });
    } else if (action === 'toCsv') {
      const parsed = JSON.parse(text);
      self.postMessage({ id, ok: true, text: toCsv(parsed) });
    } else if (action === 'find') {
      self.postMessage({ id, ok: true, ...findMatches(text, query, limit) });
    } else {
      self.postMessage({ id, ok: false, error: `Unknown worker action: ${action}` });
    }
  } catch (err) {
    const msg = (err && err.message) ? err.message : String(err);
    self.postMessage({ id, ok: false, error: msg, loc: parseJsonErrorLoc(text || '', msg) });
  }
};
