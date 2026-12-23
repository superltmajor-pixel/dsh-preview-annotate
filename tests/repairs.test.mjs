import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('keep the legacy release and accept subsequent DSH 0.3.x releases', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.engines.dsh, '0.2.2-rc.5 || ^0.3.0-rc.4');
});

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

const { previewPath, attributionOf, activityPath, latestFileInput, fileActivity, isWebPreviewPath, fileAddress, requestFileAddress } = Function('REQUEST_NODE',
  section('function normalize(', 'function previewSelection(') + section('function previewPath(', 'function AnnotateAction(')
  + section('const requestHeader =', 'const ACTIVITY_SLOT =')
  + section('function fileAddress(', 'function RequestCard(')
  + '\nreturn {previewPath, attributionOf, activityPath, latestFileInput, fileActivity, isWebPreviewPath, fileAddress, requestFileAddress};')('test-request');

function human(key, anchorSeq, step, path) {
  return { key, kind: 'steering', anchorSeq, location: { kind: 'step', turn: { turn: 1 }, step: { step } },
    data: { content: [{ type: 'text', text: '> 修改这里\n>\n> ' + attributionOf(null, path) }] } };
}

function reply(key, anchorSeq, text) {
  return { key, kind: 'assistant-step', anchorSeq, data: { blocks: [{ kind: 'text', text }] } };
}

function tool(key, anchorSeq, callId, name = 'run_code') {
  return { key, kind: 'tool-call', anchorSeq, location: { kind: 'step', turn: { turn: 1 }, step: { step: 1 } },
    data: { root: { kind: 'tool-call', callId, name, phase: 'start' } } };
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

test('web preview identities keep their attribution and activity lookup without becoming files', () => {
  const url = 'https://example.com/docs?q=1#part';
  assert.equal(previewPath(null, url), url);
  assert.equal(attributionOf(null, url), `（文件：${url}）`);
  assert.equal(activityFor(chatOf(human('url', 1, 1, url)), url).key, 'url');
  assert.equal(isWebPreviewPath(url), true);
  assert.equal(isWebPreviewPath('HTTPS://example.com/a b'), true);
  assert.equal(isWebPreviewPath('https://'), true);
  assert.equal(isWebPreviewPath('http://[invalid'), true);
  assert.equal(requestFileAddress('session', url, true), null);
  for (const path of ['D:\\Files\\https:\\report.md', 'file:///C:/report.md', 'javascript:alert(1)', 'https:\\server\\share', 'D:/http://notes.md']) {
    assert.equal(isWebPreviewPath(path), false, path);
  }
});

test('workspace file links keep their existing address and encoding', () => {
  assert.equal(fileAddress('s 1', 'D:\\Files\\a #1.md'), 'dsh-resource://file/session/s%201/D:/Files/a%20%231.md');
  assert.equal(requestFileAddress('s 1', 'D:\\Files\\a #1.md', true), fileAddress('s 1', 'D:\\Files\\a #1.md'));
  assert.equal(requestFileAddress('s 1', 'D:\\Files\\a #1.md', false), null);
  assert.equal(requestFileAddress('', 'D:\\Files\\a #1.md', true), null);
});

test('waiting covers a direct timed question and nested PTC questions', () => {
  const path = 'D:/one.md';
  const base = () => {
    const chat = chatOf(human('request', 1, 1, path), tool('root', 2, 'call-root'));
    chat.timeline.turns.get(1).status = 'open';
    delete chat.timeline.turns.get(1).end;
    return chat;
  };
  const chat = base();
  const current = latestFileInput(chat, activityPath(path));
  const direct = fileActivity(chat, path, current, null, [], { kind: 'question', callId: 'call-root' });
  assert.equal(direct.state, 'waiting');
  assert.equal(direct.question, 'call-root');

  for (const callId of ['call-root:ptc:0', 'call-root:ptc:12:ptc:3']) {
    const result = fileActivity(chat, path, current, null, [], { kind: 'question', callId });
    assert.equal(result.state, 'waiting');
    assert.equal(result.question, callId);
  }
  const unrelated = fileActivity(chat, path, current, null, [], { kind: 'question', callId: 'other-root:ptc:0' });
  assert.equal(unrelated.state, 'running');
  assert.equal(unrelated.question, undefined);
  for (const callId of ['call-root', 'call-root:ptc:4']) {
    const approval = fileActivity(chat, path, current, null, [], { kind: 'approval', callId });
    assert.equal(approval.state, 'waiting');
    assert.equal(approval.question, undefined);
  }
});

test('a legacy blocking question reports waiting without offering an unavailable reveal key', () => {
  const path = 'D:/one.md';
  const open = chatOf(human('request', 1, 1, path));
  open.timeline.turns.get(1).status = 'open';
  delete open.timeline.turns.get(1).end;
  const result = activityFor(open, path);
  const current = latestFileInput(open, activityPath(path));
  const legacy = fileActivity(open, path, current, null, [], { kind: 'question' });
  assert.equal(legacy.state, 'waiting');
  assert.equal(legacy.question, undefined);
  assert.equal(result.state, 'running');

  const closed = chatOf(human('request', 1, 1, path));
  const done = fileActivity(closed, path, latestFileInput(closed, activityPath(path)), null, [], { kind: 'question' });
  assert.equal(done.state, 'done');
  assert.equal(done.question, undefined);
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
