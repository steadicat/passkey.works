/**
 * Validate every data/services/*.json file (or the files given).
 *
 *   npm run validate [-- path/to/file.json ...]
 */
import { readFileSync } from 'node:fs';
import { readServiceFiles } from './lib/fs.ts';
import { validateFiles } from './lib/validate.ts';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const files = args.length
  ? args.map((file) => {
      const raw = readFileSync(file, 'utf8');
      return { file, raw, json: JSON.parse(raw) as unknown };
    })
  : readServiceFiles();
const findings = validateFiles(files);
for (const f of findings) console[f.level === 'error' ? 'error' : 'warn'](`${f.level}: ${f.file}: ${f.message}`);
const errors = findings.filter((f) => f.level === 'error').length;
console.log(`${files.length} files, ${errors} errors, ${findings.length - errors} warnings`);
if (errors) process.exit(1);
