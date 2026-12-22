#!/usr/bin/env node
/**
 * Copy hook trong .githooks vào .git/hooks để commit tự build web.
 * Chạy tự động qua npm prepare, hoặc: npm run hooks:install
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const gitDir = path.join(root, '.git');
const source = path.join(root, '.githooks', 'pre-commit');
const destDir = path.join(gitDir, 'hooks');
const dest = path.join(destDir, 'pre-commit');

if (!fs.existsSync(gitDir) || !fs.existsSync(source)) {
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(source, dest);
fs.chmodSync(dest, 0o755);
console.log('Đã cài git hook: commit sẽ tự build web.');
