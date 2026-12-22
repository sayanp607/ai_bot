import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

const api = spawn('node', ['server/index.js'], {
  stdio: 'inherit',
  shell: isWin,
});

const vite = spawn(npxCmd, ['vite', '--host'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown() {
  api.kill();
  vite.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
