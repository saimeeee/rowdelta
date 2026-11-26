'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const directory = path.resolve(__dirname, '..');
const run = (...args) => spawnSync(process.execPath, [path.join(directory,'cli.js'), ...args], { encoding:'utf8', cwd: directory });
const before = 'examples/inventory-before.csv', after = 'examples/inventory-after.csv';

test('CLI summary reports cycle, check mode detects changes, and unchanged exits 0', () => {
  const result = run(before,after,'--key','sku');
  assert.equal(result.status,0);
  assert.match(result.stdout,/Added 2 \| Removed 1 \| Updated 3 \| Unchanged 6/);
  assert.equal(run(before,after,'--key','sku','--check').status,1);
  assert.equal(run(before,before,'--key','sku','--check').status,0);
});
test('changes-only JSON retains snapshot context, full totals and exact values', () => {
  const result = run(before,after,'--key','sku','--format','json','--changes-only');
  assert.equal(result.status,0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.sources.before.name, 'inventory-before.csv');
  assert.equal(report.sources.after.rowCount,11);
  assert.equal(report.summary.unchanged,6);
  assert.equal(report.records.length,6);
  assert.deepEqual(report.records[0].key,['00104']);
});
test('CLI writes new files safely and reports invalid UTF-8/errors without a partial report', t => {
  const temp = fs.mkdtempSync(path.join(__dirname,'.rowdelta-test-'));
  const invalid = path.join(temp,'invalid.csv');
  const output = path.join(temp,'report.csv');
  t.after(() => {
    for (const file of [output, invalid]) if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(temp);
  });
  assert.equal(run(before,after,'--key','sku','--format','csv','--output',output).status,0);
  const initial = fs.readFileSync(output,'utf8');
  assert.match(initial,/key_json/);
  assert.equal(run(before,after,'--key','sku','--output',output).status,2);
  assert.equal(fs.readFileSync(output,'utf8'),initial);
  fs.writeFileSync(invalid,Buffer.from([0xff,0xff]));
  const result = run(before,invalid,'--key','sku');
  assert.equal(result.status,2);
  assert.ok(result.stderr.includes(invalid));
  assert.equal(result.stdout,'');
});
test('CLI exposes help and diagnoses bad options', () => {
  assert.equal(run('--help').status,0);
  for (const args of [[before], [before,after], [before,after,'--key'], [before,after,'--wrong']]) {
    assert.equal(run(...args).status,2);
  }
});
test('CLI honors repeated ignores and can suppress schema-only changes', () => {
  const result = run('examples/audit-before.csv','examples/audit-after.csv','--key','id','--ignore','qty','--ignore','note','--format','json');
  assert.equal(result.status,0);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.ignored,['qty','note']);
  assert.deepEqual(report.summary,{added:0,removed:0,updated:0,unchanged:2,conflict:2});
  assert.equal(run(before,after,'--key','sku','--ignore','sku').status,2);
});
