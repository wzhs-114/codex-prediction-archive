import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlacement, reducePanel, preferences, resolveLanguage } from './prediction-panel.mjs';

test('auto respects the Codex document language and otherwise defaults to English',()=>{
  for(const tag of [undefined,'','fr','en-US','zhx','ja-JP'])assert.equal(resolveLanguage('auto',tag),'en');
  for(const tag of ['zh','zh-CN','zh-Hans','zh-TW','ZH_hant_HK'])assert.equal(resolveLanguage('auto',tag),'zh');
  assert.equal(resolveLanguage('en','zh-CN'),'en');
  assert.equal(resolveLanguage('zh','en-US'),'zh');
});

test('invalid or blocked preference storage preserves the automatic language default',()=>{
  for(const storage of [undefined,{getItem:()=> 'bad'},{getItem:()=>{throw Error()}}]){
    assert.deepEqual(preferences(storage),{timing:'always',layout:'standard',language:'auto'});
  }
});

const desktop = { width: 1280, height: 800 };
const composer = { top: 620, bottom: 780, right: 920 };

test('the control and panel align to the upper right with a gap above the editor', () => {
  const { visible, toggle, panel, down } = getPlacement(composer, desktop);
  assert.equal(visible, true);
  assert.equal(down, false);
  assert.equal(toggle.x + toggle.width, composer.right);
  assert.equal(panel.x + panel.width, composer.right);
  assert.ok(toggle.y + toggle.height < composer.top);
  assert.ok(panel.y + panel.height < toggle.y);
  assert.ok(panel.width > toggle.width);
});

test('a left or centered status cannot move even a concealed 76px button',()=>{
  const place=rects=>getPlacement(composer,desktop,'minimal',false,'current','zh',rects);
  const normal=place([]);
  assert.equal(normal.toggle.y+normal.toggle.height,composer.top-8);
  const touch={top:578,bottom:612,left:620,right:normal.toggle.x};
  assert.deepEqual(place([touch]),normal);
  assert.deepEqual(place([{...touch,left:849,right:912,top:460,bottom:494}]),normal);
  assert.equal(place([{...touch,right:normal.toggle.x+1}]).toggle.y,536);
});

test('stacked notices are cleared from the bottom up in either DOM order',()=>{
  const upper={top:534,bottom:572,left:835,right:911};
  const lower={top:578,bottom:612,left:831,right:915};
  for(const obstacles of [[upper,lower],[lower,upper]]){
    const {toggle,panel}=getPlacement({...composer,left:330,width:590},desktop,'wide',false,'current','en',obstacles);
    assert.equal(toggle.y+toggle.height,upper.top-8);
    assert.equal(toggle.x+toggle.width,composer.right);
    assert.equal(panel.width,590);
    assert.equal(panel.y+panel.height,toggle.y-8);
  }
});

test('a composer growing upwards moves the control and shrinks only the panel', () => {
  const initial = getPlacement(composer, desktop);
  const resized = getPlacement({ ...composer, top: 180 }, desktop);
  assert.deepEqual(resized.toggle, { ...initial.toggle, y: initial.toggle.y - 440 });
  assert.equal(resized.panel.width, initial.panel.width);
  assert.ok(resized.panel.height < initial.panel.height);
  assert.ok(resized.panel.y >= 0);
  assert.ok(resized.panel.y + resized.panel.height < resized.toggle.y);
});

test('near the left edge the panel can shift independently of the control', () => {
  const { toggle, panel } = getPlacement({ ...composer, right: 220 }, desktop);
  assert.equal(toggle.x + toggle.width, 220);
  assert.ok(panel.x >= 0);
  assert.ok(panel.x + panel.width > 220);
});

test('a top-docked editor uses the space below, while a full-height editor stays unobstructed', () => {
  const editor = { ...composer, top: 24, bottom: 170 };
  const { toggle, panel, visible, down } = getPlacement(editor, desktop);
  assert.ok(visible && down);
  assert.ok(toggle.y > editor.bottom);
  assert.ok(panel.y > toggle.y + toggle.height);
  assert.equal(getPlacement({ ...editor, bottom: 790 }, desktop).visible, false);
});

test('clamping respects a panned visual viewport and keeps both boxes clear of the composer', () => {
  for (const width of [130, 260, 375, 960]) {
    const view = { width, height: 500, left: 80, top: 50 };
    for (const right of [0, 160, 400, 1400]) {
      for (const top of [20, 120, 225, 510, 625]) {
        const anchor = { right, top, bottom: top + 100 };
        const { toggle, panel, visible } = getPlacement(anchor, view);
        assert.ok(visible);
        for (const box of [toggle, panel]) {
          assert.ok(box.width > 0 && box.height > 0);
          assert.ok(box.x >= view.left && box.x + box.width <= view.left + width);
          assert.ok(box.y >= view.top && box.y + box.height <= view.top + view.height);
          assert.ok(box.y + box.height <= anchor.top || box.y >= anchor.bottom);
        }
      }
    }
  }
});

const reset = state => reducePanel(state, { type: 'reset' });
const toggle = state => reducePanel(state, { type: 'toggle' });
const update = (state, value) => reducePanel(state, { type: 'update', value });
const copy = state => reducePanel(state, { type: 'copy' });
const result = (state, request, ok) => reducePanel(state, { type: 'result', request, ok });

test('updates preserve disclosure state, and only reset discards and collapses together', () => {
  const initial = reset();
  assert.deepEqual(initial, { open: false, text: '', status: 'idle' });
  const ready = update(initial, { text: '下一句' });
  assert.equal(ready.open, false);
  assert.equal(copy(ready), ready);
  const open = toggle(ready);
  assert.equal(toggle(open).text, ready.text);
  const waiting = update(open, null);
  assert.equal(waiting.open, true);
  assert.equal(waiting.text, '');
  assert.equal(copy(waiting), waiting);
  assert.deepEqual(update(open, { text: '' }), waiting);
  assert.deepEqual(reset(open), initial);
});

test('copy preserves exact multiline text, ignores duplicate clicks and supports retry', () => {
  const text = '  <b>不是标签</b>\r\n\n\t第二行 👋  \n';
  const pending = copy(update(toggle(reset()), { text }));
  assert.equal(pending.text, text);
  assert.equal(pending.status, 'busy');
  assert.equal(copy(pending), pending);
  assert.equal(update(pending, { text }), pending);
  const failed = result(pending, pending, false);
  assert.equal(failed.status, 'error');
  const retry = copy(failed);
  assert.equal(retry.text, text);
  const success = result(retry, retry, true);
  assert.equal(success.status, 'success');
  assert.deepEqual(reducePanel(success, { type: 'clear' }), { open: true, text, status: 'idle' });
});

test('a stale clipboard result cannot change a new suggestion, a reopened panel or a new scope', () => {
  const value = { text: '同样的文字' };
  const pending = copy(toggle(update(reset(), value)));
  const nextScope = copy(toggle(update(reset(pending), value)));
  assert.deepEqual(nextScope, pending);
  for (const current of [
    update(pending, null),
    update(pending, { text: '新内容' }),
    toggle(toggle(pending)),
    reset(pending),
    nextScope,
  ]) {
    assert.equal(result(current, pending, true), current);
    assert.equal(result(current, pending, false), current);
  }
  assert.equal(result(nextScope, nextScope, true).status, 'success');
});
