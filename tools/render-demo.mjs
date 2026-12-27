import {panelScript} from '../tools/panel-script.mjs';
// Rebuild the silent README demos with Node 24, Playwright Core and FFmpeg.
// All data belongs to the fixture. No desktop connection or system clipboard.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {openArchive} from '../archive.mjs';

const root=path.resolve('.work/demo');
const languages={
  en:{
    sample:'Offline demo  ·  Sample text',topic:'CSV import',draft:'Draft',
    working:'Responding',done:'Complete',placeholder:'Write a message',
    question:'Why did the CSV import stop at row 42?',
    answer:'Row 42 has an empty date field.',
    finish:' The parser treats that as an invalid date and stops the import.',
    input:'Keep the original row number in the error message.',
    suggestion:'Add a test for an empty date field. Check that the importer still reads the next row.',
    older:['Can you show me the first row that failed?', 'Check whether the header matches the expected columns.'],
    steps:[
      ['Start typing','early.','Write your next message while Codex is still replying.'],
      ['Read both','at once.','Open the prediction above the editor. Your draft stays in view.'],
      ['Copy it.','Keep your draft.','Copy the prediction without changing or sending your text.'],
      ['Find it','in History.','Reopen an earlier prediction saved locally for this chat.']
    ]
  },
  zh:{
    sample:'离线演示  ·  示例文本',topic:'导入 CSV 文件',draft:'草稿',
    working:'正在回复',done:'回复完成',placeholder:'输入消息',
    question:'为什么导入 CSV 时卡在了第 42 行？',
    answer:'第 42 行的日期是空的。',
    finish:'解析器把空值当成了无效日期，导致整次导入中断。',
    input:'报错的时候，记得保留原始文件里的行号。',
    suggestion:'给日期为空的情况补一个测试吧，确认下一行仍然可以正常导入。',
    older:['能找到第一条导入失败的记录吗？','先检查一下表头和实际列名是否一致。'],
    steps:[
      ['不用等回复，','直接写草稿。','趁 Codex 还在回答，先把刚想到的那句话写下来。'],
      ['展开预测，','草稿还在。','点击输入框上方的按钮，同时查看自动预测和自己的草稿。'],
      ['复制原文，','接着写。','复制只写入剪贴板，输入框里的文字保持不变，也不会自动发送。'],
      ['想回头看？','打开历史。','找到当前对话保存在本机的预测，点击即可查看原文。']
    ]
  }
};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  for(const [lang,t] of Object.entries(languages))await record(lang,t);
} finally {await browser.close()}

async function record(lang,t){
  const where=path.join(root,lang);
  mkdirSync(where,{recursive:true});
  const page=await browser.newPage({viewport:{width:1120,height:630},deviceScaleFactor:2,
    locale:lang==='zh'?'zh-CN':'en-US',timezoneId:'UTC',colorScheme:'dark',serviceWorkers:'block'});
  page.setDefaultTimeout(4000);
  let time=Date.UTC(2026,11,25,10,4);
  await page.clock.setFixedTime(new Date(Date.UTC(2026,11,25,10,11)));
  const db=openArchive(':memory:',()=>time);
  const scope={accountId:'demo',userId:'sample',enabled:true,hostId:'local',threadId:'csv',latestTurnId:'current'};
  function save(text,sourceTurnId){
    db.execute({scope:{...scope,latestTurnId:sourceTurnId},action:'save',value:{text,sourceTurnId}});
    time+=3*60000;
  }
  t.older.forEach((s,i)=>save(s,'old-'+i));
  await page.exposeFunction('archive',(action,value)=>db.execute({scope,action,value}));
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
  const source=await panelScript();
  await page.addScriptTag({type:'module',content:source+'\nwindow.mountPanel=mountPanel;'});
  await page.waitForFunction(()=>window.mountPanel);
  await page.evaluate(({t,lang})=>{
    const el=id=>document.getElementById(id);
    document.documentElement.lang=lang;
    for(const key of ['sample','topic','question','answer','draft'])el(key).textContent=t[key];
    el('stage').textContent=t.working;
    el('edit').dataset.placeholder=t.placeholder;
    localStorage.setItem('cpa.layout','wide');
    localStorage.setItem('cpa.timing','smart');
    const opts={anchor:el('composer'),archive:window.archive,copy:async s=>{window.copied=s}};
    window.demo=mountPanel({...opts,running:true,turnId:'current'});
    document.body.append(el('pointer').content.cloneNode(true));
    window.step=n=>{
      el('part').textContent='0'+(n+1)+' / 04';
      document.querySelectorAll('#bars i').forEach((b,i)=>b.classList.toggle('active',i<=n));
      ['first','second','caption'].forEach((id,i)=>el(id).textContent=t.steps[n][i]);
    };
    window.finish=()=>{
      el('answer').textContent+=t.finish;
      el('stage').textContent=t.done;
      el('stage').classList.add('done');
      window.demo.transition({...opts,running:false,turnId:'current'});
    };
    window.step(0);
  },{t,lang});
  const ed=page.locator('#edit');
  const act=n=>page.locator('[data-action="'+n+'"]');
  const files=[];
  let sum=0,x=737,y=506;
  async function frame(seconds,key){
    const name=String(files.length).padStart(3,'0')+'.png';
    const png=await page.screenshot({path:path.join(where,name)});
    if(key)writeFileSync(path.join(where,key+'.png'),png);
    files.push({name,seconds});sum+=seconds;
  }
  async function move(target){
    const b=await target.boundingBox();
    const ox=x,oy=y;
    for(let n=1;n<=8;n++){
      const k=(1-Math.cos(Math.PI*n/8))/2;
      x=ox+(b.x+b.width*.64-ox)*k;
      y=oy+(b.y+b.height*.59-oy)*k;
      await page.mouse.move(x,y);
      await page.evaluate(({x,y})=>{
        const m=document.querySelector('#mouse');
        m.style.display='block';m.style.transform='translate('+(x-1)+'px,'+(y-1)+'px)';
      },{x,y});
      await frame(.04);
    }
    await page.locator('#mouse').evaluate(m=>m.classList.add('down'));
    await frame(.12);
    await page.locator('#mouse').evaluate(m=>m.classList.remove('down'));
    await page.mouse.click(x,y);
    await page.locator('#mouse').evaluate(m=>m.style.display='none');
  }
  const step=n=>page.evaluate(i=>window.step(i),n);
  await ed.click();
  await page.evaluate(()=>document.fonts.ready);
  await frame(.55);
  const chars=[...t.input], chunk=lang==='en'?3:1;
  for(let i=0;i<chars.length;i+=chunk){
    await page.keyboard.insertText(chars.slice(i,i+chunk).join(''));
    await frame(.1);
  }
  await frame(.88,'typing');
  await page.evaluate(()=>window.finish());
  save(t.suggestion,'current');
  await page.evaluate(s=>window.demo.update({text:s,sourceTurnId:'current'}),t.suggestion);
  await step(1);
  await frame(1.04,'ready');
  await move(act('toggle'));
  assert.equal(await page.locator('[data-content]').innerText(),t.suggestion);
  await frame(2.95,'open');
  await step(2);
  await move(act('copy'));
  assert.equal(await page.evaluate(()=>window.copied),t.suggestion);
  assert.equal(await ed.innerText(),t.input);
  await frame(2.48,'copied');
  await step(3);
  await move(act('history'));
  await act('record').first().waitFor();
  assert.equal(await act('record').count(),3);
  assert.equal(await act('record').first().textContent(),'10:10 · '+t.suggestion);
  await frame(2.3,'history');
  await move(act('record').last());
  assert.equal(await page.locator('[data-content]').innerText(),t.older[0]);
  assert.equal(await ed.innerText(),t.input);
  await frame(2.3,'recalled');
  await page.close();db.close();
  const concat=files.map(f=>"file '"+f.name+"'\nduration "+f.seconds+"\n").join('')+
    "file '"+files.at(-1).name+"'\n";
  writeFileSync(path.join(where,'sequence.txt'),concat);
  console.log(lang,files.length,'frames, duration',sum.toFixed(2),'seconds');
  if(process.argv.includes('--stills'))return;
  const ffmpeg=args=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',
    '-threads','3','-filter_threads','3','-filter_complex_threads','3','-f','concat','-safe','1','-i','sequence.txt',
    '-t',sum.toFixed(2),...args],{cwd:where,windowsHide:true,stdio:'inherit'});
  ffmpeg(['-an','-vf','fps=24,scale=1920:1080:flags=lanczos,format=yuv420p','-c:v','libx264',
    '-threads','4','-preset','veryfast','-crf','16','-movflags','+faststart','demo.mp4']);
  ffmpeg(['-filter_complex','[0:v]scale=1120:630:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle,fps=16','-loop','0','demo.gif']);
}
