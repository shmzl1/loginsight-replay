/* Run after Maven verify. Playwright is test-only; no browser dependency ships with the app. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const readline = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const root = process.env.APP_ROOT || path.resolve(__dirname, '../..');
const evidence = process.env.BOARD_EVIDENCE;
const width = Number(process.env.VIEW_WIDTH || 1366);
const height = width === 1920 ? 1080 : 768;
const record = Boolean(process.env.BOARD_FFMPEG && evidence);
const pause = (ms) => (record ? delay(ms) : Promise.resolve());

async function checkSharedContext(page, draft, address) {
  // Reopen the board with its real clipboard after the offline fallback check.
  await page.goto(address + '/board?agent=codex');
  const localTitle = '只修当前会话的 Token 显示';
  const sharedTitle = 'Excel 打开 CSV 后学号前导零丢失';
  const sample = path.join(root, 'samples/shared/excel-id.jsonl');
  const query = page.locator('#query');
  const noHits = page.locator('#results').getByText(/没有匹配的历史轮次/);
  const preview = page.locator('#preview');
  await page.locator('#title').filter({ hasText: localTitle }).waitFor();
  await query.fill('学号前导零');
  await noHits.waitFor();

  const chooser = page.waitForEvent('filechooser');
  await page.locator('#importShared').click();
  await (await chooser).setFiles(sample);
  const card = page.locator('.shared-task').filter({ hasText: sharedTitle });
  await card.locator('.task[aria-pressed="true"]').waitFor();
  await page.locator('#events').getByText('怎么保留学号前导零？').waitFor();
  assert.equal(await page.locator('#turns option').count(), 2);
  assert.equal(await page.locator('#total').textContent(), '未提供');
  await page.locator('#turns').selectOption('round-1');
  await page.locator('#events').getByText(/学号 00123 变成了 123/).waitFor();

  await query.fill('可信的上一轮累计值');
  await page.locator('.hit').filter({ hasText: localTitle }).filter({ hasText: '第 1 轮' }).click();
  await preview.filter({ hasText: '可信的上一轮累计值' }).waitFor();
  await page.locator('.choices > label input:not(:checked)').check();
  assert.match(await preview.textContent(), /第 2 轮[\s\S]*1,299,453 Token/);
  // This title comes from the first prompt. Deselecting it must remove the title too.
  await page.locator('.choices > label input').first().uncheck();
  assert(!(await preview.textContent()).includes(localTitle));
  const partialDownload = page.waitForEvent('download');
  await page.locator('#downloadShared').click();
  const partial = fs.readFileSync(await (await partialDownload).path(), 'utf8');
  assert(!partial.includes(localTitle));
  const second = JSON.parse(partial.trim());
  assert.equal(second.requestId, 'round-2');
  assert.match(JSON.parse(second.message).text, /1,299,453 Token/);
  await page.locator('#close').click();

  await page.reload();
  await card.waitFor();
  await card.locator('.task').click();
  await page.locator('#title').filter({ hasText: sharedTitle }).waitFor();
  await page.locator('#sessions .task').filter({ hasText: localTitle }).click();
  await page.locator('#title').filter({ hasText: localTitle }).waitFor();
  await query.fill('学号前导零');
  await page.locator('.hit')
    .filter({ hasText: sharedTitle })
    .filter({ hasText: '外部导入 · 第 2 轮' })
    .click();
  await preview.filter({ hasText: '怎么保留学号前导零？' }).waitFor();
  const download = page.waitForEvent('download');
  await page.locator('#downloadShared').click();
  const jsonl = fs.readFileSync(await (await download).path(), 'utf8');
  const rows = jsonl.trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(rows.map((r) => r.requestId), ['round-2', 'round-2']);
  const messages = rows.map((row) => JSON.parse(row.message));
  assert.deepEqual(messages.map((message) => message.role), ['user', 'assistant']);
  assert(rows.every((row) => row.service === 'codextrace-share-v1'));
  assert(messages.every((message) => message.title === sharedTitle));
  assert.equal(messages[0].text, '怎么保留学号前导零？');

  await page.locator('.choices > label input:not(:checked)').check();
  const md = await preview.textContent();
  assert.match(md, /第 1 轮[\s\S]*00123 变成了 123[\s\S]*第 2 轮[\s\S]*学号列设为文本/);
  await page.locator('#copy').click();
  await page.locator('#feedback').filter({ hasText: '已复制' }).waitFor();
  await draft.bringToFront();
  await draft.locator('textarea').fill('');
  await draft.locator('textarea').press('Control+v');
  await draft.waitForFunction((v) => document.querySelector('textarea').value === v, md);
  await page.bringToFront();
  // Keep a search result open in one tab while another tab deletes its source.
  await page.locator('#back').click();
  const staleHit = page.locator('.hit').filter({ hasText: sharedTitle });
  await staleHit.waitFor();
  await draft.goto(address + '/board?agent=codex');
  draft.once('dialog', (dialog) => dialog.accept());
  const otherCard = draft.locator('.shared-task').filter({ hasText: sharedTitle });
  await otherCard.locator('.shared-remove').click();
  await otherCard.waitFor({ state: 'detached' });
  await page.bringToFront();
  await staleHit.click();
  await page.locator('#results').getByText(/历史原文加载失败/).waitFor();
  assert(await preview.isHidden());
  await card.waitFor({ state: 'detached' });
  await query.clear();
  await query.fill('学号前导零');
  await noHits.waitFor();
}

async function run() {
  const windows = process.platform === 'win32';
  const args = [
    '0',
    'plugins/jsonl/target/loginsight-jsonl-0.4.1.jar',
    '--sessions',
    'samples/codex/token-history',
  ];
  const proc = spawn(
    windows ? 'cmd.exe' : 'sh',
    windows ? ['/d', '/c', 'app\\replay.cmd', ...args] : ['app/replay.sh', ...args],
    {
      cwd: root,
      env: { ...process.env, CODEXTRACE_SESSION_ID: '' },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let browser, recording;
  try {
    const lines = readline.createInterface({ input: proc.stdout });
    const [address] = await Promise.race([
      once(lines, 'line'),
      once(proc, 'exit').then(() => {
        throw Error('Launcher exited');
      }),
    ]);
    assert.match(address, /^http:\/\/127\.0\.0\.1:\d+$/);
    browser = await chromium.launch({
      channel: windows ? 'msedge' : undefined,
      headless: true,
      // Only loopback is reachable by the browser; all other hosts use a dead local proxy.
      args: [
        '--proxy-server=http://127.0.0.1:9',
        '--proxy-bypass-list=127.0.0.1;localhost',
        '--disable-background-networking',
      ],
    });
    const ctx = await browser.newContext({
      viewport: { width, height },
      permissions: ['clipboard-read', 'clipboard-write'],
      serviceWorkers: 'block',
    });
    const external = [];
    await ctx.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.origin === address || u.protocol === 'blob:') return route.continue();
      external.push(u.origin);
      return route.abort();
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(address);
    const codex = page.getByRole('link', { name: /Codex/ });
    await codex.waitFor();
    const boardUrl = new URL(await codex.getAttribute('href'), address);
    assert.equal(boardUrl.pathname, '/board');
    assert.equal(boardUrl.searchParams.get('agent'), 'codex');
    boardUrl.searchParams.set('mode', 'demo');
    await page.goto(boardUrl.href);
    await page.locator('#events article').first().waitFor();
    const heading = await page.locator('#title').textContent();
    if (evidence) fs.mkdirSync(evidence, { recursive: true });
    const snap = async (name) => {
      if (evidence)
        await page.screenshot({ path: path.join(evidence, name + '-' + width + '.png') });
    };
    if (record) {
      const encoder = spawn(
        process.env.BOARD_FFMPEG,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'image2pipe',
          '-framerate',
          '2',
          '-i',
          '-',
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          path.join(evidence, 'demo.mp4'),
        ],
        { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
      );
      let stop = false,
        screen = page;
      const closed = once(encoder, 'close');
      const frames = (async () => {
        while (!stop) {
          const start = Date.now();
          const bytes = await screen.screenshot({ type: 'jpeg', quality: 85 });
          if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain');
          await delay(Math.max(0, 500 - (Date.now() - start)));
        }
        encoder.stdin.end();
      })();
      recording = {
        screen: (p) => {
          screen = p;
        },
        finish: async () => {
          stop = true;
          await frames;
          assert.equal((await closed)[0], 0);
        },
      };
    }
    await snap('home');
    await pause(6000);
    const init = await page.locator('#progress').textContent();
    await page.locator('#play').click();
    await page.waitForFunction((i) => document.querySelector('#progress').textContent !== i, init);
    await page.locator('#play').click();
    const stopped = await page.locator('#progress').textContent();
    await delay(850);
    assert.equal(await page.locator('#progress').textContent(), stopped);
    await page.locator('#play').click();
    await page.waitForFunction(() => document.querySelector('#play').disabled);
    assert.equal(await page.locator('#total').textContent(), '60,527');
    await page.locator('#chart button').first().click();
    await page.waitForFunction(() => document.querySelector('#turns').selectedIndex === 0);
    await pause(4000);
    await page.locator('#chart button').last().click();
    await pause(2500);
    await page.locator('#history').click();
    await page.locator('#query').fill('筛选');
    await page.locator('.hit').first().waitFor();
    assert.equal(await page.locator('.hit').count(), 2);
    assert.equal(await page.locator('.hit mark').first().textContent(), '筛选');
    await snap('history');
    await pause(6500);
    await page.locator('.hit').filter({ hasText: 'list-lab' }).first().click();
    await page.locator('#preview').waitFor();
    assert.equal(await page.locator('.choices > label input:checked').count(), 1);
    await page.locator('.choices > label input:not(:checked)').check();
    await pause(3500);
    const firstPart = page.locator('.choices details input').first();
    if (!(await firstPart.isVisible())) await page.locator('.choices > details > summary').first().click();
    const before = await page.locator('#preview').textContent();
    await firstPart.uncheck();
    assert.notEqual(await page.locator('#preview').textContent(), before);
    await firstPart.check();
    assert.equal(await page.locator('#preview').textContent(), before);
    await page.locator('.choices > details > summary').first().click();
    const md = await page.locator('#preview').textContent();
    assert(
      md.includes('## 第 1 轮') &&
        md.includes('## 第 2 轮') &&
        md.includes('OPEN   Filter toolbar') &&
        md.includes('OPEN   Keyboard focus'),
    );
    assert.equal(await page.locator('#title').textContent(), heading);
    for (const id of ['copy', 'download']) {
      const b = await page.locator('#' + id).boundingBox();
      assert(b && b.y >= 0 && b.y + b.height <= height && b.x + b.width <= width);
    }
    await snap('preview');
    await pause(5000);
    await page.locator('#copy').click();
    await page.waitForFunction(() =>
      document.querySelector('#feedback').textContent.includes('已复制'),
    );
    const draft = await ctx.newPage();
    await draft.goto(address + '/replay');
    await draft.setContent(
      '<html lang="zh-CN"><title>课堂演示底稿</title><body style="margin:5%;font:20px sans-serif"><h1>课堂演示底稿</h1><textarea aria-label="底稿" style="width:95%;height:70vh;font:17px monospace"></textarea></body></html>',
    );
    if (recording) recording.screen(draft);
    await draft.locator('textarea').focus();
    await draft.keyboard.press('Control+v');
    await draft.waitForFunction((v) => document.querySelector('textarea').value === v, md);
    await pause(7000);
    if (recording) recording.screen(page);
    await page.bringToFront();
    const pending = page.waitForEvent('download');
    await page.locator('#download').click();
    const file = await pending;
    assert.equal(fs.readFileSync(await file.path(), 'utf8'), md);
    await pause(4500);
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(Error('blocked')) },
      }),
    );
    await page.locator('#copy').click();
    await page.waitForFunction(() =>
      document.querySelector('#feedback').textContent.includes('不可用'),
    );
    const again = page.waitForEvent('download');
    await page.locator('#download').click();
    assert.equal(fs.readFileSync(await (await again).path(), 'utf8'), md);
    await page.locator('#close').click();
    await page.locator('#reset').click();
    await page.waitForFunction((i) => document.querySelector('#progress').textContent === i, init);
    await pause(3500);
    if (recording) {
      await recording.finish();
      recording = null;
    }
    await checkSharedContext(page, draft, address);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      width + 'x' + height,
      'play/pause/reset, clipboard paste, Markdown, clipboard fallback, Token history, shared import/search/export/delete; external requests:',
      external.length,
    );
  } finally {
    if (recording) await recording.finish();
    if (browser) await browser.close();
    if (windows && proc.exitCode === null)
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
    else proc.kill();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
