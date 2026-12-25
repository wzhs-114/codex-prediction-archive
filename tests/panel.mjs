// Standalone offline Chromium test. No desktop resources, CDP endpoint or theme required.
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:850,height:740}});
  page.setDefaultTimeout(4000);
  await page.route('**/*',route=>route.request().url()==='https://fixture.invalid/'
    ?route.fulfill({contentType:'text/html',body:`<!DOCTYPE html><meta charset=utf-8>
    <style>body{margin:0;height:1300px}#editor{position:fixed;bottom:12px;left:10%;width:80%;
    height:90px;overflow:auto;border:1px solid;box-sizing:border-box}</style>
    <div id="editor" contenteditable="true"></div>`})
    :route.abort());
  await page.goto('https://fixture.invalid/');
  const source=readFileSync(new URL('../prediction-panel.mjs',import.meta.url),'utf8');
  await page.addScriptTag({type:'module',content:source+'\nwindow.mountPanel=mountPanel;'});
  await page.waitForFunction(()=>window.mountPanel);
  const text='  <img src=x>\r\n'+('第一行\n第二行\n'.repeat(15))+'  ';
  await page.evaluate(text=>{
    window.copies=[];
    const opts={anchor:document.querySelector('#editor'),copy:async s=>{
      if(window.failCopy)throw Error();
      copies.push(s);
    }};
    window.panel=mountPanel(opts);
    window.runTurn=(running,value=text,turnId='second')=>{
      panel.transition({...opts,running,turnId,previous:running?{text:value}:null});
      panel.update({text:value});
    };
    panel.update({text});
    window.scrollTo(0,80);
  },text);
  const ed=page.locator('#editor'),act=id=>page.locator('[data-action="'+id+'"]');
  const toggle=act('toggle'),body=page.locator('[data-content]'),surface=page.locator('.surface');
  const snapshot=()=>ed.evaluate(e=>({draft:e.innerText,focused:document.activeElement===e,
    start:getSelection().anchorOffset,end:getSelection().focusOffset,scroll:e.scrollTop,y:scrollY}));
  await ed.click();
  await page.keyboard.insertText('我的草稿');
  await page.keyboard.press('Shift+ArrowLeft');
  const initial=await snapshot();
  for(const timing of ['always','smart','hidden'])for(const layout of ['minimal','standard','wide']){
    await toggle.click();await act('settings').click();
    await act('timing-'+timing).click();await act('layout-'+layout).click();
    await act('back').click();
    assert.equal(await body.textContent(),text);
    assert.equal(await body.locator('img').count(),0);
    await body.evaluate(e=>{e.scrollTop=57});
    await act('settings').click();await act('back').click();
    assert.equal(await body.evaluate(e=>e.scrollTop),57);
    if(layout==='wide'){
      const sheet=await page.locator('.sheet').boundingBox(),box=await ed.boundingBox();
      assert.ok(Math.abs(sheet.x-box.x)<1&&Math.abs(sheet.width-box.width)<1&&sheet.y<box.y);
      await act('expand').click();
      assert.ok((await page.locator('.sheet').boundingBox()).height>sheet.height);
    }
    await toggle.click();
    for(const running of [false,true]){
      await page.evaluate(v=>runTurn(v),running);
      await page.mouse.move(1,1);
      const hide=timing==='hidden'||(timing==='smart'&&running);
      assert.equal(await surface.evaluate(e=>getComputedStyle(e).opacity),hide?'0':'1');
      await toggle.hover();
      assert.equal(await surface.evaluate(e=>getComputedStyle(e).opacity),'1');
      await toggle.click();
      await page.mouse.move(1,1);
      assert.equal(await surface.evaluate(e=>getComputedStyle(e).opacity),'1');
      assert.equal(await act('current').innerText(),running?'上轮':'本轮');
      await toggle.click();
    }
    assert.deepEqual(await snapshot(),initial);
  }
  await toggle.click();
  await page.evaluate(()=>runTurn(false,'new'));
  const box=await body.boundingBox();
  await page.mouse.move(box.x+18,box.y+17);
  await page.mouse.down();
  await page.mouse.move(box.x+85,box.y+17,{steps:10});
  await page.evaluate(()=>runTurn(true,'new','third'));
  await page.mouse.up();
  assert.equal(await body.textContent(),text);
  assert.equal(await toggle.getAttribute('aria-label'),'较早预测');
  assert.equal(await page.evaluate(()=>copies.length),0);
  await body.click({position:{x:35,y:39},clickCount:1});
  assert.deepEqual(await page.evaluate(()=>copies),[text]);
  const before=await act('copy').boundingBox();
  await page.evaluate(()=>window.failCopy=true);
  await act('copy').click();
  await act('copy').getByText('复制失败').waitFor();
  assert.deepEqual(await act('copy').boundingBox(),before);
  assert.deepEqual(await snapshot(),initial);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.insertText('新');
  await toggle.click();await toggle.click();
  await page.keyboard.press('Control+z');
  assert.equal((await snapshot()).draft,initial.draft);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition',{text:'shuru',selectionStart:5,selectionEnd:5});
  const composing=await snapshot();
  await toggle.click();await toggle.click();
  assert.deepEqual(await snapshot(),composing);
  await cdp.send('Input.insertText',{text:'输入'});
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:320,height:580});
  await page.waitForFunction(()=>panel.host.getBoundingClientRect().right<=innerWidth);
  await toggle.click();await page.mouse.move(1,1);
  await toggle.focus();
  assert.equal(await surface.evaluate(e=>getComputedStyle(e).opacity),'1');
  await page.keyboard.press('Enter');
  await body.waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await page.evaluate(()=>panel.destroy());
  assert.equal(await toggle.count(),0);
  console.log('Standalone panel UI passed');
}finally{await browser.close()}
