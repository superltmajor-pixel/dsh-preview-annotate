import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');
let plugin;
vm.runInNewContext(source, {
  window: { __ModuleLoader__: { load: entry => { plugin = entry.factory(() => ({})); } } },
});
let rule;
plugin.apply({
  effect(callback) { if (callback.name !== 'installStyle') callback(); },
  uiConversation: { userText: { register(definition) { rule = definition; } } },
  locale: { register() {} },
  slots: { inject() {} },
});

const id = 'a0b1c2d3e4f5061728394a5b6c7d8e9f';
const metadata = [
  `请求修改 [${id}]`,
  '文件：D:\\工作目录\\方案 #1.pdf',
  '预览选区：左 165px，上 149px，宽 682px，高 74px（预览 1017 × 706px）',
  '页面定位：第 1 页（距页面左 15.5%，上 12.2%，宽 69%，高 6.6%）',
  '选中元素：canvas（PDF 第 1 页）',
  '修改要求：改下线条颜色',
];
const close = `请求修改结束 [${id}]`;

test('quoted blank lines and line-end whitespace preserve the note and adjacent text', () => {
  const block = [...metadata.map(line => '> ' + line), '>', '>   保留缩进', '> ' + close + ' \t'].join('\r\n');
  const text = `普通前文\r\n\r\n${block}\r\n\r\n普通后文`;
  const node = rule.match(text, 0);
  assert.ok(node, 'quoted request should produce a card');
  assert.equal(text.slice(node.start, node.end), block);
  assert.equal(node.data.note, '改下线条颜色\n\n  保留缩进');
  assert.equal(node.data.path, 'D:\\工作目录\\方案 #1.pdf');
  assert.equal(node.data.thumbnailId, id);
});

test('the installed native quote format and earlier plaintext frames still match', () => {
  const lines = [...metadata, '', '保留布局', close];
  for (const text of [lines.join('\r\n'), lines.map(line => '> ' + line).join('\n')]) {
    const node = rule.match(text, 0);
    assert.equal(node?.data.note, '改下线条颜色\n\n保留布局');
    assert.equal(node.end, text.length);
  }
});

test('an interrupted quoted frame does not swallow ordinary or subsequent request text', () => {
  const lines = metadata.map(line => '> ' + line);
  const damaged = [...lines, '普通文字', '> ' + close].join('\n');
  assert.equal(rule.match(damaged, 0), undefined);
  const following = [...lines, '> ' + close].join('\n');
  const text = damaged + '\n\n' + following;
  const node = rule.match(text, 0);
  assert.equal(node?.start, damaged.length + 2);
  assert.equal(node.end, text.length);
});
