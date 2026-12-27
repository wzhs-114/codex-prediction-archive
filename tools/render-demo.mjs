// Silent product walkthrough. Use only the bundled public panel, synthetic
// conversation data and an in-memory archive. No host or clipboard access.
import {panelScript} from './panel-script.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {openArchive} from '../archive.mjs';

const root=path.resolve('.work/demo-panel');
const proof=process.argv.includes('--proof');
const languages={
  en:{
    sample:'Offline preview · Sample data',topic:'Search results',permissions:'Default permissions',
    draftTag:'Your draft',predictionTag:'New prediction',sentTag:'Only this prediction was sent',working:'Responding',done:'Complete',sent:'Simulated send',
    question:'Why do old results flash when I type fast?',
    answer:'Two searches are running at once. ',
    finish:'The slower one can overwrite newer results.',
    start:'Keep the ',rest:'search box focused. ',
    suggestion:'Cancel the previous request.',part:'previous request',
    older:['Check the API response time.','Add a test for slow responses.','Log the order of the requests.'],
    copied:'Copied',only:'Sent in demo · Draft kept',
    steps:[
      ['Keep typing.','See both.','Start your draft during the reply. The prediction appears right above it.'],
      ['Copy just','a phrase.','Drag to select a phrase. Your draft stays exactly where it is.'],
      ['Insert at','the cursor.','Add the full prediction to your draft. Undo it in one step.'],
      ['Find it again','in History.','Reopen an earlier prediction from this chat, saved locally.'],
      ['Send only','the prediction.','Choose “Send prediction only” to leave your draft in the editor.']
    ]
  },
  zh:{
    sample:'离线预览 · 示例数据',topic:'搜索结果错乱',permissions:'默认权限',
    draftTag:'你的草稿',predictionTag:'新到的预测',sentTag:'只发了这一句',working:'正在回复',done:'回复完成',sent:'模拟发送',
    question:'为什么我打字一快，旧的搜索结果又冒出来了？',
    answer:'两次搜索请求同时在跑。',
    finish:'旧请求比新请求晚一步返回，把新结果覆盖了。',
    start:'记得让',rest:'搜索框保持焦点。',
    suggestion:'取消上一次搜索请求。',part:'上一次搜索请求',
    older:['检查一下接口的响应时间。','给慢请求补一个回归测试。','把请求的先后顺序记下来。'],
    copied:'已复制',only:'模拟发送完成，草稿已保留',
    steps:[
      ['你接着写，','预测照样看。','趁回复还没结束就开始打字。新预测一到，直接显示在草稿上方。'],
      ['只想要半句？','拖选就能复制。','选中需要的那几个字，点一下复制。草稿原样保留。'],
      ['点一下，','写到光标处。','把整条预测插进草稿。改变主意了，按一次 Ctrl+Z 就能撤销。'],
      ['还想看上一条？','打开历史。','预测按对话保存在本机，随时可以回看原文。'],
      ['只发预测，','留下草稿。','在设置里选「只发预测」。点按钮时只提交这一条，草稿留着接着写。']
    ]
  }
};

const source=await panelScript();
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,chromiumSandbox:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  for(const [lang,t] of Object.entries(languages)){
    if(process.argv.includes('--en')&&lang!=='en'||process.argv.includes('--zh')&&lang!=='zh')continue;
    await record(lang,t);
  }
}finally{await browser.close()}

async function record(lang,t){
  const where=path.join(root,proof?'proof-'+lang:lang);
  mkdirSync(where,{recursive:true});
  const page=await browser.newPage({viewport:{width:1200,height:720},deviceScaleFactor:proof?1:1.5,
    locale:lang==='zh'?'zh-CN':'en-US',timezoneId:'UTC',colorScheme:'dark',serviceWorkers:'block'});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let time=Date.UTC(2026,11,27,10,1);
  await page.clock.setFixedTime(new Date(Date.UTC(2026,11,27,10,11)));
  const db=openArchive(':memory:',()=>time);
  const scope={accountId:'demo',userId:'sample',enabled:true,hostId:'local',threadId:'search',latestTurnId:'current'};
  function save(text,sourceTurnId){
    db.execute({scope:{...scope,latestTurnId:sourceTurnId},action:'save',value:{text,sourceTurnId}});
    time+=3*60000;
  }
  t.older.forEach((s,i)=>save(s,'old-'+i));
  await page.exposeFunction('archive',async(action,value)=>{
    const data=db.execute({scope,action,value});
    return action==='settings'?{...data,available:true,startup:false,tray:false}:data;
  });
  await page.route('**/*',route=>{
    switch(route.request().url()){
      case 'https://demo.invalid/':
        return route.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync(new URL('./demo.html',import.meta.url))});
      case 'https://demo.invalid/launcher.svg':
        return route.fulfill({contentType:'image/svg+xml',body:readFileSync(new URL('../windows/launcher.svg',import.meta.url))});
      default:return route.abort();
    }
  });
  await page.goto('https://demo.invalid/');
  await page.locator('header img').evaluate(img=>img.decode());
  await page.addScriptTag({type:'module',content:source+'\nwindow.mountPanel=mountPanel;'});
  await page.waitForFunction(()=>window.mountPanel);
  await page.evaluate(({t,lang})=>{
    const el=id=>document.getElementById(id);
    document.documentElement.lang=lang;
    for(const key of ['sample','topic','question','answer','permissions'])el(key).textContent=t[key];
    for(let i=0;i<23;i++){
      const curve=document.createElementNS('http://www.w3.org/2000/svg','path');
      curve.setAttribute('d',`M-10 ${40+i*5} C180 ${-18+i*10} 208 ${220-i*5} 455 ${143+i*3} S980 ${-25+i*10} 1220 ${50+i*4}`);
      el('waves').querySelector('g').append(curve);
    }
    el('stage').textContent=t.working;
    el('bars').append(...t.steps.map(()=>document.createElement('i')));
    localStorage.setItem('cpa.entry','inside');
    const editor=el('edit');
    window.sentTexts=[];
    const opts={editor,anchor:el('composer'),widthAnchor:el('composer'),archive:window.archive,
      copy:async(text,kind,range)=>{window.copied=range?text.slice(range.start,range.end):text},
      insert(text,kind,confirm,only){
        if(only&&confirm?.()){
          window.sentTexts.push(text);
          return 'submitted';
        }
        if(only||confirm||document.activeElement!==editor)return 'error';
        return document.execCommand('insertText',false,text)?'success':'error';
      }};
    window.demo=mountPanel({...opts,running:true,turnId:'current'});
    document.body.append(el('pointer').content.cloneNode(true));
    window.step=n=>{
      el('tip').hidden=true;
      el('part').textContent='0'+(n+1)+' / 0'+t.steps.length;
      document.querySelectorAll('#bars i').forEach((b,i)=>b.classList.toggle('active',i<=n));
      ['first','second','caption'].forEach((id,i)=>el(id).textContent=t.steps[n][i]);
      el('receipt').replaceChildren();
      for(const id of ['first','second'])el(id).style.removeProperty('font-size');
      for(const id of ['first','second'])if(el(id).scrollWidth>el(id).clientWidth)
        el(id).style.fontSize=(parseFloat(getComputedStyle(el(id)).fontSize)*el(id).clientWidth/el(id).scrollWidth-1)+'px';
    };
    window.feedback=(value,key=false)=>{
      const label=document.createElement(key?'kbd':'b');
      label.textContent=value;
      el('receipt').replaceChildren(label);
    };
    window.mark=()=>{
      const caret=el('caret'),sel=getSelection();
      if(!sel?.rangeCount||!editor.contains(sel.anchorNode))return;
      const r=sel.getRangeAt(0).getBoundingClientRect();
      caret.style.left=r.left+'px';caret.style.top=r.top+'px';
      caret.hidden=!r.height;
    };
    window.callout=(node,label,sent=false)=>{
      const a=node.getBoundingClientRect(),tip=el('tip');
      tip.hidden=false;
      tip.classList.toggle('sent',sent);
      tip.querySelector('span').textContent=label;
      tip.style.top=(sent?a.bottom+7:a.top-52)+'px';
      tip.style.left=(sent?a.right-tip.offsetWidth-20:a.left+32)+'px';
    };
    window.finish=()=>{
      el('answer').textContent+=t.finish;
      el('stage').textContent=t.done;
      el('stage').classList.add('done');
      window.demo.transition({...opts,running:false,turnId:'current'});
      window.demo.update({text:t.suggestion,sourceTurnId:'current'},true);
      callout(demo.host.shadowRoot.querySelector('.sheet'),t.predictionTag);
    };
    window.showSent=()=>{
      el('sent').textContent=sentTexts[0];el('stage').textContent=t.sent;
      window.demo.transition({...opts,running:true,turnId:'next',previous:{text:t.suggestion,sourceTurnId:'current'}});
      window.feedback(t.only);
      callout(el('sent'),t.sentTag,true);
    };
    window.step(0);
  },{t,lang});
  const ed=page.locator('#edit'),body=page.locator('[data-content]');
  const act=n=>page.locator('[data-action="'+n+'"]');
  const files=[];
  let x=715,y=506;
  const frame=async(ticks,key)=>{
    if(proof&&!key)return;
    await page.evaluate(()=>mark());
    const name=String(files.length).padStart(4,'0')+'.png';
    const png=await page.screenshot({path:path.join(where,name),scale:proof?'css':'device'});
    if(key)writeFileSync(path.join(where,key+'.png'),png);
    files.push({name,ticks});
  };
  const step=n=>page.evaluate(i=>window.step(i),n);
  async function cursor(nx,ny,down=false){
    x=nx;y=ny;
    await page.mouse.move(x,y);
    await page.evaluate(({x,y,down})=>{
      const mouse=document.querySelector('#mouse');
      mouse.style.display='block';
      mouse.style.transform='translate('+(x-2)+'px,'+(y-2)+'px)';
      mouse.classList.toggle('down',down);
    },{x,y,down});
  }
  const hide=()=>page.locator('#mouse').evaluate(m=>m.style.display='none');
  async function glide(nx,ny,count=9){
    const ox=x,oy=y;
    for(let n=1;n<=count;n++){
      const k=(1-Math.cos(Math.PI*n/count))/2;
      await cursor(ox+(nx-ox)*k,oy+(ny-oy)*k);
      await frame(1);
    }
  }
  async function click(target){
    const b=await target.boundingBox();
    assert.ok(b&&b.y>=0&&b.y+b.height<=720,'target must be visible');
    await glide(b.x+b.width*.54,b.y+b.height*.54);
    await cursor(x,y,true);
    await frame(3);
    await page.mouse.click(x,y);
    await hide();
  }
  const draft=t.start+t.rest;
  const checkDraft=async expected=>assert.equal(await ed.textContent(),expected);
  await ed.click();
  await page.evaluate(()=>document.fonts.ready);
  await page.keyboard.insertText(t.start);
  await page.evaluate(label=>callout(document.querySelector('#composer'),label),t.draftTag);
  await frame(9,'typing');
  const chars=[...t.rest],chunk=lang==='en'?2:1;
  for(let i=0;i<chars.length;i+=chunk){
    if(i===chunk*4){
      save(t.suggestion,'current');
      await page.evaluate(()=>finish());
      await body.waitFor();
      assert.equal(await body.innerText(),t.suggestion);
      assert.equal(await page.locator('.surface').getAttribute('data-dock'),'inside');
      await frame(11,'arrival');
    }
    await page.keyboard.insertText(chars.slice(i,i+chunk).join(''));
    await frame(2);
  }
  await checkDraft(draft);
  await frame(38,'open');

  await step(1);
  const edge=async end=>body.evaluate((el,{part,end})=>{
    const r=document.createRange(),at=el.textContent.indexOf(part);
    if(at<0)throw Error('Missing sample');
    r.setStart(el.firstChild,at);r.setEnd(el.firstChild,at+part.length);
    const b=r.getBoundingClientRect();
    return [end?b.right-1:b.left+1,b.y+b.height/2];
  },{part:t.part,end});
  await glide(...await edge(false));
  await page.mouse.down();
  await glide(...await edge(true),12);
  await page.mouse.up();
  assert.equal(await act('copy').getAttribute('data-part'),'yes');
  await frame(13,'selection');
  await click(act('copy'));
  assert.equal(await page.evaluate(()=>window.copied),t.part);
  await page.evaluate(s=>feedback(s),t.copied+'  ·  '+t.part);
  await checkDraft(draft);
  await frame(31,'copied');

  await step(2);
  await click(act('insert'));
  await checkDraft(draft+t.suggestion);
  assert.equal(await page.evaluate(()=>sentTexts.length),0);
  await frame(31,'inserted');
  await page.evaluate(()=>feedback('Ctrl + Z',true));
  await frame(8);
  await page.keyboard.press('Control+z');
  await checkDraft(draft);
  await frame(20,'undo');

  await step(3);
  await click(act('history'));
  await act('record').first().waitFor();
  assert.equal(await act('record').count(),4);
  assert.equal(await act('record').first().textContent(),'10:10 · '+t.suggestion);
  await frame(36,'history');
  await click(act('record').nth(2));
  assert.equal(await body.innerText(),t.older[1]);
  await checkDraft(draft);
  await frame(24,'recalled');

  await step(4);
  await click(act('settings'));
  await act('days-30').waitFor();
  await page.waitForFunction(()=>!window.demo.host.shadowRoot.querySelector('[data-action="days-30"]').disabled);
  await frame(13);
  await click(act('delivery-only'));
  await frame(35,'settings');
  await click(act('back'));
  assert.equal(await body.innerText(),t.older[1]);
  await frame(19,'ready');
  await click(act('insert'));
  assert.deepEqual(await page.evaluate(()=>sentTexts),[t.older[1]]);
  await checkDraft(draft);
  await frame(6);
  await page.evaluate(()=>showSent());
  await checkDraft(draft);
  await frame(31,'sent');
  await click(act('fold'));
  await checkDraft(draft);
  await frame(31,'final');
  assert.deepEqual(errors,[]);
  await page.close();db.close();
  const total=files.reduce((n,f)=>n+f.ticks,0)/25;
  writeFileSync(path.join(where,'sequence.txt'),files.map(f=>"file '"+f.name+"'\nduration "+(f.ticks/25).toFixed(2)+"\n").join('')+
    "file '"+files.at(-1).name+"'\n");
  console.log(lang,files.length,proof?'proof frames':'frames, '+total.toFixed(2)+' seconds');
  if(proof||process.argv.includes('--stills'))return;
  const ffmpeg=args=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',
    '-threads','3','-filter_threads','3','-filter_complex_threads','3','-f','concat','-safe','1','-i','sequence.txt',...args],
    {cwd:where,windowsHide:true,stdio:'inherit'});
  ffmpeg(['-t',total.toFixed(2),'-an','-vf','fps=25,format=yuv420p','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16','-movflags','+faststart','demo.mp4']);
  ffmpeg(['-filter_complex','[0:v]scale=1200:720:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-fps_mode','vfr','-loop','0','demo.gif']);
}
