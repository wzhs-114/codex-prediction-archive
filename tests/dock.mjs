// Offline, synthetic geometry. No desktop endpoint, live clipboard or account.
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {panelScript} from '../tools/panel-script.mjs';
import {workflows} from './workflows.mjs';
import {checkPanePosition} from './pane-position.mjs';
mkdirSync('.work',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,chromiumSandbox:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:580},colorScheme:'dark'});
  page.setDefaultTimeout(2500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <html lang="zh-CN"><meta charset="utf-8"><style>
    body{background:#151515;color:white;font:13px "Segoe UI",sans-serif}
    #box{position:fixed;bottom:20px;right:55px;width:1148px;background:#363635;
      border-radius:14px;height:98px;--color-background-composer-primary:#2c67c5;--color-text-composer-primary:white}
    #draft{outline:0;margin:12px;font:430 14px/20px "Segoe UI",sans-serif}
    #bar{display:flex;white-space:nowrap;align-items:center;position:absolute;inset:auto 8px 8px;height:28px}
    button{height:28px;min-width:28px;background:none;color:inherit;border:none;font:inherit}
    #fill{flex:1}#perm{color:orange}#meter{color:#ccc;font-size:12px}
    </style><div id="box" tabindex="-1" class="ComposerLayoutRoot-demo">
    <div data-composer-input><div contenteditable="true" id="draft">试试看能不能把这个图标放在底栏里</div></div>
    <div data-composer-footer-responsive id="bar"><button>＋</button>
    <button id="perm" data-composer-navigation-target="permissions">完全访问</button>
    <div id="fill"></div><span id="meter" hidden>Other toolbar control</span>
    <span role="img">◔ 50.8%</span><button data-composer-navigation-target="reasoning">GPT-6.3 Astra 极高</button><button>♩</button><button>↑</button>
    </div></div></html>`}));
  await page.goto('https://fixture.invalid/');
  await page.addScriptTag({type:'module',content:(await panelScript())+'\nwindow.mount=mountPanel;'});
  await page.waitForFunction(()=>window.mount);
  await checkPanePosition(page);
  const act=k=>page.locator('[data-action="'+k+'"]');
  const click=k=>act(k).click();
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  const bar=()=>page.evaluate(()=>[...document.querySelectorAll('#bar > *')].map(n=>{
    const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}));
  const mode=async expected=>{
    await settle();
    assert.equal(await page.locator('.surface').getAttribute('data-dock'),expected);
  };
  const shot=async name=>page.screenshot({path:'.work/dock-'+name+'.png',clip:{x:30,y:335,width:1230,height:240}});
  const before=await bar();
  await page.evaluate(()=>{
    const editor=document.getElementById('draft'),box=document.getElementById('box');
    editor.focus();getSelection().collapse(editor.firstChild,4);
    window.opts={editor,anchor:box,widthAnchor:box,turnId:'a',archive:async()=>({enabled:true,days:30,rows:[{id:1,text:'旧预测',received:Date.now()}]}),
      copy:async()=>{},insert:()=> 'success'};
    window.msg={text:'看看「输入」是不是一直在右手边）',sourceTurnId:'a'};
    localStorage.setItem('cpa.entry','inside');
    window.panel=mount(opts);
  });
  await mode('inside');
  assert.deepEqual(await bar(),before);
  const slot=await act('toggle').boundingBox();
  assert.equal(slot.x,before[1][0]+before[1][2]+3);
  await page.evaluate(()=>panel.update(msg,true));
  await act('insert').waitFor();
  const pos=await act('insert').boundingBox();
  const sheet=page.locator('.sheet');
  const bounds=await sheet.boundingBox();
  assert.ok(bounds.height<=40&&bounds.x+bounds.width===1225&&bounds.y+bounds.height===462);
  const corners=()=>page.evaluate(()=>{
    const css=getComputedStyle(document.getElementById('box'));
    return [css.borderTopLeftRadius,css.borderTopRightRadius,css.borderBottomRightRadius];
  });
  const aligned=async()=>{
    const editor=await page.locator('#draft').boundingBox(),box=await page.locator('#box').boundingBox();
    const reader=await sheet.boundingBox(),text=await page.locator('[data-content]').boundingBox();
    assert.equal(reader.x,box.x);assert.equal(reader.width,box.width);
    assert.equal(reader.y+reader.height,box.y);assert.equal(text.x,editor.x);
    assert.deepEqual(await act('insert').boundingBox(),pos);
    assert.ok(reader.height<=40);
  };
  await aligned();
  assert.deepEqual(await corners(),['0px','0px','14px']);
  await shot('full-width');
  await click('settings');
  assert.equal(await act('width-wide').getAttribute('aria-pressed'),'true');
  assert.ok((await sheet.boundingBox()).width<bounds.width);
  await sheet.screenshot({path:'.work/width-settings.png'});
  await click('width-fit');await click('back');
  const fit=await sheet.boundingBox();
  assert.ok(fit.width<bounds.width/2);
  assert.deepEqual(await act('insert').boundingBox(),pos);
  assert.deepEqual(await corners(),['14px','0px','14px']);
  await shot('fit-width');
  await page.evaluate(()=>{panel.destroy();window.panel=mount(opts);panel.update(msg,true)});
  assert.deepEqual(await sheet.boundingBox(),fit);
  await click('settings');await click('width-wide');await click('back');
  await aligned();
  await click('history');await act('record').waitFor();
  assert.ok((await sheet.boundingBox()).width<bounds.width);
  await click('record');await aligned();
  await click('back');await click('current');
  await page.evaluate(()=>{panel.destroy();window.panel=mount(opts);panel.update(msg,true)});
  await aligned();
  assert.equal(await page.evaluate(()=>localStorage.getItem('cpa.width')),'wide');
  assert.deepEqual(await bar(),before);
  console.log('PASS independent full/fit width, aligned short text, stable insert, history detail, compact settings/list and remount');
  await shot('auto');
  // Official-style fixed portal at z-50, spanning the insert button.
  await page.evaluate(({x,y})=>{
    const slider=document.createElement('input');
    slider.type='range';slider.id='effort';slider.value='10';
    slider.style.cssText='position:fixed;z-index:50;width:230px;height:38px;margin:0;left:'+(x-160)+'px;top:'+(y-4)+'px';
    document.body.append(slider);
  },pos);
  const slider=page.locator('#effort');
  const range=await slider.boundingBox();
  await page.mouse.move(range.x+27,range.y+19);await page.mouse.down();
  await page.mouse.move(pos.x+32,pos.y+14,{steps:8});await page.mouse.up();
  assert.ok(Number(await slider.inputValue())>75);
  assert.equal(await act('insert').innerText(),'输入');
  await slider.evaluate(el=>el.remove());
  assert.deepEqual(await act('insert').boundingBox(),pos);
  await act('insert').click({trial:true});
  await page.locator('#draft').focus();
  await page.evaluate(()=>getSelection().collapse(document.getElementById('draft').firstChild,4));
  await click('fold');await shot('inline');
  assert.deepEqual(await corners(),['14px','14px','14px']);
  await page.evaluate(()=>panel.update(msg));
  assert.ok(!await sheet.isVisible());
  await click('toggle');
  await click('settings');
  assert.ok(!await act('timing-smart').isVisible());
  assert.equal(await act('idle-bright').getAttribute('aria-pressed'),'true');
  await sheet.screenshot({path:'.work/inline-policy.png'});
  await click('entry-label');
  assert.ok(!await act('idle-hide').isVisible());
  assert.ok(await act('timing-smart').isVisible());
  await sheet.screenshot({path:'.work/dock-auto-settings.png'});
  await click('opening-manual');
  assert.equal(await act('timing-smart').getAttribute('aria-pressed'),'true');
  await sheet.screenshot({path:'.work/dock-manual-settings.png'});
  for(const k of ['label','icon','inside']){
    await click('entry-'+k);await click('back');await click('fold');
    await mode(k);
    assert.deepEqual(await bar(),before);
    await click('toggle');await aligned();
    assert.deepEqual(await act('insert').boundingBox(),pos);
    await click('settings');
  }
  const opacity=()=>act('toggle').evaluate(n=>getComputedStyle(n).opacity);
  for(const entry of ['label','icon']){
    for(const timing of ['always','smart','hidden']){
      await click('entry-'+entry);await click('timing-'+timing);await click('back');await click('fold');
      for(const running of [true,false]){
        await page.mouse.move(10,15);
        await page.evaluate(running=>{
          panel.transition({...opts,running,previous:running?msg:null});panel.update(msg);
        },running);
        await settle();
        const hidden=timing==='hidden'||timing==='smart'&&running;
        assert.equal(await opacity(),hidden?'0':'1');
        if(hidden)assert.deepEqual(await corners(),['14px','14px','14px']);
        const slot=await act('toggle').boundingBox();
        await page.mouse.move(slot.x-60,slot.y+12);
        assert.equal(await opacity(),hidden?'0':'1');
        await act('toggle').hover();await settle();assert.equal(await opacity(),'1');
        await click('toggle');await page.mouse.move(2,2);await settle();
        assert.ok(await sheet.isVisible());
        assert.deepEqual(await act('insert').boundingBox(),pos);
        await click('fold');
      }
      await click('toggle');await click('settings');
    }
  }
  await click('entry-label');await click('opening-auto');
  assert.ok(await act('timing-smart').isVisible());
  const step=(running,id,source)=>page.evaluate(({running,id,source})=>{
    const data={...msg,sourceTurnId:source};
    panel.transition({...opts,turnId:id,running,previous:running?data:null});
    panel.update(data,!running);
  },{running,id,source});
  const away=()=>page.mouse.move(5,5);
  const waitForHover=async()=>{await act('toggle').hover();await page.waitForTimeout(195)};
  for(const entry of ['icon','label']){
    for(const timing of ['always','smart','hidden']){
      const id=entry+'-'+timing;
      await click('entry-'+entry);await click('timing-'+timing);await click('back');await click('fold');
      await away();
      await step(false,id,id);await settle();
      // Automatic delivery is independent of the collapsed trigger.
      assert.equal(await sheet.isVisible(),true,id+' fresh prediction with mouse away');
      assert.deepEqual(await act('insert').boundingBox(),pos);
      await click('fold');await away();
      assert.equal(await opacity(),timing==='hidden'?'0':'1');
      await waitForHover();await page.waitForTimeout(300);
      assert.equal(await opacity(),'1');
      assert.ok(!await sheet.isVisible(),id+' hover must not open');
      await away();await settle();
      assert.equal(await opacity(),timing==='hidden'?'0':'1');
      await waitForHover();await click('toggle');await away();
      assert.ok(await sheet.isVisible(),id+' click opens');
      assert.equal(await act('insert').innerText(),'输入');
      await click('fold');await away();
      await step(false,id+'-auto',id+'-auto');
      assert.ok(await sheet.isVisible());
      await step(true,id+'-run',id);await settle();
      assert.equal(await sheet.isVisible(),false,id+' run');
      assert.equal(await opacity(),timing==='always'?'1':'0',id+' idle trigger');
      if(timing!=='always'){
        const rect=await act('toggle').boundingBox();
        await page.mouse.move(rect.x-60,rect.y+14);await page.waitForTimeout(160);
        assert.equal(await sheet.isVisible(),false);
        await waitForHover();
        assert.equal(await opacity(),'1');
        assert.ok(!await sheet.isVisible(),id+' running hover reveals button only');
        await click('toggle');
      }else await click('toggle');
      await away();
      // Completing the turn must not dismiss a deliberately opened prior prediction.
      await step(false,id+'-run',id+'-run');
      assert.ok(await sheet.isVisible(),id+' preserve');
      assert.equal(await act('toggle').getAttribute('aria-label'),'上轮预测');
      await click('current');await click('fold');await away();
      await page.evaluate(()=>panel.update(msg));
      assert.ok(!await sheet.isVisible(),id+' same prediction stays closed');
      await click('toggle');await click('settings');
    }
  }
  console.log('PASS six external automatic combinations, direct arrival, hover reveals trigger only, click opens, manual reading and dismissal');
  const dotted=()=>act('toggle').evaluate(b=>getComputedStyle(b,'::after').content!=='none');
  await click('timing-hidden');await click('entry-inside');
  for(const opening of ['auto','manual'])for(const idle of ['bright','dim','hide']){
    const id=opening+'-'+idle;
    await click('opening-'+opening);await click('idle-'+idle);await click('back');await click('fold');
    await away();
    await step(true,id,'previous-turn');await settle();
    const expected=idle==='dim'?'0.45':idle==='hide'?'0':'1';
    assert.equal(await opacity(),expected,id+' prior turn');
    assert.equal(await dotted(),false,id+' previous text is not a new prediction');
    await waitForHover();assert.ok(!await sheet.isVisible());
    await away();
    await page.evaluate(id=>panel.transition({...opts,turnId:id,running:false}),id);
    await settle();assert.equal(await opacity(),expected,id+' empty');
    assert.equal(await dotted(),false);
    await page.evaluate(id=>panel.update({...msg,sourceTurnId:id},true),id);
    await settle();
    assert.equal(await sheet.isVisible(),opening==='auto',id+' delivery');
    assert.equal(await opacity(),'1',id+' ready');
    assert.equal(await dotted(),true,id+' ready dot');
    if(opening==='auto')await click('fold');
    await away();assert.equal(await opacity(),'1');assert.equal(await dotted(),true);
    await waitForHover();assert.ok(!await sheet.isVisible(),id+' hover after dismiss');
    await click('toggle');await click('settings');
    assert.ok(!await act('timing-hidden').isVisible());
    assert.deepEqual(await bar(),before);
  }
  await click('entry-label');assert.equal(await act('timing-hidden').getAttribute('aria-pressed'),'true');
  await click('entry-inside');assert.equal(await act('idle-hide').getAttribute('aria-pressed'),'true');
  await click('idle-bright');await click('entry-icon');
  console.log('PASS six inline policies: automatic and manual, empty/previous/ready, dot, outer timing independent');
  await click('opening-manual');await click('timing-smart');await click('entry-inside');
  assert.equal(await page.evaluate(()=>localStorage.getItem('cpa.timing')),'smart');
  console.log('PASS two external entries x three manual visibility settings x running/idle, hover, pin, no hidden seam');
  await click('back');await click('fold');
  await page.evaluate(()=>{panel.transition({...opts,turnId:'b'});panel.update({text:msg.text.repeat(24),sourceTurnId:'b'})});
  assert.ok(!await sheet.isVisible());
  await click('toggle');await act('expand').waitFor();
  const long=await act('insert').boundingBox();
  assert.equal(long.x,pos.x);assert.equal(long.y,pos.y);
  assert.deepEqual(await corners(),['0px','0px','14px']);
  await click('expand');await click('fold');
  await page.evaluate(()=>document.getElementById('box').style.width='736px');
  await mode('inside');
  await page.evaluate(()=>document.getElementById('meter').hidden=false);
  await mode('inside');
  const crowded=await bar();
  await shot('compact');
  // Use up the free gap without resizing the host's own controls.
  await page.evaluate(()=>{
    const meter=document.getElementById('meter');
    const room=meter.getBoundingClientRect().right-document.getElementById('perm').getBoundingClientRect().right;
    meter.style.width=(room-12)+'px';
  });
  await mode('icon');await shot('fallback');
  assert.deepEqual(await corners(),['14px','0px','14px']);
  const full=await bar();
  assert.equal(full[1][0],crowded[1][0]);
  assert.deepEqual(full.slice(-4),crowded.slice(-4));
  await page.evaluate(()=>document.getElementById('meter').style.width='');
  await mode('inside');
  await page.evaluate(()=>document.getElementById('meter').hidden=true);
  await mode('inside');
  await page.evaluate(()=>{panel.destroy();window.panel=mount(opts);panel.update(msg)});
  assert.ok(!await sheet.isVisible());
  await click('toggle');await click('settings');await click('opening-auto');await click('back');
  await page.evaluate(()=>panel.transition({...opts,turnId:'b',running:true,previous:msg}));
  // The user opened this reader before changing the expansion preference.
  assert.ok(await sheet.isVisible());await click('fold');
  await away();assert.equal(await opacity(),'1');assert.equal(await dotted(),false);
  await page.evaluate(()=>{panel.transition({...opts,turnId:'b',running:false});panel.update({text:'新内容',sourceTurnId:'b'},true)});
  await act('insert').waitFor();
  assert.deepEqual(await page.evaluate(()=>[document.activeElement.id,getSelection().anchorOffset]),['draft',4]);
  await page.evaluate(()=>{document.getElementById('box').style.width='320px'});
  await settle();
  assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click('settings');await click('language-en');
  assert.equal(await act('width-fit').innerText(),'Fit content');
  assert.equal(await act('width-wide').innerText(),'Full width');
  assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click('back');
  await page.evaluate(()=>panel.update({text:'The toolbar should keep all its controls. '.repeat(15)}));
  await act('expand').waitFor();
  assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('narrow');
  await click('fold');
  await page.evaluate(()=>panel.destroy());
  assert.deepEqual(await corners(),['14px','14px','14px']);
  await page.evaluate(()=>{
    localStorage.clear();
    localStorage.setItem('cpa.layout','minimal');
    localStorage.setItem('cpa.timing','hidden');
    window.panel=mount(opts);panel.update(msg,true);
  });
  await mode('icon');
  assert.ok(!await sheet.isVisible());
  await click('toggle');await click('settings');
  for(const key of ['opening-manual','width-fit','timing-hidden','delivery-draft'])
    assert.equal(await act(key).getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>{panel.destroy();localStorage.clear();window.panel=mount(opts)});
  await mode('label');
  await click('toggle');await click('settings');
  for(const key of ['opening-auto','width-wide','timing-smart','delivery-draft'])
    assert.equal(await act(key).getAttribute('aria-pressed'),'true');
  await click('delivery-only');await click('back');
  await page.evaluate(()=>{
    window.actions=[];
    const store=async(action,value)=>({
      enabled:true,days:30,available:true,startup:action==='startup'&&value,tray:false
    });
    panel.destroy();
    window.panel=mount({...opts,archive:store,insert:(text,kind,verify,only)=>{
      actions.push([text,kind,verify?.(),only]);return only?'submitted':'success';
    }});
    panel.update(msg,true);
  });
  assert.equal(await act('insert').innerText(),'只发预测');
  await act('insert').evaluate(b=>b.click());
  assert.deepEqual(await page.evaluate(()=>actions),[]);
  await act('insert').dblclick();
  assert.equal(await act('insert').innerText(),'已提交');
  const invoked=await page.evaluate(()=>actions);
  assert.equal(invoked.length,1);
  assert.deepEqual(invoked[0].slice(2),[true,true]);
  await click('settings');
  await act('startup').getByText('已关闭 · 开启').waitFor();
  await click('startup');
  await act('startup').getByText('已开启 · 关闭').waitFor();
  assert.equal(await act('delivery-only').getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>panel.destroy());
  await workflows(page,act,click,settle);
  assert.deepEqual(errors,[]);
  console.log('PASS dock modes, native budget, real flex geometry, crowd/restore, anchored actions, long/short, manual/auto and draft');
}finally{await browser.close()}
