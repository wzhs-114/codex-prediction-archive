import {panelScript} from '../tools/panel-script.mjs';
// Standalone offline Chromium test. No desktop resources, CDP endpoint or theme required.
import {chromium} from 'playwright-core';
import {checkStatusRows} from './status-row.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:850,height:740},timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(4000);
  await page.route('**/*',route=>route.request().url()==='https://fixture.invalid/'
    ?route.fulfill({contentType:'text/html',body:`<!DOCTYPE html><html lang="zh-CN"><meta charset=utf-8>
    <style>body{margin:0;height:1300px}#editor{position:fixed;bottom:12px;left:10%;width:80%;
    height:90px;overflow:auto;border:1px solid;box-sizing:border-box}</style>
    <div id="editor" contenteditable="true"></div>`})
    :route.abort());
  await page.goto('https://fixture.invalid/');
  const source=await panelScript();
  await page.addScriptTag({type:'module',content:source+'\nwindow.mountPanel=mountPanel;'});
  await page.waitForFunction(()=>window.mountPanel);
  const text='  <img src=x>\r\n'+('第一行\n第二行\n'.repeat(15))+'  ';
  await page.evaluate(text=>{
    window.copies=[];window.inserts=[];
    const opts={anchor:document.querySelector('#editor'),
      insert:(value,kind)=>{inserts.push([value,kind]);return 'success'},copy:async (s,kind,range)=>{
      if(window.failCopy)throw Error();
      copies.push(range?s.slice(range.start,range.end):s);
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
  await toggle.click();
  const insert=act('insert');
  const button=await insert.boundingBox(),copyBox=await act('copy').boundingBox();
  const frame=await page.locator('.sheet').boundingBox();
  assert.equal(frame.x+frame.width-button.x-button.width,9);
  assert.equal(button.width,88);
  assert.ok(copyBox.x+copyBox.width<button.x);
  await insert.evaluate(b=>b.click()); // synthetic activation must never edit
  await insert.hover();await page.mouse.down();
  await page.evaluate(()=>panel.update({text:'different'}));
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>inserts),[]);
  await page.evaluate(s=>panel.update({text:s}),text);
  await insert.dblclick();
  assert.deepEqual(await page.evaluate(()=>inserts),[[text,'current']]);
  assert.deepEqual(await insert.boundingBox(),button);
  assert.equal(await insert.innerText(),'已输入');
  assert.deepEqual(await page.evaluate(()=>copies),[]);
  await toggle.click();
  await toggle.click();
  const sampleText='开头这几字换行\n第二行结尾';
  await page.evaluate(s=>panel.update({text:s}),sampleText);
  const point=idx=>body.evaluate((el,i)=>{
    const r=document.createRange();r.setStart(el.firstChild,i);r.setEnd(el.firstChild,i+1);
    const b=r.getBoundingClientRect();return [b.left+1,b.top+b.height/2];
  },idx);
  const dragText=async(a,b)=>{
    const start=await point(a),end=await point(b);
    await page.mouse.move(...start);await page.mouse.down();
    await page.mouse.move(...end,{steps:10});await page.mouse.up();
  };
  await dragText(2,11);
  assert.equal(await act('copy').innerText(),'复制选中');
  if(process.env.CPA_SELECTION_SHOT)await page.locator('.sheet').screenshot({path:process.env.CPA_SELECTION_SHOT});
  assert.deepEqual(await page.evaluate(()=>copies),[]);
  await page.keyboard.press('Control+c');
  assert.deepEqual(await page.evaluate(()=>copies),[sampleText.slice(2,11)]);
  await dragText(6,2);await act('copy').click();
  assert.deepEqual(await page.evaluate(()=>copies),[sampleText.slice(2,11),sampleText.slice(2,6)]);
  await body.click();
  assert.equal(await act('copy').innerText(),'复制');
  assert.deepEqual(await snapshot(),initial);
  await dragText(2,5);
  await page.mouse.click(3,3);
  assert.equal(await page.evaluate(()=>CSS.highlights.has('cpa-selection')),false);
  await ed.focus();await page.keyboard.press('End');await page.keyboard.press('Shift+ArrowLeft');
  await page.evaluate(s=>{copies.length=0;panel.update({text:s})},text);
  const longBox=await body.boundingBox();
  await page.mouse.move(...await point(3));
  await page.mouse.down();
  await page.mouse.move(longBox.x+54,longBox.y+longBox.height+12,{steps:6});
  await page.waitForFunction(()=>panel.host.shadowRoot.querySelector('[data-content]').scrollTop>20);
  await page.mouse.up();
  await page.keyboard.press('Control+c');
  assert.ok(await page.evaluate(s=>copies.length===1&&copies[0].length>20&&s.slice(3).startsWith(copies[0]),text));
  await page.evaluate(()=>{copies.length=0});
  await toggle.click();
  assert.equal(await page.evaluate(()=>CSS.highlights.has('cpa-selection')),false);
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
      await act('settings').click();
      assert.ok((await page.locator('.sheet').boundingBox()).height<=360);
      await act('back').click();
      assert.ok((await page.locator('.sheet').boundingBox()).height>sheet.height);
      await toggle.click();await toggle.click();
      assert.equal((await page.locator('.sheet').boundingBox()).height,sheet.height);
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
  assert.deepEqual(await page.evaluate(()=>copies),[]);
  await act('copy').click();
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
  await checkWidePanel(page,act);
  await checkLanguageAndTheme(page,act);
  await checkStatusRows(page,act);
  console.log('Standalone panel UI passed');
}finally{await browser.close()}

async function checkWidePanel(page,act){
  await page.setViewportSize({width:1542,height:1032});
  await page.mouse.move(0,0);
  await page.evaluate(()=>{
    localStorage.setItem('cpa.layout','wide');
    localStorage.setItem('cpa.timing','smart');
    const anchor=document.querySelector('#editor');
    anchor.style.cssText='top:918px;left:171px;width:1148px;height:98px';
    const probe=document.createElement('button');
    probe.style.cssText='position:fixed;top:880px;left:700px;width:100px;height:30px';
    probe.onclick=()=>{window.underneath=true};
    document.body.append(probe);
    window.panel=mountPanel({anchor,widthAnchor:anchor,running:true,copy:async()=>{},
      archive:async op=>op==='list'?{rows:Array.from({length:10},(_,i)=>({text:'record '+i,received:1}))}
        :{enabled:true,days:30}});
    panel.update({text:'上一轮建议'});
  });
  const toggle=act('toggle'),sheet=page.locator('.sheet');
  const opacity=()=>page.locator('.surface').evaluate(s=>getComputedStyle(s).opacity);
  const start=await toggle.boundingBox();
  const insets=await toggle.evaluate(t=>{
    const b=t.getBoundingClientRect();
    return [t.querySelector('.icon-mark').getBoundingClientRect().left-b.left,
      b.right-t.querySelector('.icon-arrow').getBoundingClientRect().right];
  });
  console.log('wide running button',start,'icon insets',insets);
  assert.ok(insets.every(px=>px>=6),'running label clips the icons');
  assert.equal(start.x+start.width,1319);
  assert.equal(await opacity(),'0');
  // Traversing the conversation or the gap must never trigger a preview.
  for(const [x,y] of [[190,893],[745,893],[1149,893],[1280,915],[1280,871]]){
    await page.mouse.move(x,y);
    assert.equal(await opacity(),'0','only the button should reveal a hidden preview');
    assert.equal(await sheet.isVisible(),false);
  }
  for(const x of [1170,1280]){
    await page.mouse.move(x,893);
    await sheet.waitFor({state:'visible'});
    assert.equal(await page.locator('[data-content]').innerText(),'上一轮建议');
    await page.mouse.move(x,865,{steps:10});
    await page.waitForTimeout(340);
    assert.ok(await sheet.isVisible());
    await page.mouse.move(1,1);
    assert.ok(await sheet.isVisible());
    await sheet.waitFor({state:'hidden'});
  }
  await page.mouse.click(740,895);
  assert.equal(await page.evaluate(()=>window.underneath),true,'invisible strip must not steal clicks');
  await toggle.click();
  await page.mouse.move(1,1);
  await page.waitForTimeout(350);
  assert.ok(await sheet.isVisible(),'click keeps a hover preview open');
  await act('settings').click();
  const settings=await sheet.boundingBox();
  assert.ok(settings.height<=360 && settings.y>500);
  assert.equal(settings.width,1148);
  const back=await act('back').boundingBox();
  assert.ok(settings.y+settings.height-back.y-back.height<15);
  assert.deepEqual(await toggle.boundingBox(),start);
  await page.evaluate(()=>document.querySelector('#editor').style.cssText+=';top:788px;height:228px');
  await page.waitForFunction(()=>panel.host.getBoundingClientRect().top===746);
  const resized=await sheet.boundingBox();
  assert.equal(resized.height,settings.height);
  assert.equal(resized.y+resized.height,738);
  await act('history').click();
  await act('record').last().waitFor();
  assert.ok((await sheet.boundingBox()).height<=360);
  assert.ok(await page.locator('.records').evaluate(r=>r.scrollHeight>r.clientHeight));
  await act('record').last().click();
  assert.equal(await page.locator('[data-content]').innerText(),'record 9');
  await page.evaluate(()=>panel.destroy());
}

async function checkLanguageAndTheme(page,act){
  await page.clock.install({time:new Date('2026-01-01T16:05:00Z')});
  await page.emulateMedia({colorScheme:'light'});
  await page.evaluate(()=>{
    localStorage.clear();
    document.documentElement.lang='';
    document.documentElement.dataset.theme='dark';
    const anchor=document.querySelector('#editor');
    window.calls=0;
    window.startup=false;
    window.tray=false;
    window.create=()=>{
      window.panel=mountPanel({anchor,copy:async s=>window.lastCopy=s,
        insert:(value,kind)=>{inserts.push([value,kind]);return 'success'},
        archive:async action=>{
          if(action==='list'){
            window.calls++;
            return {rows:[
              {text:'原文 Draft',received:Date.UTC(2026,0,1,16,4,59,999)},
              {text:'Earlier',received:Date.UTC(2026,0,1,16,4,1)},
              {text:'Yesterday',received:Date.UTC(2026,0,1,15,59,59)},
              {text:'Last year',received:Date.UTC(2025,11,31,15,59,59)}
            ],more:true};
          }
          if(action==='settings')return {enabled:true,days:30,startup:window.startup,tray:window.tray,
            available:true,issue:null,...window.extraSettings};
          if(action==='days')return {enabled:true,days:7};
          if(action==='startup'){
            window.startup=!window.startup;
            return {startup:window.startup,issue:null};
          }
          if(action==='tray'){
            window.tray=!window.tray;
            if(window.slow)await new Promise(r=>window.finishTray=r);
            return {tray:window.tray,issue:null,...window.savedFlags};
          }
          return {enabled:true,days:30,startup:window.startup,tray:window.tray};
        }});
      panel.update({text:'原文 Draft'});
    };
    window.create();
  });
  const surface=page.locator('.surface'),sheet=page.locator('.sheet');
  const lang=()=>surface.getAttribute('lang');
  const bg=()=>sheet.evaluate(el=>getComputedStyle(el).backgroundColor);
  const setLang=l=>page.evaluate(l=>{document.documentElement.lang=l},l);
  const toggle=act('toggle');
  assert.equal(await lang(),'en');
  assert.ok(await toggle.evaluate(t=>{
    const b=t.getBoundingClientRect();
    return t.querySelector('.icon-mark').getBoundingClientRect().left>=b.left+6&&
      t.querySelector('.icon-arrow').getBoundingClientRect().right<=b.right-6;
  }));
  await toggle.click();
  assert.equal(await act('history').innerText(),'History');
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).colorScheme),'dark');
  const dark=await bg();
  await page.emulateMedia({colorScheme:'dark'});
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  assert.notEqual(await bg(),dark);
  await page.evaluate(()=>document.body.style.setProperty('--color-token-dropdown-background','#eceef0'));
  assert.equal(await bg(),'rgb(236, 238, 240)');
  await act('history').click();
  await act('record').first().waitFor();
  const labels=['00:04 · 原文 Draft','00:04 · Earlier','01.01 23:59 · Yesterday','2025.12.31 23:59 · Last year'];
  assert.deepEqual(await act('record').allTextContents(),labels);
  assert.equal(await act('record').first().getAttribute('title'),'2026.01.02 00:04:59');
  assert.equal(await act('record').nth(1).getAttribute('title'),'2026.01.02 00:04:01');
  await setLang('zh-Hans-CN');
  assert.equal(await act('older').textContent(),'更早记录');
  assert.deepEqual(await act('record').allTextContents(),labels);
  const bounds=await sheet.boundingBox();
  await page.clock.fastForward('24:00:00');
  assert.deepEqual(await act('record').allTextContents(),['01.02 00:04 · 原文 Draft','01.02 00:04 · Earlier',...labels.slice(2)]);
  assert.deepEqual(await sheet.boundingBox(),bounds);
  assert.equal(await page.evaluate(()=>window.calls),1);
  await act('record').nth(1).click();
  await act('copy').click();
  assert.equal(await page.evaluate(()=>lastCopy),'Earlier');
  await act('insert').click();
  assert.deepEqual(await page.evaluate(()=>inserts.at(-1)),['Earlier','history']);
  await act('back').click();
  await act('record').first().click();
  await act('settings').click();
  await act('startup').waitFor();
  assert.equal(await act('startup').innerText(),'已关闭 · 开启');
  await act('startup').click();
  await page.waitForFunction(()=>panel.host.shadowRoot.querySelector('[data-action="startup"]').textContent==='已开启 · 关闭');
  const settingsNote=page.locator('.settings .note');
  assert.ok((await settingsNote.innerText()).includes('已保存，下次登录 Windows 时生效'));
  await act('tray').waitFor();
  assert.equal(await act('tray').innerText(),'已关闭 · 开启');
  await page.evaluate(()=>window.slow=true);
  const beforeSave=await act('tray').boundingBox();
  if(process.env.CPA_PANEL_SHOTS)await sheet.screenshot({path:process.env.CPA_PANEL_SHOTS+'/before.png'});
  await act('tray').click();
  assert.equal(await act('tray').isDisabled(),true);
  assert.equal(await act('startup').innerText(),'已开启 · 关闭');
  assert.equal(await act('tray').innerText(),'已关闭 · 开启');
  assert.deepEqual(await act('tray').boundingBox(),beforeSave);
  if(process.env.CPA_PANEL_SHOTS)await sheet.screenshot({path:process.env.CPA_PANEL_SHOTS+'/saving.png'});
  await page.evaluate(()=>window.finishTray());
  await page.waitForFunction(()=>panel.host.shadowRoot.querySelector('[data-action="tray"]').textContent==='已开启 · 关闭');
  if(process.env.CPA_PANEL_SHOTS)await sheet.screenshot({path:process.env.CPA_PANEL_SHOTS+'/saved.png'});
  await act('days-7').click();
  assert.equal(await act('tray').innerText(),'已开启 · 关闭');
  await act('back').click();
  await page.evaluate(()=>window.extraSettings={conflict:true,trayDisabled:true,startup:false});
  await act('settings').click();
  assert.equal(await act('startup').innerText(),'已关闭 · 开启');
  assert.match(await settingsNote.innerText(),/Windows 已禁用预测托盘自启.*其他 Codex/);
  await act('back').click();
  await page.evaluate(()=>{window.slow=false;window.extraSettings={startupBlocked:true,tray:true,trayRepair:true}});
  await act('settings').click();
  assert.equal(await act('startup').isDisabled(),true);
  assert.equal(await act('tray').isDisabled(),false,'can turn off a broken installed shortcut');
  assert.match(await settingsNote.innerText(),/核对 Codex 快捷方式.*修复预测托盘/);
  await act('tray').click();
  assert.equal(await act('tray').isDisabled(),true,'cannot enable an incomplete installation');
  await act('back').click();
  await page.evaluate(()=>{window.extraSettings={startupRepair:true,startup:false,tray:false};window.savedFlags={trayDisabled:true}});
  await act('settings').click();
  assert.equal(await act('startup').innerText(),'需修复');
  assert.equal(await act('tray').isDisabled(),false);
  await act('tray').click();
  assert.match(await settingsNote.innerText(),/Windows 已禁用预测托盘自启/);
  assert.doesNotMatch(await settingsNote.innerText(),/下次登录 Windows 时生效/);
  await page.evaluate(()=>{delete window.savedFlags});
  await act('back').click();
  await page.evaluate(()=>window.extraSettings={available:false,issue:'startupUpgrade'});
  await act('settings').click();
  assert.equal(await act('tray').isDisabled(),true);
  assert.equal(await act('startup').isDisabled(),true);
  assert.match(await settingsNote.innerText(),/安装版本不同/);
  await page.evaluate(()=>window.extraSettings={});
  await act('language-en').click();
  assert.equal(await lang(),'en');
  assert.equal(await act('back').textContent(),'Back');
  await act('back').click();
  await act('copy').click();
  assert.equal(await page.evaluate(()=>lastCopy),'原文 Draft');
  assert.equal(await act('copy').innerText(),'Copied');
  assert.equal(await act('insert').innerText(),'Insert');
  await act('insert').focus();
  await page.keyboard.press('Enter');
  assert.equal(await act('insert').innerText(),'Inserted');
  assert.deepEqual(await page.evaluate(()=>inserts.at(-1)),['原文 Draft','history']);
  await page.evaluate(()=>{panel.destroy();window.create()});
  assert.equal(await lang(),'en');
  await toggle.click();await act('settings').click();
  await act('language-zh').click();
  await setLang('en-US');
  assert.equal(await lang(),'zh-CN');
  await act('language-auto').click();
  assert.equal(await lang(),'en');
  await setLang('zh-CN');
  assert.equal(await lang(),'zh-CN');
  await setLang('fr');
  assert.equal(await lang(),'en');
  await page.setViewportSize({width:320,height:630});
  await page.evaluate(()=>document.querySelector('#editor').style.cssText='left:20px;bottom:20px;width:280px;height:86px');
  await act('layout-wide').click();
  assert.ok(await page.locator('.settings').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await act('language-zh').click();await act('language-en').click();
  assert.equal(await lang(),'en');
  await page.evaluate(()=>panel.destroy());
}
