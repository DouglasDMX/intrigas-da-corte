// Instrumentos prontos para compor as músicas do jogo. Todos recebem X, as funções básicas do
// sintetizador (tom, ruido, flauta, sustentado, tambor, pandeiro), criadas pelo gerador.
// Nenhum é de corda: o jogo não usa som de corda dedilhada (pedido do dono do jogo).

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const variar = (f, quanto = 0.04) => f * (1 - quanto + Math.random() * quanto * 2);

// Marimba de madeira: ataque seco e curto, soa no lugar de um dedilhado.
function madeira(X, freq, q, vol, dur = 0.9) {
  X.tom({ freq, quando: q, dur, vol, ataque: 0.003 });
  X.tom({ freq: freq * 3.93, quando: q, dur: dur * 0.25, vol: vol * 0.22, ataque: 0.002 });
  X.tom({ freq: freq * 9.2, quando: q, dur: 0.05, vol: vol * 0.08, ataque: 0.001 });
}

// Sino pequeno: brilho agudo, bom para arpejos leves e finais de frase.
function sinos(X, freq, q, vol, dur = 1.1) {
  X.tom({ freq, quando: q, dur, vol, ataque: 0.002 });
  X.tom({ freq: freq * 2.76, quando: q, dur: dur * 0.45, vol: vol * 0.25, ataque: 0.002 });
  X.tom({ freq: freq * 5.4, quando: q, dur: dur * 0.22, vol: vol * 0.08, ataque: 0.002 });
}

// Órgão portátil (organetto): acordes sustentados.
function orgao(X, notas, q, dur, vol) {
  for (const n of notas) {
    X.sustentado({ freq: midi(n), quando: q, dur, vol, ataque: 0.08, soltar: 0.3 });
    X.sustentado({ freq: midi(n + 12), quando: q, dur, vol: vol * 0.35, ataque: 0.08, soltar: 0.3 });
    X.sustentado({ freq: midi(n + 19), quando: q, dur, vol: vol * 0.12, ataque: 0.1, soltar: 0.3 });
  }
}

// Charamela: palheta dupla medieval, nasal e cantada.
function charamela(X, freq, q, dur, vol) {
  X.sustentado({ freq, tipo: 'sawtooth', quando: q, dur, vol, ataque: 0.03, soltar: 0.08, filtro: 1500, vibrato: 0.006, pan: -0.25 });
}

// Flauta doce.
function flauta(X, freq, q, dur, vol) {
  X.flauta(freq, { quando: q, dur, vol });
}

// Tambor de mão leve ("tak"). Evite tambor grave contínuo: soa como "doom" e parece travar.
function tambor(X, q, vol) {
  X.tambor({ quando: q, vol, grave: false });
}

function pandeiro(X, q, vol) {
  X.pandeiro({ quando: q, vol });
}

// Címbalos de dedo: brilho metálico curto.
function crotalos(X, q, vol) {
  X.tom({ freq: variar(2900, 0.02), quando: q, dur: 0.9, vol, ataque: 0.001 });
  X.tom({ freq: variar(7300, 0.02), quando: q, dur: 0.4, vol: vol * 0.4, ataque: 0.001 });
}

// Kalimba (lamelofone de lâminas de metal): o dedilhado mais parecido com o de um alaúde, sem corda.
function kalimba(X, freq, q, vol, dur = 1.2) {
  X.tom({ freq, quando: q, dur, vol, ataque: 0.004 });
  X.tom({ freq: freq * 2, quando: q, dur: dur * 0.35, vol: vol * 0.12, ataque: 0.003 });
  X.tom({ freq: freq * 5.9, quando: q, dur: 0.09, vol: vol * 0.18, ataque: 0.001 });
  X.ruido({ quando: q, dur: 0.012, vol: vol * 0.25, filtro: Math.min(6000, freq * 6), q: 2 });
}

// Celesta (caixinha de música): sino doce e curto.
function celesta(X, freq, q, vol, dur = 0.9) {
  X.tom({ freq, quando: q, dur, vol, ataque: 0.005 });
  X.tom({ freq: freq * 4, quando: q, dur: dur * 0.3, vol: vol * 0.1, ataque: 0.005 });
}

// Organetto tocado curto, nota a nota.
function orgaoCurto(X, freq, q, vol, dur = 0.25) {
  X.sustentado({ freq, quando: q, dur, vol, ataque: 0.012, soltar: 0.06 });
  X.sustentado({ freq: freq * 2, quando: q, dur, vol: vol * 0.4, ataque: 0.012, soltar: 0.06 });
  X.sustentado({ freq: freq * 3, quando: q, dur, vol: vol * 0.15, ataque: 0.015, soltar: 0.06 });
}

// Flauta doce tocada curta (staccato), para arpejos.
function flautaCurta(X, freq, q, vol, dur = 0.2) {
  X.flauta(freq, { quando: q, dur, vol });
}

module.exports = { midi, variar, kalimba, celesta, orgaoCurto, flautaCurta, madeira, sinos, orgao, charamela, flauta, tambor, pandeiro, crotalos };
