const $ = (id) => document.getElementById(id);
const labels = {
  user: '用户要求',
  assistant: 'Codex 回复',
  command: '命令',
  output: '输出',
  waiting: '请求输入',
};
const symbols = { 本轮已结束: '✓', 进行中: '◉', 待处理: '◇' };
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
  unseen = false;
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
  for (const c of cards.values()) clearTimeout(c.finishTimer);
  cards.clear();
  groups.clear();
  columns.clear();
  chartSession = '';
  unseen = false;
  const running = counters.get($('total'));
  if (running) cancelAnimationFrame(running.frame);
  counters.delete($('total'));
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
  return { 进行中: 'running', 待处理: 'waiting', 本轮已结束: 'ended' }[state] || '';
}
function visibleState(session) {
  if (session.state === '进行中' || session.state === '本轮已结束') return session.state;
  // Existing waiting events are requests for input, with no verified approval signal.
  if (session.state === '待处理' && session.startedTurn) {
    return session.startedTurn === session.endedTurn ? '本轮已结束' : '进行中';
  }
  return '';
}
function place(parent, node, index) {
  if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] || null);
}
let lastSnapshotAt = 0;
function paintBadge(card, state, drawCheck = false) {
  if (card.badgeState === state && !drawCheck) return;
  card.badgeState = state;
  card.state.className = 'badge ' + stateClass(state);
  card.state.hidden = !state;
  const icon = el('span', '', 'state-icon');
  if (state === '本轮已结束') {
    icon.classList.add('finished');
    // Fixed geometry; all session text is inserted separately as text nodes.
    icon.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8l3 3 7-7" pathLength="1"/></svg>';
    if (drawCheck && !reducedMotion.matches) {
      icon.querySelector('path').animate([{strokeDashoffset:1},{strokeDashoffset:0}], {duration:500});
    }
  } else if (state === '待处理') {
    icon.textContent = symbols[state];
  }
  card.state.replaceChildren(icon, document.createTextNode(state));
}

function celebrate(card, effect) {
  clearTimeout(card.effectTimer);
  card.button.classList.remove('turn-start', 'turn-end');
  void card.button.offsetWidth;
  card.button.classList.add(effect);
  card.effectTimer = setTimeout(() => card.button.classList.remove(effect), 1000);
}

function updateBadge(card, session, initialized) {
  const prior = card.snapshot;
  const started = session.startedTurn && (prior
    ? session.startedTurn !== prior.startedTurn
    : initialized && (mode === 'demo' || Date.parse(session.startedAt) >= lastSnapshotAt));
  const ended = session.endedTurn && session.state === '本轮已结束' && (prior
    ? session.endedTurn !== prior.endedTurn : started && session.endedTurn === session.startedTurn);
  card.snapshot = session;
  if (started && !reducedMotion.matches) {
    clearTimeout(card.finishTimer);
    card.finishTimer = 0;
    card.startUntil = performance.now() + 1000;
    paintBadge(card, '进行中');
    celebrate(card, 'turn-start');
    card.ring.animate([{boxShadow:'0 0 0 0 rgba(47,126,255,.9)'},
      {boxShadow:'0 0 0 7px rgba(47,126,255,0)'}], {duration:500, iterations:2});
    card.sweep.animate([{transform:'translateX(-105%)'}, {transform:'translateX(105%)'}],
      {duration:950, easing:'ease-out'});
  }
  if (ended) {
    const finish = () => {
      card.finishTimer = 0;
      if (card.snapshot.state === '本轮已结束') {
        if (!reducedMotion.matches) celebrate(card, 'turn-end');
        paintBadge(card, card.snapshot.state, true);
      }
    };
    const delay = reducedMotion.matches ? 0 : (card.startUntil || 0) - performance.now();
    if (delay > 0) card.finishTimer = setTimeout(finish, delay);
    else finish();
  } else if (!card.finishTimer || session.state !== '本轮已结束') {
    paintBadge(card, visibleState(session));
  }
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
      clearTimeout(c.finishTimer);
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
          snapshot: null,
          ring: el('span','','start-ring'),
          sweep: el('span','','start-sweep'),
        };
        const foot = el('span', '', 'taskfoot');
        foot.append(c.state, c.time);
        const track = el('span','','sweep-track');
        track.append(c.sweep);
        button.append(c.title, c.request, foot, c.ring, track);
        cards.set(s.id, c);
      }
      c.button.classList.toggle('active', s.id === selected);
      c.button.setAttribute('aria-pressed', s.id === selected);
      c.title.textContent = s.title;
      c.button.title = s.title;
      c.request.textContent = s.latestRequest || '尚无用户要求';
      c.time.textContent = date(s.time);
      c.time.dateTime = s.time;
      place(group, c.button, i + 1);
      updateBadge(c, s, initialized);
    });
  }
  if (!sessionList.length) empty($('sessions'), '暂无任务');
}
const counters = new WeakMap();
function showNumber(node, target, animate) {
  const old = counters.get(node);
  if (old?.target === target) return;
  if (old) cancelAnimationFrame(old.frame);
  const counter = {target, value: old?.value ?? 0, frame:0};
  counters.set(node,counter);
  const start = counter.value;
  function write(value) {
    counter.value = value;
    node.textContent = value == null && node !== $('total') ? '无记录' : number(value);
  }
  if (!animate || reducedMotion.matches || target == null) { write(target); return; }
  const since = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - since) / 480);
    write(Math.round(start + (target - start) * (1 - Math.pow(1-t,3))));
    if (t<1) counter.frame = requestAnimationFrame(tick);
  }
  tick(since);
}
function drawChart(j) {
  const changedTask = chartSession !== j.session.id;
  if (changedTask) {
    columns.clear();
    $('chart').replaceChildren();
    $('turns').replaceChildren();
  }
  chartSession = j.session.id;
  showNumber($('total'), j.session.tokens, !changedTask && follow);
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
    showNumber(c.value, t.tokens, !changedTask && follow);
    c.button.title = label + ' · ' + number(t.tokens);
    c.button.setAttribute('aria-pressed', t.id === turn);
    c.column.style.setProperty('--height', (82 * (t.tokens || 0)) / max + '%');
    if (!changedTask && follow && !c.measured && t.tokens > 0 && !reducedMotion.matches) {
      c.column.animate([{height:'0px'}, {height:getComputedStyle(c.column).height}],
        {duration:480, easing:'ease-out'});
    }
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
    lastSnapshotAt = Date.now();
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
      const running = counters.get($('total'));
      if (running) cancelAnimationFrame(running.frame);
      counters.delete($('total'));
      $('action').textContent = '';
      $('title').textContent = mode === 'live' ? '尚未找到本机会话' : '暂无演示记录';
      $('state').hidden = true;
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
  if (!follow && detailData?.session.id === id) {
    const old = new Map(detailData.turns.map(t => [t.id, t.tokens]));
    for (const t of j.turns) {
      if (t.id !== turn && (!old.has(t.id) || old.get(t.id) !== t.tokens)) unseen = t.id;
    }
  }
  detailData = j;
  if (follow || !j.turns.some((t) => t.id === turn)) turn = j.turns.at(-1)?.id || '';
  await renderDetail();
}
const turnLogs = new Map();

function showTurnLog(container, state) {
  container.replaceChildren();
  if (!state) return;
  if (state.message) {
    container.append(el('p', state.message, 'run-log-status'));
    return;
  }
  const { file, events, errors } = state.result;
  container.append(el('p', file + ' · ' + events.length + ' 条事件、' + errors + ' 条 ERROR', 'run-log-status'));
  for (const event of events) {
    const row = el('details', '', 'run-log-row' + (event.level === 'ERROR' ? ' run-log-error' : ''));
    const summary = el('summary');
    summary.append(
      el('time', event.timestamp),
      el('span', event.service),
      el('strong', event.level),
      el('span', event.message),
    );
    row.append(summary, el('p', '第 ' + event.lineNumber + ' 行'), el('pre', event.rawLine, 'event-body'));
    container.append(row);
  }
}

function turnLogControls(turnKey) {
  const controls = el('div', '', 'turn-log');
  const picker = el('input');
  picker.type = 'file';
  picker.accept = '.jsonl';
  picker.hidden = true;
  const choose = btn('导入运行日志', () => picker.click());
  const result = el('div', '', 'turn-log-result');
  result.setAttribute('aria-live', 'polite');
  showTurnLog(result, turnLogs.get(turnKey));
  picker.onchange = async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    // A detached picker still owns the round it was created for.
    const state = { message: '正在导入 ' + file.name + '…' };
    turnLogs.set(turnKey, state);
    refreshResult();
    try {
      if (!file.name.toLowerCase().endsWith('.jsonl')) throw Error('请选择 .jsonl 文件');
      if (file.size > 8 * 1024 * 1024) throw Error('日志文件超过 8 MiB');
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const response = await fetch('/api/turn-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: file.name, content }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || '导入失败');
      state.result = data;
      state.message = '';
    } catch (error) {
      state.message = error.message;
    }
    refreshResult();

    function refreshResult() {
      const dest = $('events');
      if (dest.dataset.turn === turnKey && turnLogs.get(turnKey) === state) {
        const current = dest.querySelector('.turn-log-result');
        if (current) showTurnLog(current, state);
      }
    }
  };
  controls.append(choose, picker, result);
  return controls;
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
    const state = visibleState(s);
    $('state').hidden = !state;
    $('state').textContent = state ? symbols[state] + ' ' + state : '';
    $('action').textContent = (s.action === s.state ? '' : s.action + ' · ') + date(s.time);
    $('state').className = stateClass(state);
    $('newTurn').hidden = !unseen;
    if (unseen) $('newTurn').textContent = '第 ' + (j.turns.findIndex(t=>t.id===unseen)+1) + ' 轮已更新';
    drawChart(j);
  }
  const id = selected,
    tid = turn,
    v = epoch;
  if (!tid) return;
  const r = await api('turn', { session: id, turn: tid });
  if (v !== epoch || id !== selected || tid !== turn) return;
  const turnKey = JSON.stringify([mode, id, tid]);
  const key = JSON.stringify([turnKey, r.turn]);
  if (key === eventKey) return;
  eventKey = key;
  const dest = $('events');
  const previousExecution =
    dest.dataset.turn === turnKey ? dest.querySelector('.execution-records') : null;
  const controls = previousExecution?.querySelector('.turn-log') || turnLogControls(turnKey);
  dest.dataset.turn = turnKey;
  dest.replaceChildren();
  const execution = el('details', '', 'execution-records');
  execution.open = Boolean(previousExecution?.open);
  execution.append(el('summary', '执行记录'));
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
    box.append(pre);
    const parent = p.kind === 'user' || p.kind === 'assistant' ? dest : execution;
    parent.append(box);
  }
  if (!r.turn.parts.length) empty(dest, '本轮尚无可展示的消息。');
  execution.append(controls);
  dest.append(execution);
}
$('openSample').onclick = () => switchMode('demo');
$('newTurn').onclick = () => {
  const target = unseen;
  unseen = false;
  if (target) chooseTurn(target);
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
