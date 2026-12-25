import {build} from 'esbuild';
import fs from 'node:fs';
const result=await build({entryPoints:['bootstrap.mjs'],bundle:true,platform:'browser',
  format:'iife',globalName:'PredictionCompanion',target:'chrome130',write:false});
const script=archive=>'(async()=>{\n'+result.outputFiles[0].text+'\nreturn PredictionCompanion.start('+archive+')})()';
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/preview.js',script(false));
fs.writeFileSync('dist/archive.js',script(true));
fs.writeFileSync('dist/detach.js',`(()=>{const k=Symbol.for('cpa.local.48034.detach');if(!window[k])return 'inactive';window[k]();return 'detached'})()`);
console.log('Prepared preview.js, archive.js and detach.js for local use only.');
