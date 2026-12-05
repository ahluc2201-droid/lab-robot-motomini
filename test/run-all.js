// Chạy mọi bộ kiểm thử trong thư mục test/ và báo tổng kết. Dùng: node test/run-all.js (hoặc npm test)
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort();
let fail = 0;
for (const f of files) {
  const t = Date.now(), r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8' });
  const ok = r.status === 0; if (!ok) fail++;
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${f.padEnd(22)} ${((Date.now() - t) / 1000).toFixed(1)} s`);
  if (!ok) console.log((r.stdout || '').split('\n').slice(-15).join('\n') + (r.stderr || ''));
}
console.log(`\n${files.length - fail}/${files.length} bộ kiểm thử đạt`);
process.exit(fail ? 1 : 0);
