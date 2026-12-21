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
const MAX_MB = 25;

const idYT = (u) => (String(u).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || null;
const lerArquivo = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });

const midia = { cat: 'familia', yt: null, mp3: null, mp3Nome: '', fotos: [], videos: [] };
window.__presente = midia;

function campoArquivo(rotulo, accept, multiple, aoEscolher) {
  const inp = el('input', { type: 'file', accept, multiple, className: 'pr-file' });
  const lista = el('div', { className: 'pr-lista' });
  inp.onchange = async () => {
    const fs = [...inp.files];
    const grandes = fs.filter((f) => f.size > MAX_MB * 1048576);
    if (grandes.length) aviso(`"${grandes[0].name}" passa de ${MAX_MB} MB. Escolha um arquivo menor.`);
    else aviso('');
    const ok = fs.filter((f) => f.size <= MAX_MB * 1048576);
    aoEscolher(await Promise.all(ok.map(async (f) => ({ nome: f.name, src: await lerArquivo(f) }))), lista);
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
  const mp3 = campoArquivo('Ou envie um MP3 (ele toca no lugar do YouTube)', 'audio/mpeg,.mp3', false, (arr, lista) => {
    const a = arr[0];
    midia.mp3 = a ? a.src : null; midia.mp3Nome = a ? a.nome : '';
    lista.textContent = a ? a.nome : '';
  });
  let fotosLista, videosLista;
  const fotos = campoArquivo('Fotos', 'image/*', true, (arr, lista) => {
    midia.fotos.push(...arr); fotosLista = lista;
    const redesenhar = () => miniaturas(lista, midia.fotos, 'img', (i) => { midia.fotos.splice(i, 1); redesenhar(); });
    redesenhar();
  });
  const videos = campoArquivo('Vídeos', 'video/*', true, (arr, lista) => {
    midia.videos.push(...arr); videosLista = lista;
    const redesenhar = () => miniaturas(lista, midia.videos, 'video', (i) => { midia.videos.splice(i, 1); redesenhar(); });
    redesenhar();
  });
  avisoEl = el('p', { className: 'pr-aviso', role: 'alert' });
  const baixar = el('button', { type: 'button', className: 'btn primary', textContent: 'Baixar presente', onclick: baixarPresente });
  const abrir = el('button', { type: 'button', className: 'btn', textContent: 'Ver como a pessoa vê', onclick: () => abrirGaleria(true) });

  const pop = el('section', { className: 'pr-painel glass', hidden: true, role: 'dialog', ariaLabel: 'Presente' },
    el('b', { textContent: 'Complete o presente' }),
    el('label', { className: 'pr-campo' }, 'Para quem é?', sel),
    el('label', { className: 'pr-campo' }, 'Música por link do YouTube', yt),
    mp3,
    el('label', { className: 'pr-campo' }, 'Mensagem', el('textarea', { className: 'pr-in', rows: 3, oninput: (e) => { midia.msg = e.target.value; } })),
    fotos, videos, avisoEl,
    el('div', { className: 'pr-botoes' }, abrir, baixar));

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

function abrirGaleria(previa = false) {
  galeria?.remove();
  const c = CATS[midia.cat];
  const corpo = el('div', { className: 'pr-corpo' }, el('h2', { textContent: c.frase }), el('p', { textContent: midia.msg || '' }));
  if (midia.mp3) {
    audioEl = el('audio', { src: midia.mp3, controls: true, loop: true });
    corpo.append(audioEl); audioEl.play().catch(() => {});
  } else if (midia.yt) {
    corpo.append(el('iframe', { className: 'pr-yt', src: `https://www.youtube.com/embed/${midia.yt}?autoplay=1&loop=1&playlist=${midia.yt}`, allow: 'autoplay; encrypted-media', title: 'Música' }));
  }
  midia.fotos.forEach((f) => corpo.append(el('img', { src: f.src, alt: 'Foto do presente', className: 'pr-foto' })));
  midia.videos.forEach((v) => corpo.append(el('video', { src: v.src, controls: true, playsInline: true, className: 'pr-video', onplay: () => audioEl?.pause() })));
  const fechar = el('button', { type: 'button', className: 'btn primary', textContent: previa ? 'Voltar a editar' : 'Fechar', onclick: () => { pararMidia(); galeria.remove(); galeria = null; } });
  galeria = el('div', { className: 'pr-galeria', role: 'dialog', ariaLabel: 'Presente' }, corpo, fechar);
  document.body.append(galeria);
}

// ---------- baixar: um arquivo independente com mídias dentro e o link da flor ----------
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function linkDaFlor() {
  window.dispatchEvent(new Event('pagehide')); // o editor salva o desenho atual neste evento
  const salvo = FlowerStore.loadSaved();
  const design = salvo ? sanitize(salvo.design) : defaultState();
  return buildLink(await encodeDesign(design, defaultState()), 'gift');
}

async function baixarPresente() {
  const campo = $('.pr-painel input[type=url]').value.trim();
  if (campo && !midia.yt && !midia.mp3) { aviso('Corrija o link do YouTube antes de baixar.'); return; }
  aviso('Preparando o arquivo...');
  try {
    const flor = await linkDaFlor();
    const c = CATS[midia.cat];
    const musica = midia.mp3 ? `<audio src="${midia.mp3}" controls loop></audio>`
      : midia.yt ? `<a class="b" href="https://youtu.be/${midia.yt}" target="_blank" rel="noopener">Ouvir a música</a>` : '';
    const fotos = midia.fotos.map((f) => `<img src="${f.src}" alt="Foto do presente">`).join('');
    const videos = midia.videos.map((v) => `<video src="${v.src}" controls playsinline></video>`).join('');
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Um presente para você</title>
<style>body{margin:0;min-height:100vh;color:#f6e7e4;font:16px/1.5 system-ui,sans-serif;background:radial-gradient(80% 50% at 15% 0,#9e1b3299,transparent 70%),linear-gradient(170deg,#2a0710,#14040a)}main{max-width:640px;margin:auto;padding:24px 16px;display:grid;gap:14px}h1{font:400 1.9rem/1.15 Georgia,serif;border-left:4px solid ${c.cor};padding-left:12px}p{white-space:pre-wrap;overflow-wrap:anywhere}img,video,audio{width:100%;border-radius:14px}.b{display:block;text-align:center;padding:14px;border-radius:99px;background:#f0c4c4;color:#3a0912;font-weight:600;text-decoration:none}</style></head>
<body><main><h1>${c.frase}</h1><p>${esc(midia.msg || '')}</p><a class="b" href="${esc(flor)}" target="_blank" rel="noopener">Ver sua flor</a>${musica}${fotos}${videos}</main></body></html>`;
    const a = el('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: 'meu-presente.html' });
    a.click();
    aviso('');
  } catch {
    aviso('Não foi possível preparar o arquivo. Recarregue a página e tente de novo.');
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarPainel); else montarPainel();
