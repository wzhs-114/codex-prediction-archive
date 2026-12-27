import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

// Supply the actual bundled panel to offline tests and the demo page.
export async function panelScript(){
  const entry=fileURLToPath(new URL('../prediction-panel.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],bundle:true,platform:'browser',
    format:'iife',globalName:'PanelDemo',target:'chrome130',write:false});
  return result.outputFiles[0].text+'\nconst {mountPanel}=PanelDemo;';
}
