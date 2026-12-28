'use strict';
/* fichas, eventos e inicialização */
const closeSheet = () => { $('#drawer').hidden = true; render(); };
const openSheet = html => { $('#sheet').innerHTML = `<div class="actions"><button data-close>Fechar</button></div>` + html; $('#drawer').hidden = false; $('#sheet').scrollTop = 0; };
const val = id => $('#'+id).value.trim();
const field = (id, lab, value, type='text') => `<label>${lab}<input id="${id}" type="${type}" value="${esc(value)}"></label>`;
const select = (id, lab, list, value, blank) => `<label>${lab}<select id="${id}">${opts(list, value, blank)}</select></label>`;
const donos = () => S.config.donos || ['Eu'];

function contactSheet(id){
  const c = byId(id) || {id:'', estagio:'novo', segmento:'Lead', canal:'instagram', prioridade:'media', atividades:[], qual:{}};
  const q = c.qual || {}, money = c.valor != null ? (c.valor/100).toFixed(2).replace('.',',') : '';
  openSheet(`<h2>${id ? esc(c.nome) : 'Novo contato'}</h2>${c.conferir ? `<p>${chip('conferir','warn')} ${esc(c.conferir)}</p>` : ''}
  <form id="cForm" data-id="${esc(id||'')}">
  <div class="grid">${field('nome','Nome',c.nome)}${field('contato','Contato (@, telefone, e-mail)',c.contato)}${select('estagio','Estágio',STAGES,c.estagio)}${select('segmento','Segmento',SEGMENTS,c.segmento)}
  ${select('prioridade','Prioridade',['alta','media','baixa'],c.prioridade)}${select('canal','Canal',['instagram','whatsapp','email','outro'],c.canal)}${select('produto','Produto',PRODUCTS,c.produto,'—')}${field('valor','Valor (R$)',money)}
  ${select('status_cliente','Status do cliente',[['lead','Lead'],['ativo','Cliente ativo'],['ex','Ex-cliente']],c.status_cliente||'lead')}${field('vencimento','Vencimento do Plano',c.vencimento,'date')}${field('origem','Origem',c.origem)}${field('campanha','Campanha',c.campanha)}
  ${field('motivo_perda','Motivo de perda (se pausado)',c.motivo_perda)}${field('ultimo_contato','Último contato',c.ultimo_contato,'date')}</div>
  <label class="full">Projeto<input id="projeto" value="${esc(c.projeto)}"></label><label class="full">Oferta<input id="oferta" value="${esc(c.oferta)}"></label>
  <label class="full">Notas<textarea id="notas">${esc(c.notas)}</textarea></label>
  <fieldset><legend>Qualificação para o Plano</legend><div class="grid">${field('q_musicas','Músicas prontas',q.musicas??'','number')}${field('q_ouvintes','Ouvintes mensais',q.ouvintes??'','number')}${field('q_distrib','Distribuidora',q.distribuidora)}${field('q_faixa','Investimento possível',q.faixa)}${select('q_cond','Tem condição para o Plano?',[['sim','Sim'],['nao','Não']],q.condicao,'Não sei')}${field('q_obj','Objetivo em 12 meses',q.objetivo)}</div></fieldset>
  <div id="dupWarn" class="note"></div><div class="actions"><button class="primary">Salvar</button>${id ? `<button type="button" data-sale="${esc(id)}">Registrar venda</button><button type="button" data-newtask="${esc(id)}">Nova tarefa</button><button type="button" data-trash="${esc(id)}">Mover para a lixeira</button>` : ''}</div></form>
  ${id ? `<h2>Tarefas abertas</h2><div class="rows">${openTasks(id).map(taskRow).join('') || '<p class="empty">Nenhuma.</p>'}</div>
  <h2>Vendas</h2>${salesOf(id).filter(s => !hiddenSale(s)).map(s => `<div class="log">${fdate(s.data)} · ${esc(label(PRODUCTS,s.produto))} · ${brl(s.valor)} · ${esc(label(PAY_STATUS,s.status))}</div>`).join('') || '<p class="empty">Nenhuma.</p>'}
  <h2>Histórico</h2><div class="bar"><input id="actText" placeholder="O que aconteceu?" aria-label="Nova nota"><button data-addact="${esc(id)}">Registrar</button></div>${(c.atividades||[]).slice().reverse().map(a => `<div class="log">${fdate(a.data)} · ${esc(a.tipo)}<br>${esc(a.texto)}</div>`).join('')}` : ''}`);
}
function readContact(old){
  const c = {...old};
  ['nome','contato','estagio','segmento','prioridade','canal','produto','status_cliente','vencimento','origem','campanha','motivo_perda','ultimo_contato','projeto','oferta','notas'].forEach(k => c[k] = val(k));
  c.valor = toCents(val('valor'));
  const num = id => val(id) === '' ? null : Number(val(id));
  c.qual = {musicas:num('q_musicas'), ouvintes:num('q_ouvintes'), distribuidora:val('q_distrib'), faixa:val('q_faixa'), condicao:val('q_cond'), objetivo:val('q_obj')};
  return c;
}
async function submitContact(form){
  const id = form.dataset.id, old = byId(id);
  const c = readContact(old || {id: newId('c'), criado: today(), atividades: [], tags: []});
  if (!c.nome) return toast('Escreva o nome.');
  const entering = !old || old.estagio !== c.estagio;
  if (entering && c.estagio === 'fechado') { await saveContact({...c, estagio: old ? old.estagio : 'novo'}); return saleSheet(c.id); }
  const err = entering ? stageErrors(c, c.estagio) : [];
  if (err.length) return toast(`Para ir a “${label(STAGES,c.estagio)}” falta: ${err.join(', ')}.`);
  if (!old) { const d = active().find(x => similar(x, c)); if (d && form.dataset.dupOk !== '1') { form.dataset.dupOk = '1'; $('#dupWarn').textContent = `Possível duplicado: ${d.nome} (${similar(d,c)}). Abra o contato existente ou clique Salvar de novo para criar mesmo assim.`; return; } }
  await saveContact(c, old ? 'alterou contato' : 'criou contato');
  toast('Contato salvo.'); closeSheet();
}
async function changeStage(id, stage, select){
  const c = byId(id);
  if (stage === 'fechado') { select.value = c.estagio; return saleSheet(id); }
  const err = stageErrors(c, stage);
  if (err.length) { select.value = c.estagio; contactSheet(id); $('#estagio').value = stage; return toast('Complete antes: ' + err.join(', ') + '.'); }
  await addActivity({...c, estagio: stage}, 'estágio', `${label(STAGES,c.estagio)} → ${label(STAGES,stage)}`);
  render();
}
function saleSheet(id, saleId){
  const c = byId(id), s = S.sales.find(x => x.id === saleId) || {produto: c.produto || suggestProduct(c), valor: c.valor, data: today(), status: 'a_conferir', parcelas: 1};
  openSheet(`<h2>${saleId ? 'Editar venda' : 'Registrar venda'} · ${esc(c.nome)}</h2><form id="sForm" data-id="${esc(id)}" data-sale="${esc(saleId||'')}"><div class="grid">
  ${select('s_prod','Produto',PRODUCTS,s.produto,'Escolher')}${field('s_valor','Valor (R$)', s.valor != null ? (s.valor/100).toFixed(2).replace('.',',') : '')}${field('s_data','Data',s.data,'date')}
  ${select('s_forma','Forma',['Pix','Cartão','Boleto','Outro'],s.forma,'—')}${field('s_parc','Parcelas',s.parcelas||1,'number')}${select('s_status','Situação',PAY_STATUS,s.status)}${select('s_pessoa','PF / PJ',['PF','PJ'],s.pessoa,'—')}</div><div class="actions"><button class="primary">Salvar venda</button></div></form>`);
}
async function submitSale(f){
  const c = byId(f.dataset.id);
  const s = {produto: val('s_prod'), valor: toCents(val('s_valor')), data: val('s_data'), forma: val('s_forma'), parcelas: Number(val('s_parc'))||1, status: val('s_status'), pessoa: val('s_pessoa')};
  if (!s.produto || !(s.valor > 0) || !s.data) return toast('Venda precisa de produto, valor e data.');
  if (!String(c.contato||'').trim()) return toast('Preencha o contato na ficha antes de fechar.');
  const button = f.querySelector('button'); button.disabled = true;
  if (f.dataset.sale) { await put('sales', {...S.sales.find(x => x.id === f.dataset.sale), ...s}); audit('editou venda', c.nome); }
  else await registerSale(c, s);
  toast('Venda salva.'); closeSheet();
}
function taskSheet(cid, preset={}){
  const c = byId(cid);
  openSheet(`<h2>Nova tarefa · ${esc(c.nome)}</h2><form id="tForm" data-id="${esc(cid)}"><div class="grid">${select('t_tipo','Tipo',TASK_TYPES,preset.tipo||'bump')}${select('t_dono','Dono',donos(),preset.dono||$('#actor').value)}${field('t_prazo','Prazo',preset.prazo||today(),'date')}</div>
  <label class="full">O que fazer<input id="t_texto" value="${esc(preset.texto||'')}"></label><div class="actions"><button class="primary">Criar tarefa</button></div></form>`);
}
function doneSheet(tid){
  const t = S.tasks.find(x => x.id === tid), c = byId(t.contact_id);
  openSheet(`<h2>Concluir · ${esc(c.nome)}</h2><p class="note">${esc(t.texto)}</p><form id="dForm" data-id="${esc(tid)}">
  <label class="full">Resultado<input id="d_res" placeholder="Ex.: enviei, respondeu, pagou"></label>
  <label class="full">Mover para o estágio<select id="d_est">${opts(STAGES.filter(s => s[0]!=='fechado'), '', 'Manter ' + label(STAGES,c.estagio))}</select></label>
  <fieldset><legend>Próximo passo</legend><div class="grid">${select('d_tipo','Tipo',TASK_TYPES,'bump')}${field('d_prazo','Prazo',addDays(today(), slaDays(c.estagio) || 3),'date')}</div><label class="full">O que fazer (vazio = nenhum)<input id="d_texto"></label></fieldset>
  <div class="actions"><button class="primary">Concluir tarefa</button></div></form>`);
}
async function submitDone(f){
  const t = S.tasks.find(x => x.id === f.dataset.id), res = val('d_res'), stage = val('d_est');
  let c = byId(t.contact_id);
  if (!res) return toast('Escreva o resultado.');
  if (stage) { const err = stageErrors(c, stage); if (err.length) return toast('Para esse estágio falta: ' + err.join(', ') + '.'); c = {...c, estagio: stage}; }
  const next = val('d_texto'), tipo = val('d_tipo'), prazo = val('d_prazo');
  f.querySelector('button').disabled = true;
  await put('tasks', {...t, status:'feita', resultado: res, feita_em: today()});
  await addActivity(c, 'tarefa', `${t.texto} → ${res}`, t.tipo !== 'onboarding');
  if (next) await put('tasks', {id: newId('t'), contact_id: c.id, tipo, dono: t.dono, prazo, texto: next, status:'aberta'});
  closeSheet();
}
function messageSheet(tid){
  const t = S.tasks.find(x => x.id === tid), c = byId(t.contact_id);
  openSheet(`<h2>Texto para ${esc(c.nome)}</h2><p class="note">${esc(c.contato || 'sem contato')} · Nada sai sem aprovação do texto exato. Mudou uma letra, aprova de novo.</p>
  <form id="mForm" data-id="${esc(tid)}"><textarea id="m_text" style="min-height:180px" aria-label="Mensagem">${esc(t.mensagem)}</textarea>
  <div class="actions"><button type="button" data-msgsave="draft">Salvar rascunho</button><button type="button" class="primary" data-msgsave="ok">Aprovar este texto</button><button type="button" data-copy ${t.aprovado?'':'disabled'}>Copiar</button><button type="button" data-sent ${t.aprovado?'':'disabled'}>Registrar como enviada</button></div></form>`);
  $('#m_text').addEventListener('input', () => document.querySelectorAll('[data-copy],[data-sent]').forEach(b => b.disabled = true));
}

async function download(name, text){
  const d = await window.claude?.use('downloads');
  if (!d) return toast('Download indisponível nesta visualização.');
  try { await d.save({filename: name, data: text}); } catch { toast('Download cancelado.'); }
}
function exportCsv(){
  const cols = ['nome','contato','segmento','estagio','produto','valor','prioridade','vencimento','origem','campanha','projeto','oferta','notas'];
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g,'""')}"`; };
  download(`contatos-${today()}.csv`, '\ufeff' + [cols.join(';'), ...active().map(c => cols.map(k => cell(k==='valor' && c.valor!=null ? (c.valor/100).toFixed(2).replace('.',',') : c[k])).join(';'))].join('\n'));
}
async function capture(){
  const lines = val('capture').split('\n').map(l => l.split(';').map(x => x.trim())).filter(l => l[0]);
  if (!lines.length) return toast('Cole ao menos uma linha.');
  const origem = val('capOrig'), campanha = val('capCamp'), skipped = [];
  $('#capture').value = ''; let n = 0;
  for (const [nome, contato='', nota=''] of lines) {
    const c = {id: newId('c'), nome, contato, notas: nota, segmento:'Lead', estagio:'a_abordar', canal: contato.startsWith('@') ? 'instagram' : 'whatsapp', prioridade:'media', origem, campanha, criado: today(), atividades: [], tags: [], qual: {}};
    if (active().some(x => similar(x, c))) { skipped.push(nome); continue; }
    await saveContact(c, 'capturou lead');
    await put('tasks', {id: newId('t'), contact_id: c.id, tipo:'abordar', dono: $('#actor').value, prazo: today(), texto: 'Primeira abordagem', status:'aberta'}); n++;
  }
  toast(`${n} lead(s) adicionados.${skipped.length ? ' Já existiam: ' + skipped.join(', ') : ''}`); render();
}
async function reconcile(){
  const src = val('recSrc'), out = [], used = new Set();
  for (const line of val('recon').split('\n').filter(l => l.trim())) {
    const [nome='', valor='', data=''] = line.split(';').map(x => x.trim());
    const cents = toCents(valor), n = plain(nome), m = data.split('/').reverse().join('-');
    const found = S.sales.filter(s => !used.has(s.id) && s.valor === cents && n && plain(s.nome).split(' ')[0] === n.split(' ')[0]);
    if (found.length === 1) { used.add(found[0].id); await put('sales', {...found[0], status:'recebido', conferido: src, data: found[0].data || (/^\d{4}-\d\d-\d\d$/.test(m) ? m : '')}); audit('conferiu pagamento ' + src, found[0].nome); out.push(`Bateu: ${line}`); }
    else out.push(`${found.length ? 'Mais de uma venda possível' : 'Sem venda no CRM'}: ${line}`);
  }
  document.activeElement.blur(); render();
  if ($('#reconOut')) $('#reconOut').innerHTML = out.map(o => `<div class="log">${esc(o)}</div>`).join('');
}

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'cForm') submitContact(f);
  if (f.id === 'sForm') submitSale(f);
  if (f.id === 'dForm') submitDone(f);
  if (f.id === 'tForm') { const texto = val('t_texto'); if (!texto) return toast('Escreva o que fazer.'); put('tasks', {id: newId('t'), contact_id: f.dataset.id, tipo: val('t_tipo'), dono: val('t_dono'), prazo: val('t_prazo'), texto, status:'aberta'}); audit('criou tarefa', byId(f.dataset.id).nome); closeSheet(); }
});
let confirming = null;
function confirmTwice(btn){ if (confirming === btn) { confirming = null; return true; } confirming = btn; btn.textContent = 'Clique de novo para confirmar'; return false; }

document.addEventListener('click', async e => {
  if (e.target === $('#drawer')) return;
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.view) { location.hash = d.view; return; }
  if (b.id === 'btnNovo') return contactSheet('');
  if ('close' in d) return closeSheet();
  if (d.open) return contactSheet(d.open);
  if (d.done) return doneSheet(d.done);
  if (d.msg) return messageSheet(d.msg);
  if (d.newtask) return taskSheet(d.newtask);
  if (d.renew) { const c = byId(d.renew); return taskSheet(c.id, {tipo:'renovacao', texto:'Abordar renovação com condição e prazo', prazo: today()}); }
  if (d.sale && b.type === 'button') return saleSheet(d.sale);
  if (d.editsale) { const s = S.sales.find(x => x.id === d.editsale); return saleSheet(s.contact_id, s.id); }
  if (d.addact) { const t = val('actText'); if (!t) return; await addActivity(byId(d.addact), 'nota', t, true); return contactSheet(d.addact); }
  if (d.trash) { if (!confirmTwice(b)) return; await saveContact({...byId(d.trash), excluido_em: today()}, 'moveu para a lixeira'); return closeSheet(); }
  if (d.restore) { await saveContact({...byId(d.restore), excluido_em: ''}, 'restaurou'); return render(); }
  if (d.accept) { const c = byId(d.accept); await saveContact({...c, produto: suggestProduct(c)}, 'confirmou produto'); return render(); }
  if (d.checked) { await saveContact({...byId(d.checked), conferir: ''}, 'conferiu'); return render(); }
  if (d.distinct) { await saveConfig({distintos: [...(S.config.distintos||[]), d.distinct]}); return render(); }
  if (d.merge) { if (!confirmTwice(b)) return; const [a,z] = d.merge.split('|'); await mergeContacts(a,z); toast('Contatos mesclados. O outro está na lixeira.'); return render(); }
  if (d.msgsave) { const id = b.form.dataset.id, t = S.tasks.find(x => x.id === id), text = $('#m_text').value; const ok = d.msgsave === 'ok'; if (ok && !text.trim()) return toast('Escreva o texto primeiro.'); await put('tasks', {...t, mensagem: text, aprovado: ok, aprovado_por: ok ? $('#actor').value : ''}); audit(ok ? 'aprovou texto' : 'salvou rascunho', byId(t.contact_id).nome); return messageSheet(id); }
  if ('copy' in d) { try { await navigator.clipboard.writeText($('#m_text').value); toast('Copiado.'); } catch { toast('Selecione o texto e copie manualmente.'); } return; }
  if ('sent' in d) { const t = S.tasks.find(x => x.id === b.form.dataset.id); b.disabled = true; await addActivity(byId(t.contact_id), 'mensagem_enviada', t.mensagem, true); toast('Registrado no histórico.'); return doneSheet(t.id); }
  if (b.id === 'doCapture') return capture();
  if (b.id === 'doRecon') return reconcile();
  if (b.id === 'expJson') return download(`crm-backup-${today()}.json`, JSON.stringify({contacts:S.contacts, tasks:S.tasks, sales:S.sales, config:S.config, log:S.log}, null, 1));
  if (b.id === 'expCsv') return exportCsv();
  if (b.id === 'saveRules') { await saveConfig({sla:{aguardando:+val('slaA')||2, oferta:+val('slaO')||3, conversando:+val('slaC')||3}, donos: val('cfgDonos').split(',').map(x=>x.trim()).filter(Boolean)}); audit('alterou regras','configuração'); fillActor(); document.activeElement.blur(); toast('Regras salvas.'); return render(); }
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'actor') return localStorage_set('crm.quem', t.value);
  if (t.id === 'fDono') { F.dono = t.value; return render(); }
  if (t.id === 'fPer') { F.periodo = t.value; return render(); }
  if (t.id === 'restr') { localStorage_set('crm.restrito', t.checked ? '1' : '0'); return render(); }
  if (['fSeg','fEst','fProd'].includes(t.id)) { F[t.id.slice(1).toLowerCase()] = t.value; $('#list').innerHTML = contactList(); return; }
  if (d.stage) return changeStage(d.stage, t.value, t);
  if (d.pay || d.pf) { const s = S.sales.find(x => x.id === (d.pay || d.pf)); await put('sales', d.pay ? {...s, status: t.value} : {...s, pessoa: t.value}); audit('alterou venda', s.nome); return render(); }
  if (d.slot && t.value) { const c = byId(d.slot); await put('tasks', {id: newId('t'), contact_id: c.id, tipo:'reuniao', dono: donos()[0], prazo: t.value, texto:'Reunião do Plano', status:'aberta'}); audit('reservou slot', c.nome); return render(); }
  if (d.fix && t.value.trim()) { const c = byId(d.id); const v = d.fix === 'valor' ? toCents(t.value) : t.value.trim(); if (v == null) return toast('Valor inválido.'); await saveContact({...c, [d.fix]: v}, 'saneou ' + d.fix); return; }
});
document.addEventListener('input', e => { if (e.target.id === 'fQ') { F.q = e.target.value; $('#list').innerHTML = contactList(); } });
document.addEventListener('focusout', () => setTimeout(() => { if (pending && $('#drawer').hidden) render(); }, 200));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden) closeSheet(); });
window.addEventListener('hashchange', () => { document.activeElement.blur(); render(); window.scrollTo(0,0); });

function fillActor(){ const cur = localStorage_get('crm.quem') || donos()[0]; $('#actor').innerHTML = opts(donos(), cur); }
async function start(){
  S.db = await window.claude?.use('db');
  const fail = m => { $('#view').innerHTML = `<p class="empty">${m}</p>`; $('#live').textContent = 'Sem dados'; };
  if (!S.db) return fail('O banco de dados não está disponível aqui. Abra o CRM pelo link no claude.ai, conectado à sua conta.');
  fillActor();
  const timer = setTimeout(() => toast('Os dados estão demorando. A tela pode estar desatualizada.'), 10000);
  const done = () => ['contacts','tasks','sales','config'].every(k => S.ready[k]);
  let queued = false;
  const refresh = () => { if (!done() || queued) return; queued = true; setTimeout(() => { queued = false; clearTimeout(timer); if ($('#drawer').hidden) render(); }, 60); };
  const fail2 = e => { clearTimeout(timer); fail('Não foi possível ler os dados (' + esc(e.code) + '). Recarregue a página.'); };
  for (const col of ['contacts','tasks','sales','log']) {
    let q = S.db.collection(col);
    q = col === 'log' ? q.orderBy('ts','desc').limit(200) : q.limit(1000);
    q.onSnapshot(s => { S[col] = s.docs.map(x => ({id: x.id, ...JSON.parse(JSON.stringify(x.data()))})); S.ready[col] = true; refresh(); }, fail2);
  }
  S.db.doc('config/main').onSnapshot(s => { S.config = s.exists ? JSON.parse(JSON.stringify(s.data())) : {}; S.ready.config = true; fillActor(); refresh(); }, fail2);
}
start();
