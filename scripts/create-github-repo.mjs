#!/usr/bin/env node
/**
 * Buat repo GitHub dan upload project otomatis (tanpa Git).
 * Pakai: set GITHUB_TOKEN=ghp_xxx  lalu  node scripts/create-github-repo.mjs [nama-repo]
 * Atau:  node scripts/create-github-repo.mjs --repo=nama-repo
 *
 * Token: GitHub → Settings → Developer settings → Personal access tokens
 *        Buat token dengan scope: repo
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const token = process.env.GITHUB_TOKEN;
const repoName = process.argv.find(a => a.startsWith('--repo='))?.split('=')[1] || process.argv[2] || 'antidetect-browser';

if (!token) {
  console.error('❌ Set GITHUB_TOKEN dulu.');
  console.error('   Contoh PowerShell: $env:GITHUB_TOKEN = "ghp_xxxx"');
  console.error('   Lalu: node scripts/create-github-repo.mjs', repoName);
  console.error('\n   Buat token: https://github.com/settings/tokens (centang scope: repo)');
  process.exit(1);
}

// Parse .gitignore jadi list pola (sederhana)
function loadIgnorePatterns() {
  const gitignorePath = path.join(ROOT, '.gitignore');
  if (!fs.existsSync(gitignorePath)) return [];
  const content = fs.readFileSync(gitignorePath, 'utf8');
  return content
    .split(/\r?\n/)
    .map(l => l.replace(/#.*/, '').trim())
    .filter(Boolean);
}

function isIgnored(relativePath, patterns) {
  const normalized = relativePath.replace(/\\/g, '/');
  for (const p of patterns) {
    const pattern = p.replace(/^\//, '').replace(/\/$/, '');
    if (pattern.endsWith('/')) {
      const dir = pattern.slice(0, -1);
      if (normalized === dir || normalized.startsWith(dir + '/')) return true;
    }
    if (normalized === pattern || normalized.startsWith(pattern + '/')) return true;
    if (pattern.includes('*')) {
      const re = new RegExp('^' + pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$');
      if (re.test(normalized)) return true;
    }
  }
  return false;
}

function collectFiles(dir, relative = '', patterns) {
  const entries = fs.readdirSync(path.join(dir, relative), { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const rel = relative ? `${relative}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      if (isIgnored(rel + '/', patterns) || isIgnored(rel, patterns)) continue;
      files.push(...collectFiles(dir, rel, patterns));
    } else {
      if (isIgnored(rel, patterns)) continue;
      files.push(rel);
    }
  }
  return files;
}

async function api(method, path, body = null) {
  const url = path.startsWith('http') ? path : `https://api.github.com${path}`;
  const opts = {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function main() {
  console.log('📁 Mengumpulkan file (menghormati .gitignore)...');
  const patterns = loadIgnorePatterns();
  const files = collectFiles(ROOT, '', patterns);
  // Include root files
  const rootEntries = fs.readdirSync(ROOT, { withFileTypes: true });
  for (const e of rootEntries) {
    if (e.isFile() && !files.includes(e.name) && !isIgnored(e.name, patterns)) {
      if (e.name !== 'CARA-UPLOAD-GITHUB.md') files.push(e.name);
    }
  }
  const allFiles = [...new Set(files)];
  console.log(`   Ditemukan ${allFiles.length} file.`);

  console.log('🔐 Memeriksa token & user...');
  const user = await api('GET', '/user');
  const owner = user.login;
  console.log(`   Login: ${owner}`);

  console.log('📦 Membuat repo', `${owner}/${repoName}` + '...');
  let repo;
  try {
    repo = await api('POST', '/user/repos', {
      name: repoName,
      description: 'Anti-detect browser manager - SurBrowser',
      private: false,
      auto_init: false,
    });
  } catch (err) {
    if (err.message.includes('422') && err.message.includes('name already exists')) {
      console.log('   Repo sudah ada, pakai yang existing.');
      repo = await api('GET', `/repos/${owner}/${repoName}`);
    } else throw err;
  }

  console.log('📤 Upload file ke GitHub (blobs + tree + commit)...');
  const blobs = [];
  for (let i = 0; i < allFiles.length; i++) {
    const rel = allFiles[i];
    const fullPath = path.join(ROOT, rel);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) continue;
    const content = fs.readFileSync(fullPath);
    const blob = await api('POST', `/repos/${owner}/${repoName}/git/blobs`, {
      content: content.toString('base64'),
      encoding: 'base64',
    });
    blobs.push({ path: rel.replace(/\\/g, '/'), sha: blob.sha });
    if ((i + 1) % 20 === 0) console.log(`   ${i + 1}/${allFiles.length}...`);
  }

  // Build tree: GitHub mau format { path: "nama-file", mode: "100644", type: "blob", sha }
  // Untuk nested folder kita harus buat tree per folder.
  const treeByDir = new Map();
  treeByDir.set('', []);
  for (const { path: filePath, sha } of blobs) {
    const parts = filePath.split('/');
    const fileName = parts.pop();
    const dir = parts.join('/');
    if (!treeByDir.has(dir)) treeByDir.set(dir, []);
    treeByDir.get(dir).push({ path: fileName, mode: '100644', type: 'blob', sha });
  }

  // Create tree objects for each directory (bottom-up)
  const dirs = [...treeByDir.keys()].filter(Boolean).sort((a, b) => b.split('/').length - a.split('/').length);
  const treeShas = new Map();
  treeShas.set('', null);

  for (const dir of dirs) {
    const entries = treeByDir.get(dir);
    const treeEntries = entries.map(e => ({ path: e.path, mode: e.mode, type: e.type, sha: e.sha }));
    const subDirs = dir ? dir.split('/') : [];
    for (let i = subDirs.length; i >= 1; i--) {
      const subPath = subDirs.slice(0, i).join('/');
      const subName = subDirs[i - 1];
      if (treeShas.has(subPath)) continue;
      const subTree = treeByDir.get(subPath);
      if (!subTree) continue;
      const subEntries = subTree.map(e => {
        if (e.sha) return e;
        const childPath = subPath ? `${subPath}/${e.path}` : e.path;
        const childSha = treeShas.get(childPath);
        return { path: e.path, mode: '040000', type: 'tree', sha: childSha };
      });
      const created = await api('POST', `/repos/${owner}/${repoName}/git/trees`, { tree: subEntries });
      treeShas.set(subPath, created.sha);
    }
  }

  const rootEntries2 = treeByDir.get('').map(e => {
    if (e.sha) return e;
    const childSha = treeShas.get(e.path);
    return { path: e.path, mode: '040000', type: 'tree', sha: childSha };
  });
  const rootTree = await api('POST', `/repos/${owner}/${repoName}/git/trees`, { tree: rootEntries2 });

  const defaultBranch = repo.default_branch || 'main';
  let parentSha = null;
  try {
    const ref = await api('GET', `/repos/${owner}/${repoName}/git/ref/heads/${defaultBranch}`);
    parentSha = ref.object?.sha;
  } catch (_) {}

  const commit = await api('POST', `/repos/${owner}/${repoName}/git/commits`, {
    message: 'Initial commit: SurBrowser antidetect browser',
    tree: rootTree.sha,
    ...(parentSha && { parents: [parentSha] }),
  });

  await api('PATCH', `/repos/${owner}/${repoName}/git/refs/heads/${defaultBranch}`, {
    sha: commit.sha,
    force: true,
  }).catch(async () => {
    await api('POST', `/repos/${owner}/${repoName}/git/refs`, {
      ref: `refs/heads/${defaultBranch}`,
      sha: commit.sha,
    });
  });

  console.log('');
  console.log('✅ Repo siap:', repo.html_url);
  console.log('   Clone: git clone', repo.clone_url);
}

main().catch(err => {
  console.error('❌', err.message);
  process.exit(1);
});
