const $ = (id) => document.getElementById(id);
const labels = {
  user: '用户要求',
  assistant: 'Codex 回复',
  command: '命令',
  output: '输出',
  waiting: '请求输入',
};
const symbols = { 本轮已结束: '✓', 本轮已中断: '■', 进行中: '◉', 待处理: '◇', 状态未知: '?' };
const number = (n) => (n == null ? '无用量记录' : n.toLocaleString('zh-CN'));
const date = (iso) => (iso ? new Date(iso).toLocaleString('zh-CN', { hour12: false }) : '时间未知');
function el(tag, text = '', cls = '') {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function btn(text, fn, cls = '') {
  const b = el('button', text, cls);
  b.onclick = fn;
  return b;
}
function empty(node, text) {
  node.replaceChildren(el('p', text, 'empty'));
}
let mode = 'live',
  step,
  limit = 0,
  initial = 0,
  playing = false,
  selected = '',
  turn = '',
  follow = true;
let epoch = 0,
  revision = 0,
  view = 0,
  searchSeq = 0,
  choiceSeq = 0,
  loading = false,
  replayTimer;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const cards = new Map(),
  groups = new Map(),
  columns = new Map();
let chartSession = '',
  unseen = false,
  counterFrame = 0,
  counterTarget,
  displayedTotal;
let sessionList = [],
  detailData,
  listKey = '',
  detailKey = '',
  eventKey = '',
  context = null;
async function api(action, body = {}) {
  const r = await fetch('/api/board', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, step, action, ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || '读取失败');
  return j;
}
function pause() {
  playing = false;
  clearInterval(replayTimer);
  $('play').textContent = '播放';
}
function closeHistory() {
  searchSeq++;
  choiceSeq++;
  context = null;
  $('drawer').hidden = true;
  $('query').value = '';
  $('selection').hidden = true;
  $('results').hidden = false;
  $('exports').hidden = true;
}
async function switchMode(next) {
  epoch++;
  mode = next;
  step = undefined;
  pause();
  selected = '';
  turn = '';
  follow = true;
  listKey = detailKey = eventKey = '';
  sessionList = [];
  detailData = null;
  closeHistory();
  cards.clear();
  groups.clear();
  columns.clear();
  chartSession = '';
  unseen = false;
  cancelAnimationFrame(counterFrame);
  counterTarget = displayedTotal = undefined;
  $('newTurn').hidden = $('noSessions').hidden = true;
  $('sessions').replaceChildren();
  $('events').replaceChildren();
  $('chart').replaceChildren();
  $('turns').replaceChildren();
  $('title').textContent = '正在读取会话';
  $('total').textContent = '—';
  $('state').textContent = '';
  $('action').textContent = '';
  $('sync').textContent = '正在读取本地记录…';
  $('live').setAttribute('aria-pressed', mode === 'live');
  $('demo').setAttribute('aria-pressed', mode === 'demo');
  $('replaybar').hidden = mode !== 'demo';
  await refresh();
}
function stateClass(state) {
  return state === '进行中' ? 'running' : state === '待处理' ? 'waiting' : '';
}
function place(parent, node, index) {
  if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] || null);
}
function drawList() {
  const key = JSON.stringify([selected, sessionList]);
  if (key === listKey) return;
  const initialized = Boolean(listKey);
  listKey = key;
  $('count').textContent = sessionList.length + ' 项';
  const order = new Map(),
    visible = new Set();
  for (const s of sessionList) {
    if (!order.has(s.project)) order.set(s.project, []);
    order.get(s.project).push(s);
    visible.add(s.id);
  }
  for (const [id, c] of cards)
    if (!visible.has(id)) {
      c.button.remove();
      cards.delete(id);
    }
  for (const [name, g] of groups)
    if (!order.has(name)) {
      g.remove();
      groups.delete(name);
    }
  $('sessions').querySelector('.empty')?.remove();
  let groupIndex = 0;
  for (const [name, rows] of order) {
    let group = groups.get(name);
    if (!group) {
      group = el('section');
      group.append(el('h3', name, 'project'));
      groups.set(name, group);
    }
    place($('sessions'), group, groupIndex++);
    rows.forEach((s, i) => {
      let c = cards.get(s.id);
      if (!c) {
        const button = btn(
          '',
          async () => {
            if (selected === s.id) return;
            selected = s.id;
            turn = '';
            follow = true;
            unseen = false;
            closeHistory();
            drawList();
            await details();
          },
          'task',
        );
        c = {
          button,
          title: el('span', '', 'taskname'),
          request: el('span', '', 'request'),
          state: el('span'),
          time: el('time'),
          version: null,
        };
        const foot = el('span', '', 'taskfoot');
        foot.append(c.state, c.time);
        button.append(c.title, c.request, foot);
        cards.set(s.id, c);
      }
      const version = [s.eventCount, s.time].join('/');
      if (initialized && c.version !== version) {
        c.button.classList.remove('flash');
        void c.button.offsetWidth;
        c.button.classList.add('flash');
      }
      c.version = version;
      c.button.classList.toggle('active', s.id === selected);
      c.button.setAttribute('aria-pressed', s.id === selected);
      c.title.textContent = s.title;
      c.button.title = s.title;
      c.request.textContent = s.latestRequest || '尚无用户要求';
      c.state.className = 'badge ' + stateClass(s.state);
      c.state.textContent = (symbols[s.state] || '?') + ' ' + s.state;
      c.time.textContent = date(s.time);
      c.time.dateTime = s.time;
      place(group, c.button, i + 1);
    });
  }
  if (!sessionList.length) empty($('sessions'), '暂无任务');
}
function updateTotal(value, changedTask) {
  if (!changedTask && counterTarget === value) return;
  cancelAnimationFrame(counterFrame);
  const start = displayedTotal;
  counterTarget = value;
  function write(n) {
    displayedTotal = n;
    $('total').textContent = number(n);
  }
  if (changedTask || value == null || start == null || reducedMotion.matches) {
    write(value);
    return;
  }
  const since = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - since) / 320);
    write(Math.round(start + (value - start) * (1 - Math.pow(1 - t, 3))));
    if (t < 1) counterFrame = requestAnimationFrame(tick);
  }
  counterFrame = requestAnimationFrame(tick);
}
function drawChart(j) {
  const changedTask = chartSession !== j.session.id;
  if (changedTask) {
    columns.clear();
    $('chart').replaceChildren();
    $('turns').replaceChildren();
  }
  chartSession = j.session.id;
  updateTotal(j.session.tokens, changedTask);
  const max = j.turns.reduce((m, t) => Math.max(m, t.tokens || 0), 1);
  const valid = new Set(j.turns.map((t) => t.id));
  for (const [id, c] of columns) {
    if (!valid.has(id)) {
      c.button.remove();
      c.option.remove();
      columns.delete(id);
    }
  }
  j.turns.forEach((t, i) => {
    let c = columns.get(t.id);
    if (!c) {
      const button = btn('', () => chooseTurn(t.id), 'bar');
      const plot = el('span', '', 'plot'),
        column = el('span', '', 'column'),
        value = el('strong'),
        round = el('span', '', 'round');
      column.append(value);
      plot.append(column);
      button.append(plot, round);
      const option = new Option('', t.id);
      c = { button, column, value, round, option, measured: false };
      columns.set(t.id, c);
      $('chart').append(button);
      $('turns').add(option);
    }
    const label = '第 ' + (i + 1) + ' 轮';
    c.round.textContent = c.option.textContent = label;
    c.value.textContent = t.tokens == null ? '无记录' : number(t.tokens);
    c.button.title = label + ' · ' + number(t.tokens);
    c.button.setAttribute('aria-pressed', t.id === turn);
    c.column.style.setProperty('--height', (82 * (t.tokens || 0)) / max + '%');
    if (!changedTask && !c.measured && t.tokens != null) c.column.classList.add('grow');
    c.measured = t.tokens != null;
  });
  $('turns').value = turn;
  if (changedTask && follow) $('chart').scrollLeft = $('chart').scrollWidth;
}
async function refresh() {
  const version = epoch,
    generation = ++revision;
  try {
    const j = await api('list');
    if (epoch !== version || generation !== revision) return;
    limit = j.length;
    initial = j.initial;
    if (mode === 'demo') {
      step = j.step;
      $('progress').textContent = step + ' / ' + limit + ' 个事件';
      $('play').disabled = !limit || step >= limit;
    }
    $('noSessions').hidden = j.sessions.length > 0 || mode !== 'live';
    $('looked').textContent = j.searchedDirectory ? '已查找：' + j.searchedDirectory : '';
    sessionList = j.sessions;
    if (!sessionList.some((s) => s.id === selected)) {
      const preferred = new URLSearchParams(location.search).get('session');
      selected = sessionList.find((s) => s.id === preferred)?.id || sessionList[0]?.id || '';
      turn = '';
      follow = true;
    }
    drawList();
    $('sync').textContent =
      mode === 'live'
        ? '● 本机读取 · 每 3 秒刷新' + (j.invalid ? ' · ' + j.invalid + ' 条读取异常' : '')
        : '◷ 随包记录 · 离线回放';
    if (selected) {
      const next = sessionList.find((s) => s.id === selected);
      if (
        !detailData ||
        JSON.stringify(next) !== JSON.stringify(detailData.session) ||
        mode === 'demo'
      )
        await details();
    } else {
      detailData = null;
      detailKey = eventKey = '';
      chartSession = '';
      columns.clear();
      $('chart').replaceChildren();
      $('turns').replaceChildren();
      $('newTurn').hidden = true;
      cancelAnimationFrame(counterFrame);
      counterTarget = displayedTotal = undefined;
      $('action').textContent = '';
      $('title').textContent = mode === 'live' ? '尚未找到本机会话' : '暂无演示记录';
      $('state').textContent = '状态未知';
      $('total').textContent = '无用量记录';
      empty($('events'), '会话产生可读取事件后会显示在这里。');
    }
  } catch (e) {
    if (epoch === version) $('sync').textContent = e.message;
  }
}
function chooseTurn(id) {
  turn = id;
  follow = id === detailData?.turns.at(-1)?.id;
  if (follow) unseen = false;
  renderDetail(true);
}
async function details() {
  const id = selected,
    v = epoch,
    key = ++view;
  const j = await api('detail', { session: id });
  if (id !== selected || epoch !== v || key !== view) return;
  if (!follow && detailData?.session.id === id && j.turns.length > detailData.turns.length)
    unseen = true;
  detailData = j;
  if (follow || !j.turns.some((t) => t.id === turn)) turn = j.turns.at(-1)?.id || '';
  await renderDetail();
}
async function renderDetail() {
  const j = detailData;
  if (!j || j.session.id !== selected) return;
  const s = j.session,
    k = JSON.stringify([j, turn]);
  if (k !== detailKey) {
    detailKey = k;
    $('title').textContent = s.title;
    $('title').title = s.title;
    $('crumb').textContent = s.project + '　/　当前任务';
    $('state').textContent = (symbols[s.state] || '?') + ' ' + s.state;
    $('action').textContent = (s.action === s.state ? '' : s.action + ' · ') + date(s.time);
    $('state').className = stateClass(s.state);
    $('newTurn').hidden = !unseen;
    drawChart(j);
  }
  const id = selected,
    tid = turn,
    v = epoch;
  if (!tid) return;
  const r = await api('turn', { session: id, turn: tid });
  if (v !== epoch || id !== selected || tid !== turn) return;
  const key = JSON.stringify([id, r.turn]);
  if (key === eventKey) return;
  eventKey = key;
  const dest = $('events');
  dest.replaceChildren();
  for (const p of r.turn.parts) {
    const box = el('article', '', 'event ' + ({ command: 'cmd', output: 'out' }[p.kind] || ''));
    const h = el('h3', labels[p.kind] || p.kind);
    h.prepend(
      el(
        'span',
        { user: 'U', assistant: 'C', command: '›_', output: '↳', waiting: '?' }[p.kind] || '·',
        'role-icon',
      ),
    );
    h.append(el('time', date(p.time)));
    box.append(h);
    const pre = el('pre', p.text, 'event-body');
    if (p.text.length > 500 || p.kind === 'output') {
      const d = el('details');
      d.append(el('summary', p.text.split('\n')[0].slice(0, 85) || '展开原文'), pre);
      box.append(d);
    } else box.append(pre);
    dest.append(box);
  }
  if (!r.turn.parts.length) empty(dest, '本轮尚无可展示的消息。');
}
$('openSample').onclick = () => switchMode('demo');
$('newTurn').onclick = () => {
  const last = detailData?.turns.at(-1);
  if (last) chooseTurn(last.id);
};
$('turns').onchange = () => chooseTurn($('turns').value);
$('live').onclick = () => switchMode('live');
$('demo').onclick = () => switchMode('demo');
$('reset').onclick = () => switchMode('demo');
$('play').onclick = () => {
  if (playing) {
    pause();
    return;
  }
  playing = true;
  $('play').textContent = '暂停';
  replayTimer = setInterval(async () => {
    if (loading) return;
    if (step >= limit) {
      pause();
      return;
    }
    loading = true;
    try {
      step++;
      await refresh();
      if (step >= limit) pause();
    } finally {
      loading = false;
    }
  }, 650);
};
setInterval(async () => {
  if (mode === 'live' && !loading && $('sync').textContent !== '正在读取本地记录…') {
    loading = true;
    try {
      await refresh();
    } finally {
      loading = false;
    }
  }
}, 3000);
$('history').onclick = () => {
  $('drawer').hidden = false;
  $('query').focus();
  search();
};
$('close').onclick = closeHistory;
function highlight(parent, text, q) {
  const at = text.toLocaleLowerCase().indexOf(q.toLocaleLowerCase());
  if (at < 0) {
    parent.textContent = text;
    return;
  }
  parent.append(
    document.createTextNode(text.slice(0, at)),
    el('mark', text.slice(at, at + q.length)),
    document.createTextNode(text.slice(at + q.length)),
  );
}
let debounce;
$('query').onfocus = () => {
  if ($('drawer').hidden) {
    $('drawer').hidden = false;
    search();
  }
};
$('query').oninput = () => {
  $('drawer').hidden = false;
  searchSeq++;
  choiceSeq++;
  clearTimeout(debounce);
  debounce = setTimeout(search, 150);
};
async function search() {
  const seq = ++searchSeq;
  choiceSeq++;
  context = null;
  $('selection').hidden = true;
  $('exports').hidden = true;
  $('results').hidden = false;
  const q = $('query').value.trim();
  if (!q) {
    empty($('results'), '输入关键词，查找其他会话中的一轮。');
    return;
  }
  const j = await api('search', { session: selected, q });
  if (seq !== searchSeq) return;
  const dest = $('results');
  dest.replaceChildren(
    el('p', '命中 ' + j.found + ' 轮' + (j.found > 100 ? ' · 显示前 100 轮' : ''), 'summary'),
  );
  for (const hit of j.hits) {
    const b = btn('', () => openHit(hit), 'hit');
    b.append(
      el('strong', hit.title || '未命名会话'),
      el('small', hit.project + ' · 第 ' + hit.ordinal + ' 轮 · ' + date(hit.time)),
    );
    const p = el('p');
    highlight(p, hit.excerpt, q);
    b.append(p);
    dest.append(b);
  }
  if (!j.hits.length) empty(dest, '没有匹配的历史轮次，请换一个关键词。');
}
$('back').onclick = search;
async function openHit(hit) {
  const seq = ++choiceSeq;
  const j = await api('detail', { session: hit.session });
  if (seq !== choiceSeq) return;
  const idx = j.turns.findIndex((t) => t.id === hit.turn);
  if (idx < 0) return;
  const neighbors = j.turns.slice(Math.max(0, idx - 1), idx + 2);
  const items = await Promise.all(
    neighbors.map((t) => api('turn', { session: hit.session, turn: t.id })),
  );
  if (seq !== choiceSeq) return;
  context = {
    s: j.session,
    items: items.map((x) => x.turn),
    index: j.turns.map((t) => t.id),
    checks: new Map(),
  };
  $('results').hidden = true;
  $('selection').hidden = false;
  $('exports').hidden = false;
  $('feedback').textContent = '';
  $('origin').replaceChildren(
    el('h3', j.session.title || '未命名会话'),
    el('p', hit.project + ' · ' + date(hit.time) + ' · 历史来源', 'origin'),
  );
  const choices = $('choices');
  choices.replaceChildren();
  for (const t of context.items) {
    const selectedParts = new Set();
    context.checks.set(t.id, selectedParts);
    const group = el('div', '', 'choices');
    const label = el('label');
    const all = el('input');
    all.type = 'checkbox';
    all.checked = t.id === hit.turn;
    label.append(
      all,
      document.createTextNode(
        ' 第 ' +
          (context.index.indexOf(t.id) + 1) +
          ' 轮 · ' +
          (t.id === hit.turn
            ? '命中轮次'
            : context.index.indexOf(t.id) < idx
              ? '上一轮'
              : '下一轮'),
      ),
    );
    group.append(label);
    const d = el('details');
    d.append(el('summary', '查看原文与选择内容（' + t.parts.length + '）'));
    const boxes = [];
    t.parts.forEach((p, i) => {
      const l = el('label');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = all.checked;
      if (cb.checked) selectedParts.add(i);
      boxes.push(cb);
      const raw = el('details');
      raw.append(
        el('summary', (labels[p.kind] || p.kind) + ' · ' + p.text.slice(0, 55)),
        el('pre', p.text, 'event-body'),
      );
      l.append(cb, document.createTextNode(' ' + (labels[p.kind] || p.kind)));
      d.append(l, raw);
      cb.onchange = () => {
        if (cb.checked) selectedParts.add(i);
        else selectedParts.delete(i);
        all.checked = selectedParts.size === boxes.length;
        all.indeterminate = selectedParts.size > 0 && !all.checked;
        preview();
      };
    });
    all.onchange = () => {
      selectedParts.clear();
      boxes.forEach((cb, i) => {
        cb.checked = all.checked;
        if (cb.checked) selectedParts.add(i);
      });
      preview();
    };
    group.append(d);
    choices.append(group);
  }
  preview();
  const matched = $('choices').children[neighbors.findIndex((t) => t.id === hit.turn)];
  const original = matched.querySelector('details');
  original.open = true;
  const keyword = $('query').value.trim();
  for (const raw of original.querySelectorAll('details')) {
    const pre = raw.querySelector('pre');
    const text = pre.textContent;
    if (text.toLocaleLowerCase().includes(keyword.toLocaleLowerCase())) {
      raw.open = true;
      pre.replaceChildren();
      highlight(pre, text, keyword);
      break;
    }
  }
  matched.scrollIntoView({ block: 'nearest' });
}
function preview() {
  const c = context;
  const parts = [];
  for (const t of c.items) {
    const selectedParts = c.checks.get(t.id);
    if (!selectedParts.size) continue;
    parts.push('## 第 ' + (c.index.indexOf(t.id) + 1) + ' 轮 · ' + t.time);
    t.parts.forEach((p, i) => {
      if (selectedParts.has(i)) parts.push('### ' + (labels[p.kind] || p.kind) + '\n\n' + p.text);
    });
  }
  const raw = parts.length
    ? ['# ' + c.s.title, '项目：' + c.s.project + '\n来源会话：' + c.s.id, ...parts].join('\n\n') +
      '\n'
    : '';
  const content = raw.replace(/\r\n?/g, '\n');
  $('preview').textContent = content;
  $('copy').disabled = $('download').disabled = !content;
  $('feedback').textContent = '';
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('preview').textContent);
    $('feedback').textContent = '已复制上下文';
  } catch {
    $('feedback').textContent = '剪贴板不可用，可导出 Markdown。';
  }
};
$('download').onclick = () => {
  const url = URL.createObjectURL(
    new Blob([$('preview').textContent], { type: 'text/markdown;charset=utf-8' }),
  );
  const a = el('a');
  a.href = url;
  a.download = 'CodexTrace-上下文.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('feedback').textContent = '已导出 Markdown';
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeHistory();
});
await switchMode(new URLSearchParams(location.search).get('mode') === 'demo' ? 'demo' : 'live');
