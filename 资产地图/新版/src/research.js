/* 负责：加载和渲染地图、个股共用的资产档案。
   不负责：判断数据口径、筛选地图或控制导航。 */
import {distUrl} from './base.js';
import {el} from './dom_kit.js';

let archive;

export function loadResearch(which, id) {
  if (!archive) {
    archive = fetch(distUrl('pt_full.json')).then(response => {
      if (!response.ok) throw Error('资产资料读取失败：' + response.status);
      return response.json();
    }).catch(error => {
      archive = undefined;
      throw error;
    });
  }
  return archive.then(data => data[which]?.[id] || null);
}

const number = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 12});

function addRow(list, label, value) {
  const row = el('div', 'ar-metric');
  row.append(el('dt', null, label), el('dd', null, value));
  list.appendChild(row);
  return row;
}

function disclosure(title, body) {
  const section = el('details', 'ar-disclosure');
  section.append(el('summary', null, title), body);
  return section;
}

function appendEvidence(node, value) {
  for (const part of value.split(/(https?:\/\/[^\s，。；）】<>]+)/g)) {
    if (!part) continue;
    if (/^https?:\/\//.test(part)) {
      const link = el('a', null, '查看原文');
      link.href = part;
      node.appendChild(link);
    } else {
      node.appendChild(document.createTextNode(part));
    }
  }
}

function listOf(rows) {
  const list = el('ul', 'ar-list');
  rows.forEach(row => {
    const item = el('li');
    appendEvidence(item, row);
    list.appendChild(item);
  });
  return list;
}

export function installResearchStyle() {
  if (document.getElementById('assetResearchStyle')) return;
  const style = el('style');
  style.id = 'assetResearchStyle';
  style.textContent = `
    .ar-reading{min-width:0;color:var(--u-tx,var(--tx));font-size:1rem;line-height:1.55;
      overflow-wrap:anywhere}
    .ar-reading :is(h2,h3){margin:.9em 0 .3em;font-size:1.06em;color:inherit}
    .ar-reading p{margin:.4em 0}
    .ar-reading .ar-status{font-weight:650;margin:.45em 0}
    .ar-metrics{margin:.35em 0 .8em}
    .ar-metric{display:grid;grid-template-columns:minmax(5.4em,26%) minmax(0,1fr);
      gap:.55em;padding:.53em 0;border-bottom:1px solid var(--u-bd,var(--line))}
    .ar-metric dt{color:var(--u-tx2,var(--tx2))}
    .ar-metric dd{margin:0}
    .ar-metric dd .ar-basis{display:block;font-size:.84em;color:var(--u-tx2,var(--tx2))}
    .ar-list{padding-inline-start:1.25em;margin:.5em 0 1em}
    .ar-list li+li{margin-top:.45em}
    .ar-disclosure{margin:.45em 0;border-top:1px solid var(--u-bd,var(--line))}
    .ar-disclosure>summary{padding:.65em 0;min-height:44px;cursor:pointer}
    .ar-reading a,.ar-company{color:var(--u-accent,var(--accent))}
    .ar-company{font:inherit;border:0;background:transparent;padding:.25em .4em;min-height:44px;
      cursor:pointer;text-align:start}
    .ar-preview .ar-metric{font-size:.9em;line-height:1.35;padding:.28em 0}
    .ar-preview .ar-metrics{margin:.2em 0}
    .ar-focus{max-width:72em;margin-inline:auto}
    .ar-reading .ar-context{margin:0 0 .75em;color:var(--u-tx2,var(--tx2))}
    .ar-focus-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.5em;margin:.7em 0 .25em}
    .ar-focus-kpis .ar-metric{display:block;border:1px solid var(--u-bd,var(--line));
      padding:.65em .7em;border-radius:.4em}
    .ar-focus-kpis dd{font-size:1.13em;font-weight:650;font-variant-numeric:tabular-nums}
    .ar-focus .ar-asof{font-size:.85em;color:var(--u-tx2,var(--tx2))}
    .ar-focus-plan{border-inline-start:3px solid var(--u-accent,var(--accent));
      padding:.1em .85em .65em;margin:.8em 0;border-block:1px solid var(--u-bd,var(--line))}
    .ar-focus-stages{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65em 1em;
      list-style:none;padding:0;margin:.6em 0}
    .ar-focus-stages li p{margin:.15em 0}
    .ar-focus-data{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1em}
    .ar-focus-period{display:flex;align-items:center;flex-wrap:wrap;gap:.4em;margin:.45em 0}
    .ar-focus-period select{min-height:44px;max-width:100%;font:inherit;color:inherit;
      background:var(--u-bg,var(--bg));border:1px solid var(--u-bd,var(--line));border-radius:.3em;padding:.2em .4em}
    .ar-focus table{width:100%;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}
    .ar-focus table caption{text-align:start;color:var(--u-tx2,var(--tx2));font-size:.85em}
    .ar-focus table :is(th,td){padding:.45em .22em;border-bottom:1px solid var(--u-bd,var(--line));text-align:end}
    .ar-focus table tr>:first-child{text-align:start;width:20%}
    .ar-focus-sources{display:flex;flex-wrap:wrap;gap:.25em .9em;margin:.35em 0}
    .ar-focus-sources a{display:inline-flex;align-items:center;min-height:44px}
    @media(max-width:640px){.ar-focus-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
      .ar-focus-data,.ar-focus-stages{grid-template-columns:1fr}}
    @media(max-width:380px){.ar-metric{grid-template-columns:minmax(4.7em,24%) minmax(0,1fr)}}
  `;
  document.head.appendChild(style);
}

function appendCompanyLinks(host, companies, onCompany, companyUrl) {
  for (const company of companies) {
    const item = el(onCompany ? 'button' : 'a', 'ar-company', company.name);
    if (onCompany) {
      item.type = 'button';
      item.addEventListener('click', () => onCompany(company.code));
    } else {
      item.href = companyUrl(company.code);
    }
    host.appendChild(item);
  }
}

function metalTable(section, heading, unit, columns) {
  const table = el('table');
  const header = el('tr');
  for (const label of columns) {
    const cell = el('th', null, label);
    cell.scope = 'col';
    header.appendChild(cell);
  }
  const head = el('thead');
  head.appendChild(header);
  const body = el('tbody');
  table.append(el('caption', null, unit), head, body);
  table.setAttribute('aria-label', heading);
  section.appendChild(table);
  return body;
}

function fillMetalTable(body, rows) {
  body.replaceChildren();
  for (const [product, ...values] of rows) {
    const row = el('tr');
    const label = el('th', null, product);
    label.scope = 'row';
    row.append(label, ...values.map(value => el('td', null, value == null ? '—' : number.format(value))));
    body.appendChild(row);
  }
}

function renderPriorityDetail(host, record, {preview, onCompany, companyUrl}) {
  const detail = record.priorityDetail;
  const primary = detail.primaryProduct;
  const {resources = [], operations = [], economics} = detail;
  const reports = new Map();
  for (const row of record.output) {
    if (row.measure !== '产量' || row.unit !== '吨') continue;
    if (!reports.has(row.period)) reports.set(row.period, []);
    reports.get(row.period).push(row);
  }
  const firstPeriod = reports.keys().next().value;
  const mainMetal = resources.find(row => row.product === primary);
  const latest = reports.get(firstPeriod)?.find(row => row.product === primary);
  const tonnes = (value, approximate = false) =>
    value == null ? '—' : (approximate ? '约 ' : '') + number.format(value) + ' 吨';
  const formatRate = row => row.rate == null ? '' :
    tonnes(row.rate, row.approximate) + (row.ratePeriod || '/日');
  if (preview) {
    const overview = el('dl', 'ar-metrics');
    if (latest) addRow(overview, primary + '产量', tonnes(latest.value) + ' · ' + firstPeriod);
    if (mainMetal?.resources != null) addRow(overview, primary + '资源量', tonnes(mainMetal.resources));
    if (overview.childElementCount) host.appendChild(overview);
    return;
  }

  const content = el('div', 'ar-focus');
  appendCompanyLinks(content, record.companies, onCompany, companyUrl);
  if (detail.operator) content.appendChild(el('p', 'ar-context', detail.operator));
  const metrics = el('dl', 'ar-focus-kpis');
  const output = addRow(metrics, primary + '产量', '').lastElementChild;
  const sales = addRow(metrics, primary + '销量', '').lastElementChild;
  addRow(metrics, primary + '资源量', tonnes(mainMetal?.resources, detail.resourceApproximate));
  addRow(metrics, primary + '储量', tonnes(mainMetal?.reserves, detail.reserveApproximate));
  const asOf = el('p', 'ar-asof');
  content.append(metrics, asOf);

  if (economics) {
    content.appendChild(el('h3', null, '营收与盈利'));
    if (economics.period) content.appendChild(el('p', 'ar-asof', economics.period));
    if (economics.rows?.length) {
      const revenue = el('dl', 'ar-metrics');
      for (const row of economics.rows) addRow(revenue, row.label, row.text);
      content.appendChild(revenue);
    }
    if (economics.driver) content.appendChild(el('p', null, economics.driver));
    if (economics.basis) content.appendChild(el('p', 'ar-asof', economics.basis));
  }
  if (record.equity.length) {
    content.append(el('h3', null, '权益'), listOf(record.equity.map(row =>
      row.name + ' ' + (row.share == null ? '比例待核' : row.share + '%'))));
    if (detail.equityNote) content.appendChild(el('p', 'ar-asof', detail.equityNote));
  }
  if (operations.length || record.events.length) {
    const plan = el('section', 'ar-focus-plan');
    if (operations.length) {
      const stages = el('ol', 'ar-focus-stages');
      for (const stage of operations) {
        const item = el('li');
        item.appendChild(el('strong', null, [stage.stage, formatRate(stage)].filter(Boolean).join(' · ')));
        if (stage.text) item.appendChild(el('p', null, stage.text));
        stages.appendChild(item);
      }
      plan.append(el('h3', null, detail.operationsTitle || '现状、恢复与扩建'), stages);
    }
    if (record.events.length) plan.append(el('h3', null, '历史沿革'),
      listOf(record.events.map(row => [row.date, row.title, row.text].filter(Boolean).join(' · '))));
    content.appendChild(plan);
  }

  const tables = el('div', 'ar-focus-data');
  const production = el('section');
  const geology = el('section');
  const periodLabel = el('label', 'ar-focus-period', '报告期');
  const periodPicker = el('select');
  for (const period of reports.keys()) {
    const option = el('option', null, period);
    option.value = period;
    periodPicker.appendChild(option);
  }
  production.appendChild(el('h3', null, '分品种产销量'));
  if (reports.size) {
    if (reports.size > 1) {
      periodLabel.appendChild(periodPicker);
      production.appendChild(periodLabel);
    }
    const productionBody = metalTable(production, '分品种产销量', '单位：吨', ['品种', '产量', '销量']);
    const basis = el('p', 'ar-asof');
    production.appendChild(basis);
    function renderPeriod() {
      const period = periodPicker.value;
      const rows = reports.get(period);
      const main = rows.find(row => row.product === primary);
      output.textContent = tonnes(main?.value);
      sales.textContent = tonnes(main?.sales);
      asOf.textContent = ['产销 · ' + period,
        detail.resourceDate && '资源与储量 · ' + detail.resourceDate].filter(Boolean).join('　');
      fillMetalTable(productionBody, rows.map(row => [row.product, row.value, row.sales]));
      const evidence = [...new Set(rows.map(row =>
        [row.scope, row.basis].filter(Boolean).join(' · ')))].filter(Boolean);
      basis.replaceChildren();
      evidence.forEach((line, index) => {
        if (index) basis.appendChild(document.createElement('br'));
        appendEvidence(basis, line);
      });
    }
    periodPicker.addEventListener('change', renderPeriod);
    renderPeriod();
  } else {
    output.textContent = sales.textContent = '—';
    asOf.textContent = detail.resourceDate ? '资源与储量 · ' + detail.resourceDate : '';
  }
  if (detail.productionNote || !reports.size)
    production.appendChild(el('p', null, detail.productionNote || '矿山实际产销量待核。'));
  tables.appendChild(production);
  if (resources.length) {
    geology.appendChild(el('h3', null, '分品种资源量与储量'));
    const resourceBody = metalTable(geology, '分品种资源量与储量', '金属量 · 单位：吨',
      ['品种', '资源量', '储量']);
    fillMetalTable(resourceBody, resources.map(row => [row.product, row.resources, row.reserves]));
    if (detail.resourceNote) geology.appendChild(el('p', 'ar-asof', detail.resourceNote));
    tables.appendChild(geology);
  }
  content.appendChild(tables);

  const sources = el('div', 'ar-focus-sources');
  for (const [label, url] of detail.sources || []) {
    const link = el('a', null, label);
    link.href = url;
    sources.appendChild(link);
  }
  if (sources.childElementCount) content.append(el('h3', null, '来源'), sources);
  host.appendChild(content);
}

export function renderResearch(host, record, {preview = false, onCompany, companyUrl} = {}) {
  installResearchStyle();
  host.replaceChildren();
  host.classList.add('ar-reading');
  host.classList.toggle('ar-preview', preview);
  host.appendChild(el('p', 'ar-status', record.status || '状态待核'));
  if (record.priorityDetail) {
    renderPriorityDetail(host, record, {preview, onCompany, companyUrl});
    return;
  }
  const groups = new Map([['', {metrics: [], output: []}]]);
  const group = key => {
    if (!groups.has(key)) groups.set(key, {metrics: [], output: []});
    return groups.get(key);
  };
  record.metrics.forEach(row => group(row.product).metrics.push(row));
  record.output.forEach(row => group(row.productGroup).output.push(row));

  function renderGroup(data, limit = Infinity) {
    const list = el('dl', 'ar-metrics');
    const priority = ['产能', '装机', '产量', '资源量', '储量'];
    const latest = new Set();
    for (const row of [...data.output].sort((a,b) => b.period.localeCompare(a.period))) {
      if (preview) {
        const key = [row.product, row.measure, row.scope].join('/');
        if (latest.has(key)) continue;
        latest.add(key);
      }
      const suffix = [row.unit, row.scope].filter(Boolean).join(' · ');
      const label = row.measure;
      const title = [row.period, row.product].filter(Boolean).join(' ');
      const key = title ? label + ' · ' + title : label;
      addRow(list, key, [number.format(row.value), suffix].filter(Boolean).join(' '));
    }
    const metrics = [...data.metrics].sort((a,b) =>
      (priority.includes(a.label) ? priority.indexOf(a.label) : priority.length) -
      (priority.includes(b.label) ? priority.indexOf(b.label) : priority.length));
    for (const row of (preview ? metrics.slice(0,limit) : metrics)) addRow(list, row.label, row.text);
    return list;
  }

  if (preview) {
    const capacity = record.metrics.find(row => ['产能', '装机'].includes(row.label));
    const latest = [...record.output].filter(row => row.measure === '产量')
      .sort((a,b) => b.period.localeCompare(a.period))[0];
    host.appendChild(renderGroup({metrics: capacity ? [capacity] : [], output: latest ? [latest] : []}, 1));
    return;
  }
  for (const [name, data] of groups) {
    if (!data.metrics.length && !data.output.length) continue;
    host.append(el('h3', null, name || '项目指标'), renderGroup(data));
  }
  const core = el('dl', 'ar-metrics');
  const known = new Set(record.metrics.map(row => row.label));
  if (record.type === 'mine' || record.type === 'oil') {
    for (const label of ['产能', '产量', '资源量', '储量']) {
      if (known.has(label) || (label === '产量' && (record.output.some(row => row.measure === label) ||
          known.has('产量披露') || known.has('规模和产量披露')))) continue;
      addRow(core, label, '待核');
    }
  } else if (!record.output.length && !known.has('产量披露') && !known.has('规模和产量披露')) {
    addRow(core, record.type === 'power' ? '实际发电量' : '实际产量', '待核');
  }
  if (core.childElementCount) host.appendChild(core);
  if (record.companies.length || record.equity.length) {
    host.appendChild(el('h3', null, '公司与权益'));
    appendCompanyLinks(host, record.companies, onCompany, companyUrl);
    if (record.equity.length) host.appendChild(listOf(record.equity.map(row =>
      row.name + ' ' + (row.share == null ? '比例待核' : row.share + '%'))));
  }
  if (record.notes.length) host.append(el('h3', null, '经营与口径'), listOf(record.notes));
  if (record.events.length) host.appendChild(disclosure('经营事件', listOf(record.events.map(row =>
    [row.date, row.title, row.text].filter(Boolean).join(' · ')))));
  if (record.financials.length) host.appendChild(disclosure('项目财务', listOf(record.financials.map(row =>
    [row.y, row.rev == null ? '' : '营收 ' + row.rev + ' 亿元',
      row.np == null ? '' : '净利润 ' + row.np + ' 亿元', row.b].filter(Boolean).join(' · ')))));
  const evidence = new Set(record.sources);
  record.output.filter(row => row.basis).forEach(row => evidence.add(
    [row.period, row.product, row.basis].filter(Boolean).join(' · ')));
  record.equity.filter(row => row.basis).forEach(row => evidence.add(row.name + ' · ' + row.basis));
  host.appendChild(disclosure('来源与披露口径', evidence.size ? listOf([...evidence]) :
    el('p', null, '此条资料的出处待补。')));
}
