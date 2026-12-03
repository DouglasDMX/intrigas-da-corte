// Som ambiente (não é música): lareira e murmúrio na mesa, vento e pássaros no menu.
const { variar } = require('./_instrumentos');

function escreverAmbiente(X, tipo, duracao) {
  if (tipo === 'mesa') {
    for (let t = 0; t < duracao; t += 0.03 + Math.random() * 0.25) {
      X.ruido({ quando: t, dur: 0.015 + Math.random() * 0.03, vol: 0.02 + Math.random() * 0.06, filtro: variar(2200, 0.6), q: 0.8 });
    }
    for (let t = 0; t < duracao; t += 0.7) X.ruido({ quando: t, dur: 1.4, vol: 0.05, filtro: 220, tipoFiltro: 'lowpass', ataque: 0.6 });
    for (let t = 0.5; t < duracao - 1.2; t += 0.8 + Math.random() * 1.4) {
      X.ruido({ quando: t, dur: 0.5 + Math.random() * 0.6, vol: 0.012, filtro: variar(600, 0.3), q: 4, ataque: 0.15 });
    }
  } else {
    for (let t = 0; t < duracao; t += 2.5) X.ruido({ quando: t, dur: 5, vol: 0.06, filtro: 500, filtroFim: 900, q: 0.6, ataque: 2 });
    for (let t = 1; t < duracao - 1; t += 2 + Math.random() * 3) {
      const f = variar(3200, 0.2);
      for (let k = 0; k < 3; k++) X.tom({ quando: t + k * 0.09, freq: f, freqFim: f * 1.25, dur: 0.07, vol: 0.012 });
    }
  }
  return duracao;
}


module.exports = { escreverAmbiente, DURACAO: 12 };
