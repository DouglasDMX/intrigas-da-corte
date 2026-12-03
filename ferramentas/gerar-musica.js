// Gera as músicas de fundo (pasta musicas/) e o som ambiente como arquivos .wav em public/sons/.
// O navegador só toca arquivos prontos, sem sintetizar nada durante o jogo.
// Uso: npm run musica            (todas)
//      npm run musica -- classica (só uma)
const fs = require('fs');
const path = require('path');
const { variar } = require('../musicas/_instrumentos');
const Ambiente = require('../musicas/_ambiente');
const PASTA_MUSICAS = path.join(__dirname, '..', 'musicas');

const SR = 24000;
const CAUDA = 2.5;
const PASTA = path.join(__dirname, '..', 'public', 'sons');

function biquad(tipo, freq, q, ganhoDb = 0) {
  const s = { x1: 0, x2: 0, y1: 0, y2: 0, c: null };
  s.ajustar = (f) => {
    const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
    const cos = Math.cos(w);
    const alfa = Math.sin(w) / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (tipo === 'lowpass') {
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; a0 = 1 + alfa; a1 = -2 * cos; a2 = 1 - alfa;
    } else if (tipo === 'highpass') {
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; a0 = 1 + alfa; a1 = -2 * cos; a2 = 1 - alfa;
    } else if (tipo === 'bandpass') {
      b0 = alfa; b1 = 0; b2 = -alfa; a0 = 1 + alfa; a1 = -2 * cos; a2 = 1 - alfa;
    } else {
      const A = Math.pow(10, ganhoDb / 40);
      b0 = 1 + alfa * A; b1 = -2 * cos; b2 = 1 - alfa * A; a0 = 1 + alfa / A; a1 = -2 * cos; a2 = 1 - alfa / A;
    }
    s.c = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  };
  s.passar = (x) => {
    const [b0, b1, b2, a1, a2] = s.c;
    const y = b0 * x + b1 * s.x1 + b2 * s.x2 - a1 * s.y1 - a2 * s.y2;
    s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y;
    return y;
  };
  s.ajustar(freq);
  return s;
}

const qWeb = (q) => Math.max(0.3, q);

function criarMesa(segundos) {
  const n = Math.ceil(SR * (segundos + CAUDA));
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const envio = new Float32Array(n);
  const somar = (i, v, pan, rev) => {
    if (i < 0 || i >= n) return;
    L[i] += v * (1 - pan) ;
    R[i] += v * (1 + pan);
    envio[i] += v * rev;
  };

  const envExp = (t, ataque, dur, vol) => {
    if (t < ataque) return 0.0001 * Math.pow(vol / 0.0001, t / ataque);
    if (t < dur) return vol * Math.pow(0.0001 / vol, (t - ataque) / (dur - ataque));
    return 0;
  };

  function onda(tipo, fase) {
    const x = fase - Math.floor(fase);
    if (tipo === 'sine') return Math.sin(2 * Math.PI * x);
    if (tipo === 'triangle') return 1 - 4 * Math.abs(x - 0.5);
    return 2 * x - 1;
  }

  function tom({ freq, freqFim, tipo = 'sine', dur = 0.15, vol = 0.3, quando = 0, ataque = 0.005, vibrato, filtro, pan = 0, rev = 0.35 }) {
    const i0 = Math.floor(quando * SR);
    const total = Math.floor(dur * SR);
    const f = filtro ? biquad('lowpass', filtro, 0.707) : null;
    let fase = 0;
    for (let k = 0; k < total; k++) {
      const t = k / SR;
      let fr = freqFim ? freq * Math.pow(freqFim / freq, t / dur) : freq;
      if (vibrato) fr += freq * vibrato * Math.min(1, t / Math.min(0.35, dur)) * Math.sin(2 * Math.PI * 5.2 * t);
      fase += fr / SR;
      let v = onda(tipo, fase);
      if (f) v = f.passar(v);
      somar(i0 + k, v * envExp(t, ataque, dur, vol), pan, rev);
    }
  }

  function sustentado({ freq, tipo = 'sine', quando = 0, dur = 1, vol = 0.1, ataque = 0.05, soltar = 0.2, filtro, vibrato, pan = 0, rev = 0.45 }) {
    const i0 = Math.floor(quando * SR);
    const total = Math.floor((dur + soltar) * SR);
    const f = filtro ? biquad('lowpass', filtro, 0.707) : null;
    let fase = Math.random();
    for (let k = 0; k < total; k++) {
      const t = k / SR;
      let fr = freq;
      if (vibrato) fr += freq * vibrato * Math.min(1, t / 0.25) * Math.sin(2 * Math.PI * 5 * t);
      fase += fr / SR;
      let v = onda(tipo, fase);
      if (f) v = f.passar(v);
      const g = t < ataque ? t / ataque : t < dur ? 1 : Math.max(0, 1 - (t - dur) / soltar);
      somar(i0 + k, v * g * vol, pan, rev);
    }
  }

  function ruido({ dur = 0.2, vol = 0.2, filtro = 1200, filtroFim, tipoFiltro = 'bandpass', q = 1, quando = 0, ataque = 0.002, pan = 0, rev = 0.35 }) {
    const i0 = Math.floor(quando * SR);
    const total = Math.floor(dur * SR);
    const f = biquad(tipoFiltro, filtro, tipoFiltro === 'bandpass' ? qWeb(q) : 0.707);
    for (let k = 0; k < total; k++) {
      const t = k / SR;
      if (filtroFim && k % 32 === 0) f.ajustar(filtro * Math.pow(filtroFim / filtro, t / dur));
      somar(i0 + k, f.passar(Math.random() * 2 - 1) * envExp(t, ataque, dur, vol), pan, rev);
    }
  }

  const cordas = new Map();
  function corda(freq, brilho, sustentacao) {
    const chave = `${Math.round(freq * 10)}|${brilho}|${sustentacao}|${Math.floor(Math.random() * 4)}`;
    if (cordas.has(chave)) return cordas.get(chave);
    const len = Math.floor(SR * 3.6);
    const d = new Float32Array(len);
    const m = Math.max(2, Math.round(SR / freq));
    const linha = new Float32Array(m);
    let anterior = 0;
    for (let i = 0; i < m; i++) {
      anterior += brilho * (Math.random() * 2 - 1 - anterior);
      linha[i] = anterior;
    }
    let idx = 0;
    const s = Math.pow(sustentacao, 44100 / SR);
    for (let i = 0; i < len; i++) {
      const a = linha[idx];
      linha[idx] = (a + linha[(idx + 1) % m]) * 0.5 * s;
      d[i] = a;
      idx = (idx + 1) % m;
    }
    cordas.set(chave, d);
    return d;
  }

  function alaude(freq, { quando = 0, vol = 0.3, dur = 2, brilho = 0.55, pan = -0.25 } = {}) {
    const buf = corda(freq, brilho, freq < 150 ? 0.998 : 0.996);
    const corpo = biquad('peaking', 420, 1, 5);
    const i0 = Math.floor(quando * SR);
    const soltar = dur * 0.7;
    const tau = dur * 0.15;
    const total = Math.min(buf.length, Math.ceil((soltar + 6 * tau) * SR));
    const fade = Math.floor(0.02 * SR);
    for (let k = 0; k < total; k++) {
      const t = k / SR;
      let g = t < soltar ? vol : vol * Math.exp(-(t - soltar) / tau);
      if (k > total - fade) g *= (total - k) / fade;
      somar(i0 + k, corpo.passar(buf[k]) * g, pan, 0.3);
    }
  }

  function flauta(freq, { quando = 0, dur = 0.5, vol = 0.12 } = {}) {
    const pan = 0.3;
    tom({ freq, quando, dur, vol, ataque: 0.06, vibrato: 0.007, pan, rev: 0.45 });
    tom({ freq: freq * 2, quando, dur: dur * 0.9, vol: vol * 0.18, ataque: 0.08, pan, rev: 0.45 });
    tom({ freq: freq * 3, quando, dur: dur * 0.6, vol: vol * 0.06, ataque: 0.08, pan, rev: 0.45 });
    ruido({ quando, dur: Math.min(0.25, dur), vol: vol * 0.35, filtro: freq * 2, q: 3, ataque: 0.02, pan, rev: 0.45 });
  }

  function viela(freqs, { quando = 0, dur, vol = 0.05 }) {
    const f = biquad('bandpass', 900, 0.7);
    const i0 = Math.floor(quando * SR);
    const total = Math.floor(dur * SR);
    const fases = [];
    for (const fr of freqs) for (const c of [-4, 4]) fases.push({ fr: fr * Math.pow(2, c / 1200), fase: Math.random() });
    for (let k = 0; k < total; k++) {
      const t = k / SR;
      let v = 0;
      for (const o of fases) {
        o.fase += o.fr / SR;
        v += onda('sawtooth', o.fase);
      }
      let g = t < 0.12 ? vol * (t / 0.12) : t > dur - 0.4 ? vol * Math.max(0, (dur - t) / 0.4) : vol;
      g *= 1 + 0.05 * Math.sin(2 * Math.PI * 4.3 * t);
      somar(i0 + k, f.passar(v) * g, 0, 0.4);
    }
  }

  function tambor({ quando = 0, vol = 0.4, grave = true }) {
    tom({ freq: grave ? 105 : 160, freqFim: grave ? 55 : 90, quando, dur: grave ? 0.35 : 0.18, vol, rev: 0.25 });
    ruido({ quando, dur: 0.06, vol: vol * 0.35, filtro: grave ? 400 : 900, tipoFiltro: 'lowpass', rev: 0.25 });
  }

  function pandeiro({ quando = 0, vol = 0.1 }) {
    ruido({ quando, dur: 0.14, vol, filtro: 7500, tipoFiltro: 'highpass', pan: 0.4 });
    for (let i = 0; i < 3; i++) tom({ freq: variar(6200, 0.1), quando: quando + i * 0.012, dur: 0.08, vol: vol * 0.25, pan: 0.4 });
  }

  function reverb(sala = 0.84, amortecer = 0.35) {
    const escala = SR / 44100;
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const alls = [556, 441, 341, 225];
    for (const [saida, espalhar] of [[L, 0], [R, 23]]) {
      const cs = combs.map((c) => ({ buf: new Float32Array(Math.round((c + espalhar) * escala)), i: 0, lp: 0 }));
      const as = alls.map((a) => ({ buf: new Float32Array(Math.round((a + espalhar) * escala)), i: 0 }));
      for (let k = 0; k < n; k++) {
        const x = envio[k] * 0.015;
        let y = 0;
        for (const c of cs) {
          const o = c.buf[c.i];
          c.lp = o * (1 - amortecer) + c.lp * amortecer;
          c.buf[c.i] = x + c.lp * sala;
          c.i = (c.i + 1) % c.buf.length;
          y += o;
        }
        for (const a of as) {
          const o = a.buf[a.i];
          a.buf[a.i] = y + o * 0.5;
          a.i = (a.i + 1) % a.buf.length;
          y = o - y;
        }
        saida[k] += y * 3;
      }
    }
  }

  return {
    X: { tom, ruido, alaude, flauta, viela, tambor, pandeiro, sustentado },
    finalizar(duracao, inicioLoop = 0) {
      reverb();
      const m = Math.floor(SR * duracao);
      const ini = Math.floor(SR * inicioLoop);
      const canais = [L, R].map((c) => {
        const loop = c.slice(0, m);
        for (let i = 0; i < Math.min(c.length - m, m - ini); i++) loop[ini + i] += c[m + i];
        return loop;
      });
      return canais;
    },
  };
}

function salvarWav(arquivo, canais) {
  let pico = 0;
  for (const c of canais) for (const v of c) pico = Math.max(pico, Math.abs(v));
  const escala = pico > 0.89 ? 0.89 / pico : 1;
  // Grava em mono: metade do tamanho, o que pesa menos para quem joga pelo celular.
  const n = canais[0].length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, ((canais[0][i] + canais[1][i]) / 2) * escala));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(PASTA, arquivo), buf);
  return 1 / escala;
}

const BOOST = 1.6;

function renderizarFaixa(escrever) {
  const nada = new Proxy({}, { get: () => () => {} });
  const { duracao } = escrever(nada);
  const mesa = criarMesa(duracao);
  const { inicioLoop = 0 } = escrever(mesa.X);
  const canais = mesa.finalizar(duracao, inicioLoop).map((c) => c.map((v) => v * BOOST));
  return { canais, duracao, inicioLoop };
}

function gerarMusica(m) {
  const pasta = path.join(PASTA, 'musicas', m.id);
  fs.mkdirSync(pasta, { recursive: true });
  const info = { id: m.id, nome: m.nome, descricao: m.descricao, inicioLoop: {}, ganhos: {}, duracao: {} };
  for (const faixa of ['menu', 'mesa', 'tensao']) {
    if (!m.faixas[faixa]) continue;
    const inicio = Date.now();
    const r = renderizarFaixa(m.faixas[faixa]);
    info.inicioLoop[faixa] = r.inicioLoop;
    info.duracao[faixa] = r.duracao;
    info.ganhos[faixa] = salvarWav(path.join('musicas', m.id, `${faixa}.wav`), r.canais);
    console.log(`${m.id}/${faixa}: ${r.duracao.toFixed(1)}s em ${Date.now() - inicio}ms`);
  }
  if (info.duracao.tensao && Math.abs(info.duracao.tensao - info.duracao.mesa) > 0.01) {
    console.warn(`AVISO ${m.id}: a tensão (${info.duracao.tensao}s) precisa ter a mesma duração da mesa (${info.duracao.mesa}s).`);
  }
  fs.writeFileSync(path.join(pasta, 'info.json'), JSON.stringify(info, null, 2) + '\n');
  return info;
}

function gerar() {
  const pedidas = process.argv.slice(2);
  const arquivos = fs.readdirSync(PASTA_MUSICAS).filter((f) => f.endsWith('.js') && !f.startsWith('_'));
  for (const arq of arquivos) {
    const m = require(path.join(PASTA_MUSICAS, arq));
    if (pedidas.length && !pedidas.includes(m.id)) continue;
    gerarMusica(m);
  }
  if (!pedidas.length || pedidas.includes('ambiente')) {
    for (const nome of ['menu', 'mesa']) {
      const amb = criarMesa(Ambiente.DURACAO);
      Ambiente.escreverAmbiente(amb.X, nome, Ambiente.DURACAO);
      salvarWav(`ambiente-${nome}.wav`, amb.finalizar(Ambiente.DURACAO));
    }
  }
  const lista = fs.readdirSync(path.join(PASTA, 'musicas'))
    .filter((id) => fs.existsSync(path.join(PASTA, 'musicas', id, 'info.json')))
    .map((id) => {
      const { nome, descricao } = JSON.parse(fs.readFileSync(path.join(PASTA, 'musicas', id, 'info.json')));
      return { id, nome, descricao };
    });
  fs.writeFileSync(path.join(PASTA, 'musicas', 'lista.json'), JSON.stringify(lista, null, 2) + '\n');
  console.log(`Pronto. Músicas disponíveis: ${lista.map((m) => m.id).join(', ')}`);
}

gerar();
