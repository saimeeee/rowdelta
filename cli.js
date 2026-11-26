#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { parseCSV, compare, reportCSV } = require('./assets/core.js');

const usage = `RowDelta · compare two UTF-8 CSV snapshots by key

  node cli.js BEFORE AFTER --key COLUMN [options]

  --key NAME                  Repeat to create a composite key
  --ignore NAME               Exclude a non-key column; repeat for more
  --before-delimiter KIND     auto (default), comma, tab, semicolon, pipe
  --after-delimiter KIND      Set the second file's delimiter independently
  --format TYPE               summary (default), json, csv
  --output FILE               Create a new report file (default: stdout)
  --changes-only              Omit unchanged groups from JSON / CSV
  --check                     Exit 1 on data changes, schema changes or conflicts
  --help                      Show usage

Examples
  node cli.js examples/inventory-before.csv examples/inventory-after.csv --key sku
  node cli.js old.tsv new.csv --key store --key sku --format json --output audit.json
`;

function optionsFrom(argv) {
  const options = { files: [], keys: [], ignore: [], beforeDelimiter: 'auto', afterDelimiter: 'auto', format: 'summary' };
  const values = { '--before-delimiter': 'beforeDelimiter', '--after-delimiter': 'afterDelimiter', '--format': 'format', '--output': 'output' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { options.files.push(...argv.slice(i + 1)); break; }
    if (arg === '--check') options.check = true;
    else if (arg === '--changes-only') options.changesOnly = true;
    else if (arg === '--key' || arg === '--ignore' || Object.hasOwn(values, arg)) {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error('Missing value for ' + arg + '.');
      const value = argv[++i];
      if (arg === '--key') options.keys.push(value);
      else if (arg === '--ignore') options.ignore.push(value);
      else options[values[arg]] = value;
    } else if (arg.startsWith('-')) throw new Error('Unknown option ' + arg + '.');
    else options.files.push(arg);
  }
  if (options.files.length !== 2) throw new Error('Supply two file paths, first the baseline and then the new snapshot.');
  if (!options.keys.length) throw new Error('Supply --key COLUMN. Repeat --key for a composite key.');
  if (!['summary','json','csv'].includes(options.format)) throw new Error('Choose summary, json, or csv with --format.');
  return options;
}

function readSnapshot(file, delimiter) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file));
    return { ...parseCSV(text, { delimiter }), name: path.basename(file) };
  } catch (error) {
    throw new Error(file + ': ' + error.message);
  }
}

function summaryText(report) {
  const { summary, columns, keys, records } = report;
  const held = records.filter(r => r.status === 'conflict');
  const heldRows = held.reduce((total, r) => total + r.before.length + r.after.length, 0);
  return [
    'Key columns: ' + JSON.stringify(keys),
    'Ignored columns: ' + JSON.stringify(report.ignored),
    'Added ' + summary.added + ' | Removed ' + summary.removed + ' | Updated ' + summary.updated + ' | Unchanged ' + summary.unchanged,
    'Conflicts: ' + summary.conflict + ' key groups (' + heldRows + ' source rows)',
    'Columns added: ' + JSON.stringify(columns.added),
    'Columns removed: ' + JSON.stringify(columns.removed),
    ''
  ].join('\n');
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) { process.stdout.write(usage); return 0; }
  const options = optionsFrom(argv);
  const before = readSnapshot(options.files[0], options.beforeDelimiter);
  const after = readSnapshot(options.files[1], options.afterDelimiter);
  const report = compare(before, after, options.keys, {ignore: options.ignore});
  const changed = ['added','removed','updated','conflict'].some(status => report.summary[status] > 0)
    || report.columns.added.length > 0 || report.columns.removed.length > 0;
  let output;
  if (options.format === 'summary') output = summaryText(report);
  else {
    if (options.changesOnly) report.records = report.records.filter(r => r.status !== 'unchanged');
    output = options.format === 'csv' ? reportCSV(report) : JSON.stringify(report, null, 2) + '\n';
  }
  if (options.output) fs.writeFileSync(options.output, output, { flag: 'wx', encoding: 'utf8' });
  else process.stdout.write(output);
  return options.check && changed ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch (error) {
  process.stderr.write('rowdelta: ' + error.message + '\n');
  process.exitCode = 2;
}
