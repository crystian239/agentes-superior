import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
 const page=await browser.newPage();
 const erros=[];
 page.on('pageerror',e=>erros.push(e.message));
 await page.route('**/*', r=>{
 const u=new URL(r.request().url());
 if(u.host!=='hotel.test')return r.abort();
 const file=path.resolve('docs','.'+u.pathname);
 if(!file.startsWith(path.resolve('docs')+path.sep))return r.abort();
 return r.fulfill({path:file});
 });
 const desenhos=[];page.on('request',r=>{if(r.url().includes('.nitro'))desenhos.push(r.url());});
 let realtime,entradaB;const enviados=[],pedidoB=()=>entradaB;
 await page.routeWebSocket(/\/realtime\/v1\//,ws=>{realtime=ws;ws.onMessage(t=>{const m=JSON.parse(t);enviados.push(m);if(m.event==='phx_join'&&m.topic.endsWith('teste-b'))entradaB=m.ref;});});
 await page.goto('https://hotel.test/index.html',{waitUntil:'domcontentloaded'});
 await page.evaluate(()=>go('escritorio'));
 await page.frameLocator('#hotelFrame').locator('#btn-agentes').click({timeout:10000});   // os atalhos da equipe abrem com o painel Agentes
 await page.frameLocator('#hotelFrame').locator('#quadro').waitFor({state:'visible',timeout:10000});
 await page.evaluate(async()=>{
   const check=(ok,msg)=>{ if(!ok) throw Error(msg); };
   const esperar=async cond=>{
     for (let i=0; i<100 && !cond(); i++) await new Promise(r=>setTimeout(r,10));
     check(cond(),'Tempo esgotado');
   };
   S.agents=['Ana','Bia','Caio'].map((name,i)=>({name,id:'p'+i,role:'gerente',status:'ativo',cadastrado:true,provedor:'openai',fila:[],platform:'chatgpt'}));
   S.settings.keys.openai='mock'; syncNow=()=>{}; publishPresence=()=>{};
   let chamadas=[];callApi=async(a,t,p)=>{chamadas.push(a.name);return 'Ideia real de '+a.name};
   const confirmar=window.confirm;
   for (const i of [0,1]) {
     timesIA();
     document.querySelectorAll('[name=membroIA]')[i].click();
     document.getElementById('nomeTime').value='Equipe '+i;
     document.getElementById('salvarTime').click();
     document.getElementById('pautaTime').value=i?S.timesIA[0].ultima:'Planejar uma feira';
     const iniciar=document.getElementById(i?'aceitarTime':'rodadaTime');
     window.confirm=()=>false;
     await iniciar.onclick();
     check(!chamadas.length,'sem aprovação não há chamadas');
     window.confirm=()=>true;
     await iniciar.onclick();
     check(S.timesIA[i].ultima.startsWith(i?'Resposta IA':'Convite IA') && S.timesIA[i].ultima.includes('Planejar uma feira'),'rodada do time');
     check(chamadas.length===3 && chamadas.every(n=>n===S.agents[i].name),'só os membros selecionados');
     chamadas=[];
   }
   window.confirm=confirmar; closeModal();
   const [a,b,c]=S.agents; ocupadoAgente[a.id]=true;
   const turno=emGrupo([a,b],'teste',async p=>{chamadas.push('grupo');});
   enfileirarParaAgente(b,{texto:'esperar'}); enfileirarParaAgente(c,{texto:'livre'});
   await esperar(()=>!ocupadoAgente[c.id]);
   check(chamadas.join()==='Caio','ordem '+chamadas);
   ocupadoAgente[a.id]=false;despachar();await turno;await esperar(()=>!ocupadoAgente[b.id] && !b.fila.length);
   check(chamadas.join()==='Caio,grupo,Bia','ordem '+chamadas);
   const falas=[];await reuniaoAoVivo('pauta',[a.id,b.id],(id,texto)=>falas.push(texto));
   check(falas.length===5,'falas');await esperar(()=>!ativos.size);
   const q=quartoAberto();check(q?.id,'sala');
   alternarQuarto(q.id);callApi=async(a,t,p)=>p.includes('Proponha até')?'[{"titulo":"teste1"},{"titulo":"teste1"}]':'ideia';
   await pulsoQuarto();check(saldoQuarto(q.id)===9,'saldo '+saldoQuarto(q.id));await esperar(()=>!ativos.size);
   const t=S.tasks.find(t=>t.quartoLivre===q.id);check(t,'criação');livres.get(q.id).executar=0;
   await pulsoQuarto();check(t.status==='revisão','execução '+JSON.stringify(t));alternarQuarto(q.id);
   go('tarefas'); editarCartao(t.id);const form=document.querySelector('#cartao');form.elements.notas.value='ação';form.elements.prazo.value='2001-01-01';form.requestSubmit();
   check(document.body.innerText.includes('Em atraso'),'kanban');
   go('agentes');const input=document.querySelector('#objetivo-projeto');input.value='teste';
   const escritos=[];pastaProjeto={requestPermission:async()=>'granted',getDirectoryHandle:async()=>pastaProjeto,getFileHandle:async nome=>({createWritable:async()=>({write:async codigo=>escritos.push(nome),close:async()=>{}})})};
   let n=0;callApi=async(a,t,p)=>p.startsWith('Planeje')?'[{"arquivo":"index.html"},{"arquivo":"app.js"}]':p.startsWith('Revise')?'APROVADO':p.includes('conteúdo de index.html')?++n===1?'<script src="ausente.js"></script>':'<h1>Oi</h1>':'const a=1;';
   await criarProjeto();check(escritos.length===4,'rodadas '+escritos+' '+S.projeto.andamento);
   let fim;
   document.querySelector('#objetivo-projeto').value='cancelar';
   callApi=()=>new Promise(resolve=>{fim=resolve});
   const proj=criarProjeto();await esperar(()=>!!fim);check(projetoAtual,'faltou projeto');
   interromper(projetoAtual);fim('[{"arquivo":"index.html"}]');await proj;
   check(escritos.length===4 && !projetoAtual && !ativos.size,'cancelamento');
   callApi=async()=> 'ok';
   const antes=S.tasks.length; mencionarHotel('@todos testar',q.id,'Eu');
   check(S.tasks.length===antes+3,'todos '+S.tasks.length);
   check(new Set(S.tasks.slice(-3).map(t=>t.agentId)).size===3,'agentes');
   go('chat');dispatchMission('@Bia Oi');check(S.tasks.length===antes+4 && S.tasks.at(-1).agentId===b.id,'mencao');
   // Quadro: dois agentes trabalham juntos uns segundos depois de o dono sair; quem avisa a gerente é o auxiliar, e tarefa já despachada não volta
   await esperar(()=>!ativos.size && !Object.values(ocupadoAgente).some(Boolean));
   b.role='programador';c.role='outro';c.funcaoExtra='Auxiliar';
   const quadro=document.getElementById('hotelFrame').contentWindow.agentesQuarto,idas=[],pedidos=[],olhar=quadro.olharQuadro;
   quadro.olharQuadro=async(...x)=>{idas.push(x.slice(0,2).join('>'));};
   const cartao=(id,agentId)=>{S.tasks.push({id,agentId,title:id,status:'fazendo',created:1});setTaskStatus(id,'a fazer');};
   go('tarefas');cartao('da-chefe',a.id);cartao('do-dev',b.id);olharQuadro();
   go('escritorio');olharQuadro();check(!idas.length,'espera o dono sair');
   let soltarIA;const trava=new Promise(r=>soltarIA=r);callApi=async(q,t)=>{pedidos.push(q.name);await trava;if(t.startsWith('do-dev'))throw Error('caiu');return 'feito';};
   noQuadro=1;olharQuadro();await esperar(()=>pedidos.length===2);
   check(idas.sort().join()===b.id+'>,'+c.id+'>'+a.id,'auxiliar '+idas);
   soltarIA();const tarefa=id=>S.tasks.find(t=>t.id===id);
   await esperar(()=>tarefa('da-chefe').status==='revisão'&&tarefa('do-dev').status==='a fazer');
   await esperar(()=>!ativos.size);olharQuadro();check(pedidos.length===2,'falha não repete sozinha '+pedidos);
   quadro.olharQuadro=olhar;S.agents.forEach(x=>{x.role='gerente';x.funcaoExtra='';});
 });
 // Salas online do Hotel: presença, troca de sala e volta depois de uma queda, com o Realtime imitado aqui.
 const frame=page.frames().find(f=>f.url().includes('/hotel/')), sala=n=>`realtime:hotel-sala-${n}`;
 const aguardar=async(cond,msg)=>{for(let i=0;i<120&&!await cond();i++)await new Promise(r=>setTimeout(r,50));assert.ok(await cond(),msg);};
 const nomes=()=>frame.evaluate(()=>window.pessoasTeste.map(p=>p.nome));
 const entrar=n=>frame.evaluate(n=>{window.pessoasTeste=[];new EventSource('/chat?sala='+n+'&x=1&y=1').onmessage=e=>{const m=JSON.parse(e.data);if(m.pessoas)window.pessoasTeste=m.pessoas;};},n);
 const foi=(evento,n)=>enviados.some(m=>m.event===evento&&m.topic===sala(n));
 const meta=(ref,x)=>({metas:[{phx_ref:ref,nome:'Bia',avatar:{x,y:1}}]});
 await aguardar(()=>!!realtime,'o hotel conecta sozinho');
 await entrar('teste-a');await aguardar(()=>foi('presence','teste-a'),'publica a presença');
 const paraA=(event,payload)=>realtime.send(JSON.stringify({topic:sala('teste-a'),event,payload}));
 paraA('presence_state',{bia:meta('r1',1)});await aguardar(async()=>(await nomes()).includes('Bia'),'vê quem está na sala');
 paraA('presence_diff',{joins:{bia:meta('r2',2)},leaves:{bia:meta('r1',1)}});await aguardar(()=>frame.evaluate(()=>window.pessoasTeste.some(p=>p.avatar.x===2)),'quem anda continua na sala');
 paraA('presence_diff',{joins:{},leaves:{bia:meta('r2',2)}});await aguardar(async()=>!(await nomes()).includes('Bia'),'quem sai some');
 paraA('presence_diff',{joins:{bia:meta('r3',1)},leaves:{}});await aguardar(async()=>(await nomes()).includes('Bia'),'quem volta aparece');
 await entrar('teste-b');await aguardar(()=>foi('phx_leave','teste-a')&&foi('presence','teste-b'),'sai da sala antiga');
 assert.ok(!(await nomes()).includes('Bia'),'ninguém da sala antiga vem junto');
 enviados.length=0;await realtime.close();
 await aguardar(()=>foi('phx_join','teste-b')&&foi('presence','teste-b'),'reconecta e volta a aparecer');
 assert.ok(!foi('phx_join','teste-a'),'não volta para a sala antiga');
 // O Supabase derruba quem publica a presença mais de 5 vezes em 30 s: andar só pode mandar "avatar".
 const quantos=(evento,tipo)=>enviados.filter(m=>m.topic===sala('teste-b')&&m.event===evento&&(!tipo||m.payload.event===tipo)).length;
 await new Promise(r=>setTimeout(r,400));enviados.length=0;
 for(let x=1;x<=8;x++)await frame.evaluate(x=>fetch('/presenca',{method:'POST',body:JSON.stringify({x:1,y:1,danca:0,destino:[x,2]})}),x);
 await aguardar(()=>quantos('broadcast','avatar')===8,'os oito passos saem');assert.equal(quantos('presence'),0,'andar não republica a presença');
 const paraB=(event,payload,ref=null)=>realtime.send(JSON.stringify({topic:sala('teste-b'),event,payload,ref}));
 paraB('presence_diff',{joins:{bia:meta('r4',1)},leaves:{}});await aguardar(()=>enviados.some(m=>m.payload.event==='avatar'&&m.payload.payload.avatar.x===8&&!m.payload.payload.avatar.destino),'quem chega recebe a posição de agora');
 paraB('broadcast',{event:'avatar',payload:{deId:'bia',avatar:{id:'bia',nome:'Bia2',x:1,y:1,destino:[7,3]}}});
 await aguardar(()=>frame.evaluate(()=>window.pessoasTeste.some(p=>p.nome==='Bia2'&&p.avatar.x===7&&p.avatar.y===3)),'a lista acompanha quem anda e troca de nome');
 enviados.length=0;paraB('phx_close',{},pedidoB());await aguardar(()=>foi('phx_join','teste-b')&&foi('presence','teste-b'),'derrubado do canal, volta sozinho');
 // Obra de agente: anda, para ao lado e arrasta no ritmo do hotel, sem móvel aparecer do outro lado do quarto.
 const ritmo=await frame.evaluate(async()=>{
   agentesQuarto.definirAgentesCadastrados([{id:'p0',nome:'Ana',name:'Ana'}]);
   const s=motor.sala,planta=s.catalogo.get('exe_plant'),livres=[];
   for(let y=0;y<s.fundo;y++)for(let x=0;x<s.largura;x++)if(s.encaixe(planta,x,y,0,null,(a,b)=>motor.ocupada(a,b))!==null&&s.caminho(s.porta,[x,y]).length)livres.push([x,y]);
   const [p,q]=[livres[0],livres.at(-1)],arrastos=[],deslizar=motor.deslizar.bind(motor);
   motor.deslizar=(m,de,ms,c)=>{arrastos.push(ms);return deslizar(m,de,ms,c);};
   const i=performance.now(),r=await agentesQuarto.quarto('[QUARTO]'+JSON.stringify([{op:'colocar',classe:'exe_plant',x:p[0],y:p[1],dir:0,apelido:'a'},{op:'mover',id:'a',x:q[0],y:q[1]},{op:'guardar',id:'a'}])+'[/QUARTO]','p0');
   motor.deslizar=deslizar;
   return {ms:performance.now()-i,arrastos,casas:Math.min(16,Math.max(Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]))),texto:r.resultado};
 });
 assert.ok(!ritmo.texto.includes('ERRO'),ritmo.texto);assert.deepEqual(ritmo.arrastos,[ritmo.casas*500]);assert.ok(ritmo.ms>=1000+ritmo.casas*500,'a obra levou '+ritmo.ms);
 // Quem olha o quadro volta e fala ao lado da chefe, que não sai do lugar.
 const aviso=await frame.evaluate(async()=>{
   agentesQuarto.definirAgentesCadastrados([{id:'p0',nome:'Ana',name:'Ana'},{id:'p1',nome:'Bia',name:'Bia'}]);
   const [chefe,aux]=['p0','p1'].map(id=>agentesQuarto.chamar(id,{silencioso:true}));
   while(chefe.de||chefe.caminho.length)await new Promise(r=>setTimeout(r,50));
   const antes=chefe.casa.join();
   await agentesQuarto.olharQuadro('p1','p0','@Ana, tem tarefa');
   return {parada:chefe.casa.join()===antes,perto:Math.hypot(chefe.casa[0]-aux.casa[0],chefe.casa[1]-aux.casa[1])<=3};
 });
 assert.deepEqual(aviso,{parada:true,perto:true});
 // Tempo livre sem móvel nenhum: varia, não repete em seguida, quase não dança, e cada ação mexe o boneco e termina limpa.
 const folga=await frame.evaluate(async()=>{
   const acoes=['passeio','pensar','chao','brincar','corrida','danca'],feitas=[];
   for(let i=0;i<720;i++)feitas.push(agentesQuarto.escolherAcaoLivre('teste',acoes,1.8e12+i*20000));
   const [ana,bia]=['p0','p1'].map(id=>agentesQuarto.chamar(id,{silencioso:true})),[a,b]=agentesQuarto.agentes,casas=new Set();
   while([ana,bia].some(x=>x.de||x.caminho.length))await new Promise(r=>setTimeout(r,50));
   let sentou=false,gestos=0,limpo=false;const olho=setInterval(()=>{casas.add(ana.casa.join());sentou||=bia.noChao;gestos+=!!ana.gesto||!!bia.gesto;},50);
   await agentesQuarto.viverAcaoLivre(motor,a,'corrida',b);
   await Promise.all([agentesQuarto.viverAcaoLivre(motor,a,'passeio',null),agentesQuarto.viverAcaoLivre(motor,b,'chao',null).then(()=>{limpo=!bia.noChao;})]);
   clearInterval(olho);
   return {tipos:new Set(feitas).size,repete:feitas.some((x,i)=>x===feitas[i-1]),dancas:feitas.filter(x=>x==='danca').length,andou:casas.size>2,sentou,gestos:gestos>0,limpo};
 });
 assert.ok(folga.dancas>0&&folga.dancas<=12,'danças '+folga.dancas);delete folga.dancas;
 assert.deepEqual(folga,{tipos:6,repete:false,andou:true,sentou:true,gestos:true,limpo:true});
 // Fliperama: vai para a frente dele, encara, liga e deixa como estava.
 const fliper=await frame.evaluate(async()=>{
   const s=motor.sala,a=agentesQuarto.agentes[0],eu=motor.avatares.find(x=>x.agenteId===a.id),v=s.dados.moveis;
   let casa;for(let y=2;y<s.fundo-2&&!casa;y++)for(let x=2;x<s.largura-2&&!casa;x++)if([[0,0],[1,0],[2,0]].every(([i,j])=>s.apoio(x+i,y+j)?.base==='std'&&!motor.ocupada(x+i,y+j)))casa=[x,y];
   const mv={classe:'arcade_cab',x:casa[0],y:casa[1],z:s.base(...casa),dir:2,estado:0,idMobi:'fliper-teste'};v.push(mv);
   for(let i=0;i<40&&!motor.visual(mv.classe);i++)await new Promise(r=>setTimeout(r,100));
   const temEstado=(motor.visual(mv.classe)?.estados.length??1)>1;let ligou=false;const olho=setInterval(()=>{ligou||=mv.estado!==0;},50);
   await agentesQuarto.viverAcaoLivre(motor,a,'jogar',mv);clearInterval(olho);v.splice(v.indexOf(mv),1);
   return {frente:eu.casa.join()===[mv.x+1,mv.y].join(),dir:eu.dir,ligou:ligou===temEstado,desligou:mv.estado===0};
 });
 assert.deepEqual(fliper,{frente:true,dir:6,ligou:true,desligou:true});
 // Quarto forrado de piso: o fliperama ainda aparece na lista do agente, com a instrução de convivência e área livre.
 const contexto=await frame.evaluate(()=>{const v=motor.sala.dados.moveis,antes=v.slice(),s=motor.sala,piso=[...s.catalogo.values()].find(i=>i.pisa&&!i.parede&&i.altura<=.1&&i.x===1&&i.y===1);
   v.length=0;for(let k=0;k<210;k++)v.push({classe:piso.classe,x:k%(s.largura-1)+1,y:Math.floor(k/(s.largura-1))%s.fundo,z:0,dir:0,estado:0,idMobi:'piso-'+k});v.push({classe:'arcade_cab',x:3,y:3,z:0,dir:2,estado:0,idMobi:'fliper-teste'});
   const c=agentesQuarto.contextoQuarto();v.splice(0,v.length,...antes);return c;});
 assert.match(contexto,/# Convivência dos agentes/);assert.match(contexto,/arcade_cab "Máquina de Fliperama Rara"/);assert.match(contexto,/Maiores áreas livres/);
 // Planta em 3D: clicar no meio de uma casa sobe só ela, mesmo arrastando sem sair do lugar, e o teclado também desenha.
 const planta=await frame.evaluate(async()=>{
   const {ligarEditorPlanta}=await import('/hotel/planta-ui.js');let feita;
   const s=motor.sala.dados,antes=s.planta;s.planta={porta:[0,0],mapa:['0000','0000','0000','0000'],dirEntrada:2,alturaParede:3.6};
   const ed=ligarEditorPlanta({motor,avisar(){},aplicarPlanta:p=>feita=p});ed.abrir();
   const painel=document.querySelector('#editor-planta'),g=painel.querySelector('canvas'),r=g.getBoundingClientRect();
   painel.querySelector('[data-ferr=subir]').click();
   const achar=()=>{for(let y=r.top+3;y<r.bottom;y+=3)for(let x=r.left+3;x<r.right;x+=3){g.onpointermove({clientX:x,clientY:y});if(painel.querySelector('.planta-info').textContent.includes('Casa (2, 2)'))return [x,y+6];}};
   const [x,y]=achar();g.setPointerCapture=()=>{};
   g.onpointerdown({pointerId:1,clientX:x,clientY:y});for(const d of [1,2,3])g.onpointermove({clientX:x+d,clientY:y});g.onpointerup({});
   painel.querySelector('[data-ferr=apagar]').click();
   for(const key of ['ArrowRight',' '])g.onkeydown({key,preventDefault(){},stopPropagation(){}});
   painel.querySelector('[data-acao=aplicar]').click();s.planta=antes;
   return feita.mapa;
 });
 assert.deepEqual(planta,['0000','0000','001x','0000']);
 // O CDN não deixa outros sites lerem os desenhos: eles precisam estar em docs/hotel/desenhos, com o nome que o jogo pede.
 assert.ok(desenhos.length>0&&desenhos.every(u=>u.startsWith('https://hotel.test/hotel/desenhos/')),'desenhos vêm do próprio site');
 const faltam=await frame.evaluate(async()=>{const r=[];for(const n of ['furni/sofa_silo','furni/exe_chair','roupas/hh_human_body','roupas/acc_chest_M_fish'])if(!(await fetch('/assets/'+n+'.nitro').catch(()=>({}))).ok)r.push(n);return r;});
 assert.deepEqual(faltam,[],'desenhos existem no site');
 assert.deepEqual(erros,[]);
 console.log('Web: fila, reunião, liberdade, quadro, projeto, menções e salas online conferidos.');
} finally { await browser.close(); }
