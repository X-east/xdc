/* 投资者研究 · 在线单页动态壳运行时（Block Registry 架构）
 * ============================================================================
 * 单页壳读取 manifest.json + ../data/<name>.json，按每人的 layout/slots/customBlocks
 * 动态拼装模块：
 *   1) 标准 13 区块（title/kpis/style/perf/hold/now/logic/others/mine/risk/links/foot/expand）
 *   2) 扩展积木（pics/alias/chain/frame/series/articles/todo）
 *   3) 通用自定义积木 customBlocks（text/list/cards/steps/table）
 *   4) 整页手写特例（manifest.standalone）自动跳转到独立页 <name>.html
 *
 * 与离线构建路径同源的数据契约与编辑内核（window.MPEdit）。
 */
(function () {
  'use strict';

  const app = document.getElementById('invApp');
  if (!app) return;

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const safeHref = u => {
    const s = String(u == null ? '' : u).trim();
    return /^(?:https?:\/\/|\/|\.\.?\/|#)/i.test(s) ? esc(s) : '#';
  };

  const num = v => (v === null || v === undefined || v === '') ? NaN
    : (typeof v === 'number' ? v : Number(String(v).replace(/[%+＋\s]/g, '')));
  const fmt = v => isNaN(num(v)) ? '未公开' : (num(v) > 0 ? '+' : '') + num(v).toFixed(2) + '%';
  const cls = v => isNaN(num(v)) ? 'na' : (num(v) >= 0 ? 'up' : 'down');
  const fmtNav = v => (v === null || v === undefined || v === '') ? '未公开'
    : (isNaN(Number(v)) ? '未公开' : Number(v).toFixed(2));
  const barColor = v => isNaN(num(v)) ? '#64748b' : (num(v) >= 0 ? '#e24b4a' : '#3fb950');
  const barItem = d => d.src === 'table'
    ? ({ color: 'rgba(0,0,0,0)', borderColor: barColor(d.r), borderWidth: 1.5, borderType: 'dashed' })
    : ({ color: barColor(d.r), borderRadius: [3, 3, 0, 0] });
  const yLab = d => (d && d.y2) ? d.y + '–' + d.y2 : (d ? d.y : '');
  const rShow = d => isNaN(num(d && d.r)) ? ((d && d.rText) ? d.rText : '未公开') : fmt(d && d.r);
  const rCls = d => isNaN(num(d && d.r)) ? 'na' : cls(d && d.r);
  const rNote = d => (d && d.rNote) ? d.rNote : '';
  const fmtNum = n => n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n);
  const has = v => !!(v && v.length);
  const $ = id => document.getElementById(id);

  const ACT_CLS = {
    '买入': 'a-buy', '加仓': 'a-buy', '换仓': 'a-swap',
    '减仓': 'a-cut', '清仓': 'a-cut', '持有': 'a-hold', '其它': 'a-misc',
  };

  function movesHtml(ms, i) {
    if (!ms || !ms.length) return '';
    return ms.map((m, j) => `<div class="mv">
      <span class="mv-a ${ACT_CLS[m.act] || 'a-misc'}" data-edit="perf.years.${i}.moves.${j}.act">${esc(m.act)}</span>
      <div>
        <div class="mv-w" data-edit="perf.years.${i}.moves.${j}.what">${esc(m.what)}</div>
        <div class="mv-y" data-edit="perf.years.${i}.moves.${j}.why">${esc(m.why)}</div>
      </div></div>`).join('');
  }

  function normalizeOthers(data) {
    const o = data.others;
    if (o && !Array.isArray(o) && typeof o === 'object') {
      if (o.note && !data.othersNote) data.othersNote = String(o.note);
      data.others = Array.isArray(o.rows) ? o.rows : [];
    } else if (!Array.isArray(o)) {
      data.others = [];
    }
    return data;
  }

  function quoteOf(q) {
    return typeof q === 'string' ? { t: q, s: '' } : { t: (q && q.t) || '', s: (q && q.s) || '' };
  }

  function quoteEditPath(i, q) {
    return typeof q === 'string' ? ('style.quotes.' + i) : ('style.quotes.' + i + '.t');
  }

  function showState(title, msg) {
    app.innerHTML = `<div class="inv-shell-state">
      <h1>${esc(title)}</h1>
      <p>${esc(msg)}</p>
      <a class="inv-shell-back" href="index.html">← 返回投资者列表</a>
    </div>`;
  }

  function naBox(mark, html) {
    return `<div class="inv-na" data-inv-na="${esc(mark)}">${html}</div>`;
  }

  function insertAfter(order, target, items) {
    const next = order.slice();
    const toAdd = items.filter(x => !next.includes(x));
    if (!toAdd.length) return next;
    const idx = next.indexOf(target);
    if (idx >= 0) next.splice(idx + 1, 0, ...toAdd);
    else next.push(...toAdd);
    return next;
  }

  function insertBefore(order, target, items) {
    const next = order.slice();
    const toAdd = items.filter(x => !next.includes(x));
    if (!toAdd.length) return next;
    const idx = next.indexOf(target);
    if (idx >= 0) next.splice(idx, 0, ...toAdd);
    else next.push(...toAdd);
    return next;
  }

  function renderCustomBlock(cb, idx) {
    const id = String(cb.id || ('custom-' + idx));
    const title = cb.title || '扩展模块';
    const hint = cb.hint ? `<div class="hint">${esc(cb.hint)}</div>` : '';
    const kind = cb.kind || 'text';
    let body = '';
    if (kind === 'list') {
      const items = Array.isArray(cb.items) ? cb.items : [];
      body = `<div class="card"><ul class="cb-list">${items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
    } else if (kind === 'cards') {
      const items = Array.isArray(cb.items) ? cb.items : [];
      body = `<div class="cb-cards">${items.map(c => `<div class="cb-card">
        <div class="cb-card-h"><h3>${esc(c.title || c.t || '')}</h3>${c.badge ? `<span class="cb-badge">${esc(c.badge)}</span>` : ''}</div>
        <p>${esc(c.desc || c.d || '')}</p>
        ${c.quote ? `<div class="quote">${esc(c.quote)}</div>` : ''}
      </div>`).join('')}</div>`;
    } else if (kind === 'steps') {
      const items = Array.isArray(cb.items) ? cb.items : [];
      body = `<div class="card"><div class="chain">${items.map((s, i) => `<div class="ch" data-n="${esc(s.n != null ? s.n : (i + 1))}">
        <div class="ch-t"><span>${esc(s.title || s.t || '')}</span>${s.tag ? `<em class="${s.tag === '现在' ? 'dao' : ''}">${esc(s.tag)}</em>` : ''}</div>
        <div class="ch-d">${esc(s.desc || s.d || '')}</div>
      </div>`).join('')}</div></div>`;
    } else if (kind === 'table') {
      const headers = Array.isArray(cb.headers) ? cb.headers : [];
      const rows = Array.isArray(cb.rows) ? cb.rows : [];
      body = `<div class="card"><table>
        ${headers.length ? `<thead><tr>${headers.map((h, ci) => `<th${ci === 0 ? ' class="l"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>` : ''}
        <tbody>${rows.map(r => `<tr>${(Array.isArray(r) ? r : []).map((cell, ci) => `<td${ci === 0 ? ' class="l"' : ''}>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    } else {
      const paras = Array.isArray(cb.items) ? cb.items : (cb.text ? [cb.text] : []);
      body = `<div class="card cb-text">${paras.map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
    }
    return `<section id="${esc(id)}" class="custom-block"><h2>${esc(title)}</h2>${hint}${body}</section>`;
  }

  function buildMetaHtml(ex) {
    if (!ex) return '';
    const tags = [];
    const gt = (ex.groups && ex.groups.length) ? ex.groups
      : ((ex.tier && ex.tier !== '其他') ? [ex.tier] : []);
    if (gt.length) tags.push(`<span class="inv-tag t">${esc(gt.join(' · '))}</span>`);
    if (ex.school) tags.push(`<span class="inv-tag k">${esc(ex.school)}</span>`);
    if (ex.sector) tags.push(`<span class="inv-tag">${esc(ex.sector)}</span>`);
    if (ex.fol) tags.push(`<span class="inv-tag">雪球粉丝 <i>${esc(fmtNum(ex.fol))}</i></span>`);
    return tags.length ? `<div class="inv-meta">${tags.join('')}</div>` : '';
  }

  function createController(manifest, name, initialData) {
    const EDIT = window.MPEdit;
    const DATA = normalizeOthers(initialData);
    const ORIGINAL = JSON.parse(JSON.stringify(DATA));
    const lsKey = (manifest.lsKeys && manifest.lsKeys[name]) || ('inv-' + name);

    if (EDIT) {
      EDIT.init({ module: 'inv', name, src: name + '.json', lsKey, original: ORIGINAL, data: () => DATA });
      EDIT.applyTo(DATA, ORIGINAL);
      normalizeOthers(DATA);
    }

    const isEditing = () => !!(EDIT && EDIT.isOn && EDIT.isOn());
    const defaults = manifest.defaults || {};
    const mLayout = (manifest.layouts && manifest.layouts[name]) || {};
    const dLayout = (DATA.layout && typeof DATA.layout === 'object') ? DATA.layout : {};
    const layout = {
      ...mLayout,
      ...dLayout,
      heads: { ...(defaults.heads || {}), ...(mLayout.heads || {}), ...(dLayout.heads || {}) },
      root: { ...(mLayout.root || {}), ...(dLayout.root || {}) },
      slots: Array.from(new Set([...(mLayout.slots || []), ...(dLayout.slots || [])])),
    };
    const titles = layout.titles || defaults.titles || [
      ['research', '第三方研究'],
      ['memo', '个人投资回忆录（五篇）'],
      ['year', '年度总结'],
      ['quote', '方法原话出处'],
    ];
    const ex = (manifest.enrich && manifest.enrich[name]) || {};
    const standaloneSet = new Set(manifest.standalone || []);
    const modeKey = 'inv:mode';
    let mode = 'abc';
    try { if (sessionStorage.getItem(modeKey) === 'rec') mode = 'rec'; } catch (e) {}

    // 品牌色与 KPI 列数：颜色变量仅在深色默认主题（无 data-theme）生效，
    // 切换浅色主题时让位给 theme_palette.py 的高对比度浅色令牌，避免内联 style 压死浅色主题。
    const rootCssParts = [];
    const darkVars = Object.entries(layout.root)
      .filter(([k, v]) => k.startsWith('--') && v != null && k !== '--kpi-cols')
      .map(([k, v]) => `${k}:${String(v)};`);
    if (darkVars.length) rootCssParts.push(`:root:not([data-theme]){${darkVars.join(' ')}}`);
    if (layout.kpiCols) rootCssParts.push(`:root{--kpi-cols:${String(layout.kpiCols)};}`);
    let rootStyle = document.getElementById('inv-root-vars');
    if (rootCssParts.length) {
      if (!rootStyle) {
        rootStyle = document.createElement('style');
        rootStyle.id = 'inv-root-vars';
        document.head.appendChild(rootStyle);
      }
      rootStyle.textContent = rootCssParts.join('\n');
    } else if (rootStyle) {
      rootStyle.remove();
    }
    const accentColor = layout.root['--accent'] || '#a78bfa';
    document.title = name + ' · 投资者研究';

    const hasSlot = s => layout.slots.includes(s);
    const hasStbd = hasSlot('stbd');
    const hasAlias = hasSlot('alias') || has(DATA.aliases);
    const hasPics = hasSlot('pics') || has(DATA.pics);
    const showTitleExtra = (hasStbd && (DATA.xueqiuId || DATA.wechat)) || Boolean(DATA.realName || DATA.weibo);

    function resolveOrder() {
      let order = Array.isArray(layout.blocks) && layout.blocks.length
        ? layout.blocks.slice()
        : (defaults.order || ['title', 'kpis', 'style', 'perf', 'hold', 'now', 'logic', 'others', 'mine', 'risk', 'links', 'foot', 'expand']).slice();
      if (hasStbd || DATA.chain || DATA.frame || DATA.series) {
        const afterStyle = [];
        if (DATA.chain) afterStyle.push('chain');
        if (DATA.frame) afterStyle.push('frame');
        if (DATA.series) afterStyle.push('series');
        order = insertAfter(order, 'style', afterStyle);
      }
      if (hasStbd || DATA.articles) {
        if (DATA.articles) order = insertAfter(order, 'risk', ['articles']);
      }
      if (hasAlias) {
        order = insertAfter(order, 'others', ['alias']);
      }
      if (hasStbd || has(DATA.todo)) {
        if (has(DATA.todo)) order = insertAfter(order, 'links', ['todo']);
      }
      return order;
    }

    const headOf = (id, fallback) => layout.heads[id] || fallback;
    const customBlocks = Array.isArray(DATA.customBlocks) ? DATA.customBlocks : [];

    // ── Block Registry：每块独立负责自己的 HTML 生成 ──
    const BLOCKS = {
      title() {
        let extra = '';
        if (showTitleExtra) {
          const parts = [];
          if (DATA.xueqiuId) parts.push(`雪球 <b data-edit="xueqiuId">${esc(DATA.xueqiuId)}</b>`);
          if (DATA.wechat) parts.push(`微信公众号 <b data-edit="wechat">${esc(DATA.wechat)}</b>`);
          if (DATA.weibo) {
            parts.push(DATA.weiboUrl
              ? `微博 <a href="${safeHref(DATA.weiboUrl)}" target="_blank" rel="noopener noreferrer" data-edit="weibo">${esc(DATA.weibo)}</a>`
              : `微博 <b data-edit="weibo">${esc(DATA.weibo)}</b>`);
          }
          if (DATA.realName) parts.push(`<span data-edit="realName">${esc(DATA.realName)}</span>`);
          if (parts.length) extra = `<p class="who">${parts.join(' · ')}</p>`;
        }
        return `<h1 data-edit="name">${esc(DATA.name || name)}</h1>
          <p class="sub" data-edit="tagline">${esc(DATA.tagline || '')}</p>
          ${buildMetaHtml(ex)}
          ${extra}`;
      },
      kpis() {
        const rows = Array.isArray(DATA.kpis) ? DATA.kpis : [];
        return `<div class="kpis" id="kpis">${rows.map((k, i) =>
          `<div class="kpi"><b data-edit="kpis.${i}.v">${esc(k.v)}</b><span data-edit="kpis.${i}.l">${esc(k.l)}</span></div>`
        ).join('')}</div>`;
      },
      style() {
        const st = DATA.style || {};
        const stages = Array.isArray(st.stages) ? st.stages : [];
        const prins = Array.isArray(st.principles) ? st.principles : [];
        const quotes = Array.isArray(st.quotes) ? st.quotes : [];
        return `<section id="style">
          <h2>${esc(headOf('style', '投资风格'))}</h2>
          <div class="hint" data-edit="style.summary">${esc(st.summary || '')}</div>
          ${stages.length
            ? `<div class="evo" id="stages">${stages.map((s, i) =>
                `<div class="stage"><div class="yr" data-edit="style.stages.${i}.period">${esc(s.period)}</div>
                <h3 data-edit="style.stages.${i}.title">${esc(s.title)}${s.pending ? '<span class="pend">待补</span>' : ''}</h3>
                <p data-edit="style.stages.${i}.desc">${esc(s.desc)}</p></div>`).join('')}</div>`
            : naBox('stages', '未整理出投资阶段：其公开表述里未见可按时间切分的做法变化。')}
          <div class="card" style="margin-top:14px">
            ${prins.length
              ? `<div class="prin" id="principles">${prins.map((p, i) =>
                  `<div><b data-edit="style.principles.${i}.t">${esc(p.t)}</b>
                  <span data-edit="style.principles.${i}.d">${esc(p.d)}</span></div>`).join('')}</div>`
              : naBox('principles', '未整理出成文的投资原则。')}
            ${quotes.length
              ? (layout.quoteStyle === 'grid'
                  ? `<div style="font-size:13px;color:var(--tx2);margin:18px 0 10px">原话</div>
                     <div class="qs-grid" id="quotes">${quotes.map((q, i) => {
                       const o = quoteOf(q);
                       return `<div class="q-i" data-edit="${quoteEditPath(i, q)}">${esc(o.t)}${o.s ? `<i>${esc(o.s)}</i>` : ''}</div>`;
                     }).join('')}</div>`
                  : `<div id="quotes">${quotes.map((q, i) => {
                      const o = quoteOf(q);
                      return `<div class="quote" data-edit="${quoteEditPath(i, q)}">${esc(o.t)}${o.s ? `<span class="qs">— ${esc(o.s)}</span>` : ''}</div>`;
                    }).join('')}</div>`)
              : naBox('quotes', '暂无可用原话。')}
          </div>
        </section>`;
      },
      chain() {
        const ch = DATA.chain;
        if (!ch) return '';
        const steps = Array.isArray(ch.steps) ? ch.steps : [];
        return `<section id="chain">
          <h2>${esc(headOf('chain', '长牛的产业顺序'))}</h2>
          <div class="hint" data-edit="chain.note">${esc(ch.note || '')}</div>
          <div class="card">
            <div class="chain" id="chainBox">${steps.map((s, i) =>
              `<div class="ch" data-n="${esc(s.n)}">
                <div class="ch-t"><span data-edit="chain.steps.${i}.t">${esc(s.t)}</span>
                <em class="${(s.tag === '现在' || s.tag === '道') ? 'dao' : ''}" data-edit="chain.steps.${i}.tag">${esc(s.tag)}</em></div>
                <div class="ch-d" data-edit="chain.steps.${i}.d">${esc(s.d)}</div>
              </div>`).join('')}</div>
            <div class="quote" style="margin-top:16px" data-edit="chain.quote">${esc(ch.quote || '')}</div>
          </div>
        </section>`;
      },
      frame() {
        const fr = DATA.frame;
        if (!fr) return '';
        const steps = Array.isArray(fr.steps) ? fr.steps : [];
        return `<section id="frame">
          <h2>${esc(headOf('frame', '研究一个资产的三步'))}</h2>
          <div class="hint" data-edit="frame.note">${esc(fr.note || '')}</div>
          <div class="frame" id="frameBox">${steps.map((s, i) =>
            `<div class="fr"><div class="fr-n" data-edit="frame.steps.${i}.n">${esc(s.n)}</div>
              <div class="fr-t" data-edit="frame.steps.${i}.t">${esc(s.t)}</div>
              <div class="fr-d" data-edit="frame.steps.${i}.d">${esc(s.d)}</div></div>`).join('')}</div>
          <div class="quote" style="margin-top:14px" data-edit="frame.quote">${esc(fr.quote || '')}</div>
        </section>`;
      },
      series() {
        const sr = DATA.series;
        if (!sr) return '';
        const items = Array.isArray(sr.items) ? sr.items : [];
        return `<section id="series">
          <h2>${esc(headOf('series', '百年变局下的大宗商品（四篇）'))}</h2>
          <div class="hint" data-edit="series.note">${esc(sr.note || '')}</div>
          <div class="series" id="seriesBox">${items.map((s, i) =>
            `<div class="sr"><div class="sr-n" data-edit="series.items.${i}.n">${esc(s.n)}</div>
              <div class="sr-t" data-edit="series.items.${i}.t">${esc(s.t)}</div>
              <div class="sr-d" data-edit="series.items.${i}.d">${esc(s.d)}</div>
              <div class="sr-k" data-edit="series.items.${i}.key">${esc(s.key)}</div>
              <div class="sr-p" data-edit="series.items.${i}.pos">对应持仓：${esc(s.pos)}</div></div>`).join('')}</div>
        </section>`;
      },
      perf() {
        const p = DATA.perf || {};
        const years = Array.isArray(p.years) ? p.years : [];
        const hasTable = years.some(d => d && d.src === 'table');
        const picsHtml = hasPics && has(DATA.pics)
          ? `<div class="hint">以下截图来自作者公开晒出的历史年度收益率，对应同一份数据合同，<b>未公开年份不在此列</b>。</div>
             <div class="pics" id="pics">${DATA.pics.map(pic =>
               `<a class="pic" href="${safeHref(pic.url)}" target="_blank" rel="noopener noreferrer">
                  <img loading="lazy" src="${safeHref(pic.url)}" alt="${esc(pic.year)}">
                  <div class="cap"><b>${esc(pic.year)}</b> · ${esc(pic.caption)}</div>
                </a>`).join('')}</div>`
          : '';
        return `<section id="perf">
          <h2>${esc(headOf('perf', '业绩'))}</h2>
          <div class="hint" data-edit="perf.note">${esc(p.note || '')}</div>
          <div class="card">
            ${years.length
              ? `<div class="tabs">
                  <button class="tab on" data-c="both" type="button">收益 + 净值</button>
                  <button class="tab" data-c="bar" type="button">年度收益</button>
                  <button class="tab" data-c="nav" type="button">净值曲线</button>
                </div>
                <div id="chart" class="chart"></div>
                <div class="tnote" id="yearNote">柱顶为当年收益率，点为年末净值。${hasPics ? '本人未公开的年份不显示柱与数值，当年的持仓与调仓仍见下一节。' : ''}${hasTable ? ' <b>虚线柱</b>为该年数值取自第三方整理表格、本人未披露该年，仅作对照。' : ''}</div>`
              : naBox('chart', '未整理出逐年收益，因此没有曲线可画。')}
          </div>
          ${picsHtml}
        </section>`;
      },
      hold() {
        const years = Array.isArray(DATA.perf && DATA.perf.years) ? DATA.perf.years : [];
        const tlRows = years.map((d, i) => ({ d, i }))
          .filter(o => o.d && (o.d.hold || o.d.body || (o.d.moves && o.d.moves.length)));
        let inner;
        if (!years.length) {
          inner = `<div class="tl inv-hide" id="tl"></div>` + naBox('tl', '<b>逐年持仓与调仓尚未整理。</b>这一节需要该人各年度的「年度总结」原帖（含当年收益、年末持仓与逐笔调仓理由）。历年总结定位到之前此节保持留空，缺口记在页面末的「待补数据」里。');
        } else if (!tlRows.length) {
          inner = `<div class="tl inv-hide" id="tl"><div class="hint">本人未公开逐年持仓与调仓记录。</div></div>`;
        } else {
          inner = `<div class="tl" id="tl">${tlRows.map(({ d, i }) =>
            `<div class="yr ${d.r < 0 ? 'warn' : ''}">
              <div class="yr-h"><span class="y">${esc(yLab(d))}</span>
                <span class="r ${rCls(d)}" data-edit="perf.years.${i}.${(d.r == null && d.rText) ? 'rText' : 'r'}">${esc(rShow(d))}</span>${rNote(d) ? `<span class="rk" data-edit="perf.years.${i}.rNote">${esc(rNote(d))}</span>` : ''}
                <span class="h" data-edit="perf.years.${i}.hold">${esc(d.hold) || '持仓未公开'}</span></div>
              <div class="yr-b">
                <div class="mvs">${movesHtml(d.moves, i)}</div>
                ${d.body ? `<div style="margin-top:11px;padding-top:11px;border-top:1px dashed var(--line)" data-edit="perf.years.${i}.body">${esc(d.body)}</div>` : ''}
              </div>
            </div>`).join('')}</div>`;
        }
        return `<section id="hold">
          <h2>${esc(headOf('hold', '每年持仓与调仓'))}${layout.holdPend ? `<span class="pend">${esc(layout.holdPend)}</span>` : ''}</h2>
          ${layout.holdHint ? `<div class="hint">${esc(layout.holdHint)}</div>` : ''}
          <div class="card">${inner}</div>
        </section>`;
      },
      now() {
        const c = DATA.current || {};
        const rows = Array.isArray(c.rows) ? c.rows : [];
        const cubesHtml = has(ex.cubes)
          ? `<div class="card inv-x" data-inv="cubes">
              <div class="say-h"><b>雪球组合</b><i>组合口径 · 非本人账户</i></div>
              <div class="note">本人名下仍在运作的雪球组合（成立满 1 年、净值 120 天内有更新）。组合与个人账户是两套仓位，收益率<b>不可等同</b>，此处仅作第三方旁证。</div>
              <table><thead><tr><th class="l">组合</th><th>净值</th><th>年化</th><th>年限</th></tr></thead>
              <tbody>${ex.cubes.map(cb => {
                const cagr = cb.cagr == null ? '—' : (cb.cagr > 0 ? '+' : '') + cb.cagr.toFixed(1) + '%';
                return `<tr><td class="l">${esc(cb.n)} <span class="sy">${esc(cb.sym)}</span></td>
                  <td>${cb.nv == null ? '—' : cb.nv.toFixed(2)}</td>
                  <td class="${cb.cagr >= 0 ? 'up' : 'down'}">${esc(cagr)}</td>
                  <td>${esc(Number(cb.y).toFixed(1))} 年</td></tr>`;
              }).join('')}</tbody></table>
            </div>`
          : '';
        return `<section id="now">
          <h2>${esc(headOf('now', '披露持仓与关注标的'))}</h2>
          ${layout.nowHint ? `<div class="hint">${esc(layout.nowHint)}</div>` : ''}
          <div class="card">
            ${rows.length
              ? `<table><thead><tr><th class="l">标的</th><th>仓位</th><th class="l">买入时点 / 成本逻辑</th></tr></thead>
                 <tbody id="curRows">${rows.map((r, i) =>
                   `<tr><td class="l" data-edit="current.rows.${i}.name">${esc(r.name)}</td>
                   <td data-edit="current.rows.${i}.pos">${esc(r.pos)}</td>
                   <td class="l" style="color:var(--tx2);font-size:12px" data-edit="current.rows.${i}.why">${esc(r.why)}</td></tr>`
                 ).join('')}</tbody></table>`
              : naBox('curRows', '暂无持仓或关注标的资料。')}
            <div class="quote" data-edit="current.quote">${esc(c.quote || '')}</div>
            <p style="font-size:13px;color:var(--tx2);margin-top:10px" data-edit="current.analysis">${esc(c.analysis || '')}</p>
            <p style="font-size:12px;color:var(--tx3);margin-top:8px" data-edit="current.note">${esc(c.note || '')}</p>
          </div>
          ${cubesHtml}
        </section>`;
      },
      logic() {
        const isObj = Boolean(DATA.logic && !Array.isArray(DATA.logic) && typeof DATA.logic === 'object');
        const note = isObj ? (DATA.logic.note || '') : '';
        const items = isObj
          ? (Array.isArray(DATA.logic.items) ? DATA.logic.items : [])
          : (Array.isArray(DATA.logic) ? DATA.logic : []);
        const pre = isObj ? 'logic.items' : 'logic';
        return `<section id="logic">
          <h2>${esc(headOf('logic', '各阶段持仓逻辑与复盘'))}${layout.logicPend ? `<span class="pend">${esc(layout.logicPend)}</span>` : ''}</h2>
          ${note ? `<div class="hint" data-edit="logic.note">${esc(note)}</div>` : ''}
          <div class="card" id="logicBox">${items.length
            ? items.map((l, i) =>
                `<div class="stage ${l.warn ? 'warn' : ''}" style="margin-bottom:14px">
                  <div class="yr" data-edit="${pre}.${i}.period">${esc(l.period)}</div>
                  <h3 data-edit="${pre}.${i}.title">${esc(l.title)}</h3>
                  <p data-edit="${pre}.${i}.desc">${esc(l.desc)}</p></div>`).join('')
            : naBox('logicBox', '未整理出各阶段持仓逻辑与复盘。')}</div>
        </section>`;
      },
      others() {
        const rows = Array.isArray(DATA.others) ? DATA.others : [];
        const hint = (hasStbd || DATA.othersNote)
          ? `<div class="hint" data-edit="othersNote">${esc(DATA.othersNote || '')}</div>`
          : '';
        return `<section id="others">
          <h2>${esc(headOf('others', '外部评价与帖文拆解'))}</h2>
          ${hint}
          <div id="othersBox">${rows.length
            ? rows.map((o, i) =>
                `<div class="say"><div class="say-h"><b data-edit="others.${i}.who">${esc(o.who)}</b>
                  <i data-edit="others.${i}.date">${esc(o.date)}</i></div>
                  <p data-edit="others.${i}.text">${esc(o.text)}</p>
                  ${o.link ? `<div style="margin-top:8px"><a href="${safeHref(o.link)}" target="_blank" rel="noopener noreferrer">查看原帖 →</a></div>` : ''}</div>`).join('')
            : naBox('othersBox', '未检索到第三方整理或本人代表帖的逐帖拆解。')}</div>
        </section>`;
      },
      alias() {
        const rows = Array.isArray(DATA.aliases) ? DATA.aliases : [];
        if (!rows.length) return '';
        return `<section id="alias">
          <h2>${esc(headOf('alias', '小号（同一人的其它账号）'))}</h2>
          <div class="hint">同一人的多个账号合并在本模块，<b>不另开页面、也不另记一份业绩</b>——业绩是人的，不是号的。</div>
          <div id="aliasBox">${rows.map((a, i) =>
            `<div class="say">
              <div class="say-h"><b data-edit="aliases.${i}.name">${esc(a.name)}</b>
                <i data-edit="aliases.${i}.relation">${esc(a.relation || '')}</i></div>
              <p><b style="color:var(--tx2)">开号</b>　<span data-edit="aliases.${i}.opened">${esc(a.opened || '未公开')}</span>
                 　<b style="color:var(--tx2)">规模</b>　<span data-edit="aliases.${i}.scale">${esc(a.scale || '未公开')}</span></p>
              <p><b style="color:var(--tx2)">开号原因</b>　<span data-edit="aliases.${i}.why">${esc(a.why || '')}</span></p>
              <p><b style="color:var(--tx2)">内容侧重</b>　<span data-edit="aliases.${i}.focus">${esc(a.focus || '')}</span></p>
              <p><b style="color:var(--tx2)">与主号差异</b>　<span data-edit="aliases.${i}.diff">${esc(a.diff || '')}</span></p>
              <p><b style="color:var(--tx2)">业绩</b>　<span data-edit="aliases.${i}.perf">${esc(a.perf || '')}</span></p>
              <div class="links">${(a.key || []).map((l, j) =>
                l[1]
                  ? `<a href="${safeHref(l[1])}" target="_blank" rel="noopener noreferrer"><span data-edit="aliases.${i}.key.${j}.0">${esc(l[0])}</span><i data-edit="aliases.${i}.key.${j}.2">${esc(l[2])}</i></a>`
                  : `<a><span data-edit="aliases.${i}.key.${j}.0">${esc(l[0])}</span><i data-edit="aliases.${i}.key.${j}.2">${esc(l[2])}</i></a>`).join('')}</div>
              ${a.xueqiuId ? `<div style="margin-top:4px"><a href="${safeHref('https://xueqiu.com/' + a.xueqiuId)}" target="_blank" rel="noopener noreferrer">打开 @${esc(a.name)} 的雪球主页 →</a></div>` : ''}
            </div>`).join('')}</div>
        </section>`;
      },
      mine() {
        const m = DATA.mine || {};
        return `<section id="mine">
          <h2>${esc(headOf('mine', '评价'))}</h2>
          <div class="say mine">
            <div class="say-h"><b>AI 评价</b><i id="aiDate">${esc(m.updated ? ('AI 整理于 ' + m.updated) : '')}</i></div>
            <p data-edit="mine.ai" style="white-space:pre-wrap">${esc(m.ai || '')}</p>
          </div>
          <div class="say mine user">
            <div class="say-h"><b>我的评价</b><i id="mineDate">${esc(m.userUpdated ? ('更新于 ' + m.userUpdated) : '（本人待填）')}</i></div>
            <p data-edit="mine.user" placeholder="（本人待填）" style="white-space:pre-wrap">${esc(m.user || '')}</p>
          </div>
        </section>`;
      },
      risk() {
        const rk = DATA.risk || {};
        const qs = Array.isArray(rk.quotes) ? rk.quotes : [];
        const pts = Array.isArray(rk.points) ? rk.points : [];
        const extra = [];
        if (rk.view) extra.push(`<div class="rv"><b>风险观</b><p data-edit="risk.view">${esc(rk.view)}</p></div>`);
        if (rk.avoid) extra.push(`<div class="rv"><b>避坑要点</b><p data-edit="risk.avoid">${esc(rk.avoid)}</p></div>`);
        if (rk.note) extra.push(`<div class="rn" data-edit="risk.note">${esc(rk.note)}</div>`);
        return `<section id="risk">
          <h2>${esc(headOf('risk', '风险与他自己的反思'))}</h2>
          <div class="card">
            ${qs.length
              ? `<div id="riskQuotes">${qs.map((q, i) => `<div class="quote" data-edit="risk.quotes.${i}">${esc(q)}</div>`).join('')}</div>`
              : naBox('riskQuotes', '暂无风险相关原话。')}
            ${pts.length
              ? `<ul id="riskPoints" style="font-size:13px;color:var(--tx2);margin:12px 0 0 20px">${pts.map((p, i) => `<li data-edit="risk.points.${i}">${esc(p)}</li>`).join('')}</ul>`
              : naBox('riskPoints', '未整理出风险要点。')}
          </div>
          ${extra.length ? `<div class="card inv-x" data-inv="riskx">${extra.join('')}</div>` : ''}
        </section>`;
      },
      articles() {
        const arts = DATA.articles;
        if (!arts) return '';
        const groups = Array.isArray(arts.groups) ? arts.groups : [];
        return `<section id="articles">
          <h2>${esc(headOf('articles', '核心长文索引'))}</h2>
          <div class="hint" id="artNote">${esc(arts.note || '')}</div>
          <div class="card"><div class="arts" id="artBox">${groups.map(g =>
            `<div class="art-grp"><h3>${esc(g.cat)} <span class="n">${(g.items || []).length} 篇</span></h3>
              ${(g.items || []).map(a =>
                `<div class="art"><div class="b">
                  <div class="t"><a href="${safeHref(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a></div>
                  <div class="p">${esc(a.point)}</div>
                  <div class="meta">${esc(a.date)} · <b>👍 ${esc(a.likes)}</b> · 💬 ${esc(a.comments)}</div>
                </div></div>`).join('')}</div>`).join('')}</div></div>
        </section>`;
      },
      links() {
        const L = DATA.links || {};
        const anyLinks = Object.keys(L).some(k => has(L[k]));
        return `<section id="links">
          <h2>${esc(headOf('links', '原帖链接'))}</h2>
          <div class="card" id="linkBox">${anyLinks
            ? titles.map(([k, label]) => {
                const items = Array.isArray(L[k]) ? L[k] : [];
                if (!items.length) return '';
                return `<div style="font-size:13px;color:var(--tx2);margin:12px 0 10px">${esc(label)}</div>
                  <div class="links">${items.map((l, j) =>
                    l[1]
                      ? `<a href="${safeHref(l[1])}" target="_blank" rel="noopener noreferrer"><span data-edit="links.${esc(k)}.${j}.0">${esc(l[0])}</span><i data-edit="links.${esc(k)}.${j}.2">${esc(l[2])}</i></a>`
                      : `<a><span data-edit="links.${esc(k)}.${j}.0">${esc(l[0])}</span><i data-edit="links.${esc(k)}.${j}.2">${esc(l[2])}</i></a>`).join('')}</div>`;
              }).join('')
            : naBox('linkBox', '未定位到该人的原帖链接。')}</div>
        </section>`;
      },
      todo() {
        const rows = Array.isArray(DATA.todo) ? DATA.todo : [];
        if (!rows.length) return '';
        const hint = layout.todoHint || '按数据规范，查不到的一律标「未公开」，不用估算值填补。以下为尚未拿到一手来源或链接的部分。';
        return `<section id="todo">
          <h2>${esc(headOf('todo', '待补 / 采集缺口'))}</h2>
          <div class="hint">${esc(hint)}</div>
          <div class="card"><ul class="todo" id="todoList">${rows.map((t, i) => `<li data-edit="todo.${i}">${esc(t)}</li>`).join('')}</ul></div>
        </section>`;
      },
      foot() {
        const srcTpl = layout.foot || defaults.foot || '';
        const src = String(srcTpl).replace(/__NAME__/g, name);
        return `<div class="foot">${esc(src)}</div>`;
      },
      expand() {
        return `<button id="btnExpandAll" type="button">全部展开</button>`;
      },
    };

    // ── 四邻导航 ──
    function targetHref(target) {
      if (standaloneSet.has(target)) return encodeURIComponent(target) + '.html';
      return 'investor.html?name=' + encodeURIComponent(target);
    }

    function neighbors() {
      const seq = (mode === 'rec' ? manifest.rec : manifest.abc) || [];
      const i = seq.indexOf(name);
      if (i < 0) return { i: 0, t: seq.length || 1, p: null, n: null };
      return {
        i,
        t: seq.length,
        p: i > 0 ? [seq[i - 1], targetHref(seq[i - 1])] : null,
        n: i < seq.length - 1 ? [seq[i + 1], targetHref(seq[i + 1])] : null,
      };
    }

    function leave(href) {
      if (!href) return;
      if (isEditing() && !confirm('正在编辑，离开会丢掉未保存的改动。仍要前往？')) return;
      location.href = href;
    }

    function makePagerCell(a, side) {
      if (a) {
        const el = document.createElement('a');
        el.className = 'inv-pg';
        el.href = a[1];
        el.innerHTML = side === 'p'
          ? `<span class="inv-ar">←</span><em>上一位</em><b>${esc(a[0])}</b>`
          : `<b>${esc(a[0])}</b><em>下一位</em><span class="inv-ar">→</span>`;
        el.onclick = ev => { ev.preventDefault(); leave(a[1]); };
        return el;
      }
      const sp = document.createElement('span');
      sp.className = 'inv-pg off';
      sp.innerHTML = side === 'p'
        ? '<span class="inv-ar">←</span><em>已是最前</em>'
        : '<em>已是最后</em><span class="inv-ar">→</span>';
      return sp;
    }

    function makePager(extraClass) {
      const d = neighbors();
      const box = document.createElement('div');
      box.className = extraClass ? ('inv-pager ' + extraClass) : 'inv-pager';
      box.appendChild(makePagerCell(d.p, 'p'));
      const mid = document.createElement('span');
      mid.className = 'inv-mid';
      mid.textContent = `${d.i + 1} / ${d.t}${mode === 'rec' ? ' · 推荐序' : ' · A→Z'}`;
      box.appendChild(mid);
      box.appendChild(makePagerCell(d.n, 'n'));
      return box;
    }

    let spyCleanup = null;
    function mountChrome() {
      if (spyCleanup) { spyCleanup(); spyCleanup = null; }
      const metaOrSub = app.querySelector('.inv-meta') || app.querySelector('.sub');
      if (metaOrSub && metaOrSub.parentNode) {
        metaOrSub.parentNode.insertBefore(makePager(''), metaOrSub.nextSibling);
      }
      const secs = Array.from(app.querySelectorAll('section[id]'))
        .map(el => {
          const h2 = el.querySelector('h2');
          return h2 ? { id: el.id, title: h2.textContent.trim(), el } : null;
        })
        .filter(Boolean);
      const kpis = $('kpis') || app.querySelector('section[id]');
      if (secs.length && kpis && kpis.parentNode) {
        const nav = document.createElement('nav');
        nav.className = 'inv-toc';
        secs.forEach(s => {
          const a = document.createElement('a');
          a.href = '#' + s.id;
          a.setAttribute('data-sec', s.id);
          a.textContent = s.title;
          nav.appendChild(a);
        });
        nav.onclick = ev => {
          const a = ev.target && ev.target.closest ? ev.target.closest('a[data-sec]') : null;
          if (!a) return;
          const sec = document.getElementById(a.getAttribute('data-sec'));
          if (!sec) return;
          ev.preventDefault();
          sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
          try { history.replaceState(null, '', '#' + a.getAttribute('data-sec')); } catch (e) {}
        };
        kpis.parentNode.insertBefore(nav, kpis);

        const links = Array.from(nav.querySelectorAll('a[data-sec]'));
        const byId = Object.fromEntries(links.map(a => [a.getAttribute('data-sec'), a]));
        let ticking = false;
        let current = null;
        const calc = () => {
          ticking = false;
          const doc = document.documentElement;
          const y = (window.pageYOffset || doc.scrollTop || 0) + 90;
          let best = secs[0];
          for (let j = 0; j < secs.length; j++) {
            if (secs[j].el.offsetTop <= y) best = secs[j];
            else break;
          }
          if (y + window.innerHeight >= doc.scrollHeight - 4) best = secs[secs.length - 1];
          if (best.id === current) return;
          current = best.id;
          links.forEach(a => { a.className = ''; });
          const active = byId[best.id];
          if (!active) return;
          active.className = 'on';
          if (nav.scrollWidth > nav.clientWidth) {
            const want = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
            if (nav.scrollTo) nav.scrollTo({ left: want, behavior: 'smooth' });
            else nav.scrollLeft = want;
          }
        };
        const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(calc); } };
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        calc();
        spyCleanup = () => {
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', onScroll);
        };
      }
      const foot = app.querySelector('.foot');
      if (foot && foot.parentNode) {
        foot.parentNode.insertBefore(makePager('inv-pager-bot'), foot.nextSibling);
      }
    }

    // ── ECharts ──
    let chart = null;
    let expandObs = null;
    let ext = null;

    function navReady() {
      return ((DATA.perf && DATA.perf.years) || []).filter(d => d && !d.y2 && d.nav != null).length >= 2;
    }

    function chartOpts(activeMode) {
      const yrs = ((DATA.perf && DATA.perf.years) || []).filter(d => d && !d.y2);
      let years = yrs.map(d => d.y);
      const byY = {};
      yrs.forEach(d => { byY[d.y] = d; });
      if (years.length) {
        const ymin = Math.min.apply(null, years);
        const ymax = Math.max.apply(null, years);
        const span = [];
        for (let y = ymin; y <= ymax; y++) span.push(y);
        years = span;
      }
      const pick = y => byY[y];
      const isLight = document.documentElement.dataset.theme === 'light';
      const chartEl = $('chart');
      const narrow = ((chartEl && chartEl.clientWidth) || window.innerWidth || 1280) < 520;
      const denseNarrow = narrow && years.length > 6;
      const navEntries = years.map(y => (pick(y) ? pick(y).nav : null));
      const keyNavIdx = new Set();
      if (denseNarrow) {
        let firstIdx = -1;
        let lastIdx = -1;
        let maxIdx = -1;
        let maxVal = -Infinity;
        navEntries.forEach((v, i) => {
          if (v == null) return;
          if (firstIdx === -1) firstIdx = i;
          lastIdx = i;
          if (v > maxVal) { maxVal = v; maxIdx = i; }
        });
        if (firstIdx >= 0) keyNavIdx.add(firstIdx);
        if (lastIdx >= 0) keyNavIdx.add(lastIdx);
        if (maxIdx >= 0) keyNavIdx.add(maxIdx);
      }
      const axColor = isLight ? '#475569' : '#9fb0c5';
      const gridColor = isLight ? '#e2e8f0' : '#22304a';
      const haloColor = isLight ? 'rgba(255,255,255,.92)' : 'rgba(11,17,25,.92)';
      const navColor = isLight
        ? (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1b5ec7')
        : accentColor;
      const AX = { axisLabel: { color: axColor }, axisLine: { lineStyle: { color: gridColor } } };
      const SP = { splitLine: { lineStyle: { color: gridColor } } };
      const allOpts = {
        both: {
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: p => {
              const r = p[0] ? fmt(p[0].value) : '未公开';
              const nv = p[1] ? fmtNav(p[1].value) : '未公开';
              return `${esc(p[0] ? p[0].name : '')}<br/>收益率 <b>${r}</b><br/>净值 <b>${nv}</b>`;
            },
          },
          legend: {
            data: ['收益率', '净值'], left: 'center', top: 2, itemGap: 18,
            textStyle: { color: axColor, fontSize: 11 }, itemWidth: 14, itemHeight: 8,
          },
          grid: { left: 52, right: 56, top: 48, bottom: 42 },
          xAxis: { type: 'category', data: years, ...AX },
          yAxis: [
            {
              type: 'value', name: '收益率', nameTextStyle: { color: '#64748b', fontSize: 10 },
              min: v => (v.min < 0 ? Math.floor((v.min - 15) / 10) * 10 : 0),
              max: v => Math.ceil((v.max + 15) / 10) * 10,
              axisLabel: { color: axColor, formatter: '{value}%' }, ...SP,
            },
            {
              type: 'log', name: '净值', nameTextStyle: { color: '#64748b', fontSize: 10 },
              max: v => (v.max > 0 ? +(v.max * 1.45).toPrecision(2) : undefined),
              axisLabel: { color: axColor }, splitLine: { show: false },
            },
          ],
          series: [
            {
              name: '收益率', type: 'bar', barMaxWidth: 32,
              labelLayout: { moveOverlap: 'shiftY' },
              label: { show: !denseNarrow, fontSize: 10,
                formatter: p => fmt(p.value).replace(/(\.\d)\d+%/, '$1%') },
              data: years.map(y => {
                const d = pick(y);
                if (!d) return null;
                if (d.nav != null && d.r >= 15) {
                  return {
                    value: d.r,
                    label: {
                      show: !denseNarrow,
                      position: 'insideBottom',
                      distance: 6,
                      color: 'rgba(255,255,255,.98)',
                      textBorderColor: 'rgba(0,0,0,.55)',
                      textBorderWidth: 2,
                      fontWeight: 'bold',
                      fontSize: 9.5,
                    },
                    itemStyle: barItem(d),
                  };
                }
                return {
                  value: d.r,
                  label: {
                    show: !denseNarrow,
                    position: d.r >= 0 ? 'top' : 'bottom',
                    color: axColor,
                    textBorderColor: haloColor,
                    textBorderWidth: 2,
                    fontSize: 10,
                  },
                  itemStyle: barItem(d),
                };
              }),
            },
            {
              name: '净值', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 6, connectNulls: false,
              labelLayout: { moveOverlap: 'shiftY' },
              label: { show: true, position: 'top', distance: 8, fontSize: 10, color: navColor,
                textBorderColor: haloColor, textBorderWidth: 2,
                formatter: p => {
                  if (p.value == null) return '';
                  if (denseNarrow && !keyNavIdx.has(p.dataIndex)) return '';
                  return fmtNav(p.value);
                } },
              data: navEntries,
              lineStyle: { color: navColor, width: 2 }, itemStyle: { color: navColor },
            },
          ],
        },
        bar: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
            formatter: p => `${esc(p[0].name)}<br/>收益率 <b>${fmt(p[0].value)}</b>` },
          grid: { left: 52, right: 24, top: 32, bottom: 42 },
          xAxis: { type: 'category', data: years, ...AX },
          yAxis: {
            type: 'value',
            min: v => (v.min < 0 ? Math.floor((v.min - 15) / 10) * 10 : 0),
            max: v => Math.ceil((v.max + 15) / 10) * 10,
            axisLabel: { color: axColor, formatter: '{value}%' }, ...SP,
          },
          series: [{
            type: 'bar', barMaxWidth: 38,
            data: years.map(y => { const d = pick(y); return d ? ({ value: d.r, itemStyle: barItem(d) }) : null; }),
          }],
        },
        nav: {
          tooltip: { trigger: 'axis', formatter: p => `${esc(p[0].name)}<br/>净值 <b>${fmtNav(p[0].value)}</b>` },
          grid: { left: 52, right: 24, top: 32, bottom: 42 },
          xAxis: { type: 'category', data: years, boundaryGap: false, ...AX },
          yAxis: {
            type: 'log', name: '净值（对数）', nameTextStyle: { color: '#64748b' },
            max: v => (v.max > 0 ? +(v.max * 1.45).toPrecision(2) : undefined),
            axisLabel: { color: axColor }, ...SP,
          },
          series: [{
            type: 'line', smooth: true, connectNulls: false,
            data: years.map(y => pick(y) ? pick(y).nav : null),
            lineStyle: { color: navColor, width: 2 }, itemStyle: { color: navColor },
            areaStyle: { color: isLight ? 'rgba(27,94,199,.12)' : 'rgba(167,139,250,.16)' },
          }],
        },
      };
      return allOpts[activeMode] || allOpts.both;
    }

    function drawChart() {
      const el = $('chart');
      if (!el || !window.echarts) return;
      if (!chart) chart = window.echarts.init(el);
      const perfTabs = Array.from(app.querySelectorAll('#perf .tab'));
      const on = perfTabs.find(t => t.classList.contains('on'));
      let activeMode = on ? on.dataset.c : 'both';
      if (!navReady() && activeMode !== 'bar') {
        activeMode = 'bar';
        perfTabs.forEach(t => t.classList.toggle('on', t.dataset.c === 'bar'));
      }
      chart.setOption(chartOpts(activeMode), true);
      perfTabs.forEach(t => {
        const dis = t.dataset.c !== 'bar' && !navReady();
        t.style.opacity = dis ? '0.4' : '1';
        t.style.cursor = dis ? 'not-allowed' : 'pointer';
      });
      const noteEl = $('yearNote');
      if (noteEl && (layout.yearNoteReady || layout.yearNoteMissing || (DATA.perf && DATA.perf.navNote))) {
        const base = navReady()
          ? (layout.yearNoteReady || '柱顶为当年收益率，点为年末净值。')
          : (layout.yearNoteMissing || '净值数据不足，只画年度收益。');
        noteEl.textContent = base + (navReady() && DATA.perf && DATA.perf.navNote ? DATA.perf.navNote : '');
      }
    }

    function yrAllOpen() {
      const yrs = Array.from(app.querySelectorAll('#tl .yr'));
      return yrs.length > 0 && yrs.every(y => y.classList.contains('open'));
    }

    function syncBtnAll() {
      const btnAll = $('btnExpandAll');
      if (btnAll) btnAll.textContent = yrAllOpen() ? '全部折叠' : '全部展开';
    }

    function bindInteractions() {
      app.querySelectorAll('#perf .tab').forEach(t => {
        t.onclick = () => {
          if (t.dataset.c !== 'bar' && !navReady()) return;
          app.querySelectorAll('#perf .tab').forEach(x => x.classList.remove('on'));
          t.classList.add('on');
          drawChart();
        };
      });

      const btnAll = $('btnExpandAll');
      app.querySelectorAll('.yr-h').forEach(h => {
        h.onclick = () => {
          if (!isEditing()) {
            h.parentElement.classList.toggle('open');
            syncBtnAll();
          }
        };
      });
      syncBtnAll();

      if (expandObs) { expandObs.disconnect(); expandObs = null; }
      if (btnAll) {
        btnAll.onclick = () => {
          const open = yrAllOpen();
          app.querySelectorAll('#tl .yr').forEach(y => y.classList.toggle('open', !open));
          syncBtnAll();
        };
        const targetSec = $('hold') || $('year');
        if (targetSec && 'IntersectionObserver' in window) {
          expandObs = new IntersectionObserver(es => {
            btnAll.classList.toggle('show', es[0].isIntersecting);
          }, { rootMargin: '-80px 0px -80px 0px' });
          expandObs.observe(targetSec);
        }
      }
    }

    if (window.INV_EXT_BLOCKS && typeof window.INV_EXT_BLOCKS.create === 'function') {
      ext = window.INV_EXT_BLOCKS.create({
        DATA, layout, app, esc, safeHref, num, fmt, cls, fmtNav, barColor, barItem,
        has, isEditing, headOf, onToggleYear: syncBtnAll,
      });
      if (ext && ext.blocks) Object.assign(BLOCKS, ext.blocks);
    }

    function render() {
      if (chart) { chart.dispose(); chart = null; }
      if (ext && ext.dispose) ext.dispose();
      const order = resolveOrder();
      const parts = [];
      const customByAfter = new Map();
      const customTail = [];
      customBlocks.forEach((cb, idx) => {
        const html = renderCustomBlock(cb, idx);
        if (cb.after && order.includes(cb.after)) {
          const arr = customByAfter.get(cb.after) || [];
          arr.push(html);
          customByAfter.set(cb.after, arr);
        } else {
          customTail.push(html);
        }
      });

      const finalOrder = customTail.length ? insertBefore(order, 'foot', ['__custom_tail__']) : order;
      finalOrder.forEach(id => {
        if (id === '__custom_tail__') {
          parts.push(customTail.join('\n'));
          return;
        }
        const fn = BLOCKS[id];
        if (fn) parts.push(fn());
        if (customByAfter.has(id)) parts.push(customByAfter.get(id).join('\n'));
      });

      app.innerHTML = parts.join('\n');
      mountChrome();
      bindInteractions();
      drawChart();
      if (ext && ext.mount) ext.mount();
      if (!window.__mpContentReady) {
        window.__mpContentReady = true;
        window.dispatchEvent(new CustomEvent('mp-content-ready'));
      }
    }

    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const d = neighbors();
      const target = e.key === 'ArrowLeft' ? d.p : d.n;
      if (!target) return;
      e.preventDefault();
      leave(target[1]);
    });

    window.addEventListener('resize', () => {
      if (chart) chart.resize();
      if (ext && ext.resize) ext.resize();
    });

    const onEditSaved = () => {
      if (EDIT) {
        EDIT.applyTo(DATA, ORIGINAL);
        normalizeOthers(DATA);
        const diffs = EDIT.diffs();
        if (diffs['mine.user'] !== undefined) {
          const today = new Date().toISOString().slice(0, 10);
          if (diffs['mine.userUpdated'] !== today) EDIT.setDiff('mine.userUpdated', today);
        }
      }
      render();
      if (EDIT) EDIT.refresh();
    };
    const onEditReset = () => location.reload();
    const onThemeChange = () => {
      drawChart();
      if (ext && ext.redrawCharts) ext.redrawCharts();
    };
    document.addEventListener('mp:themechange', onThemeChange);
    document.addEventListener('mp-edit-saved', onEditSaved);
    document.addEventListener('mp-edit-reset', onEditReset);

    window.render = render;
    window.drawChart = drawChart;
    render();
    if (EDIT) EDIT.refresh();
  }

  async function boot() {
    const name = new URLSearchParams(location.search).get('name') || '';
    if (!name) {
      showState('未指定投资者', '请在 URL 中提供 ?name=<投资者名>，或从列表页进入。');
      return;
    }
    let manifest;
    try {
      const res = await fetch('manifest.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      manifest = await res.json();
    } catch (err) {
      showState('清单加载失败', '无法读取 manifest.json（' + (err && err.message ? err.message : err) + '）。');
      return;
    }
    const abc = Array.isArray(manifest.abc) ? manifest.abc : [];
    const standalone = Array.isArray(manifest.standalone) ? manifest.standalone : [];
    if (!abc.includes(name) && !standalone.includes(name)) {
      showState('未找到该投资者档案', `「${name}」不在已入册的投资者名单中。`);
      return;
    }
    if (standalone.includes(name)) {
      location.replace(encodeURIComponent(name) + '.html' + (location.hash || ''));
      return;
    }
    let data;
    try {
      const res = await fetch('../data/' + encodeURIComponent(name) + '.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.json();
    } catch (err) {
      showState('档案读取失败', `无法加载「${name}」的数据文件（` + (err && err.message ? err.message : err) + '）。');
      return;
    }
    createController(manifest, name, data);
  }

  boot();
})();
