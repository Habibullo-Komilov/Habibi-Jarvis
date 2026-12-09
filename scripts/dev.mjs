// Entwicklungsmodus: Vite-Server + Electron mit Live-Reload der Oberfläche
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { execSync } from 'node:child_process';
execSync('node scripts/build-main.mjs', { stdio: 'inherit' });
const server = await createServer({ configFile: 'vite.config.mts' });
await server.listen();
const url = server.resolvedUrls.local[0];
const electron = (await import('electron')).default;
const p = spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } });
p.on('exit', () => { server.close(); process.exit(0); });
