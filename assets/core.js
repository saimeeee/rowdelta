/* RowDelta · MIT · Shared by the offline web app and the Node.js CLI. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RowDelta = api;
})(globalThis, function () {
  'use strict';
  const delimiters = { comma: ',', tab: '\t', semicolon: ';', pipe: '|' };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function detectDelimiter(text) {
    const counts = new Map(Object.values(delimiters).map(ch => [ch, 0]));
    let quoted = false;
    let nonempty = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else quoted = !quoted;
      }
      if (!quoted && (ch === '\n' || ch === '\r')) {
        if (nonempty) break;
        continue;
      }
      nonempty = true;
      if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
    }
    const ranked = Array.from(counts).sort((a, b) => b[1] - a[1]);
    if (ranked[0][1] && ranked[0][1] === ranked[1][1]) {
      throw new Error('The header contains multiple possible delimiters. Select a delimiter for this file.');
    }
    return ranked[0][0];
  }

  function parseCSV(input, options = {}) {
    if (typeof input !== 'string') throw new Error('Expected CSV text.');
    if (input.includes('\0')) throw new Error('This file contains NUL bytes. Save the source as UTF-8 delimited text.');
    const text = input.replace(/^\uFEFF/, '');
    const choice = options.delimiter || 'auto';
    const delimiter = choice === 'auto' ? detectDelimiter(text) : own(delimiters, choice) ? delimiters[choice] : null;
    if (!delimiter) throw new Error('Unknown delimiter. Choose auto, comma, tab, semicolon, or pipe.');
    const rows = [], rowNumbers = [];
    let headers = null, fields = [], field = '', quoted = false, closed = false;
    let line = 1, startLine = 1, started = false;
    function endField() {
      fields.push(field);
      field = '';
      closed = false;
    }
    function endRecord() {
      if (!started) return;
      endField();
      if (headers === null) {
        headers = fields;
        const names = new Set();
        for (const name of headers) {
          if (!name.trim()) throw new Error('Blank column name on header line ' + startLine + '.');
          if (names.has(name)) throw new Error('Duplicate column name ' + JSON.stringify(name) + ' on header line ' + startLine + '.');
          names.add(name);
        }
      } else {
        if (fields.length !== headers.length) {
          throw new Error('Record starting on line ' + startLine + ' has ' + fields.length + ' fields. Expected ' + headers.length + '. Check the delimiter and quoting.');
        }
        rows.push(fields);
        rowNumbers.push(startLine);
      }
      fields = [];
      started = false;
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '\r' || ch === '\n') {
        const eol = ch === '\r' && text[i + 1] === '\n' ? '\r\n' : ch;
        if (eol.length === 2) i++;
        if (quoted) field += eol;
        else endRecord();
        line++;
        if (!quoted) startLine = line;
        continue;
      }
      started = true;
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === delimiter) endField();
      else if (closed) throw new Error('Unexpected character after a closing quote on line ' + line + '.');
      else if (ch === '"') {
        if (field.length) throw new Error('Unexpected quote in an unquoted field on line ' + line + '.');
        quoted = true;
      } else field += ch;
    }
    if (quoted) throw new Error('Unclosed quoted field in the record starting on line ' + startLine + '.');
    endRecord();
    if (!headers) throw new Error('This file has no header. Choose a CSV with a named header row.');
    return { headers, rows, rowNumbers, delimiter };
  }

  function compare(before, after, keys, options = {}) {
    if (!Array.isArray(keys) || !keys.length) throw new Error('Select at least one key column.');
    if (new Set(keys).size !== keys.length) throw new Error('Select each key column once.');
    const left = new Set(before.headers), right = new Set(after.headers);
    for (const key of keys) {
      if (!left.has(key) || !right.has(key)) throw new Error('Key ' + JSON.stringify(key) + ' must exist in both snapshots.');
    }
    if (options.ignore !== undefined && !Array.isArray(options.ignore)) throw new Error('Expected a list of columns to ignore.');
    const ignored = new Set(options.ignore || []);
    for (const column of ignored) {
      if (keys.includes(column)) throw new Error('Cannot ignore key column ' + JSON.stringify(column) + '.');
      if (!left.has(column) && !right.has(column)) throw new Error('Unknown ignored column ' + JSON.stringify(column) + '.');
    }
    const columns = {
      added: after.headers.filter(h => !left.has(h) && !ignored.has(h)),
      removed: before.headers.filter(h => !right.has(h) && !ignored.has(h)),
      common: before.headers.filter(h => right.has(h) && !ignored.has(h))
    };
    const fieldNames = [...before.headers.filter(h => !ignored.has(h)), ...columns.added];
    const groups = new Map();
    function addSnapshot(snapshot, side) {
      const indexes = keys.map(key => snapshot.headers.indexOf(key));
      snapshot.rows.forEach((row, index) => {
        const key = indexes.map(i => row[i]);
        const id = JSON.stringify(key);
        if (!groups.has(id)) groups.set(id, { key, before: [], after: [] });
        const values = Object.create(null);
        snapshot.headers.forEach((name, i) => { values[name] = row[i]; });
        groups.get(id)[side].push({ row: snapshot.rowNumbers[index], values });
      });
    }
    addSnapshot(before, 'before');
    addSnapshot(after, 'after');
    const summary = { added: 0, removed: 0, updated: 0, unchanged: 0, conflict: 0 };
    const records = [];
    for (const group of groups.values()) {
      const { key, before: a, after: b } = group;
      const changes = [];
      let reason = null, status;
      if (key.some(value => !value.trim())) reason = 'Blank key component';
      else if (a.length > 1 || b.length > 1) reason = 'Duplicate key';
      if (reason) status = 'conflict';
      else if (!a.length) status = 'added';
      else if (!b.length) status = 'removed';
      else {
        for (const column of fieldNames) {
          const oldValue = own(a[0].values, column) ? a[0].values[column] : null;
          const newValue = own(b[0].values, column) ? b[0].values[column] : null;
          if (oldValue !== newValue) changes.push({ column, before: oldValue, after: newValue });
        }
        status = changes.length ? 'updated' : 'unchanged';
      }
      summary[status]++;
      records.push({ status, ...group, changes, reason });
    }
    const describe = snapshot => ({
      name: snapshot.name || null, headers: [...snapshot.headers],
      rowCount: snapshot.rows.length, delimiter: snapshot.delimiter
    });
    return { version: 1, keys: [...keys], ignored: [...ignored], sources: { before: describe(before), after: describe(after) }, columns, summary, records };
  }

  // Prefix spreadsheet formula-like text for the review CSV. JSON preserves every string.
  function csvCell(value) {
    let text = String(value);
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function reportCSV(report) {
    const rows = [['status','key_json','reason','before_line','after_line','column','before_present','before_value','after_present','after_value','ignored_columns_json']];
    const ignored = new Set(report.ignored);
    const ignoredJSON = JSON.stringify([...ignored]);
    for (const record of report.records) {
      const key = JSON.stringify(record.key);
      function write(column, a, b) {
        if (ignored.has(column)) return;
        const oldExists = !!a && own(a.values, column);
        const newExists = !!b && own(b.values, column);
        rows.push([record.status, key, record.reason || '', a ? a.row : '', b ? b.row : '', column,
          oldExists, oldExists ? a.values[column] : '', newExists, newExists ? b.values[column] : '', ignoredJSON]);
      }
      if (record.status === 'conflict') {
        record.before.forEach(a => Object.keys(a.values).forEach(column => write(column, a, null)));
        record.after.forEach(b => Object.keys(b.values).forEach(column => write(column, null, b)));
      } else {
        const a = record.before[0], b = record.after[0];
        const columns = record.status === 'updated' ? record.changes.map(change => change.column) : Object.keys((a || b).values);
        columns.forEach(column => write(column, a, b));
      }
    }
    return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  return { parseCSV, compare, reportCSV };
});
