import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const plugin = new URL('../client.js', import.meta.url);
const source = readFileSync(plugin, 'utf8');
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `Plugin source boundary: ${start}`);
  return source.slice(from, to);
}

const pdfLocations = Function('getComputedStyle', section('function intersection(', 'async function cropPreview(')
  + '\nreturn pdfLocations;')(element => ({ visibility: element.visibility }));

test('PDF positions use the visible canvas that overflows its wrapper', () => {
  const selected = { left: 700, top: 100, width: 100, height: 100 };
  const page = { dataset: { pdfPage: '2' }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 800 }) };
  const canvas = {
    matches: selector => selector === 'canvas', visibility: 'visible', closest: () => page,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
  };
  assert.deepEqual(pdfLocations([canvas, canvas], selected), ['第 2 页（距页面左 70%，上 12.5%，宽 10%，高 12.5%）']);
  assert.deepEqual(pdfLocations([{ ...canvas, visibility: 'hidden' }], selected), []);
});

const { previewPath, attributionOf, activityPath, latestFileInput, fileActivity } = Function('REQUEST_NODE',
  section('function normalize(', 'function previewSelection(') + section('function previewPath(', 'function AnnotateAction(')
  + section('const requestHeader =', 'const ACTIVITY_SLOT =')
  + '\nreturn {previewPath, attributionOf, activityPath, latestFileInput, fileActivity};')('test-request');

function human(key, anchorSeq, step, path) {
  return { key, kind: 'steering', anchorSeq, location: { kind: 'step', turn: { turn: 1 }, step: { step } },
    data: { content: [{ type: 'text', text: '> 修改这里\n>\n> ' + attributionOf(null, path) }] } };
}

function reply(key, anchorSeq, text) {
  return { key, kind: 'assistant-step', anchorSeq, data: { blocks: [{ kind: 'text', text }] } };
}

function chatOf(...items) {
  const order = items.map(node => node.key);
  return { order, nodes: new Map(items.map(node => [node.key, node])), locations: { getTurn: () => order },
    timeline: { turns: new Map([[1, { status: 'closed', end: { data: { reason: { kind: 'completed' } } } }]]) } };
}

function activityFor(chat, path) {
  const key = activityPath(path);
  return fileActivity(chat, key, latestFileInput(chat, key), null, [], null);
}

test('all requests delivered to one native step see that step’s reply', () => {
  const first = human('a', 10, 2, 'D:/one.md');
  const second = human('b', 11, 2, 'D:/two.md');
  const done = reply('reply', 12, '两份都改好了');
  const chat = chatOf(first, second, done);
  for (const path of ['D:/one.md', 'D:/two.md']) {
    const result = activityFor(chat, path);
    assert.equal(result.state, 'done');
    assert.deepEqual(result.replies, ['两份都改好了']);
  }
  const later = chatOf(first, second, done, human('c', 13, 3, 'D:/three.md'), reply('later', 15, '这是第三份'));
  assert.equal(activityFor(later, 'D:/one.md').state, 'superseded');
  assert.deepEqual(activityFor(later, 'D:/one.md').replies, ['两份都改好了']);
  assert.deepEqual(activityFor(later, 'D:/three.md').replies, ['这是第三份']);
});

test('file identities retain nonbreaking spaces through preview, quote, and activity lookup', () => {
  const regular = 'D:\\Files\\a b.md';
  const nonbreaking = 'D:\\Files\\a\u00a0b.md';
  assert.equal(previewPath(null, nonbreaking), nonbreaking);
  assert.equal(attributionOf(null, nonbreaking), `（文件：${nonbreaking}）`);
  assert.notEqual(activityPath(nonbreaking), activityPath(regular));
  const chat = chatOf(human('regular', 1, 1, regular), human('nonbreaking', 3, 2, nonbreaking));
  assert.equal(activityFor(chat, regular).key, 'regular');
  assert.equal(activityFor(chat, 'd:/files/a\u00a0b.md').key, 'nonbreaking');
});

test('only preview body clicks without a native control count as blank', () => {
  const findBody = Function(section('const INTERACTIVE =', 'function labelChatTab(')
    + '\nreturn previewDismissalBody;')();
  const body = {};
  const previewTarget = { closest: selector => selector === '[data-textpreview-body]' ? body : null };
  const link = { closest: selector => selector.split(', ').includes('a') ? {} : previewTarget.closest(selector) };
  const navigator = { closest: selector => selector === '[data-files-navigator-row]' ? {} : null };
  assert.equal(findBody(previewTarget), body);
  assert.equal(findBody(link), null);
  assert.equal(findBody(navigator), null);
});

test('pointer cancellation or lost capture applies only to the active drag', () => {
  const gesture = { current: { id: 1 } };
  const boxes = [];
  const cancel = Function('gesture', 'setBox', section('function cancelDrag(', 'function endDrag(')
    + '\nreturn cancelDrag;')(gesture, box => boxes.push(box));
  assert.match(source, /onPointerCancel: cancelDrag, onLostPointerCapture: cancelDrag/);
  cancel({ pointerId: 2 });
  assert.equal(gesture.current.id, 1);
  assert.deepEqual(boxes, []);
  cancel({ pointerId: 1 });
  assert.equal(gesture.current, null);
  assert.deepEqual(boxes, [null]);
});

test('an unrelated pointer cancel preserves the folded preview click snapshot', () => {
  const target = { contains: () => false, closest: () => ({}) };
  const card = {};
  const result = [];
  const controller = Function('target', 'card', 'result', `
    const panel = { contains: () => true, matches: () => true, closest: () => null };
    const seat = { querySelector: selector => selector === '.ann-file-activity[open]' ? null : card };
    const window = { getSelection: () => null };
    const CARD = '[card]', FOLDED = 'folded', DOCK = '[dock]', HIDDEN_REGION = '[hidden]', EXPANDED_PANEL = '[expanded]';
    let previewPress = null, minimized = false, chatSelected = false, tucked = false;
    function rememberPane() {}
    function previewDismissalBody() { return target; }
    function minimizeComposer() { result.push('minimize'); }
    function tuck() { result.push('tuck'); }
    ${section('function capturePreviewPress(', 'function onSeatPointerDown(')}
    return { capturePreviewPress, clearPreviewPress, minimizeOnPreviewClick };
  `)(target, card, result);
  const down = { target, pointerId: 1, button: 0, isPrimary: true };
  controller.capturePreviewPress(down);
  controller.clearPreviewPress({ pointerId: 2 });
  controller.minimizeOnPreviewClick({ target, pointerId: 1, detail: 1 });
  controller.capturePreviewPress(down);
  controller.clearPreviewPress({ pointerId: 1 });
  controller.minimizeOnPreviewClick({ target, pointerId: 1, detail: 1 });
  controller.capturePreviewPress(down);
  controller.minimizeOnPreviewClick({ target, detail: 1 });
  assert.deepEqual(result, ['minimize', 'tuck', 'minimize']);
});

function minimizeFixture() {
  const seat = new EventTarget();
  const attrs = new Set();
  seat.setAttribute = key => attrs.add(key);
  seat.removeAttribute = key => attrs.delete(key);
  const motion = Object.assign(new EventTarget(), { matches: false });
  const state = Function('seat', 'motion', `
    const HIDING_MARK = 'hiding';
    let hiding = false, minimized = false, tuckAnimating = false;
    function read() { return { hiding, minimized }; }
    function showSelection() {}
    ${section('function clearHiding(', 'function resetStages(')}
    ${section('function minimizeComposer(', 'function restoreComposer(')}
    return { minimizeComposer, read };
  `)(seat, motion);
  return { ...state, seat, attrs, motion };
}

for (const [signal, finish] of Object.entries({
  animationend: ({ seat }) => seat.dispatchEvent(Object.assign(new Event('animationend'), { animationName: 'ann-composer-out' })),
  animationcancel: ({ seat }) => seat.dispatchEvent(Object.assign(new Event('animationcancel'), { animationName: 'ann-composer-out' })),
  'reduced motion change': ({ motion }) => {
    motion.matches = true;
    motion.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
  },
})) {
  test(`minimize finishes on ${signal}`, () => {
    const fixture = minimizeFixture();
    fixture.minimizeComposer();
    assert.deepEqual(fixture.read(), { hiding: true, minimized: true });
    fixture.seat.dispatchEvent(Object.assign(new Event('animationcancel'), { animationName: 'ann-composer-in' }));
    assert.equal(fixture.read().hiding, true);
    finish(fixture);
    assert.deepEqual(fixture.read(), { hiding: false, minimized: true });
    assert.equal(fixture.attrs.has('hiding'), false);
  });
}
