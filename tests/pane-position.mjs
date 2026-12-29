import assert from 'node:assert/strict';

// Simulate a summary pane taking space from the conversation. The editor and
// its immediate stack both stay at their max width. No hover or window resize.
export async function checkPanePosition(page,prefix='cpa.'){
  const viewport=page.viewportSize();
  await page.setViewportSize({width:1920,height:580});
  const samples=await page.evaluate(async prefix=>{
    const box=document.querySelector('#box'),editor=document.querySelector('#draft');
    const pane=document.createElement('main'),stack=document.createElement('div');
    const key=prefix+'entry',before=localStorage.getItem(key);
    localStorage.setItem(key,'icon');
    pane.style.cssText='position:fixed;left:257px;bottom:20px;display:flex;justify-content:center;width:1663px';
    box.replaceWith(pane);
    pane.append(stack);
    stack.append(box);
    box.style.cssText='position:relative;right:auto;bottom:auto';
    const panel=window.mount({editor,anchor:stack,widthAnchor:box,turnId:'a',copy:async()=>{}});
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const samples=[];
    try{
      for(const open of [false,true]){
        if(open)panel.update({sourceTurnId:'a',text:'Example'},true);
        await frame();await frame();
        const button=panel.host.shadowRoot.querySelector('[data-action=toggle]');
        const target=open?panel.host.shadowRoot.querySelector('.sheet'):button;
        for(const [width,offset] of [[1663,0],[1363,0],[1463,0],[1563,0],[1663,0],[1663,-120],[1663,0]]){
          pane.style.width=width+'px';
          pane.style.left=(257+offset)+'px';
          if(width===1663){await frame();await frame()}
          await frame();
          const r=box.getBoundingClientRect(),t=target.getBoundingClientRect();
          samples.push({open,width,offset,editor:r.width,right:r.right,edge:t.right,bottom:t.bottom,top:r.top});
        }
      }
      return samples;
    }finally{
      panel.destroy();
      pane.replaceWith(box);
      box.removeAttribute('style');
      if(before===null)localStorage.removeItem(key);else localStorage.setItem(key,before);
    }
  },prefix);
  await page.setViewportSize(viewport);
  for(const s of samples){
    assert.equal(s.editor,1148);
    assert.equal(s.right,257+s.offset+(s.width+s.editor)/2);
    assert.equal(s.edge,s.right,JSON.stringify(s));
    assert.equal(s.bottom,s.top,JSON.stringify(s));
  }
  console.log('PASS fixed-width composer tracks sidebar opening and closing without hover, folded and open');
  await page.setViewportSize({width:390,height:160});
  try{
    const hit=await page.evaluate(async()=>{
      const box=document.querySelector('#box'),editor=document.querySelector('#draft');
      box.style.cssText='left:20px;width:350px';
      const panel=window.mount({editor,anchor:box,widthAnchor:box,turnId:'a',copy:async()=>{},insert:()=> 'success'});
      try{
        panel.update({sourceTurnId:'a',text:'A long prediction. '.repeat(30)},true);
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const root=panel.host.shadowRoot;
        return ['copy','insert','fold'].map(key=>{
          const btn=root.querySelector('[data-action='+key+']'),r=btn.getBoundingClientRect();
          return r.width>0&&r.height>0&&btn.contains(root.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
      }finally{panel.destroy();box.removeAttribute('style')}
    });
    assert.deepEqual(hit,[true,true,true],'narrow pane with 42px above the input');
  }finally{await page.setViewportSize(viewport)}
  console.log('PASS all reader actions remain accessible in a shallow, narrow pane');
}
