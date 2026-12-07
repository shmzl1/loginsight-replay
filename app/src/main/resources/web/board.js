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
function drawList() {
  const key = JSON.stringify([selected, sessionList]);
  if (key === listKey) return;
  listKey = key;
  const node = $('sessions');
  node.replaceChildren();
  $('count').textContent = sessionList.length + ' 项';
  const groups = new Map();
  for (const s of sessionList) {
    if (!groups.has(s.project)) groups.set(s.project, []);
    groups.get(s.project).push(s);
  }
  for (const [name, rows] of groups) {
    node.append(el('h3', name, 'project'));
    for (const s of rows) {
      const b = btn(
        '',
        async () => {
          if (selected === s.id) return;
          selected = s.id;
          turn = '';
          follow = true;
          closeHistory();
          drawList();
          await details();
        },
        'task' + (s.id === selected ? ' active' : ''),
      );
      b.title = s.title;
      b.append(el('span', s.title, 'taskname'));
      b.append(el('span', s.action, 'task-action'));
      const foot = el('span', '', 'taskfoot');
      foot.append(
        el('span', (symbols[s.state] || '?') + ' ' + s.state),
        el('span', s.tokens == null ? '无用量记录' : number(s.tokens) + ' Token'),
      );
      b.append(foot);
      const amount = el('meter');
      amount.className = 'compare';
      amount.max = Math.max(1, ...sessionList.map((x) => x.tokens || 0));
      amount.value = s.tokens || 0;
      amount.title = '会话累计 ' + number(s.tokens);
      b.append(amount);
      node.append(b);
    }
  }
  if (!sessionList.length) empty(node, '暂无可读取的会话');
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
  follow = false;
  renderDetail(true);
}
async function details() {
  const id = selected,
    v = epoch,
    key = ++view;
  const j = await api('detail', { session: id });
  if (id !== selected || epoch !== v || key !== view) return;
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
    $('total').textContent = number(s.tokens);
    const chart = $('chart'),
      select = $('turns');
    chart.replaceChildren();
    select.replaceChildren();
    const max = Math.max(1, ...j.turns.map((t) => t.tokens || 0));
    j.turns.forEach((t, i) => {
      select.add(new Option('第 ' + (i + 1) + ' 轮', t.id));
      const b = btn('', () => chooseTurn(t.id), 'bar');
      b.setAttribute('aria-pressed', t.id === turn);
      b.title = '第 ' + (i + 1) + ' 轮 · ' + number(t.tokens);
      const bar = el('meter');
      bar.max = max;
      bar.value = t.tokens || 0;
      b.append(bar, el('span', i + 1 + ' 轮 · ' + number(t.tokens)));
      chart.append(b);
    });
    select.value = turn;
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
$('query').oninput = () => {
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
  $('scroll').scrollTop = 0;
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
  a.download = 'LogInsight-上下文.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('feedback').textContent = '已导出 Markdown';
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeHistory();
});
await switchMode(new URLSearchParams(location.search).get('mode') === 'demo' ? 'demo' : 'live');
