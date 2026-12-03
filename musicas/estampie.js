// Música "Estampie da Corte": estampie em Sol mixolídio (puncta centrados em Sol e em Ré dórico), 6/8.
// Cada punctum: corpo + ouvert (final aberto, em Lá) + corpo repetido + clos (final fechado, em Sol).
// Ouvert e clos são os mesmos para todos os puncta, como nas estampies do séc. XIII.
// Formato de uma música do jogo: veja .claude/skills/musica-medieval/SKILL.md.
const L = require('./_instrumentos');
const { midi, variar } = L;

// Melodias em [nota MIDI, duração em colcheias]; 0 = pausa. Cada compasso soma 6 colcheias.
// Escritas na oitava da charamela; a flauta toca uma oitava acima.
// "raizes" dá a harmonia (quinta vazia) de cada compasso.
const PUNCTA = {
  // I. Sol mixolídio: sobe pelo arpejo de Sol, toca o Mi e desce por graus até o Lá.
  I: {
    melodia: [
      [67, 2], [71, 1], [74, 2], [71, 1],
      [72, 1], [74, 1], [76, 1], [74, 2], [72, 1],
      [71, 2], [69, 1], [67, 2], [71, 1],
      [69, 1], [67, 1], [65, 1], [69, 3],
    ],
    raizes: ['G', 'C', 'G', 'F'],
  },
  // II. Ré dórico, registro médio-agudo: gira em torno de Ré-Fá-Sol.
  II: {
    melodia: [
      [74, 2], [77, 1], [76, 2], [74, 1],
      [72, 1], [74, 1], [77, 1], [79, 2], [77, 1],
      [76, 2], [74, 1], [72, 2], [76, 1],
      [77, 1], [76, 1], [74, 1], [74, 2], [72, 1],
    ],
    raizes: ['D', 'F', 'C', 'D'],
  },
  // III. Sol mixolídio, o ponto mais alto: desce do Sol agudo com o Fá natural do modo.
  III: {
    melodia: [
      [79, 2], [77, 1], [76, 2], [74, 1],
      [76, 1], [77, 1], [79, 1], [76, 2], [72, 1],
      [74, 2], [72, 1], [69, 2], [72, 1],
      [72, 1], [71, 1], [69, 1], [67, 2], [69, 1],
    ],
    raizes: ['G', 'C', 'D', 'C'],
  },
  // IV. Ré dórico grave, por graus conjuntos (caráter de cantiga), e escala que sobe para os finais.
  IV: {
    melodia: [
      [62, 2], [65, 1], [69, 2], [67, 1],
      [64, 1], [65, 1], [67, 1], [72, 2], [71, 1],
      [69, 2], [67, 1], [65, 2], [64, 1],
      [62, 1], [64, 1], [65, 1], [67, 1], [69, 1], [72, 1],
    ],
    raizes: ['D', 'C', 'D', 'D'],
  },
};

// Finais comuns. Ouvert: Sol -> Lá (suspende). Clos: Fá -> Sol em quintas paralelas (conclui).
const OUVERT = {
  melodia: [[74, 2], [72, 1], [71, 1], [72, 1], [74, 1], [71, 1], [69, 4], [0, 1]],
  raizes: ['G', 'A'],
};
const CLOS = {
  melodia: [[72, 2], [71, 1], [69, 1], [67, 1], [65, 1], [67, 5], [0, 1]],
  raizes: ['F', 'G'],
};

// Harmonia em quintas vazias (organum). Órgão na região média; baixo curto de madeira.
const QUINTA = { G: [55, 62], A: [57, 64], C: [60, 67], D: [62, 69], F: [53, 60] };
const BAIXO = { G: 43, A: 45, C: 48, D: 50, F: 41 };
const ARPEJO = { G: 55, A: 57, C: 60, D: 62, F: 53 };
const PADRAO = [0, 7, 12, 7, 12, 7];
const PADRAO_B = [0, 12, 7, 0, 7, 12];
// Tensão: célula frígia (2º grau meio-tom acima) e 7º menor (eólio) sobre a mesma raiz.
const CELULA_TENSA = [0, 1, null, 0, -2, null];

const BRANCAS = [0, 2, 4, 5, 7, 9, 11];
const branca = (n) => BRANCAS.includes(((n % 12) + 12) % 12);
// Nota de passagem (só teclas brancas: Sol mixolídio e Ré dórico usam as mesmas notas).
function passagem(de, para) {
  const passo = para > de ? 1 : -1;
  for (let n = de + passo; n !== para; n += passo) if (branca(n)) return n;
  return null;
}
function vizinhaSuperior(n) {
  for (let m = n + 1; m < n + 3; m++) if (branca(m)) return m;
  return n;
}

const ROTEIROS = {
  mesa: { intro: 2, puncta: ['I', 'II', 'III', 'IV'] },
  menu: { intro: 1, puncta: ['I', 'IV'] },
};

// Monta a lista de compassos: { raiz, notas: [{nota, dur, pos}], parte, punctum, charamela, n }.
function montar(nome) {
  const { intro, puncta } = ROTEIROS[nome];
  const compassos = [];
  for (let c = 0; c < intro; c++) compassos.push({ raiz: 'G', notas: [], parte: 'intro', n: c });
  const colocar = (trecho, parte, punctum, charamela) => {
    const inicio = compassos.length;
    trecho.raizes.forEach((raiz, k) => compassos.push({ raiz, notas: [], parte, punctum, charamela, n: k }));
    let cursor = 0;
    trecho.melodia.forEach(([nota, dur], i) => {
      const proxima = trecho.melodia[i + 1]?.[0] || null;
      if (nota) compassos[inicio + Math.floor(cursor / 6)].notas.push({ nota, dur, pos: cursor % 6, proxima });
      cursor += dur;
    });
  };
  for (const p of puncta) {
    colocar(PUNCTA[p], 'corpo', p, false);
    colocar(OUVERT, 'ouvert', p, false);
    colocar(PUNCTA[p], 'corpo2', p, true);
    colocar(CLOS, 'clos', p, true);
  }
  return { compassos, intro };
}

// Charamela em heterofonia: a mesma linha, com nota de passagem ou bordadura nas notas longas.
function charamela(X, { nota, dur, proxima }, q, colcheia, vol) {
  const pas = proxima && dur >= 2 ? passagem(nota, proxima) : null;
  if (pas) {
    L.charamela(X, midi(nota), q, (dur - 1) * colcheia * 0.9, vol);
    L.charamela(X, midi(pas), q + (dur - 1) * colcheia, colcheia * 0.85, vol * 0.85);
  } else if (dur === 3) {
    L.charamela(X, midi(nota), q, 2 * colcheia * 0.9, vol);
    L.charamela(X, midi(vizinhaSuperior(nota)), q + 2 * colcheia, colcheia * 0.5, vol * 0.8);
    L.charamela(X, midi(nota), q + 2.5 * colcheia, colcheia * 0.45, vol * 0.8);
  } else {
    L.charamela(X, midi(nota), q, dur * colcheia * 0.9, vol);
  }
}

function escrever(X, nome, camada = 'principal') {
  const { compassos, intro } = montar(nome);
  const lenta = nome === 'menu';
  const colcheia = lenta ? 0.32 : 0.24;
  const compasso = colcheia * 6;
  const solto = (v) => v * variar(1, 0.12);
  const atraso = () => (Math.random() - 0.5) * 0.01; // no máximo ±5 ms, nunca no 1º tempo

  // Órgão: um acorde por bloco de raízes iguais (sem "inchar" a cada compasso). O bloco não atravessa
  // o início do loop, e o da introdução termina antes dele, para a emenda do loop ficar contínua.
  for (let i = 0; i < compassos.length;) {
    let j = i;
    while (j + 1 < compassos.length && j + 1 !== intro && compassos[j + 1].raiz === compassos[i].raiz) j++;
    const q = i * compasso;
    const dur = (j - i + 1) * compasso - (j === intro - 1 || j === compassos.length - 1 ? 0.35 : 0.05);
    const quinta = QUINTA[compassos[i].raiz];
    if (camada === 'tensao') L.orgao(X, quinta, q, dur, 0.024);
    else L.orgao(X, quinta, q, dur, lenta ? 0.022 : 0.018);
    i = j + 1;
  }

  compassos.forEach((cp, c) => {
    const t0 = c * compasso;
    const ultimo = c === compassos.length - 1;
    const raiz = cp.raiz;

    if (camada === 'tensao') {
      // Ostinato de tambor leve (longa-breve) e célula frígia/eólia curta na madeira. Sem melodia.
      L.tambor(X, t0, 0.17);
      L.tambor(X, t0 + 3 * colcheia + atraso(), 0.11);
      L.tambor(X, t0 + 5 * colcheia + atraso(), 0.06);
      if (cp.n % 2 === 1 || ultimo) {
        L.tambor(X, t0 + 4 * colcheia + atraso(), 0.05);
        L.tambor(X, t0 + 4.5 * colcheia + atraso(), 0.05);
      }
      CELULA_TENSA.forEach((d, p) => {
        if (d === null) return;
        const q = t0 + p * colcheia + (p ? atraso() : 0);
        L.madeira(X, midi(ARPEJO[raiz] + 12 + d), q, solto(p === 0 ? 0.08 : 0.06), 0.5);
      });
      if (cp.n === 0) L.sinos(X, midi(ARPEJO[raiz] + 25), t0, 0.03, 1.6); // 2º grau frígio, agudo e fraco
      L.pandeiro(X, t0 + 2 * colcheia + atraso(), 0.035);
      L.pandeiro(X, t0 + 5 * colcheia + atraso(), 0.03);
      return;
    }

    // Arpejo de madeira em quintas e oitavas.
    const padrao = (cp.punctum === 'II' || cp.punctum === 'III') && cp.n % 2 ? PADRAO_B : PADRAO;
    const calmo = lenta || cp.punctum === 'IV' || cp.parte === 'intro';
    for (let p = 0; p < 6; p++) {
      if (lenta && p % 2) continue;
      if (calmo && !lenta && (p === 1 || p === 4)) continue;
      const q = t0 + p * colcheia + (p ? atraso() : 0);
      const acento = p === 0 ? 1.15 : p === 3 ? 1.05 : 0.9;
      L.madeira(X, midi(ARPEJO[raiz] + padrao[p]), q, solto((lenta ? 0.13 : 0.1) * acento), 0.6);
    }
    // Baixo curto (nada de drone grave).
    L.madeira(X, midi(BAIXO[raiz]), t0, lenta ? 0.15 : 0.14, 0.45);

    // Brilho: sinos em quinta nos finais, címbalo no começo de cada punctum.
    if (cp.parte === 'clos' && cp.n === 1) {
      L.sinos(X, midi(79), t0, 0.04, 1.6);
      L.sinos(X, midi(86), t0 + 0.05, 0.03, 1.5);
    }
    if (cp.parte === 'ouvert' && cp.n === 1) L.sinos(X, midi(81), t0, 0.035, 1.4);
    if (cp.parte === 'corpo' && cp.n === 0) L.crotalos(X, t0, lenta ? 0.02 : 0.03);
    if (cp.punctum === 'III' && cp.n === 0 && cp.parte.startsWith('corpo')) L.sinos(X, midi(86), t0, 0.03, 1.2);

    if (!lenta) {
      // Tambor leve e pandeiro, padrão trocaico (longa-breve).
      L.tambor(X, t0, solto(0.18));
      if (cp.punctum !== 'IV' || cp.parte === 'clos') L.tambor(X, t0 + 3 * colcheia + atraso(), solto(0.12));
      L.pandeiro(X, t0 + 2 * colcheia + atraso(), solto(0.05));
      L.pandeiro(X, t0 + 5 * colcheia + atraso(), solto(0.05));
      if (cp.parte === 'clos' && cp.n === 1) {
        L.tambor(X, t0 + 4 * colcheia + atraso(), 0.1);
        L.tambor(X, t0 + 4.5 * colcheia + atraso(), 0.1);
        L.tambor(X, t0 + 5 * colcheia + atraso(), 0.12);
      }
    }

    // Melodia: flauta sempre; charamela em heterofonia nas repetições.
    for (const ev of cp.notas) {
      const q = t0 + ev.pos * colcheia + (ev.pos ? atraso() : 0);
      L.flauta(X, midi(ev.nota + 12), q, ev.dur * colcheia * 0.92, solto(lenta ? 0.1 : 0.085));
      if (cp.charamela) charamela(X, ev, q, colcheia, solto(lenta ? 0.04 : 0.035));
    }
  });

  return { duracao: compassos.length * compasso, inicioLoop: intro * compasso };
}

module.exports = {
  id: 'estampie',
  nome: 'Estampie da Corte',
  descricao: 'Estampie em Sol mixolídio e Ré dórico (6/8), puncta com ouvert/clos: flauta, charamela, madeira, órgão, tambor e pandeiro.',
  faixas: {
    menu: (X) => escrever(X, 'menu'),
    mesa: (X) => escrever(X, 'mesa'),
    tensao: (X) => escrever(X, 'mesa', 'tensao'),
  },
};
