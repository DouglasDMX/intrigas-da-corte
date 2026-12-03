// Música "Clássica": dança em Ré dórico, 6/8, com marimba de madeira, flauta e sinos.
// Formato de uma música do jogo: veja .claude/skills/musica-medieval/SKILL.md.
const L = require('./_instrumentos');
const { midi, variar } = L;
const Misterio = require('./_mesa-misterio');

const MUSICA = {
  melodiaA: [
    [74, 2], [72, 1], [69, 2], [67, 1],
    [65, 1], [67, 1], [69, 1], [67, 2], [65, 1],
    [64, 2], [62, 1], [64, 1], [65, 1], [67, 1],
    [69, 3], [69, 2], [0, 1],
    [74, 2], [72, 1], [69, 2], [72, 1],
    [74, 1], [76, 1], [77, 1], [76, 2], [74, 1],
    [72, 2], [69, 1], [67, 1], [65, 1], [64, 1],
    [62, 3], [62, 2], [0, 1],
  ],
  melodiaA2: [
    [74, 2], [72, 1], [69, 2], [67, 1],
    [65, 1], [67, 1], [69, 1], [67, 2], [65, 1],
    [64, 2], [62, 1], [64, 1], [65, 1], [67, 1],
    [69, 3], [69, 2], [0, 1],
    [74, 2], [72, 1], [69, 2], [72, 1],
    [74, 1], [76, 1], [77, 1], [76, 2], [74, 1],
    [72, 2], [69, 1], [67, 1], [65, 1], [64, 1],
    [64, 2], [65, 1], [69, 3],
  ],
  melodiaB: [
    [69, 1], [72, 1], [74, 1], [77, 2], [76, 1],
    [74, 2], [72, 1], [74, 3],
    [69, 1], [72, 1], [74, 1], [76, 2], [77, 1],
    [76, 2], [74, 1], [72, 3],
    [77, 2], [76, 1], [74, 2], [72, 1],
    [70, 2], [69, 1], [67, 2], [65, 1],
    [64, 1], [65, 1], [67, 1], [69, 2], [64, 1],
    [62, 3], [62, 2], [0, 1],
  ],
  melodiaC: [
    [70, 3], [69, 3], [72, 3], [69, 3], [65, 3], [64, 3], [62, 3], [65, 3],
    [70, 3], [72, 3], [77, 3], [74, 3], [69, 3], [67, 3], [61, 3], [64, 3],
  ],
  raizesA: [50, 53, 48, 45, 50, 48, 48, 50],
  raizesC: [46, 48, 53, 50, 46, 48, 45, 57],
  raizesB: [53, 50, 53, 45, 53, 46, 45, 50],
  acordes: { 50: [50, 53, 57], 53: [53, 57, 60], 48: [48, 52, 55], 45: [45, 48, 52], 46: [46, 50, 53], 57: [45, 49, 52] },
  padraoAlaude: [0, 2, 3, 1, 2, 3],
  padraoAlaudeB: [0, 1, 2, 3, 2, 1],
  secoes: {
    mesa: [
      { tipo: 'intro', compassos: 2 },
      { tipo: 'A', melodia: 'flauta' },
      { tipo: 'A2', melodia: 'madeira' },
      { tipo: 'B', melodia: 'ambos' },
      { tipo: 'C', melodia: 'flauta' },
      { tipo: 'A', melodia: 'ambos' },
      { tipo: 'B', melodia: 'flauta' },
    ],
    menu: [
      { tipo: 'intro', compassos: 1 },
      { tipo: 'A', melodia: 'flauta' },
      { tipo: 'A2', melodia: 'madeira' },
      { tipo: 'B', melodia: 'ambos' },
    ],
  },
};

function montarRoteiro(secoes) {
  const roteiro = [];
  for (const secao of secoes) {
    if (secao.tipo === 'intro') {
      for (let c = 0; c < secao.compassos; c++) {
        for (let p = 0; p < 6; p++) roteiro.push({ raiz: 50, posicao: p, compasso: c, notas: [] });
      }
      continue;
    }
    const melodia = { A: MUSICA.melodiaA, A2: MUSICA.melodiaA2, B: MUSICA.melodiaB, C: MUSICA.melodiaC }[secao.tipo];
    const raizes = { A: MUSICA.raizesA, A2: MUSICA.raizesA, B: MUSICA.raizesB, C: MUSICA.raizesC }[secao.tipo];
    const inicio = roteiro.length;
    for (let c = 0; c < 8; c++) {
      for (let p = 0; p < 6; p++) roteiro.push({ raiz: raizes[c], posicao: p, compasso: c, notas: [], quem: secao.melodia, secao: secao.tipo });
    }
    let cursor = inicio;
    for (const [nota, dur] of melodia) {
      if (nota) roteiro[cursor].notas.push({ nota, dur });
      cursor += dur;
    }
  }
  return roteiro;
}


// Rolo de sinos no começo do compasso (no lugar da antiga harpa).
function rolo(X, raiz, q, vol) {
  MUSICA.acordes[raiz].concat(MUSICA.acordes[raiz][0] + 12).forEach((n, k) => {
    L.sinos(X, midi(n + 24), q + k * 0.045, vol * (1 - k * 0.12), 1.4);
  });
}

function escrever(X, nome, camada = 'principal') {
  const roteiro = montarRoteiro(MUSICA.secoes[nome]);
  const lenta = nome === 'menu';
  const colcheia = lenta ? 0.3 : 0.21;
  const solto = (v) => v * variar(1, 0.12);
  for (let passo = 0; passo < roteiro.length; passo++) {
    const ev = roteiro[passo];
    const q = passo * colcheia + (ev.posicao ? (Math.random() - 0.5) * 0.01 : 0);
    const acento = ev.posicao === 0 ? 1.15 : ev.posicao === 3 ? 1.05 : 0.9;
    if (camada === 'tensao') {
      if (ev.posicao === 0) rolo(X, ev.raiz, q, 0.05);
      if (ev.posicao === 0 || ev.posicao === 3) L.tambor(X, q, ev.posicao ? 0.18 : 0.26);
      L.tambor(X, q, 0.07);
      continue;
    }
    const secaoC = ev.secao === 'C';
    const acorde = MUSICA.acordes[ev.raiz];
    const padrao = ev.secao === 'B' && ev.compasso % 2 ? MUSICA.padraoAlaudeB : MUSICA.padraoAlaude;
    const grau = padrao[ev.posicao];
    const notaArpejo = grau === 3 ? acorde[0] + 12 : acorde[grau] + 12;
    L.madeira(X, midi(notaArpejo), q, solto((lenta ? 0.1 : 0.12) * acento * (secaoC ? 0.7 : 1)), 0.7);
    if (ev.posicao === 0) {
      L.madeira(X, midi(ev.raiz - 12), q, 0.16, 1.1);
      if (secaoC || ev.compasso % 2 === 0) rolo(X, ev.raiz, q, lenta ? 0.045 : 0.055);
    }
    if (!lenta) {
      if (!secaoC) {
        if (ev.posicao === 0) L.tambor(X, q, solto(0.2));
        if (ev.posicao === 3) L.tambor(X, q, solto(0.14));
        if (ev.compasso === 7 && ev.posicao >= 3) L.tambor(X, q + colcheia / 2, 0.14);
      }
      if (ev.posicao === 2 || ev.posicao === 5) L.pandeiro(X, q, solto(0.06));
    }
    for (const { nota, dur } of ev.notas) {
      const segundos = dur * colcheia;
      if (ev.quem === 'flauta' || ev.quem === 'ambos') L.flauta(X, midi(nota + 12), q, segundos * 0.95, solto(lenta ? 0.07 : 0.09));
      if (ev.quem === 'madeira' || ev.quem === 'ambos') L.madeira(X, midi(nota), q, solto(0.18), Math.max(0.6, segundos * 1.3));
    }
  }
  const intro = MUSICA.secoes[nome][0].tipo === 'intro' ? MUSICA.secoes[nome][0].compassos * 6 : 0;
  return { duracao: roteiro.length * colcheia, inicioLoop: intro * colcheia };
}

module.exports = {
  id: 'classica',
  nome: 'Clássica',
  descricao: 'Menu: dança em Ré dórico (6/8) com marimba, flauta e sinos. Tabuleiro: música de mistério, mais lenta, com órgão suave, flauta grave, charamela e sinos.',
  faixas: {
    menu: (X) => escrever(X, 'menu'),
    mesa: (X) => Misterio.escrever(X),
    tensao: (X) => Misterio.escrever(X, 'tensao'),
  },
};
