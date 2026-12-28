'use strict';
const VIEWS = [['hoje','Hoje'],['pipeline','Pipeline'],['contatos','Contatos'],['renovacoes','Renovações'],['reunioes','Reuniões'],['vendas','Vendas'],['saneamento','Saneamento'],['relatorios','Relatórios'],['mais','Ferramentas']];
const F = {q:'', seg:'', est:'', prod:'', dono:'', periodo:''};
const current = () => VIEWS.some(v => v[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'hoje';

const nameBtn = c => c ? `<button class="name" data-open="${esc(c.id)}">${esc(c.nome)}</button>` : '—';
const chip = (t, k='') => `<span class="chip ${k}">${esc(t)}</span>`;
function flags(c){
  const f = [];
  const d = offerDeadline(c);
  if (d != null && d <= 1) f.push(chip(d < 0 ? 'prazo da oferta venceu' : d === 0 ? 'oferta vence hoje' : 'oferta vence amanhã', d < 0 ? 'crit' : 'warn'));
  const l = slaLate(c); if (l) f.push(chip(`parado há ${l}d`, 'warn'));
  if (c.conferir) f.push(chip('conferir', 'warn'));
  return f.join('');
}
function taskRow(t){
  const c = byId(t.contact_id), d = t.prazo ? diff(t.prazo, today()) : null;
  const cls = d != null && d < 0 ? 'crit' : d === 0 ? 'warn' : '';
  return `<div class="row ${cls}"><div class="main">${nameBtn(c)} ${chip(label(TASK_TYPES, t.tipo))}${c && c.prioridade === 'alta' ? chip('alta','crit') : ''}${c ? flags(c) : ''}
  <div class="sub">${esc(t.texto)}</div><div class="sub">${t.prazo ? fdate(t.prazo) : 'sem data'} · ${esc(t.dono)}${c && c.contato ? ' · ' + esc(c.contato) : ''}${c && c.valor ? ' · ' + brl(c.valor) : ''}</div></div>
  <button data-msg="${esc(t.id)}">${t.aprovado ? 'Texto aprovado' : t.mensagem ? 'Revisar texto' : 'Texto'}</button><button class="primary" data-done="${esc(t.id)}">Concluir</button></div>`;
}
const prio = t => { const c = byId(t.contact_id) || {}; return (t.tipo === 'pix' ? 0 : 1) * 10 + ({alta:0, media:1, baixa:2}[c.prioridade] ?? 1); };
const section = (title, rows, hint='') => `<h2>${title}<small>${rows.length}${hint ? ' · ' + hint : ''}</small></h2><div class="rows">${rows.join('') || '<p class="empty">Nada aqui.</p>'}</div>`;
const tiles = list => `<div class="tiles">${list.map(([v,l]) => `<div class="tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
const table = (head, rows, nums=[]) => `<div class="scroll"><table><thead><tr>${head.map((h,i) => `<th${nums.includes(i)?' class="num"':''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v,i) => `<td${nums.includes(i)?' class="num"':''}>${v}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}">Nada ainda.</td></tr>`}</tbody></table></div>`;

const RENDER = {
  hoje(){
    const t = today();
    const tasks = openTasks().filter(x => byId(x.contact_id) && !byId(x.contact_id).excluido_em && (!F.dono || x.dono === F.dono)).sort((a,b) => prio(a) - prio(b) || (a.prazo||'9').localeCompare(b.prazo||'9'));
    const semTarefa = active().filter(c => OPEN.includes(c.estagio) && !openTasks(c.id).length);
    const ren = renewals();
    const open = active().filter(c => OPEN.includes(c.estagio));
    const due = tasks.filter(x => x.prazo && x.prazo <= t);
    return tiles([[due.length,'tarefas vencidas ou de hoje'],[brl(open.reduce((s,c) => s+(c.valor||0),0)),'em negociação'],[open.length,'contatos em aberto'],[ren.length,'renovações em até 60 dias']]) +
      `<div class="bar"><select id="fDono" aria-label="Dono">${opts(S.config.donos || ['Eu'], F.dono, 'Todos os donos')}</select></div>` +
      section('Vencidas', tasks.filter(x => x.prazo && x.prazo < t).map(taskRow), 'Pix primeiro, depois prioridade') +
      section('Para hoje', tasks.filter(x => x.prazo === t).map(taskRow)) +
      (semTarefa.length ? section('Sem tarefa', semTarefa.map(c => `<div class="row warn"><div class="main">${nameBtn(c)} ${chip(label(STAGES,c.estagio))}${flags(c)}</div><button data-newtask="${esc(c.id)}">Criar tarefa</button></div>`), 'ninguém fica solto') : '') +
      section('Renovações na janela', ren.map(renRow), 'alerta 60 / 30 / 7 dias') +
      section('Próximos 7 dias', tasks.filter(x => x.prazo > t && x.prazo <= addDays(t,7)).map(taskRow)) +
      section('Sem data', tasks.filter(x => !x.prazo).map(taskRow)) +
      section('Mais adiante', tasks.filter(x => x.prazo > addDays(t,7)).sort((a,b) => a.prazo.localeCompare(b.prazo)).slice(0,30).map(taskRow), 'as 30 primeiras');
  },
  pipeline(){
    return '<div class="board">' + STAGES.map(([k,v]) => {
      const list = active().filter(c => c.estagio === k).sort((a,b) => (b.valor||0) - (a.valor||0));
      return `<section class="col"><h3><span>${v} · ${list.length}</span><span class="money">${brl(list.reduce((s,c) => s+(c.valor||0),0))}</span></h3>${list.map(c => `<div class="row ${c.prioridade==='alta'?'crit':''}"><div class="main">${nameBtn(c)}<div class="sub">${esc(c.oferta || c.segmento)}</div><div class="money">${c.valor ? brl(c.valor) : ''}</div>${flags(c)}<select data-stage="${esc(c.id)}" aria-label="Estágio de ${esc(c.nome)}">${opts(STAGES, c.estagio)}</select></div></div>`).join('')}</section>`;
    }).join('') + '</div>';
  },
  contatos(){
    return `<div class="bar"><input type="search" id="fQ" placeholder="Buscar nome, @, oferta, notas" value="${esc(F.q)}" aria-label="Buscar">
      <select id="fSeg" aria-label="Segmento">${opts(SEGMENTS, F.seg, 'Todo segmento')}</select><select id="fEst" aria-label="Estágio">${opts(STAGES, F.est, 'Todo estágio')}</select><select id="fProd" aria-label="Produto">${opts(PRODUCTS, F.prod, 'Todo produto')}</select></div><div id="list">${contactList()}</div>`;
  },
  renovacoes(){
    const all = active().filter(c => c.vencimento).sort((a,b) => a.vencimento.localeCompare(b.vencimento));
    const sem = active().filter(c => !c.vencimento && (c.status_cliente === 'ativo' || c.segmento === 'Renovação'));
    return section('Na janela de 60 dias', renewals().map(renRow)) +
      '<h2>Calendário de vencimentos</h2>' + table(['Cliente','Vence em','Abordar a partir de','Situação'], all.map(c => [nameBtn(c), fdate(c.vencimento), fdate(addDays(c.vencimento,-60)), esc(c.status_cliente || 'lead')])) +
      section('Sem data de vencimento', sem.map(c => `<div class="row"><div class="main">${nameBtn(c)} ${chip(c.status_cliente || 'lead')}<div class="sub">${esc(c.projeto)}</div></div></div>`), 'preencha na ficha');
  },
  reunioes(){
    const open = active().filter(c => OPEN.includes(c.estagio));
    const ready = open.filter(meetingReady).sort((a,b) => score(b)-score(a));
    const maybe = open.filter(c => !meetingReady(c) && c.qual && c.qual.musicas > 0 && c.qual.condicao !== 'nao').sort((a,b) => score(b)-score(a));
    const slots = []; for (let i=1; slots.length<6 && i<30; i++){ const d = addDays(today(), i); if ([1,2,4].includes(new Date(d+'T12:00').getDay())) slots.push(d); }
    const booked = openTasks().filter(t => t.tipo === 'reuniao');
    const q = c => `${c.qual.musicas ?? '?'} música(s) · ${c.qual.ouvintes ?? '?'} ouvintes · pontos ${score(c)}/8`;
    return '<p class="note">Entra na fila quem tem condição para o Plano e música para lançar. Slots: segunda, terça e quinta à tarde.</p>' +
      '<h2>Próximos slots</h2>' + table(['Data','Reservado'], slots.map(d => [`${fdate(d)} (${new Date(d+'T12:00').toLocaleDateString('pt-BR',{weekday:'short'})})`, booked.filter(t => t.prazo === d).map(t => nameBtn(byId(t.contact_id))).join(', ') || '<span class="sub">livre</span>'])) +
      section('Prontos para reunião', ready.map(c => `<div class="row good"><div class="main">${nameBtn(c)}<div class="sub">${q(c)}</div></div><select data-slot="${esc(c.id)}" aria-label="Reservar slot">${opts(slots.map(d => [d, fdate(d)]), '', 'Reservar slot')}</select></div>`)) +
      section('Falta confirmar a condição', maybe.map(c => `<div class="row"><div class="main">${nameBtn(c)}<div class="sub">${q(c)}</div></div><button data-open="${esc(c.id)}">Qualificar</button></div>`));
  },
  vendas(){
    const per = s => !F.periodo || (F.periodo === 'mes' ? (s.data||'').slice(0,7) === today().slice(0,7) : s.data && diff(today(), s.data) <= 30);
    const list = S.sales.filter(per).filter(s => !hiddenSale(s)).sort((a,b) => (b.data||'').localeCompare(a.data||''));
    const sum = l => l.reduce((n,s) => n+(s.valor||0), 0);
    const parc = (S.config.parceiro || {}).nome;
    return tiles([[brl(sum(list)),`vendido em ${list.length} vendas`],[brl(sum(list.filter(s => s.status==='recebido'))),'recebido e marcado'],[brl(sum(list.filter(s => s.status!=='recebido'))),'a conferir, parcelado ou inadimplente']].concat(parc ? [[brl(list.reduce((n,s) => n+partnerShare(s),0)), 'parte de ' + parc]] : [])) +
      `<div class="bar"><select id="fPer" aria-label="Período">${opts([['mes','Este mês'],['30','Últimos 30 dias']], F.periodo, 'Tudo')}</select><label><input type="checkbox" id="restr"${restricted()?' checked':''}> Ocultar consultoria PF nesta tela</label></div>` +
      '<h2>Por produto</h2>' + table(['Produto','Vendas','Valor'], PRODUCTS.map(([k,v]) => [v, list.filter(s => s.produto===k)]).filter(x => x[1].length).map(([v,l]) => [esc(v), l.length, brl(sum(l))]), [1,2]) +
      '<h2>Lançamentos</h2>' + table(['Data','Cliente','Produto','Valor','Situação','PF/PJ',''], list.map(s => [fdate(s.data), nameBtn(byId(s.contact_id)), esc(label(PRODUCTS,s.produto)), brl(s.valor), `<select data-pay="${esc(s.id)}" aria-label="Situação">${opts(PAY_STATUS, s.status)}</select>`, `<select data-pf="${esc(s.id)}" aria-label="PF ou PJ">${opts(['PF','PJ'], s.pessoa, '—')}</select>`, `<button data-editsale="${esc(s.id)}">Editar</button>`]), [3]) +
      '<p class="note">O CRM registra o que você lançar. O caixa oficial continua nas plataformas de pagamento; use a conferência em Ferramentas.</p>';
  },
  saneamento(){
    const list = active();
    const noContact = list.filter(c => !String(c.contato||'').trim() && c.estagio !== 'pausado');
    const noValue = list.filter(c => !(c.valor > 0) && ['oferta','fechado','conversando','aguardando','followup'].includes(c.estagio));
    const noProd = list.filter(c => !c.produto && c.estagio !== 'pausado' && c.oferta);
    const noSaleDate = S.sales.filter(s => !s.data);
    const dups = duplicatePairs(), conf = list.filter(c => c.conferir);
    const bulk = (items, field, place) => items.map(c => `<div class="row"><div class="main">${nameBtn(c)} ${chip(label(STAGES,c.estagio))}<div class="sub">${esc(c.oferta || c.projeto || c.notas)}</div></div>${field === 'produto' ? `<select data-fix="produto" data-id="${esc(c.id)}" aria-label="Produto">${opts(PRODUCTS, '', 'Escolher produto')}</select>${suggestProduct(c) ? `<button data-accept="${esc(c.id)}">É ${esc(label(PRODUCTS, suggestProduct(c)))}</button>` : ''}` : `<input data-fix="${field}" data-id="${esc(c.id)}" placeholder="${place}" aria-label="${place} de ${esc(c.nome)}">`}</div>`);
    return tiles([[noContact.length,'sem contato clicável'],[noValue.length,'sem valor'],[noProd.length,'sem produto confirmado'],[dups.length,'possíveis duplicados']]) +
      section('Conferir antes de usar', conf.map(c => `<div class="row warn"><div class="main">${nameBtn(c)}<div class="sub">${esc(c.conferir)}</div></div><button data-checked="${esc(c.id)}">Conferido</button></div>`)) +
      section('Possíveis duplicados', dups.map(([a,b,why]) => `<div class="row warn"><div class="main">${nameBtn(a)} × ${nameBtn(b)}<div class="sub">${why} · ${esc(a.contato||'sem contato')} / ${esc(b.contato||'sem contato')}</div></div><button data-distinct="${esc(pairKey(a.id,b.id))}">São pessoas diferentes</button><button data-merge="${esc(a.id)}|${esc(b.id)}">Mesclar no primeiro</button></div>`)) +
      (noSaleDate.length ? section('Vendas sem data', noSaleDate.map(s => `<div class="row warn"><div class="main">${nameBtn(byId(s.contact_id))}<div class="sub">${brl(s.valor)}</div></div><button data-editsale="${esc(s.id)}">Preencher</button></div>`)) : '') +
      section('Sem contato', bulk(noContact, 'contato', '@ ou telefone'), 'digite e saia do campo') +
      section('Sem produto', bulk(noProd, 'produto', 'Produto')) +
      section('Sem valor', bulk(noValue, 'valor', 'Valor em R$'));
  },
  relatorios(){
    const list = active(), group = key => [...new Set(list.map(c => c[key] || '(sem registro)'))].sort().map(k => {
      const l = list.filter(c => (c[key] || '(sem registro)') === k), ids = new Set(l.map(c => c.id));
      const v = S.sales.filter(s => ids.has(s.contact_id) && !hiddenSale(s)), buyers = new Set(v.map(s => s.contact_id)).size;
      return [esc(k), l.length, buyers, (l.length ? Math.round(buyers*100/l.length) : 0) + '%', brl(v.reduce((n,s) => n+s.valor,0))];
    });
    const lost = list.filter(c => c.estagio === 'pausado');
    const reasons = [...new Set(lost.map(c => c.motivo_perda || '(sem motivo)'))].map(r => [esc(r), lost.filter(c => (c.motivo_perda||'(sem motivo)') === r).length]);
    const days = S.sales.map(s => { const c = byId(s.contact_id); return c && c.criado && s.data ? diff(s.data, c.criado) : null; }).filter(n => n != null && n >= 0);
    const head = ['','Contatos','Compraram','Conversão','Vendido'];
    return tiles([[days.length ? Math.round(days.reduce((a,b)=>a+b,0)/days.length) + 'd' : '—', 'tempo médio entre cadastro e venda']]) +
      '<p class="note">A base começou em dezembro, então as taxas ainda têm amostra pequena.</p>' +
      '<h2>Por campanha</h2>' + table(head, group('campanha'), [1,2,3,4]) + '<h2>Por origem</h2>' + table(head, group('origem'), [1,2,3,4]) + '<h2>Por segmento</h2>' + table(head, group('segmento'), [1,2,3,4]) +
      '<h2>Por estágio</h2>' + table(['Estágio','Contatos','Valor'], STAGES.map(([k,v]) => { const l = list.filter(c => c.estagio===k); return [v, l.length, brl(l.reduce((n,c) => n+(c.valor||0),0))]; }), [1,2]) +
      '<h2>Motivos de perda (pausados)</h2>' + table(['Motivo','Contatos'], reasons, [1]);
  },
  mais(){
    const trash = S.contacts.filter(c => c.excluido_em), cfg = S.config;
    return `<h2>Captura rápida de leads</h2><p class="note">Um por linha: nome ; @ ou telefone ; o que aconteceu. Entram como “A abordar” com tarefa para hoje. A captura automática do Instagram e WhatsApp ainda depende de integração externa.</p>
      <textarea id="capture" aria-label="Leads" placeholder="Nome ; @perfil ; comentou Prompt no post"></textarea><div class="actions"><select id="capOrig" aria-label="Origem">${opts(['story','comentário','direct','indicação','Hotmart','outro'], 'direct')}</select><input id="capCamp" placeholder="Campanha" aria-label="Campanha"><button class="primary" id="doCapture">Adicionar leads</button></div>
      <h2>Conferência de pagamentos</h2><p class="note">Cole linhas do extrato da plataforma: nome ; valor ; data (dd/mm/aaaa). O que bater com uma venda é marcado como recebido.</p>
      <textarea id="recon" aria-label="Extrato"></textarea><div class="actions"><select id="recSrc" aria-label="Fonte">${opts(['Asaas','Hotmart','TMB','Pix','Planilha'], 'Asaas')}</select><button id="doRecon">Conferir</button></div><div id="reconOut"></div>
      <h2>Backup</h2><div class="actions"><button id="expJson">Baixar backup completo (JSON)</button><button id="expCsv">Baixar contatos (CSV)</button></div>
      <h2>Regras</h2><div class="grid">
        <label>Dias sem resposta: aguardando<input id="slaA" type="number" min="1" value="${slaDays('aguardando')}"></label>
        <label>Dias: oferta feita<input id="slaO" type="number" min="1" value="${slaDays('oferta')}"></label>
        <label>Dias: conversando<input id="slaC" type="number" min="1" value="${slaDays('conversando')}"></label>
        <label>Donos de tarefa (vírgula)<input id="cfgDonos" value="${esc((cfg.donos||[]).join(', '))}"></label></div><div class="actions"><button id="saveRules">Salvar regras</button></div>
      <h2>Lixeira<small>${trash.length}</small></h2><div class="rows">${trash.map(c => `<div class="row"><div class="main">${esc(c.nome)}<div class="sub">excluído em ${fdate(c.excluido_em)}</div></div><button data-restore="${esc(c.id)}">Restaurar</button></div>`).join('') || '<p class="empty">Vazia.</p>'}</div>
      <h2>Histórico de alterações<small>últimas 100</small></h2>${S.log.slice().sort((a,b) => b.ts.localeCompare(a.ts)).slice(0,100).map(l => `<div class="log">${new Date(l.ts).toLocaleString('pt-BR')} · ${esc(l.quem)} · ${esc(l.acao)} · ${esc(l.alvo)}</div>`).join('') || '<p class="empty">Sem alterações ainda.</p>'}`;
  }
};
function renRow({c, dias}){
  const [txt, k] = dias < 0 ? [`venceu há ${-dias}d`, 'crit'] : dias <= 7 ? [`vence em ${dias}d`, 'crit'] : dias <= 30 ? [`vence em ${dias}d`, 'warn'] : [`vence em ${dias}d`, ''];
  return `<div class="row ${k}"><div class="main">${nameBtn(c)} ${chip(txt,k)}<div class="sub">${fdate(c.vencimento)} · ${esc(c.oferta)}</div></div>${openTasks(c.id).some(t => t.tipo==='renovacao') ? chip('tarefa aberta','good') : `<button data-renew="${esc(c.id)}">Criar tarefa de renovação</button>`}</div>`;
}
function contactList(){
  const q = plain(F.q), raw = F.q.toLowerCase();
  const list = active().filter(c => (!F.seg || c.segmento===F.seg) && (!F.est || c.estagio===F.est) && (!F.prod || c.produto===F.prod) &&
    (!F.q || plain([c.nome,c.projeto,c.oferta,c.notas,(c.tags||[]).join(' ')].join(' ')).includes(q) && q || String(c.contato).toLowerCase().includes(raw))).sort((a,b) => a.nome.localeCompare(b.nome,'pt'));
  return `<p class="note">${list.length} contatos</p><div class="rows">${list.map(c => `<div class="row ${c.prioridade==='alta'?'crit':''}"><div class="main">${nameBtn(c)} ${chip(label(STAGES,c.estagio))}${chip(c.segmento)}${flags(c)}<div class="sub">${esc([c.oferta, c.contato].filter(Boolean).join(' · '))}</div></div><span class="money">${c.valor ? brl(c.valor) : ''}</span></div>`).join('')}</div>`;
}

let pending = false;
function render(){
  const v = $('#view'), el = document.activeElement;
  if (v.contains(el) && /INPUT|TEXTAREA/.test(el.tagName) && el.type !== 'checkbox') { pending = true; return; }
  pending = false;
  const typed = ['capture','recon'].map(id => [id, $('#'+id)?.value]);
  $('#nav').innerHTML = VIEWS.map(([k,l]) => `<button data-view="${k}"${k===current()?' aria-current="page"':''}>${l}</button>`).join('');
  v.innerHTML = RENDER[current()]();
  typed.forEach(([id,val]) => { if (val && $('#'+id)) $('#'+id).value = val; });
  const last = S.sales.filter(s => s.data && !hiddenSale(s)).sort((a,b) => b.data.localeCompare(a.data))[0];
  $('#live').textContent = `Dados ao vivo · ${active().length} contatos${last ? ` · última venda ${last.nome} ${brl(last.valor)} em ${fdate(last.data)}` : ''}`;
}
