// Analisa os .wav gerados de cada música e aponta problemas audíveis.
// Uso: npm run analisar            (todas)
//      npm run analisar -- classica
const fs = require('fs');
const path = require('path');

const PASTA = path.join(__dirname, '..', 'public', 'sons', 'musicas');

function lerWav(arquivo) {
  const b = fs.readFileSync(arquivo);
  const canais = b.readUInt16LE(22);
  const sr = b.readUInt32LE(24);
  const n = (b.length - 44) / (2 * canais);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let c = 0; c < canais; c++) v += b.readInt16LE(44 + (i * canais + c) * 2) / 32768;
    mono[i] = v / canais;
  }
  return { sr, mono };
}

function filtro(tipo, freq, sr) {
  const w = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w);
  const alfa = Math.sin(w) / (2 * 0.707);
  const a0 = 1 + alfa;
  const b = tipo === 'lowpass' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  const c = [b[0] / a0, b[1] / a0, b[2] / a0, (-2 * cos) / a0, (1 - alfa) / a0];
  return (x) => {
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  };
}

const energia = (x) => x.reduce((s, v) => s + v * v, 0);
const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);

function quadros(x, sr, ms = 20) {
  const tam = Math.floor((sr * ms) / 1000);
  const r = [];
  for (let i = 0; i + tam <= x.length; i += tam) r.push(Math.sqrt(energia(x.subarray(i, i + tam)) / tam));
  return r;
}

function analisarFaixa(arquivo, inicioLoop) {
  const { sr, mono } = lerWav(arquivo);
  const dur = mono.length / sr;
  let pico = 0;
  let cliques = 0;
  for (let i = 0; i < mono.length; i++) {
    pico = Math.max(pico, Math.abs(mono[i]));
    if (i && Math.abs(mono[i] - mono[i - 1]) > 0.2) cliques++;
  }
  const rms = Math.sqrt(energia(mono) / mono.length);
  const graves = filtro('lowpass', 150, sr)(mono);
  const agudos = filtro('highpass', 2000, sr)(mono);
  const total = energia(mono) || 1;
  const pGraves = energia(graves) / total;
  const pAgudos = energia(agudos) / total;

  const q = quadros(mono, sr);
  const qg = quadros(graves, sr);
  let ataques = 0;
  for (let i = 1; i < q.length; i++) if (q[i] > q[i - 1] * 1.6 && q[i] > rms * 0.5) ataques++;
  let pulsosGraves = 0;
  const mediaG = qg.reduce((a, b) => a + b, 0) / qg.length || 1e-9;
  for (let i = 1; i < qg.length; i++) if (qg[i] > qg[i - 1] * 1.5 && qg[i] > mediaG * 1.5) pulsosGraves++;
  let silencio = 0, maiorSilencio = 0;
  for (const v of q) {
    silencio = db(v) < -45 ? silencio + 0.02 : 0;
    maiorSilencio = Math.max(maiorSilencio, silencio);
  }
  const ini = Math.floor((inicioLoop || 0) * sr);
  const salto = Math.abs(mono[mono.length - 1] - mono[ini]);
  const janela = Math.floor(sr * 1.5);
  const rmsFim = Math.sqrt(energia(mono.subarray(mono.length - janela)) / janela);
  const rmsIni = Math.sqrt(energia(mono.subarray(ini, ini + janela)) / janela);
  const emenda = db(Math.max(rmsFim, rmsIni) / Math.max(1e-6, Math.min(rmsFim, rmsIni)));

  const r = {
    duracao: +dur.toFixed(1),
    volumeDb: +db(rms).toFixed(1),
    picoDb: +db(pico).toFixed(1),
    dinamicaDb: +(db(pico) - db(rms)).toFixed(1),
    graves: +(pGraves * 100).toFixed(0),
    agudos: +(pAgudos * 100).toFixed(0),
    notasPorSeg: +(ataques / dur).toFixed(1),
    pulsosGravesPorSeg: +(pulsosGraves / dur).toFixed(2),
    maiorSilencio: +maiorSilencio.toFixed(2),
    cliques,
    emendaLoopDb: +emenda.toFixed(1),
    saltoLoop: +salto.toFixed(3),
  };
  const avisos = [];
  if (r.volumeDb < -26) avisos.push('baixa demais (abaixo de -26 dB)');
  if (r.volumeDb > -14) avisos.push('alta demais (acima de -14 dB), vai brigar com os efeitos');
  if (r.picoDb > -0.5) avisos.push('pico encostando no máximo, risco de distorção');
  if (r.graves > 45) avisos.push(`graves ocupam ${r.graves}% da energia: tende a soar "doom" e embolar`);
  if (r.pulsosGravesPorSeg > 0.9 && r.graves > 30) avisos.push('pulso grave repetitivo forte: costuma soar como "doom doom" e parecer travado');
  if (r.agudos < 1) avisos.push('quase sem agudos: soa abafada');
  if (r.agudos > 40) avisos.push('agudos demais: cansa o ouvido');
  if (r.cliques > 0) avisos.push(`${r.cliques} salto(s) bruscos de amostra: possível estalo`);
  if (r.emendaLoopDb > 6) avisos.push(`a volta do loop muda ${r.emendaLoopDb} dB de volume: dá para perceber a emenda`);
  if (r.saltoLoop > 0.05) avisos.push('descontinuidade na volta do loop: pode estalar');
  if (r.maiorSilencio > 1) avisos.push(`silêncio de ${r.maiorSilencio}s: parece que a música parou`);
  return { ...r, avisos };
}

function analisar(id) {
  const info = JSON.parse(fs.readFileSync(path.join(PASTA, id, 'info.json')));
  const faixas = {};
  for (const faixa of ['menu', 'mesa', 'tensao']) {
    const arq = path.join(PASTA, id, `${faixa}.wav`);
    if (fs.existsSync(arq)) faixas[faixa] = analisarFaixa(arq, info.inicioLoop?.[faixa]);
  }
  return { id, nome: info.nome, faixas };
}

const pedidas = process.argv.slice(2);
const ids = fs.readdirSync(PASTA).filter((d) => fs.existsSync(path.join(PASTA, d, 'info.json')) && (!pedidas.length || pedidas.includes(d)));
for (const id of ids) {
  const r = analisar(id);
  console.log(`\n=== ${r.nome} (${id}) ===`);
  for (const [faixa, a] of Object.entries(r.faixas)) {
    const { avisos, ...num } = a;
    console.log(`${faixa}: ${Object.entries(num).map(([k, v]) => `${k}=${v}`).join(' ')}`);
    for (const av of avisos) console.log(`  ! ${av}`);
    if (!avisos.length) console.log('  ok');
  }
}
