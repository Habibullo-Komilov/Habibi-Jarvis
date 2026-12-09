// Nach allen Tests: die Testordner wieder aus %TEMP% entfernen (nur die, die während dieses Testlaufs entstanden sind).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PREFIX = /^(hj-|jw-|jarvis-(wh|rem|rep|list|parcel|dl|news|sw|cal|weather)-)/;

export default function setup() {
  const start = Date.now() - 1000;
  return () => {
    let removed = 0;
    for (const e of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
      if (!e.isDirectory() || !PREFIX.test(e.name)) continue;
      const p = path.join(os.tmpdir(), e.name);
      try {
        if (fs.statSync(p).birthtimeMs >= start) {
          fs.rmSync(p, { recursive: true, force: true });
          removed++;
        }
      } catch {
        /* egal */
      }
    }
    if (removed) console.log(`Testordner aufgeräumt: ${removed}`);
  };
}
