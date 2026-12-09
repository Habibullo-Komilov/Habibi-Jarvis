// Baut Hauptprozess und preload mit esbuild nach dist/main
import { build } from 'esbuild';
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', '@huggingface/transformers', '@photostructure/sqlite-vec', 'onnxruntime-node', 'sharp', 'node:sqlite'], sourcemap: false, logLevel: 'info' };
await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js' });
await build({ ...common, entryPoints: ['src/main/preload.ts'], outfile: 'dist/main/preload.js' });
