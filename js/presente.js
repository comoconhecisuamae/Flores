// SPDX-License-Identifier: AGPL-3.0-only
// Música e mensagem para acompanhar o envio da flor.
import { encodeDesign, buildLink } from './flowers/gift.js';
import { FlowerStore } from './flowers/store.js';
import { sanitize, defaultState } from './flowers/schema.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 24 * 1024 * 1024;
const MEDIA_API = document.querySelector('meta[name="flores-media-api"]')?.content.trim().replace(/\/+$/, '') || '';
const idYT = (u) => (String(u).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || null;
const lerArquivo = (file) => new Promise((ok, no) => {
  const reader = new FileReader();
  reader.onload = () => ok(reader.result);
  reader.onerror = no;
  reader.readAsDataURL(file);
});
const dataUrlBytes = (value) => {
  const payload = value.slice(value.indexOf(',') + 1);
  return Math.floor(payload.length * 3 / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0);
};
const midia = {
  yt: null,
  mp3: null,
  mp3Nome: '',
  recipient: '',
  sender: '',
  date: new Date().toISOString().slice(0, 10),
  msg: '',
};
window.__presente = midia;

let avisoEl;
const aviso = (text) => { if (avisoEl) avisoEl.textContent = text; };
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function montarPainel() {
  const youtube = el('input', {
    className: 'pr-in',
    type: 'url',
    placeholder: 'https://youtu.be/...',
    oninput: () => {
      const value = youtube.value.trim();
      midia.yt = idYT(value);
      if (midia.yt) {
        midia.mp3 = null;
        midia.mp3Nome = '';
        nomeMp3.textContent = '';
      }
      aviso(value && !midia.yt ? 'Link do YouTube não reconhecido. Copie o link do vídeo.' : '');
    },
  });
  const arquivoMp3 = el('input', { type: 'file', accept: 'audio/mpeg,.mp3', className: 'pr-file' });
  const nomeMp3 = el('div', { className: 'pr-lista' });
  arquivoMp3.onchange = async () => {
    const file = arquivoMp3.files[0];
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      aviso('O MP3 pode ter no máximo 8 MB.');
      arquivoMp3.value = '';
      return;
    }
    try {
      midia.mp3 = await lerArquivo(file);
      midia.mp3Nome = file.name;
      midia.yt = null;
      youtube.value = '';
      nomeMp3.textContent = file.name;
      aviso('');
    } catch {
      aviso('Não foi possível ler o MP3 selecionado.');
    }
    arquivoMp3.value = '';
  };
  const recipient = el('input', { className: 'pr-in', maxlength: 80, oninput: (e) => { midia.recipient = e.target.value; } });
  const sender = el('input', { className: 'pr-in', maxlength: 80, oninput: (e) => { midia.sender = e.target.value; } });
  const date = el('input', { className: 'pr-in', type: 'date', value: midia.date, onchange: (e) => { midia.date = e.target.value; } });
  const message = el('textarea', { className: 'pr-in', rows: 3, maxlength: 500, oninput: (e) => { midia.msg = e.target.value; } });

  avisoEl = el('p', { className: 'pr-aviso', role: 'alert' });
  const baixar = el('button', { type: 'button', className: 'btn', textContent: 'Baixar presente', onclick: baixarPresente });
  const abrir = el('button', { type: 'button', className: 'btn', textContent: 'Ver prévia', onclick: () => abrirPrevia() });
  const compartilhar = el('button', { type: 'button', className: 'btn primary', textContent: 'Copiar link do presente', onclick: compartilharPresente });
  const linkCompartilhado = el('input', { className: 'pr-in pr-link', type: 'url', readOnly: true, hidden: true, ariaLabel: 'Link do presente' });
  const campo = (label, input) => el('label', { className: 'pr-campo' }, label, input);
  const pop = el('section', { className: 'pr-painel glass', hidden: true, role: 'dialog', ariaLabel: 'Envie uma flor' },
    el('b', { textContent: 'Envie uma flor com música e mensagem' }),
    campo('Música do YouTube', youtube),
    campo('Ou envie um MP3 (máximo 8 MB)', el('span', {}, arquivoMp3, nomeMp3)),
    campo('Nome de quem recebe', recipient),
    campo('Nome de quem envia', sender),
    campo('Data', date),
    campo('Mensagem', message),
    avisoEl, linkCompartilhado,
    el('div', { className: 'pr-botoes' }, abrir, baixar, compartilhar));
  const btn = el('button', {
    type: 'button',
    className: 'btn',
    id: 'btn-presente',
    textContent: 'Música e mensagem',
    ariaExpanded: 'false',
    onclick: () => { pop.hidden = !pop.hidden; btn.ariaExpanded = String(!pop.hidden); },
  });
  $('.bar-end').prepend(btn);
  $('#app').append(pop);
}

let previa;
let previaAudio;
function fecharPrevia() {
  previaAudio?.pause();
  previaAudio = null;
  previa?.remove();
  previa = null;
}

function abrirPrevia() {
  fecharPrevia();
  const header = el('div', { className: 'pr-corpo' },
    el('h2', { textContent: midia.recipient ? `Uma flor para ${midia.recipient}` : 'Uma flor para você' }),
    el('p', { textContent: midia.msg }));
  if (midia.date) header.append(el('time', { dateTime: midia.date, textContent: new Date(`${midia.date}T12:00:00`).toLocaleDateString('pt-BR') }));
  if (midia.sender) header.append(el('p', { textContent: `Com carinho, ${midia.sender}` }));
  if (midia.yt) {
    header.append(el('iframe', {
      className: 'pr-yt',
      src: `https://www.youtube-nocookie.com/embed/${midia.yt}?loop=1&playlist=${midia.yt}&rel=0`,
      title: 'Música',
      allow: 'encrypted-media; picture-in-picture',
      allowFullscreen: true,
    }));
  } else if (midia.mp3) {
    previaAudio = el('audio', { src: midia.mp3, controls: true, loop: true, preload: 'metadata' });
    header.append(previaAudio);
  }
  const close = el('button', { type: 'button', className: 'btn primary', textContent: 'Voltar a editar', onclick: fecharPrevia });
  previa = el('div', { className: 'pr-galeria', role: 'dialog', ariaLabel: 'Prévia do presente' }, header, close);
  document.body.append(previa);
}

async function linkDaFlorCode() {
  window.dispatchEvent(new Event('pagehide'));
  const saved = FlowerStore.loadSaved();
  const design = saved ? sanitize(saved.design) : defaultState();
  return encodeDesign(design, defaultState());
}

async function compartilharPresente(event) {
  if (!MEDIA_API) {
    aviso('O Worker que guarda os presentes ainda não está configurado.');
    return;
  }
  const youtubeField = $('.pr-painel input[type=url]');
  if (youtubeField.value.trim() && !midia.yt) {
    aviso('Corrija o link do YouTube antes de compartilhar.');
    return;
  }
  if (midia.mp3 && dataUrlBytes(midia.mp3) > MAX_AUDIO_BYTES) {
    aviso('O MP3 pode ter no máximo 8 MB.');
    return;
  }
  const button = event.currentTarget;
  button.disabled = true;
  aviso('Preparando o presente...');
  try {
    const payload = {
      flowerCode: await linkDaFlorCode(),
      recipient: midia.recipient,
      sender: midia.sender,
      date: midia.date,
      message: midia.msg,
      youtube: midia.yt || '',
      mp3: midia.mp3 ? { name: midia.mp3Nome, src: midia.mp3 } : null,
    };
    const body = JSON.stringify(payload);
    if (new TextEncoder().encode(body).byteLength > MAX_PACKAGE_BYTES) {
      throw new Error('O pacote passou de 24 MB. Escolha um MP3 menor.');
    }
    const response = await fetch(`${MEDIA_API}/api/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Não foi possível guardar o presente (${response.status}).`);
    const field = $('.pr-link');
    field.value = result.url;
    field.hidden = false;
    try {
      await navigator.clipboard.writeText(result.url);
      aviso('Link copiado. O presente ficará disponível por 30 dias.');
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

async function baixarPresente() {
  const field = $('.pr-painel input[type=url]');
  if (field.value.trim() && !midia.yt) {
    aviso('Corrija o link do YouTube antes de baixar.');
    return;
  }
  aviso('Preparando o arquivo...');
  try {
    const flowerLink = buildLink(await linkDaFlorCode(), 'gift');
    const title = midia.recipient ? `Uma flor para ${midia.recipient}` : 'Uma flor para você';
    const date = midia.date ? `<time>${esc(new Date(`${midia.date}T12:00:00`).toLocaleDateString('pt-BR'))}</time>` : '';
    const sender = midia.sender ? `<p>Com carinho, ${esc(midia.sender)}</p>` : '';
    const music = midia.mp3 ? `<audio src="${esc(midia.mp3)}" controls loop></audio>`
      : midia.yt ? `<iframe class="yt" src="https://www.youtube-nocookie.com/embed/${midia.yt}?loop=1&playlist=${midia.yt}&rel=0" title="Música" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>` : '';
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;color:#f6e7e4;font:16px/1.5 system-ui,sans-serif;background:linear-gradient(170deg,#2a0710,#14040a)}main{max-width:640px;margin:auto;padding:24px 16px;display:grid;gap:14px}h1{font:400 1.9rem/1.15 Georgia,serif;color:#f6d9d4}p{white-space:pre-wrap;overflow-wrap:anywhere}audio,iframe.yt{width:100%;border-radius:14px}iframe.yt{aspect-ratio:16/9;border:0}a{display:block;text-align:center;padding:14px;border-radius:99px;background:#f0c4c4;color:#3a0912;font-weight:600;text-decoration:none}</style></head>
<body><main><h1>${esc(title)}</h1>${date}<p>${esc(midia.msg)}</p>${sender}<a href="${esc(flowerLink)}" target="_blank" rel="noopener">Ver sua flor</a>${music}</main></body></html>`;
    const file = el('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: 'minha-flor.html' });
    file.click();
    aviso('');
  } catch {
    aviso('Não foi possível preparar o arquivo. Recarregue a página e tente de novo.');
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarPainel); else montarPainel();
