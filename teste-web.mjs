import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
 const page=await browser.newPage();
 // A rotina de tempo livre sorteia ações sozinha e disputaria os bonecos e os móveis com as conferências abaixo.
 await page.addInitScript(()=>{const agendar=window.setTimeout.bind(window);window.setTimeout=(f,...r)=>f?.name==='rotinaLivreAgentes'?0:agendar(f,...r);});
 const erros=[];
 page.on('pageerror',e=>erros.push(e.message));
 const servir=r=>{
 const u=new URL(r.request().url());
 if(u.host!=='hotel.test')return r.abort();
 const file=path.resolve('docs','.'+u.pathname);
 if(!file.startsWith(path.resolve('docs')+path.sep))return r.abort();
 return r.fulfill({path:file});
 };
 await page.route('**/*',servir);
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
   go('projeto');const input=document.querySelector('#objetivo-projeto');input.value='teste';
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
   // Um de cada vez: andando juntos, um pode tapar a passagem do outro, que aí desiste de sentar.
   await agentesQuarto.viverAcaoLivre(motor,a,'passeio',null);await agentesQuarto.viverAcaoLivre(motor,b,'chao',null);limpo=!bia.noChao;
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
 // Painel: abas juntas, tarefa nova, busca, executar sem o hotel aberto, limpar sem voltar da Sala e equipe pronta.
 const painel=await (await browser.newContext()).newPage();painel.on('pageerror',e=>erros.push(e.message));await painel.route('**/*',servir);
 await painel.goto('https://hotel.test/index.html',{waitUntil:'domcontentloaded'});
 await painel.evaluate(async()=>{
   const check=(ok,msg)=>{ if(!ok) throw Error(msg); }, mandou=[];
   const esperar=async(cond,msg)=>{ for(let i=0;i<200&&!cond();i++)await new Promise(r=>setTimeout(r,10)); check(cond(),msg); };
   S.agents=['Ana','Bia'].map((name,i)=>({name,id:'p'+i,role:'Programador',status:'ativo',cadastrado:true,provedor:'openai',fila:[],platform:'chatgpt',slot:i+1}));
   S.tasks=[];S.settings.keys.openai='mock';syncNow=()=>{};publishPresence=()=>{};callApi=async a=>{mandou.push(a.name);return 'feito';};
   for (const g of GRUPOS) for (const [tela] of g.telas) if (tela!=='escritorio') { go(tela); check((g.telas.length<2||document.querySelector('.abas [aria-current]'))&&document.querySelector('#nav .on').textContent.includes(g.nome),'aba '+tela); }
   const criar=(title,agentId,prioridade='Normal')=>{ go('tarefas');editarCartao(null);const f=document.querySelector('#cartao');Object.assign(f.elements.title,{value:title});f.elements.agentId.value=agentId;f.elements.prioridade.value=prioridade;f.requestSubmit(); };
   criar('Página inicial','p0','Baixa');criar('Botão','p0','Alta');criar('Sem dono','');
   check(S.tasks.length===3&&S.tasks.every(t=>t.status==='a fazer'),'criou');
   const vistos=()=>[...document.querySelectorAll('.kanban-card')].filter(c=>!c.hidden).length;
   const busca=document.querySelector('#buscaTarefas');busca.value='pagina';busca.oninput();check(vistos()===1,'busca sem acento '+vistos());
   render();check(vistos()===1,'a busca continua depois de redesenhar');filtroTarefas.termo='';filtroTarefas.quem='';render();check(vistos()===1,'sem responsável');filtroTarefas.quem='*';
   S.tasks.push({id:'prop',title:'proposta',agentId:'p1',status:'a fazer',aguardandoAprovacao:true,created:1});
   executarPendentes();executarPendentes();
   await esperar(()=>S.tasks.filter(t=>t.status==='revisão').length===2,'executou');
   check(mandou.join()==='Ana,Ana','uma vez cada, e proposta não aprovada fica de fora: '+mandou);
   check(S.tasks.find(t=>t.id==='prop').status==='a fazer','proposta parada');
   const id=S.tasks[0].id;setTaskStatus(id,'concluída');limparConcluidas();check(S.tasks.length===4,'pergunta antes');document.querySelector('#confirma').click();
   check(S.tasks.length===3,'limpou');mergeRemote([],[{id,titulo:'volta?',status:'concluida',atualizado:new Date().toISOString()}],[],[],[]);check(S.tasks.length===3,'não volta da Sala');
   const havia=S.agents.length;for (const vez of [1,2]) { equipePronta();criarEquipe(0);closeModal();check(S.agents.length===havia+4,vez+'ª equipe '+S.agents.length); }
   check(new Set(S.agents.map(a=>a.platform+a.slot)).size===S.agents.length&&S.agents.every(a=>C.ROLES.includes(a.role)),'espaços e funções');
   check(C.semEmoji('\u{1F44B} Oi \u{1F618} tudo bem? \u{1F389}\n- \u2705 pronto\n1. \u26A0\uFE0F \u{1F680} feito\nfim \u2192 2 \u00D7 3')==='Oi tudo bem?\n- pronto\n1. feito\nfim \u2192 2 \u00D7 3','emoji');
 });
 // Gerente: plano aprovado antes de executar, etapas em ordem, reserva, consumo, autonomia e comandos. Só a internet é de mentira.
 const gerente=await (await browser.newContext()).newPage();gerente.on('pageerror',e=>erros.push(e.message));await gerente.route('**/*',servir);
 await gerente.goto('https://hotel.test/index.html',{waitUntil:'domcontentloaded'});
 await gerente.evaluate(async()=>{
   const check=(ok,msg)=>{ if(!ok) throw Error(msg); }, q=s=>document.querySelector(s);
   const esperar=async(cond,msg)=>{ for(let i=0;i<300&&!cond();i++)await new Promise(r=>setTimeout(r,10)); check(cond(),msg); };
   const bloco='Montei um plano.\n[PLANO]\n{"titulo":"Loja \u{1F680}","resumo":"Vender","etapas":[{"titulo":"Página","descricao":"HTML","responsavel":"@caio","criterio":"abre"},{"titulo":"Revisar","responsavel":"Clara"},{"titulo":"Sobra"}],"riscos":["prazo"],}\n[/PLANO]';
   const lido=C.extrairPlano(bloco);check(lido.titulo==='Loja'&&lido.etapas.length===3&&lido.etapas[0].responsavel==='caio'&&lido.riscos[0]==='prazo','leu o plano');
   check(C.semPlano(bloco)==='Montei um plano.'&&!C.extrairPlano('sem plano')&&C.extrairPlano('[PLANO]\n# Obra\n1. Medir\n- Pintar\n[/PLANO]').etapas.length===2,'texto solto');
   check(C.pedidoGrande('Crie um site com login, carrinho e painel')&&!C.pedidoGrande('Oi, tudo bem com você?')&&!C.pedidoGrande('Troque a cor do botão'),'pedido grande');
   syncNow=()=>{};publishPresence=()=>{};S.tasks=[];Object.assign(S.settings.keys,{openai:'a',groq:'b'});
   S.agents=[['Clara','Gerente'],['Caio','Programador']].map(([name,role],i)=>({name,role,id:'g'+i,status:'ativo',cadastrado:true,origem:'cadastro',provedor:'openai',modelosReserva:'openai:',provedorReserva:'groq',fila:[],passos:[],platform:'chatgpt',slot:i+1}));
   const fala=()=>S.messages.findLast(m=>m.from==='agent').text;
   const pedidos=[];let responder=()=>'feito',falha=0;
   httpReq=async(m,url,h,corpo)=>{ pedidos.push({url,corpo}); if(falha&&url.includes('openai.com')) return {ok:false,status:falha,text:'{}'};
     return {ok:true,status:200,text:JSON.stringify({choices:[{message:{content:responder(corpo)}}],usage:{total_tokens:50}})}; };
   const [clara,caio]=S.agents,livre=()=>!Object.values(ocupadoAgente).some(Boolean)&&!ativos.size;
   responder=()=>bloco;dispatchMission('Crie um site completo com login, carrinho e painel');
   await esperar(()=>q('#plano'),'abre o plano');await esperar(livre,'gerente livre');
   check(pedidos.length===1&&!S.tasks.length&&fala()==='Montei um plano.','ninguém começa antes da aprovação');
   check(pedidos[0].corpo.includes('[PLANO]')&&S.consumo.agentes.g0.tokens===50,'instrução e consumo');
   // Ajuste: volta uma versão nova no lugar da antiga
   q('#plano').elements.obs.value='sem sobra';q('#ajustarPlano').click();await esperar(()=>S.planos.length===2&&q('#plano'),'nova versão');await esperar(livre,'livre');
   check(S.planos[1].estado==='rejeitado'&&S.planos[0].pedido.startsWith('Crie um site')&&pedidos[1].corpo.includes('sem sobra'),'ajuste');
   // Aprovar: em ordem, só o que foi incluído, e a segunda etapa recebe o que a primeira entregou. O provedor cai e a reserva atende.
   falha=429;responder=()=>'resultado '+pedidos.length;q('#plano').elements.incluir2.checked=false;q('#plano').requestSubmit();
   executarPlano(S.planos[0].id);await esperar(()=>S.planos[0].estado==='concluído','concluiu: '+S.planos[0].aviso);
   check(S.tasks.map(t=>t.title+t.agentId+t.status).join()==='Páginag1revisão,Revisarg0revisão','etapas '+JSON.stringify(S.tasks.map(t=>t.title+t.status)));
   const certos=pedidos.slice(2).filter(p=>!p.url.includes('openai.com'));check(pedidos.length===6&&certos.length===2&&certos[1].corpo.includes('resultado 4'),'reserva e contexto '+pedidos.length);
   check(!pendentesProntas([{status:'a fazer',agentId:'g1',planoId:'x'}],new Set(['g1'])).length,'etapa do plano não sai fora de ordem');
   // Chave errada não vai para a reserva, e a etapa que falha para o plano ali.
   falha=401;pedidos.length=0;S.planos.unshift({id:'p2',gerente:'g0',pedido:'x',titulo:'Dois',resumo:'',riscos:[],estado:'revisar',etapas:[{titulo:'A',descricao:'',responsavel:'Caio'},{titulo:'B',descricao:'',responsavel:'Caio'}]});
   check(comandoEquipe(':aprovar')&&!comandoEquipe('aprovar isso'),'comando');await esperar(()=>planoPorId('p2').estado==='parado','parou');
   check(pedidos.length===1&&S.tasks.find(t=>t.title==='B').status==='a fazer','não seguiu');
   falha=0;go('agentes');check(q('.plano').textContent.includes('0 de 2'),'cartão');executarPlano('p2');await esperar(()=>planoPorId('p2').estado==='concluído','continuou');
   check(S.tasks.filter(t=>t.planoId==='p2').length===2,'continuar não duplica tarefa');
   // Supervisionado: sem o meu sim, o quarto não muda.
   let obras=0;pedirAoHotel=async tipo=>{ if(tipo==='hotel-quarto-executar'){obras++;return {ok:true,fala:'pronto',resultado:'ok'};} return {contexto:'mapa'}; };
   caio.autonomia='supervisionado';responder=()=>obras?'acabei':'Vou mexer.\n[QUARTO][{"op":"girar"}][/QUARTO]';
   for (const [botao,fim,n] of [['','Você não autorizou',0],['sim','acabei',1]]) {
     enfileirarParaAgente(caio,{texto:'mude o quarto'});await esperar(()=>q('dialog'),'pergunta');check(q('dialog').matches(':modal'),'por cima do hotel');
     q('dialog button[value="'+botao+'"]').click();await esperar(livre,'livre');check(obras===n&&fala().includes(fim),'autonomia '+fala());
   }
   // :forcar passa na frente de quem está ocupado; :parar solta todo mundo.
   caio.autonomia='';const ordem=[];httpReq=(m,url,h,corpo)=>new Promise(()=>ordem.push(corpo.includes('urgente')?'urgente':'comum'));
   enfileirarParaAgente(caio,{texto:'comum'});await esperar(()=>ordem.length===1,'começou');comandoEquipe(':forcar @Caio urgente');await esperar(()=>ordem.length===2,'forçou');
   check(ordem[1]==='urgente','na frente '+ordem);comandoEquipe(':parar');check(livre(),'parou todos');
   q('#limiteTokens')||go('agentes');q('#limiteTokens').value='100';salvarLimite();check(limiteAtingido()&&q('#app').textContent.includes('Limite atingido'),'limite');
   const antes=ordem.length;criarTarefasLiberdade(clara,'objetivo',true);check(ordem.length===antes,'liberdade respeita o limite');
   S.consumo.dia='2001-01-01';check(!limiteAtingido(),'zera no outro dia');
   agentModal('g1');q('#f_autonomia').value='autonomo';q('#f_reserva').value='';saveAgent();check(caio.autonomia==='autonomo'&&caio.provedorReserva==='','salva o agente');
 });
 assert.deepEqual(erros,[]);
 console.log('Web: fila, reunião, liberdade, quadro, projeto, menções e salas online conferidos.');
} finally { await browser.close(); }
