// Edge Functions only see supabase/functions, so the shared package is copied there.
// Run `npm run sync:core` after editing packages/expense-core. `--check` fails if the copy is stale.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const from = 'packages/expense-core/src';
const to = 'supabase/functions/_shared/expense-core';
const files = readdirSync(from).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

if (process.argv.includes('--check')) {
  const stale = files.filter((f) => !existsSync(join(to, f)) || readFileSync(join(from, f), 'utf8') !== readFileSync(join(to, f), 'utf8'));
  const extra = existsSync(to) ? readdirSync(to).filter((f) => !files.includes(f)) : [];
  if (stale.length || extra.length) {
    console.error('expense-core copy is stale: ' + [...stale, ...extra].join(', ') + '. Run: npm run sync:core');
    process.exit(1);
  }
  console.log('expense-core copy is current');
} else {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const f of files) cpSync(join(from, f), join(to, f));
  console.log(`copied ${files.length} files to ${to}`);
}
