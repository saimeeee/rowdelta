(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';
  const paths = {
    shield: 'M12 3 4.5 6v5.5c0 4.6 3.1 7.8 7.5 9.5 4.4-1.7 7.5-4.9 7.5-9.5V6L12 3Zm-3.3 8.7 2.2 2.2 4.5-4.5',
    github: 'M9 19c-4.6 1.4-4.6-2.3-6.4-2.8M15 22v-3.5c0-.9-.3-1.7-.8-2.2 2.8-.3 5.8-1.4 5.8-6.4 0-1.4-.5-2.5-1.3-3.5.2-.7.5-1.9-.2-3.4 0 0-1.1-.3-3.6 1.4a12.5 12.5 0 0 0-6.4 0C6 2.7 4.9 3 4.9 3c-.7 1.5-.4 2.7-.2 3.4a5 5 0 0 0-1.3 3.5c0 5 3 6.1 5.8 6.4-.5.5-.8 1.3-.8 2.2V22',
    layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
    rotate: 'M3 9a8 8 0 1 1 1 8M3 3v6h6',
    key: 'M15 4a5 5 0 1 1 0 10 5 5 0 0 1-2.4-.6L6 20H3v-3l6.8-6.8A5 5 0 0 1 15 4Zm1.4 3.6h.1',
    sliders: 'M4 7h7m4 0h5M4 17h3m4 0h9M11 4v6M7 14v6',
    download: 'M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5',
    'chevron-down': 'm6 9 6 6 6-6', right: 'm9 5 7 7-7 7',
    search: 'M10.8 4a6.8 6.8 0 1 1-.01 13.6A6.8 6.8 0 0 1 10.8 4Zm5.2 12 4.5 4.5',
    x:'m6 6 12 12M6 18 18 6', file:'M5 2h10l4 4v16H5V2Zm9 0v5h5M8 11h8M8 15h8M8 18h5',
    upload:'M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5',
    updated:'m4 15 11-11 5 5L9 20H4v-5Zm8-8 5 5',
    added:'M12 5v14M5 12h14', removed:'M5 12h14', unchanged:'M5 9h14M5 15h14',
    conflict:'m12 3 10 17H2L12 3Zm0 6v4m0 3v.2', table:'M3 4h18v16H3V4Zm0 5h18M10 9v11'
  };
  function icon(name) {
    const svg = document.createElementNS(svgNS, 'svg');
    for (const [key, value] of Object.entries({viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', 'stroke-width':'1.7', 'stroke-linecap':'round', 'stroke-linejoin':'round', 'aria-hidden':'true', class:'icon'})) svg.setAttribute(key,value);
    const path = document.createElementNS(svgNS,'path');
    path.setAttribute('d',paths[name]);
    svg.append(path);
    return svg;
  }
  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function action(label, className, handler) {
    const button = el('button', className, label);
    button.type = 'button';
    button.addEventListener('click',handler);
    return button;
  }
  document.querySelectorAll('[data-icon]').forEach(node => node.append(icon(node.dataset.icon)));
  const labels = {updated:'Updated', added:'Added', removed:'Removed', unchanged:'Unchanged', conflict:'Conflicts'};
  const sides = ['before','after'];
  const choices = {auto:'Auto',comma:'Comma',tab:'Tab',semicolon:'Semicolon',pipe:'Pipe'};
  const delimiters = {',':'comma','\t':'tab',';':'semicolon','|':'pipe'};
  const count = n => n.toLocaleString();
  const plural = (n,word) => count(n) + ' ' + word + (n === 1 ? '' : 's');
  const pageSize = 30;
  const blankSource = () => ({name:'',text:null,delimiter:'auto',data:null,error:'',demo:false,pending:false});
  const sources = {before:blankSource(),after:blankSource()};
  const cards = {};
  let keys = [], ignored = [], report = null, comparisonError = '', searchText = '', view = 'differences', status = null, page = 0;
  const expanded = new Set();
  function resetView() {
    searchText = ''; $('search').value = ''; view = 'differences'; status = null; page = 0; expanded.clear();
  }
  function parse(side) {
    const source = sources[side];
    source.data = null;
    source.error = '';
    try {
      source.data = RowDelta.parseCSV(source.text,{delimiter:source.delimiter});
      source.data.name = source.name;
    } catch (error) { source.error = error.message; }
  }
  async function readFile(side,file) {
    if (!file) return;
    const other = side === 'before' ? 'after' : 'before';
    if (sources[other].demo) { sources[other] = blankSource(); keys = []; }
    ignored = [];
    const source = blankSource();
    source.name = file.name;
    source.pending = true;
    sources[side] = source;
    resetView();
    recompute();
    try {
      const bytes = await file.arrayBuffer();
      if (sources[side] !== source) return;
      try { source.text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
      catch { throw new Error('This file is not valid UTF-8. Save it as UTF-8 and choose it again.'); }
      parse(side);
    } catch (error) { source.error = error.message; }
    if (sources[side] !== source) return;
    source.pending = false;
    recompute();
  }
  function buildCard(side) {
    const card = el('article','source '+side);
    card.setAttribute('aria-label',side+' snapshot');
    const top = el('div','source-top'), label = el('span','source-label');
    label.append(el('span','source-dot'),document.createTextNode(side+' snapshot'));
    const picker = el('div'), input = el('input','file-input');
    input.type = 'file'; input.id = side+'-file'; input.accept = '.csv,.tsv,.txt,.psv,text/csv,text/tab-separated-values,text/plain';
    const fileLabel = el('label','file-button');
    fileLabel.htmlFor = input.id; const buttonText = el('span');
    fileLabel.append(icon('upload'),buttonText); picker.append(input,fileLabel); top.append(label,picker);
    input.addEventListener('change',() => { readFile(side,input.files[0]); input.value = ''; });
    const nameRow = el('div','source-name-row'), title = el('strong','source-title');
    nameRow.append(icon('file'),title);
    const bottom = el('div','source-bottom'), meta = el('span','source-meta'), divider = el('label','source-delimiter');
    const delimiter = el('select');
    delimiter.setAttribute('aria-label',side+' snapshot delimiter');
    for (const [value,name] of Object.entries(choices)) { const option = el('option','',name); option.value = value; delimiter.append(option); }
    delimiter.addEventListener('change',() => {
      sources[side].delimiter = delimiter.value;
      if (sources[side].text !== null) parse(side);
      resetView(); recompute();
    });
    divider.append(el('span','','Delimiter'),delimiter); bottom.append(meta,divider);
    const error = el('p','source-error'); error.setAttribute('role','alert');
    card.append(top,nameRow,bottom,error);
    for (const event of ['dragenter','dragover']) card.addEventListener(event,e => { e.preventDefault(); card.classList.add('drag'); });
    card.addEventListener('dragleave',e => { if (!card.contains(e.relatedTarget)) card.classList.remove('drag'); });
    card.addEventListener('drop',e => { e.preventDefault(); card.classList.remove('drag'); readFile(side,e.dataTransfer.files[0]); });
    cards[side] = {title,buttonText,fileLabel,meta,delimiter,error};
    $('sources').append(card);
  }
  function updateSources() {
    for (const side of sides) {
      const source = sources[side], card = cards[side];
      card.buttonText.textContent = source.name ? 'Replace' : 'Choose file';
      card.fileLabel.setAttribute('title',(source.name ? 'Replace ' : 'Choose ')+side+' snapshot');
      card.title.textContent = source.name || 'Choose or drop a CSV';
      card.title.title = source.name;
      card.meta.textContent = source.data ? plural(source.data.rows.length,'row')+' · '+plural(source.data.headers.length,'column') : source.pending ? 'Reading file…' : source.name ? 'File could not be read' : 'CSV, TSV or delimited UTF-8 text';
      card.delimiter.value = source.delimiter;
      card.delimiter.disabled = source.text === null;
      card.delimiter.options[0].textContent = source.data && source.delimiter === 'auto' ? 'Auto · '+delimiters[source.data.delimiter] : 'Auto';
      card.error.textContent = source.error; card.error.hidden = !source.error;
    }
  }
  function sharedColumns() {
    if (!sources.before.data || !sources.after.data) return [];
    const right = new Set(sources.after.data.headers);
    return sources.before.data.headers.filter(name => right.has(name));
  }
  function recompute() {
    report = null; comparisonError = '';
    if (sides.every(side => sources[side].data)) {
      const common = new Set(sharedColumns());
      if (keys.some(key => !common.has(key))) keys = [];
      const available = new Set([...sources.before.data.headers,...sources.after.data.headers]);
      ignored = ignored.filter(name => available.has(name) && !keys.includes(name));
      if (keys.length) {
        try { report = RowDelta.compare(sources.before.data,sources.after.data,keys,{ignore:ignored}); }
        catch (error) { comparisonError = error.message; }
      }
    }
    updateSources(); renderKeys(); renderReport();
  }
  function renderKeys() {
    const chips = $('key-chips');
    chips.replaceChildren(...keys.map(key => el('span','key-chip',key)));
    if (!keys.length) chips.append(el('span','no-key','No keys selected'));
    $('key-open').disabled = !sharedColumns().length;
    $('ignored-note').hidden = !ignored.length;
    $('ignored-note').textContent = ignored.length ? 'Ignored fields · '+ignored.join(', ') : '';
  }
  function selectKeys() {
    const options = $('key-options');
    options.replaceChildren();
    const ignoreOptions = $('ignore-options');
    ignoreOptions.replaceChildren();
    const selectedKeys = () => new Set([...options.querySelectorAll('input:checked')].map(input => input.value));
    function updateOptions() {
      const selected = selectedKeys();
      $('apply-keys').disabled = !selected.size;
      for (const input of ignoreOptions.querySelectorAll('input')) {
        input.disabled = selected.has(input.value);
        if (input.disabled) input.checked = false;
      }
    }
    for (const column of sharedColumns()) {
      const label = el('label'), input = el('input');
      input.type = 'checkbox'; input.value = column; input.checked = keys.includes(column);
      input.addEventListener('change',updateOptions);
      label.append(input,el('span','',column)); options.append(label);
    }
    const allColumns = new Set([...sources.before.data.headers,...sources.after.data.headers]);
    for (const column of allColumns) {
      const label = el('label'), input = el('input');
      input.type = 'checkbox'; input.value = column; input.checked = ignored.includes(column);
      label.append(input,el('span','',column)); ignoreOptions.append(label);
    }
    ignoreOptions.parentElement.open = !!ignored.length;
    updateOptions();
    $('key-dialog').showModal();
  }
  function demo() {
    for (const side of sides) {
      sources[side] = {...blankSource(),...RowDeltaDemo[side],demo:true};
      parse(side);
    }
    keys = [...RowDeltaDemo.keys]; ignored = []; resetView(); recompute();
  }
  function reset() {
    for (const side of sides) sources[side] = blankSource();
    keys = []; ignored = []; resetView(); recompute();
  }
  function renderMetrics() {
    const metrics = $('metrics');
    metrics.replaceChildren();
    for (const kind of Object.keys(labels)) {
      const metric = action('','metric',() => {
        status = status === kind ? null : kind; page = 0; renderReport();
        $('metric-'+kind).focus({preventScroll:true});
      });
      metric.id = 'metric-'+kind;
      metric.disabled = !report;
      metric.setAttribute('aria-pressed',String(status === kind));
      metric.setAttribute('aria-label',labels[kind]+': '+(report ? report.summary[kind] : '0')+'. Filter records');
      const label = el('span','metric-label'), symbol = el('span','status-icon s-'+kind);
      symbol.append(icon(kind)); label.append(symbol,document.createTextNode(labels[kind]));
      metric.append(label,el('span','metric-count',report ? count(report.summary[kind]) : '–'));
      metrics.append(metric);
    }
  }
  function showSchema() {
    const schema = $('schema'); schema.replaceChildren(); schema.hidden = true;
    if (!report || (!report.columns.added.length && !report.columns.removed.length)) return;
    schema.hidden = false; schema.append(icon('table'),el('strong','','Column changes'));
    for (const kind of ['added','removed']) if (report.columns[kind].length) schema.append(el('span','',labels[kind]+' · '+report.columns[kind].join(', ')));
  }
  function containsText(record,needle) {
    if (!needle) return true;
    const match = value => typeof value === 'string' && value.toLowerCase().includes(needle);
    return record.key.some(match) || match(record.reason) || [...record.before,...record.after].some(row => Object.entries(row.values).some(([key,value]) => !ignored.includes(key) && (match(key) || match(value))));
  }
  function shortKey(key) { return key.map(part => part.trim() ? part : '(blank)').join(' / '); }
  function cell(content) {
    const td = el('td');
    if (content) td.append(content);
    return td;
  }
  function valueNode(value,type) {
    if (value === null) return el('span','missing','Absent');
    if (value === '') return el('span','empty-value','(empty)');
    return el('span','value '+type,value);
  }
  function lineText(rows) { return rows.length === 1 ? 'Line '+count(rows[0].row) : rows.length ? plural(rows.length,'source row') : '—'; }
  function rowSummary(record) {
    if (record.status === 'conflict') return record.reason;
    if (record.status === 'unchanged') return 'No field changes';
    return record.status === 'added' ? 'New record' : 'Removed record';
  }
  function makeRow(record,index) {
    const tr = el('tr','record');
    const toggle = action('','record-toggle',() => {
      if (expanded.has(index)) expanded.delete(index); else expanded.add(index);
      renderRows(); $('record-'+index).focus({preventScroll:true});
    });
    toggle.id = 'record-'+index;
    toggle.setAttribute('aria-expanded',String(expanded.has(index)));
    const keyText = shortKey(record.key);
    toggle.setAttribute('aria-label','Inspect '+keyText);
    toggle.append(icon('right'),el('span','record-key',keyText));
    const pill = el('span','status-pill s-'+record.status);
    pill.append(icon(record.status),document.createTextNode(record.status === 'conflict' ? 'Conflict' : labels[record.status]));
    const keyCell = cell(toggle);
    const sample = record.after[0] || record.before[0];
    const contextName = Object.keys(sample.values).find(name => /^(product|product_name|name|title)$/i.test(name) && !keys.includes(name) && !ignored.includes(name));
    if (contextName && sample.values[contextName]) keyCell.append(el('span','record-context',sample.values[contextName]));
    tr.append(keyCell,cell(pill));
    if (record.changes.length) {
      const change = record.changes[0], field = cell(el('span','field',change.column));
      if (record.changes.length > 1 && !expanded.has(index)) field.append(el('span','more-fields','+'+(record.changes.length-1)));
      tr.append(field,cell(valueNode(change.before,'old')),cell(valueNode(change.after,'new')));
    } else {
      tr.append(cell(el('span',record.reason ? 'error-text' : 'row-hint',rowSummary(record))),cell(el('span','row-hint',lineText(record.before))),cell(el('span','row-hint',lineText(record.after))));
    }
    return tr;
  }
  function detailRow(label,column,a,b,changed) {
    const tr = el('tr','detail');
    const source = cell(el('span','row-hint',label)); source.colSpan = 2;
    tr.append(source,cell(el('span','field',column)),cell(valueNode(a,changed ? 'old' : '')),cell(valueNode(b,changed ? 'new' : '')));
    return tr;
  }
  function appendDetails(body,record) {
    if (record.status === 'updated') {
      const line = 'Lines '+record.before[0].row+' → '+record.after[0].row;
      for (const change of record.changes.slice(1)) body.append(detailRow(line,change.column,change.before,change.after,true));
      if (record.changes.length === 1) {
        const tr = el('tr','detail detail-note'), td = cell(el('span','row-hint','Before line '+record.before[0].row+' · After line '+record.after[0].row+' · 1 changed field'));
        td.colSpan = 5; tr.append(td); body.append(tr);
      }
    } else if (record.status === 'conflict') {
      for (const side of sides) for (const row of record[side]) {
        for (const [column,value] of Object.entries(row.values)) {
          if (!ignored.includes(column)) body.append(detailRow((side === 'before' ? 'Before' : 'After')+' line '+row.row,column,side === 'before' ? value : null,side === 'after' ? value : null,false));
        }
      }
    } else {
      const a = record.before[0], b = record.after[0];
      for (const column of Object.keys((a || b).values)) {
        if (!ignored.includes(column)) body.append(detailRow('',column,a ? a.values[column] : null,b ? b.values[column] : null,record.status !== 'unchanged'));
      }
    }
  }
  function makeTable(records) {
    const table = el('table'), head = table.createTHead(), hr = head.insertRow();
    table.setAttribute('aria-label','CSV record comparison');
    for (const label of ['Record key','Status','Field','Before','After']) {
      const th = el('th','',label); th.scope = 'col'; hr.append(th);
    }
    const body = table.createTBody();
    for (const {record,index} of records) {
      body.append(makeRow(record,index)); if (expanded.has(index)) appendDetails(body,record);
    }
    const scroller = el('div','table-scroll'); scroller.append(table); return scroller;
  }
  function emptyState(title,message) {
    const box = el('div','empty-state'); box.append(icon('table'),el('strong','',title),el('p','',message)); return box;
  }
  function renderRows() {
    const output = $('report'), pagination = $('pagination'), active = $('active-filter');
    output.replaceChildren(); pagination.replaceChildren(); active.replaceChildren(); active.hidden = !status;
    if (status) {
      const clear = action('','',() => { status = null; page = 0; renderReport(); });
      clear.append(document.createTextNode(labels[status]),icon('x')); clear.setAttribute('aria-label','Clear '+labels[status]+' filter'); active.append(clear);
    }
    if (!report) {
      let title = 'Choose two CSV snapshots', message = 'Add a before file and an after file to start a comparison.';
      if (sides.some(side => sources[side].error)) { title = 'Check the source file'; message = 'Review the file message above, adjust the delimiter or choose a different file.'; }
      else if (sides.every(side => sources[side].data)) {
        const any = sharedColumns().length;
        title = any ? 'Choose a match key' : 'No common columns'; message = any ? 'Use Choose columns to select the ID shared by the two snapshots.' : 'Both snapshots need at least one header with the same exact name.';
      }
      output.append(emptyState(comparisonError ? 'Comparison failed' : title,comparisonError || message)); $('report-note').textContent = 'No comparison available'; return;
    }
    const needle = searchText.trim().toLowerCase(), filtered = [];
    report.records.forEach((record,index) => {
      const visible = status ? record.status === status : view === 'all' || record.status !== 'unchanged';
      if (visible && containsText(record,needle)) filtered.push({record,index});
    });
    const lastPage = Math.max(0,Math.ceil(filtered.length / pageSize)-1);
    page = Math.min(page,lastPage);
    const start = page*pageSize, end = Math.min(start+pageSize,filtered.length);
    if (filtered.length) output.append(makeTable(filtered.slice(start,end)));
    else if (!status && !needle && view === 'differences') output.append(emptyState('No row differences','The selected keys and compared field values match across these snapshots.'));
    else output.append(emptyState('No matching records','Try another status, view or search term.'));
    $('report-note').textContent = filtered.length ? 'Showing '+count(start+1)+'–'+count(end)+' of '+plural(filtered.length,'record') : '0 records';
    if (lastPage) {
      const previous = action('Previous','page-button',() => { page--; renderRows(); });
      const next = action('Next','page-button',() => { page++; renderRows(); });
      previous.disabled = page === 0; next.disabled = page === lastPage;
      pagination.append(previous,el('span','',(page+1)+' / '+(lastPage+1)),next);
    }
  }
  function renderReport() {
    $('example-indicator').hidden = !sides.every(side => sources[side].demo);
    $('exports').hidden = !report; $('exports').open = false; $('search').disabled = !report;
    for (const [id,mode] of [['differences','differences'],['all-records','all']]) {
      $(id).disabled = !report; $(id).setAttribute('aria-pressed',String(!status && view === mode));
    }
    renderMetrics(); showSchema(); renderRows();
  }
  function save(format) {
    if (!report) return;
    const json = format === 'json', content = json ? JSON.stringify(report,null,2)+'\n' : RowDelta.reportCSV(report);
    const blob = new Blob([content],{type:json ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'});
    const link = el('a'), url = URL.createObjectURL(blob);
    link.href = url; link.download = 'rowdelta-report.'+format; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url),60000); $('exports').open = false;
  }
  sides.forEach(buildCard);
  $('guide-open').addEventListener('click',() => $('guide-dialog').showModal());
  document.querySelectorAll('.close-dialog').forEach(button => button.addEventListener('click',() => button.closest('dialog').close()));
  $('key-open').addEventListener('click',selectKeys);
  $('cancel-keys').addEventListener('click',() => $('key-dialog').close());
  $('apply-keys').addEventListener('click',() => {
    keys = [...$('key-options').querySelectorAll('input:checked')].map(input => input.value);
    ignored = [...$('ignore-options').querySelectorAll('input:checked')].map(input => input.value);
    $('key-dialog').close(); resetView(); recompute();
  });
  $('load-demo').addEventListener('click',demo); $('reset').addEventListener('click',reset);
  for (const [id,mode] of [['differences','differences'],['all-records','all']]) {
    $(id).addEventListener('click',() => { view = mode; status = null; page = 0; renderReport(); });
  }
  $('search').addEventListener('input',e => { searchText = e.target.value; page = 0; renderRows(); });
  for (const format of ['csv','json']) $('export-'+format).addEventListener('click',() => save(format));
  document.addEventListener('click',e => { if (!$('exports').contains(e.target)) $('exports').open = false; });
  document.addEventListener('keydown',e => { if (e.key === 'Escape') $('exports').open = false; });
  demo();
})();
