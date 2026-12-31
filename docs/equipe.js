'use strict';

function contatosHotel(){
  return guestSession ? [] : C.agentesParaHotel(S.agents,S.settings.team.participantes || []);
}
function saldoQuarto(id){ return livres.get(id)?.saldo; }
function mencionarHotel(texto,sala,autor){
  if (guestSession) return;
  const todos = /^@todos\b/i.test(texto);
  const agentes = agentesCadastrados().filter(a=>a.status !== 'pausado');
  const quem = todos ? agentes : [C.agentePorMencao(texto,agentes)?.agente].filter(Boolean);
  for (const a of quem) {
    const pedido = { id:C.uid(), tipo:'@'+a.name, sala, deNome:autor,
      texto:todos ? texto.replace(/^@todos\b/i,()=> '@'+a.name) : texto };
    if (todos || !document.getElementById('hotelFrame').contentWindow.agentesQuarto) receberPedidoHotel(pedido);
    if (apiFor(a)) enfileirarParaAgente(a,{texto:pedido.texto,hotel:true,sala});
  }
}

// Só os pedidos individuais voltam após recarregar. Projetos e reuniões precisam da sessão aberta.
const grupos = [], ativos = new Set(), livres = new Map();
let pastaProjeto, projetoAtual;
function equipeAtiva(){ return agentesCadastrados().filter(a => a.status !== 'pausado' && apiFor(a)); }
function quartoAberto(){ return document.getElementById('hotelFrame')?.contentWindow.motor?.sala?.dados; }
function filaGlobal(){
  return grupos.concat(agentesCadastrados().flatMap(a => (a.fila || []).map(item =>
    ({ quem:[a], item, texto:item.texto, criado:item.criado || 0, sala:item.sala }))))
    .sort((a,b) => Number(!!b.item?.forcado)-Number(!!a.item?.forcado) || a.criado-b.criado);
}
function despachar(){
  // Um grupo à espera reserva a vez de cada participante, sem bloquear os demais.
  const antes = new Set();
  for (const p of filaGlobal()) {
    const livre = (!p.sala || p.sala === quartoAberto()?.id) &&
      p.quem.every(a => !antes.has(a.id) && !ocupadoAgente[a.id] && a.status !== 'pausado' && (!a.filaPausada || p.item?.forcado) && apiFor(a));
    p.quem.forEach(a => antes.add(a.id));
    if (!livre) continue;
    if (p.item) {
      const a = p.quem[0];
      a.fila = C.filaRemover(a.fila, p.item.id);
      executarItemFila(a,p.item);
    } else {
      grupos.splice(grupos.indexOf(p),1);
      ativos.add(p);
      p.quem.forEach(a => ocupadoAgente[a.id] = true);
      p.executar(p).then(p.ok,p.falha).finally(()=>soltar(p));
    }
  }
}
function soltar(p){
  if (!ativos.delete(p)) return;
  p.quem.forEach(a => ocupadoAgente[a.id] = false);
  despachar();
  if (screen === 'agentes') render();
}
function interromper(p){
  const i = grupos.indexOf(p);
  if (i >= 0) grupos.splice(i,1);
  p.cancelado = true;
  p.falha(new Error('Trabalho interrompido.'));
  soltar(p);
  despachar();
}
function conferirTurno(p){
  if (p.cancelado || (p.sala && quartoAberto()?.id !== p.sala)) throw new Error('Trabalho interrompido ou quarto alterado.');
}
function emGrupo(quem,texto,executar,sala){
  if (guestSession || !quem.length) return Promise.reject(new Error('Configure um agente com provedor e chave.'));
  return new Promise((ok,falha) => {
    grupos.push({quem,texto,sala,executar,ok,falha,criado:Date.now()});
    despachar();
  });
}
function filaHtml(){
  const itens = [...ativos,...filaGlobal()];
  return '<div class="card"><b>Fila global</b>'+ (itens.length ? itens.map(p =>
    '<p>'+(ativos.has(p)?'Em andamento':'Aguardando')+' · '+esc(p.quem.map(a=>a.name).join(', '))+
    ' · '+esc(p.item?.direta ? 'Mensagem direta' : p.texto.slice(0,110))+'</p>').join('') : '<p>Sem pedidos na fila.</p>')+
    (projetoAtual ? '<button class="chip" onclick="interromper(projetoAtual)">Interromper projeto</button>' : '')+'</div>';
}
async function discutir(p,pauta,falar){
  const ata = [], lider = p.quem.find(a=>/gerente/i.test(a.role)) || p.quem[0];
  for (const a of [...p.quem,...p.quem,lider]) {
    conferirTurno(p);
    const instrucao = ata.length < p.quem.length ? 'Dê sua opinião.' : ata.length < p.quem.length*2 ? 'Responda aos colegas.' : 'Conclua com decisões e responsáveis.';
    const texto = await callApi(a,pauta,'Reunião pública do Hotel. Apenas discuta, sem executar ações. '+instrucao+
      ' Até 400 caracteres. Pauta: '+pauta+'\n'+JSON.stringify(ata),{semContexto:true});
    conferirTurno(p);
    falar(a.id,texto);
    ata.push({agente:a.name,funcao:C.roleLabel(a.role),texto});
  }
  const conclusao = ata.pop().texto;
  if (!p.livre) receberReuniaoQuartoHotel({id:C.uid(),pauta,opinioes:ata,conclusao,sala:p.sala,participantes:p.quem.map(a=>a.name),em:Date.now()});
  return conclusao;
}
function reuniaoAoVivo(pauta,ids,falar){
  const quem = equipeAtiva().filter(a=>ids.includes(a.id));
  if (quem.length !== ids.length) return Promise.reject(new Error('Configure provedor e chave para cada participante.'));
  return emGrupo(quem,'Reunião · '+pauta,p=>discutir(p,pauta,falar),quartoAberto()?.id);
}
function alternarQuarto(id){
  if (livres.delete(id)) {
    for (const p of [...ativos,...grupos]) if (p.livre && p.sala === id) interromper(p);
  } else if (equipeAtiva().length && !equipeAtiva().some(a=>a.filaPausada)) livres.set(id,{saldo:10,ideias:0,executar:0});
}
function lerLista(texto){
  const valor = JSON.parse(texto.trim().replace(/^\x60{3}(?:json)?\s*|\x60{3}$/gi,''));
  if (!Array.isArray(valor)) throw new Error('O agente não devolveu uma lista.');
  return valor;
}
async function pulsoQuarto(){
  if (!livres.size || guestSession || previewMode || screen !== 'escritorio' || document.hidden || ativos.size || filaGlobal().length || Object.values(ocupadoAgente).some(Boolean)) return;
  const quarto = quartoAberto(), livre = livres.get(quarto?.id);
  if (!livre || Date.now() < livre.executar || document.getElementById('hotelFrame').contentDocument.querySelector('#fala input')?.value) return;
  const quem = equipeAtiva();
  if (!quem.length) return livres.delete(quarto.id);
  if (quem.some(a=>a.filaPausada)) return;
  const t = S.tasks.filter(t=>t.quartoLivre === quarto.id && !t.tentada && t.status === 'a fazer' && quem.some(a=>a.id === t.agentId))
    .sort((a,b)=>peso(a)-peso(b) || a.created-b.created)[0];
  if (!t && !livre.saldo) return livres.delete(quarto.id);
  if (!t && Date.now() < livre.ideias) return;
  livre.executar = Infinity;
  try {
    await emGrupo(quem,t?.title || 'Ideias para o quarto',async p=>{
      p.livre = true;
      if (t) {
        t.tentada = true;
        setTaskStatus(t.id,'fazendo');
        const ctx = await pedirAoHotel('hotel-quarto-contexto',{});
        conferirTurno(p);
        if (!ctx?.contexto) throw new Error('Sem contexto do quarto.');
        const resultado = await trabalharComQuarto(quem.find(a=>a.id === t.agentId),{texto:t.title,turno:p},1,t.title+'\n'+ctx.contexto);
        conferirTurno(p);
        registrar(t,resultado);
        setTaskStatus(t.id,'revisão');
        return;
      }
      livre.ideias = Date.now()+600000;
      const limite = Math.min(2,livre.saldo), feitas = new Set(S.tasks.map(t=>t.title.toLowerCase()));
      const pauta = 'Como melhorar este quarto? Móveis: '+quarto.moveis.slice(0,60).map(m=>m.classe).join(', ');
      const decisao = quem.length > 1 ? await discutir(p,pauta,()=>{}) : pauta;
      conferirTurno(p);
      const lista = await callApi(quem[0],pauta,decisao+'\nProponha até '+limite+
        ' tarefas de decoração sem executar. Só JSON [{"titulo":"...","responsavel":"nome"}] ou []. Equipe: '+
        quem.map(a=>a.name).join(', ')+'\nNão repita: '+[...feitas].slice(-80).join('; '),{semContexto:true});
      conferirTurno(p);
      let criadas = 0;
      for (const ideia of lerLista(lista).slice(0,limite)) {
        const titulo = String(ideia?.titulo || '').trim().slice(0,200);
        if (!titulo || feitas.has(titulo.toLowerCase())) continue;
        const a = quem.find(a=>a.name === ideia.responsavel) || quem[0];
        const [nova] = C.tarefasLiberdade(pauta,a,[titulo],'ia');
        nova.quartoLivre = quarto.id;
        S.tasks.push(nova); feitas.add(titulo.toLowerCase()); criadas++;
      }
      livre.saldo -= Math.max(1,criadas);
      save(); render();
    },quarto.id);
  } catch(e) {
    if (t) { registrar(t,e.message); setTaskStatus(t.id,'a fazer'); }
    livres.delete(quarto.id); toast(e.message);
  } finally { livre.executar = Date.now()+20000; }
}
setInterval(pulsoQuarto,2000);

function peso(t){ return ({Alta:0,Normal:1,Baixa:2})[t.prioridade] ?? 1; }
function registrar(t,texto){
  (t.historico ||= []).push({em:Date.now(),texto:String(texto).slice(0,2000)});
  t.updatedAt = Date.now();
}
function resumoCartao(t){
  const vencida = t.prazo && t.status !== 'concluída' && new Date(t.prazo+'T23:59:59') < new Date();
  return '<p>'+esc([t.prioridade || 'Normal',t.etiquetas,t.prazo].filter(Boolean).join(' · '))+
    (vencida ? ' · <b style="color:var(--danger)">Em atraso</b>' : '')+'</p>'+
    '<button class="chip" onclick="editarCartao(this.dataset.id)" data-id="'+esc(t.id)+'">Notas e histórico</button>';
}
function editarCartao(id){
  const t = S.tasks.find(x=>x.id === id);
  if (!t) return;
  showModal('<form id="cartao"><h2>'+esc(t.title)+'</h2><p>'+esc(t.desc || '')+'</p>'+
    '<label>Notas<textarea name="notas" maxlength="4000">'+esc(t.notas || '')+'</textarea></label>'+
    '<label>Etiquetas<input name="etiquetas" maxlength="150" value="'+esc(t.etiquetas || '')+'"></label>'+
    '<label>Prioridade<select name="prioridade">'+['Alta','Normal','Baixa'].map((v,i)=>
      '<option '+(peso(t) === i ? 'selected' : '')+'>'+v+'</option>').join('')+'</select></label>'+
    '<label>Prazo<input type="date" name="prazo" value="'+esc(t.prazo || '')+'"></label>'+
    '<label>Comentário<textarea name="comentario" maxlength="1500"></textarea></label>'+
    '<button class="btn-lime">Salvar neste navegador</button> <button type="button" class="btn" onclick="closeModal()">Fechar</button>'+
    '<h3>Histórico</h3>'+[...(t.historico || [])].reverse().map(h=>
      '<p>'+new Date(h.em).toLocaleString('pt-BR')+' · '+esc(h.texto)+'</p>').join('')+'</form>');
  document.getElementById('cartao').onsubmit = ev=>{
    ev.preventDefault();
    for (const [k,v] of new FormData(ev.target)) {
      if (k === 'comentario') { if (v.trim()) registrar(t,'Comentário · '+v); }
      else if ((t[k] || '') !== v) { t[k] = v; registrar(t,k+' · '+(v || 'removido')); }
    }
    save(); closeModal(); render();
  };
}
async function criarProjeto(){
  const pedido = document.getElementById('objetivo-projeto').value.trim(), pasta = pastaProjeto;
  if (!pasta || !pedido || projetoAtual || guestSession) return toast('Selecione uma pasta e informe o objetivo.');
  const quem = equipeAtiva(), nome = 'entrega-'+crypto.randomUUID();
  if (!quem.length) return toast('Configure um agente com provedor e chave.');
  const relatar = texto=>{ S.projeto.andamento = texto; save(); if (screen === 'agentes') render(); };
  try {
    if (await pasta.requestPermission({mode:'readwrite'}) !== 'granted') return toast('A pasta precisa permitir gravação.');
    if (pasta !== pastaProjeto || projetoAtual) return;
    const trabalho = emGrupo(quem,'Projeto · '+pedido,async p=>{
      projetoAtual = p;
      relatar('Dividindo arquivos · '+nome);
      const plano = lerLista(await callApi(quem[0],pedido,'Planeje uma entrega web para '+pedido+
        '. Só JSON [{"arquivo":"index.html","objetivo":"..."}]. Máximo 10 arquivos na raiz, HTML, CSS, JS ou JSON.'));
      conferirTurno(p);
      const nomes = plano.map(x=>x.arquivo);
      if (!nomes.includes('index.html') || nomes.length > 10 ||
          nomes.some(n=>typeof n !== 'string' || !/^[\w-]+\.(html|css|js|json)$/.test(n) || !C.arquivoTextoSeguro(n)) ||
          new Set(nomes.map(n=>n.toLowerCase())).size !== nomes.length) throw new Error('Plano inválido ou arquivos repetidos.');
      const saida = await pasta.getDirectoryHandle(nome,{create:true}), arquivos = {};
      let parecer = '';
      for (let rodada=1; rodada<=3; rodada++) {
        conferirTurno(p);
        const versao = await saida.getDirectoryHandle('versao-'+rodada,{create:true});
        for (const [i,x] of plano.entries()) {
          conferirTurno(p);
          const a = quem[i % quem.length];
          relatar('Rodada '+rodada+' · '+a.name+' · '+x.arquivo);
          const codigo = (await callApi(a,pedido,'Entregue só o conteúdo de '+x.arquivo+' sem cercas Markdown. Pedido: '+pedido+
            '\nPlano: '+JSON.stringify(plano)+'\nRevisão: '+parecer+'\nVersão atual: '+JSON.stringify(arquivos).slice(0,24000))).trim();
          conferirTurno(p);
          if (!codigo || codigo.length > 100000) throw new Error('Resposta vazia ou grande demais para '+x.arquivo);
          arquivos[x.arquivo] = codigo;
          const arquivo = await versao.getFileHandle(x.arquivo,{create:true});
          const fluxo = await arquivo.createWritable();
          try { conferirTurno(p); await fluxo.write(codigo); conferirTurno(p); await fluxo.close(); }
          catch(e) { await fluxo.abort().catch(()=>{}); throw e; }
        }
        conferirTurno(p);
        const erros = testarEntrega(arquivos);
        relatar('Rodada '+rodada+' · revisão de '+quem.at(-1).name);
        parecer = await callApi(quem.at(-1),pedido,'Revise sem executar. Responda APROVADO ou explique as correções. Pedido: '+pedido+
          '\nTestes estáticos: '+JSON.stringify(erros)+'\n'+JSON.stringify(arquivos).slice(0,40000));
        conferirTurno(p);
        const aprovado = !erros.length && /^APROVADO[.!]?$/i.test(parecer.trim());
        parecer = [...erros,parecer].join('\n');
        relatar(nome+'/versao-'+rodada+' · '+(aprovado ? 'Aguardando sua aprovação' : 'Pendente · '+parecer.slice(0,500)));
        if (aprovado) break;
      }
    });
    if (!projetoAtual) {
      projetoAtual = grupos.find(p=>p.quem === quem);
      relatar('Projeto na fila');
    }
    await trabalho;
  } catch(e) { relatar(e.message); toast(e.message); }
  finally { if (projetoAtual?.quem === quem) projetoAtual = null; save(); render(); }
}
function testarEntrega(arquivos){
  const erros = [];
  for (const [nome,codigo] of Object.entries(arquivos)) {
    if (nome.endsWith('.json')) try { JSON.parse(codigo); } catch { erros.push(nome+' inválido'); }
    if (!nome.endsWith('.html')) continue;
    const molde = document.createElement('template');
    molde.innerHTML = codigo;
    if (!molde.content.textContent.trim() && !molde.content.querySelector('canvas,img,svg')) erros.push(nome+' vazio');
    for (const tag of molde.content.querySelectorAll('script[src],link[rel=stylesheet][href]')) {
      const alvo = (tag.getAttribute('src') || tag.getAttribute('href') || '').replace(/^\.\//,'').split(/[?#]/)[0];
      if (!Object.hasOwn(arquivos,alvo)) erros.push(nome+' depende de '+alvo+' ausente');
    }
  }
  return erros;
}
