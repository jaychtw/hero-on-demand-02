'use strict';
const fs=require('node:fs'), {join}=require('node:path'),root=join(__dirname,'..');
const read=p=>fs.readFileSync(join(root,p),'utf8'), uri=(p,m)=>'data:'+m+';base64,'+fs.readFileSync(join(root,p)).toString('base64');
const html=read('index.html')
 .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>\n'+read(p).replace(/<\/script/gi,'<\\/script')+'\n</script>')
 .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>\n'+read(p).replace('vendor/barlow.woff2',uri('vendor/barlow.woff2','font/woff2'))+'\n</style>')
 .replace(/src="(assets\/[^"]+\.webp)"/g,(_,p)=>'src="'+uri(p,'image/webp')+'"')
 .replace('</body>',()=>'<!--\n'+['THREE-LICENSE.txt','Barlow-Condensed-OFL.txt','NotoSansTC-OFL.txt'].map(p=>read('vendor/'+p)).join('\n').replaceAll('--','—')+'\n-->\n</body>');
if(/<(script|link|img)[^>]+(?:src|href)="(?!data:)/i.test(html))throw Error('External asset');
const out=join(root,'dist');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(join(out,'Hero-on-Demand-02.html'),html);
console.log('Offline release built',Buffer.byteLength(html),'bytes');
