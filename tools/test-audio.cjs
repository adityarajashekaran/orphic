/* Runs every audio test, side by side.   npm run test:audio */
const { spawn } = require('child_process'), path = require('path'), os = require('os');
const parts = Math.max(1, Math.min(5, os.cpus().length - 3)); // (leave the computer usable)
const jobs = [];
for (const file of ['test-band-analysis.cjs', 'test-measures.cjs']) for (let i = 1; i <= parts; i++) jobs.push([file, `${i}/${parts}`]);

let failed = 0, left = jobs.length;
function next() {
  if (!jobs.length) return;
  const [file, ...args] = jobs.shift();
  const run = spawn(process.execPath, [path.join(__dirname, file), ...args]);
  let out = '';
  run.stdout.on('data', d => out += d); run.stderr.on('data', d => out += d);
  run.on('close', code => {
    if (code) failed++;
    process.stdout.write(out.replace(/^all passed\n/m, ''));
    if (!--left) { console.log(failed ? `${failed} PARTS FAILED` : 'all passed'); process.exit(failed ? 1 : 0); }
    next();
  });
}
for (let i = 0; i < parts; i++) next(); // never more than this many at once
