window.Sons = (() => {
  const J = window.JOGO;
  let ctx = null;
  let busEfeitos = null;
  let busMusica = null;
  let duckMusica = null;
  let I = null;
  let ligado = localStorage.getItem('som') !== 'off';
  let musicaLigada = localStorage.getItem('musica') !== 'off';
  let cena = 'menu';
  let abafar = null;
  const cacheArquivos = {};

  const variar = (f, quanto = 0.04) => f * (1 - quanto + Math.random() * quanto * 2);
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function respostaSalao(ac, segundos = 2.6, decaimento = 3) {
    const sr = ac.sampleRate;
    const len = Math.floor(sr * segundos);
    const buf = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decaimento);
    }
    return buf;
  }

  function criarInstrumentos(ac, destinoPadrao) {
    const agora = () => ac.currentTime;
    let bufferRuido = null;
    const cacheCordas = new Map();

    function tom({ freq, freqFim, tipo = 'sine', dur = 0.15, vol = 0.3, atraso = 0, quando, ataque = 0.005, saida, vibrato, filtro }) {
      const t = quando ?? agora() + atraso;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = tipo;
      osc.frequency.setValueAtTime(freq, t);
      if (freqFim) osc.frequency.exponentialRampToValueAtTime(freqFim, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (vibrato) {
        const lfo = ac.createOscillator();
        const prof = ac.createGain();
        lfo.frequency.value = 5.2;
        prof.gain.setValueAtTime(0, t);
        prof.gain.linearRampToValueAtTime(freq * vibrato, t + Math.min(0.35, dur));
        lfo.connect(prof).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }
      let no = osc;
      if (filtro) {
        const f = ac.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = filtro;
        no = osc.connect(f);
      }
      no.connect(g).connect(saida || destinoPadrao);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    function ruido({ dur = 0.2, vol = 0.2, filtro = 1200, filtroFim, tipoFiltro = 'bandpass', q = 1, atraso = 0, quando, saida, ataque = 0.002 }) {
      if (!bufferRuido) {
        bufferRuido = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = bufferRuido.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = quando ?? agora() + atraso;
      const fonte = ac.createBufferSource();
      fonte.buffer = bufferRuido;
      const f = ac.createBiquadFilter();
      f.type = tipoFiltro;
      f.Q.value = q;
      f.frequency.setValueAtTime(filtro, t);
      if (filtroFim) f.frequency.exponentialRampToValueAtTime(filtroFim, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      fonte.connect(f).connect(g).connect(saida || destinoPadrao);
      fonte.start(t, Math.random() * Math.max(0, 1.9 - dur));
      fonte.stop(t + dur + 0.05);
    }

    function bufferCorda(freq, brilho, sustentacao) {
      const chave = `${Math.round(freq * 10)}|${brilho}|${sustentacao}`;
      if (cacheCordas.has(chave)) return cacheCordas.get(chave);
      const sr = ac.sampleRate;
      const len = Math.floor(sr * 2.2);
      const buf = ac.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      const n = Math.max(2, Math.round(sr / freq));
      const linha = new Float32Array(n);
      let anterior = 0;
      for (let i = 0; i < n; i++) {
        anterior += brilho * (Math.random() * 2 - 1 - anterior);
        linha[i] = anterior;
      }
      let idx = 0;
      for (let i = 0; i < len; i++) {
        const a = linha[idx];
        const b = linha[(idx + 1) % n];
        linha[idx] = (a + b) * 0.5 * sustentacao;
        d[i] = a;
        idx = (idx + 1) % n;
      }
      cacheCordas.set(chave, buf);
      return buf;
    }

    function alaude(freq, { quando, atraso = 0, vol = 0.3, saida, dur = 2, brilho = 0.55 } = {}) {
      const t = quando ?? agora() + atraso;
      const fonte = ac.createBufferSource();
      fonte.buffer = bufferCorda(freq, brilho, freq < 150 ? 0.998 : 0.996);
      const corpo = ac.createBiquadFilter();
      corpo.type = 'peaking';
      corpo.frequency.value = 420;
      corpo.gain.value = 5;
      const g = ac.createGain();
      const fim = Math.min(t + dur * 0.7 + dur * 0.9, t + 2.15);
      g.gain.setValueAtTime(vol, t);
      g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.15);
      g.gain.setValueAtTime(vol * 0.002, fim - 0.02);
      g.gain.linearRampToValueAtTime(0, fim);
      fonte.connect(corpo).connect(g).connect(saida || destinoPadrao);
      fonte.start(t);
      fonte.stop(fim + 0.01);
    }

    function flauta(freq, { quando, atraso = 0, dur = 0.5, vol = 0.12, saida } = {}) {
      const t = quando ?? agora() + atraso;
      tom({ freq, quando: t, dur, vol, ataque: 0.06, saida, vibrato: 0.007 });
      tom({ freq: freq * 2, quando: t, dur: dur * 0.9, vol: vol * 0.18, ataque: 0.08, saida });
      tom({ freq: freq * 3, quando: t, dur: dur * 0.6, vol: vol * 0.06, ataque: 0.08, saida });
      ruido({ quando: t, dur: Math.min(0.25, dur), vol: vol * 0.35, filtro: freq * 2, q: 3, saida, ataque: 0.02 });
    }

    function viela(freqs, { quando, dur, vol = 0.05, saida }) {
      const t = quando;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 0.7;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.12);
      g.gain.setValueAtTime(vol, t + dur - 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      const trem = ac.createOscillator();
      const tremG = ac.createGain();
      const ganhoTrem = ac.createGain();
      trem.frequency.value = 4.3;
      tremG.gain.value = 0.05;
      trem.connect(tremG).connect(ganhoTrem.gain);
      trem.start(t);
      trem.stop(t + dur + 0.1);
      f.connect(g).connect(ganhoTrem).connect(saida || destinoPadrao);
      for (const freq of freqs) {
        for (const cents of [-4, 4]) {
          const o = ac.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = freq;
          o.detune.value = cents;
          o.connect(f);
          o.start(t);
          o.stop(t + dur + 0.1);
        }
      }
    }

    function tambor({ quando, atraso = 0, vol = 0.4, saida, grave = true }) {
      const t = quando ?? agora() + atraso;
      tom({ freq: grave ? 105 : 160, freqFim: grave ? 55 : 90, quando: t, dur: grave ? 0.35 : 0.18, vol, saida });
      ruido({ quando: t, dur: 0.06, vol: vol * 0.35, filtro: grave ? 400 : 900, tipoFiltro: 'lowpass', saida });
    }

    function pandeiro({ quando, vol = 0.1, saida }) {
      ruido({ quando, dur: 0.14, vol, filtro: 7500, tipoFiltro: 'highpass', saida });
      for (let i = 0; i < 3; i++) tom({ freq: variar(6200, 0.1), quando: quando + i * 0.012, dur: 0.08, vol: vol * 0.25, saida });
    }

    function sustentado({ freq, tipo = 'sine', quando, atraso = 0, dur = 1, vol = 0.1, ataque = 0.05, soltar = 0.2, filtro, vibrato, saida }) {
      const t = quando ?? agora() + atraso;
      const osc = ac.createOscillator();
      osc.type = tipo;
      osc.frequency.value = freq;
      if (vibrato) {
        const lfo = ac.createOscillator();
        const prof = ac.createGain();
        lfo.frequency.value = 5;
        prof.gain.value = freq * vibrato;
        lfo.connect(prof).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + soltar + 0.05);
      }
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + ataque);
      g.gain.setValueAtTime(vol, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + soltar);
      let no = osc;
      if (filtro) {
        const f = ac.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = filtro;
        no = osc.connect(f);
      }
      no.connect(g).connect(saida || destinoPadrao);
      osc.start(t);
      osc.stop(t + dur + soltar + 0.05);
    }

    return { tom, ruido, alaude, flauta, viela, tambor, pandeiro, sustentado };
  }

  const tom = (o) => I.tom(o);
  const ruido = (o) => I.ruido(o);
  const alaude = (f, o) => I.alaude(f, o);
  const flauta = (f, o) => I.flauta(f, o);
  const tambor = (o) => I.tambor(o);

  function sino(freq, { atraso = 0, vol = 0.2, dur = 2.5 } = {}) {
    [[1, 1], [2.76, 0.4], [5.4, 0.22], [8.93, 0.1], [0.5, 0.35]].forEach(([r, v]) =>
      tom({ freq: freq * r, atraso, dur: dur / Math.sqrt(r), vol: vol * v, ataque: 0.003 }));
  }

  function moeda(atraso = 0, vol = 0.16) {
    const f = variar(2400, 0.15);
    [[1, 1], [2.31, 0.5], [3.9, 0.3], [5.1, 0.15]].forEach(([r, v]) =>
      tom({ freq: f * r, atraso, dur: 0.35 / r + 0.05, vol: vol * v, ataque: 0.001 }));
    ruido({ atraso, dur: 0.02, vol: vol * 0.6, filtro: 9000, tipoFiltro: 'highpass' });
  }

  function trombeta(notas, passo, { atraso = 0, vol = 0.07 } = {}) {
    notas.forEach((n, i) => {
      const [freq, dur] = Array.isArray(n) ? n : [n, passo * 0.9];
      const q = atraso + i * passo;
      tom({ freq, tipo: 'sawtooth', atraso: q, dur, vol, ataque: 0.03, filtro: 2200 });
      tom({ freq, tipo: 'triangle', atraso: q, dur, vol: vol * 1.4, ataque: 0.02 });
    });
  }

  function multidao({ vogal = 'o', dur = 1.4, vol = 0.12, glide = 0.85, atraso = 0 }) {
    const formantes = { o: [450, 800], a: [750, 1150], u: [320, 700], e: [500, 1700] }[vogal];
    const t = ctx.currentTime + atraso;
    const saida = ctx.createGain();
    saida.gain.setValueAtTime(0.0001, t);
    saida.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    saida.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    saida.connect(busEfeitos);
    const filtros = formantes.map((fr) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = fr;
      f.Q.value = 5;
      f.connect(saida);
      return f;
    });
    for (let i = 0; i < 9; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const base = variar(i % 3 ? 150 : 230, 0.2);
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * glide, t + dur);
      const g = ctx.createGain();
      g.gain.value = 0.25;
      o.connect(g);
      filtros.forEach((f) => g.connect(f));
      o.start(t + Math.random() * 0.12);
      o.stop(t + dur + 0.1);
    }
  }

  function aplausos(dur = 2.6, intensidade = 26, atraso = 0) {
    for (let i = 0; i < intensidade * dur; i++) {
      const a = Math.random() * dur;
      ruido({ atraso: atraso + a, dur: 0.035, vol: 0.12 * (1 - a / dur) + 0.02, filtro: variar(2000, 0.4), q: 1.5 });
    }
  }

  const VOGAIS = {
    a: [730, 1090, 2440], e: [530, 1840, 2480], i: [300, 2200, 3000], o: [570, 840, 2410],
    u: [320, 870, 2240], m: [260, 1200, 2500], n: [280, 1600, 2600], h: [700, 1200, 2500],
  };

  const FALAS = {
    hm: [['m', 0.14, 1, 1.02, 0.5], ['e', 0.26, 1.08, 1.55, 1]],
    ha: [['h', 0.05, 1.35, 1.3, 0.3], ['a', 0.22, 1.3, 1.05, 1]],
    argh: [['a', 0.42, 1.15, 0.7, 1], ['h', 0.12, 0.7, 0.65, 0.3]],
    nao: [['n', 0.1, 1.3, 1.25, 0.6], ['a', 0.35, 1.25, 1.0, 1], ['o', 0.45, 1.0, 0.6, 0.9]],
    ai: [['a', 0.1, 1.4, 1.6, 1], ['i', 0.18, 1.6, 1.3, 0.8]],
    rarara: [['h', 0.04, 1.3, 1.3, 0.3], ['a', 0.13, 1.3, 1.2, 1], ['h', 0.05, 1.25, 1.25, 0.3], ['a', 0.13, 1.25, 1.15, 1], ['h', 0.05, 1.2, 1.2, 0.3], ['a', 0.22, 1.2, 0.95, 1]],
    nanana: [['n', 0.06, 1.2, 1.2, 0.6], ['a', 0.12, 1.25, 1.3, 1], ['n', 0.05, 1.1, 1.1, 0.6], ['a', 0.2, 1.1, 0.95, 1]],
    oh: [['o', 0.4, 1.0, 1.35, 1]],
    hehe: [['h', 0.04, 1.4, 1.4, 0.3], ['e', 0.1, 1.45, 1.35, 1], ['h', 0.05, 1.35, 1.35, 0.3], ['e', 0.16, 1.35, 1.15, 1]],
    hmpf: [['m', 0.2, 1.05, 0.88, 0.9], ['h', 0.12, 0.9, 0.9, 0.6]],
    grr: [['u', 0.08, 0.78, 0.8, 0.7], ['a', 0.38, 0.8, 0.68, 1]],
    ahn: [['h', 0.06, 1.5, 1.5, 0.5], ['a', 0.22, 1.45, 1.85, 1]],
    ufa: [['u', 0.16, 1.1, 1.0, 0.8], ['h', 0.1, 1.0, 1.0, 0.5], ['a', 0.28, 1.0, 0.82, 0.9]],
    haha: [['h', 0.05, 1.3, 1.3, 0.3], ['a', 0.14, 1.35, 1.25, 1], ['h', 0.06, 1.25, 1.25, 0.3], ['a', 0.24, 1.25, 1.0, 1]],
  };

  let ruidoVoz = null;
  function falar(fala, base = 130, atraso = 0) {
    const segmentos = FALAS[fala];
    if (!segmentos) return;
    let t = ctx.currentTime + atraso;
    const fonte = ctx.createOscillator();
    fonte.type = 'sawtooth';
    const sopro = ctx.createBufferSource();
    if (!ruidoVoz) {
      ruidoVoz = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const dn = ruidoVoz.getChannelData(0);
      for (let i = 0; i < dn.length; i++) dn[i] = Math.random() * 2 - 1;
    }
    sopro.buffer = ruidoVoz;
    const ganhoVoz = ctx.createGain();
    const ganhoSopro = ctx.createGain();
    const saida = ctx.createGain();
    saida.gain.value = J.volumeVozes ?? 0.35;
    saida.connect(busEfeitos);
    const filtros = [0, 1, 2].map((k) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = [9, 11, 12][k];
      const g = ctx.createGain();
      g.gain.value = [1, 0.6, 0.25][k];
      f.connect(g).connect(saida);
      return f;
    });
    fonte.connect(ganhoVoz);
    sopro.connect(ganhoSopro);
    filtros.forEach((f) => {
      ganhoVoz.connect(f);
      ganhoSopro.connect(f);
    });
    const escala = base > 170 ? 1.18 : 1;
    ganhoVoz.gain.setValueAtTime(0.0001, t);
    ganhoSopro.gain.setValueAtTime(0.0001, t);
    const inicio = t;
    VOGAIS[segmentos[0][0]].forEach((fr, k) => filtros[k].frequency.setValueAtTime(fr * escala, t));
    for (const [vogal, dur, p0, p1, vol] of segmentos) {
      const [f1, f2, f3] = VOGAIS[vogal];
      [f1, f2, f3].forEach((fr, k) => filtros[k].frequency.linearRampToValueAtTime(fr * escala, t + 0.04));
      fonte.frequency.setValueAtTime(base * p0, t);
      fonte.frequency.exponentialRampToValueAtTime(base * p1, t + dur);
      const aspirado = vogal === 'h';
      ganhoVoz.gain.linearRampToValueAtTime(aspirado ? 0.02 : 0.5 * vol, t + 0.03);
      ganhoSopro.gain.linearRampToValueAtTime(aspirado ? 0.5 : 0.04, t + 0.02);
      t += dur;
    }
    ganhoVoz.gain.linearRampToValueAtTime(0.0001, t + 0.06);
    ganhoSopro.gain.linearRampToValueAtTime(0.0001, t + 0.06);
    fonte.start(inicio);
    sopro.start(inicio);
    fonte.stop(t + 0.1);
    sopro.stop(t + 0.1);
  }

  function coracao(forca = 1) {
    [[0, 1], [0.24, 0.75]].forEach(([a, v]) => {
      const vol = v * forca;
      tom({ freq: 75, freqFim: 42, dur: 0.22, vol: 0.35 * vol, atraso: a });
      tom({ freq: 150, freqFim: 85, tipo: 'triangle', dur: 0.13, vol: 0.22 * vol, atraso: a, filtro: 600 });
      tom({ freq: 120, freqFim: 65, tipo: 'triangle', dur: 0.12, vol: 0.2 * vol, atraso: a });
      ruido({ dur: 0.035, vol: 0.15 * vol, filtro: 200, q: 2, atraso: a });
      ruido({ dur: 0.09, vol: 0.28 * vol, filtro: 260, tipoFiltro: 'lowpass', atraso: a, ataque: 0.008 });
    });
  }

  let fimDuck = 0;
  let nivelDuck = 1;
  let nivelTensao = 0;
  function abaixarMusica(ms = 1200, nivel = 0.4) {
    if (!duckMusica) return;
    const t = ctx.currentTime;
    const g = duckMusica.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
    }
    const fim = t + ms / 1000;
    if (fim < fimDuck && nivel >= nivelDuck) return;
    fimDuck = Math.max(fim, fimDuck);
    nivelDuck = Math.min(nivel, fim < fimDuck ? nivelDuck : 1);
    g.setTargetAtTime(nivel, t, 0.12);
    g.setTargetAtTime(1, fimDuck, 0.6);
  }

  const RECEITAS = {
    clique: () => {
      tom({ freq: 1400, tipo: 'triangle', dur: 0.03, vol: 0.05 });
      ruido({ dur: 0.02, vol: 0.05, filtro: 3000 });
    },
    hover: () => tom({ freq: variar(2600), dur: 0.025, vol: 0.02 }),
    mira: () => {
      ruido({ dur: 0.2, vol: 0.08, filtro: 5000, filtroFim: 9000, q: 3 });
      tom({ freq: 3200, dur: 0.25, vol: 0.02 });
    },
    tique: () => {
      ruido({ dur: 0.03, vol: 0.18, filtro: 2500, q: 4 });
      tom({ freq: 900, dur: 0.05, vol: 0.06 });
    },
    moedaGanho: () => { moeda(0); moeda(0.08); },
    moedaPerda: () => {
      moeda(0, 0.1);
      tom({ freq: 600, freqFim: 340, tipo: 'triangle', dur: 0.25, vol: 0.1, atraso: 0.05 });
    },
    moedaCai: () => moeda(0, 0.13),
    virar: () => {
      ruido({ dur: 0.12, vol: 0.28, filtro: 2400, filtroFim: 700, q: 0.8 });
      ruido({ dur: 0.03, vol: 0.2, filtro: 1200, atraso: 0.11 });
    },
    cartaCai: () => {
      ruido({ dur: 0.05, vol: 0.3, filtro: 1600 });
      tom({ freq: 160, freqFim: 90, dur: 0.07, vol: 0.18 });
    },
    distribuir: () => {
      for (let i = 0; i < 8; i++) {
        ruido({ dur: 0.08, vol: 0.2, filtro: 2800, filtroFim: 900, atraso: i * 0.08 });
        ruido({ dur: 0.02, vol: 0.15, filtro: 1200, atraso: i * 0.08 + 0.07 });
      }
    },
    embaralhar: () => {
      for (let i = 0; i < 18; i++) ruido({ dur: 0.03, vol: 0.14, filtro: variar(3500, 0.2), q: 2, atraso: 0.2 + i * 0.028 });
      ruido({ dur: 0.1, vol: 0.25, filtro: 1400, atraso: 0.75 });
      ruido({ dur: 0.05, vol: 0.2, filtro: 900, atraso: 0.95 });
    },
    escrever: () => {
      for (let i = 0; i < 5; i++) ruido({ dur: 0.05, vol: 0.05, filtro: variar(4500, 0.3), q: 6, atraso: i * 0.06 });
    },
    pergaminhoAbre: () => {
      ruido({ dur: 0.35, vol: 0.12, filtro: 1200, filtroFim: 3200, q: 0.8 });
      ruido({ dur: 0.05, vol: 0.12, filtro: 500, atraso: 0.33 });
    },
    cortina: () => {
      ruido({ dur: 1.3, vol: 0.18, filtro: 500, filtroFim: 1400, q: 0.5, ataque: 0.3 });
      trombeta([392, 523, 659, [784, 0.9]], 0.15, { atraso: 0.4, vol: 0.06 });
      tambor({ atraso: 0.4, vol: 0.35 });
      tambor({ atraso: 1.0, vol: 0.4 });
      aplausos(2.2, 22, 0.9);
    },
    vezOutro: () => tambor({ vol: 0.12, grave: false }),
    acao: () => trombeta([392, 523], 0.15),
    duvido: () => {
      abaixarMusica(900, 0.75);
      tambor({ vol: 0.6 });
      [110, 130.8, 155.6].forEach((freq) => tom({ freq, freqFim: freq * 0.94, tipo: 'sawtooth', dur: 0.8, vol: 0.05, filtro: 1200 }));
      multidao({ vogal: 'o', dur: 1.5, vol: 0.1, glide: 0.8, atraso: 0.35 });
    },
    bloqueio: () => {
      ruido({ dur: 0.08, vol: 0.3, filtro: 3500, tipoFiltro: 'highpass' });
      [[523, 0.12], [1318, 0.06], [2093, 0.04], [2960, 0.03]].forEach(([f, v]) => tom({ freq: f, dur: 0.9, vol: v, ataque: 0.002 }));
      tambor({ vol: 0.35, grave: false });
    },
    blefe: () => {
      abaixarMusica(1000, 0.7);
      tom({ freq: 392, freqFim: 370, tipo: 'sawtooth', dur: 0.28, vol: 0.06, filtro: 1500 });
      tom({ freq: 370, freqFim: 349, tipo: 'sawtooth', dur: 0.28, vol: 0.06, filtro: 1500, atraso: 0.3 });
      tom({ freq: 349, freqFim: 247, tipo: 'sawtooth', dur: 0.8, vol: 0.06, filtro: 1500, atraso: 0.6, vibrato: 0.02 });
      multidao({ vogal: 'a', dur: 1.2, vol: 0.08, glide: 1.25, atraso: 0.5 });
    },
    verdade: () => {
      [62, 66, 69, 74].forEach((m, i) => alaude(midi(m + 12), { atraso: i * 0.07, vol: 0.35 }));
      sino(1568, { atraso: 0.3, vol: 0.06, dur: 1.2 });
    },
    perdeu: () => {
      tambor({ vol: 0.6 });
      tom({ freq: 160, freqFim: 45, dur: 0.5, vol: 0.4 });
      ruido({ dur: 0.35, vol: 0.2, filtro: 380, tipoFiltro: 'lowpass' });
      ruido({ dur: 0.9, vol: 0.12, filtro: 2500, filtroFim: 600, q: 0.6, atraso: 0.1 });
    },
    troca: () => {
      ruido({ dur: 0.25, vol: 0.2, filtro: 400, filtroFim: 3000 });
      ruido({ dur: 0.25, vol: 0.2, filtro: 3000, filtroFim: 400, atraso: 0.25 });
      for (let i = 0; i < 6; i++) tom({ freq: variar(3000, 0.1), dur: 0.1, vol: 0.04, atraso: 0.1 + i * 0.06 });
    },
    absolvicao: () => {
      [64, 68, 71, 76].forEach((m) => tom({ freq: midi(m), dur: 2, vol: 0.06, ataque: 0.4, vibrato: 0.004 }));
      sino(659, { atraso: 0.1, vol: 0.12 });
    },
    suaVez: () => {
      sino(880, { vol: 0.14, dur: 2 });
      trombeta([523, 659, [784, 0.5]], 0.12, { atraso: 0.05, vol: 0.05 });
    },
    atencao: () => {
      alaude(midi(81), { vol: 0.25 });
      alaude(midi(86), { vol: 0.25, atraso: 0.1 });
    },
    vitoria: () => {
      abaixarMusica(5000, 0.15);
      trombeta([523, 523, 523, [659, 0.3], 523, [784, 1.4]], 0.16, { vol: 0.08 });
      [523, 659, 784].forEach((f) => tom({ freq: f / 2, tipo: 'triangle', atraso: 0.8, dur: 1.6, vol: 0.08 }));
      [0, 0.4, 0.8].forEach((a) => tambor({ vol: 0.4, atraso: a }));
      sino(1046, { atraso: 0.9, vol: 0.1 });
      aplausos(3, 30, 0.3);
      multidao({ vogal: 'e', dur: 2, vol: 0.06, glide: 1.1, atraso: 0.6 });
    },
    derrota: () => {
      abaixarMusica(3500, 0.2);
      [69, 67, 65, 64, 62].forEach((m, i) => flauta(midi(m), { atraso: i * 0.35, dur: i === 4 ? 1.4 : 0.38, vol: 0.12 }));
      tambor({ vol: 0.35, atraso: 1.4 });
    },
    fogos: () => {
      tom({ freq: 600, freqFim: 2400, dur: 0.4, vol: 0.03 });
      ruido({ dur: 0.5, vol: 0.3, filtro: 800, tipoFiltro: 'lowpass', atraso: 0.4 });
      for (let i = 0; i < 8; i++) ruido({ dur: 0.03, vol: 0.1, filtro: 5000, tipoFiltro: 'highpass', atraso: 0.5 + Math.random() * 0.6 });
    },
    acao_tributo: () => { moeda(0); alaude(midi(74), { vol: 0.18, atraso: 0.05 }); },
    acao_coleta: () => {
      for (let i = 0; i < 5; i++) moeda(i * 0.06, 0.1);
      ruido({ dur: 0.35, vol: 0.08, filtro: 6000, tipoFiltro: 'highpass' });
    },
    acao_traicao: () => {
      abaixarMusica(2500, 0.3);
      [0, 0.32, 0.56, 0.72].forEach((a, i) => tambor({ vol: 0.5 + i * 0.05, atraso: a }));
      tom({ freq: 116.5, tipo: 'sawtooth', dur: 1.4, vol: 0.05, atraso: 0.7, ataque: 0.3, filtro: 900 });
      multidao({ vogal: 'u', dur: 1.6, vol: 0.06, glide: 0.9, atraso: 0.6 });
    },
    acao_decreto: () => {
      trombeta([392, 392, 523, [659, 0.7]], 0.14, { vol: 0.075 });
      tambor({ vol: 0.3, atraso: 0.42 });
    },
    acao_investimento: () => {
      tom({ freq: 120, freqFim: 200, tipo: 'sawtooth', dur: 0.4, vol: 0.04, filtro: 800 });
      ruido({ dur: 0.35, vol: 0.12, filtro: 700, filtroFim: 1400, q: 3 });
      for (let i = 0; i < 4; i++) moeda(0.4 + i * 0.07, 0.09);
    },
    acao_duelo: () => {
      ruido({ dur: 0.5, vol: 0.22, filtro: 2500, filtroFim: 8000, q: 2 });
      tom({ freq: 2600, freqFim: 3400, dur: 0.5, vol: 0.035 });
      tom({ freq: 5200, dur: 0.6, vol: 0.02, atraso: 0.45 });
    },
    acao_espionar: () => {
      [0, 0.3, 0.6].forEach((a) => ruido({ dur: 0.08, vol: 0.2, filtro: 450, tipoFiltro: 'lowpass', atraso: a }));
      [62, 63, 62].forEach((m, i) => tom({ freq: midi(m - 12), dur: 0.5, vol: 0.06, atraso: 0.1 + i * 0.3, vibrato: 0.01, filtro: 700 }));
    },
    acao_troca: () => {
      for (let i = 0; i < 12; i++) tom({ freq: variar(i % 2 ? 2800 : 3400, 0.05), dur: 0.1, vol: 0.05, atraso: i * 0.045 });
      [74, 78, 81].forEach((m, i) => flauta(midi(m), { atraso: 0.1 + i * 0.1, dur: 0.12, vol: 0.08 }));
    },
    acao_absolvicao: () => {
      sino(330, { vol: 0.2, dur: 3 });
      sino(330, { vol: 0.12, dur: 3, atraso: 1.1 });
    },
    corte: () => {
      ruido({ dur: 0.18, vol: 0.35, filtro: 6000, filtroFim: 1500, tipoFiltro: 'highpass' });
      ruido({ dur: 0.18, vol: 0.3, filtro: 6000, filtroFim: 1500, tipoFiltro: 'highpass', atraso: 0.16 });
      tambor({ vol: 0.6, atraso: 0.2 });
      multidao({ vogal: 'a', dur: 1.2, vol: 0.08, glide: 0.75, atraso: 0.25 });
    },
    espadas: () => {
      [0, 0.26, 0.42].forEach((atraso, i) => {
        [[1, 0.07], [2.4, 0.04], [3.8, 0.03]].forEach(([r, v]) => tom({ freq: variar(1900) * r, atraso, dur: 0.6, vol: v * (i === 2 ? 1.3 : 1), ataque: 0.001 }));
        ruido({ dur: 0.08, vol: 0.25, filtro: 5000, tipoFiltro: 'highpass', atraso });
      });
    },
    pergaminho: () => {
      ruido({ dur: 0.5, vol: 0.14, filtro: 900, filtroFim: 2600, q: 0.7 });
      ruido({ dur: 0.08, vol: 0.2, filtro: 300, tipoFiltro: 'lowpass', atraso: 0.55 });
    },
    espiar: () => [62, 63, 62, 63].forEach((m, i) => alaude(midi(m), { atraso: i * 0.18, vol: 0.18, brilho: 0.3 })),
    banido: () => {
      abaixarMusica(3000, 0.2);
      sino(110, { vol: 0.35, dur: 4 });
      ruido({ dur: 0.6, vol: 0.25, filtro: 300, tipoFiltro: 'lowpass' });
      for (let i = 0; i < 6; i++) tom({ freq: variar(4200, 0.2), atraso: 0.2 + i * 0.07, dur: 0.15, vol: 0.03 });
      multidao({ vogal: 'o', dur: 1.8, vol: 0.09, glide: 0.75, atraso: 0.5 });
    },
    batida: () => coracao(1),
    batidaForte: () => coracao(1.5),
    bau: () => {
      tom({ freq: 170, freqFim: 240, tipo: 'sawtooth', dur: 0.35, vol: 0.03, filtro: 900, vibrato: 0.08 });
      ruido({ dur: 0.08, vol: 0.3, filtro: 250, tipoFiltro: 'lowpass', atraso: 0.35 });
      for (let i = 0; i < 3; i++) moeda(0.45 + i * 0.06, 0.08);
    },
    chama: () => {
      ruido({ dur: 0.9, vol: 0.1, filtro: 900, filtroFim: 300, tipoFiltro: 'lowpass', ataque: 0.15 });
      for (let i = 0; i < 12; i++) ruido({ dur: 0.01, vol: 0.04 + Math.random() * 0.08, filtro: variar(3000, 0.5), atraso: Math.random() * 0.8 });
    },
    banidoEu: () => {
      abaixarMusica(4500, 0.1);
      sino(55, { vol: 0.4, dur: 6 });
      tom({ freq: 110, freqFim: 82, tipo: 'sawtooth', dur: 2.5, vol: 0.04, ataque: 0.4, filtro: 500, atraso: 0.3 });
    },
    facada: () => {
      abaixarMusica(1800, 0.6);
      ruido({ dur: 0.3, vol: 0.18, filtro: 500, filtroFim: 3500, q: 1.2, atraso: 0.38, ataque: 0.2 });
      const golpe = 0.7;
      tom({ freq: 95, freqFim: 38, dur: 0.32, vol: 0.6, atraso: golpe });
      tom({ freq: 190, freqFim: 70, tipo: 'triangle', dur: 0.14, vol: 0.3, atraso: golpe });
      ruido({ dur: 0.12, vol: 0.45, filtro: 1100, tipoFiltro: 'lowpass', atraso: golpe });
      ruido({ dur: 0.32, vol: 0.3, filtro: 320, filtroFim: 1100, q: 7, atraso: golpe + 0.02, ataque: 0.01 });
      ruido({ dur: 0.22, vol: 0.2, filtro: 650, filtroFim: 280, q: 6, atraso: golpe + 0.2 });
      tom({ freq: 260, freqFim: 120, dur: 0.18, vol: 0.12, atraso: golpe + 0.05, vibrato: 0.08 });
      const puxar = 1.45;
      ruido({ dur: 0.38, vol: 0.12, filtro: 3200, filtroFim: 7000, tipoFiltro: 'highpass', atraso: puxar, ataque: 0.04 });
      tom({ freq: 2350, freqFim: 2600, tipo: 'sawtooth', dur: 0.3, vol: 0.025, atraso: puxar, filtro: 5000 });
      ruido({ dur: 0.25, vol: 0.2, filtro: 450, filtroFim: 1300, q: 6, atraso: puxar - 0.02 });
      [2.0, 2.45, 2.8, 3.3].forEach((a, i) => tom({ freq: 700 + i * 90, freqFim: 1500 + i * 120, dur: 0.06, vol: 0.06, atraso: a }));
      multidao({ vogal: 'a', dur: 1.2, vol: 0.08, glide: 1.2, atraso: golpe + 0.1 });
    },
    entrou: () => trombeta([392, [523, 0.5]], 0.16, { vol: 0.06 }),
    saiu: () => { alaude(midi(67), { vol: 0.2 }); alaude(midi(62), { vol: 0.2, atraso: 0.15 }); },
    configurar: () => alaude(midi(79 + Math.floor(Math.random() * 3) * 2), { vol: 0.15 }),
    gongo: () => {
      abaixarMusica(1500, 0.65);
      [[110, 0.2], [165.5, 0.12], [220.7, 0.08], [294, 0.05], [412, 0.03]].forEach(([f, v], i) => tom({ freq: f, dur: 3 - i * 0.4, vol: v, ataque: 0.01 }));
      ruido({ dur: 0.3, vol: 0.12, filtro: 600, tipoFiltro: 'lowpass' });
    },
    bloqueioMantido: () => {
      [55, 59, 62, 67].forEach((m, i) => alaude(midi(m + 12), { atraso: i * 0.05, vol: 0.28 }));
      sino(784, { atraso: 0.15, vol: 0.06, dur: 1.2 });
    },
    bloqueioCaiu: () => {
      for (let i = 0; i < 10; i++) tom({ freq: variar(3200, 0.35), dur: 0.2, vol: 0.05, atraso: i * 0.022, ataque: 0.001 });
      ruido({ dur: 0.4, vol: 0.28, filtro: 5000, filtroFim: 1500, tipoFiltro: 'highpass' });
      multidao({ vogal: 'o', dur: 1, vol: 0.07, glide: 1.15, atraso: 0.3 });
    },
  };

  const Musica = (() => {
    const faixas = {};
    const ganhos = {};
    const tocando = {};
    let audio = null;
    let preparando = null;

    const escolhida = () => localStorage.getItem('musicaEscolhida') || J.musicaEscolhida || 'classica';

    async function preparar() {
      if (preparando) return preparando;
      const id = escolhida();
      const ordem = [`amb-${cena}`, ...(cena === 'mesa' ? ['tensao', 'mesa', 'amb-menu', 'menu'] : ['menu', 'amb-mesa', 'tensao', 'mesa'])];
      const arquivo = (nome, pasta) => (nome.startsWith('amb-') ? `sons/ambiente-${nome.slice(4)}.wav` : `sons/musicas/${pasta}/${nome}.wav`);
      preparando = (async () => {
        let pasta = id;
        let r = await fetch(`sons/musicas/${pasta}/info.json`);
        if (!r.ok && pasta !== 'classica') {
          console.warn(`Música "${pasta}" não encontrada, usando a Clássica.`);
          pasta = 'classica';
          r = await fetch(`sons/musicas/${pasta}/info.json`);
        }
        if (!r.ok) throw new Error('Arquivos de música não encontrados. Rode: npm run musica');
        const info = await r.json();
        ganhos.inicioLoop = info.inicioLoop;
        Object.assign(ganhos, Object.fromEntries(Object.entries(info.ganhos).map(([k, v]) => [`musica-${k}`, v])));
        for (const nome of ordem) {
          try {
            const resp = await fetch(arquivo(nome, pasta));
            if (!resp.ok) continue;
            faixas[nome] = await ctx.decodeAudioData(await resp.arrayBuffer());
            atualizar();
          } catch (e) {
            console.warn('Faixa falhou:', nome, e.message);
          }
        }
      })();
      return preparando;
    }

    function trocarMusica() {
      for (const nome of Object.keys(tocando)) pararFaixa(nome);
      for (const k of Object.keys(faixas)) if (!k.startsWith('amb-')) delete faixas[k];
      preparando = null;
      if (ctx && musicaLigada) preparar().catch((e) => console.warn('Música falhou:', e));
    }

    function tocarFaixa(nome, volume) {
      if (!faixas[nome] || tocando[nome]) return;
      const fonte = ctx.createBufferSource();
      fonte.buffer = faixas[nome];
      fonte.loop = true;
      const ini = ganhos.inicioLoop?.[nome];
      if (ini) {
        fonte.loopStart = ini;
        fonte.loopEnd = fonte.buffer.duration;
      }
      const g = ctx.createGain();
      const t = ctx.currentTime + 0.05;
      g.gain.setValueAtTime(0.0001, t);
      const ganho = ganhos[nome.startsWith('amb-') ? `ambiente-${nome.slice(4)}` : `musica-${nome}`] ?? 1;
      g.gain.exponentialRampToValueAtTime(volume * ganho, t + 1.5);
      fonte.connect(g).connect(busMusica);
      fonte.start(t);
      tocando[nome] = { fonte, g };
      if (nome === 'mesa' && faixas.tensao && !tocando.tensao) {
        const ft = ctx.createBufferSource();
        ft.buffer = faixas.tensao;
        ft.loop = true;
        if (ini) {
          ft.loopStart = ganhos.inicioLoop?.tensao ?? ini;
          ft.loopEnd = ft.buffer.duration;
        }
        const gt = ctx.createGain();
        gt.gain.value = 0;
        ft.connect(gt).connect(busMusica);
        ft.start(t);
        tocando.tensao = { fonte: ft, g: gt, base: ganhos['musica-tensao'] ?? 1 };
        aplicarTensao();
      }
    }

    function aplicarTensao() {
      const f = tocando.tensao;
      if (!f) return;
      const alvo = [0, 0.45, 0.75, 1][nivelTensao] * f.base;
      f.g.gain.setTargetAtTime(alvo, ctx.currentTime, 0.6);
    }

    function pararFaixa(nome) {
      if (nome === 'mesa') pararFaixa('tensao');
      const f = tocando[nome];
      if (!f) return;
      const t = ctx.currentTime;
      f.g.gain.cancelScheduledValues(t);
      f.g.gain.setValueAtTime(Math.max(f.g.gain.value, 0.0002), t);
      f.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      f.fonte.stop(t + 1.3);
      delete tocando[nome];
    }

    function atualizar() {
      if (!ctx || !musicaLigada || J.musica) return;
      const outra = cena === 'menu' ? 'mesa' : 'menu';
      const musica = faixas[cena] ? cena : faixas[outra] ? outra : null;
      for (const nome of ['menu', 'mesa']) if (nome !== musica) pararFaixa(nome);
      pararFaixa(`amb-${outra}`);
      if (musica) tocarFaixa(musica, 1);
      tocarFaixa(`amb-${cena}`, 0.8);
    }

    return {
      ligar() {
        if (J.musica) {
          if (!audio) {
            audio = new Audio(J.musica);
            audio.loop = true;
          }
          audio.volume = J.volumeMusica ?? 0.3;
          audio.play().catch(() => {});
          return;
        }
        if (!ctx) return;
        preparar().catch((e) => console.warn('Música falhou:', e));
        atualizar();
      },
      desligar() {
        if (audio) audio.pause();
        Object.keys(tocando).forEach(pararFaixa);
      },
      atualizar,
      aplicarTensao,
      trocarMusica,
      escolhida,
      pronta: () => Object.keys(faixas),
    };
  })();

  function iniciar() {
    if (ctx) return ctx.state === 'suspended' ? ctx.resume() : null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: 'balanced' });
    const teto = ctx.createDynamicsCompressor();
    teto.threshold.value = -2;
    teto.knee.value = 0;
    teto.ratio.value = 20;
    teto.attack.value = 0.001;
    teto.release.value = 0.1;
    teto.connect(ctx.destination);
    abafar = ctx.createBiquadFilter();
    abafar.type = 'lowpass';
    abafar.frequency.value = 18000;
    const limitador = ctx.createDynamicsCompressor();
    limitador.threshold.value = -18;
    limitador.knee.value = 8;
    limitador.ratio.value = 3;
    limitador.attack.value = 0.01;
    limitador.release.value = 0.25;
    limitador.connect(teto);
    const reverb = ctx.createConvolver();
    reverb.buffer = respostaSalao(ctx, 2, 3);
    reverb.connect(limitador);
    busEfeitos = ctx.createGain();
    busEfeitos.gain.value = J.volumeSons ?? 0.6;
    busEfeitos.connect(limitador);
    const envio = ctx.createGain();
    envio.gain.value = 0.2;
    busEfeitos.connect(envio).connect(reverb);
    busMusica = ctx.createGain();
    busMusica.gain.value = J.volumeMusica ?? 0.3;
    duckMusica = ctx.createGain();
    busMusica.connect(duckMusica).connect(abafar).connect(limitador);
    I = criarInstrumentos(ctx, busEfeitos);
    if (musicaLigada) Musica.ligar();
  }

  function tocarArquivo(caminho) {
    const base = cacheArquivos[caminho] || (cacheArquivos[caminho] = new Audio(caminho));
    const audio = base.cloneNode();
    audio.volume = J.volumeSons ?? 0.6;
    audio.play().catch(() => {});
  }

  const ultimoToque = {};
  const INTERVALO_MINIMO = { moedaCai: 0.045, fogos: 0.15, hover: 0.04, mira: 0.05, escrever: 0.35, cartaCai: 0.05, embaralhar: 0.4, clique: 0.03 };

  function tensao(nivel) {
    if (nivel === nivelTensao || !ctx) {
      nivelTensao = nivel;
      return;
    }
    nivelTensao = nivel;
    Musica.aplicarTensao();
    if (abafar) abafar.frequency.setTargetAtTime(nivel >= 2 ? 1400 : 18000, ctx.currentTime, 0.4);
  }

  function tocar(nome) {
    if (!ligado) return;
    const arquivo = J.sons?.[nome];
    if (arquivo) return tocarArquivo(arquivo);
    if (!ctx || ctx.state !== 'running' || !RECEITAS[nome]) return;
    const agora = ctx.currentTime;
    const espera = INTERVALO_MINIMO[nome] ?? 0.03;
    if (agora - (ultimoToque[nome] ?? -1) < espera) return;
    ultimoToque[nome] = agora;
    try {
      RECEITAS[nome]();
    } catch (e) {
      console.warn('Som falhou:', nome, e);
    }
  }

  function voz(fala, perfil = {}) {
    if (!ligado || !ctx || ctx.state !== 'running' || J.vozes === false) return;
    try {
      falar(fala, perfil.tom ?? 130, perfil.atraso ?? 0);
    } catch (e) {
      console.warn('Voz falhou:', fala, e);
    }
  }

  function alternar() {
    ligado = !ligado;
    localStorage.setItem('som', ligado ? 'on' : 'off');
    if (ligado) {
      iniciar();
      tocar('clique');
    }
    return ligado;
  }

  function alternarMusica() {
    musicaLigada = !musicaLigada;
    localStorage.setItem('musica', musicaLigada ? 'on' : 'off');
    if (musicaLigada) {
      iniciar();
      Musica.ligar();
    } else {
      Musica.desligar();
    }
    return musicaLigada;
  }

  function definirCena(nova) {
    if (nova === cena) return;
    cena = nova;
    if (musicaLigada) Musica.atualizar();
  }

  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, iniciar));

  return {
    tocar, voz, tensao, alternar,
    escolherMusica: (id) => { localStorage.setItem('musicaEscolhida', id); Musica.trocarMusica(); },
    musicaEscolhida: () => Musica.escolhida(), alternarMusica, definirCena,
    ligado: () => ligado, musicaLigada: () => musicaLigada,
    receitas: () => Object.keys(RECEITAS), falas: () => Object.keys(FALAS), faixasProntas: () => Musica.pronta(),
  };
})();
