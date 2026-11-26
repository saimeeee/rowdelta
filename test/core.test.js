'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseCSV, compare, reportCSV } = require('../assets/core.js');
const diff = (a, b, keys = ['id']) => compare(parseCSV(a), parseCSV(b), keys);
const directory = path.resolve(__dirname, '..');

test('handles UTF-8 BOM, doubled quotes, embedded CRLF, empty fields and source start lines', () => {
  const data = parseCSV('\uFEFFid,label,qty\r\n\r\n01,"cup, ""wide""\r\nnew",\r\n02,jar,9\r\n');
  assert.deepEqual(data.headers, ['id','label','qty']);
  assert.deepEqual(data.rows, [['01','cup, "wide"\r\nnew',''],['02','jar','9']]);
  assert.deepEqual(data.rowNumbers, [3,5]);
});
test('accepts LF, CR, quoted empty records and a one-column file', () => {
  assert.deepEqual(parseCSV('id\r001\r""\r').rows, [['001'],['']]);
  assert.equal(parseCSV('id\n01').delimiter, ',');
});
test('detects common delimiters and honors independent manual selection', () => {
  for (const delimiter of [',',';','\t','|']) {
    const text = ['"id,a"', 'item'].join(delimiter) + '\n' + ['01','pen'].join(delimiter);
    assert.equal(parseCSV(text).delimiter, delimiter);
  }
  assert.throws(() => parseCSV('id,code;name\n1,x;y'), /multiple possible/);
  assert.deepEqual(parseCSV('id,code;name\n1,x;y', {delimiter:'semicolon'}).rows, [['1,x','y']]);
  assert.throws(() => parseCSV('id', {delimiter:'__proto__'}), /Unknown delimiter/);
});
test('rejects malformed headers, row widths, unclosed and misplaced quotes', () => {
  const cases = [
    ['', /no header/], ['id,id', /Duplicate/], ['id, ', /Blank column/],
    ['id,name\n1,abc,z', /line 2 has 3 fields/], ['id,name\n1', /line 2 has 1 fields/],
    ['id,name\n1,"x', /Unclosed/], ['id,name\n1,f"o', /Unexpected quote/],
    ['id,name\n1,"x"oops', /after a closing quote/]
  ];
  for (const [input, expected] of cases) assert.throws(() => parseCSV(input), expected);
});
test('preserves case, whitespace, decimal precision and leading zeros', () => {
  const report = diff('id,value\n001, 8\n1,10.0\n A ,red\nA,BLUE',
    'value,id\n8,001\n10.00,1\nred, A \nblue,A');
  assert.deepEqual(report.summary, { added:0, removed:0, updated:3, unchanged:1, conflict:0 });
  assert.deepEqual(report.records.map(r => r.key), [['001'],['1'],[' A '],['A']]);
  assert.equal(report.records[1].changes[0].after, '10.00');
});
test('row and column ordering have no effect on classification', () => {
  const report = diff('id,qty\na,01\nb,2', 'qty,id\n2,b\n01,a');
  assert.equal(report.summary.unchanged, 2);
  assert.deepEqual(report.records[0].after[0], { row:3, values: Object.assign(Object.create(null), {qty:'01',id:'a'}) });
});
test('validates missing, zero and repeated composite key columns', () => {
  for (const keys of [[], ['name'], ['id','id']]) assert.throws(() => diff('id\n1', 'id\n1', keys), /key/i);
});
test('composite keys avoid delimiter collisions', () => {
  const report = diff('id,loc,x\na|b,c,01\na,b|c,02', 'id,loc,x\na,b|c,02\na|b,c,09', ['id','loc']);
  assert.equal(report.summary.updated, 1);
  assert.deepEqual(report.records[0].key, ['a|b','c']);
  assert.equal(report.records[0].changes[0].before, '01');
});
test('duplicate and partially blank keys retain every affected row without pairing', () => {
  const report = diff('id,loc,x\n01,A,7\n01,A,4\n01, ,0\n02,B,3',
    'id,loc,x\n01,A,11\n01, ,1\n02,B,3\n02,B,3', ['id','loc']);
  assert.equal(report.summary.conflict, 3);
  const [duplicate, incomplete, duplicateAfter] = report.records;
  assert.deepEqual(duplicate.before.map(r => r.row), [2,3]);
  assert.deepEqual(duplicate.after.map(r => r.row), [2]);
  assert.equal(incomplete.reason, 'Blank key component');
  assert.equal(duplicateAfter.after.length, 2);
  assert.ok(report.records.every(r => !r.changes.length));
  const exported = parseCSV(reportCSV(report));
  assert.equal(exported.rows.length, 8 * 3);
  assert.ok(exported.rows.every(r => Boolean(r[3]) !== Boolean(r[4])));
});
test('blank added/removed column differs from absent; empty files retain schema diff', () => {
  const report = diff('id,drop,name\n01,,tea', 'name,id,extra\ntea,01,');
  assert.deepEqual(report.columns, { added:['extra'], removed:['drop'], common:['id','name'] });
  assert.deepEqual(report.records[0].changes, [
    {column:'drop',before:'',after:null},{column:'extra',before:null,after:''}
  ]);
  assert.deepEqual(diff('id', 'id,note').columns.added, ['note']);
});
test('handles added/removed groups, key edits and header-only snapshots', () => {
  const report = diff('id,x\n01,3', 'id,x\n02,3');
  assert.equal(report.records[0].status,'removed');
  assert.equal(report.records[1].status,'added');
  assert.deepEqual(diff('id', 'id').records, []);
});
test('arbitrary header names remain safe and survive JSON', () => {
  const report = diff('id,__proto__,constructor,toString\na,b,c,d', 'id,__proto__,constructor,toString\na,X,Y,Z');
  assert.deepEqual(report.records[0].changes.map(c => c.column), ['__proto__','constructor','toString']);
  assert.equal(JSON.parse(JSON.stringify(report)).records[0].after[0].values.__proto__, 'X');
});
test('CSV report distinguishes missing/empty cells and neutralizes spreadsheet formula prefixes; JSON stays exact', () => {
  const report = diff('id,value\n001,=OLD\n002,@cmd', 'id,value,note\n001,=NEW,');
  const csv = parseCSV(reportCSV(report));
  const [updated, note] = csv.rows;
  assert.equal(updated[7], "'=OLD");
  assert.equal(updated[9], "'=NEW");
  assert.deepEqual(note.slice(5), ['note','false','','true','','[]']);
  assert.equal(report.records[0].changes[0].before, '=OLD');
  assert.ok(csv.rows.some(row => row[7] === "'@cmd"));
});
test('ignored metadata does not mask inventory edits and its raw values remain available in JSON', () => {
  const a = parseCSV('id,qty,time\n1,5,old\n2,3,old');
  const b = parseCSV('id,qty,time,batch\n1,5,new,9\n2,1,new,9');
  const report = compare(a,b,['id'],{ignore:['time','batch']});
  assert.deepEqual(report.summary,{added:0,removed:0,updated:1,unchanged:1,conflict:0});
  assert.equal(report.records[0].after[0].values.time,'new');
  assert.deepEqual(report.records[1].changes,[{column:'qty',before:'3',after:'1'}]);
  assert.deepEqual(report.columns.added,[]);
  const csv = parseCSV(reportCSV(report));
  assert.ok(csv.rows.every(row => !['batch','time'].includes(row[5]) && row[10] === '["time","batch"]'));
  assert.throws(() => compare(a,b,['id'],{ignore:['id']}), /Cannot ignore key/);
  assert.throws(() => compare(a,b,['id'],{ignore:['typo']}), /Unknown ignored column/);
});
test('embedded demo matches checked-in examples and expected inventory summary', () => {
  const browser = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(directory,'assets','core.js'),'utf8'), browser);
  vm.runInContext(fs.readFileSync(path.join(directory,'assets','demo.js'),'utf8'), browser);
  const demo = browser.RowDeltaDemo;
  for (const side of [demo.before, demo.after]) assert.equal(side.text, fs.readFileSync(path.join(directory,'examples',side.name),'utf8').replace(/\r\n/g,'\n'));
  const report = browser.RowDelta.compare(browser.RowDelta.parseCSV(demo.before.text), browser.RowDelta.parseCSV(demo.after.text), demo.keys);
  assert.deepEqual(JSON.parse(JSON.stringify(report.summary)), { added:2, removed:1, updated:3, unchanged:6, conflict:0 });
});
