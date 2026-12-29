import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start);
  return source.slice(from, to);
}

// Exercise the real event handlers with controllable insertion and thumbnail promises.
const handlers = new vm.Script([
  section('function previewPath(', 'function attributionOf('),
  section('function noteKey(', 'function RequestChange('),
  section('function updateNote(', 'React.useEffect('),
  section('const onKey = event =>', 'const onWheel = event =>'),
  section('function start()', 'function point('),
  section('async function submit(event)', 'return h(React.Fragment'),
  '({ start, close, updateNote, refreshResume, onKey, onScroll, onResize, submit })',
].join('\n'));

const pathA = 'D:/slides.pdf', pathB = 'D:/budget.pdf';
test('stale quote actions never write or copy text into a different document, host or session', async () => {
  const run = new vm.Script([
    section('function previewPath(', 'function AnnotateAction('),
    section('async function insert()', 'return h(React.Fragment'),
    '({ insert, quoteSource })',
  ].join('\n'));
  const owner = { dataset: { sidebarRightSession: 's1' } };
  const frame = { dataset: { textpreviewUrl: 'address' }, closest: sel => sel === 'hidden' ? null : owner };
  const anchor = { current: { isConnected: true, closest: () => frame, dispatchEvent() {} } };
  const calls = [];
  const state = { anchor, HIDDEN_REGION: 'hidden', sessionId: 's1', absolutePath: pathA, hostId: 'remote',
    window: { navigator: { clipboard: { writeText: text => calls.push(text) } } },
    inputActions: { insertQuote(text) { calls.push(text); return true; } },
    setQuote() {}, previewSelection: () => null, CustomEvent: class {}, DRAFT_ADDED: 'draft' };
  const { insert, quoteSource } = run.runInNewContext(state);
  state.quote = { text: '选区', source: quoteSource(anchor.current, 's1', pathA, 'remote') };
  for (const [object, field, value] of [[owner.dataset, 'sidebarRightSession', 's2'], [state, 'sessionId', 's2'],
    [state, 'absolutePath', pathB], [state, 'hostId', 'other'], [frame.dataset, 'textpreviewUrl', 'changed'],
    [anchor.current, 'isConnected', false]]) {
    const old = object[field];
    object[field] = value;
    await insert();
    object[field] = old;
    assert.equal(calls.length, 0, field);
  }
  await insert();
  assert.deepEqual(calls, [`选区\n\n（文件：${pathA}）\n（主机：remote）`]);
});

function editor(unfinishedNotes = new Map(), sessionId = 's1', absolutePath = pathA, hostId) {
  const owner = { dataset: { sidebarRightSession: sessionId } };
  const surface = { contains: item => item === surface, getClientRects: () => [1] };
  const frame = { dataset: { textpreviewUrl: absolutePath }, surface,
    closest: selector => selector === '[data-sidebar-right-session]' ? owner : null };
  const span = { draftRev: 1, start: 10, end: 10 };
  const writes = [], thumbnails = new Map();
  const state = {
    sessionId, absolutePath, hostId, unfinishedNotes, span, writes, thumbnails, owner, frame, surface,
    pending: { current: null }, gesture: { current: null }, target: null, note: '',
    trigger: { current: { isConnected: true, closest: () => frame, focus() {}, dispatchEvent() {} } },
    window: { getSelection: () => null }, document: {}, HIDDEN_REGION: 'hidden',
    getComputedStyle: () => ({ visibility: 'visible' }), visualSurface: item => item.surface,
    visibleBounds: () => ({ width: 400, height: 500 }), label: key => key,
    CustomEvent: class {}, DRAFT_ADDED: 'draft',
    inputActions: {
      captureInsertion: () => span,
      insertQuote(text, summary) { writes.push({ text, summary }); return true; },
    },
    thumbnailRequest: async (_, run) => run({
      put: (blob, id) => thumbnails.set(id, blob), delete: id => thumbnails.delete(id),
    }),
    select(thumbnail = Promise.resolve(null)) {
      state.box = { left: 10, top: 20 };
      state.selection = { thumbnail, id: '1'.repeat(32), x: 10, y: 20, width: 30, height: 40,
        viewport: [400, 500], labels: [], pages: [] };
    },
  };
  for (const key of ['Target', 'Selection', 'Box', 'Saving', 'Note', 'Resume', 'Error']) {
    state['set' + key] = value => { state[key[0].toLowerCase() + key.slice(1)] = value; };
  }
  const actions = handlers.runInNewContext(state);
  actions.refreshResume();
  actions.start();
  return Object.assign(state, actions, { send: () => actions.submit({ preventDefault() {} }) });
}

test('scroll and resize invalidate coordinates but restore text only to its session and file', () => {
  const drafts = new Map();
  const e = editor(drafts);
  e.select();
  e.updateNote('  这里换行\n并左移  ');
  e.onScroll({ target: e.surface });
  assert.equal(e.selection, null);
  assert.equal(e.box, null);
  assert.equal(e.resume, true);
  assert.equal(editor(drafts, 's2').note, '');
  assert.equal(editor(drafts, 's1', pathB).note, '');
  e.start();
  assert.equal(e.note, '  这里换行\n并左移  ');
  e.select();
  e.onResize();
  const reopened = editor(drafts);
  assert.equal(reopened.note, '  这里换行\n并左移  ');
  reopened.close(true);
  assert.equal(drafts.size, 0);
});

test('toolbar toggle preserves the note and only an explicit non-IME Escape discards it', () => {
  const e = editor();
  e.select();
  e.updateNote('未提交');
  for (const ime of [{ isComposing: true }, { keyCode: 229 }, { defaultPrevented: true }]) {
    e.onKey({ key: 'Escape', ...ime });
    assert.equal(e.note, '未提交');
  }
  e.start();
  assert.equal(e.resume, true);
  e.start();
  assert.equal(e.note, '未提交');
  e.onKey({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(e.unfinishedNotes.size, 0);
});

test('moving the same preview during submit inserts the captured region exactly once', async () => {
  const e = editor();
  const crop = Promise.withResolvers();
  e.select(crop.promise);
  e.updateNote('标题左移');
  const writing = e.send();
  e.onKey({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  e.start();
  e.onScroll({ target: e.surface });
  e.onResize();
  assert.equal(e.box, null);
  assert.equal(e.saving, true);
  await e.send();
  crop.resolve('original crop');
  await writing;
  assert.equal(e.writes.length, 1);
  assert.match(e.writes[0].text, /文件：D:\/slides.pdf\n预览选区：左 10px，上 20px，宽 30px，高 40px/);
  assert.equal(e.writes[0].summary.body, '标题左移');
  assert.equal(e.thumbnails.get('1'.repeat(32)), 'original crop');
  assert.equal(e.unfinishedNotes.size, 0);
  assert.equal(e.resume, false);
  assert.equal(e.saving, false);
});

test('a switched session, file, detached preview or cancelled save cannot write the pending note', async () => {
  for (const leave of [
    e => { e.owner.dataset.sidebarRightSession = 's2'; },
    e => { e.frame.dataset.textpreviewUrl = pathB; },
    e => { e.trigger.current.isConnected = false; },
    e => e.close(true),
  ]) {
    const e = editor();
    e.select(Promise.resolve('crop'));
    e.updateNote('只属于原会话和文件');
    const writing = e.send();
    await Promise.resolve(); // Let the thumbnail transaction start before switching.
    leave(e);
    await writing;
    assert.equal(e.writes.length, 0);
    assert.equal(e.thumbnails.size, 0);
    assert.equal(editor(e.unfinishedNotes).note, '只属于原会话和文件');
  }
});

test('changed draft revisions and selections retain the note for retry, including after scrolling', async () => {
  for (const field of ['draftRev', 'start', 'end']) {
    const e = editor();
    e.select(Promise.resolve('crop'));
    e.updateNote('图例变红');
    const writing = e.send();
    e.span[field]++;
    if (field === 'end') e.onResize();
    await writing;
    assert.equal(e.writes.length, 0);
    assert.equal(e.thumbnails.size, 0);
    assert.equal(e.saving, false);
    if (field === 'end') {
      assert.equal(e.resume, true);
      assert.equal(e.error, 'retryRegion');
      e.start();
      assert.equal(e.error, '');
      e.select();
    } else assert.equal(e.error, 'retry');
    assert.equal(e.note, '图例变红');
    await e.send();
    assert.equal(e.writes.length, 1);
  }
});

const { fileActivity, latestFileInput, activityPath, requestRule, requestFileAddress, attributionOf, requestForFile } = Function('REQUEST_NODE',
  section('function normalize(', 'function previewSelection(') + section('const requestHeader =', 'const ACTIVITY_SLOT =')
  + section('function fileAddress(', 'function RequestCard(') + section('function previewPath(', 'function AnnotateAction(')
  + '\nreturn { fileActivity, latestFileInput, activityPath, requestRule, requestFileAddress, attributionOf, requestForFile };')('request');

test('same path on different hosts keeps separate drafts, activity, quote attribution and return links', async () => {
  const drafts = new Map();
  const host = 'ssh:dev/&中?#';
  const remote = editor(drafts, 's1', pathA, host);
  remote.select();
  remote.updateNote('远端文件');
  remote.onResize();
  assert.equal(editor(drafts).note, '');
  const other = editor(drafts, 's1', pathA, 'other');
  assert.equal(other.note, '');
  other.updateNote('另一台主机');
  remote.start();
  assert.equal(remote.note, '远端文件');
  remote.select();
  await remote.send();
  assert.equal(editor(drafts, 's1', pathA, 'other').note, '另一台主机');
  const quoted = text => text.split('\n').map(line => '> ' + line).join('\n');
  const text = quoted(remote.writes[0].text);
  const { data } = requestRule.match(text, 0);
  assert.equal(data.hostId, host);
  assert.equal(data.note, '远端文件');
  assert.equal(requestFileAddress('s1', data.path, true, data.hostId),
    'dsh-resource://file/session/s1/D:/slides.pdf?host=' + encodeURIComponent(host));
  for (const message of [text, quoted('引文\n\n' + attributionOf(null, pathA, host))]) {
    assert.ok(requestForFile(message, activityPath(pathA, host)));
    assert.equal(requestForFile(message, activityPath(pathA)), undefined);
    assert.equal(requestForFile(message, activityPath(pathA, 'other')), undefined);
  }
});

test('the latest message keeps all matching regions in order in local, inbox and delivered activity', async () => {
  const frames = [];
  for (const [path, note] of [[pathA, '标题左移'], [pathB, '表格居中'], [pathA, '图例变红']]) {
    const e = editor(new Map(), 's1', path);
    e.select();
    e.selection.id = String(frames.length + 1).repeat(32);
    e.updateNote(note);
    await e.send();
    frames.push(e.writes[0].text.split('\n').map(line => '> ' + line).join('\n'));
  }
  const text = frames.join('\n\n');
  const node = { key: 'u', kind: 'user', anchorSeq: 2, data: { content: [{ type: 'text', text }] }, location: { turn: { turn: 1 } } };
  const old = { ...node, key: 'old', anchorSeq: 1, data: { content: '> 旧请求\n> （文件：D:/slides.pdf）' } };
  const chat = { nodes: new Map([['old', old], ['u', node]]), order: ['old', 'u'], locations: { getTurn: () => ['u'] },
    timeline: { turns: new Map([[1, { status: 'closed', end: { data: { reason: { kind: 'completed' } } } }]]) } };
  const key = activityPath(pathA);
  const inbox = { 'next-step': [{ source: { kind: 'user' }, id: 'q', content: text }] };
  for (const activity of [
    fileActivity(chat, key, null, null, [{ requestId: 'q', time: 1, text }]),
    fileActivity(chat, key, null, inbox, []),
    fileActivity(chat, key, latestFileInput(chat, key), null, []),
  ]) {
    assert.equal(activity.note, '1. 标题左移\n2. 图例变红');
    assert.equal(activity.summary, '(2) 标题左移');
  }
  const other = activityPath(pathB);
  assert.equal(fileActivity(chat, other, latestFileInput(chat, other), null, []).note, '表格居中');
});
