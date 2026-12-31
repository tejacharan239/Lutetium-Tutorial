// Bundles src/ into one self-contained HTML file.
// Modules listed in `real` come from src/<name>/, the others from src/stubs/<name>.js.
import {build} from 'esbuild';import {createHash} from 'crypto';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const root=path.dirname(fileURLToPath(import.meta.url));
export const MODULES=['world','airport','buildings','physics','jet','atmos','smoke'];
export async function bundle(out,{real=MODULES,minify=true}={}){
  const r=await build({entryPoints:[root+'/src/main.js'],bundle:true,write:false,minify,format:'iife',target:'es2022',legalComments:'none',
    loader:{'.glsl':'text','.webp':'dataurl','.jpg':'dataurl','.png':'dataurl','.bin':'binary','.mp3':'binary'},logLevel:'silent',
    plugins:[{name:'mods',setup(b){b.onResolve({filter:/^#(world|airport|buildings|physics|jet|atmos|smoke)$/},a=>{const n=a.path.slice(1);
      return{path:real.includes(n)?`${root}/src/${n}/index.js`:`${root}/src/stubs/${n}.js`}})}}]});
  const id=createHash('sha256').update(r.outputFiles[0].text).digest('hex').slice(0,10);
  const rd=f=>fs.readFileSync(root+'/src/game/'+f,'utf8');
  const js=r.outputFiles[0].text.replaceAll('__BUILD__',`"${id}"`).replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
  const html=rd('page.html').replace('/*CSS*/',()=>rd('font.css')+rd('page.css')).replace('/*JS*/',()=>js)
    +`\n<!--\nthree.js r170, (c) 2010-2024 three.js authors, MIT License (https://github.com/mrdoob/three.js/blob/r170/LICENSE)\n\n${rd('FONT-LICENSE.txt')}-->\n`;
  fs.writeFileSync(out,html);return html.length;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const i=process.argv.indexOf('--real'),out=path.resolve(process.argv[2]?.endsWith('.html')?process.argv[2]:path.resolve(root,'..','ashfall.html'));console.log('wrote',out,((await bundle(out,i<0?{}:{real:(process.argv[i+1]||'').split(',').filter(Boolean)}))/1024|0)+' KB');
}
