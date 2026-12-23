/* Aplicativo do advogado (fase 2, 23/12/2026). Lê só o banco do escritório, com o login de cada um; quem decide o que
   cada pessoa vê é o banco. Nada de cliente fica guardado no aparelho, só a sessão. */
'use strict';
const $ = s => document.querySelector(s);
const NOMES = { danielle: 'Dra. Danielle', fernanda: 'Dra. Fernanda', diva: 'Dra. Diva', lucas: 'Dr. Lucas' };
const ASSUNTOS = { prazo: 'Prazos', audiencia: 'Audiências', andamento: 'Andamentos', pendencia: 'Pendências', atendimento: 'Atendimentos',
  documento: 'Documentos', financeiro: 'Financeiro', agenda: 'Agenda', resumo: 'Resumos', secretario: 'Secretário', marketing: 'Marketing',
  sistema: 'Sistema', outros: 'Outros' };
const FUNDO = ['secretario', 'sistema', 'marketing', 'resumo'];   // não contam como aviso novo nem notificam
const TELAS = [['hoje', 'Hoje', 'M3 11l9-8 9 8M5 10v10h14V10'], ['avisos', 'Avisos', 'M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0'],
  ['agenda', 'Prazos', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['processos', 'Processos', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5'],
  ['clientes', 'Clientes', 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 7M18 15c3 1 4 3 4 6']];
const est = { tela: 'hoje', eu: null, ver: null, avisos: [], itens: [], filtro: 'novos', sub: 'resposta', busca: '', aberto: null, em: null };

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const negrito = t => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
const FUSO = 'America/Belem';
const diaDe = d => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(d);
const hoje = () => diaDe(new Date());
const br = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + (d.slice(0, 4) !== hoje().slice(0, 4) ? '/' + d.slice(0, 4) : '') : '';
const falta = d => Math.round((Date.parse(d) - Date.parse(hoje())) / 864e5);
const nome = t => /[a-zà-ú]/.test(t) ? t : String(t || '').toLowerCase().replace(/(^|\s)(?!(?:da|de|do|das|dos|e)\s)\S/g, c => c.toUpperCase());
const reais = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function momento(iso) {
  const d = new Date(iso), dia = diaDe(d), h = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(d);
  const f = falta(dia);
  return f === 0 ? h : f === -1 ? 'ontem ' + h : br(dia) + ' ' + h;
}
function recado(t) { const r = $('#recado'); r.textContent = t; r.classList.add('on'); clearTimeout(recado.t); recado.t = setTimeout(() => r.classList.remove('on'), 3500); }

/* ---- sessão ---- */
const SES = 'esteves-app-sessao';
let ses = null;
try { ses = JSON.parse(localStorage.getItem(SES)); } catch (_) { /* sessão ilegível: entra de novo */ }
function guardar(r) {
  ses = r ? { a: r.access_token, r: r.refresh_token, ate: Date.now() + (r.expires_in || 3600) * 1000 } : null;
  if (ses) localStorage.setItem(SES, JSON.stringify(ses)); else localStorage.removeItem(SES);
}
class Saiu extends Error {}
async function auth(caminho, corpo, metodo = 'POST', token) {
  const r = await fetch(CFG.url + '/auth/v1/' + caminho, { method: metodo, body: corpo && JSON.stringify(corpo),
    headers: Object.assign({ apikey: CFG.chave, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_code || j.code || 'erro'), { status: r.status });
  return j;
}
let renovando = null;
function token() {
  if (!ses) return Promise.reject(new Saiu());
  if (Date.now() < ses.ate - 60000) return Promise.resolve(ses.a);
  renovando = renovando || auth('token?grant_type=refresh_token', { refresh_token: ses.r }).then(r => { guardar(r); return ses.a; })
    .catch(e => { if (e.status >= 400 && e.status < 500 && e.status !== 429) { guardar(null); throw new Saiu(); } throw e; })
    .finally(() => { renovando = null; });
  return renovando;
}
async function banco(caminho, op = {}) {
  const r = await fetch(CFG.url + '/rest/v1/' + caminho, { method: op.metodo || 'GET', body: op.corpo && JSON.stringify(op.corpo),
    headers: Object.assign({ apikey: CFG.chave, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, op.cab) });
  if (r.status === 401) { guardar(null); throw new Saiu(); }
  if (!r.ok) throw Object.assign(new Error('banco ' + r.status), { status: r.status });
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function tudo(caminho) {   // o banco entrega até 1.000 linhas por vez
  let saida = [];
  for (let i = 0; i < 10; i++) {
    const p = await banco(caminho + '&limit=1000&offset=' + i * 1000);
    saida = saida.concat(p);
    if (p.length < 1000) break;
  }
  return saida;
}

/* ---- entrada ---- */
function porta(modo, tokenConvite) {
  document.body.dataset.fora = '1';
  const senhaNova = modo === 'senha';
  $('#app').innerHTML = `<div class="porta"><form novalidate><img src="icone-192.png" alt="">
    <h1>${senhaNova ? 'Crie a sua senha' : 'Esteves Advocacia'}</h1>
    <p>${senhaNova ? 'Só você vai saber. Use pelo menos 10 caracteres.' : 'Entre com o seu e-mail e a sua senha.'}</p>
    ${senhaNova ? '' : '<label for="em">E-mail</label><input id="em" type="email" autocomplete="username" inputmode="email" required>'}
    <label for="se">Senha</label><input id="se" type="password" autocomplete="${senhaNova ? 'new-password' : 'current-password'}" required>
    ${senhaNova ? '<label for="s2">Repita a senha</label><input id="s2" type="password" autocomplete="new-password" required>' : ''}
    <p class="erro" role="alert" hidden></p><button class="bt forte">${senhaNova ? 'Salvar e entrar' : 'Entrar'}</button>
    ${senhaNova ? '' : '<button type="button" class="liso" id="esq">Esqueci a senha</button>'}</form></div>`;
  const f = $('.porta form'), bt = f.querySelector('.forte');
  const erro = t => { const e = f.querySelector('.erro'); e.textContent = t; e.hidden = !t; };
  f.onsubmit = async ev => {
    ev.preventDefault(); erro('');
    const se = $('#se').value;
    if (senhaNova && se.length < 10) return erro('A senha precisa de pelo menos 10 caracteres.');
    if (senhaNova && se !== $('#s2').value) return erro('As duas senhas estão diferentes.');
    bt.disabled = true;
    try {
      if (senhaNova) { await auth('user', { password: se }, 'PUT', tokenConvite.access_token); guardar(tokenConvite); }
      else guardar(await auth('token?grant_type=password', { email: $('#em').value.trim(), password: se }));
      await abrir();
    } catch (e) {
      erro(e.message === 'invalid_credentials' ? 'E-mail ou senha incorretos.' : e.message === 'weak_password' ? 'Senha fraca. Escolha outra mais longa.'
        : e.message === 'same_password' ? 'Essa já era a sua senha. Escolha outra.' : e.status === 429 ? 'Muitas tentativas. Espere alguns minutos.'
        : e.status ? 'Não deu para entrar. Se veio por um convite, ele pode ter vencido.' : 'Sem conexão. Tente de novo.');
      bt.disabled = false;
    }
  };
  if (!senhaNova) $('#esq').onclick = async () => {
    const em = $('#em').value.trim();
    if (!em) return erro('Escreva o seu e-mail primeiro.');
    try { await auth('recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { email: em }); recado('Se o e-mail estiver cadastrado, chega um link para criar outra senha.'); }
    catch (_) { erro('Não deu para enviar agora. Tente daqui a alguns minutos.'); }
  };
}
async function sair() {
  try { await esquecerAparelho(); await auth('logout?scope=local', null, 'POST', await token()); } catch (_) { /* sai do mesmo jeito */ }
  guardar(null); Object.assign(est, { eu: null, avisos: [], itens: [], aberto: null }); porta();
}

/* ---- dados ---- */
async function carregar() {
  const quem = est.ver === 'todos' ? '' : '&advogado=eq.' + est.ver, pedido = est.ver;
  const [av, it] = await Promise.all([
    banco('app_avisos?select=id,advogado,assunto,titulo,texto,urgente,criado_em,lido_em,resolvido_em&order=criado_em.desc,id.desc&limit=600' + quem),
    tudo('app_itens?select=advogado,tipo,chave,dados,quando&order=advogado,tipo,chave' + quem)]);
  if (pedido !== est.ver) return;   // trocou de pessoa no meio: vale a leitura mais nova
  est.avisos = av; est.itens = it; est.em = new Date();
}
const do_tipo = t => est.itens.filter(i => i.tipo === t).sort((a, b) => String(a.quando || '9').localeCompare(String(b.quando || '9')));
const meu = a => a.advogado === est.eu.advogado;
const novo = a => !a.lido_em && !a.resolvido_em && !FUNDO.includes(a.assunto);
const esperando = () => do_tipo('resposta').filter(i => !i.dados.respondido);
const quem = i => i.dados.sem_dono ? (i.dados.responsavel ? 'Responsável: ' + nome(i.dados.responsavel) : 'Sem responsável definido') : est.ver === 'todos' ? NOMES[i.advogado] : '';

/* ---- pedaços de tela ---- */
const lista = (itens, vazio) => itens.length ? `<div class="lista">${itens.join('')}</div>` : `<div class="lista"><div class="nada">${vazio}</div></div>`;
const linha = (titulo, selo, partes, cls = '') => `<div class="item ${cls}"><div class="l1"><strong>${titulo}</strong>${selo}</div>${partes.filter(Boolean).map(p => `<p>${p}</p>`).join('')}</div>`;
const selo = (t, c = '') => `<span class="selo ${c}">${esc(t)}</span>`;
function seloDia(d) {
  if (!d) return selo('sem data');
  const f = falta(d);
  return f < 0 ? selo('venceu ' + br(d), 'crit') : f === 0 ? selo('hoje', 'crit') : f === 1 ? selo('amanhã', 'at') : f <= 5 ? selo(br(d) + ', em ' + f + ' dias', 'at') : selo(br(d));
}
const TIPO = { PRAZO: 'Prazo', AUDIENCIA: 'Audiência', REUNIAO: 'Reunião', ATENDIMENTO: 'Atendimento', TAREFA: 'Tarefa', PERICIA: 'Perícia',
  DILIGENCIA: 'Diligência', LIGACAO: 'Ligação', JULGAMENTO: 'Julgamento', CONSULTORIA: 'Consultoria' };
function lAgenda(i) {
  const d = i.dados, t = TIPO[d.tipo] || nome(d.tipo);
  return linha(esc(t + (d.cliente ? ' · ' + nome(d.cliente) : '')), seloDia(d.fatal), [esc(d.descricao),
    `<span class="meta">${esc([d.hora && d.hora !== '00:00' ? 'às ' + d.hora : '', d.data && d.data !== d.fatal ? 'data interna ' + br(d.data) : '', d.processo, quem(i)].filter(Boolean).join(' · '))}</span>`]);
}
function lAviso(a) {
  const ab = est.aberto === a.id;
  return `<div class="item ${novo(a) ? 'novo' : ''} ${a.resolvido_em ? 'resolvido' : ''}" data-id="${a.id}">
    <div class="l1" role="button" tabindex="0" aria-expanded="${ab}" data-abre="${a.id}"><strong>${esc(a.titulo)}</strong><span class="hora">${momento(a.criado_em)}</span></div>
    <p class="meta">${a.urgente ? selo('urgente', 'crit') + ' ' : ''}${esc(ASSUNTOS[a.assunto] || 'Outros')}${est.ver === 'todos' ? ' · ' + NOMES[a.advogado] : ''}${a.resolvido_em ? ' · resolvido' : ''}</p>
    ${ab ? `<div class="texto">${negrito(a.texto)}</div>${meu(a) ? `<div class="acoes"><button class="bt" data-resolve="${a.id}">${a.resolvido_em ? 'Reabrir' : 'Marcar como resolvido'}</button></div>` : ''}` : ''}</div>`;
}
function espera(iso) {
  const h = (Date.now() - Date.parse(iso)) / 36e5;
  return h < 1 ? 'menos de 1 hora' : h < 24 ? Math.floor(h) + ' h' : Math.floor(h / 24) + (h < 48 ? ' dia' : ' dias');
}
function lResposta(i) {
  const d = i.dados;
  return linha(esc(nome(d.nome)), d.respondido ? selo('já respondido', 'bom') : d.desde ? selo('espera há ' + espera(d.desde), Date.now() - Date.parse(d.desde) > 864e5 ? 'crit' : 'at') : selo('pendente'),
    [d.texto ? `<span class="texto">${esc(d.texto)}</span>` : '', `<span class="meta">${esc(['Final ' + String(d.telefone).slice(-4), d.desde ? momento(d.desde) : '', quem(i)].filter(Boolean).join(' · '))}</span>`]);
}
const lPub = i => linha(esc(i.dados.partes || i.dados.processo), selo(i.dados.dias + (i.dados.dias === '1' ? ' dia' : ' dias') + ' sem providência', 'crit'),
  [esc(i.dados.vara), `<span class="meta">${esc([i.dados.processo, 'publicada em ' + br(i.dados.cadastro), quem(i)].filter(Boolean).join(' · '))}</span>`]);
function fonte() {
  const f = do_tipo('fonte')[0], em = f && f.dados.em;
  if (!em) return '<div class="aviso"><b>Prazos ainda não carregados</b>O banco não recebeu dados do EasyJur. Confira os prazos no próprio EasyJur.</div>';
  const h = (Date.now() - Date.parse(em.replace(' ', 'T') + ':00-03:00')) / 36e5;
  const parcial = f.dados.completa ? '' : ' Por enquanto aparecem só os prazos próximos dessa data, sem audiências e reuniões.';
  return h > 30 || parcial ? `<div class="aviso"><b>Dados do EasyJur de ${br(em.slice(0, 10))}, ${em.slice(11)}</b>${h > 30 ? 'Estão desatualizados. Antes de decidir sobre um prazo, confira no EasyJur.' : ''}${parcial}</div>` : '';
}

/* ---- telas ---- */
const filtros = (ops, atual, campo) => `<div class="filtro">${ops.map(([k, t]) => `<button data-${campo}="${k}" aria-pressed="${k === atual}">${esc(t)}</button>`).join('')}</div>`;
const T = {
  hoje() {
    const ag = do_tipo('agenda'), urg = ag.filter(i => i.dados.fatal && falta(i.dados.fatal) <= 0), prox = ag.filter(i => i.dados.fatal && falta(i.dados.fatal) > 0 && falta(i.dados.fatal) <= 7);
    const av = est.avisos.filter(a => novo(a) && a.urgente), cl = esperando(), pu = do_tipo('publicacao');
    const bloco = (t, n, ls) => ls.length ? `<h2>${t} <span>${n}</span></h2>${lista(ls)}` : '';
    const corpo = bloco('Avisos urgentes', av.length, av.map(lAviso)) + bloco('Vence hoje ou já venceu', urg.length, urg.map(lAgenda)) +
      bloco('Clientes esperando resposta', cl.length, cl.map(lResposta)) + bloco('Publicações sem providência', pu.length, pu.map(lPub)) +
      bloco('Próximos 7 dias', prox.length, prox.map(lAgenda));
    return convite() + fonte() + (corpo || '<div class="lista"><div class="nada">Nada pede a sua atenção agora.</div></div>');
  },
  avisos() {
    const tem = new Set(est.avisos.map(a => a.assunto)), ns = est.avisos.filter(novo);
    const ops = [['novos', 'Não lidos'], ['todos', 'Todos']].concat(Object.entries(ASSUNTOS).filter(([k]) => tem.has(k)));
    const ls = est.avisos.filter(a => est.filtro === 'novos' ? novo(a) || a.id === est.aberto : est.filtro === 'todos' || a.assunto === est.filtro);
    return filtros(ops, est.filtro, 'filtro') + (ns.length && est.ver === est.eu.advogado && est.filtro === 'novos' ? '<div class="acoes sobra"><button class="bt" id="lidos">Marcar todos como lidos</button></div>' : '') +
      lista(ls.map(lAviso), est.filtro === 'novos' ? 'Nenhum aviso por ler.' : 'Nenhum aviso aqui.');
  },
  agenda() {
    const ag = do_tipo('agenda'), g = [['Vencidos', f => f < 0], ['Hoje', f => f === 0], ['Próximos 7 dias', f => f > 0 && f <= 7], ['Depois', f => f > 7]];
    const semData = ag.filter(i => !i.dados.fatal), pr = do_tipo('protocolo');
    return fonte() + (g.map(([t, c]) => { const x = ag.filter(i => i.dados.fatal && c(falta(i.dados.fatal))); return x.length ? `<h2>${t} <span>${x.length}</span></h2>${lista(x.map(lAgenda))}` : ''; }).join('') +
      (semData.length ? `<h2>Sem data <span>${semData.length}</span></h2>${lista(semData.map(lAgenda))}` : '') || lista([], 'Nenhum prazo em aberto nos dados carregados.')) +
      (pr.length ? `<h2>Concluídos sem protocolo confirmado <span>${pr.length}</span></h2>${lista(pr.map(i => linha(esc(nome(i.dados.cliente)), selo(i.dados.situacao, 'at'),
        [esc(i.dados.o_que_fazer), `<span class="meta">${esc(['concluído em ' + br(i.dados.concluido), i.dados.processo, quem(i)].filter(Boolean).join(' · '))}</span>`])))}` : '');
  },
  processos() {
    const pu = do_tipo('publicacao'), an = est.avisos.filter(a => a.assunto === 'andamento' || a.assunto === 'audiencia');
    return fonte() + `<h2>Publicações sem providência <span>${pu.length}</span></h2>${lista(pu.map(lPub), 'Nenhuma publicação parada.')}
      <h2>Andamentos e audiências <span>últimos 14 dias</span></h2>${lista(an.map(lAviso), 'Nenhum andamento novo.')}`;
  },
  clientes() {
    const re = do_tipo('resposta').sort((a, b) => a.dados.respondido - b.dados.respondido), pa = do_tipo('parado'), pc = do_tipo('parcela');
    const ops = [['resposta', `A responder (${esperando().length})`], ['parado', `Sem movimento (${pa.length})`]].concat(est.eu.gestor ? [['parcela', `Parcelas atrasadas (${pc.length})`]] : []);
    const b = est.busca.toLowerCase(), acha = i => !b || String(i.dados.cliente || i.dados.nome || '').toLowerCase().includes(b);
    const campo = `<input class="busca" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value="${esc(est.busca)}">`;
    let corpo;
    if (est.sub === 'parcela' && est.eu.gestor) {
      const x = pc.filter(acha), f = do_tipo('fonte_parcela')[0];
      corpo = !f ? lista([], 'A primeira lista chega na segunda-feira, se a cota do EasyJur já tiver renovado.')
        : `<p class="total">${reais(x.reduce((s, i) => s + Number(i.dados.valor), 0))}<small>${x.length} parcela(s), dados de ${momento(f.dados.em)}</small></p>` +
        lista(x.map(i => linha(esc(i.dados.cliente), selo(i.dados.atraso + (i.dados.atraso === 1 ? ' dia' : ' dias'), i.dados.atraso > 30 ? 'crit' : 'at'),
          [`<b>${reais(i.dados.valor)}</b>`, esc(i.dados.descricao), `<span class="meta">${esc(['parcela ' + i.dados.parcela, 'venceu ' + br(i.dados.vencimento), i.dados.advogado].join(' · '))}</span>`])), 'Nenhuma parcela atrasada.');
    } else if (est.sub === 'parado') {
      corpo = fonte() + lista(pa.filter(acha).sort((a, c) => (c.dados.dias || 9999) - (a.dados.dias || 9999)).map(i => linha(esc(nome(i.dados.cliente)),
        i.dados.situacao === 'aguardando' ? selo('tem item marcado') : selo('parado', 'at'),
        [i.dados.dias === '' ? 'Sem registro de ação do escritório.' : `Última ação do escritório há ${esc(i.dados.dias)} dias.`, i.dados.proximo ? 'Marcado: ' + esc(i.dados.proximo) : '',
          `<span class="meta">${esc([i.dados.area, quem(i)].filter(Boolean).join(' · '))}</span>`])), 'Nenhum cliente parado há mais de 30 dias.');
    } else corpo = lista(re.filter(acha).map(lResposta), 'Nenhum cliente com a etiqueta de pendência.');
    return filtros(ops, est.sub, 'sub') + campo + corpo;
  }
};
function desenhar() {
  if (!est.eu) return;
  delete document.body.dataset.fora;
  const contas = { avisos: est.avisos.filter(novo).length, clientes: esperando().length };
  const [, titulo] = TELAS.find(t => t[0] === est.tela), foco = document.activeElement && document.activeElement.classList.contains('busca');
  const seletor = est.eu.gestor ? `<select aria-label="Ver os dados de"><option value="${est.eu.advogado}">Minha conta</option><option value="todos">Todos (gestor)</option>${Object.entries(NOMES).filter(([k]) => k !== est.eu.advogado).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>` : '';
  $('#app').innerHTML = `<header><h1>${titulo}<small>${est.em ? 'Atualizado às ' + momento(est.em.toISOString()) : ''}</small></h1>${seletor}
    <button id="conta" aria-label="Minha conta"><svg viewBox="0 0 24 24"><path d="M12 12a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM4 21c0-4 3.5-6 8-6s8 2 8 6"/></svg></button></header>
    <main>${est.conta ? telaConta() : T[est.tela]()}</main>
    <nav aria-label="Telas">${TELAS.map(([k, n, p]) => `<button data-tela="${k}"${k === est.tela && !est.conta ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>${n}${contas[k] ? `<b>${contas[k] > 99 ? '99+' : contas[k]}</b>` : ''}</button>`).join('')}</nav>`;
  if (est.eu.gestor) $('header select').value = est.ver;
  if (foco) { const c = $('.busca'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }
}
async function atualizar(silencio) {
  try { await carregar(); desenhar(); }
  catch (e) { if (e instanceof Saiu) return porta(); if (!silencio) recado('Sem conexão com o banco. Mostrando o que já estava aberto.'); }
}
async function marcar(ids, campos) {
  const antes = est.avisos.filter(a => ids.includes(a.id)).map(a => [a, a.lido_em, a.resolvido_em]);
  antes.forEach(([a]) => Object.assign(a, campos)); desenhar();
  try {
    const r = [];
    for (let i = 0; i < ids.length; i += 100) r.push(...await banco('app_avisos?select=id&id=in.(' + ids.slice(i, i + 100).join(',') + ')', { metodo: 'PATCH', corpo: campos, cab: { Prefer: 'return=representation' } }));
    if (r.length !== ids.length) throw new Error('nem todos');
  } catch (e) {
    if (e instanceof Saiu) return porta();
    antes.forEach(([a, l, s]) => { a.lido_em = l; a.resolvido_em = s; }); desenhar(); recado('Não deu para salvar. Tente de novo.');
  }
}

/* ---- celular: instalar e notificar ---- */
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const notifica = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let instalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; desenhar(); });
function convite() {
  if (est.ver !== est.eu.advogado) return '';
  if (iphone && !instalado()) return '<div class="aviso neutro"><b>Instale no iPhone</b>No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. Só assim o iPhone deixa o aplicativo avisar.</div>';
  if (instalar && !instalado()) return '<div class="aviso neutro"><b>Instale no aparelho</b>O aplicativo fica com ícone próprio.<div class="acoes"><button class="bt forte" id="inst">Instalar</button></div></div>';
  if (notifica() && Notification.permission === 'default') return '<div class="aviso neutro"><b>Receba os avisos neste aparelho</b>A notificação mostra só o assunto, sem nome de cliente.<div class="acoes"><button class="bt forte" id="ativa">Ativar notificações</button></div></div>';
  return '';
}
function telaConta() {
  const p = notifica() ? Notification.permission : 'nao';
  return `<div class="lista">${linha(esc(est.eu.nome), selo(est.eu.gestor ? 'gestor' : 'advogado(a)'), [esc(est.eu.gestor ? 'Você vê a sua conta e pode trocar para a visão de todos no topo da tela.' : 'Você vê só o que é seu.')])}
    ${linha('Notificações neste aparelho', selo(est.aparelho ? 'ligadas' : 'desligadas', est.aparelho ? 'bom' : ''), [p === 'denied' ? 'Estão bloqueadas nas configurações do aparelho. Libere lá e volte aqui.' : p === 'nao' ? (iphone ? 'No iPhone, instale o aplicativo pela opção “Adicionar à Tela de Início” e abra por ele.' : 'Este navegador não recebe notificações.')
      : `<button class="bt" id="${est.aparelho ? 'desliga' : 'ativa'}">${est.aparelho ? 'Desligar' : 'Ativar notificações'}</button>`])}
    ${linha('Sair deste aparelho', '', ['<button class="bt" id="sair">Sair</button>'])}</div>`;
}
const b64 = t => Uint8Array.from(atob((t + '='.repeat((4 - t.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const registro = () => navigator.serviceWorker.getRegistration('./');
const naLista = async s => (await banco('app_aparelhos?select=id&endereco=eq.' + encodeURIComponent(s.endpoint))).length > 0;
async function conferirAparelho() {
  try { const r = notifica() && await registro(), s = r && await r.pushManager.getSubscription(); est.aparelho = !!s && Notification.permission === 'granted' && await naLista(s); }
  catch (_) { est.aparelho = false; }
}
async function ativar() {
  try {
    if (await Notification.requestPermission() !== 'granted') { recado('Sem a permissão, o aparelho não avisa.'); return desenhar(); }
    const r = await navigator.serviceWorker.ready;
    for (let i = 0; i < 2 && !est.aparelho; i++) {
      const s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CFG.vapid) });
      if (await naLista(s)) { est.aparelho = true; break; }
      const k = s.toJSON().keys;
      try { await banco('app_aparelhos', { metodo: 'POST', corpo: { endereco: s.endpoint, chaves: { p256dh: k.p256dh, auth: k.auth }, aparelho: (iphone ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computador') }, cab: { Prefer: 'return=minimal' } }); est.aparelho = true; }
      catch (e) { if (e.status !== 409) throw e; await s.unsubscribe(); }   // o endereço era de outra pessoa neste aparelho: pede um novo
    }
    recado(est.aparelho ? 'Pronto. Os avisos vão chegar neste aparelho.' : 'Não deu para ativar. Tente de novo.');
  } catch (e) { if (e instanceof Saiu) return porta(); recado('Não deu para ativar as notificações.'); }
  desenhar();
}
async function esquecerAparelho() {
  const r = notifica() && await registro(), s = r && await r.pushManager.getSubscription();
  if (s) { try { await banco('app_aparelhos?endereco=eq.' + encodeURIComponent(s.endpoint), { metodo: 'DELETE', cab: { Prefer: 'return=minimal' } }); } finally { await s.unsubscribe(); } }
  est.aparelho = false;
}

/* ---- cliques ---- */
function ir(tela) { if (T[tela]) { est.tela = tela; est.conta = false; est.aberto = null; est.busca = ''; history.replaceState(null, '', '#' + tela); desenhar(); scrollTo(0, 0); } }
document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-abre]'); if (!b || !est.eu) return;
  const d = b.dataset;
  if (d.tela) return ir(d.tela);
  if (d.filtro) { est.filtro = d.filtro; est.aberto = null; return desenhar(); }
  if (d.sub) { est.sub = d.sub; est.busca = ''; return desenhar(); }
  if (d.abre) {
    const a = est.avisos.find(x => x.id === +d.abre); est.aberto = est.aberto === a.id ? null : a.id;
    return est.aberto && !a.lido_em && meu(a) ? marcar([a.id], { lido_em: new Date().toISOString() }) : desenhar();
  }
  if (d.resolve) { const a = est.avisos.find(x => x.id === +d.resolve); est.aberto = null; return marcar([a.id], { resolvido_em: a.resolvido_em ? null : new Date().toISOString() }); }
  if (b.id === 'lidos') return marcar(est.avisos.filter(a => novo(a) && meu(a)).map(a => a.id), { lido_em: new Date().toISOString() });
  if (b.id === 'conta') { est.conta = !est.conta; return desenhar(); }
  if (b.id === 'sair') return sair();
  if (b.id === 'ativa') return ativar();
  if (b.id === 'desliga') { try { await esquecerAparelho(); } catch (_) { recado('Não deu para desligar agora.'); } return desenhar(); }
  if (b.id === 'inst') { const p = instalar; instalar = null; await p.prompt(); desenhar(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.abre) { e.preventDefault(); e.target.click(); } });
document.addEventListener('input', e => { if (e.target.classList.contains('busca')) { est.busca = e.target.value; desenhar(); } });
document.addEventListener('change', async e => { if (e.target.matches('header select')) { est.ver = e.target.value; est.avisos = []; est.itens = []; est.aberto = null; est.em = null; desenhar(); await atualizar(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && est.eu && (!est.em || Date.now() - est.em > 60000)) atualizar(true); });
setInterval(() => { if (!document.hidden && est.eu && !document.activeElement.matches('.busca,select')) atualizar(true); }, 120000);

async function abrir() {
  const eu = await token().then(t => JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub);
  const u = (await banco('app_usuarios?select=advogado,nome,gestor&ativo=is.true&id=eq.' + encodeURIComponent(eu)))[0];
  if (!u) { guardar(null); porta(); const e = $('.erro'); e.textContent = 'Esta conta ainda não foi liberada. Fale com o Dr. Lucas.'; e.hidden = false; return; }
  est.eu = u; est.ver = u.advogado; est.conta = false; est.em = null;
  const h = location.hash.slice(1); est.tela = T[h] ? h : 'hoje';
  await Promise.all([carregar(), conferirAparelho()]); desenhar();
}
(async function () {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => { if (est.eu && e.data && e.data.abrir) { ir(e.data.abrir.slice(1)); atualizar(true); } });
  }
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('access_token') || h.has('error_code')) history.replaceState(null, '', location.pathname);   // o convite não fica no histórico
  if (h.has('access_token') && ['invite', 'recovery'].includes(h.get('type')))
    return porta('senha', { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')) || 3600 });
  if (h.has('error_code')) { porta(); const e = $('.erro'); e.textContent = 'O link venceu ou já foi usado. Peça outro.'; e.hidden = false; return; }
  if (!ses) return porta();
  try { await abrir(); }
  catch (e) {
    if (e instanceof Saiu) return porta();
    $('#app').innerHTML = '<p class="espera">Sem conexão com o banco.<br><br><button class="bt" id="denovo">Tentar de novo</button></p>'; $('#denovo').onclick = () => location.reload();
  }
})();
