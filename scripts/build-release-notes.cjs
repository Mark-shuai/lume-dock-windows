#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT_DEFAULT = path.resolve(__dirname, '..');

function normalizeTag(rawTag) {
  const clean = String(rawTag || '').trim().replace(/^refs\/tags\//, '');
  if (!clean) return '';
  return clean.startsWith('v') ? clean : `v${clean}`;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitCircledItems(body) {
  const trimmed = String(body || '').trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/\s*[①②③④⑤⑥⑦⑧⑨⑩]\s*/).map(s => s.trim().replace(/[；;]+$/, '').trim()).filter(Boolean);
  return parts;
}

function extractZhReleaseEntry(readmeZh, tag) {
  if (!readmeZh || !tag) return null;
  const re = new RegExp(`^-\\s+\\*\\*\`${escapeRegExp(tag)}\`(?:（([^）]+)）)?\\*\\*[：:]\\s*(.+)$`, 'm');
  const match = readmeZh.match(re);
  if (!match) return null;
  const summary = (match[1] || '').trim();
  const detail = (match[2] || '').trim();
  const bullets = splitCircledItems(detail);
  return {
    tag,
    summary,
    bullets: bullets.length ? bullets : (detail ? [detail] : []),
  };
}

function splitEnglishClauses(text) {
  const out = [];
  let buf = '';
  let inCode = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '`') {
      inCode = !inCode;
      buf += ch;
      continue;
    }
    if (!inCode) {
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
      else if (ch === '[') bracketDepth++;
      else if (ch === ']' && bracketDepth > 0) bracketDepth--;
      else if (ch === ';' && parenDepth === 0 && bracketDepth === 0 && text[i + 1] === ' ') {
        const piece = buf.trim().replace(/\.$/, '').trim();
        if (piece) out.push(piece.charAt(0).toUpperCase() + piece.slice(1));
        buf = '';
        i++;
        continue;
      }
    }
    buf += ch;
  }
  const tail = buf.trim().replace(/\.$/, '').trim();
  if (tail) out.push(tail.charAt(0).toUpperCase() + tail.slice(1));
  return out;
}

function extractEnReleaseEntry(readmeEn, tag) {
  if (!readmeEn || !tag) return null;
  const re = new RegExp(`^-\\s+\\*\\*What's New in \`${escapeRegExp(tag)}\`\\*\\*:\\s*(.+)$`, 'm');
  const match = readmeEn.match(re);
  if (!match) return null;
  const raw = (match[1] || '').trim();
  let summary = '';
  let rest = raw;
  const colonIdx = raw.indexOf('): ');
  if (colonIdx > 0) {
    summary = raw.slice(0, colonIdx + 1).trim();
    rest = raw.slice(colonIdx + 3).trim();
  }
  const bullets = splitEnglishClauses(rest);
  return {
    tag,
    summary,
    bullets: bullets.length ? bullets : (raw ? [raw] : []),
  };
}

function buildReleaseNotes(rawTag, { rootDir = ROOT_DEFAULT } = {}) {
  const tag = normalizeTag(rawTag);
  if (!tag) return '';
  const zhPath = path.join(rootDir, 'README.md');
  const enPath = path.join(rootDir, 'README.en.md');
  const readmeZh = fs.existsSync(zhPath) ? fs.readFileSync(zhPath, 'utf8') : '';
  const readmeEn = fs.existsSync(enPath) ? fs.readFileSync(enPath, 'utf8') : '';

  const zh = extractZhReleaseEntry(readmeZh, tag);
  const en = extractEnReleaseEntry(readmeEn, tag);
  if (!zh && !en) return '';

  const sections = [];
  if (zh) {
    const lines = [`### 本次更新内容（${tag}）`];
    if (zh.summary) lines.push('', `> ${zh.summary}`);
    if (zh.bullets.length) {
      lines.push('');
      for (const b of zh.bullets) lines.push(`- ${b}`);
    }
    sections.push(lines.join('\n'));
  }
  if (en) {
    const lines = [`### Highlights (${tag})`];
    if (en.summary) lines.push('', `> ${en.summary}`);
    if (en.bullets.length) {
      lines.push('');
      for (const b of en.bullets) lines.push(`- ${b}`);
    }
    sections.push(lines.join('\n'));
  }
  return sections.join('\n\n') + '\n';
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let tag = '';
  let outPath = '';
  let rootDir = ROOT_DEFAULT;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) {
      outPath = args[++i];
    } else if (args[i] === '--root' && args[i + 1]) {
      rootDir = path.resolve(args[++i]);
    } else if (!args[i].startsWith('--') && !tag) {
      tag = args[i];
    }
  }
  if (!tag) {
    const pkgPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg?.version) tag = `v${pkg.version}`;
    }
  }
  const md = buildReleaseNotes(tag, { rootDir });
  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, md, 'utf8');
  } else {
    process.stdout.write(md);
  }
}

module.exports = {
  normalizeTag,
  splitCircledItems,
  extractZhReleaseEntry,
  extractEnReleaseEntry,
  buildReleaseNotes,
};
