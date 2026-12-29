// Called from the offline dock fixture. Keep all actions inside the test page.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

export async function workflows(page,act,click,settle){
  const folder=process.env.CPA_WORKFLOW_SHOTS;
  if(folder)mkdirSync(folder,{recursive:true});
  const shot=async name=>{if(folder)await page.screenshot({path:folder+'/'+name+'.png',clip:{x:660,y:120,width:600,height:450}})};
  const failures=[];
  async function check(title,test){
    await page.evaluate(()=>{
      localStorage.clear();
      const editor=opts.editor;
      editor.focus();getSelection().collapse(editor.firstChild,2);
      window.calls=[]; window.actions=[];window.delay=false;
      window.options={...opts,insert:(...args)=>{actions.push(args[0]);return 'success'},
        archive:async(action,cursor)=>{
          if(action!=='list')return {enabled:true,days:30};
          calls.push(cursor);
          if(window.delay)await new Promise((ok,fail)=>{window.resolveList=ok;window.rejectList=fail});
          const first=cursor?cursor-1:30;
          return {rows:Array.from({length:10},(_,i)=>({id:first-i,text:'示例预测 '+(first-i),received:Date.now()-i*60000})),more:first>10};
        }};
      window.panel=mount(options);
      panel.update(msg,true);
    });
    try{
      await test();
      console.log('PASS',title);
    }catch(error){failures.push(title);console.error('FAIL',title,error.message)}
    finally{await page.evaluate(()=>panel.destroy())}
  }
  const rows=act('record'),list=page.locator('.records');
  await check('paging stays readable while loading, on failure and on retry',async()=>{
    await click('history');
    await act('older').scrollIntoViewIfNeeded();
    const start=await list.evaluate(n=>n.scrollTop);
    const before=await rows.allTextContents();
    await shot('before');
    await page.evaluate(()=>window.delay=true);
    await click('older');
    await shot('pending');
    assert.equal(await rows.count(),10,'visible rows were cleared while loading');
    assert.deepEqual(await rows.allTextContents(),before);
    assert.ok(await act('older').isDisabled());
    assert.equal(await act('older').innerText(),'读取中…');
    assert.ok(await rows.first().isDisabled());
    assert.equal(await list.evaluate(n=>n.scrollTop),start);
    await page.evaluate(()=>rejectList(Error('fixture')));
    await shot('failed');
    assert.deepEqual(await rows.allTextContents(),before);
    assert.equal(await list.evaluate(n=>n.scrollTop),start);
    assert.ok(await act('older').isEnabled());
    assert.match(await act('older').innerText(),/重试/);
    await click('older');
    await page.evaluate(()=>resolveList());
    await shot('older');
    assert.match(await rows.first().innerText(),/示例预测 20$/);
    assert.equal(await list.evaluate(n=>n.scrollTop),0);
  });
  await check('a late page cannot replace a later view or restore cleared rows',async()=>{
    await click('history');
    await page.evaluate(()=>window.delay=true);
    await click('older');
    await click('current');
    await page.evaluate(()=>{window.delay=false;window.releaseOld=resolveList});
    await click('history');
    const before=await rows.allTextContents();
    await page.evaluate(()=>releaseOld());
    await settle();
    assert.deepEqual(await rows.allTextContents(),before);
    await page.evaluate(()=>window.delay=true);
    await click('older');
    await page.evaluate(()=>{window.releaseOld=resolveList;panel.revokeHistory()});
    assert.equal(await rows.count(),0);
    await page.evaluate(()=>releaseOld());
    await settle();
    assert.equal(await rows.count(),0);
  });
  await check('history detail and settings return to the same page and row',async()=>{
    await click('history');await click('older');
    await rows.last().scrollIntoViewIfNeeded();
    const y=await list.evaluate(n=>n.scrollTop);
    const before=await rows.allTextContents();
    await rows.last().click();
    await click('settings');await click('back');
    assert.equal(await page.locator('[data-content]').textContent(),'示例预测 11');
    await click('back');
    await shot('returned');
    assert.deepEqual(await rows.allTextContents(),before,'detail back jumped to the first page');
    assert.equal(await list.evaluate(n=>n.scrollTop),y);
    await click('settings');await click('back');
    assert.deepEqual(await rows.allTextContents(),before);
    assert.equal(await list.evaluate(n=>n.scrollTop),y);
    assert.deepEqual(await page.evaluate(()=>[document.activeElement.id,getSelection().anchorOffset]),['draft',2]);
  });
  await check('holding Enter only inserts once',async()=>{
    await act('insert').focus();
    await page.keyboard.down('Enter');await page.keyboard.down('Enter');await page.keyboard.up('Enter');
    assert.equal(await page.evaluate(()=>actions.length),1);
  });
  await check('Space cannot activate a replacement prediction',async()=>{
    await act('insert').focus();
    await page.keyboard.down('Space');
    await page.evaluate(()=>panel.update({text:'新结果',sourceTurnId:'a'}));
    await page.keyboard.up('Space');
    assert.deepEqual(await page.evaluate(()=>actions),[]);
    await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(()=>actions),['新结果']);
  });
  const insert=act('insert');
  const choose=async mode=>{
    await click('settings');await click('delivery-'+mode);await click('back');
  };
  await check('Space held on Insert cannot submit a draft as the reply finishes',async()=>{
    await choose('send');
    await page.evaluate(()=>panel.transition({...options,turnId:'b',running:true,previous:msg}));
    assert.equal(await insert.innerText(),'输入');
    await insert.focus();await page.keyboard.down('Space');
    await page.evaluate(()=>panel.transition({...options,turnId:'b',running:false}));
    assert.equal(await insert.innerText(),'发送');
    await page.keyboard.up('Space');
    assert.deepEqual(await page.evaluate(()=>actions),[]);
  });
  await check('copy and native confirmation finish independently',async()=>{
    await choose('only');
    await page.evaluate(()=>{
      options.insert=(text,kind,current)=>new Promise(resolve=>{
        actions.push(text);
        window.completeSend=()=>resolve(current()?'submitted':'unsent');
      });
      options.copy=()=>new Promise(resolve=>window.completeCopy=resolve);
    });
    await click('insert');await click('copy');
    assert.equal(await insert.innerText(),'提交中');
    assert.ok(await insert.isDisabled());
    await page.evaluate(()=>completeSend());
    assert.equal(await insert.innerText(),'已提交');
    await page.evaluate(()=>completeCopy());
    assert.equal(await act('copy').getAttribute('data-status'),'success');
    assert.equal(await insert.innerText(),'已提交');
    assert.equal(await page.evaluate(()=>actions.length),1);
  });
  await check('an unknown result needs review and a separate send after copying',async()=>{
    await choose('only');
    await page.evaluate(()=>options.insert=text=>{actions.push(text);return 'unknown'});
    await click('insert');await click('copy');
    await click('fold');await click('toggle');
    assert.match(await insert.innerText(),/请核对/);
    await insert.dblclick();
    assert.equal(await page.evaluate(()=>actions.length),1);
    assert.equal(await insert.innerText(),'只发预测');
    await click('insert');
    assert.equal(await page.evaluate(()=>actions.length),2);
  });
  await check('failed full send keeps one insertion until the draft changes',async()=>{
    await choose('send');
    await page.evaluate(()=>{
      window.unchanged=true;
      options.insert=text=>{actions.push(text);return {status:'inDraft',unchanged:()=>unchanged}};
    });
    await click('insert');await click('copy');await click('fold');await click('toggle');
    assert.match(await insert.innerText(),/未发送\s*回到草稿/);
    assert.match(await insert.getAttribute('title'),/已输入.*未发送/);
    await click('insert');
    assert.equal(await page.evaluate(()=>actions.length),1);
    assert.equal(await page.evaluate(()=>document.activeElement===options.editor),true);
    await page.evaluate(()=>{window.unchanged=false;options.editor.dispatchEvent(new Event('input'))});
    assert.equal(await insert.innerText(),'发送');
    await click('insert');
    assert.equal(await page.evaluate(()=>actions.length),2);
  });
  await check('a caret or IME prompt never doubles as a full send button',async()=>{
    await choose('send');
    for(const reason of ['caret','composing','error']){
      await page.evaluate(reason=>{
        options.insert=()=>{actions.push(reason);return reason};
        panel.transition({...options,turnId:reason});
        panel.update({text:reason,sourceTurnId:reason},true);
      },reason);
      await click('insert');
      assert.equal(await insert.getAttribute('data-status'),reason);
      assert.ok(await insert.isDisabled());
    }
    assert.deepEqual(await page.evaluate(()=>actions),['caret','composing','error']);
  });
  await check('scrolling the conversation does not rescan a fixed toolbar',async()=>{
    await page.evaluate(()=>{
      const scroller=document.createElement('main');
      scroller.id='transcript';
      scroller.style.cssText='height:200px;overflow:auto';
      const child=document.createElement('div');
      child.style.height='1200px';
      scroller.append(child);
      document.body.prepend(scroller);
    });
    await settle();
    const reads=await page.evaluate(()=>{
      const box=options.anchor,original=box.getBoundingClientRect;
      let count=0;
      box.getBoundingClientRect=function(){count++;return original.call(this)};
      const scroller=document.querySelector('#transcript');
      for(let i=0;i<100;i++)scroller.dispatchEvent(new Event('scroll'));
      delete box.getBoundingClientRect;
      scroller.remove();
      return count;
    });
    console.log('composer measurements per 100 unrelated scroll events',reads);
    assert.equal(reads,0);
  });
  await check('reading a long draft does not add size observers for draft spans',async()=>{
    const watched=await page.evaluate(()=>{
      panel.destroy();
      const Native=window.ResizeObserver;
      let count=0;
      window.ResizeObserver=class extends Native{
        observe(node){
          if(options.editor.contains(node)&&node!==options.editor)count++;
          return super.observe(node);
        }
      };
      const sample=document.createElement('div');
      sample.hidden=true;
      for(let i=0;i<200;i++)sample.append(document.createElement('span'));
      options.editor.append(sample);
      try{
        window.panel=mount(options);
        return count;
      }finally{window.ResizeObserver=Native;sample.remove()}
    });
    console.log('observed descendants inside a draft of 200 spans',watched);
    assert.equal(watched,0);
  });
  assert.deepEqual(failures,[]);
}
