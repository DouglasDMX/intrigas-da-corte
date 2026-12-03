// Faixa do tabuleiro (mesa) da Clássica: clima de mistério e intriga.
// Ré com 2º grau abaixado (mi bemol, cor frígia), 6/8 mais lento, textura esparsa:
// ostinato baixinho de madeira, órgão suave na região média, flauta grave, charamela respondendo e sinos.
const L = require('./_instrumentos');
const { midi, variar } = L;

const COLCHEIA = 0.26;

const MUSICA = {
  // [nota MIDI, colcheias]; cada compasso soma 6.
  melodiaA: [
    [62, 3], [63, 2], [62, 1], [60, 3], [58, 3],
    [62, 2], [65, 1], [63, 2], [62, 1], [62, 6],
    [65, 3], [67, 2], [65, 1], [63, 2], [62, 1], [60, 3],
    [58, 2], [60, 1], [63, 2], [60, 1], [62, 6],
  ],
  melodiaB: [
    [69, 2], [70, 1], [69, 2], [67, 1], [65, 3], [63, 3],
    [65, 2], [67, 1], [69, 2], [70, 1], [69, 6],
    [72, 2], [70, 1], [69, 2], [67, 1], [65, 2], [63, 1], [62, 3],
    [61, 3], [63, 3], [62, 6],
  ],
  melodiaC: [[74, 6], [75, 6], [72, 6], [74, 6], [70, 6], [69, 6], [67, 6], [69, 6]],
  raizes: {
    A: [50, 48, 46, 50, 46, 51, 48, 50],
    B: [50, 51, 43, 45, 48, 46, 45, 50],
    C: [50, 51, 48, 50, 46, 45, 43, 45],
  },
  acordes: { 50: [50, 53, 57], 48: [48, 51, 55], 46: [46, 50, 53], 51: [51, 55, 58], 45: [45, 49, 52], 43: [43, 46, 50] },
  // Ostinato da madeira: grau do acorde em cada colcheia (null = pausa).
  ostinato: [0, null, 2, 3, null, 1],
  secoes: [
    { tipo: 'intro', compassos: 2 },
    { tipo: 'A', quem: ['flauta'] },
    { tipo: 'B', quem: ['charamela'] },
    { tipo: 'A', quem: ['flauta', 'madeira'] },
    { tipo: 'C', quem: ['sinos'] },
    { tipo: 'B', quem: ['charamela', 'flauta'] },
  ],
};

function montarRoteiro() {
  const roteiro = [];
  for (const s of MUSICA.secoes) {
    if (s.tipo === 'intro') {
      for (let c = 0; c < s.compassos; c++) for (let p = 0; p < 6; p++) roteiro.push({ raiz: 50, posicao: p, compasso: c, notas: [], secao: 'intro', quem: [] });
      continue;
    }
    const inicio = roteiro.length;
    for (let c = 0; c < 8; c++) for (let p = 0; p < 6; p++) roteiro.push({ raiz: MUSICA.raizes[s.tipo][c], posicao: p, compasso: c, notas: [], secao: s.tipo, quem: s.quem });
    let cursor = inicio;
    for (const [nota, dur] of { A: MUSICA.melodiaA, B: MUSICA.melodiaB, C: MUSICA.melodiaC }[s.tipo]) {
      if (nota) roteiro[cursor].notas.push({ nota, dur });
      cursor += dur;
    }
  }
  return roteiro;
}

// Multiplica o volume de todas as notas (acerta o nível da faixa sem mexer no equilíbrio entre instrumentos).
function comGanho(X, g) {
  const escala = (a) => (a && typeof a === 'object' && 'vol' in a ? { ...a, vol: a.vol * g } : a);
  return new Proxy(X, { get: (alvo, k) => (...args) => alvo[k](...args.map(escala)) });
}

function escrever(Xorig, camada = 'principal') {
  const X = comGanho(Xorig, camada === 'tensao' ? 1.4 : 1.35);
  const roteiro = montarRoteiro();
  const solto = (v) => v * variar(1, 0.12);
  const compasso = COLCHEIA * 6;
  for (let passo = 0; passo < roteiro.length; passo++) {
    const ev = roteiro[passo];
    const q = passo * COLCHEIA + (ev.posicao ? (Math.random() - 0.5) * 0.008 : 0);
    const acorde = MUSICA.acordes[ev.raiz];
    const secaoC = ev.secao === 'C';

    if (camada === 'tensao') {
      // Ostinato de tambor leve e órgão em quintas, sem melodia.
      if (ev.posicao === 0) L.tambor(X, q, 0.22);
      if (ev.posicao === 3) L.tambor(X, q, 0.15);
      if (ev.posicao === 5) L.tambor(X, q, 0.07);
      if (ev.posicao === 0 && ev.compasso % 2 === 0) L.crotalos(X, q, 0.018);
      if (ev.posicao === 0) {
        X.sustentado({ freq: midi(ev.raiz + 12), quando: q, dur: compasso, vol: 0.02, ataque: 0.12, soltar: 0.3 });
        X.sustentado({ freq: midi(ev.raiz + 19), quando: q, dur: compasso, vol: 0.016, ataque: 0.12, soltar: 0.3 });
      }
      continue;
    }

    // Órgão suave segurando o acorde (região média, sem grave pulsando).
    if (ev.posicao === 0) L.orgao(X, [ev.raiz + 12], q, compasso + 0.05, secaoC ? 0.03 : 0.022);

    // Ostinato de madeira baixinho, o "relógio" do suspense.
    const grau = MUSICA.ostinato[ev.posicao];
    if (grau !== null && (!secaoC || ev.posicao === 0 || ev.posicao === 3)) {
      const nota = grau === 3 ? acorde[0] + 12 : acorde[grau];
      L.madeira(X, midi(nota + 12), q, solto(ev.posicao === 0 ? 0.08 : 0.06), 0.6);
    }

    // Sino isolado nos inícios de frase; címbalo no fim de cada seção.
    if (ev.posicao === 0 && ev.compasso % 4 === 0 && !secaoC && ev.secao !== 'intro') L.sinos(X, midi(acorde[1] + 24), q, 0.035, 1.6);
    if (ev.compasso === 7 && ev.posicao === 3) L.crotalos(X, q, 0.025);

    // Percussão mínima: só marca o tempo forte.
    if (!secaoC && ev.secao !== 'intro') {
      if (ev.posicao === 0) L.tambor(X, q, solto(0.12));
      if (ev.posicao === 4) L.tambor(X, q, solto(0.05));
    }

    for (const { nota, dur } of ev.notas) {
      const seg = dur * COLCHEIA;
      if (ev.quem.includes('flauta')) L.flauta(X, midi(nota + 12), q, seg * 0.95, solto(0.085));
      if (ev.quem.includes('charamela')) L.charamela(X, midi(nota), q, seg * 0.9, solto(0.04));
      if (ev.quem.includes('madeira')) L.madeira(X, midi(nota + 12), q, solto(0.12), Math.max(0.6, seg * 1.2));
      if (ev.quem.includes('sinos')) L.sinos(X, midi(nota), q, 0.07, seg + 0.8);
    }
  }
  return { duracao: roteiro.length * COLCHEIA, inicioLoop: 12 * COLCHEIA };
}

module.exports = { escrever };
