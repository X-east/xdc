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
    @media(max-width:380px){.ar-metric{grid-template-columns:minmax(4.7em,24%) minmax(0,1fr)}}
  `;
  document.head.appendChild(style);
}

export function renderResearch(host, record, {preview = false, onCompany, companyUrl} = {}) {
  installResearchStyle();
  host.replaceChildren();
  host.classList.add('ar-reading');
  host.classList.toggle('ar-preview', preview);
  host.appendChild(el('p', 'ar-status', record.status || '状态待核'));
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
    for (const company of record.companies) {
      const item = el(onCompany ? 'button' : 'a', 'ar-company', company.name);
      if (onCompany) {
        item.type = 'button';
        item.addEventListener('click', () => onCompany(company.code));
      } else {
        item.href = companyUrl(company.code);
      }
      host.appendChild(item);
    }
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
