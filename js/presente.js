// SPDX-License-Identifier: AGPL-3.0-only
// Presente: música (YouTube ou MP3), fotos, vídeos e categoria por cima do editor de flores.
import { encodeDesign, buildLink } from './flowers/gift.js';
import { FlowerStore } from './flowers/store.js';
import { sanitize, defaultState } from './flowers/schema.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const CATS = {
  irmao: { nome: 'Irmão ou irmã', frase: 'Para quem divide a vida comigo', cor: '#20d6b5' },
  amigo: { nome: 'Amigo ou amiga', frase: 'Para quem escolhi ao longo do caminho', cor: '#ffd23f' },
  familia: { nome: 'Família', frase: 'Para quem é meu lar', cor: '#ff7a9c' },
  esposa: { nome: 'Esposa', frase: 'Para a mulher com quem divido a vida', cor: '#e63950' },
  namorada: { nome: 'Namorada', frase: 'Para quem faz meu coração florescer', cor: '#ff8fb1' },
};
const MAX_FILE_MB = 8;
const MAX_IMAGE_INPUT_MB = 25;
const MAX_PACKAGE_BYTES = 24 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1920;
const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
const MAX_SHARED_ITEMS = 12;
const MEDIA_API = document.querySelector('meta[name="flores-media-api"]')?.content.trim().replace(/\/+$/, '') || '';

const idYT = (u) => (String(u).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || null;
const lerArquivo = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
function bytesDataUrl(value) {
  const payload = value.slice(value.indexOf(',') + 1);
  return Math.floor(payload.length * 3 / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0);
}
async function reduzirFoto(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.82, 0.72, 0.62, 0.52]) {
    const blob = await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Não foi possível reduzir esta foto.')), 'image/jpeg', quality));
    if (blob.size <= MAX_IMAGE_BYTES) return { nome: file.name, src: await lerArquivo(blob) };
  }
  throw new Error(`"${file.name}" não pôde ser reduzida o suficiente. Escolha uma imagem menor.`);
}

const midia = { cat: 'familia', yt: null, mp3: null, mp3Nome: '', fotos: [], videos: [], recipient: '', sender: '', date: new Date().toISOString().slice(0, 10) };
window.__presente = midia;

function campoArquivo(rotulo, accept, multiple, aoEscolher, { maxMb = MAX_FILE_MB, transform = lerArquivo } = {}) {
  const inp = el('input', { type: 'file', accept, multiple, className: 'pr-file' });
  const lista = el('div', { className: 'pr-lista' });
  inp.onchange = async () => {
    const fs = [...inp.files];
    const grandes = fs.filter((f) => f.size > maxMb * 1048576);
    if (grandes.length) aviso(`"${grandes[0].name}" passa de ${maxMb} MB.`);
    else aviso('');
    const ok = fs.filter((f) => f.size <= maxMb * 1048576);
    try {
      aoEscolher(await Promise.all(ok.map(transform)), lista);
    } catch (error) {
      aviso(error.message || 'Não foi possível ler esse arquivo.');
    }
    inp.value = '';
  };
  return el('label', { className: 'pr-campo' }, rotulo, inp, lista);
}

let avisoEl;
const aviso = (t) => { if (avisoEl) avisoEl.textContent = t; };

function miniaturas(lista, itens, tipo, remover) {
  lista.replaceChildren(...itens.map((m, i) => {
    const thumb = tipo === 'img' ? el('img', { src: m.src, alt: '' }) : el('video', { src: m.src, muted: true, preload: 'metadata' });
    const x = el('button', { type: 'button', className: 'pr-x', title: 'Remover', ariaLabel: `Remover ${m.nome}`, textContent: '×', onclick: () => { remover(i); } });
    return el('span', { className: 'pr-thumb' }, thumb, x);
  }));
}

function montarPainel() {
  const sel = el('select', { className: 'pr-in', onchange: () => { midia.cat = sel.value; atualizarCat(); } },
    ...Object.entries(CATS).map(([k, c]) => el('option', { value: k, textContent: c.nome })));
  sel.value = midia.cat;
  const yt = el('input', { className: 'pr-in', type: 'url', placeholder: 'https://youtu.be/...', oninput: () => {
    const v = yt.value.trim();
    midia.yt = idYT(v);
    aviso(v && !midia.yt ? 'Link do YouTube não reconhecido. Copie o link do vídeo.' : '');
  } });
  const mp3 = campoArquivo('Ou envie um MP3 (máximo 8 MB; toca no lugar do YouTube)', 'audio/mpeg,.mp3', false, (arr, lista) => {
    const a = arr[0];
    midia.mp3 = a ? a.src : null; midia.mp3Nome = a ? a.nome : '';
    lista.textContent = a ? a.nome : '';
  });
  let fotosLista, videosLista;
  const fotos = campoArquivo('Fotos (reduzidas automaticamente)', 'image/*', true, (arr, lista) => {
    midia.fotos.push(...arr); fotosLista = lista;
    const redesenhar = () => miniaturas(lista, midia.fotos, 'img', (i) => { midia.fotos.splice(i, 1); redesenhar(); });
    redesenhar();
  }, { maxMb: MAX_IMAGE_INPUT_MB, transform: reduzirFoto });
  const videos = campoArquivo('Vídeos (MP4/WebM, máximo 8 MB cada)', 'video/mp4,video/webm', true, (arr, lista) => {
    midia.videos.push(...arr); videosLista = lista;
    const redesenhar = () => miniaturas(lista, midia.videos, 'video', (i) => { midia.videos.splice(i, 1); redesenhar(); });
    redesenhar();
  });
  avisoEl = el('p', { className: 'pr-aviso', role: 'alert' });
  const baixar = el('button', { type: 'button', className: 'btn primary', textContent: 'Baixar presente', onclick: baixarPresente });
  const abrir = el('button', { type: 'button', className: 'btn', textContent: 'Ver como a pessoa vê', onclick: () => abrirGaleria(true) });
  const compartilhar = el('button', { type: 'button', className: 'btn primary', textContent: 'Copiar link com mídias', onclick: compartilharPresente });
  const linkCompartilhado = el('input', { className: 'pr-in pr-link', type: 'url', readOnly: true, hidden: true, ariaLabel: 'Link do presente' });

  const pop = el('section', { className: 'pr-painel glass', hidden: true, role: 'dialog', ariaLabel: 'Presente' },
    el('b', { textContent: 'Complete o presente' }),
    el('label', { className: 'pr-campo' }, 'Para quem é?', sel),
    el('label', { className: 'pr-campo' }, 'Música por link do YouTube', yt),
    mp3,
    el('label', { className: 'pr-campo' }, 'Nome de quem recebe', el('input', { className: 'pr-in', maxlength: 80, oninput: (e) => { midia.recipient = e.target.value; } })),
    el('label', { className: 'pr-campo' }, 'Nome de quem envia', el('input', { className: 'pr-in', maxlength: 80, oninput: (e) => { midia.sender = e.target.value; } })),
    el('label', { className: 'pr-campo' }, 'Data', el('input', { className: 'pr-in', type: 'date', value: midia.date, onchange: (e) => { midia.date = e.target.value; } })),
    el('label', { className: 'pr-campo' }, 'Mensagem', el('textarea', { className: 'pr-in', rows: 3, oninput: (e) => { midia.msg = e.target.value; } })),
    fotos, videos, avisoEl, linkCompartilhado,
    el('div', { className: 'pr-botoes' }, abrir, baixar, compartilhar));

  const btn = el('button', { type: 'button', className: 'btn', id: 'btn-presente', textContent: 'Música, fotos e categoria',
    ariaExpanded: 'false', onclick: () => { pop.hidden = !pop.hidden; btn.ariaExpanded = String(!pop.hidden); } });
  $('.bar-end').prepend(btn);
  $('#app').append(pop);
  atualizarCat();
}

function atualizarCat() {
  document.documentElement.style.setProperty('--pr-cor', CATS[midia.cat].cor);
}

// ---------- galeria que a pessoa vê depois da flor ----------
let galeria, audioEl;
function pararMidia() { audioEl?.pause(); galeria?.querySelectorAll('video').forEach((v) => v.pause()); }

function abrirGaleria(previa = false, dados = midia) {
  galeria?.remove();
  const c = CATS[dados.cat || dados.category] || CATS.familia;
  const corpo = el('div', { className: 'pr-corpo' }, el('h2', { textContent: c.frase }), el('p', { textContent: dados.msg || dados.message || '' }));
  const mediaItens = dados.items || [
    ...(dados.mp3 ? [{ type: 'audio', url: dados.mp3 }] : []),
    ...dados.fotos.map((f) => ({ type: 'image', url: f.src })),
    ...dados.videos.map((v) => ({ type: 'video', url: v.src })),
  ];
  if (dados.yt) {
    corpo.append(el('iframe', {
      className: 'pr-yt',
      src: `https://www.youtube.com/embed/${dados.yt}?loop=1&playlist=${dados.yt}&modestbranding=1&rel=0`,
      allow: 'autoplay; encrypted-media; picture-in-picture',
      allowFullscreen: true,
      title: 'Música',
    }));
  }
  for (const item of mediaItens) {
    if (item.type === 'audio') {
      audioEl = el('audio', { src: item.url, controls: true, loop: true, preload: 'metadata' });
      corpo.append(audioEl);
    } else if (item.type === 'image') {
      corpo.append(el('img', { src: item.url, alt: 'Foto do presente', className: 'pr-foto', loading: 'lazy', decoding: 'async' }));
    } else if (item.type === 'video') {
      corpo.append(el('video', { src: item.url, controls: true, playsInline: true, className: 'pr-video', onplay: () => audioEl?.pause() }));
    }
  }
  const fechar = el('button', { type: 'button', className: 'btn primary', textContent: previa ? 'Voltar a editar' : 'Fechar', onclick: () => { pararMidia(); galeria.remove(); galeria = null; } });
  galeria = el('div', { className: 'pr-galeria', role: 'dialog', ariaLabel: 'Presente' }, corpo, fechar);
  document.body.append(galeria);
}

async function compartilharPresente(event) {
  const button = event.currentTarget;
  const items = [
    ...(midia.mp3 ? [{ type: 'audio', name: midia.mp3Nome, src: midia.mp3 }] : []),
    ...midia.fotos.map((f) => ({ type: 'image', name: f.nome, src: f.src })),
    ...midia.videos.map((v) => ({ type: 'video', name: v.nome, src: v.src })),
  ];
  if (items.length > MAX_SHARED_ITEMS) {
    aviso(`O link aceita no máximo ${MAX_SHARED_ITEMS} arquivos.`);
    return;
  }
  if (!MEDIA_API) {
    aviso('O Worker que guarda os presentes ainda não está configurado.');
    return;
  }
  if (midia.mp3 && bytesDataUrl(midia.mp3) > 8 * 1024 * 1024) {
    aviso('O MP3 excede o limite de 8 MB.');
    return;
  }
  button.disabled = true;
  aviso('Preparando o pacote do presente...');
  try {
    const payload = {
      flowerCode: await linkDaFlorCode(),
      category: midia.cat,
      recipient: midia.recipient,
      sender: midia.sender,
      date: midia.date,
      message: midia.msg || '',
      youtube: midia.yt || '',
      items,
    };
    const serialized = JSON.stringify(payload);
    if (new TextEncoder().encode(serialized).byteLength > MAX_PACKAGE_BYTES) {
      throw new Error('O pacote passou de 24 MB. Reduza ou remova algumas fotos, vídeos ou o MP3.');
    }
    const response = await fetch(`${MEDIA_API}/api/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: serialized,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Não foi possível guardar o presente (${response.status}).`);
    const field = $('.pr-link');
    field.value = result.url;
    field.hidden = false;
    try {
      await navigator.clipboard.writeText(result.url);
      aviso('Link copiado. O pacote ficará disponível por 30 dias.');
    } catch {
      field.focus();
      field.select();
      aviso('Link pronto. A cópia automática foi bloqueada; copie o link selecionado.');
    }
  } catch (error) {
    aviso(error.message || 'Não foi possível criar o link. Tente novamente.');
  } finally {
    button.disabled = false;
  }
}

// ---------- baixar: um arquivo independente com mídias dentro e o link da flor ----------
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function linkDaFlorCode() {
  window.dispatchEvent(new Event('pagehide')); // o editor salva o desenho atual neste evento
  const salvo = FlowerStore.loadSaved();
  const design = salvo ? sanitize(salvo.design) : defaultState();
  return encodeDesign(design, defaultState());
}

async function baixarPresente() {
  const campo = $('.pr-painel input[type=url]').value.trim();
  if (campo && !midia.yt && !midia.mp3) { aviso('Corrija o link do YouTube antes de baixar.'); return; }
  aviso('Preparando o arquivo...');
  try {
    const flor = buildLink(await linkDaFlorCode(), 'gift');
    const c = CATS[midia.cat];
    const musica = midia.mp3 ? `<audio src="${esc(midia.mp3)}" controls loop></audio>`
      : midia.yt ? `<iframe class="yt" src="https://www.youtube.com/embed/${midia.yt}?loop=1&playlist=${midia.yt}&modestbranding=1&rel=0" title="Música" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>` : '';
    const fotos = midia.fotos.map((f) => `<img src="${esc(f.src)}" alt="Foto do presente" loading="lazy" decoding="async">`).join('');
    const videos = midia.videos.map((v) => `<video src="${esc(v.src)}" controls playsinline></video>`).join('');
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Um presente para você</title>
<style>body{margin:0;min-height:100vh;color:#f6e7e4;font:16px/1.5 system-ui,sans-serif;background:radial-gradient(80% 50% at 15% 0,#9e1b3299,transparent 70%),linear-gradient(170deg,#2a0710,#14040a)}main{max-width:640px;margin:auto;padding:24px 16px;display:grid;gap:14px}h1{font:400 1.9rem/1.15 Georgia,serif;border-left:4px solid ${c.cor};padding-left:12px}p{white-space:pre-wrap;overflow-wrap:anywhere}img,video,audio,iframe.yt{width:100%;border-radius:14px}iframe.yt{aspect-ratio:16/9;border:0}.b{display:block;text-align:center;padding:14px;border-radius:99px;background:#f0c4c4;color:#3a0912;font-weight:600;text-decoration:none}</style></head>
<body><main><h1>${c.frase}</h1><p>${esc(midia.msg || '')}</p><a class="b" href="${esc(flor)}" target="_blank" rel="noopener">Ver sua flor</a>${musica}${fotos}${videos}</main></body></html>`;
    const a = el('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: 'meu-presente.html' });
    a.click();
    aviso('');
  } catch {
    aviso('Não foi possível preparar o arquivo. Recarregue a página e tente de novo.');
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarPainel); else montarPainel();

window.addEventListener('flores:gift-media', (event) => {
  const dados = event.detail;
  if (!dados || (!dados.yt && !dados.items?.length)) return;
  const button = el('button', {
    type: 'button',
    className: 'btn primary pr-abrir',
    textContent: 'Ver fotos e ouvir música',
    onclick: () => abrirGaleria(false, dados),
  });
  document.body.append(button);
});
