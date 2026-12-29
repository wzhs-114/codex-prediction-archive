import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {serve} from './companion.mjs';
import {openArchive} from './archive.mjs';
import {selectDesktop} from './preview.mjs';

// Only the instance just launched by the Windows helper is eligible.
export async function waitForDesktop(port, browserId, read, signal) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(browserId))
    throw Error('Invalid launcher identity');
  const expected = 'ws://127.0.0.1:' + port + '/devtools/browser/' + browserId;
  async function verify() {
    const info = await read('version',signal);
    if (info?.webSocketDebuggerUrl !== expected) throw Error('Desktop changed');
  }
  for (;;) {
    signal.throwIfAborted();
    await verify();
    const list = await read('list',signal);
    if (!Array.isArray(list)) throw Error('Invalid target list');
    if (list.some(p=>p?.type==='page' && p.url?.startsWith('app://-/index.html'))) {
      const url = selectDesktop(list,port);
      await verify();
      signal.throwIfAborted();
      return url;
    }
    await pause(250,undefined,{signal});
  }
}

export async function startArchive({port,browserId,storage,createSocket,read,script,ready,signal}) {
  const timeout = AbortSignal.any([signal,AbortSignal.timeout(22000)]);
  for (;;) {
    const url = await waitForDesktop(port,browserId,read,timeout);
    const socket = createSocket(url);
    let installed = false;
    try {
      await serve(socket,script,()=>{
        installed = true;
        timeout.throwIfAborted();
        fs.mkdirSync(storage,{recursive:true});
        const store = openArchive(path.join(storage,'prediction-archive.sqlite'));
        try {ready()} catch(error) {store.close();throw error}
        return store;
      },signal);
      return;
    } catch (error) {
      // A new page can exist before the entry module and bridge are ready.
      if (installed || error.message !== 'Not installed') throw error;
      await pause(400,undefined,{signal:timeout});
    }
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length!==4 || !path.isAbsolute(process.env.CPA_STORAGE)) throw Error();
    const port=Number(process.argv[2]);
    const controller=new AbortController();
    process.once('SIGINT',()=>controller.abort());
    await startArchive({
      port,browserId:process.argv[3],storage:process.env.CPA_STORAGE,
      script:fs.readFileSync(new URL('./dist/archive.js',import.meta.url),'utf8'),
      createSocket:url=>new WebSocket(url),ready:()=>process.stdout.write('READY\n'),
      read:async (key,signal)=>{
        const res=await fetch('http://127.0.0.1:'+port+'/json/'+key,{
          redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)])
        });
        if (!res.ok) throw Error('Endpoint unavailable');
        return res.json();
      },
      signal:controller.signal
    });
  } catch {
    process.exitCode=1;
  }
}
