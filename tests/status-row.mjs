import assert from 'node:assert/strict';

// Reproduce the desktop's 32px status row and the 34px pill overhanging
// its transparent grid. Only the layout and button are real, never the data.
export async function checkStatusRows(page,act){
  await page.setViewportSize({width:900,height:610});
  await page.mouse.move(0,0);
  await page.evaluate(()=>{
    document.documentElement.lang='zh-CN';
    document.documentElement.dataset.theme='dark';
    const stack=document.createElement('section');
    stack.style.cssText='position:fixed;left:50%;transform:translateX(-50%);width:736px;bottom:24px;color:#fff;font:14px sans-serif';
    stack.innerHTML='<div id="statusLine" style="display:none;height:32px"><div style="margin:0 13px"><div id="rail" style="display:flex;justify-content:center;transform:translateY(-10px)"><div id="pill" style="height:34px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#312f34;border:1px solid #444;border-radius:18px;width:124px"><span role="timer">处理中　45 秒</span></div></div></div></div><div id="composeBox" style="border-radius:18px;background:#383739;box-sizing:border-box;min-height:98px;padding:16px"><div contenteditable="true" id="draft">未发送的草稿</div></div>';
    document.body.replaceChildren(stack);
    document.body.style.cssText='margin:0;background:#1c1c1c';
    const box=stack.lastElementChild;
    window.mountStatus=(layout,lang)=>{
      window.panel?.destroy();
      localStorage.setItem('cpa.layout',layout);
      localStorage.setItem('cpa.timing','smart');
      localStorage.setItem('cpa.language',lang);
      const opts={anchor:stack,widthAnchor:box,turnId:'1',running:false,copy:async()=>{}};
      window.panel=mountPanel(opts);
      panel.update({text:'Previous',sourceTurnId:'0'});
      window.setRunning=running=>panel.transition({...opts,running,previous:{text:'Previous',sourceTurnId:'0'}});
      const draft=box.firstElementChild;
      draft.focus();
      getSelection().collapse(draft.firstChild,3);
    };
  });
  const toggle=act('toggle'),sheet=page.locator('.sheet');
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const capture=async name=>{
    if(process.env.CPA_SCREEN_DIR)await page.screenshot({path:process.env.CPA_SCREEN_DIR+'/'+name+'.png'});
  };
  const rect=async()=>{
    await settle();
    const b=await toggle.boundingBox(),c=await page.locator('#composeBox').boundingBox();
    assert.equal(b.x+b.width,c.x+c.width);
    return {b,c,gap:c.y-b.y-b.height};
  };
  const visible=()=>page.locator('.surface').evaluate(e=>getComputedStyle(e).opacity==='1');
  for(const [layout,language] of [['minimal','zh'],['standard','zh'],['wide','en']]){
    await page.mouse.move(0,0);
    await page.evaluate(([layout,lang])=>mountStatus(layout,lang),[layout,language]);
    const start=await rect();
    assert.equal(start.gap,8);
    if(layout==='minimal')await capture('ready');
    await page.evaluate(()=>{setRunning(true);statusLine.style.display='grid'});
    const active=await rect();
    if(layout==='minimal')await capture('running');
    assert.deepEqual(active,start,'transparent status wrapper must not move the hover target');
    assert.equal(await visible(),false);
    const x=start.b.x+start.b.width/2;
    await page.mouse.move(x,start.b.y-20);
    assert.ok(!await sheet.isVisible(),'old hit area stays inert');
    await page.mouse.move(x,start.b.y+17);
    assert.equal(await visible(),true);
    assert.equal(await sheet.isVisible(),layout==='wide','only wide opens on hover');
    if(layout==='minimal')await capture('hover');
    assert.deepEqual((await rect()).b,start.b);
    await toggle.click();await sheet.waitFor({state:'visible'});
    await page.mouse.move(1,1);await page.waitForTimeout(340);
    assert.ok(await sheet.isVisible(),'the same button still pins the preview');
    await toggle.click();
    await page.mouse.move(1,1);
    await page.evaluate(()=>{rail.style.justifyContent='flex-start';pill.style.width='180px'});
    assert.deepEqual(await rect(),start);
    await page.evaluate(()=>{rail.style.justifyContent='flex-end'});
    const hit=await rect();
    const chip=await page.locator('#pill').boundingBox();
    assert.equal(hit.b.y+hit.b.height,chip.y-8,'avoid the painted pill, including its top overhang');
    await page.evaluate(()=>{rail.style.justifyContent='center';pill.style.width='124px';statusLine.parentElement.style.width='280px'});
    const narrow=await rect();
    assert.equal(narrow.gap,layout==='minimal'?8:50,'recompute intersection using the actual button width');
    if(layout==='standard'){
      await page.mouse.move(narrow.b.x+15,narrow.b.y+17);
      await capture('narrow-collision');
      await page.mouse.move(1,1);
    }
    // Width and height of the wrapper do not change here.
    await page.evaluate(()=>{pill.style.width='100%';pill.firstElementChild.removeAttribute('role')});
    assert.equal((await rect()).gap,50,'full-width native banner stays accessible');
    await page.evaluate(()=>{pill.style.display='none'});
    assert.equal((await rect()).gap,8,'an empty reserved row does not count');
    await page.evaluate(()=>{
      pill.style.display='flex';pill.style.width='124px';statusLine.parentElement.style.width='736px';
      pill.firstElementChild.setAttribute('role','timer');
      statusLine.style.display='none';setRunning(false);
    });
    assert.deepEqual(await rect(),start);
    assert.equal(await visible(),true);
    const draft=await page.evaluate(()=>[document.activeElement===document.querySelector('#draft'),getSelection().anchorOffset]);
    assert.deepEqual(draft,[true,3]);
    if(layout==='minimal')await capture('settled');
    await page.evaluate(()=>panel.destroy());
    assert.equal(await toggle.count(),0);
  }
  console.log('Status pill: stable 8px, real overlap only, hover/click, draft and caret passed');
}
