/** Rewrite every data/services/*.json file in canonical key order and formatting. */
import { writeFileSync } from 'node:fs';
import { readServiceFiles } from './lib/fs.ts';
import { serialize } from './lib/import.ts';

let changed = 0;
for (const { file, raw, json } of readServiceFiles()) {
  const text = serialize(json as never);
  if (text !== raw) {
    writeFileSync(file, text);
    changed++;
  }
}
console.log(`formatted ${changed} files`);
