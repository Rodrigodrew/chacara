'use strict';
/* Dados, regras e gravação. Nenhum dado de contato fica no código: tudo vive no banco da página. */
const STAGES = [['novo','Novo'],['a_abordar','A abordar'],['conversando','Conversando'],['oferta','Oferta feita'],['aguardando','Aguardando resposta'],['followup','Follow-up'],['fechado','Fechado'],['pausado','Pausado']];
const SEGMENTS = ['Lead','Lead ESCUTA','Renovação','Plano (cliente)','Aluno curso','Aluno VSM','Indicação','Parceiro'];
const PRODUCTS = [['escuta','Diagnóstico ESCUTA'],['consultoria','Consultoria'],['plano','Plano novo'],['renovacao','Renovação'],['vsm','Método VSM'],['prompts','Pack de prompts'],['curso','Curso'],['distribuicao','Distribuição'],['outro','Outro']];
const TASK_TYPES = [['abordar','Abordar'],['responder','Responder'],['bump','Bump / follow-up'],['pix','Cobrar Pix'],['entregar','Entregar material'],['agendar','Agendar'],['reuniao','Reunião'],['renovacao','Renovação'],['onboarding','Onboarding'],['outro','Outro']];
const PAY_STATUS = [['recebido','Recebido'],['a_conferir','A conferir'],['parcelado','Parcelado'],['inadimplente','Inadimplente']];
const OPEN = ['novo','a_abordar','conversando','oferta','aguardando','followup'];

const S = {contacts:[], tasks:[], sales:[], log:[], config:{}, ready:{}, db:null};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label = (list, k) => (list.find(x => x[0] === k) || [k, k || '—'])[1];
const opts = (list, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + list.map(x => { const [k,v] = Array.isArray(x) ? x : [x,x]; return `<option value="${esc(k)}"${k === sel ? ' selected' : ''}>${esc(v)}</option>`; }).join('');
const brl = cents => cents == null || cents === '' ? '—' : (cents/100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const toCents = s => { const t = String(s).replace(/[^\d,.-]/g,''); if (!t) return null; const n = Number(t.includes(',') ? t.replace(/\./g,'').replace(',', '.') : t); return Number.isFinite(n) ? Math.round(n*100) : null; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today = () => iso(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate()+n); return iso(d); };
const diff = (a, b) => Math.round((new Date(a+'T12:00') - new Date(b+'T12:00')) / 864e5);
const fdate = s => s ? s.split('-').reverse().join('/') : '—';
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2,7);

const active = () => S.contacts.filter(c => !c.excluido_em);
const byId = id => S.contacts.find(c => c.id === id);
const openTasks = cid => S.tasks.filter(t => t.status === 'aberta' && (!cid || t.contact_id === cid));
const salesOf = cid => S.sales.filter(s => s.contact_id === cid);

/* ---------- regras ---------- */
function identityKeys(text){
  const out = [], s = String(text || '').toLowerCase();
  (s.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach(e => out.push('e:'+e));
  (s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'').match(/@[\w.]+/g) || []).forEach(h => out.push('h:'+h.replace(/\.+$/,'')));
  (s.match(/\+?\d[\d\s().-]{8,}\d/g) || []).forEach(p => { const d = p.replace(/\D/g,''); if (d.length >= 9) out.push('p:'+d.slice(-8)); });
  return out;
}
const plain = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\(.*?\)/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
function similar(a, b){
  const ka = identityKeys(a.contato), kb = identityKeys(b.contato);
  if (ka.some(k => kb.includes(k))) return 'mesmo @, telefone ou e-mail';
  const x = plain(a.nome).split(' '), y = plain(b.nome).split(' ');
  if (x.join(' ') === y.join(' ')) return 'mesmo nome';
  const [s,l] = x.length <= y.length ? [x,y] : [y,x];
  if (s.length >= 2 && s.every(w => l.includes(w))) return 'nome parecido';
  return null;
}
const pairKey = (a,b) => [a,b].sort().join('|');
function duplicatePairs(){
  const list = active(), out = [], seen = S.config.distintos || [];
  for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++){
    const why = similar(list[i], list[j]);
    if (why && !seen.includes(pairKey(list[i].id, list[j].id))) out.push([list[i], list[j], why]);
  }
  return out;
}
function suggestProduct(c){
  const t = plain(c.oferta);
  const hits = [['renovacao',/renova/],['escuta',/diagnostico|escuta/],['consultoria',/consultoria/],['plano',/\bplano (propulse|r)/],['vsm',/vsm/],['prompts',/prompt/],['distribuicao',/distribui/]].filter(([,r]) => r.test(t)).map(x => x[0]);
  if (hits[0] === 'renovacao') return 'renovacao';
  return hits.length === 1 ? hits[0] : '';
}
/* campos mínimos exigidos ao ENTRAR num estágio */
function stageErrors(c, stage){
  const e = [];
  if (['conversando','oferta','aguardando','followup','fechado'].includes(stage) && !String(c.contato||'').trim()) e.push('contato (@, telefone ou e-mail)');
  if (['oferta','fechado'].includes(stage) && !(c.valor > 0)) e.push('valor');
  if (stage === 'fechado' && !c.produto) e.push('produto');
  return e;
}
function score(c){
  const q = c.qual || {}; let n = 0;
  if (q.musicas > 0) n += 2;
  if (q.condicao === 'sim') n += 3;
  if (q.ouvintes >= 1000) n += 1;
  if (q.faixa) n += 1;
  if (q.objetivo) n += 1;
  return n;
}
const meetingReady = c => c.qual && c.qual.condicao === 'sim' && c.qual.musicas > 0;
function renewals(){
  const t = today();
  return active().filter(c => c.vencimento).map(c => ({c, dias: diff(c.vencimento, t)})).filter(x => x.dias <= 60).sort((a,b) => a.dias - b.dias);
}
function slaDays(stage){ const s = S.config.sla || {}; return ({aguardando: s.aguardando ?? 2, oferta: s.oferta ?? 3, conversando: s.conversando ?? 3})[stage]; }
function slaLate(c){
  const n = slaDays(c.estagio); if (n == null) return 0;
  const base = c.ultimo_contato || c.criado; if (!base) return 0;
  const d = diff(today(), base); return d >= n ? d : 0;
}
/* prazo escrito na oferta ("até 28/12") */
function offerDeadline(c){
  const m = /até (\d{2})\/(\d{2})(?!\/)/i.exec(c.oferta || ''); if (!m || !OPEN.includes(c.estagio)) return null;
  const year = (c.criado || today()).slice(0,4);
  return diff(`${year}-${m[2]}-${m[1]}`, today());
}
function partnerShare(sale){ const p = (S.config.parceiro || {}).percentual || {}; return Math.round((sale.valor||0) * (p[sale.produto]||0) / 100); }
const restricted = () => localStorage_get('crm.restrito') === '1';
const hiddenSale = s => restricted() && s.produto === 'consultoria' && s.pessoa === 'PF';
function localStorage_get(k){ try { return localStorage.getItem(k); } catch { return null; } }
function localStorage_set(k,v){ try { localStorage.setItem(k,v); } catch {} }

/* ---------- gravação (uma por documento de cada vez) ---------- */
const chains = {};
function write(path, fn){
  const run = (chains[path] || Promise.resolve()).then(() => fn(S.db.doc(path)));
  chains[path] = run.catch(() => {});
  return run.catch(err => { toast('Não salvou: ' + (err.code || err.message) + '. Tente de novo.'); throw err; });
}
const clean = o => { const x = {...o}; delete x.id; return x; };
const put = (col, obj) => { const i = S[col].findIndex(x => x.id === obj.id); i < 0 ? S[col].push(obj) : S[col][i] = obj; return write(`${col}/${obj.id}`, r => r.set(clean(obj))); };
function audit(acao, alvo){ const e = {id: newId('l'), ts: new Date().toISOString(), quem: $('#actor').value || '—', acao, alvo}; return write('log/'+e.id, r => r.set(clean(e))); }
function saveContact(c, what){ c.atualizado = today(); audit(what || 'alterou contato', c.nome); return put('contacts', c); }
function saveConfig(patch){ S.config = {...S.config, ...patch}; return write('config/main', r => r.set(S.config)); }
function addActivity(c, tipo, texto, contato){
  const x = {...c, atividades: [...(c.atividades||[]), {data: today(), tipo, texto, quem: $('#actor').value}]};
  if (contato) x.ultimo_contato = today();
  return saveContact(x, 'registrou ' + tipo);
}
async function mergeContacts(keepId, dropId){
  const a = byId(keepId), b = byId(dropId), m = {...a};
  ['projeto','oferta','contato','produto','vencimento','origem','campanha'].forEach(k => { if (!m[k]) m[k] = b[k]; });
  if (m.valor == null) m.valor = b.valor;
  m.notas = [a.notas, b.notas && `[de ${b.nome}] ${b.notas}`].filter(Boolean).join('\n');
  m.atividades = [...(a.atividades||[]), ...(b.atividades||[])].sort((x,y) => x.data.localeCompare(y.data));
  m.tags = [...new Set([...(a.tags||[]), ...(b.tags||[])])];
  await saveContact(m, 'mesclou com ' + b.nome);
  for (const t of S.tasks.filter(t => t.contact_id === dropId)) await put('tasks', {...t, contact_id: keepId});
  for (const s of S.sales.filter(s => s.contact_id === dropId)) await put('sales', {...s, contact_id: keepId});
  await saveContact({...b, excluido_em: today(), mesclado_em: keepId}, 'mesclado em ' + a.nome);
}
async function registerSale(c, sale){
  const s = {id: newId('v'), contact_id: c.id, nome: c.nome, origem: c.origem || '', ...sale};
  await put('sales', s);
  const x = {...c, estagio: 'fechado', produto: s.produto, valor: s.valor};
  if (['plano','renovacao'].includes(s.produto)) { x.status_cliente = 'ativo'; x.vencimento = addDays(s.data, 365); }
  await addActivity(x, 'venda', `${label(PRODUCTS, s.produto)} ${brl(s.valor)} (${label(PAY_STATUS, s.status)})`, true);
  for (const t of openTasks(c.id)) await put('tasks', {...t, status: 'cancelada', resultado: 'venda registrada'});
  if (s.produto === 'plano') {
    const steps = S.config.onboarding || ['Criar o grupo','Enviar boas-vindas','Enviar formulário','Marcar a 1ª reunião','Abrir as demandas'];
    for (let i=0;i<steps.length;i++) await put('tasks', {id: newId('t'), contact_id: c.id, tipo: 'onboarding', dono: S.config.dono_onboarding || 'Equipe', prazo: addDays(s.data, i+1), texto: steps[i], status: 'aberta'});
  }
}

let toastTimer;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4500); }
