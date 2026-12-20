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

test('preview mode keeps the floating capsule and its two-step fold/restore', () => {
  const show = section('function showSelection(', 'function editorOf(');
  assert.match(show, /seat\?\.toggleAttribute\(COMPOSER_MARK, floating\)/);
  assert.match(show, /seat\?\.toggleAttribute\(TUCKED_MARK, floating && tucked && tuckClamp\)/);
  assert.match(show, /seat\?\.toggleAttribute\(MINIMIZED_MARK, collapsed\)/);
  assert.match(source, /const DRAFT_ADDED = 'ann-preview-draft-added';/);
  assert.match(source, /function minimizeOnPreviewClick\(/);
  assert.match(source, /function restoreComposer\(/);
  assert.match(source, /restoreButton\.className = 'ann-composer-restore'/);
  assert.match(source, /new CustomEvent\(DRAFT_ADDED/);
  assert.match(source, /if \(refocus\) event\.preventDefault\(\);/);
  for (const rule of [
    '--ann-bar:36px;--ann-end-space:48px;',
    'margin-bottom:var(--ann-bar);padding:8px 0;gap:0;border-radius:24px;min-height:48px;',
    '[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card]{',
    'margin-bottom:0;padding:0;min-height:36px;border-radius:18px;',
    '@keyframes ann-composer-out{to{opacity:0;transform:translateY(8px) scale(.95)}}',
    '.ann-composer-restore{',
    '.GRgSLq_tools > :not(.GRgSLq_add):not(:has(> .GRgSLq_add)),',
    '.GRgSLq_trailing > :not(.GRgSLq_primary):not(:has(> .GRgSLq_primary)){display:none!important}',
    '[data-composer-dock]:not(:has(.ann-activity-dock:not([hidden]))){display:none!important}',
  ]) assert.ok(source.includes(rule), rule);
});

test('hero-phase floating composer hides the headline and workspace row, not itself', () => {
  const rule = '[data-phase=hero] [data-composer-seat][data-ann-expanded-composer] .an3WzG_composerHero > :not([data-slot="conversation.input.dock"]):not([data-slot="conversation.composer.bar"]){display:none!important}';
  assert.ok(source.includes(rule), rule);
  assert.ok(source.includes('[data-phase=hero]:has([data-ann-expanded-composer], [data-ann-expanded-chat], .ann-composer-restore){isolation:auto}'));
});
