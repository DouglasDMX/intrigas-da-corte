// Música "Cantiga do Reino": no estilo das Cantigas de Santa Maria (virelai: refrão, estrofe, refrão),
// em Ré dórico, 3/4. Flauta na melodia por graus conjuntos, charamela em heterofonia no refrão,
// sinos nos fins de frase, madeira em baixo curto e arpejo leve, órgão discreto em quintas.
// Formato de uma música do jogo: veja .claude/skills/musica-medieval/SKILL.md.
const L = require('./_instrumentos');
const { midi, variar } = L;

// Grade: colcheia. Compasso 3/4 = 6 colcheias. Melodias na região da flauta (MIDI 73 a 86).
// Notas: 74 ré, 76 mi, 77 fá, 79 sol, 81 lá, 83 si, 84 dó, 86 ré; 73 = dó# (musica ficta na cadência).
const D = 50, E = 52, F = 53, G = 55, A = 57, B = 58, C = 48; // raízes (B = si bemol, cor eólia na seção C)

const FRASES = {
  // Refrão: frase 1 sobe da final ao lá e para aberta (ouvert, na quinta);
  // frase 2 desce do dó agudo e fecha na final com sensível dó# (clos).
  R: {
    melodia: [
      [74, 2], [76, 2], [77, 2],
      [79, 4], [77, 2],
      [76, 2], [77, 1], [79, 1], [81, 2],
      [81, 5], [0, 1],
      [84, 2], [83, 2], [81, 2],
      [79, 2], [81, 1], [79, 1], [77, 2],
      [79, 1], [77, 1], [76, 2], [73, 2],
      [74, 5], [0, 1],
    ],
    raizes: [D, G, C, A, C, G, A, D],
  },
  // Refrão final do loop: o último compasso sobe dó# → ré pela anacruse e "puxa" a volta ao refrão.
  Rvolta: {
    melodia: [
      [74, 2], [76, 2], [77, 2],
      [79, 4], [77, 2],
      [76, 2], [77, 1], [79, 1], [81, 2],
      [81, 5], [0, 1],
      [84, 2], [83, 2], [81, 2],
      [79, 2], [81, 1], [79, 1], [77, 2],
      [79, 1], [77, 1], [76, 2], [73, 2],
      [74, 3], [76, 1], [74, 1], [73, 1],
    ],
    raizes: [D, G, C, A, C, G, A, D],
  },
  // Estrofe: começa na região aguda (lá-dó-ré), meia cadência aberta no mi, repete e fecha no ré.
  E: {
    melodia: [
      [81, 2], [84, 2], [86, 2],
      [84, 3], [83, 1], [81, 2],
      [79, 2], [81, 1], [79, 1], [77, 2],
      [76, 5], [0, 1],
      [81, 2], [84, 2], [86, 2],
      [84, 3], [83, 1], [81, 2],
      [79, 1], [77, 1], [76, 2], [73, 2],
      [74, 5], [0, 1],
    ],
    raizes: [D, A, G, A, D, C, A, D],
  },
  // Estrofe variada (heterofonia): a mesma linha com bordaduras e passagens.
  E2: {
    melodia: [
      [81, 1], [83, 1], [84, 2], [86, 2],
      [84, 2], [83, 1], [84, 1], [81, 2],
      [79, 2], [81, 1], [79, 1], [77, 1], [79, 1],
      [76, 5], [0, 1],
      [81, 1], [83, 1], [84, 2], [86, 2],
      [88, 2], [86, 1], [84, 1], [83, 1], [81, 1],
      [79, 1], [77, 1], [76, 2], [73, 2],
      [74, 5], [0, 1],
    ],
    raizes: [D, A, G, A, D, C, A, D],
  },
  // Seção C (contraste): valores longos, região média, cor eólia com si bemol; termina aberta no lá.
  C: {
    melodia: [
      [77, 3], [79, 3],
      [81, 6],
      [79, 3], [77, 3],
      [76, 6],
      [74, 3], [77, 3],
      [79, 3], [81, 3],
      [79, 2], [77, 2], [76, 2],
      [81, 6],
    ],
    raizes: [F, D, C, A, B, C, C, A],
  },
};

const ROTEIROS = {
  // Mesa: intro (2 compassos) + R, E, R (charamela), C, E2 (charamela), Rvolta (charamela). 50 compassos.
  mesa: [
    { tipo: 'intro', compassos: 2 },
    { tipo: 'R', charamela: false },
    { tipo: 'E', charamela: false },
    { tipo: 'R', charamela: true },
    { tipo: 'C', charamela: false, leve: true },
    { tipo: 'E2', charamela: true },
    { tipo: 'Rvolta', charamela: true },
  ],
  // Menu: só o refrão, lento e esparso (a última vez puxa a volta).
  menu: [
    { tipo: 'intro', compassos: 1 },
    { tipo: 'R', charamela: false },
    { tipo: 'R', charamela: true },
    { tipo: 'Rvolta', charamela: false },
  ],
};

const GANHO = { menu: 1.8, mesa: 1.35, tensao: 1.35 };

function montar(secoes) {
  const compassos = [];
  for (const s of secoes) {
    if (s.tipo === 'intro') {
      for (let c = 0; c < s.compassos; c++) compassos.push({ raiz: D, notas: [], intro: true, idx: c, total: s.compassos });
      continue;
    }
    const frase = FRASES[s.tipo];
    const inicio = compassos.length;
    for (let c = 0; c < 8; c++) {
      compassos.push({ raiz: frase.raizes[c], notas: [], secao: s.tipo, idx: c, total: 8, charamela: s.charamela, leve: s.leve });
    }
    let cursor = 0;
    for (const [nota, dur] of frase.melodia) {
      if (nota) compassos[inicio + Math.floor(cursor / 6)].notas.push({ nota, dur, pos: cursor % 6 });
      cursor += dur;
    }
    if (cursor !== 48) throw new Error(`frase ${s.tipo} com ${cursor} colcheias (esperado 48)`);
  }
  return compassos;
}

// Sinos no fim de frase: final e quinta, em leve rolo.
function sinosFinal(X, raiz, q, vol) {
  [raiz + 24, raiz + 31, raiz + 36].forEach((n, k) => L.sinos(X, midi(n), q + k * 0.06, vol * (1 - k * 0.2), 1.6));
}

// Ganho da faixa: escala o volume de todas as primitivas (sem mudar o timbre).
function comGanho(X, g) {
  const v = (o) => ({ ...o, vol: (o.vol ?? 0) * g });
  return {
    ...X,
    tom: (o) => X.tom(v(o)),
    sustentado: (o) => X.sustentado(v(o)),
    ruido: (o) => X.ruido(v(o)),
    flauta: (f, o) => X.flauta(f, v(o)),
    tambor: (o) => X.tambor(v(o)),
    pandeiro: (o) => X.pandeiro(v(o)),
  };
}

function escrever(X0, nome, camada = 'principal') {
  const X = comGanho(X0, GANHO[camada === 'tensao' ? 'tensao' : nome]);
  const compassos = montar(ROTEIROS[nome]);
  const lenta = nome === 'menu';
  const colcheia = lenta ? 0.32 : 0.25; // mesa: semínima = 120; menu: semínima ≈ 94
  const compasso = colcheia * 6;
  const solto = (v) => v * variar(1, 0.12);
  const humano = () => (Math.random() - 0.5) * 0.008;

  compassos.forEach((cp, i) => {
    const t0 = i * compasso;
    const fimFrase = !cp.intro && (cp.idx === 3 || cp.idx === 7);
    const fimSecao = !cp.intro && cp.idx === 7;
    const quinta = [cp.raiz + 12, cp.raiz + 19]; // órgão em quintas, região média (62–74)
    // Antes da emenda do loop (fim da intro e último compasso) o órgão solta mais cedo.
    const emenda = (cp.intro && cp.idx === cp.total - 1) || i === compassos.length - 1;

    if (camada === 'tensao') {
      // Cor frígia: quintas do órgão na mesma harmonia, com a voz de cima oscilando quinta → sexta menor
      // (meio-tom acima, como o 2º grau do frígio) e voltando. Sem melodia.
      L.orgao(X, quinta, t0, compasso * (emenda ? 0.75 : 0.98), 0.018);
      const meio = cp.idx % 2 === 1 ? cp.raiz + 20 : cp.raiz + 19;
      L.orgao(X, [meio + 12], t0 + colcheia * 2, colcheia * 3.6, 0.009);
      // Ostinato de tambor leve: longa-breve (trocaico) em 3/4.
      L.tambor(X, t0, 0.2);
      L.tambor(X, t0 + colcheia * 2 + humano(), solto(0.11));
      L.tambor(X, t0 + colcheia * 3 + humano(), solto(0.07));
      L.tambor(X, t0 + colcheia * 4 + humano(), solto(0.13));
      if (cp.idx % 4 === 3) L.tambor(X, t0 + colcheia * 5 + humano(), solto(0.09));
      return;
    }

    // Órgão discreto: quinta vazia sustentada por compasso (não pulsa no grave).
    L.orgao(X, quinta, t0, compasso * (emenda ? 0.75 : 0.98), lenta ? 0.012 : cp.leve ? 0.017 : 0.013);

    // Madeira: baixo curto no 1º tempo e arpejo leve (quinta, oitava, quinta) nos tempos seguintes.
    L.madeira(X, midi(cp.raiz < 51 ? cp.raiz : cp.raiz - 12), t0, lenta ? 0.13 : 0.15, 0.45);
    L.madeira(X, midi(cp.raiz + 19), t0 + colcheia * 2 + humano(), solto(lenta ? 0.09 : 0.1), 0.45);
    L.madeira(X, midi(cp.raiz + 24), t0 + colcheia * 4 + humano(), solto(lenta ? 0.08 : 0.09), 0.45);
    if (lenta) L.madeira(X, midi(cp.raiz + 12), t0 + colcheia * 5 + humano(), solto(0.06), 0.4);
    if (!lenta && !cp.leve) {
      L.madeira(X, midi(cp.raiz + 12), t0 + colcheia * 3 + humano(), solto(0.065), 0.3);
      L.madeira(X, midi(cp.raiz + 19), t0 + colcheia * 5 + humano(), solto(0.065), 0.3);
    }
    if (!lenta && cp.leve) L.madeira(X, midi(cp.raiz + 12), t0 + colcheia * 5 + humano(), solto(0.07), 0.4);

    // Percussão leve.
    if (!lenta && !cp.intro) {
      if (!cp.leve) {
        L.tambor(X, t0, 0.17);
        L.tambor(X, t0 + colcheia * 4 + humano(), solto(0.1));
        if (cp.idx === 7) L.tambor(X, t0 + colcheia * 5 + humano(), solto(0.08));
      }
      if (!fimSecao) L.pandeiro(X, t0 + colcheia * 2 + humano(), solto(cp.leve ? 0.026 : 0.03));
      if (!cp.leve) L.pandeiro(X, t0 + colcheia * 3 + humano(), solto(0.03));
    }
    if (cp.intro && cp.idx === cp.total - 1 && !lenta) L.pandeiro(X, t0 + colcheia * 4, 0.045);
    if (fimSecao && !(lenta && i === compassos.length - 1)) L.crotalos(X, t0 + colcheia * 2, lenta ? 0.022 : 0.028);
    if (fimFrase) sinosFinal(X, cp.raiz, t0, lenta ? 0.04 : 0.05);
    if (cp.intro && cp.idx === 0) sinosFinal(X, D, t0, 0.04);

    // Melodia: flauta; charamela em heterofonia uma oitava abaixo (só notas de apoio, sem ornamentos).
    for (const { nota, dur, pos } of cp.notas) {
      const q = t0 + pos * colcheia + (pos ? humano() : 0);
      const s = dur * colcheia;
      L.flauta(X, midi(nota), q, s * 0.95, solto(lenta ? 0.07 : cp.charamela ? 0.075 : 0.085));
      if (cp.charamela && (dur >= 2 || pos === 0)) L.charamela(X, midi(nota - 12), q, s * 0.9, solto(lenta ? 0.028 : 0.035));
    }
  });

  const intro = ROTEIROS[nome][0].tipo === 'intro' ? ROTEIROS[nome][0].compassos : 0;
  return { duracao: compassos.length * compasso, inicioLoop: intro * compasso };
}

module.exports = {
  id: 'cantiga',
  nome: 'Cantiga do Reino',
  descricao: 'Virelai em Ré dórico (3/4) no estilo das Cantigas de Santa Maria: flauta, charamela no refrão, sinos, madeira, órgão em quintas e percussão leve.',
  faixas: {
    menu: (X) => escrever(X, 'menu'),
    mesa: (X) => escrever(X, 'mesa'),
    tensao: (X) => escrever(X, 'mesa', 'tensao'),
  },
};
