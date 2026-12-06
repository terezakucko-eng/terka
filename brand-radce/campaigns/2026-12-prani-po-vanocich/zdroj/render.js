// node render.js  – vykreslí html z ../vystup/_html do PNG v ../vystup
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const dir=path.join(__dirname,'..','vystup');const jobs=JSON.parse(fs.readFileSync(path.join(dir,'_html','jobs.json')));
const b=await chromium.launch();
for(const j of jobs){const p=await b.newPage({viewport:{width:j.w,height:j.h},deviceScaleFactor:1});
await p.goto('file://'+path.join(dir,'_html',j.name+'.html'));await p.waitForSelector('body[data-ready="1"]');
await p.screenshot({path:path.join(dir,j.name+'.png'),clip:{x:0,y:0,width:j.w,height:j.h}});await p.close();}
await b.close();console.log('hotovo');})();
