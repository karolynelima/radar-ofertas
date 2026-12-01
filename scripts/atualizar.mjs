#!/usr/bin/env node
// Robô diário do Radar de Ofertas.
// Lê data/itens.json e gera:
//   data/precos.json       -> preço por loja (Zoom/Buscapé + links diretos), histórico, situação do preço e promoções do Pelando
//   data/cupons-robo.json  -> cupons por loja (Pelando + Promobit)
// Uso: node scripts/atualizar.mjs [--so=id-do-item] [--sem-cupons]
// Sem dependências: precisa de Node 20+.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const PASTA_DADOS = ARGS.dados ? path.resolve(ARGS.dados) : path.join(RAIZ, 'data');
const ARQ = (n) => path.join(PASTA_DADOS, n);

// O robô se identifica pelo nome (não finge ser navegador) e segue as regras gerais (User-agent: *) do robots.txt.
const UA = 'RadarDeOfertas/1.0 (robo pessoal de precos; +https://github.com/karolynelima/radar-ofertas)';
const PAUSA_MS = 1500;          // educação com os sites: 1 requisição a cada 1,5 s
const DIAS_POST = 10;           // posts do Pelando mais velhos que isso são ignorados
const MAX_CUPONS_LOJA = 10;
const MAX_HISTORICO = 400;

// ---------------- utilidades ----------------
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // AAAA-MM-DD
const log = (...a) => console.log(...a);
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const normLoja = (s) => {
  const n = sem(s).replace(/[^a-z0-9]/g, '');
  const ALIAS = { magazineluiza: 'magalu', mercadolibre: 'mercadolivre', oboticario: 'boticario', amazoncombr: 'amazon', amazonbr: 'amazon', kabum: 'kabum' };
  return ALIAS[n] || n;
};
const decodeHtml = (s) => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const textoLimpo = (s) => decodeHtml(String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

let ultimaReq = 0;
async function baixar(url) {
  const espera = ultimaReq + PAUSA_MS - Date.now();
  if (espera > 0) await dormir(espera);
  ultimaReq = Date.now();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Accept: 'text/html,application/xhtml+xml' } });
    const html = await r.text();
    return { ok: r.ok, status: r.status, url: r.url, html };
  } catch (e) {
    return { ok: false, status: 0, url, html: '', erro: e.name === 'AbortError' ? 'tempo esgotado' : e.message };
  } finally { clearTimeout(t); }
}

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1].trim());
      const lista = Array.isArray(j) ? j : [j];
      for (const x of lista) out.push(...(x['@graph'] || [x]));
    } catch { /* bloco inválido: ignora */ }
  }
  return out;
}
const imagemDe = (v) => {
  const x = [].concat(v || [])[0];
  const u = typeof x === 'string' ? x : x?.url || x?.contentUrl || '';
  return /^https?:\/\//.test(u) ? u : null;
};
const ogImage = (html) => decodeHtml((html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i) || [])[1] || '') || null;
const tipo = (x, t) => [].concat(x?.['@type'] || []).includes(t);

function numeroBR(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

const LOJAS = [
  ['zoom.com.br', 'Zoom'], ['buscape.com.br', 'Buscapé'],
  ['amazon.', 'Amazon'], ['mercadolivre.', 'Mercado Livre'], ['mercadolibre.', 'Mercado Livre'],
  ['shopee.', 'Shopee'], ['aliexpress.', 'AliExpress'], ['shein.', 'Shein'],
  ['magazineluiza.', 'Magalu'], ['magalu.', 'Magalu'], ['americanas.', 'Americanas'],
  ['casasbahia.', 'Casas Bahia'], ['kabum.', 'KaBuM!'], ['netshoes.', 'Netshoes'], ['centauro.', 'Centauro'],
  ['sephora.', 'Sephora'], ['belezanaweb.', 'Beleza na Web'], ['boticario.', 'O Boticário'], ['nike.', 'Nike'], ['adidas.', 'Adidas'],
];
function lojaDaUrl(url) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Loja'; }
  const a = LOJAS.find(([d]) => host.includes(d));
  if (a) return a[1];
  const b = host.split('.')[0];
  return b.charAt(0).toUpperCase() + b.slice(1);
}
const ehComparador = (url) => /(^|\.)(zoom|buscape)\.com\.br$/.test((() => { try { return new URL(url).hostname; } catch { return ''; } })());

// ---------------- Zoom / Buscapé (página de produto) ----------------
async function lerComparador(url) {
  const r = await baixar(url);
  if (!r.ok) return { erro: r.erro || `HTTP ${r.status}` };
  const prod = jsonLd(r.html).find((x) => tipo(x, 'Product'));
  if (!prod?.offers) return { erro: 'página sem dados de produto' };

  const lista = [].concat(prod.offers.offers || []);
  // a página do Zoom traz o código do produto na Amazon (link das avaliações): dá o link direto da Amazon
  const asin = (r.html.match(/amazon\.com\.br\/product-reviews\/([A-Z0-9]{10})/) || [])[1];
  const porLoja = new Map();
  for (const o of lista) {
    const loja = (typeof o.offeredBy === 'string' ? o.offeredBy : o.offeredBy?.name || o.seller?.name || '').trim();
    const preco = numeroBR(o.price);
    if (!loja || !preco) continue;
    const atual = porLoja.get(normLoja(loja));
    const urlLoja = normLoja(loja) === 'amazon' && asin ? `https://www.amazon.com.br/dp/${asin}` : null;
    if (!atual || preco < atual.preco) porLoja.set(normLoja(loja), { loja, preco, url: o.url || url, urlLoja });
  }
  // histórico (vem dentro do HTML: {"date":"2026-10-19","price":259,...}); pega o menor preço de cada dia
  const dias = new Map();
  for (const m of r.html.replace(/\\"/g, '"').matchAll(/"date":"(\d{4}-\d\d-\d\d)","price":([\d.]+)/g)) {
    const p = +m[2];
    if (p > 0 && (!dias.has(m[1]) || p < dias.get(m[1]))) dias.set(m[1], p);
  }
  const historico = [...dias].sort(([a], [b]) => a.localeCompare(b)).map(([data, menor]) => ({ data, menor }));
  return {
    nome: prod.name,
    imagem: imagemDe(prod.image) || imagemDe(lista[0]?.image) || ogImage(r.html),
    ofertas: [...porLoja.values()],
    menor: numeroBR(prod.offers.lowPrice),
    maior: numeroBR(prod.offers.highPrice),
    qtdOfertas: prod.offers.offerCount ?? lista.length,
    historico,
  };
}

// ---------------- link direto da loja ----------------
async function lerLoja(url) {
  const r = await baixar(url);
  if (!r.ok) return { erro: r.erro || `HTTP ${r.status}` };
  const h = r.html;
  if (/captcha|robot check|Digite os caracteres/i.test(h) && h.length < 20000) return { erro: 'loja bloqueou o robô' };
  // 1) JSON-LD Product
  for (const x of jsonLd(h)) {
    if (!tipo(x, 'Product')) continue;
    for (const o of [].concat(x.offers || [])) {
      const p = numeroBR(o.price ?? o.lowPrice ?? o.priceSpecification?.price);
      if (p) return { preco: p, imagem: imagemDe(x.image) || ogImage(h) };
    }
  }
  // 2) metatags
  const meta = h.match(/<meta[^>]+(?:property|name|itemprop)="(?:product:price:amount|og:price:amount|price)"[^>]+content="([^"]+)"/i)
    || h.match(/itemprop="price"[^>]*content="([^"]+)"/i);
  if (meta && numeroBR(meta[1])) return { preco: numeroBR(meta[1]), imagem: ogImage(h) };
  // 3) Amazon
  const amz = h.match(/class="a-offscreen">\s*R\$\s*([\d.,]+)/);
  if (amz) return { preco: numeroBR(amz[1]), imagem: ogImage(h) || decodeHtml((h.match(/id="landingImage"[^>]+src="([^"]+)"/) || [])[1] || '') || null };
  return { erro: 'não achei o preço na página' };
}

// ---------------- Pelando: posts de promoção ----------------
const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'para', 'pra', 'sem', 'em', 'a', 'o', 'as', 'os', 'kit', 'novo', 'nova']);
const tokens = (s) => sem(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t.length >= 2 && !PARADAS.has(t));

function parecido(termo, titulo) {
  const tt = tokens(termo);
  if (!tt.length) return false;
  const palavras = tokens(titulo);
  const tituloJunto = palavras.join('');
  // palavra igual ou plural/variação curta ("sapato" ~ "sapatos"); nunca dentro de outra ("umidificador" ≠ "desumidificador").
  // Só códigos de modelo (com número) podem aparecer colados: "afn40" acha "AFN-40".
  const tem = (t) => palavras.some((p) => p === t || (p.startsWith(t) && p.length - t.length <= 2) || (t.startsWith(p) && t.length - p.length <= 2 && p.length >= 4))
    || (/\d/.test(t) && tituloJunto.includes(t));
  // códigos de modelo (têm número) são obrigatórios: evita trazer outro modelo
  if (tt.filter((t) => /\d/.test(t)).some((t) => !tem(t))) return false;
  // a primeira palavra é o tipo de produto ("short", "cortina", "caixa"…): tem que estar no título
  // (evita "short muay thai rosa" trazer "bandagem muay thai rosa")
  if (!/\d/.test(tt[0]) && !tem(tt[0])) return false;
  return tt.filter(tem).length / tt.length >= 0.7;
}

function propsAstro(html, componente) {
  const m = html.match(new RegExp(`component-export="${componente}"[^>]*props="([^"]*)"`));
  if (!m) return null;
  const un = (v) => {
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number') {
      const [t, x] = v;
      if (t === 1) return x.map(un);
      if (t === 0) return x && typeof x === 'object' ? (Array.isArray(x) ? x.map(un) : Object.fromEntries(Object.entries(x).map(([k, y]) => [k, un(y)]))) : x;
      return x;
    }
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, un(y)]));
    return v;
  };
  try { return un(JSON.parse(decodeHtml(m[1]))); } catch { return null; }
}

// ---------------- Zoom: busca pelo termo (formato /busca/termo, publicado no sitemap do Zoom) ----------------
const MAX_OPCOES = 3;
const urlBuscaZoom = (termo) => `https://www.zoom.com.br/busca/${sem(termo).replace(/[^a-z0-9]+/g, '+').replace(/^\+|\+$/g, '')}`;

async function buscaZoom(termo, excluir = []) {
  const url = urlBuscaZoom(termo);
  const r = await baixar(url);
  if (!r.ok) return { erro: r.erro || `HTTP ${r.status}`, url };
  const cards = r.html.split('data-testid="product-card"').slice(1);
  if (!cards.length) return { opcoes: [], url };
  const lista = [];
  for (const c of cards.slice(0, 24)) {
    const nome = textoLimpo((c.match(/data-testid="product-card::name"[^>]*>([\s\S]*?)<\/h2>/) || [])[1]);
    const preco = numeroBR(textoLimpo((c.match(/data-testid="product-card::price"[^>]*>([\s\S]*?)<\/div>/) || [])[1]));
    const href = decodeHtml((c.match(/href="([^"]+)"/) || [])[1] || '');
    // dois formatos: página de produto ("/categoria/produto?…") ou oferta direta de uma loja ("https://www.zoom.com.br/lead?oid=…")
    const link = href.startsWith('/') ? 'https://www.zoom.com.br' + href.split('?')[0]
      : /^https:\/\/www\.zoom\.com\.br\//.test(href) ? href : null;
    if (!nome || !preco || !link) continue;
    const t = tokens(nome);
    if (!parecido(termo, nome) || excluir.some((x) => t.some((p) => p === x || (p.startsWith(x) && p.length - x.length <= 2)))) continue;
    lista.push({
      nome, preco,
      loja: (textoLimpo((c.match(/aria-label="Menor preço"[^>]*>([\s\S]*?)<\/div>/) || [])[1])
        || textoLimpo((c.match(/data-area="merchant"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/) || [])[1])).replace(/^Via\s+/i, ''),
      lojas: +(textoLimpo((c.match(/data-area="store-count"[^>]*>([\s\S]*?)<\/div>/) || [])[1]).match(/\d+/) || [1])[0],
      imagem: decodeHtml((c.match(/<img[^>]+src="(https:[^"]+)"/) || [])[1] || '') || null,
      url: link,
    });
  }
  // entre os mais relevantes (ordem do Zoom), os mais baratos
  const vistos = new Set();
  const unicos = lista.filter((o) => { const k = sem(o.nome); if (vistos.has(k)) return false; vistos.add(k); return true; });
  const opcoes = unicos.slice(0, 10).sort((a, b) => a.preco - b.preco).slice(0, MAX_OPCOES);
  for (const o of opcoes) await linkDireto(o);
  return { opcoes, total: lista.length, url };
}

// ---------------- link direto da loja ----------------
// Zoom só leva à loja pelo redirecionamento /lead (proibido para robôs). Então:
//  - página de produto do Zoom -> Amazon: código do produto (ASIN) na página
//  - KaBuM: procura o produto na busca da própria KaBuM (permitida no robots.txt dela)
//  - senão fica o link do Zoom (o site mostra "via Zoom")
const parecidos = (a, b) => {
  const ta = new Set(tokens(a)), tb = tokens(b);
  const comum = tb.filter((t) => ta.has(t)).length;
  return comum / Math.max(1, Math.min(ta.size, tb.length)) >= 0.6;
};

async function linkKabum(nome) {
  const termo = tokens(nome).slice(0, 6).join('-');
  const r = await baixar(`https://www.kabum.com.br/busca/${termo}`);
  if (!r.ok) return null;
  for (const p of jsonLd(r.html).filter((x) => tipo(x, 'Product'))) {
    const url = p.url || [].concat(p.offers || [])[0]?.url;
    if (url && /kabum\.com\.br\/produto\//.test(url) && parecidos(nome, p.name || '')) return url;
  }
  return null;
}

async function linkDireto(o) {
  if (/zoom\.com\.br\/(?!lead)/.test(o.url)) {
    const z = await lerComparador(o.url);
    if (!z.erro) {
      const daLoja = z.ofertas.find((x) => normLoja(x.loja) === normLoja(o.loja)) || z.ofertas.sort((a, b) => a.preco - b.preco)[0];
      if (daLoja?.urlLoja) { o.urlLoja = daLoja.urlLoja; o.loja = daLoja.loja; o.preco = daLoja.preco; }
      if (!o.imagem && z.imagem) o.imagem = z.imagem;
    }
  }
  if (!o.urlLoja && normLoja(o.loja) === 'kabum') o.urlLoja = await linkKabum(o.nome);
  return o;
}

async function postsPelando(termo, excluir = []) {
  const r = await baixar(`https://www.pelando.com.br/busca/${encodeURIComponent(termo)}`);
  if (!r.ok) return { erro: r.erro || `HTTP ${r.status}`, posts: [] };
  const p = propsAstro(r.html, 'SearchFeedContent');
  const deals = p?.initialData?.deals?.deals;
  if (!Array.isArray(deals)) return { erro: 'formato da busca mudou', posts: [] };
  const limite = Date.now() - DIAS_POST * 864e5;
  const posts = deals
    .filter((d) => d.status === 'active' && d.price > 0 && (d.temperature ?? 0) >= 0)
    .filter((d) => new Date(d.createdAt).getTime() >= limite)
    .filter((d) => parecido(termo, d.title))
    .filter((d) => { const t = tokens(d.title); return !excluir.some((x) => t.some((p) => p === x || (p.startsWith(x) && p.length - x.length <= 2))); })
    .map((d) => ({
      titulo: d.title,
      preco: d.price,
      loja: d.store?.name || '',
      // link original da loja, que o próprio post do Pelando informa; o post fica como referência
      url: /^https?:\/\//.test(d.sourceUrl || '') ? d.sourceUrl : `https://www.pelando.com.br/d/${d.slug}`,
      post: `https://www.pelando.com.br/d/${d.slug}`,
      data: d.createdAt?.slice(0, 10),
      freteGratis: !!d.freeShipping,
      imagem: (d.imageSrcset || []).find((i) => i.width >= 200)?.url || d.imageUrl || null,
      fonte: 'Pelando',
    }));
  return { posts };
}

// ---------------- cupons por loja ----------------
const SLUG_PELANDO = { amazon: 'amazon', mercadolivre: 'mercado-livre', magalu: 'magalu', shopee: 'shopee', aliexpress: 'aliexpress' };
const SLUG_PROMOBIT = {
  amazon: 'amazon', mercadolivre: 'mercado-livre', magalu: 'magazine-luiza', shopee: 'shopee', aliexpress: 'aliexpress',
  shein: 'shein', americanas: 'americanas', casasbahia: 'casas-bahia', kabum: 'kabum', netshoes: 'netshoes',
  centauro: 'centauro', sephora: 'sephora', nike: 'nike', adidas: 'adidas', belezanaweb: 'beleza-na-web',
};

async function cuponsPelando(loja, slug) {
  const r = await baixar(`https://www.pelando.com.br/cupons-de-descontos/${slug}`);
  if (!r.ok) return null;
  const out = [];
  for (const art of r.html.split('<article').slice(1)) {
    const codigo = (art.match(/data-copy-code="([^"]+)"/) || [])[1];
    const titulo = textoLimpo((art.match(/class="card__title"[^>]*>([\s\S]*?)<\/h2>/) || [])[1]);
    if (!titulo || /expirad/i.test(art.slice(0, 400))) continue;
    const id = (art.match(/data-deal-id="([^"]+)"/) || [])[1];
    out.push({
      loja, codigo: codigo ? decodeHtml(codigo) : '',
      descricao: titulo, detalhe: textoLimpo((art.match(/class="card__description"[^>]*>([\s\S]*?)<\/p>/) || [])[1]),
      validade: null, fonte: `https://www.pelando.com.br/cupons-de-descontos/${slug}`, origem: 'Pelando', id,
    });
  }
  return out;
}

async function cuponsPromobit(loja, slug) {
  const r = await baixar(`https://www.promobit.com.br/cupons/loja/${slug}/`);
  if (!r.ok) return null;
  if (!r.url.includes(`/cupons/loja/${slug}`)) return [];
  const m = r.html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  let lista = [];
  try { lista = JSON.parse(m[1]).props?.pageProps?.serverCoupons?.coupons || []; } catch { return null; }
  const agora = Date.now();
  return lista
    .filter((c) => c.couponStatusName === 'APPROVED' && (!c.couponUntil || new Date(c.couponUntil.replace(/(\d\d)(\d\d)$/, '$1:$2')).getTime() > agora))
    .map((c) => ({
      loja, codigo: c.couponCode || '',
      descricao: textoLimpo(c.couponTitle),
      detalhe: [c.couponDiscount, c.couponDiscountOn && `em ${c.couponDiscountOn}`, ...(c.couponTag || [])].filter(Boolean).join(' · '),
      validade: c.couponUntil ? c.couponUntil.slice(0, 10) : null,
      fonte: `https://www.promobit.com.br/cupons/loja/${slug}/`, origem: 'Promobit', id: String(c.couponId),
    }));
}

function juntarCupons(listas) {
  const vistos = new Map();
  for (const c of listas.flat()) {
    const chave = c.codigo ? `cod:${c.codigo.toUpperCase()}` : `txt:${sem(c.descricao).slice(0, 60)}`;
    const ja = vistos.get(chave);
    if (!ja) vistos.set(chave, { ...c, origens: [c.origem] });
    else {
      if (!ja.origens.includes(c.origem)) ja.origens.push(c.origem);
      if (!ja.validade && c.validade) ja.validade = c.validade;
      if (!ja.detalhe && c.detalhe) ja.detalhe = c.detalhe;
    }
  }
  // com código primeiro, depois os que valem por mais tempo
  return [...vistos.values()]
    .sort((a, b) => (!!b.codigo - !!a.codigo) || ((a.validade || '9999') < (b.validade || '9999') ? 1 : -1))
    .slice(0, MAX_CUPONS_LOJA)
    .map(({ origem, id, ...c }) => c);
}

// ---------------- situação do preço (igual à ideia do Zoom) ----------------
function situacao(historico, atual) {
  const ult = historico.slice(-40).map((h) => h.menor).filter(Boolean);
  if (ult.length < 7 || !atual) return null;
  const media = ult.reduce((s, v) => s + v, 0) / ult.length;
  const dif = (atual - media) / media;
  return {
    media40: Math.round(media * 100) / 100,
    minimo40: Math.round(Math.min(...ult) * 100) / 100,
    situacao: dif <= -0.05 ? 'baixo' : dif >= 0.05 ? 'alto' : 'normal',
    diferenca: Math.round((atual - media) * 100) / 100,
  };
}

// ---------------- principal ----------------
async function lerJson(nome, padrao) {
  try { return JSON.parse(await readFile(ARQ(nome), 'utf8')); } catch { return padrao; }
}

async function main() {
  const { itens = [] } = await lerJson('itens.json', {});
  const anterior = await lerJson('precos.json', { itens: {} });
  const saida = { atualizadoEm: new Date().toISOString(), itens: {} };
  const lojasVistas = new Map(); // normLoja -> nome

  const alvo = ARGS.so ? itens.filter((i) => i.id === ARGS.so) : itens;
  log(`Radar de Ofertas · ${alvo.length} item(ns) · ${hoje()}`);

  for (const item of alvo) {
    log(`\n▶ ${item.nome}`);
    const ant = anterior.itens?.[item.id] || {};
    let imagem = null; // primeira foto encontrada: Zoom > loja > promoção
    const precos = [];
    const erros = [];
    let historico = Array.isArray(ant.historico) ? [...ant.historico] : [];

    for (const link of item.links || []) {
      if (ehComparador(link.url)) {
        const z = await lerComparador(link.url);
        if (z.erro) {
          erros.push(`${lojaDaUrl(link.url)}: ${z.erro}`); log(`  ✗ ${lojaDaUrl(link.url)}: ${z.erro} (mantendo dados anteriores)`);
          for (const p of ant.precos || []) if (p.fonte === lojaDaUrl(link.url) && p.status === 'ok') precos.push({ ...p, antigo: true });
          continue;
        }
        log(`  ✓ ${lojaDaUrl(link.url)}: ${z.ofertas.length} loja(s), menor ${z.menor}, histórico ${z.historico.length} dia(s)`);
        imagem = imagem || z.imagem;
        for (const o of z.ofertas) {
          if (!o.urlLoja && normLoja(o.loja) === 'kabum') o.urlLoja = await linkKabum(z.nome || item.nome);
          precos.push({ loja: o.loja, url: o.url, ...(o.urlLoja ? { urlLoja: o.urlLoja } : {}), preco: o.preco, status: 'ok', fonte: lojaDaUrl(link.url) });
        }
        // histórico do comparador preenche os dias que ainda não temos
        const temos = new Set(historico.map((h) => h.data));
        for (const h of z.historico) if (!temos.has(h.data) && h.data < hoje()) historico.push({ ...h, fonte: lojaDaUrl(link.url) });
      } else {
        const loja = link.loja || lojaDaUrl(link.url);
        const l = await lerLoja(link.url);
        if (l.erro) {
          const velho = (ant.precos || []).find((p) => p.url === link.url && p.status === 'ok');
          precos.push(velho ? { ...velho, antigo: true, erro: l.erro } : { loja, url: link.url, status: 'erro', erro: l.erro, fonte: 'loja' });
          log(`  ✗ ${loja}: ${l.erro}${velho ? ' (mantendo preço anterior)' : ''}`);
        }
        else { imagem = imagem || l.imagem; precos.push({ loja, url: link.url, preco: l.preco, status: 'ok', fonte: 'loja' }); log(`  ✓ ${loja}: ${l.preco}`); }
      }
    }

    const termo = (item.termoBusca || item.nome || '').trim();
    const excluir = String(item.excluir || '').split(/[,;]/).flatMap(tokens);

    // item sem link de produto do Zoom: busca o termo no Zoom e guarda as opções mais baratas
    let opcoes = [];
    let buscaUrl = null;
    if (termo && !(item.links || []).some((l) => ehComparador(l.url))) {
      const zb = await buscaZoom(termo, excluir);
      buscaUrl = zb.url;
      if (zb.erro) { erros.push(`Zoom (busca): ${zb.erro}`); opcoes = ant.opcoes || []; log(`  ✗ Zoom busca: ${zb.erro} (mantendo opções anteriores)`); }
      else { opcoes = zb.opcoes; log(`  ${opcoes.length ? '✓' : '·'} Zoom busca: ${zb.total ?? 0} resultado(s) parecidos, mostrando ${opcoes.length}`); }
    }

    let promocoes = [];
    if (termo) {
      const pel = await postsPelando(termo, excluir);
      if (pel.erro) {
        erros.push(`Pelando: ${pel.erro}`); log(`  ✗ Pelando: ${pel.erro} (mantendo promoções anteriores)`);
        const limite = new Date(Date.now() - DIAS_POST * 864e5).toISOString().slice(0, 10);
        pel.posts = (ant.promocoes || []).filter((p) => (p.data || '') >= limite);
      }
      const menorLoja = Math.min(...precos.filter((p) => p.status === 'ok').map((p) => p.preco));
      promocoes = pel.posts
        // só o que vale a pena: mais barato que as lojas e não absurdamente barato (acessório, peça, capa…)
        .filter((p) => !Number.isFinite(menorLoja) || (p.preco < menorLoja && p.preco >= menorLoja * 0.4))
        .sort((a, b) => a.preco - b.preco)
        .slice(0, 5);
      log(`  ${promocoes.length ? '✓' : '·'} Pelando: ${pel.posts.length} post(s) parecidos, ${promocoes.length} mais barato(s) que as lojas`);
    }

    const oks = precos.filter((p) => p.status === 'ok' && !p.antigo).map((p) => p.preco);
    const menorHoje = oks.length ? Math.min(...oks) : null;
    historico = historico.filter((h) => h.data !== hoje());
    if (menorHoje) historico.push({ data: hoje(), menor: menorHoje });
    historico.sort((a, b) => a.data.localeCompare(b.data));
    historico = historico.slice(-MAX_HISTORICO);

    for (const p of [...precos, ...promocoes]) if (p.loja) lojasVistas.set(normLoja(p.loja), p.loja);
    for (const l of item.links || []) if (!ehComparador(l.url)) { const n = l.loja || lojaDaUrl(l.url); lojasVistas.set(normLoja(n), n); }

    imagem = imagem || promocoes.find((p) => p.imagem)?.imagem || opcoes.find((o) => o.imagem)?.imagem || ant.imagem || null;
    for (const o of opcoes) if (o.loja) lojasVistas.set(normLoja(o.loja), o.loja);
    saida.itens[item.id] = {
      imagem,
      precos,
      historico,
      referencia: situacao(historico.slice(0, -1), menorHoje),
      promocoes,
      opcoes,
      buscaUrl,
      ...(erros.length ? { erros } : {}),
      verificadoEm: saida.atualizadoEm,
    };
  }

  // itens não processados nesta rodada (--so) mantêm os dados anteriores
  for (const [id, v] of Object.entries(anterior.itens || {})) if (!saida.itens[id] && itens.some((i) => i.id === id)) saida.itens[id] = v;
  await writeFile(ARQ('precos.json'), JSON.stringify(saida, null, 2) + '\n');
  log('\n💾 data/precos.json salvo');

  if (ARGS['sem-cupons']) return;
  log('\n🎟️  Cupons por loja');
  const cuponsAnt = await lerJson('cupons-robo.json', { lojas: {} });
  const cupons = { atualizadoEm: new Date().toISOString(), lojas: {} };
  for (const [chave, nome] of lojasVistas) {
    const listas = [];
    if (SLUG_PELANDO[chave]) listas.push(await cuponsPelando(nome, SLUG_PELANDO[chave]));
    if (SLUG_PROMOBIT[chave]) listas.push(await cuponsPromobit(nome, SLUG_PROMOBIT[chave]));
    if (!listas.length) { log(`  · ${nome}: sem página de cupons conhecida`); continue; }
    if (listas.every((l) => l === null)) {
      if (cuponsAnt.lojas?.[nome]) cupons.lojas[nome] = cuponsAnt.lojas[nome];
      log(`  ✗ ${nome}: fontes bloquearam/erro (mantendo ${cupons.lojas[nome]?.length || 0} cupom(ns) anteriores)`);
      continue;
    }
    const lista = juntarCupons(listas.filter(Boolean));
    cupons.lojas[nome] = lista;
    log(`  ✓ ${nome}: ${lista.length} cupom(ns) (${lista.filter((c) => c.codigo).length} com código)`);
  }
  await writeFile(ARQ('cupons-robo.json'), JSON.stringify(cupons, null, 2) + '\n');
  log('💾 data/cupons-robo.json salvo');
}

main().catch((e) => { console.error(e); process.exit(1); });
