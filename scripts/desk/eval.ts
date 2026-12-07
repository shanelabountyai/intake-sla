// desk:eval — runs every golden case, one line per case, then totals. Exits non-zero on any difference.
import { diff, readConfigDocs, readGolden, run } from './cases';

const docs = readConfigDocs();
let pass = 0;
let fail = 0;
for (const { family, cases } of readGolden()) {
  for (const c of cases) {
    let problems: string[];
    try {
      problems = diff(c.expect, run(docs, c));
    } catch (e) {
      problems = [`threw ${(e as Error).message}`];
    }
    if (problems.length === 0) pass++;
    else fail++;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${family.padEnd(9)} ${c.id}${problems.length ? `\n       ${problems.join('\n       ')}` : ''}`);
  }
}
console.log(`desk:eval: ${pass + fail} cases, ${pass} match, ${fail} differ`);
process.exit(fail ? 1 : 0);
