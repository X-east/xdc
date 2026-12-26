/* 投资者研究 · 在线动态壳富交互扩展积木（Phase 3d）
 * ============================================================================
 * 承载从特种独立页拆解沉淀的可复用高密度研究积木：
 *   - formation : 奇正军阵 · 仓位结构
 *   - retreat   : 撤退纪律 · 双轨 + ECharts 阶梯图
 *   - inflation : 通胀三阶段 · 调仓节奏
 *   - creed     : 十六字箴言（道 / 术卡片矩阵）
 *   - scale     : 估值定仓标尺
 *   - monthly   : 月度节奏 · 月报（年月矩阵 / 全部月份表 / 持仓迁移 3 子视图 / 逐月原文卡）
 *   - main      : 主仓 · 农历年口径图表
 *   - main_year : 主仓 · 逐年时间轴 + 持仓迁移堆叠条 + 农历年末快照表
 *
 * 所有动态字符串一律经 esc() 转义，所有 URL 一律经 safeHref() 校验。
 */
(function () {
  'use strict';

  const TONES = new Set(['low', 'mid', 'high']);
  const BELT_STEPS = [1, 2, 3, 5, 10];
  const H_TIER = [
    [25, '#0C447C'], [15, '#185FA5'], [10, '#378ADD'],
    [6, '#85B7EB'], [3, '#B5D4F4'], [0.01, '#E6F1FB'],
  ];
  const SHORT_NAMES = {
    '中国神华 H': '神华H', '中国神华 A': '神华A', '苏威孚 B': '苏威孚B', '淮北矿业': '淮北',
    '中石化冠德': '冠德', '黔源电力': '黔源', '陕西煤业': '陕煤', '粤高速 B': '粤高速B',
    '兰花科创': '兰花', '中煤能源 H': '中煤H', '内蒙华电': '内蒙华电', '福能股份': '福能',
    '潞安环能': '潞安', '华能国际 H': '华能H', '国投电力': '国投', '新城发展 H': '新城H',
    '长江电力': '长电', '云铝股份': '云铝', '陕西能源': '陕能源', '现金 + 货基': '现金货基',
  };
  const SPECIAL_COLORS = { '其他合计': '#46536b', '现金 + 货基': '#2f3d55' };
  const MIG_PALETTE = [
    '#f0b429', '#e24b4a', '#4da3ff', '#3fb950', '#c678dd', '#ff9f43',
    '#56c8d8', '#e58fb1', '#8fd14f', '#b3a3ff', '#6ee7d8', '#f2a65e',
  ];

  function create(ctx) {
    const {
      DATA, app, esc, safeHref, fmt, cls, fmtNav, barItem, has, isEditing, headOf, onToggleYear,
    } = ctx;

    // 闭包状态（跨 render 保持交互选中态，不污染 window）
    let chartRetreat = null;
    let chartMain = null;
    let chartHold = null;
    let chartHoldCurve = null;
    let mView = 'mtx';
    let mFilter = 'all';
    let mSortDesc = true;
    let mSel = null;
    let hView = 'flow';
    let beltSel = null;
    let beltMin = 3;
    let evMinPos = 2;
    let evMinD = 5;
    let evType = 'all';
    let hMsCache = null;
    let hAxCache = null;

    const byId = id => document.getElementById(id);
    const HOLD = () => DATA.hold || null;
    const mRows = () => (DATA.monthly && Array.isArray(DATA.monthly.rows)) ? DATA.monthly.rows : [];
    const mIdx = pred => mRows().map((r, i) => [r, i]).filter(([r]) => pred(r));

    function hMonths() {
      if (hMsCache) return hMsCache;
      const h = HOLD();
      hMsCache = (h && h.rows) ? Object.keys(h.rows).sort() : [];
      return hMsCache;
    }

    function hAxis() {
      if (hAxCache) return hAxCache;
      const ms = hMonths();
      if (!ms.length) return (hAxCache = []);
      const out = [];
      let [y, m] = ms[0].split('-').map(Number);
      const [ey, em] = ms[ms.length - 1].split('-').map(Number);
      while (y < ey || (y === ey && m <= em)) {
        out.push(y + '-' + String(m).padStart(2, '0'));
        m += 1;
        if (m > 12) { m = 1; y += 1; }
      }
      return (hAxCache = out);
    }

    function hRowsOf(ym) {
      const h = HOLD();
      return (h && h.rows && h.rows[ym]) ? h.rows[ym].d : null;
    }

    function hIsGap(ym) {
      const h = HOLD();
      return !h || !h.rows || !h.rows[ym] || h.rows[ym].g > 5;
    }

    function hShareDelta(i, ym) {
      const ms = hMonths();
      const at = ms.indexOf(ym);
      if (at <= 0) return null;
      const cur = (hRowsOf(ym) || []).find(x => x[0] === i);
      const prv = (hRowsOf(ms[at - 1]) || []).find(x => x[0] === i);
      if (!cur || !prv || !cur[2] || !prv[2]) return null;
      const d = cur[2] - prv[2];
      return d === 0 ? 'flat' : (d > 0 ? 'up' : 'down');
    }

    function hTier(p) {
      for (let idx = 0; idx < H_TIER.length; idx++) {
        if (p >= H_TIER[idx][0]) return H_TIER[idx][1];
      }
      return 'transparent';
    }

    function hDeltaCss(d) {
      if (d === 'up') return 'border-bottom:2px solid var(--up)';
      if (d === 'down') return 'border-bottom:2px solid var(--down)';
      if (d === 'flat') return 'border-bottom:2px solid rgba(255,255,255,.2)';
      return '';
    }

    // ── HTML 积木渲染器 ──
    const blocks = {
      formation() {
        const fm = DATA.formation;
        if (!fm) return '';
        const sideHtml = (side, pre) => {
          const items = (side && Array.isArray(side.items)) ? side.items : [];
          return items.map((x, i) =>
            `<div class="fmi">
              <div class="n" data-edit="${pre}.items.${i}.name">${esc(x.name)}</div>
              <div class="w" data-edit="${pre}.items.${i}.why">${esc(x.why)}</div>
            </div>`
          ).join('');
        };
        const zheng = fm.zheng || {};
        const qi = fm.qi || {};
        return `<section id="formation">
          <h2>${esc(headOf('formation', '奇正军阵 · 仓位结构'))}</h2>
          <div class="hint" data-edit="formation.note">${esc(fm.note || '')}</div>
          <div class="card">
            <div class="fm">
              <div class="fm-col zheng">
                <div class="fm-h" data-edit="formation.zheng.t">${esc(zheng.t || '正兵')}</div>
                <div class="fm-sub" data-edit="formation.zheng.d">${esc(zheng.d || '')}</div>
                <div class="fm-i" id="zhengBox">${sideHtml(zheng, 'formation.zheng')}</div>
              </div>
              <div class="fm-col qi">
                <div class="fm-h" data-edit="formation.qi.t">${esc(qi.t || '奇兵')}</div>
                <div class="fm-sub" data-edit="formation.qi.d">${esc(qi.d || '')}</div>
                <div class="fm-i" id="qiBox">${sideHtml(qi, 'formation.qi')}</div>
              </div>
            </div>
            <div class="fm-loop" data-edit="formation.loop">${esc(fm.loop || '')}</div>
          </div>
        </section>`;
      },

      retreat() {
        const rt = DATA.retreat;
        if (!rt) return '';
        const st = rt.stock || {};
        const mk = rt.market || {};
        const stRows = Array.isArray(st.rows) ? st.rows : [];
        const marks = Array.isArray(mk.marks) ? mk.marks : [];
        return `<section id="retreat">
          <h2>${esc(headOf('retreat', '撤退纪律 · 双轨'))}</h2>
          <div class="hint" data-edit="retreat.note">${esc(rt.note || '')}</div>
          <div class="card">
            <div class="rt">
              <div class="rt-col warn">
                <div class="rt-h" data-edit="retreat.stock.t">${esc(st.t || '')}</div>
                <div class="rt-d">按个股涨幅与逻辑变化触发，与大盘无关。</div>
                <div id="rtStock">${stRows.map((r, i) =>
                  `<div class="rt-r">
                    <div><div class="k" data-edit="retreat.stock.rows.${i}.k">${esc(r.k)}</div></div>
                    <div>
                      <div class="v" data-edit="retreat.stock.rows.${i}.v">${esc(r.v)}</div>
                      <div class="d" data-edit="retreat.stock.rows.${i}.d">${esc(r.d)}</div>
                    </div>
                  </div>`
                ).join('')}</div>
              </div>
              <div class="rt-col mkt">
                <div class="rt-h" data-edit="retreat.market.t">${esc(mk.t || '')}</div>
                <div class="rt-d" data-edit="retreat.market.d">${esc(mk.d || '')}</div>
                <div id="rtMarks">${marks.map((m, i) =>
                  `<div class="rt-r">
                    <div><div class="k" style="color:var(--gold)">${esc(m.p)}</div></div>
                    <div><div class="v" data-edit="retreat.market.marks.${i}.label">${esc(m.label)}</div></div>
                  </div>`
                ).join('')}</div>
              </div>
            </div>
            <div id="chartRetreat" class="chart" style="height:290px;margin-top:16px"></div>
            <div class="tnote">阶梯由上方参数生成：起点 100% 仓位，每上涨一个步长减一档；两段步长不同故斜率不同。点位为设定的规则值，不代表预测。</div>
            <div class="quote" style="margin-top:14px" data-edit="retreat.quote">${esc(rt.quote || '')}</div>
          </div>
        </section>`;
      },

      inflation() {
        const inf = DATA.inflation;
        if (!inf) return '';
        const stages = Array.isArray(inf.stages) ? inf.stages : [];
        return `<section id="inflation">
          <h2>${esc(headOf('inflation', '通胀三阶段 · 调仓节奏'))}</h2>
          <div class="hint" data-edit="inflation.note">${esc(inf.note || '')}</div>
          <div class="card"><div class="if" id="ifBox">${stages.map((s, i) =>
            `<div class="if-s">
              <div class="n" data-edit="inflation.stages.${i}.n">${esc(s.n)}</div>
              <h3 data-edit="inflation.stages.${i}.t">${esc(s.t)}</h3>
              <p data-edit="inflation.stages.${i}.d">${esc(s.d)}</p>
              <div class="who" data-edit="inflation.stages.${i}.who">${esc(s.who)}</div>
              <div class="pos" data-edit="inflation.stages.${i}.pos">${esc(s.pos)}</div>
            </div>`
          ).join('')}</div></div>
        </section>`;
      },

      creed() {
        const cr = DATA.creed;
        if (!cr) return '';
        const items = Array.isArray(cr.items) ? cr.items : [];
        return `<section id="creed">
          <h2>${esc(headOf('creed', '十六字箴言'))}</h2>
          <div class="card">
            <div class="creed-t" data-edit="creed.title">${esc(cr.title || '')}</div>
            <div class="creed-d" data-edit="creed.note">${esc(cr.note || '')}</div>
            <div class="creed" id="creedBox">${items.map((c, i) => {
              const isDao = c.level === '道';
              return `<div class="cd ${isDao ? 'dao' : 'shu'}">
                <span class="lv ${isDao ? 'lv-dao' : 'lv-shu'}" data-edit="creed.items.${i}.level">${esc(c.level)}</span>
                <div class="q" data-edit="creed.items.${i}.q">${esc(c.q)}</div>
                <div class="a" data-edit="creed.items.${i}.a">${esc(c.a)}</div>
                <div class="d" data-edit="creed.items.${i}.d">${esc(c.d)}</div>
                ${c.link ? `<div style="margin-top:9px"><a href="${safeHref(c.link)}" target="_blank" rel="noopener noreferrer">原帖 →</a></div>` : ''}
              </div>`;
            }).join('')}</div>
            <div class="quote" style="margin-top:16px">
              战略信仰（道之根）：<b style="color:var(--accent)" data-edit="creed.dao">${esc(cr.dao || '')}</b>
            </div>
          </div>
        </section>`;
      },

      scale() {
        const sc = DATA.scale;
        if (!sc) return '';
        const rows = Array.isArray(sc.rows) ? sc.rows : [];
        return `<section id="scale">
          <h2>${esc(headOf('scale', '估值定仓标尺'))}</h2>
          <div class="hint" data-edit="scale.note">${esc(sc.note || '')}</div>
          <div class="card">
            <div class="scale" id="scaleBox">${rows.map((s, i) => {
              const tone = TONES.has(s.tone) ? s.tone : 'mid';
              return `<div class="sc ${tone}">
                <div class="sc-k"><b data-edit="scale.rows.${i}.dy">${esc(s.dy)}</b><i>股息率</i></div>
                <div class="sc-b">
                  <span class="pe">PE ${esc(s.pe)}</span>
                  <span class="pe">长期收益 ${esc(s.ret)}</span>
                  <span class="pos" data-edit="scale.rows.${i}.pos">${esc(s.pos)}</span>
                  <span class="act" data-edit="scale.rows.${i}.act">${esc(s.act)}</span>
                </div>
              </div>`;
            }).join('')}</div>
            <div class="quote" style="margin-top:14px" data-edit="scale.quote">${esc(sc.quote || '')}</div>
          </div>
        </section>`;
      },

      monthly() {
        const mo = DATA.monthly;
        if (!mo) return '';
        const rows = mRows();
        const moCard = (m, i) =>
          `<div class="mo ${m.pct < 0 ? 'warn' : ''} ${m.moves ? 'act' : ''}">
            <div class="mo-h">
              <span class="m" data-edit="monthly.rows.${i}.ym">${esc(m.ym)}</span>
              <span class="p ${cls(m.pct)}" data-edit="monthly.rows.${i}.pct">${esc(fmt(m.pct))}</span>
              <span class="n">年内 ${m.ytd == null ? '—' : esc(fmt(m.ytd))} · 净值 ${m.nav == null ? '—' : esc(m.nav)}${m.pos ? ' · 仓位 ' + esc(m.pos) + '%' : ''}</span>
            </div>
            <div class="mo-b">
              <div class="kv">
                <span>月末市值</span><span>${m.end_w == null ? '—' : esc(m.end_w) + ' 万'}</span>
                <span>现金货基</span><span>${m.cash_w == null ? '—' : esc(m.cash_w) + ' 万'}</span>
              </div>
              <div data-edit="monthly.rows.${i}.note">${esc(m.note)}</div>
              ${m.moves ? `<div class="mv" style="grid-template-columns:1fr"><div><div class="mv-w">本月操作：${esc(m.moves)}</div></div></div>` : ''}
              ${m.url ? `<div style="margin-top:8px"><a href="${safeHref(m.url)}" target="_blank" rel="noopener noreferrer">月报原帖 →</a></div>` : ''}
            </div>
          </div>`;

        let rawHtml = '<div class="empty">月报正文待抓取（需重新登录雪球后采集）</div>';
        if (has(rows)) {
          const byYear = {};
          rows.forEach((m, i) => {
            const y = String(m.ym || '').slice(0, 4);
            (byYear[y] = byYear[y] || []).push({ m, i });
          });
          rawHtml = Object.keys(byYear).sort().map(y => {
            const list = byYear[y];
            const withData = list.filter(x => x.m.pct != null);
            const acts = list.filter(x => x.m.moves).length;
            let yr = null;
            for (let k = list.length - 1; k >= 0; k--) {
              if (list[k].m.ytd != null) { yr = list[k].m.ytd; break; }
            }
            const movesTxt = list.map(x => x.m.moves).filter(Boolean).join('；');
            const summaryMoves = movesTxt
              ? '动作：' + esc(movesTxt.slice(0, 90)) + (movesTxt.length > 90 ? '…' : '')
              : '（当年无逐月操作记录）';
            return `<div class="mgrp" data-y="${esc(y)}">
              <div class="mgrp-h">
                <b>${esc(y)}</b>
                <span class="cnt">${esc(String(list[0].m.ym || '').slice(5))}~${esc(String(list[list.length - 1].m.ym || '').slice(5))} 月 · ${withData.length} 个月有数据 · ${acts} 个月有调仓</span>
                <span class="r ${cls(yr)}">年内 ${yr == null ? '—' : esc(fmt(yr))}</span>
                <span class="h" title="${esc(movesTxt)}">${summaryMoves}</span>
                <i>展开</i>
              </div>
              <div class="mgrp-b">${list.map(x => moCard(x.m, x.i)).join('')}</div>
            </div>`;
          }).join('');
        }

        const hasHold = Boolean(HOLD() && HOLD().rows && Object.keys(HOLD().rows).length);
        return `<section id="monthly">
          <h2>${esc(headOf('monthly', '月度节奏 · 月报'))}</h2>
          <div class="hint" data-edit="monthly.note">${esc(mo.note || '')}</div>
          <div class="card">
            <div class="tabs">
              <button class="tab${mView === 'mtx' ? ' on' : ''}" data-v="mtx" type="button">年月矩阵</button>
              <button class="tab${mView === 'tbl' ? ' on' : ''}" data-v="tbl" type="button">全部月份表</button>
              ${hasHold ? `<button class="tab${mView === 'mig' ? ' on' : ''}" data-v="mig" type="button">持仓迁移</button>` : ''}
            </div>
            <div id="mtxWrap"${mView === 'mtx' ? '' : ' style="display:none"'}>
              <div class="mtxScroll"><div class="mtx" id="mtx"></div></div>
              <div class="leg" id="mtxLeg"></div>
            </div>
            <div id="tblWrap"${mView === 'tbl' ? '' : ' style="display:none"'}>
              <div class="fbar" id="tblFilter"></div>
              <div class="tt"><table><thead><tr>
                <th class="l" data-sort="ym" style="cursor:pointer">年月 <i id="sortMark">${mSortDesc ? '↓' : '↑'}</i></th>
                <th>月收益</th><th>年内</th><th>净值</th><th>月末市值</th><th class="l">调仓</th>
              </tr></thead><tbody id="mrowTbl"></tbody></table></div>
            </div>
            ${hasHold ? `<div id="migWrap"${mView === 'mig' ? '' : ' style="display:none"'}>
              <div class="tabs sm">
                <button class="tab${hView === 'flow' ? ' on' : ''}" data-h="flow" type="button">板块流带</button>
                <button class="tab${hView === 'belt' ? ' on' : ''}" data-h="belt" type="button">个股持仓价带</button>
                <button class="tab${hView === 'ev' ? ' on' : ''}" data-h="ev" type="button">调仓事件</button>
              </div>
              <div id="flowWrap"${hView === 'flow' ? '' : ' style="display:none"'}>
                <div class="chart" id="chartHold"></div>
                <div class="tnote" id="flowNote"></div>
              </div>
              <div id="beltWrap"${hView === 'belt' ? '' : ' style="display:none"'}>
                <div class="fbar" id="beltBar"></div>
                <div class="belt" id="belt"></div>
                <div id="beltCurve"></div>
                <div class="tnote" id="beltNote"></div>
              </div>
              <div id="evWrap"${hView === 'ev' ? '' : ' style="display:none"'}>
                <div class="fbar" id="evBar"></div>
                <div id="evList"></div>
                <div class="tnote" id="evNote"></div>
              </div>
            </div>` : ''}
            <div id="mDetail"></div>
            <div class="tnote" id="monthNote"></div>
          </div>
          <details id="rawWrap" class="card">
            <summary style="cursor:pointer;font-size:13px;color:var(--accent)">逐月原文卡（${rows.length} 个月，点击展开原文与备注；编辑模式自动展开）</summary>
            <div class="ml" id="mlist" style="margin-top:12px">${rawHtml}</div>
          </details>
        </section>`;
      },

      main() {
        if (!DATA.main) return '';
        return `<section id="main">
          <h2>${esc(headOf('main', '主仓 · 农历年口径（2014 春节至今）'))}</h2>
          <div class="hint" data-edit="main.note">${esc(DATA.main.note || '')}</div>
          <div class="card">
            <div class="tabs">
              <button class="tab on" data-m="both" type="button">收益 + 净值</button>
              <button class="tab" data-m="bar" type="button">年度收益</button>
              <button class="tab" data-m="nav" type="button">净值曲线</button>
            </div>
            <div id="chartMain" class="chart"></div>
            <div class="tnote" id="mainNote"></div>
          </div>
        </section>`;
      },

      main_year() {
        if (!DATA.main) return '';
        const years = Array.isArray(DATA.main.years) ? DATA.main.years : [];
        const holds = Array.isArray(DATA.main.holds) ? DATA.main.holds : [];
        const yearPending = !years.some(d => d && d.body);

        const colorOf = {};
        let ci = 0;
        holds.forEach(h => (h.rows || []).forEach(r => {
          const nm = String(r.name || '');
          const key = nm.includes('合计') ? '其他合计' : nm;
          if (!(key in colorOf)) colorOf[key] = SPECIAL_COLORS[key] || MIG_PALETTE[ci++ % MIG_PALETTE.length];
        }));
        const migHtml = holds.map(h => {
          const segs = (h.rows || []).map(r => {
            const pct = parseFloat(r.pos);
            if (isNaN(pct)) return '';
            const nm = String(r.name || '');
            const key = nm.includes('合计') ? '其他合计' : nm;
            const dark = key in SPECIAL_COLORS;
            const short = key === '其他合计' ? '其他' : (SHORT_NAMES[nm] || nm);
            return `<div class="mig-seg" style="flex:${pct};background:${colorOf[key]};color:${dark ? '#e8eef7' : '#101826'}" title="${esc(nm)} ${esc(r.pos)}">${pct >= 6 ? `<span>${esc(short)} ${pct}%</span>` : ''}</div>`;
          }).join('');
          return `<div class="mig-row">
            <div class="mig-y"><b>${esc(String(h.period || '').split('（')[0])}</b><i>${esc(h.ret)}</i></div>
            <div class="mig-bar">${segs}</div>
          </div>`;
        }).join('') + '<div class="mig-leg">' + Object.keys(colorOf).map(k =>
          `<b style="--c:${colorOf[k]}">${esc(k)}</b>`
        ).join('') + '</div>';

        const holdsHtml = holds.map((h, i) =>
          `<div class="hold">
            <div class="hold-h">
              <b data-edit="main.holds.${i}.period">${esc(h.period)}</b>
              <i data-edit="main.holds.${i}.ret">${esc(h.ret)}</i>
              <span data-edit="main.holds.${i}.pos">${esc(h.pos)}</span>
              ${h.url ? `<a href="${safeHref(h.url)}" target="_blank" rel="noopener noreferrer" style="margin-left:auto">原帖 →</a>` : ''}
            </div>
            <table><thead><tr><th class="l">标的</th><th>仓位</th></tr></thead><tbody>
              ${(h.rows || []).map((r, j) =>
                `<tr><td class="l" data-edit="main.holds.${i}.rows.${j}.name">${esc(r.name)}</td>
                 <td data-edit="main.holds.${i}.rows.${j}.pos">${esc(r.pos)}</td></tr>`
              ).join('')}
            </tbody></table>
            <p data-edit="main.holds.${i}.note">${esc(h.note)}</p>
          </div>`
        ).join('');

        return `<section id="year">
          <h2>${esc(headOf('main_year', '主仓 · 逐年收益与盈利来源'))}<span class="pend" id="yearPend"${yearPending ? '' : ' style="display:none"'}>待补</span></h2>
          <div class="hint">点任一年展开当年盈利来源，均为本人年度总结原文，不做推算；农历年末持仓对比见本节末尾。</div>
          <div class="card"><div class="tl" id="tl">${years.map((d, i) =>
            `<div class="yr ${d.r < 0 ? 'warn' : ''}">
              <div class="yr-h">
                <span class="y" data-edit="main.years.${i}.y">${esc(d.y)}</span>
                <span class="r ${cls(d.r)}" data-edit="main.years.${i}.r">${esc(fmt(d.r))}</span>
                <span class="h" data-edit="main.years.${i}.lunar">${esc(d.lunar)}</span>
              </div>
              <div class="yr-b">
                <div data-edit="main.years.${i}.body">${esc(d.body) || '待补'}</div>
                ${d.nav == null ? '' : `<div style="margin-top:9px;padding-top:9px;border-top:1px dashed var(--line);color:var(--tx3);font-size:12px">年末（次年春节）指数化净值 <b style="color:var(--tx)">${esc(d.nav)}</b></div>`}
              </div>
            </div>`
          ).join('')}</div></div>
          <div class="card">
            <h3 style="font-size:14px;margin:0 0 14px">持仓迁移 · 农历年末快照</h3>
            <div id="mainMig">${migHtml}</div>
            <div class="tnote">一段一年、段长 = 仓位%，同色 = 同一标的（明细表见下）。「其他」= 原帖合并披露的散仓合计，不拆分。</div>
          </div>
          <div class="card" id="mainHolds">${holdsHtml}</div>
        </section>`;
      },
    };

    // ── 撤退阶梯图 ──
    function retreatSeries() {
      const m = DATA.retreat.market;
      const pts = [];
      let pos = 100;
      pts.push([m.base.from, pos]);
      for (let p = m.base.from + m.base.step; p <= m.base.to + 0.5; p += m.base.step) {
        pos -= m.base.cut;
        pts.push([p, pos]);
      }
      for (let p = m.late.from + m.late.step; p <= m.late.to + 0.5; p += m.late.step) {
        pos -= m.late.cut;
        pts.push([p, pos]);
      }
      return pts;
    }

    function chartPalette() {
      const light = document.documentElement.dataset.theme === 'light';
      return {
        axColor: light ? '#475569' : '#9fb0c5',
        nameColor: light ? '#64748b' : '#64748b',
        gridColor: light ? '#e2e8f0' : '#22304a',
        haloColor: light ? 'rgba(255,255,255,.92)' : 'rgba(11,17,25,.92)',
        goldColor: light ? '#b45309' : '#f0b429',
        lineColor: light ? '#d97706' : '#f0b429',
        markLineColor: light ? '#dc2626' : '#e24b4a',
      };
    }

    function drawRetreat() {
      const el = byId('chartRetreat');
      if (!el || !window.echarts || !DATA.retreat || !DATA.retreat.market) return;
      if (!chartRetreat) chartRetreat = window.echarts.init(el);
      const m = DATA.retreat.market;
      const pal = chartPalette();
      chartRetreat.setOption({
        tooltip: {
          trigger: 'axis',
          formatter: p => '上证 ' + esc(p[0].value[0]) + '<br/>仓位 <b>' + esc(p[0].value[1]) + '%</b>',
        },
        grid: { left: 56, right: 38, top: 52, bottom: 40 },
        xAxis: {
          type: 'value', name: '上证点位', nameLocation: 'middle', nameGap: 26,
          nameTextStyle: { color: pal.nameColor, fontSize: 11 },
          min: m.base.from, max: m.late.to, interval: 760,
          axisLabel: { color: pal.axColor }, axisLine: { lineStyle: { color: pal.gridColor } },
          splitLine: { lineStyle: { color: pal.gridColor } },
        },
        yAxis: {
          type: 'value', name: '仓位 %', nameTextStyle: { color: pal.nameColor, fontSize: 11 },
          min: 0, max: 100, axisLabel: { color: pal.axColor },
          splitLine: { lineStyle: { color: pal.gridColor } },
        },
        series: [{
          name: '仓位', type: 'line', step: 'end', symbol: 'none',
          data: retreatSeries(), lineStyle: { color: pal.lineColor, width: 2.4 },
          areaStyle: { color: 'rgba(240,180,41,.13)' },
          markLine: {
            symbol: 'none', silent: true,
            label: { color: pal.axColor, fontSize: 10, position: 'end', distance: 6 },
            lineStyle: { color: pal.markLineColor, type: 'dashed', width: 1.2 },
            data: (m.marks || []).map(k => ({
              xAxis: k.p,
              label: {
                formatter: k.label,
                position: 'end',
                distance: 10,
                padding: [0, 2, 0, 2],
                align: k.p <= m.base.from ? 'left' : (k.p >= m.late.to ? 'right' : 'center'),
                offset: k.p <= m.base.from ? [42, 0] : (k.p >= m.late.to ? [-6, 0] : [0, 0]),
              },
            })),
          },
        }],
      }, true);
    }

    // ── 主仓农历年图 ──
    function mainNavReady() {
      return Boolean(DATA.main && Array.isArray(DATA.main.years) && DATA.main.years.filter(d => d.nav != null).length >= 2);
    }

    function mainOpts() {
      const yrs = DATA.main.years || [];
      const years = yrs.map(d => String(d.y));
      const el = byId('chartMain');
      const narrow = ((el && el.clientWidth) || window.innerWidth || 1280) < 520;
      const denseNarrow = narrow && years.length > 6;
      const keyNavIdx = new Set();
      if (denseNarrow) {
        let firstIdx = -1;
        let lastIdx = -1;
        let maxIdx = -1;
        let maxVal = -Infinity;
        yrs.forEach((d, i) => {
          if (d.nav == null) return;
          if (firstIdx === -1) firstIdx = i;
          lastIdx = i;
          if (d.nav > maxVal) { maxVal = d.nav; maxIdx = i; }
        });
        if (firstIdx >= 0) keyNavIdx.add(firstIdx);
        if (lastIdx >= 0) keyNavIdx.add(lastIdx);
        if (maxIdx >= 0) keyNavIdx.add(maxIdx);
      }
      const pal = chartPalette();
      const bars = yrs.map(d => {
        const hasNav = d.nav != null;
        if (hasNav && d.r >= 15) {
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
            color: pal.axColor,
            textBorderColor: pal.haloColor,
            textBorderWidth: 2,
            fontSize: 10,
          },
          itemStyle: barItem(d),
        };
      });
      const navSeries = {
        name: '净值', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 6, connectNulls: false,
        labelLayout: { moveOverlap: 'shiftY' },
        label: {
          show: true, position: 'top', distance: 8, fontSize: 10, color: pal.goldColor,
          textBorderColor: pal.haloColor, textBorderWidth: 2,
          formatter: p => {
            if (p.value == null) return '';
            if (denseNarrow && !keyNavIdx.has(p.dataIndex)) return '';
            return fmtNav(p.value);
          },
        },
        data: yrs.map(d => d.nav),
        lineStyle: { color: pal.lineColor, width: 2 }, itemStyle: { color: pal.lineColor },
      };
      const barSeries = {
        name: '收益率', type: 'bar', barMaxWidth: 34, data: bars,
        labelLayout: { moveOverlap: 'shiftY' },
        label: {
          show: !denseNarrow, fontSize: 10,
          formatter: p => fmt(p.value).replace(/(\.\d)\d+%/, '$1%'),
        },
      };
      return {
        both: {
          tooltip: {
            trigger: 'axis', axisPointer: { type: 'shadow' },
            formatter: p => esc(p[0].name) + '<br/>收益率 <b>' + esc(fmt(p[0].value)) + '</b>'
              + (p[1] && p[1].value != null ? '<br/>净值 <b>' + esc(fmtNav(p[1].value)) + '</b>' : ''),
          },
          legend: {
            data: ['收益率', '净值'], left: 'center', top: 2, itemGap: 18,
            textStyle: { color: pal.axColor, fontSize: 11 }, itemWidth: 14, itemHeight: 8,
          },
          grid: { left: 52, right: 56, top: 48, bottom: 42 },
          xAxis: { type: 'category', data: years, axisLabel: { color: pal.axColor }, axisLine: { lineStyle: { color: pal.gridColor } } },
          yAxis: [
            {
              type: 'value', name: '收益率', nameTextStyle: { color: pal.nameColor, fontSize: 10 },
              min: v => (v.min < 0 ? Math.floor((v.min - 15) / 10) * 10 : 0),
              max: v => Math.ceil((v.max + 15) / 10) * 10,
              axisLabel: { color: pal.axColor, formatter: '{value}%' }, splitLine: { lineStyle: { color: pal.gridColor } },
            },
            {
              type: 'log', name: '净值', nameTextStyle: { color: pal.nameColor, fontSize: 10 },
              max: v => (v.max > 0 ? Math.ceil(v.max * 1.45) : undefined),
              axisLabel: { color: pal.axColor }, splitLine: { show: false },
            },
          ],
          series: [barSeries, navSeries],
        },
        bar: {
          tooltip: {
            trigger: 'axis', axisPointer: { type: 'shadow' },
            formatter: p => esc(p[0].name) + '<br/>收益率 <b>' + esc(fmt(p[0].value)) + '</b>',
          },
          grid: { left: 52, right: 24, top: 32, bottom: 42 },
          xAxis: { type: 'category', data: years, axisLabel: { color: pal.axColor }, axisLine: { lineStyle: { color: pal.gridColor } } },
          yAxis: {
            type: 'value',
            min: v => (v.min < 0 ? Math.floor((v.min - 15) / 10) * 10 : 0),
            max: v => Math.ceil((v.max + 15) / 10) * 10,
            axisLabel: { color: pal.axColor, formatter: '{value}%' }, splitLine: { lineStyle: { color: pal.gridColor } },
          },
          series: [{ type: 'bar', barMaxWidth: 38, data: bars }],
        },
        nav: {
          tooltip: {
            trigger: 'axis',
            formatter: p => esc(p[0].name) + '<br/>净值 <b>' + esc(fmtNav(p[0].value)) + '</b>',
          },
          grid: { left: 52, right: 24, top: 32, bottom: 42 },
          xAxis: { type: 'category', data: years, boundaryGap: false, axisLabel: { color: pal.axColor }, axisLine: { lineStyle: { color: pal.gridColor } } },
          yAxis: {
            type: 'log', name: '净值（对数）', nameTextStyle: { color: pal.nameColor },
            max: v => (v.max > 0 ? Math.ceil(v.max * 1.45) : undefined),
            axisLabel: { color: pal.axColor }, splitLine: { lineStyle: { color: pal.gridColor } },
          },
          series: [{
            type: 'line', smooth: true, connectNulls: false, data: yrs.map(d => d.nav),
            lineStyle: { color: pal.lineColor, width: 2 }, itemStyle: { color: pal.lineColor },
            areaStyle: { color: 'rgba(240,180,41,.14)' },
          }],
        },
      };
    }

    function drawMain() {
      const el = byId('chartMain');
      if (!el || !window.echarts || !DATA.main) return;
      if (!chartMain) chartMain = window.echarts.init(el);
      const tabs = Array.from(app.querySelectorAll('#main .tab'));
      const on = tabs.find(t => t.classList.contains('on'));
      let mode = on ? on.dataset.m : 'both';
      if (!mainNavReady() && mode !== 'bar') {
        mode = 'bar';
        tabs.forEach(t => t.classList.toggle('on', t.dataset.m === 'bar'));
      }
      chartMain.setOption(mainOpts()[mode] || mainOpts().both, true);
      tabs.forEach(t => {
        const dis = t.dataset.m !== 'bar' && !mainNavReady();
        t.style.opacity = dis ? '0.4' : '1';
        t.style.cursor = dis ? 'not-allowed' : 'pointer';
      });
      const noteEl = byId('mainNote');
      if (noteEl) {
        noteEl.textContent = '柱为农历年收益率（春节到除夕），金点为次年春节时的指数化净值（右轴对数，起点 2014 春节 = 1）。2023 之前各年净值原帖未披露，故断点留空、不做累乘推算。';
      }
    }

    // ── 月报与持仓迁移交互 ──
    function mDetailHTML(r) {
      if (!r) return '';
      return `<div class="mdet">
        <div class="hd2">
          <b>${esc(r.ym)}</b>
          <span class="${cls(r.pct)}">${esc(fmt(r.pct))}</span>
          <span style="color:var(--tx3);font-size:11.5px">年内 ${r.ytd == null ? '—' : esc(fmt(r.ytd))}${r.pos ? ' · 仓位 ' + esc(r.pos) + '%' : ''}</span>
          ${r.url ? `<a href="${safeHref(r.url)}" target="_blank" rel="noopener noreferrer" style="margin-left:auto">月报原帖 →</a>` : ''}
        </div>
        <div class="kv">
          <div><span>净值指数</span>${r.nav == null ? '—' : esc(r.nav)}</div>
          <div><span>月末市值</span>${r.end_w == null ? '—' : esc(r.end_w) + ' 万'}</div>
          <div><span>现金货基</span>${r.cash_w == null ? '—' : esc(r.cash_w) + ' 万'}</div>
        </div>
        ${r.moves ? `<div style="color:var(--tx);margin-bottom:6px"><b>本月操作：</b>${esc(r.moves)}</div>` : ''}
        ${r.note ? `<div>${esc(r.note)}</div>` : ''}
        <div style="color:var(--tx3);font-size:11px;margin-top:8px">要改这些文字：顶部「编辑」→ 展开「逐月原文卡」→ 直接改对应月份。</div>
      </div>`;
    }

    function mShowDetail(ym) {
      const rows = mRows();
      const i = rows.findIndex(r => r.ym === ym);
      if (i < 0) return;
      mSel = ym;
      const det = byId('mDetail');
      if (det) det.innerHTML = mDetailHTML(rows[i]);
      app.querySelectorAll('.mc,.mtr').forEach(el => el.classList.toggle('on', el.dataset.ym === ym));
    }

    function renderMtx() {
      const mtxEl = byId('mtx');
      if (!mtxEl) return;
      const rows = mRows();
      const years = Array.from(new Set(rows.map(r => r.ym.slice(0, 4)))).sort();
      const allYears = Array.from(new Set(['2015', '2016', '2017', ...years])).sort();
      const byKey = {};
      rows.forEach(r => { byKey[r.ym] = r; });

      const head = '<div class="hd"></div>' + Array.from({ length: 12 }, (_, i) => `<div class="hd">${i + 1}月</div>`).join('');
      const body = allYears.map(y => `<div class="yr">${esc(y)}</div>` + Array.from({ length: 12 }, (_, k) => {
        const ym = y + '-' + String(k + 1).padStart(2, '0');
        const r = byKey[ym];
        if (!r) return `<div class="mc miss" title="${esc(ym)} 无月报">·</div>`;
        const act = r.moves ? ' act' : '';
        const onCls = mSel === ym ? ' on' : '';
        const t = `${ym} ${r.pct == null ? '原帖未写当月比例' : fmt(r.pct)}${r.ytd != null ? ' · 年内 ' + fmt(r.ytd) : ''}${r.nav != null ? ' · 净值 ' + r.nav : ''}${r.end_w != null ? ' · 市值 ' + r.end_w + '万' : ''}${r.moves ? ' · 有调仓' : ''}`;
        const face = r.pct == null ? '—' : fmt(r.pct).replace(/(\.\d)\d+%/, '$1%');
        const tone = r.pct == null ? 'nd' : (r.pct >= 0 ? 'up' : 'down');
        return `<div class="mc ${tone}${act}${onCls}" data-ym="${esc(ym)}" title="${esc(t)}">${esc(face)}</div>`;
      }).join('')).join('');
      mtxEl.innerHTML = head + body;
      mtxEl.querySelectorAll('.mc[data-ym]').forEach(el => {
        el.onclick = () => mShowDetail(el.dataset.ym);
      });

      const nAct = rows.filter(r => r.moves).length;
      const nMiss = allYears.length * 12 - rows.length;
      const nNd = rows.filter(r => r.pct == null).length;
      const missBy = {};
      allYears.forEach(y => {
        for (let k = 1; k <= 12; k++) {
          const ym = y + '-' + String(k).padStart(2, '0');
          if (!byKey[ym]) (missBy[y] = missBy[y] || []).push(k);
        }
      });
      const missTxt = allYears.map(y => {
        const ms = missBy[y];
        if (!ms || !ms.length) return null;
        if (ms.length === 12) return y + ' 整段';
        const parts = [];
        let a = ms[0];
        let b = ms[0];
        for (let i = 1; i <= ms.length; i++) {
          if (ms[i] === b + 1) { b = ms[i]; continue; }
          parts.push(b - a >= 2 ? `${a}~${b}月` : (a === b ? `${a}月` : `${a}/${b}月`));
          a = b = ms[i];
        }
        return y + ' 年 ' + parts.join('、');
      }).filter(Boolean).join('；');

      const legEl = byId('mtxLeg');
      if (legEl) {
        legEl.innerHTML =
          '<b style="--c:var(--up)">上涨月</b><b style="--c:var(--down)">下跌月</b>'
          + `<b style="--c:#f0b429">右上角金点 = 当月有调仓（${nAct} 个月）</b>`
          + `<b style="--c:#8fa0b8">「—」格 = 有月报但原帖未写当月比例（${nNd} 个月）</b>`
          + `<b style="--c:#3a4658">虚线格 = 无月报（${nMiss} 格：${esc(missTxt)}）</b>`
          + '<span>点任意格子看当月明细（2015-2017 无月报，只有年度总结）。</span>';
      }
    }

    function renderTbl() {
      const fbar = byId('tblFilter');
      const tbody = byId('mrowTbl');
      if (!fbar || !tbody) return;
      const rows = mRows();
      const flt = {
        all: () => true,
        act: r => Boolean(r.moves),
        down: r => r.pct != null && r.pct < 0,
        beat: r => /跑赢/.test(r.note || ''),
      };
      const names = { all: '全部', act: '有调仓', down: '亏损月', beat: '跑赢上证' };
      fbar.innerHTML = Object.keys(names).map(k =>
        `<button class="${k === mFilter ? 'on' : ''}" data-f="${k}" type="button">${esc(names[k])} ${rows.filter(flt[k]).length}</button>`
      ).join('');
      fbar.querySelectorAll('button').forEach(b => {
        b.onclick = () => { mFilter = b.dataset.f; renderTbl(); };
      });
      const list = mIdx(flt[mFilter] || flt.all).sort((a, b) => (
        mSortDesc ? b[0].ym.localeCompare(a[0].ym) : a[0].ym.localeCompare(b[0].ym)
      ));
      tbody.innerHTML = list.map(([r]) =>
        `<tr class="mtr${mSel === r.ym ? ' on' : ''}" data-ym="${esc(r.ym)}">
          <td class="l">${esc(r.ym)}</td>
          <td class="${cls(r.pct)}">${esc(fmt(r.pct))}</td>
          <td style="color:var(--tx3)">${r.ytd == null ? '—' : esc(fmt(r.ytd))}</td>
          <td style="color:var(--tx3)">${r.nav == null ? '—' : esc(r.nav)}</td>
          <td style="color:var(--tx3)">${r.end_w == null ? '—' : esc(r.end_w) + ' 万'}</td>
          <td class="l">${r.moves ? '<span class="dot" title="有调仓"></span>' : '<span style="color:var(--tx3)">—</span>'}</td>
        </tr>`
      ).join('') || '<tr><td colspan="6" style="color:var(--tx3)">该筛选下没有月份</td></tr>';
      tbody.querySelectorAll('.mtr').forEach(el => {
        el.onclick = () => mShowDetail(el.dataset.ym);
      });
      const sm = byId('sortMark');
      if (sm) sm.textContent = mSortDesc ? '↓' : '↑';
    }

    function renderFlow() {
      const el = byId('chartHold');
      const h = HOLD();
      if (!el || !h || !window.echarts) return;
      if (!chartHold) chartHold = window.echarts.init(el);
      const ax = hAxis();
      const NS = h.sectors.length;
      const mk = (name, color) => ({
        name, type: 'line', stack: 'h', symbol: 'none', lineStyle: { width: 0 },
        areaStyle: { color, opacity: 0.92 }, itemStyle: { color }, emphasis: { focus: 'series' }, data: [],
      });
      const series = h.sectors.map(s => mk(s.n, s.c));
      series.push(mk('现金', h.cashColor));
      const gapS = mk('未列示（表外资产/港股通表被裁）', h.gapColor);
      gapS.areaStyle.decal = {
        symbol: 'rect', symbolSize: 5, dashArrayX: [1, 0], dashArrayY: [3, 7],
        rotation: -Math.PI / 4, color: 'rgba(255,255,255,.38)',
      };
      series.push(gapS);
      const gapAt = [];
      ax.forEach(ym => {
        const o = h.rows[ym];
        if (!o) { series.forEach(s => s.data.push(null)); gapAt.push(ym); return; }
        const sum = {};
        (o.d || []).forEach(([i, p]) => { const si = h.sector[i]; sum[si] = (sum[si] || 0) + (p || 0); });
        let used = 0;
        h.sectors.forEach((_s, si) => {
          const v = +((sum[si] || 0).toFixed(2));
          used += v;
          series[si].data.push(v);
        });
        const cashPct = o.t ? +(o.c / o.t * 100).toFixed(2) : 0;
        series[NS].data.push(cashPct);
        series[NS + 1].data.push(+Math.max(0, 100 - used - cashPct).toFixed(2));
      });
      chartHold.setOption({
        grid: { left: 46, right: 14, top: 52, bottom: 30 },
        tooltip: { trigger: 'axis', valueFormatter: v => (v == null ? '无月报' : v + '%') },
        legend: {
          top: 6, left: 4, itemWidth: 12, itemHeight: 8, itemGap: 12,
          textStyle: { color: '#8fa0b8', fontSize: 10.5 },
          data: series.map(s => s.name),
        },
        xAxis: {
          type: 'category', data: ax, boundaryGap: false,
          axisLabel: { color: '#8fa0b8', fontSize: 10.5, interval: (i, v) => v.slice(5) === '01' || i === 0 },
          axisLine: { lineStyle: { color: 'rgba(255,255,255,.14)' } },
        },
        yAxis: {
          type: 'value', max: 100,
          axisLabel: { color: '#8fa0b8', fontSize: 10.5, formatter: '{value}%' },
          splitLine: { lineStyle: { color: 'rgba(255,255,255,.07)' } },
        },
        series,
      }, true);

      const ymsAll = Object.keys(h.rows).sort();
      const trunc = ymsAll.filter(ym => h.rows[ym].g > 40);
      const mild = ymsAll.filter(ym => h.rows[ym].g > 5 && h.rows[ym].g <= 40);
      const span = a => (a.length ? `${a[0]} ~ ${a[a.length - 1]}（${a.length} 个月）` : '无');
      const noteEl = byId('flowNote');
      if (noteEl) {
        noteEl.innerHTML =
          '每格满 100% = 各板块占比 + 现金 + <b>斜纹灰段</b>。斜纹灰段 = 该期「参考股票市值」里<b>未在股票表中列出</b>的部分，分两类：'
          + `<br>· <b>轻微缺口</b>（灰段 5~40%）：${esc(span(mild))} —— 雪球口径把它们算作资产但没列在股票表里（债券、场内基金、货基等）；`
          + `<br>· <b>严重缺口</b>（灰段 &gt;40%）：${esc(trunc.join('、') || '无')} —— 这几个月源图里的「港股通」表被截图裁掉，H 股市值没读到，`
          + '所以图上这几处<b>尖峰不是读错，是源图本身缺</b>；这几个月的事件判定已整段跳过。'
          + `<br>无月报的 ${gapAt.length} 个月（${esc(gapAt.join('、'))}）不插值，直接断开。`
          + '占比变化混合了价格涨跌，不等于调仓 —— 区分请看「个股持仓价带」的份额标记与份额曲线。';
      }
    }

    function renderHoldCurve(i) {
      const h = HOLD();
      const box = byId('beltCurve');
      if (!h || !box || !window.echarts || !h.names[i]) return;
      const nm = h.names[i];
      const ax = hAxis();
      const pct = ax.map(ym => {
        const r = h.rows[ym] ? (h.rows[ym].d || []).find(x => x[0] === i) : null;
        return r && r[1] != null ? r[1] : null;
      });
      const sh = ax.map(ym => {
        const r = h.rows[ym] ? (h.rows[ym].d || []).find(x => x[0] === i) : null;
        return r && r[2] ? r[2] : null;
      });
      const validPct = pct.filter(v => v != null);
      box.innerHTML = `<div class="card" style="margin-top:14px;padding:16px 18px">
        <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px">
          <b style="font-size:14px;color:var(--tx)">${esc(nm)}</b>
          <span style="font-size:11.5px;color:var(--tx3)">持有 ${validPct.length} 个月 · 最高 ${Math.max(...validPct, 0).toFixed(1)}% · 板块 ${esc((h.sectors[h.sector[i]] || {}).n || '')}</span>
          <span style="margin-left:auto;font-size:11.5px;color:var(--tx3)">占比（左轴，%）与股数（右轴）</span>
        </div>
        <div class="chart" id="chartHoldCurve" style="height:230px"></div>
      </div>`;
      const el = byId('chartHoldCurve');
      if (!el) return;
      if (chartHoldCurve) { chartHoldCurve.dispose(); chartHoldCurve = null; }
      chartHoldCurve = window.echarts.init(el);
      chartHoldCurve.setOption({
        grid: { left: 44, right: 62, top: 12, bottom: 28 },
        tooltip: { trigger: 'axis' },
        legend: { show: false },
        xAxis: {
          type: 'category', data: ax,
          axisLabel: { color: '#8fa0b8', fontSize: 10.5, interval: (_k, v) => v.slice(5) === '01' },
          axisLine: { lineStyle: { color: 'rgba(255,255,255,.14)' } },
        },
        yAxis: [
          { type: 'value', name: '占比%', nameTextStyle: { color: '#8fa0b8', fontSize: 10.5 }, axisLabel: { color: '#8fa0b8', fontSize: 10.5 }, splitLine: { lineStyle: { color: 'rgba(255,255,255,.07)' } } },
          { type: 'value', name: '股数', nameTextStyle: { color: '#8fa0b8', fontSize: 10.5 }, axisLabel: { color: '#8fa0b8', fontSize: 10.5, formatter: v => (v >= 10000 ? (v / 10000) + '万' : v) }, splitLine: { show: false } },
        ],
        series: [
          { name: '占比%', type: 'line', data: pct, symbol: 'circle', symbolSize: 4, connectNulls: false, lineStyle: { color: '#f0b429', width: 2 }, itemStyle: { color: '#f0b429' } },
          { name: '股数', type: 'bar', yAxisIndex: 1, data: sh, itemStyle: { color: 'rgba(77,163,255,.5)' }, barMaxWidth: 7 },
        ],
      }, true);
    }

    function renderBelt() {
      const h = HOLD();
      const beltEl = byId('belt');
      const barEl = byId('beltBar');
      if (!h || !beltEl || !barEl) return;
      const ax = hAxis();
      const ms = hMonths();
      const cache = {};
      ms.forEach(ym => {
        const c = {};
        (h.rows[ym].d || []).forEach(r => { c[r[0]] = r; });
        cache[ym] = c;
      });
      const rows = [];
      h.names.forEach((nm, i) => {
        let mxv = 0;
        ms.forEach(ym => { const r = cache[ym][i]; if (r && r[1] > mxv) mxv = r[1]; });
        if (mxv >= beltMin) rows.push({ i, nm, mxv });
      });
      rows.sort((a, b) => b.mxv - a.mxv);
      const yc = {};
      ax.forEach(ym => { const y = ym.slice(0, 4); yc[y] = (yc[y] || 0) + 1; });

      let html = `<div class="belt-g" style="grid-template-columns:88px repeat(${ax.length},minmax(0,1fr))"><div class="bl"></div>`;
      Object.keys(yc).forEach(y => { html += `<div class="bh" style="grid-column:span ${yc[y]}">${esc(y)}</div>`; });
      rows.forEach(({ i, nm, mxv }) => {
        html += `<div class="bl${beltSel === i ? ' sel' : ''}" data-i="${i}" title="${esc(nm)}　最高占比 ${mxv.toFixed(1)}%　（点此处看份额曲线）">${esc(nm)}<span class="h">${mxv.toFixed(0)}%</span></div>`;
        ax.forEach(ym => {
          const r = cache[ym] ? cache[ym][i] : null;
          if (!r) {
            html += `<div class="bc${h.rows[ym] ? '' : ' miss'}" title="${esc(ym)} ${esc(nm)}：${h.rows[ym] ? '未持有' : '无月报'}"></div>`;
            return;
          }
          if (r[1] == null) {
            html += `<div class="bc nv" data-ym="${esc(ym)}" data-i="${i}" title="${esc(ym)} ${esc(nm)}　持有但该期市值未采集到（源图港股通表被裁），占比不可比；${r[2] ? esc(r[2].toLocaleString()) + ' 股' : '份额亦缺'}"></div>`;
            return;
          }
          const d = hShareDelta(i, ym);
          const dTxt = d === 'up' ? '份额增加（主动加仓）' : d === 'down' ? '份额减少（主动减持）' : d === 'flat' ? '份额未动（占比变化=价格漂移）' : '份额不可比';
          html += `<div class="bc has" data-ym="${esc(ym)}" data-i="${i}" style="background:${hTier(r[1])};${hDeltaCss(d)}" title="${esc(ym)} ${esc(nm)}　占比 ${esc(r[1])}%${r[2] ? '　' + esc(r[2].toLocaleString()) + ' 股' : ''}　${esc(dTxt)}（点格子看当月明细）"></div>`;
        });
      });
      html += '</div>';

      const legHtml = '<div class="leg2">' + H_TIER.slice().reverse().map(([t, c]) =>
        `<b><i style="background:${c}"></i>${t === 0.01 ? '&lt;3%' : '≥' + t + '%'}</b>`
      ).join('')
        + '<b style="margin-left:6px"><i class="dot"></i>底边红 = 份额增加（主动加仓）</b>'
        + '<b><i class="dot" style="border-color:var(--down)"></i>底边绿 = 份额减少（主动减持）</b>'
        + '<b><i class="dot" style="border-color:rgba(255,255,255,.3)"></i>底边灰 = 份额未动（纯价格漂移）</b>'
        + '<b>无底边 = 该期无份额数据</b></div>';
      beltEl.innerHTML = legHtml + html;

      barEl.innerHTML = BELT_STEPS.map(t =>
        `<button class="${t === beltMin ? 'on' : ''}" data-min="${t}" type="button">≥${t}%</button>`
      ).join('') + `<span style="font-size:11.5px;color:var(--tx3);margin-left:6px">显示最高占比达标的 ${rows.length} 个标的（共 ${h.names.length} 个）；一行 = 一个标的，一列 = 一个月，斜纹格 = 无月报。行名右侧数字为其历史最高占比。</span>`;
      barEl.querySelectorAll('button').forEach(b => {
        b.onclick = () => { beltMin = +b.dataset.min; renderBelt(); };
      });
      beltEl.querySelectorAll('.bl[data-i]').forEach(el => {
        el.onclick = () => { beltSel = +el.dataset.i; renderBelt(); renderHoldCurve(beltSel); };
      });
      beltEl.querySelectorAll('.bc.has, .bc.nv').forEach(el => {
        el.onclick = () => mShowDetail(el.dataset.ym);
      });
      const noteEl = byId('beltNote');
      if (noteEl) {
        noteEl.innerHTML =
          '色深 = 该月占比（个股市值 ÷ 该月参考总资产）；底边色 = 与前一个月的<b>份额</b>比较，用来把「主动买卖」和「价格漂移」分开。'
          + '斜纹格 = 该月无月报；<b>黄色虚线空框</b> = 该月持有但市值没采到（源图港股通表被裁），占比不可比，不猜；'
          + '缺份额的月份底边留空。点左侧标的名 → 下方出该标的的占比与份额双轴曲线；点任一格 → 出该月明细。';
      }
      if (beltSel != null && h.names[beltSel]) renderHoldCurve(beltSel);
    }

    function hEvents() {
      const h = HOLD();
      const ms = hMonths();
      if (!h) return [];
      const out = [];
      for (let k = 1; k < ms.length; k++) {
        const ym = ms[k];
        const pm = ms[k - 1];
        if (hIsGap(ym) || hIsGap(pm)) continue;
        const cm = {};
        const pmm = {};
        (h.rows[ym].d || []).forEach(r => { cm[r[0]] = r; });
        (h.rows[pm].d || []).forEach(r => { pmm[r[0]] = r; });
        Object.keys(cm).forEach(i => {
          const c = cm[i];
          const p = pmm[i];
          if (c[1] == null) return;
          if (!p) { if (c[1] >= evMinPos) out.push({ ym, i: +i, k: '建仓', v: c[1], d: null }); return; }
          if (p[1] == null) return;
          const dv = c[1] - p[1];
          if (Math.abs(dv) >= evMinD) out.push({ ym, i: +i, k: dv > 0 ? '加仓' : '减仓', v: dv, d: hShareDelta(+i, ym) });
        });
        Object.keys(pmm).forEach(i => {
          if (!(i in cm) && pmm[i][1] != null && pmm[i][1] >= evMinPos) {
            out.push({ ym, i: +i, k: '清仓', v: -pmm[i][1], d: hShareDelta(+i, pm) });
          }
        });
      }
      return out.sort((a, b) => b.ym.localeCompare(a.ym) || Math.abs(b.v) - Math.abs(a.v));
    }

    function updateEvList() {
      const h = HOLD();
      const listEl = byId('evList');
      const noteEl = byId('evNote');
      if (!h || !listEl) return;
      const all = hEvents();
      const cntMap = {
        all: all.length,
        add: all.filter(e => e.k === '建仓').length,
        cut: all.filter(e => e.k === '清仓').length,
        chg: all.filter(e => e.k === '加仓' || e.k === '减仓').length,
      };
      const barEl = byId('evBar');
      if (barEl) {
        barEl.querySelectorAll('button[data-t]').forEach(b => {
          const t = b.dataset.t;
          b.classList.toggle('on', t === evType);
          const lbl = b.dataset.lbl || '';
          b.textContent = `${lbl} ${cntMap[t] != null ? cntMap[t] : 0}`;
        });
        const pv = byId('evPosVal');
        if (pv) pv.textContent = evMinPos + '%';
        const dv = byId('evDVal');
        if (dv) dv.textContent = evMinD + 'pp';
      }
      const evCls = k => (k === '建仓' ? 'new' : (k === '清仓' ? 'cut' : 'add'));
      const list = evType === 'all' ? all : all.filter(e => (
        evType === 'add' ? e.k === '建仓' : (evType === 'cut' ? e.k === '清仓' : (e.k === '加仓' || e.k === '减仓'))
      ));
      const byY = {};
      list.forEach(e => { const y = e.ym.slice(0, 4); (byY[y] = byY[y] || []).push(e); });
      const yrs = Object.keys(byY).sort().reverse();
      listEl.innerHTML = yrs.map((y, idx) =>
        `<details class="evg"${idx === 0 ? ' open' : ''} style="margin-bottom:10px">
          <summary style="cursor:pointer;font-size:13px;color:var(--accent);padding:6px 0">${esc(y)} 年 · ${byY[y].length} 条</summary>
          ${byY[y].map(e => `<div class="ev ${evCls(e.k)}" data-ym="${esc(e.ym)}">
            <span class="d">${esc(e.ym)}</span>
            <span class="k">${esc(e.k)}</span>
            <span class="nm">${esc(h.names[e.i])}</span>
            <span style="font-size:11.5px;color:var(--tx3)">${esc((h.sectors[h.sector[e.i]] || {}).n || '')}</span>
            <span class="v">${e.v > 0 ? '+' : ''}${e.v.toFixed(1)}pp${e.d === 'up' ? ' · 份额增' : (e.d === 'down' ? ' · 份额减' : '')}</span>
          </div>`).join('')}
        </details>`
      ).join('') || '<div class="empty">当前门槛下没有事件</div>';
      listEl.querySelectorAll('.ev').forEach(el => {
        el.onclick = () => mShowDetail(el.dataset.ym);
      });
      if (noteEl) {
        noteEl.innerHTML =
          `共 ${list.length} 条（建仓门槛 ${evMinPos}%、占比变动门槛 ${evMinD}pp）。`
          + '判定已跳过缺口月：某月「参考股票市值」里未列出的部分 &gt;5% 时，该月与前一个月之间的环比一律不生成事件 —— '
          + '否则港股通表被裁的月份会伪造出「清仓/建仓中国神华H ±60pp」这类假信号。点任意事件看当月明细。';
      }
    }

    function renderEv() {
      const h = HOLD();
      const barEl = byId('evBar');
      if (!h || !barEl) return;
      if (!barEl.dataset.ready) {
        const types = [['all', '全部'], ['add', '建仓'], ['cut', '清仓'], ['chg', '加/减仓']];
        barEl.innerHTML = types.map(([k, n]) =>
          `<button class="${k === evType ? 'on' : ''}" data-t="${k}" data-lbl="${n}" type="button">${n}</button>`
        ).join('')
          + `<span class="rng">建仓门槛≥<input id="evPos" type="range" min="0" max="5" step="0.5" value="${evMinPos}"><b id="evPosVal" style="color:var(--tx2)">${evMinPos}%</b></span>`
          + `<span class="rng">变动≥<input id="evD" type="range" min="1" max="20" step="1" value="${evMinD}"><b id="evDVal" style="color:var(--tx2)">${evMinD}pp</b></span>`;
        barEl.dataset.ready = '1';
        barEl.querySelectorAll('button[data-t]').forEach(b => {
          b.onclick = () => { evType = b.dataset.t; updateEvList(); };
        });
        const posIn = byId('evPos');
        if (posIn) posIn.oninput = e => { evMinPos = +e.target.value; updateEvList(); };
        const dIn = byId('evD');
        if (dIn) dIn.oninput = e => { evMinD = +e.target.value; updateEvList(); };
      }
      updateEvList();
    }

    function renderMig() {
      const wrap = { flow: 'flowWrap', belt: 'beltWrap', ev: 'evWrap' };
      Object.keys(wrap).forEach(k => {
        const el = byId(wrap[k]);
        if (el) el.style.display = (k === hView ? '' : 'none');
      });
      if (hView === 'flow') renderFlow();
      else if (hView === 'belt') renderBelt();
      else renderEv();
    }

    function renderMonthly() {
      const rows = mRows();
      if (!rows.length) return;
      const mtxW = byId('mtxWrap');
      const tblW = byId('tblWrap');
      const migW = byId('migWrap');
      if (mtxW) mtxW.style.display = mView === 'mtx' ? '' : 'none';
      if (tblW) tblW.style.display = mView === 'tbl' ? '' : 'none';
      if (migW) migW.style.display = mView === 'mig' ? '' : 'none';
      if (mView === 'mtx') renderMtx();
      else if (mView === 'tbl') renderTbl();
      else renderMig();

      const navN = rows.filter(r => r.nav != null).length;
      const noteEl = byId('monthNote');
      if (noteEl) {
        noteEl.textContent = `共 ${rows.length} 个月报（2018-07 起，2015-2017 无月度月报）；净值指数原帖披露 ${navN} 个月（该表述 2023-12 才出现），未披露的留空不推算。`;
      }
      if (mSel) mShowDetail(mSel);
    }

    function mount() {
      hMsCache = null;
      hAxCache = null;

      drawRetreat();
      drawMain();

      app.querySelectorAll('#main .tab').forEach(t => {
        t.onclick = () => {
          if (t.dataset.m !== 'bar' && !mainNavReady()) return;
          app.querySelectorAll('#main .tab').forEach(x => x.classList.remove('on'));
          t.classList.add('on');
          drawMain();
        };
      });

      app.querySelectorAll('#monthly .tabs:not(.sm) .tab').forEach(t => {
        t.onclick = () => {
          app.querySelectorAll('#monthly .tabs:not(.sm) .tab').forEach(x => x.classList.remove('on'));
          t.classList.add('on');
          mView = t.dataset.v;
          renderMonthly();
        };
      });

      app.querySelectorAll('#monthly .tabs.sm .tab').forEach(t => {
        t.onclick = () => {
          app.querySelectorAll('#monthly .tabs.sm .tab').forEach(x => x.classList.remove('on'));
          t.classList.add('on');
          hView = t.dataset.h;
          renderMig();
        };
      });

      const th = app.querySelector('#monthly th[data-sort="ym"]');
      if (th) {
        th.onclick = () => { mSortDesc = !mSortDesc; renderTbl(); };
      }

      app.querySelectorAll('.mo-h').forEach(h => {
        h.onclick = () => { if (!isEditing()) h.parentElement.classList.toggle('open'); };
      });
      app.querySelectorAll('.mgrp-h').forEach(h => {
        h.onclick = () => { if (!isEditing()) h.parentElement.classList.toggle('open'); };
      });

      if (byId('monthly')) {
        if (isEditing()) {
          const rawWrap = byId('rawWrap');
          if (rawWrap) rawWrap.open = true;
        }
        renderMonthly();
      }

      if (onToggleYear) {
        // 确保主仓年份节点点击同样同步外部折叠按钮状态
        app.querySelectorAll('#year .yr-h').forEach(h => {
          h.onclick = () => {
            if (!isEditing()) {
              h.parentElement.classList.toggle('open');
              onToggleYear();
            }
          };
        });
      }
    }

    function dispose() {
      if (chartRetreat) { chartRetreat.dispose(); chartRetreat = null; }
      if (chartMain) { chartMain.dispose(); chartMain = null; }
      if (chartHold) { chartHold.dispose(); chartHold = null; }
      if (chartHoldCurve) { chartHoldCurve.dispose(); chartHoldCurve = null; }
      hMsCache = null;
      hAxCache = null;
    }

    function resize() {
      if (chartRetreat) chartRetreat.resize();
      if (chartMain) chartMain.resize();
      if (chartHold) chartHold.resize();
      if (chartHoldCurve) chartHoldCurve.resize();
    }

    function redrawCharts() {
      drawRetreat();
      drawMain();
      if (chartHold && hView === 'flow') renderFlow();
      if (chartHoldCurve && beltSel != null) renderHoldCurve(beltSel);
    }

    return { blocks, mount, dispose, resize, redrawCharts };
  }

  window.INV_EXT_BLOCKS = { create };
})();
