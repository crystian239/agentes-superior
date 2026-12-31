import {createServer} from 'node:http';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {atender} from './servidor.mjs';
const server=createServer(atender);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
 const post=async(rota,body,token)=>{
   const res=await fetch(base+rota,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
   assert.ok(res.ok,await res.clone().text());
   return res.json();
 };
 const paginas=[];
 for(const usuario of ['ana_time','leo_time']){
   const {token}=await post('/conta',{acao:'registrar',usuario,nome:usuario,senha:'teste123'});
   const page=await browser.newPage();
   await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
   await page.goto(base,{waitUntil:'domcontentloaded'});
   await page.evaluate(({token,usuario})=>{
     sessionStorage.setItem('aurora_token',token);
     S.agents=[{id:usuario,name:usuario,role:'gerente',status:'ativo',cadastrado:true,provedor:'openai',fila:[],platform:'chatgpt'}];
     S.settings.keys.openai='mock';
     window.chamadas=[];
     callApi=async(a,t,p)=>{chamadas.push(p);return 'Ideia de '+usuario};
     window.confirm=()=>true;
   },{token,usuario});
   paginas.push({page,token});
 }
 const [a,b]=paginas;
 await post('/amizade',{acao:'pedir',para:'leo_time'},a.token);
 await post('/amizade',{acao:'aceitar',para:'ana_time'},b.token);
 await a.page.evaluate(()=>timesIA());
 await a.page.check('[name=membroIA]');
 await a.page.fill('#pautaTime','Planejar uma feira');
 await a.page.click('#timeOnline button');
 await b.page.evaluate(()=>atualizarTime());
 await b.page.waitForSelector('#timeOnline button');
 assert.equal(await a.page.evaluate(()=>chamadas.length),0);
 await b.page.check('[name=membroIA]');
 await b.page.click('#timeOnline button');
 for(const {page} of paginas) await page.waitForFunction(()=>document.querySelector('#timeOnline').textContent.includes('Concluída'),null,{timeout:15000});
 assert.match(await b.page.evaluate(()=>chamadas[0]),/Ideia de ana_time/);
 assert.match(await a.page.evaluate(()=>chamadas[1]),/Ideia de leo_time/);
 console.log('Convite, aprovação e três turnos entre dois navegadores OK');
} finally { await browser.close(); server.close(); }
