import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

const backend = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
});

const frontend = spawn(npxCmd, ['vite'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown(code = 0) {
  if (!backend.killed) backend.kill();
  if (!frontend.killed) frontend.kill();
  process.exit(code);
}

backend.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});

frontend.on('exit', (code) => {
  shutdown(code ?? 0);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
