import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('historical map count matches the deduplicated released sources',()=>{
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/count-historical-map.mjs',import.meta.url)),'--check']);
});
