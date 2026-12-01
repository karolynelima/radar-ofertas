'use strict';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hojeISO = () => new Date().toISOString().slice(0, 10);
const urlSegura = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch { return '#'; } };
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const normLoja = (s) => {
  const n = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return ({ magazineluiza: 'magalu', mercadolibre: 'mercadolivre', oboticario: 'boticario', amazoncombr: 'amazon', amazonbr: 'amazon' })[n] || n;
};
const ehComparador = (u) => { try { return /(^|\.)(zoom|buscape)\.com\.br$/.test(new URL(u).hostname); } catch { return false; } };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const urlBuscaZoom = (termo) => `https://www.zoom.com.br/busca/${semAcento(termo).replace(/[^a-z0-9]+/g, '+').replace(/^\+|\+$/g, '')}`;
const urlBuscaPelando = (termo) => `https://www.pelando.com.br/busca/${encodeURIComponent(String(termo || '').trim())}`;
const dataCurta = (d) => d ? new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';

// ?demo na URL mostra dados de exemplo (sem tocar na sua lista)
const DEMO = new URLSearchParams(location.search).has('demo');
const PASTA = DEMO ? 'demo/' : 'data/';

const LOJAS = [
  ['zoom.com.br', 'Zoom'], ['buscape.com.br', 'Buscapé'],
  ['amazon.', 'Amazon'], ['mercadolivre.', 'Mercado Livre'], ['mercadolibre.', 'Mercado Livre'],
  ['shopee.', 'Shopee'], ['aliexpress.', 'AliExpress'], ['shein.', 'Shein'],
  ['magazineluiza.', 'Magalu'], ['magalu.', 'Magalu'], ['americanas.', 'Americanas'],
  ['casasbahia.', 'Casas Bahia'], ['pontofrio.', 'Ponto'], ['extra.com', 'Extra'],
  ['kabum.', 'KaBuM!'], ['netshoes.', 'Netshoes'], ['centauro.', 'Centauro'], ['sephora.', 'Sephora'],
  ['belezanaweb.', 'Beleza na Web'], ['boticario.', 'O Boticário'], ['zara.', 'Zara'], ['renner.', 'Renner'],
  ['cea.com', 'C&A'], ['riachuelo.', 'Riachuelo'], ['dafiti.', 'Dafiti'], ['fastshop.', 'Fast Shop'],
  ['carrefour.', 'Carrefour'], ['leroymerlin.', 'Leroy Merlin'], ['submarino.', 'Submarino'],
  ['nike.', 'Nike'], ['adidas.', 'Adidas'], ['tokstok.', 'Tok&Stok'], ['mobly.', 'Mobly'], ['drogasil.', 'Drogasil'],
];
// links curtos que os apps usam ao compartilhar
const CURTOS = { 'amzn.to': 'Amazon', 'a.co': 'Amazon', 'amzn.com': 'Amazon', 'meli.la': 'Mercado Livre', 'mercadolivre.com': 'Mercado Livre',
  'shope.ee': 'Shopee', 's.shopee.com.br': 'Shopee', 'divulgador.magalu.com': 'Magalu', 'a.aliexpress.com': 'AliExpress', 's.click.aliexpress.com': 'AliExpress' };
function lojaDaUrl(url) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Loja'; }
  if (CURTOS[host]) return CURTOS[host];
  const achou = LOJAS.find(([d]) => host.includes(d));
  if (achou) return achou[1];
  const base = host.split('.')[0];
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('visivel');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('visivel'), 2600);
}

// ---------- estado ----------
const estado = { itens: [], alertas: {}, sha: null, precos: { itens: {} }, cupons: { itens: {}, cuponsGerais: [] } };
const CFG_KEY = 'radar.config';
const LOCAL_KEY = 'radar.itensLocais';
const cfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch { return {}; } };
const temGithub = () => { const c = cfg(); return !DEMO && !!(c.owner && c.repo && c.token); };

// ---------- GitHub API ----------
const b64enc = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; bytes.forEach((b) => (bin += String.fromCharCode(b))); return btoa(bin); };
const b64dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

async function gh(path, opts = {}) {
  const c = cfg();
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/${path}`, {
    ...opts,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${c.token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
  });
  if (!r.ok) {
    const msg = r.status === 403 || r.status === 404 ? ' (o token tem as permissões Contents e Actions?)' : '';
    throw new Error(`GitHub respondeu ${r.status}${msg}: ${(await r.text()).slice(0, 120)}`);
  }
  if (r.status === 204) return null;
  return opts.raw ? r.text() : r.json();
}
async function lerItensGithub() {
  const c = cfg();
  const j = await gh(`contents/data/itens.json?ref=${encodeURIComponent(c.branch || 'main')}`);
  estado.sha = j.sha;
  return JSON.parse(b64dec(j.content)).itens || [];
}
async function gravarItensGithub(msg) {
  const c = cfg();
  const conteudo = JSON.stringify({ itens: estado.itens }, null, 2) + '\n';
  const j = await gh('contents/data/itens.json', {
    method: 'PUT',
    body: JSON.stringify({ message: msg, content: b64enc(conteudo), sha: estado.sha, branch: c.branch || 'main' }),
  });
  estado.sha = j.content.sha;
}

// ---------- carregamento ----------
// Com o GitHub configurado, lê os dados direto do repositório: mostra o resultado na hora,
// sem esperar o site ser publicado de novo (e funciona com repositório privado).
async function jsonDados(nome, padrao) {
  if (temGithub()) {
    try {
      const c = cfg();
      const txt = await gh(`contents/data/${nome}?ref=${encodeURIComponent(c.branch || 'main')}&t=${Date.now()}`, { raw: true, headers: { Accept: 'application/vnd.github.raw+json' } });
      return JSON.parse(txt);
    } catch { /* cai para a versão publicada */ }
  }
  return jsonEstatico(PASTA + nome, padrao);
}

async function jsonEstatico(caminho, padrao) {
  try {
    const r = await fetch(`${caminho}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch { return padrao; }
}

function aviso(html) {
  const a = $('#aviso');
  a.innerHTML = html;
  a.hidden = !html;
}

async function carregar() {
  $('#status-atualizacao').textContent = 'Carregando…';
  const [precos, cupons, robo, alertas] = await Promise.all([
    jsonDados('precos.json', { itens: {} }),
    jsonDados('cupons.json', { itens: {}, cuponsGerais: [] }),
    jsonDados('cupons-robo.json', { lojas: {} }),
    jsonDados('alertas.json', {}),
  ]);
  let alertasLocais = null;
  try { alertasLocais = !temGithub() && !DEMO ? JSON.parse(localStorage.getItem(ALERTAS_LOCAL_KEY) || 'null') : null; } catch { /* ignora */ }
  estado.alertas = alertasLocais || alertas || {};
  estado.precos = precos;
  // cupons gerais = os do Claude + os que o robô pegou no Pelando/Promobit (sem repetir código)
  const vistos = new Set();
  const gerais = [...(cupons.cuponsGerais || []), ...Object.values(robo.lojas || {}).flat()].filter((c) => {
    const k = c.codigo ? `${normLoja(c.loja)}:${c.codigo.toUpperCase()}` : `${normLoja(c.loja)}:${c.descricao}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  estado.cupons = { ...cupons, cuponsGerais: gerais };
  if (robo.atualizadoEm && (!cupons.atualizadoEm || robo.atualizadoEm > cupons.atualizadoEm)) cupons.atualizadoEm = robo.atualizadoEm;

  aviso(DEMO ? 'Modo demonstração: dados de exemplo.' : '');
  if (temGithub()) {
    try { estado.itens = await lerItensGithub(); }
    catch (e) {
      aviso(`Não consegui ler a lista no GitHub (${esc(e.message)}). Mostrando a versão publicada.`);
      estado.itens = (await jsonEstatico(PASTA + 'itens.json', { itens: [] })).itens || [];
    }
  } else {
    const locais = !DEMO && localStorage.getItem(LOCAL_KEY);
    if (locais) {
      estado.itens = JSON.parse(locais);
      aviso('Suas alterações estão salvas só neste aparelho. Configure o GitHub (aba <b>Configurar</b>) para sincronizar PC e celular e entrar na busca diária de ofertas.');
    } else {
      estado.itens = (await jsonEstatico(PASTA + 'itens.json', { itens: [] })).itens || [];
    }
  }

  const fmt = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  $('#status-atualizacao').textContent = [
    precos.atualizadoEm ? `Preços: ${fmt(precos.atualizadoEm)}` : 'Preços: ainda não verificados',
    cupons.atualizadoEm ? `Cupons: ${fmt(cupons.atualizadoEm)}` : 'Cupons: ainda não buscados',
  ].join(' · ');

  preencherCategorias();
  render();
  renderCupons();
}

// ---------- cálculo por item ----------
const palavras = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

function analisar(item) {
  const p = estado.precos.itens?.[item.id] || {};
  const c = estado.cupons.itens?.[item.id] || {};
  const ofertas = [];
  (p.precos || []).forEach((x) => x.status === 'ok' && x.preco && ofertas.push({ loja: x.loja, preco: x.preco, url: x.url }));
  // promoções: as do robô (posts do Pelando) + as que o Claude achou
  const ignorar = palavras(item.excluir || '');
  const promocoes = [...(p.promocoes || []), ...(c.promocoes || [])]
    .filter((x) => x.preco)
    .filter((x) => !ignorar.length || !palavras(x.titulo).some((w) => ignorar.some((g) => w === g || (w.startsWith(g) && w.length - g.length <= 2))))
    .sort((a, b) => a.preco - b.preco);
  promocoes.forEach((x) => ofertas.push({ loja: x.loja, preco: x.preco, url: x.url, promo: true }));
  ofertas.sort((a, b) => a.preco - b.preco);
  // opções da busca no Zoom (itens sem produto definido): entram como "a partir de" quando não há preço exato
  const ignorado = (titulo) => ignorar.length && palavras(titulo).some((w) => ignorar.some((g) => w === g || (w.startsWith(g) && w.length - g.length <= 2)));
  const opcoes = (p.opcoes || []).filter((o) => o.preco && !ignorado(o.nome));
  const melhor = ofertas[0] || (opcoes.length ? { ...opcoes.reduce((m, o) => (o.preco < m.preco ? o : m)), opcao: true } : null);

  const hist = (p.historico || []).filter((h) => h.menor);
  const variacao = hist.length >= 2 ? hist[hist.length - 1].menor - hist[hist.length - 2].menor : null;

  // cupons valem para as lojas do item: links, lojas que o Zoom mostrou e lojas das promoções
  const lojasItem = new Set([
    ...(item.links || []).filter((l) => !ehComparador(l.url)).map((l) => l.loja || lojaDaUrl(l.url)),
    ...(p.precos || []).map((x) => x.loja),
    ...promocoes.map((x) => x.loja),
    ...opcoes.map((x) => x.loja),
  ].filter(Boolean).map(normLoja));
  const cuponsGerais = (estado.cupons.cuponsGerais || []).filter((g) => lojasItem.has(normLoja(g.loja)));
  const cupons = [...(c.cupons || []), ...cuponsGerais];

  const noAlvo = !!(melhor && item.precoAlvo && melhor.preco <= item.precoAlvo);
  const distAlvo = melhor && item.precoAlvo ? (melhor.preco - item.precoAlvo) / item.precoAlvo : null;
  return { p, c, melhor, hist, variacao, cupons, promocoes, opcoes, noAlvo, distAlvo, ref: p.referencia || null };
}

function sparkline(hist) {
  const pts = hist.slice(-30).map((h) => h.menor);
  if (pts.length < 2) return '';
  const min = Math.min(...pts), max = Math.max(...pts), w = 110, h = 34, pad = 3;
  const d = pts.map((v, i) => {
    const x = pad + (i * (w - 2 * pad)) / (pts.length - 1);
    const y = max === min ? h / 2 : pad + ((max - v) * (h - 2 * pad)) / (max - min);
    return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Histórico: mínimo ${brl(min)}, máximo ${brl(max)}"><path d="${d}"/></svg>`;
}

function htmlCupom(cp) {
  const val = cp.validade ? ` · até ${esc(new Date(cp.validade + 'T12:00').toLocaleDateString('pt-BR'))}` : '';
  const codigo = cp.codigo ? `<code>${esc(cp.codigo)}</code>` : '<b>Sem código</b>';
  const botao = cp.codigo ? `<button class="btn pequeno" data-copiar="${esc(cp.codigo)}">Copiar</button>`
    : (cp.url ? `<a class="btn pequeno" href="${esc(urlSegura(cp.url))}" target="_blank" rel="noopener">Abrir</a>` : '');
  const det = cp.detalhe ? `<div class="desc">${esc(cp.detalhe)}</div>` : '';
  return `<div class="cupom"><div>${codigo} <span class="desc">${esc(cp.loja || '')}</span><div class="desc">${esc(cp.descricao || '')}${val}</div>${det}</div>${botao}</div>`;
}

// ---------- render ----------
const PRIO = { alta: 0, media: 1, baixa: 2 };

function render() {
  renderAlertas();
  const busca = semAcento($('#f-busca').value.trim());
  const cat = $('#f-categoria').value;
  const ordem = $('#f-ordem').value;
  const soAlvo = $('#f-alvo').checked;

  let lista = estado.itens.map((item) => ({ item, a: analisar(item) }));
  const total = lista.length;
  $('#resumo').innerHTML = `
    <div class="kpi"><b>${total}</b><span>itens na lista</span></div>
    <div class="kpi"><b>${lista.filter((x) => x.a.noAlvo).length}</b><span>no preço-alvo</span></div>
    <div class="kpi"><b>${lista.reduce((s, x) => s + x.a.cupons.length, 0)}</b><span>cupons aplicáveis</span></div>`;

  lista = lista.filter(({ item, a }) =>
    (!busca || semAcento(`${item.nome} ${item.termoBusca || ''} ${item.categoria || ''}`).includes(busca)) &&
    (!cat || item.categoria === cat) &&
    (!soAlvo || a.noAlvo));

  const inf = Number.POSITIVE_INFINITY;
  lista.sort({
    oportunidade: (x, y) => (y.a.noAlvo - x.a.noAlvo) || ((x.a.distAlvo ?? inf) - (y.a.distAlvo ?? inf)) || (y.a.cupons.length - x.a.cupons.length),
    prioridade: (x, y) => (PRIO[x.item.prioridade] ?? 1) - (PRIO[y.item.prioridade] ?? 1),
    'menor-preco': (x, y) => (x.a.melhor?.preco ?? inf) - (y.a.melhor?.preco ?? inf),
    nome: (x, y) => x.item.nome.localeCompare(y.item.nome, 'pt-BR'),
  }[ordem]);

  if (!lista.length) {
    $('#lista').innerHTML = `<div class="vazio">${total ? 'Nenhum item com esses filtros.' : 'Sua lista está vazia. Toque em ＋ para adicionar o primeiro item.'}</div>`;
    return;
  }

  const visao = visaoAtual();
  $('#lista').classList.toggle('modo-lista', visao === 'lista');
  $('#lista').innerHTML = lista.map(({ item, a }) => visao === 'lista' ? htmlLinha(item, a) : `<article class="card ${a.noAlvo ? 'no-alvo' : ''}">${htmlCard(item, a)}</article>`).join('');
}

// ---------- modo de visualização ----------
const VISAO_KEY = 'radar.visao';
const visaoAtual = () => localStorage.getItem(VISAO_KEY) || 'grade';
function marcarVisao() {
  $$('.btn-visao').forEach((b) => { const on = b.dataset.visao === visaoAtual(); b.classList.toggle('ativo', on); b.setAttribute('aria-pressed', on); });
}

// link que ainda passa pelo Zoom (sem link direto da loja): mostra um aviso pequeno
const viaZoom = (u) => /zoom.com.br/.test(u || '') ? ' <span class="via" title="Ainda sem link direto da loja: abre pelo Zoom, que redireciona para a loja">via Zoom</span>' : '';

// foto: se não houver, ou se não carregar, fica um ícone neutro
const foto = (url, cls, alt) => `<span class="thumb ${cls}">${url
  ? `<img src="${esc(urlSegura(url))}" alt="${esc(alt || '')}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
const fotoDoItem = (a) => a.p.imagem || a.promocoes.find((x) => x.imagem)?.imagem || (a.c.sugestoes || []).find((x) => x.imagem)?.imagem || null;

function htmlLinha(item, a) {
  const varTxt = a.variacao ? `<span class="var ${a.variacao < 0 ? 'desceu' : 'subiu'}">${a.variacao < 0 ? '▼' : '▲'} ${brl(Math.abs(a.variacao))}</span>` : '';
  const selos = [
    a.noAlvo && '<span class="tag verde">✓ alvo</span>',
    item.prioridade === 'alta' && '<span class="tag vermelho">alta</span>',
    a.cupons.length && `<span class="tag">🎟️ ${a.cupons.length}</span>`,
  ].filter(Boolean).join('');
  return `<details class="linha ${a.noAlvo ? 'no-alvo' : ''}">
    <summary>
      ${foto(fotoDoItem(a), 'l-foto', item.nome)}
      <span class="l-nome"><b>${esc(item.nome)}</b><small>${esc(item.categoria || 'Sem categoria')}${a.melhor ? ` · ${esc(a.melhor.loja)}` : ''}</small></span>
      <span class="l-selos">${selos}</span>
      <span class="l-preco">${a.melhor?.opcao ? '<small>a partir de</small>' : ''}<b>${a.melhor ? brl(a.melhor.preco) : '—'}</b><small>${item.precoAlvo ? `alvo ${brl(item.precoAlvo)}` : ''} ${varTxt}</small></span>
      <span class="l-seta" aria-hidden="true">›</span>
    </summary>
    <div class="linha-corpo">${htmlCard(item, a)}</div>
  </details>`;
}

function htmlCard(item, a) {
  {
    const tags = [
      item.categoria && `<span class="tag">${esc(item.categoria)}</span>`,
      item.prioridade === 'alta' && '<span class="tag vermelho">Prioridade alta</span>',
      a.noAlvo && '<span class="tag verde">✓ No preço-alvo!</span>',
      a.cupons.length && `<span class="tag">🎟️ ${a.cupons.length} cupom(ns)</span>`,
    ].filter(Boolean).join('');

    let varHtml = '';
    if (a.variacao) {
      const desceu = a.variacao < 0;
      varHtml = `<div class="var ${desceu ? 'desceu' : 'subiu'}">${desceu ? '▼' : '▲'} ${brl(Math.abs(a.variacao))} desde a última verificação</div>`;
    }

    // preço por loja: o que o robô leu (Zoom traz várias lojas) + links diretos ainda sem leitura
    const regs = [...(a.p.precos || [])].sort((x, y) => (x.status !== 'ok') - (y.status !== 'ok') || (x.preco || 0) - (y.preco || 0));
    const linhasLojas = [
      ...regs.map((r) => `<li><span><a href="${esc(urlSegura(r.urlLoja || r.url))}" target="_blank" rel="noopener">${esc(r.loja)} ↗</a>${viaZoom(r.urlLoja || r.url)}</span>${r.status === 'ok'
        ? `<b>${brl(r.preco)}</b>` : `<span class="erro" title="${esc(r.erro || '')}">não consegui ler</span>`}</li>`),
      ...(item.links || []).filter((l) => !ehComparador(l.url) && !regs.some((r) => r.url === l.url))
        .map((l) => `<li><a href="${esc(urlSegura(l.url))}" target="_blank" rel="noopener">${esc(l.loja || lojaDaUrl(l.url))} ↗</a><span class="erro">aguardando</span></li>`),
    ].join('');
    const comparador = (item.links || []).find((l) => ehComparador(l.url));

    // situação do preço (média dos últimos 40 dias, como o Zoom faz)
    const SIT = { baixo: ['verde', '↓ Preço baixo'], normal: ['', 'Preço normal'], alto: ['vermelho', '↑ Preço alto'] };
    const refHtml = a.ref ? `<div class="ref"><span class="tag ${SIT[a.ref.situacao][0]}">${SIT[a.ref.situacao][1]}</span>
      <span class="desc">média 40 dias ${brl(a.ref.media40)} · mínimo ${brl(a.ref.minimo40)}</span></div>` : '';

    const promos = a.promocoes.slice(0, 3).map((pr) =>
      `<div class="promo">${foto(pr.imagem, 'p-foto', pr.titulo)}<div>🔥 <a href="${esc(urlSegura(pr.url))}" target="_blank" rel="noopener">${esc(pr.titulo || pr.loja)}</a> — <b>${brl(pr.preco)}</b>${viaZoom(pr.url)}
        <span class="desc">${esc(pr.loja || '')}${pr.data ? ' · postado ' + esc(dataCurta(pr.data)) : ''}${pr.freteGratis ? ' · frete grátis' : ''}${pr.observacao ? ' · ' + esc(pr.observacao) : ''}${pr.post && pr.post !== pr.url ? ` · <a href="${esc(urlSegura(pr.post))}" target="_blank" rel="noopener">ver no Pelando</a>` : ''}</span></div></div>`).join('');

    // opções encontradas buscando o termo no Zoom
    const busca = a.p.buscaUrl || urlBuscaZoom(item.termoBusca || item.nome);
    const opcoesHtml = a.opcoes.length ? `<div class="opcoes"><b>🔎 Opções encontradas no Zoom</b>${a.opcoes.map((o) =>
      `<div class="promo opcao">${foto(o.imagem, 'p-foto', o.nome)}<div><a href="${esc(urlSegura(o.urlLoja || o.url))}" target="_blank" rel="noopener">${esc(o.nome)}</a> — <b>${brl(o.preco)}</b>${viaZoom(o.urlLoja || o.url)}
        <span class="desc">${esc(o.loja || '')}${o.lojas > 1 ? ` · ${o.lojas} lojas` : ''}</span></div></div>`).join('')}
      <a class="sub" href="${esc(urlSegura(busca))}" target="_blank" rel="noopener">Ver todos no Zoom ↗</a> <span class="desc">· gostou de um? Cole o link dele no item para acompanhar só ele.</span></div>` : '';

    // item que o robô ainda não processou: explica o porquê em vez de dizer "nada encontrado"
    const naoBuscado = !estado.precos.itens?.[item.id];
    const semNada = naoBuscado
      ? (temGithub() || DEMO
        ? `<div class="dica-vazio">⏳ <b>Ainda não buscado.</b> O robô procura ofertas deste item na próxima rodada (todo dia às 6h) ou quando você toca em <b>Buscar agora</b>.</div>`
        : `<div class="dica-vazio aviso-local">⚠️ <b>Salvo só neste aparelho</b>, então o robô ainda não vê este item.
            Configure o token na aba <b>Configurar</b> para enviar a lista e o robô buscar as ofertas.</div>`)
      : !a.melhor && !regs.length && !a.promocoes.length
      ? `<div class="dica-vazio">Nada encontrado para <b>“${esc(item.termoBusca || item.nome)}”</b> hoje.
          ${comparador ? '' : `Tente descrever como as lojas chamam o produto (toque em ✏️) ou <a href="${esc(urlSegura(busca))}" target="_blank" rel="noopener">veja a busca no Zoom ↗</a>.`}</div>` : '';
    const sugestoes = (a.c.sugestoes || []).slice(0, 3);
    const sugHtml = sugestoes.length ? `<div class="sugestoes"><b>💡 Sugestões de modelo</b><ul class="lojas">${sugestoes.map((s) =>
      `<li><a href="${esc(urlSegura(s.url))}" target="_blank" rel="noopener">${esc(s.nome)} ↗</a><b>${brl(s.preco)}</b></li>`).join('')}</ul></div>` : '';
    const maisCupons = a.cupons.length > 3 ? `<div class="sub">+ ${a.cupons.length - 3} cupom(ns) dessas lojas na aba <b>Cupons do dia</b></div>` : '';

    return `
      <div class="card-topo">${foto(fotoDoItem(a), 'c-foto', item.nome)}<h3>${esc(item.nome)}</h3><button class="btn-editar" data-editar="${esc(item.id)}" aria-label="Editar ${esc(item.nome)}">✏️</button></div>
      ${tags ? `<div class="tags">${tags}</div>` : ''}
      <div class="preco-linha">
        <div class="preco">${a.melhor ? brl(a.melhor.preco) : '—'}
          <small>${a.melhor ? `${a.melhor.opcao ? 'a partir de, no Zoom' : a.melhor.promo ? 'em promoção' : 'melhor preço'} · ${esc(a.melhor.loja)}` : 'sem preço ainda'}${item.precoAlvo ? ` · alvo ${brl(item.precoAlvo)}` : ''}</small>
          ${varHtml}
        </div>
        ${sparkline(a.hist)}
      </div>
      ${refHtml}
      ${linhasLojas ? `<ul class="lojas">${linhasLojas}</ul>` : ''}
      ${comparador ? `<a class="sub" href="${esc(urlSegura(comparador.url))}" target="_blank" rel="noopener">Comparar todas as lojas no ${esc(lojaDaUrl(comparador.url))} ↗</a>` : ''}
      ${promos}
      ${opcoesHtml}
      ${sugestoes.length ? '' : semNada}
      ${sugHtml}
      ${a.cupons.slice(0, 3).map(htmlCupom).join('')}
      ${maisCupons}
      ${item.observacao ? `<div class="sub">📝 ${esc(item.observacao)}</div>` : ''}`;
  }
}

function renderCupons() {
  const porItem = [];
  for (const item of estado.itens) {
    for (const cp of estado.cupons.itens?.[item.id]?.cupons || []) porItem.push({ ...cp, descricao: `${item.nome}: ${cp.descricao || ''}` });
  }
  const todos = [...porItem, ...(estado.cupons.cuponsGerais || [])];
  const porLoja = new Map();
  for (const cp of todos) {
    const k = normLoja(cp.loja) || 'outras';
    if (!porLoja.has(k)) porLoja.set(k, { nome: cp.loja || 'Outras lojas', lista: [] });
    porLoja.get(k).lista.push(cp);
  }
  const fontes = (cp) => {
    const nomes = cp.origens?.length ? cp.origens : (cp.fonte ? [lojaDaUrl(cp.fonte)] : []);
    return nomes.length ? `<div class="sub">Fonte: ${cp.fonte ? `<a href="${esc(urlSegura(cp.fonte))}" target="_blank" rel="noopener">${esc(nomes.join(' + '))}</a>` : esc(nomes.join(' + '))}</div>` : '';
  };
  $('#lista-cupons').innerHTML = todos.length
    ? [...porLoja.values()].sort((x, y) => y.lista.length - x.lista.length).map((g) =>
      `<div class="card grupo-cupons"><h2>${esc(g.nome)} <span class="desc">${g.lista.length}</span></h2>${g.lista.map((cp) => htmlCupom(cp) + fontes(cp)).join('')}</div>`).join('')
    : '<div class="vazio">Nenhum cupom encontrado ainda. A busca diária preenche esta lista.</div>';
}

const CATEGORIAS_PADRAO = ['Casa', 'Cozinha', 'Eletrônicos', 'Moda', 'Beleza', 'Saúde', 'Esporte', 'Pets', 'Outros'];

function preencherCategorias() {
  const cats = [...new Set(estado.itens.map((i) => i.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const sel = $('#f-categoria');
  const atual = sel.value;
  sel.innerHTML = '<option value="">Todas as categorias</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  sel.value = cats.includes(atual) ? atual : '';
  // lista do formulário: categorias da sua lista + sugestões padrão + criar nova
  const doForm = [...new Set([...cats, ...CATEGORIAS_PADRAO])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const fs = $('#form-item').categoriaSel;
  const escolhida = fs.value;
  fs.innerHTML = '<option value="">Sem categoria</option>' + doForm.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')
    + '<option value="__nova">➕ Nova categoria…</option>';
  if ([...fs.options].some((o) => o.value === escolhida)) fs.value = escolhida;
}

// ---------- dica de como descrever o item ----------
// Avalia o termo que o robô vai usar (termo de busca, ou o nome se ele estiver vazio) enquanto a pessoa digita.
const PALAVRAS_VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'para', 'pra', 'sem', 'em', 'a', 'o', 'as', 'os', 'um', 'uma']);
const AMBIGUAS = { placa: 'eletrônica, de vídeo…', capa: 'de chuva, de celular…', suporte: 'de TV, de parede…', adaptador: 'de tomada, de cápsula…', higienizador: 'de ar, de tênis…', organizador: 'de gaveta, de mesa…', short: 'de praia, de compressão…', base: 'maquiagem ou suporte?' };

function avaliarTermo(termo) {
  const ws = semAcento(termo).split(/[^a-z0-9]+/).filter((w) => w && !PALAVRAS_VAZIAS.has(w));
  const temMedida = /\d/.test(termo);
  const ambigua = ws.length <= 2 ? ws.map((w) => [w, AMBIGUAS[w]]).find(([, v]) => v) : null; // com 3+ palavras o contexto já desfaz a dúvida
  if (!ws.length) return null;
  const dicas = [];
  if (ws.length === 1) dicas.push('Uma palavra só traz qualquer coisa. Junte <b>tipo + detalhe</b>: material, estilo, marca ou medida.');
  if (ambigua) dicas.push(`“${esc(ambigua[0])}” tem vários sentidos (${esc(ambigua[1])}). Diga qual é, ou use <b>Ignorar ofertas</b> para descartar os errados.`);
  if (!temMedida && ws.length < 4) dicas.push('Se souber, inclua <b>medida, capacidade ou modelo</b> (2,80 m · 4 L · 500 ml · AFN-40).');
  dicas.push('Use o nome que as <b>lojas</b> usam, não o apelido (ex.: “porta tempero giratório”, não “organizador de tempero”).');
  const nivel = ws.length === 1 ? 'fraco' : (ws.length >= 3 || temMedida) && !ambigua ? 'bom' : 'medio';
  return { nivel, dicas };
}

function atualizarDicaTermo() {
  const f = $('#form-item');
  const termo = f.termoBusca.value.trim() || f.nome.value.trim();
  const caixa = $('#dica-termo');
  const r = avaliarTermo(termo);
  if (!r) { caixa.innerHTML = '<span class="desc">Dica: descreva como aparece nas lojas — tipo + detalhe + medida/modelo.</span>'; return; }
  const ROTULO = { fraco: ['vermelho', '● Muito genérico'], medio: ['amarelo', '● Dá para melhorar'], bom: ['verde', '● Boa descrição'] }[r.nivel];
  caixa.innerHTML = `<div><span class="tag ${ROTULO[0]}">${ROTULO[1]}</span>
      <span class="desc">o robô vai buscar: “${esc(termo)}”</span></div>
    <ul>${r.dicas.slice(0, r.nivel === 'bom' ? 1 : 3).map((d) => `<li>${d}</li>`).join('')}</ul>
    <div class="desc">Testar a busca: <a href="${esc(urlBuscaZoom(termo))}" target="_blank" rel="noopener">no Zoom ↗</a> ·
      <a href="${esc(urlBuscaPelando(termo))}" target="_blank" rel="noopener">no Pelando ↗</a></div>`;
}

// ---------- edição ----------
let editandoId = null;

function abrirForm(id) {
  editandoId = id || null;
  resetarExcluir();
  const f = $('#form-item');
  f.reset();
  f.nome.placeholder = 'Ex.: Air fryer Mondial 4L';
  f.categoria.hidden = true;
  f.categoria.required = false;
  const item = estado.itens.find((i) => i.id === id);
  $('#dlg-titulo').textContent = item ? 'Editar item' : 'Novo item';
  $('#btn-excluir').hidden = !item;
  if (item) {
    f.nome.value = item.nome || '';
    f.termoBusca.value = item.termoBusca || '';
    if (item.categoria && ![...f.categoriaSel.options].some((o) => o.value === item.categoria)) {
      f.categoriaSel.add(new Option(item.categoria, item.categoria), f.categoriaSel.options.length - 1);
    }
    f.categoriaSel.value = item.categoria || '';
    f.precoAlvo.value = item.precoAlvo ?? '';
    f.prioridade.value = item.prioridade || 'media';
    f.links.value = (item.links || []).map((l) => l.url).join('\n');
    f.observacao.value = item.observacao || '';
    f.excluir.value = item.excluir || '';
  }
  atualizarDicaTermo();
  $('#dlg-item').showModal();
}

// aplicar(lista) devolve a lista nova; assim a mesma mudança pode ser refeita sobre a versão mais recente do GitHub
async function persistir(msg, aplicar) {
  if (DEMO) { toast('Modo demonstração: nada foi salvo'); return; }
  if (temGithub()) {
    const local = estado.itens;
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      try {
        estado.itens = aplicar(await lerItensGithub()); // pega a versão mais nova (o Claude ou outro aparelho podem ter mudado)
        await gravarItensGithub(msg);
        preencherCategorias();
        render();
        aviso('');
        toast('Salvo ✓ Buscando ofertas para a lista nova…');
        buscarAgora({ soAcompanhar: true });
        return;
      } catch (e) {
        if (tentativa < 3 && /(409|422)/.test(e.message)) continue; // alguém salvou junto: tenta de novo
        estado.itens = local;
        toast('Não consegui salvar no GitHub');
        aviso(`Não consegui salvar no GitHub: ${esc(e.message)}. A alteração ainda aparece aqui; tente salvar de novo.`);
        return;
      }
    }
  }
  localStorage.setItem(LOCAL_KEY, JSON.stringify(estado.itens));
  toast('Salvo só neste aparelho');
  aviso('Esta alteração ficou salva <b>só neste aparelho</b> e ainda não entra na busca de ofertas. Configure o GitHub na aba <b>Configurar</b> para enviar.');
}

async function salvarItem(ev) {
  ev.preventDefault();
  const f = ev.target;
  const nome = f.nome.value.trim();
  if (!nome) return;
  const links = f.links.value.split(/\s+/).filter((s) => /^https?:\/\//i.test(s)).map((url) => ({ loja: lojaDaUrl(url), url }));
  const dados = {
    nome,
    termoBusca: f.termoBusca.value.trim() || nome,
    categoria: f.categoriaSel.value === '__nova' ? f.categoria.value.trim() : f.categoriaSel.value,
    precoAlvo: f.precoAlvo.value ? Number(f.precoAlvo.value) : null,
    prioridade: f.prioridade.value,
    observacao: f.observacao.value.trim(),
    excluir: f.excluir.value.trim(),
    links,
  };
  const editando = editandoId;
  let novoId = null;
  if (!editando) {
    novoId = slug(nome) || 'item';
    while (estado.itens.some((x) => x.id === novoId)) novoId += '-' + Math.random().toString(36).slice(2, 5);
  }
  const aplicar = (lista) => {
    const l = lista.map((x) => ({ ...x }));
    if (editando) {
      const i = l.findIndex((x) => x.id === editando);
      if (i >= 0) l[i] = { ...l[i], ...dados }; else l.push({ id: editando, ...dados, criadoEm: hojeISO() });
    } else if (!l.some((x) => x.id === novoId)) {
      l.push({ id: novoId, ...dados, criadoEm: hojeISO() });
    }
    return l;
  };
  estado.itens = aplicar(estado.itens);
  $('#dlg-item').close();
  preencherCategorias();
  render();
  await persistir(`${editando ? 'Edita' : 'Adiciona'} item: ${nome}`, aplicar);
  if (!editando) {
    const novo = estado.itens.find((x) => x.id === novoId);
    if (novo) convidarAlertas(novo);
  }
}

function resetarExcluir() {
  const btn = $('#btn-excluir');
  btn.dataset.confirmar = '';
  btn.textContent = 'Excluir';
}

async function excluirItem() {
  const item = estado.itens.find((i) => i.id === editandoId);
  if (!item) return;
  // confirmação dentro do site (a janela "OK/Cancelar" do navegador é bloqueada em alguns celulares e apps instalados)
  const btn = $('#btn-excluir');
  if (btn.dataset.confirmar !== '1') {
    btn.dataset.confirmar = '1';
    btn.textContent = 'Confirmar?';
    clearTimeout(excluirItem._t);
    excluirItem._t = setTimeout(resetarExcluir, 4000);
    return;
  }
  resetarExcluir();
  const id = item.id;
  const aplicar = (lista) => lista.filter((i) => i.id !== id);
  estado.itens = aplicar(estado.itens);
  $('#dlg-item').close();
  preencherCategorias();
  render();
  await persistir(`Remove item: ${item.nome}`, aplicar);
}

// ---------- aba Alertas: alertas nativos de cada site (sem robô, sem PC) ----------
const ALERTAS_LOCAL_KEY = 'radar.alertasLocais';
const hifens = (t) => semAcento(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const linkDoItem = (item, re) => (item.links || []).map((l) => l.url).find((u) => re.test(u));
function asinDoItem(item) {
  const p = estado.precos.itens?.[item.id] || {};
  const urls = [...(item.links || []).map((l) => l.url), ...(p.precos || []).map((x) => x.urlLoja || ''), ...(p.opcoes || []).map((x) => x.urlLoja || '')];
  for (const u of urls) { const m = String(u).match(/amazon\.com\.br\/(?:.*\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})/); if (m) return m[1]; }
  return null;
}

// cada serviço: como ligar o alerta e para onde o botão leva (já com o termo do item)
const SERVICOS = [
  {
    id: 'pelando', nome: 'Pelando', acao: 'Alerta de desejo',
    dica: () => 'Na busca, toque em “Criar alerta”. Avisa na hora em que alguém posta promoção.',
    recomendado: () => true,
    links: (item, t) => [['Abrir Pelando', urlBuscaPelando(t)]],
  },
  {
    id: 'zoom', nome: 'Zoom', acao: 'Alerta de preço',
    dica: (item) => linkDoItem(item, /zoom\.com\.br/) ? 'Na página do produto, ligue “Quer pagar mais barato?”.'
      : 'Escolha o produto e ligue “Quer pagar mais barato?” (precisa de conta no Zoom).',
    recomendado: (item) => !!linkDoItem(item, /zoom\.com\.br/) || !!(estado.precos.itens?.[item.id]?.opcoes || []).length,
    links: (item, t) => [['Abrir Zoom', linkDoItem(item, /zoom\.com\.br/) || urlBuscaZoom(t)]],
  },
  {
    id: 'mercadolivre', nome: 'Mercado Livre', acao: 'Favoritar ♡',
    dica: () => 'Favorite o produto: o app avisa quando um favorito baixa de preço.',
    recomendado: (item) => !!linkDoItem(item, /mercadoli(vre|bre)\./),
    links: (item, t) => [['Abrir Mercado Livre', linkDoItem(item, /mercadoli(vre|bre)\./) || `https://lista.mercadolivre.com.br/${hifens(t)}`]],
  },
  {
    id: 'amazon', nome: 'Amazon + Keepa', acao: 'Alerta de preço no Keepa',
    dica: () => 'Escolha o produto na Amazon e cadastre no Keepa o preço que quer pagar (aviso por e-mail ou Telegram).',
    recomendado: (item) => !!asinDoItem(item),
    links: (item, t) => {
      const asin = asinDoItem(item);
      return [
        ['Amazon', asin ? `https://www.amazon.com.br/dp/${asin}` : `https://www.amazon.com.br/s?k=${encodeURIComponent(t)}`],
        ['Keepa', asin ? `https://keepa.com/#!product/12-${asin}` : 'https://keepa.com/'],
      ];
    },
  },
  {
    id: 'shopee', nome: 'Shopee', acao: 'Curtir ♡',
    dica: () => 'Curta o produto: o app avisa quando um item curtido entra em promoção.',
    recomendado: (item) => !!linkDoItem(item, /shopee\./),
    links: (item, t) => [['Abrir Shopee', linkDoItem(item, /shopee\./) || `https://shopee.com.br/search?keyword=${encodeURIComponent(t)}`]],
  },
];

const alertasDo = (id) => estado.alertas?.[id] || {};
const qtdAlertas = (id) => SERVICOS.filter((s) => alertasDo(id)[s.id]).length;

let ordemAlertas = null; // ids na ordem mostrada; recalculada só ao abrir a aba
function renderAlertas({ reordenar = false } = {}) {
  if (reordenar || !ordemAlertas) {
    ordemAlertas = [...estado.itens].sort((a, b) => qtdAlertas(a.id) - qtdAlertas(b.id) || (PRIO[a.prioridade] ?? 1) - (PRIO[b.prioridade] ?? 1)).map((i) => i.id);
  }
  const pos = (id) => { const p = ordemAlertas.indexOf(id); return p < 0 ? Infinity : p; }; // itens novos vão para o fim
  const itens = [...estado.itens].sort((a, b) => pos(a.id) - pos(b.id));
  const comAlgum = estado.itens.filter((i) => qtdAlertas(i.id) > 0).length;
  const total = estado.itens.length;
  $('#progresso-alertas').innerHTML = total ? `<div class="progresso"><span style="width:${Math.round((comAlgum / total) * 100)}%"></span></div>
    <div class="desc">${comAlgum} de ${total} itens com pelo menos um alerta ligado</div>` : '';
  $('#lista-alertas').innerHTML = itens.length ? itens.map((item) => {
    const t = item.termoBusca || item.nome;
    const a = analisar(item);
    const feitos = qtdAlertas(item.id);
    return `<article class="card alerta-item" id="alerta-${esc(item.id)}">
      <div class="card-topo">${foto(fotoDoItem(a), 'l-foto', item.nome)}
        <div class="alerta-titulo"><h3>${esc(item.nome)}</h3>
          <div class="desc">busca: “${esc(t)}” · <button type="button" class="link" data-editar="${esc(item.id)}">melhorar descrição</button></div></div>
        <span class="tag ${feitos ? 'verde' : ''}">${feitos}/${SERVICOS.length}</span></div>
      <ul class="servicos">${SERVICOS.map((s) => {
        const feito = alertasDo(item.id)[s.id];
        return `<li class="servico ${feito ? 'feito' : ''}">
          <label class="chk-servico"><input type="checkbox" data-alerta="${esc(item.id)}|${s.id}" ${feito ? 'checked' : ''}>
            <span><b>${esc(s.nome)}</b> · ${esc(s.acao)}${!feito && s.recomendado(item) ? ' <span class="tag">recomendado</span>' : ''}
            <small>${feito ? `ligado em ${esc(dataCurta(feito))}` : esc(s.dica(item))}</small></span></label>
          <span class="botoes">${s.links(item, t).map(([rot, url]) => `<a class="btn pequeno" href="${esc(urlSegura(url))}" target="_blank" rel="noopener">${esc(rot)} ↗</a>`).join('')}</span>
        </li>`;
      }).join('')}</ul>
    </article>`;
  }).join('') : '<div class="vazio">Adicione itens na aba <b>Meus itens</b> para ligar os alertas.</div>';
}

// marcações: salva no GitHub (data/alertas.json, que não dispara o robô) ou só no aparelho
let alertasPendentes = [];
let alertasTimer = null;

async function lerAlertasGithub() {
  const c = cfg();
  try {
    const j = await gh(`contents/data/alertas.json?ref=${encodeURIComponent(c.branch || 'main')}`);
    return { dados: JSON.parse(b64dec(j.content) || '{}'), sha: j.sha };
  } catch (e) {
    if (/\b404\b/.test(e.message)) return { dados: {}, sha: null };
    throw e;
  }
}

function aplicarAlerta(dados, [id, servico, ligado]) {
  const d = { ...dados, [id]: { ...(dados[id] || {}) } };
  if (ligado) d[id][servico] = d[id][servico] || hojeISO(); else delete d[id][servico];
  if (!Object.keys(d[id]).length) delete d[id];
  return d;
}

async function salvarAlertas() {
  if (DEMO) { alertasPendentes = []; return toast('Modo demonstração: nada foi salvo'); }
  const ops = alertasPendentes;
  alertasPendentes = [];
  if (!temGithub()) {
    localStorage.setItem(ALERTAS_LOCAL_KEY, JSON.stringify(estado.alertas));
    return toast('Marcação salva neste aparelho');
  }
  const c = cfg();
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const { dados, sha } = await lerAlertasGithub();
      const novo = ops.reduce(aplicarAlerta, dados);
      await gh('contents/data/alertas.json', {
        method: 'PUT',
        body: JSON.stringify({ message: 'Atualiza alertas ligados', content: b64enc(JSON.stringify(novo, null, 2) + '\n'), ...(sha ? { sha } : {}), branch: c.branch || 'main' }),
      });
      estado.alertas = novo;
      return toast('Alertas salvos ✓');
    } catch (e) {
      if (tentativa < 3 && /(409|422)/.test(e.message)) continue;
      alertasPendentes = [...ops, ...alertasPendentes];
      return aviso(`Não consegui salvar as marcações de alerta: ${esc(e.message)}`);
    }
  }
}

function marcarAlerta(id, servico, ligado) {
  estado.alertas = aplicarAlerta(estado.alertas || {}, [id, servico, ligado]);
  alertasPendentes.push([id, servico, ligado]);
  renderAlertas();
  clearTimeout(alertasTimer);
  alertasTimer = setTimeout(salvarAlertas, 1200); // junta vários toques numa gravação só
}

// convite para ligar os alertas logo depois de adicionar um item
function convidarAlertas(item) {
  const c = $('#convite');
  c.innerHTML = `<span class="msg">🔔 <b>${esc(item.nome)}</b> foi adicionado. Ligue os alertas para ser avisada mesmo com o PC desligado.</span>
    <span class="acoes"><button class="btn pequeno primario" data-ir-alertas="${esc(item.id)}">Ligar alertas agora</button>
    <button class="btn pequeno" data-fechar-convite>Depois</button></span>`;
  c.hidden = false;
}

function irParaAlertas(id) {
  $('#convite').hidden = true;
  trocarAba('alertas');
  const el = document.getElementById(`alerta-${id}`);
  if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('destaque'); setTimeout(() => el.classList.remove('destaque'), 2500); }
}

// ---------- trazer produtos das contas: menu Compartilhar e importar links ----------
const extrairLinks = (texto) => [...new Set((String(texto || '').match(/https?:\/\/[^\s<>"']+/g) || []).map((u) => u.replace(/[).,;!?]+$/, '')))];

// nome do produto a partir do endereço (a maioria das lojas põe o nome no link)
function nomeDoLink(url) {
  let u;
  try { u = new URL(url); } catch { return ''; }
  const partes = u.pathname.split('/').map((p) => { try { return decodeURIComponent(p); } catch { return p; } }).filter(Boolean);
  let slug = '';
  const iDp = partes.findIndex((p) => p === 'dp' || p === 'gp');
  if (/amazon\./.test(u.hostname) && iDp > 0) slug = partes[iDp - 1];
  else if (/mercadoli(vre|bre)/.test(u.hostname)) slug = (partes.find((p) => /^MLB-?\d+-/.test(p)) || partes[0] || '').replace(/^MLB-?\d+-/, '').replace(/-_JM$/, '');
  else if (/shopee\./.test(u.hostname)) slug = (partes.find((p) => /-i\.\d+\.\d+$/.test(p)) || '').replace(/-i\.\d+\.\d+$/, '');
  else if (/magazineluiza|magalu/.test(u.hostname)) slug = partes[0] || '';
  else slug = partes.filter((p) => p.includes('-')).sort((a, b) => b.length - a.length)[0] || '';
  const nome = slug.replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
  return nome.length >= 4 && !/^[A-Z0-9]{8,}$/.test(nome) ? (nome.charAt(0).toUpperCase() + nome.slice(1)).slice(0, 90) : '';
}

// nome a partir do título/texto que o app manda ao compartilhar ("Confira X por R$ 29,90! https://…")
function nomeCompartilhado(titulo, texto) {
  for (const bruto of [titulo, texto]) {
    let t = String(bruto || '').replace(/https?:\/\/\S+/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
    t = t.replace(/^(confira|olha|veja|achei|compre|d[áa] uma olhada|olha s[óo]|encontrei)[^:]*:\s*/i, '')
      .replace(/^(confira|olha|veja)\s+/i, '')
      .replace(/\s+(por|a partir de|de)\s+R\$\s?[\d.,]+.*$/i, '').replace(/R\$\s?[\d.,]+.*$/i, '')
      .replace(/\s+(no|na)\s+(mercado livre|amazon|shopee|magalu|aliexpress|shein)\b.*$/i, '')
      .replace(/[\s!.,:;-]+$/, '').replace(/\s+/g, ' ').trim();
    if (t.length >= 4 && !/^(mercado livre|amazon|shopee|magalu|aliexpress)$/i.test(t)) return t.slice(0, 90);
  }
  return '';
}

// o celular abriu o Radar pelo menu Compartilhar: abre o formulário já preenchido
function receberCompartilhado() {
  const q = new URLSearchParams(location.search);
  if (!q.has('link') && !q.has('texto') && !q.has('titulo')) return;
  const links = extrairLinks(`${q.get('link') || ''} ${q.get('texto') || ''}`);
  const nome = nomeCompartilhado(q.get('titulo'), q.get('texto')) || nomeDoLink(links[0]);
  history.replaceState(null, '', location.pathname);
  trocarAba('itens');
  abrirForm();
  const f = $('#form-item');
  f.nome.value = nome;
  f.links.value = links.join('\n');
  atualizarDicaTermo();
  if (!nome) {
    // apps como o do Mercado Livre mandam só o link curto, sem o nome
    f.nome.placeholder = `${links.length ? lojaDaUrl(links[0]) : 'O app'} não mandou o nome: digite aqui`;
    f.nome.focus();
  }
  toast(!links.length ? 'Não veio link; preencha o nome e salve' : nome ? 'Produto recebido: confira o nome e salve' : 'Link recebido: falta só o nome do produto');
}

// importar vários links de uma vez (favoritos, lista de desejos, conversa…)
let previaImportar = [];
function atualizarPreviaImportar() {
  const f = $('#form-importar');
  const jaTem = new Set(estado.itens.flatMap((i) => (i.links || []).map((l) => l.url)));
  previaImportar = extrairLinks(f.texto.value).map((url) => ({ url, nome: nomeDoLink(url), loja: lojaDaUrl(url), repetido: jaTem.has(url) }));
  $('#previa-importar').innerHTML = previaImportar.length ? previaImportar.map((p, i) => `
    <div class="linha-importar ${p.repetido ? 'repetido' : ''}">
      <input type="checkbox" data-imp-chk="${i}" ${p.repetido ? '' : 'checked'} aria-label="Importar este link">
      <div><input data-imp-nome="${i}" value="${esc(p.nome)}" placeholder="Nome do produto (o link não traz)">
        <span class="desc">${esc(p.loja)}${p.repetido ? ' · já está na sua lista' : ''}</span></div>
    </div>`).join('') : '<span class="desc">Nenhum link encontrado ainda.</span>';
  contarImportar();
}
function contarImportar() {
  const n = $$('[data-imp-chk]').filter((c) => c.checked).length;
  const b = $('#btn-confirmar-importar');
  b.disabled = !n;
  b.textContent = n ? `Adicionar ${n} item(ns)` : 'Adicionar';
}
async function confirmarImportar(ev) {
  ev.preventDefault();
  const escolhidos = previaImportar.map((p, i) => ({ ...p, nome: ($(`[data-imp-nome="${i}"]`).value || '').trim(), ok: $(`[data-imp-chk="${i}"]`).checked }))
    .filter((p) => p.ok).map((p) => ({ ...p, nome: p.nome || `Produto ${p.loja}` }));
  if (!escolhidos.length) return;
  const usados = new Set(estado.itens.map((i) => i.id));
  const novos = escolhidos.map((p) => {
    let id = slug(p.nome) || 'item';
    while (usados.has(id)) id += '-' + Math.random().toString(36).slice(2, 5);
    usados.add(id);
    return { id, nome: p.nome, termoBusca: p.nome, categoria: '', precoAlvo: null, prioridade: 'media', observacao: '', excluir: '',
      links: [{ loja: p.loja, url: p.url }], criadoEm: hojeISO() };
  });
  const aplicar = (lista) => [...lista, ...novos.filter((n) => !lista.some((x) => x.id === n.id))];
  estado.itens = aplicar(estado.itens);
  $('#dlg-importar').close();
  preencherCategorias();
  render();
  await persistir(`Importa ${novos.length} item(ns)`, aplicar);
  if (novos.length === 1) convidarAlertas(novos[0]);
  else {
    const c = $('#convite');
    c.innerHTML = `<span class="msg">📥 <b>${novos.length} itens</b> importados. Dica: confira os nomes (toque em ✏️) e ligue os alertas.</span>
      <span class="acoes"><button class="btn pequeno primario" data-ir-alertas="${esc(novos[0].id)}">Ligar alertas</button>
      <button class="btn pequeno" data-fechar-convite>Depois</button></span>`;
    c.hidden = false;
  }
}
function abrirImportar() {
  const f = $('#form-importar');
  f.reset();
  atualizarPreviaImportar();
  $('#dlg-importar').showModal();
}

// botão "Instalar o Radar" (o Chrome avisa quando o site pode ser instalado)
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; const b = $('#btn-instalar'); if (b) b.hidden = false; });

// ---------- buscar ofertas agora (dispara o robô no GitHub Actions) ----------
const WORKFLOW = 'atualizar-ofertas.yml';
let buscando = false;

function estadoBusca(texto, ativo) {
  const b = $('#btn-buscar');
  b.disabled = ativo;
  b.textContent = ativo ? '⏳ Buscando…' : '🔄 Buscar agora';
  if (texto) $('#status-atualizacao').textContent = texto;
}

async function buscarAgora({ soAcompanhar = false } = {}) {
  if (DEMO) return toast('Modo demonstração: nada é buscado');
  if (!temGithub()) {
    toast('Configure o GitHub primeiro');
    return trocarAba('config');
  }
  if (buscando) return;
  buscando = true;
  if (soAcompanhar) estadoBusca('Atualizando ofertas da lista…', true);
  const inicio = Date.now();
  const relogio = () => { const s = Math.round((Date.now() - inicio) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  try {
    estadoBusca('Pedindo ao robô para buscar ofertas…', true);
    const c = cfg();
    // se já houver uma busca rodando, acompanha ela em vez de abrir outra
    const lista = await gh(`actions/workflows/${WORKFLOW}/runs?per_page=5`);
    let run = lista.workflow_runs.find((r) => r.status !== 'completed');
    if (!run && soAcompanhar) {
      // a gravação da lista dispara o robô sozinha; espera ele aparecer
      for (let i = 0; i < 10 && !run; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        run = (await gh(`actions/workflows/${WORKFLOW}/runs?per_page=3`)).workflow_runs.find((r) => r.status !== 'completed');
      }
      if (!run) return;
    }
    if (!run) {
      const marco = new Date(Date.now() - 10000).toISOString();
      await gh(`actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: c.branch || 'main' }) });
      for (let i = 0; i < 15 && !run; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const l = await gh(`actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=5`);
        run = l.workflow_runs.find((r) => r.created_at >= marco.slice(0, 19));
      }
      if (!run) throw new Error('o GitHub não iniciou a busca');
    }
    while (run.status !== 'completed') {
      estadoBusca(`Buscando preços e cupons… ${relogio()} (leva 1 a 2 minutos)`, true);
      await new Promise((r) => setTimeout(r, 5000));
      run = await gh(`actions/runs/${run.id}`);
    }
    if (run.conclusion !== 'success') {
      aviso(`A busca terminou com erro. <a href="${esc(urlSegura(run.html_url))}" target="_blank" rel="noopener">Ver detalhes no GitHub</a>.`);
      toast('A busca falhou');
    } else {
      await carregar();
      toast(`Ofertas atualizadas em ${relogio()} ✓`);
    }
  } catch (e) {
    aviso(`Não consegui buscar agora: ${esc(e.message)}`);
    toast('Não consegui buscar agora');
  } finally {
    buscando = false;
    estadoBusca('', false);
  }
}

// ---------- eventos ----------
function trocarAba(nome) {
  if (nome === 'alertas') renderAlertas({ reordenar: true });
  $$('.aba').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
  $$('.painel').forEach((p) => (p.hidden = p.id !== `painel-${nome}`));
  $('#btn-novo').hidden = nome !== 'itens';
}

function iniciar() {
  $$('.aba').forEach((b) => b.addEventListener('click', () => trocarAba(b.dataset.aba)));
  ['#f-busca', '#f-categoria', '#f-ordem', '#f-alvo'].forEach((s) => $(s).addEventListener('input', render));
  $('#btn-novo').addEventListener('click', () => abrirForm());
  $('#btn-cancelar').addEventListener('click', () => $('#dlg-item').close());
  $('#btn-excluir').addEventListener('click', excluirItem);
  $('#form-item').addEventListener('submit', salvarItem);
  ['nome', 'termoBusca'].forEach((n) => $('#form-item')[n].addEventListener('input', atualizarDicaTermo));
  $('#form-item').categoriaSel.addEventListener('change', (ev) => {
    const nova = ev.target.value === '__nova';
    const campo = $('#form-item').categoria;
    campo.hidden = !nova;
    campo.required = nova;
    if (nova) { campo.value = ''; campo.focus(); }
  });
  $('#btn-recarregar').addEventListener('click', carregar);
  document.addEventListener('change', (ev) => {
    const chk = ev.target.closest('[data-alerta]');
    if (!chk) return;
    const [id, servico] = chk.dataset.alerta.split('|');
    marcarAlerta(id, servico, chk.checked);
  });
  $('#btn-buscar').addEventListener('click', buscarAgora);
  $$('.btn-visao').forEach((b) => b.addEventListener('click', () => { localStorage.setItem(VISAO_KEY, b.dataset.visao); marcarVisao(); render(); }));
  marcarVisao();

  document.addEventListener('click', async (ev) => {
    const ed = ev.target.closest('[data-editar]');
    if (ed) return abrirForm(ed.dataset.editar);
    const ir = ev.target.closest('[data-ir-alertas]');
    if (ir) return irParaAlertas(ir.dataset.irAlertas);
    if (ev.target.closest('[data-fechar-convite]')) { $('#convite').hidden = true; return; }
    const cp = ev.target.closest('[data-copiar]');
    if (cp) {
      try { await navigator.clipboard.writeText(cp.dataset.copiar); toast(`Cupom ${cp.dataset.copiar} copiado`); }
      catch { prompt('Copie o cupom:', cp.dataset.copiar); }
    }
  });

  // configuração do GitHub
  const fc = $('#form-config');
  const c = cfg();
  fc.owner.value = c.owner || '';
  fc.repo.value = c.repo || '';
  fc.branch.value = c.branch || 'main';
  $('#config-status').textContent = c.token ? 'Token salvo neste navegador.' : 'Nenhum token salvo.';
  fc.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const novo = { owner: fc.owner.value.trim(), repo: fc.repo.value.trim(), branch: fc.branch.value.trim() || 'main', token: fc.token.value.trim() || cfg().token };
    localStorage.setItem(CFG_KEY, JSON.stringify(novo));
    fc.token.value = '';
    try {
      const remotos = await lerItensGithub();
      const locais = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
      if (locais?.length) {
        const porId = new Map(remotos.map((i) => [i.id, i]));
        const novos = locais.filter((i) => !porId.has(i.id));
        const alterados = locais.filter((i) => porId.has(i.id) && JSON.stringify(porId.get(i.id)) !== JSON.stringify(i));
        const qtd = novos.length + alterados.length;
        // envia sem perguntar (a janela de confirmação do navegador pode ser bloqueada) e avisa o que foi enviado
        if (qtd) {
          toast(`Enviando ${novos.length} item(ns) novo(s) e ${alterados.length} editado(s) deste aparelho`);
          for (const i of alterados) porId.set(i.id, i);
          estado.itens = [...porId.values(), ...novos];
          await gravarItensGithub(`Envia ${qtd} alteração(ões) feitas no aparelho`);
        }
        localStorage.removeItem(LOCAL_KEY);
      }
      $('#config-status').textContent = 'Conectado ao GitHub ✓';
      toast('Conectado ao GitHub ✓');
      await carregar();
      trocarAba('itens');
    } catch (e) {
      $('#config-status').textContent = `Falhou: ${e.message}`;
    }
  });
  $('#btn-limpar-config').addEventListener('click', () => {
    const atual = cfg();
    delete atual.token;
    localStorage.setItem(CFG_KEY, JSON.stringify(atual));
    $('#config-status').textContent = 'Token removido deste navegador.';
  });
  $('#btn-exportar').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ itens: estado.itens }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `itens-${hojeISO()}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // importar / compartilhar / instalar
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-abrir-importar]')) abrirImportar();
    if (ev.target.closest('[data-fechar-importar]')) $('#dlg-importar').close();
  });
  $('#form-importar').texto.addEventListener('input', atualizarPreviaImportar);
  $('#previa-importar').addEventListener('change', contarImportar);
  $('#form-importar').addEventListener('submit', confirmarImportar);
  $('#btn-instalar').addEventListener('click', async () => {
    if (!pedidoInstalar) return;
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice;
    pedidoInstalar = null;
    $('#btn-instalar').hidden = true;
  });
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});

  carregar().then(receberCompartilhado);
}

iniciar();
