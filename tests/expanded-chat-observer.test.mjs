import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');

function constant(name) {
  const match = source.match(new RegExp(`const ${name} = '([^']*)';`));
  assert.ok(match, `Plugin constant: ${name}`);
  return match[1];
}

const EXPANDED_PANEL = constant('EXPANDED_PANEL');
const DOCK = constant('DOCK');
const from = source.indexOf('    const LAYOUT_MUTATION = [');
const to = source.indexOf('    const FOLDED =', from);
assert.ok(from >= 0 && to > from, 'ExpandedChat layout filter source');
const changesExpandedChatLayout = Function('EXPANDED_PANEL', 'DOCK',
  source.slice(from, to) + '\nreturn changesExpandedChatLayout;')(EXPANDED_PANEL, DOCK);

function element(selectors, children = []) {
  return {
    nodeType: 1,
    selectors,
    matches(selector) {
      return selector.split(',').some(part => selectors.includes(part.trim()));
    },
    querySelector(selector) {
      for (const child of children) {
        if (child.nodeType !== 1) continue;
        if (child.matches(selector) || child.querySelector(selector)) return child;
      }
      return null;
    },
  };
}

const text = { nodeType: 3 };
const paragraph = (...children) => element(['p'], children);
const inScroll = { closest: selector => selector === '[data-conversation-scroll]' };
const elsewhere = { closest: () => null };
const childList = (target, addedNodes = [], removedNodes = []) => ({
  type: 'childList', target, addedNodes, removedNodes,
});

test('ExpandedChat ignores streaming markdown and tool-output mutations in the transcript', () => {
  assert.equal(changesExpandedChatLayout([
    childList(inScroll, [text]),
  ]), false, 'streaming text token');
  assert.equal(changesExpandedChatLayout([
    childList(inScroll, [paragraph(text, element(['strong'], [text]))]),
  ]), false, 're-rendered markdown paragraph');
  assert.equal(changesExpandedChatLayout([
    childList(inScroll, [element(['div'], [element(['[data-step-process-content]'], [text])])]),
  ]), false, 'tool process block');
  assert.equal(changesExpandedChatLayout([
    childList(elsewhere, [text]),
  ]), false, 'unrelated UI text update');
});

test('ExpandedChat still reacts to composer seats and dock layout mounts', () => {
  const seat = element(['[data-composer-seat]']);
  assert.equal(changesExpandedChatLayout([childList(inScroll, [seat])]), true, 'seat inserted in scroll');
  assert.equal(changesExpandedChatLayout([childList(inScroll, [], [seat])]), true, 'seat removed from scroll');
  assert.equal(changesExpandedChatLayout([childList(inScroll, [element(['div'], [seat])])]), true, 'wrapper containing seat');

  const panel = element([EXPANDED_PANEL]);
  assert.equal(changesExpandedChatLayout([childList(elsewhere, [element(['div'], [panel])])]), true, 'panel mount');
  assert.equal(changesExpandedChatLayout([childList(elsewhere, [element(['[data-dockkit-strip]'])])]), true, 'dock strip mount');
  assert.equal(changesExpandedChatLayout([childList(elsewhere, [element(['[data-dockkit-tab]'])])]), true, 'native tab mount');
  assert.equal(changesExpandedChatLayout([childList(elsewhere, [element(['[data-ann-file-anchor]'])])]), true, 'file anchor mount');
  assert.equal(changesExpandedChatLayout([childList(elsewhere, [], [panel])]), true, 'panel removal');
  assert.equal(changesExpandedChatLayout([{ type: 'attributes', target: elsewhere, attributeName: 'aria-selected' }]), true, 'observed attribute change');
});
