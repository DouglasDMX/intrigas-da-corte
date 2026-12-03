// Cenas de ação: o "cartaz" que anuncia cada jogada e as animações das habilidades.
// Usa as peças de efeitos.js (partículas, tremor, sangue...) e só monta coreografias em cima delas.
window.Cinema = (() => {
  const J = window.JOGO;
  const E = window.Efeitos;
  const camada = () => document.getElementById('efeitos');
  const ligado = () => J.efeitosEspeciais !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function criar(cls, estilo = {}, html = '') {
    const e = document.createElement('div');
    e.className = 'fx ' + cls;
    Object.assign(e.style, estilo);
    if (html) e.innerHTML = html;
    camada().append(e);
    return e;
  }
  // A suavização vai em cada trecho entre quadros, para os tempos (offset) baterem com os efeitos sincronizados.
  const suave = (quadros, easing) => quadros.map((q, i) => (i < quadros.length - 1 && !q.easing ? { ...q, easing } : q));
  const remover = (e, anim) => anim.finished.then(() => e.remove()).catch(() => e.remove());
  const depois = (ms, fn) => setTimeout(() => { try { fn(); } catch (e) { console.warn(e); } }, ms);
  const texto = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // Qual carta faz cada ação (pela descrição das cartas em config/jogo.js).
  const papelDaAcao = (acao) => Object.keys(J.cartas).find((k) => J.cartas[k].acao === J.acoes[acao]?.nome);

  // Cartaz de cinema que cruza a tela quando alguém declara uma ação.
  function cartaz({ acao, ator, alvo }) {
    if (!ligado() || !J.acoes[acao]) return;
    const traicao = acao === 'traicao';
    const papel = papelDaAcao(acao);
    const arte = papel ? J.cartas[papel].imagem : J.acoes[acao].icone;
    const titulo = traicao ? 'Traição!' : J.acoes[acao].nome;
    const quem = papel ? `${texto(ator)} invoca ${artigo(papel)} ${texto(J.cartas[papel].nome)}` : texto(ator);
    const sub = traicao ? `${texto(ator)} paga 7 moedas pela cabeça de ${texto(alvo)}` : alvo ? `${quem} contra ${texto(alvo)}` : quem;
    const c = criar(`cena cena-${acao}${traicao ? ' cena-traicao' : ''}`, {}, `
      <div class="cena-faixa"></div>
      <img class="cena-arte ${papel ? 'carta' : 'icone'}" src="${arte}" alt="">
      <div class="cena-texto"><b>${titulo}</b><span>${sub}</span></div>`);
    const dur = traicao ? 2100 : 1600;
    remover(c, c.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: dur }));
    c.querySelector('.cena-faixa').animate(
      suave([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.12 }, { transform: 'scaleY(1)', offset: 0.85 }, { transform: 'scaleY(0)' }], 'cubic-bezier(.3,.8,.3,1)'),
      { duration: dur },
    );
    c.querySelector('.cena-arte').animate(
      suave([
        { transform: 'translate(-60vw,-50%) rotate(-14deg) scale(.8)' },
        { transform: 'translate(0,-50%) rotate(-5deg) scale(1.08)', offset: 0.18 },
        { transform: 'translate(10px,-50%) rotate(-4deg) scale(1)', offset: 0.8 },
        { transform: 'translate(40vw,-50%) rotate(8deg) scale(.9)' },
      ], 'cubic-bezier(.2,.9,.3,1)'),
      { duration: dur },
    );
    c.querySelector('.cena-texto').animate(
      suave([
        { transform: 'translate(40vw,-50%)', opacity: 0, letterSpacing: '.5em' },
        { transform: 'translate(0,-50%)', opacity: 1, letterSpacing: '.06em', offset: 0.2 },
        { transform: 'translate(-12px,-50%)', opacity: 1, offset: 0.82 },
        { transform: 'translate(-40vw,-50%)', opacity: 0 },
      ], 'cubic-bezier(.2,.9,.3,1)'),
      { duration: dur },
    );
    if (traicao) {
      vinheta('rgba(90,0,0,.75)', 2300);
      depois(250, () => E.tremerTela(5));
    }
  }
  const artigo = (papel) => (['rainha'].includes(papel) ? 'a' : 'o');


  // ---------- Cenas de declaração: cada ação tem a sua ----------
  const anima = (e, quadros, easing, opcoes) => e.animate(suave(quadros, easing), opcoes);
  const cartaMini = (papel) => (papel ? `<img class="mini-carta" src="${J.cartas[papel].imagem}" alt="">` : '');
  const fade = (e, dur, ini = 0.1, fim = 0.85) => remover(e, e.animate([{ opacity: 0 }, { opacity: 1, offset: ini }, { opacity: 1, offset: fim }, { opacity: 0 }], { duration: dur }));

  function cena(dados) {
    if (!ligado() || !J.acoes[dados.acao]) return;
    const fn = { traicao: cenaTraicao, duelo: cenaVersus, decreto: cenaEstandarte, espionar: cenaFechadura, troca: cenaCartas, investimento: cenaMoeda, absolvicao: cenaVitral }[dados.acao];
    return (fn || cartaz)(dados);
  }

  // Traição: uma sombra encapuzada corre de quem paga até o alvo; o nome do golpe pinga sangue.
  const SVG_SOMBRA = `<svg viewBox="0 0 100 140" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 4 C30 4 22 22 22 40 C22 52 26 60 30 64 L14 132 C30 138 70 138 86 132 L70 64 C74 60 78 52 78 40 C78 22 70 4 50 4 Z" fill="#0b0204"/>
    <path d="M36 44 Q50 54 64 44 Q60 60 50 62 Q40 60 36 44 Z" fill="#000"/>
    <circle cx="43" cy="48" r="2.6" fill="#ff3b30"/><circle cx="57" cy="48" r="2.6" fill="#ff3b30"/>
    <path d="M78 80 L98 60 L94 58 L74 76 Z" fill="#cfd6de"/></svg>`;
  function cenaTraicao({ ator, alvo, atorId, alvoId }) {
    vinheta('rgba(70,0,0,.8)', 3600);
    const a = E.centro(atorId);
    const b = E.centro(alvoId);
    const sombra = criar('sombra', { left: `${a.x}px`, top: `${a.y}px` }, SVG_SOMBRA);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    remover(sombra, anima(sombra, [
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0, filter: 'blur(6px)' },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, filter: 'blur(0)', offset: 0.2 },
      { transform: `translate(calc(-50% + ${dx * 0.85}px), calc(-50% + ${dy * 0.85}px)) scale(1.1) skewX(${dx > 0 ? -12 : 12}deg)`, opacity: 1, filter: 'blur(2px)', offset: 0.45 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.15)`, opacity: 1, filter: 'blur(0)', offset: 0.6 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy - 30}px)) scale(1.4)`, opacity: 0, filter: 'blur(10px)' },
    ], 'cubic-bezier(.5,0,.3,1)', { duration: 1500 }));
    for (let i = 0; i < 6; i++) {
      depois(250 + i * 70, () => {
        const t = i / 6;
        E.particulas(a.x + dx * t * 0.9, a.y + dy * t * 0.9, { qtd: 5, cores: ['#1a0508', '#2b0a10', '#3d1016'], distancia: 30, tamanho: 16, duracao: 700 });
      });
    }
    depois(1500 * 0.6, () => { E.tremerTela(6); E.flash('rgba(120,0,0,.35)', 260); });
    const t = criar('titulo-sangue', { left: `${innerWidth / 2}px`, top: `${innerHeight * 0.5}px` },
      `<b>Traição</b><span>${texto(ator)} paga 7 moedas pela cabeça de ${texto(alvo)}</span>`);
    fade(t, 3400, 0.08, 0.88);
    anima(t.querySelector('b'), [
      { transform: 'scale(2.4)', letterSpacing: '.6em', opacity: 0 },
      { transform: 'scale(1)', letterSpacing: '.12em', opacity: 1, offset: 0.12 },
      { transform: 'scale(1.04)', offset: 0.85 },
      { transform: 'scale(1.1)' },
    ], 'cubic-bezier(.2,.9,.3,1)', { duration: 3400 });
    for (let i = 0; i < 7; i++) {
      const g = criar('pingo', { left: `${innerWidth / 2 + (i - 3) * 36 + (Math.random() - 0.5) * 18}px`, top: `${innerHeight * 0.5 + 6}px` });
      remover(g, anima(g, [
        { height: '0px', opacity: 1 },
        { height: `${30 + Math.random() * 60}px`, opacity: 1, offset: 0.7 },
        { height: `${40 + Math.random() * 60}px`, opacity: 0 },
      ], 'cubic-bezier(.5,0,.8,.6)', { duration: 1900, delay: 300 + i * 90, fill: 'backwards' }));
    }
  }

  // Duelo: tela de "versus", um nome entra de cada lado e o VS bate no meio.
  function cenaVersus({ ator, alvo }) {
    const v = criar('versus', {}, `
      <div class="vs-lado esq">${cartaMini('cavaleiro')}<b>${texto(ator)}</b><span>desafia</span></div>
      <div class="vs-meio">VS</div>
      <div class="vs-lado dir"><b>${texto(alvo)}</b><span>para um duelo</span></div>`);
    fade(v, 2000, 0.06, 0.86);
    anima(v.querySelector('.esq'), [{ transform: 'translateX(-110%) skewX(-12deg)' }, { transform: 'translateX(0) skewX(-12deg)', offset: 0.18 }, { transform: 'translateX(14px) skewX(-12deg)', offset: 0.85 }, { transform: 'translateX(-110%) skewX(-12deg)' }], 'cubic-bezier(.2,.9,.3,1)', { duration: 2000 });
    anima(v.querySelector('.dir'), [{ transform: 'translateX(110%) skewX(-12deg)' }, { transform: 'translateX(0) skewX(-12deg)', offset: 0.18 }, { transform: 'translateX(-14px) skewX(-12deg)', offset: 0.85 }, { transform: 'translateX(110%) skewX(-12deg)' }], 'cubic-bezier(.2,.9,.3,1)', { duration: 2000 });
    anima(v.querySelector('.vs-meio'), [
      { transform: 'translate(-50%,-50%) scale(4) rotate(-20deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(4) rotate(-20deg)', opacity: 0, offset: 0.16 },
      { transform: 'translate(-50%,-50%) scale(.9) rotate(-6deg)', opacity: 1, offset: 0.24 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)', opacity: 1, offset: 0.85 },
      { transform: 'translate(-50%,-50%) scale(1.6) rotate(-6deg)', opacity: 0 },
    ], 'cubic-bezier(.6,0,.9,.5)', { duration: 2000 });
    depois(2000 * 0.24, () => {
      E.tremerTela(8);
      E.flash('rgba(255,255,255,.3)', 200);
      E.particulas(innerWidth / 2, innerHeight / 2, { qtd: 30, cores: ['#fff', '#ffe28a', '#ff9f43'], distancia: 160, tamanho: 5, duracao: 600 });
    });
  }

  // Decreto: o estandarte real desce do alto, com a coroa bordada.
  function cenaEstandarte({ ator }) {
    const e = criar('estandarte', { left: `${innerWidth / 2}px` }, `
      <div class="estandarte-pano"><span class="estandarte-coroa">♛</span><b>Decreto Real</b><i>${texto(ator)} fala em nome da Rainha</i></div>`);
    remover(e, anima(e, [
      { transform: 'translate(-50%,-110%)' },
      { transform: 'translate(-50%,0)', offset: 0.22 },
      { transform: 'translate(-50%,-8px)', offset: 0.3 },
      { transform: 'translate(-50%,0)', offset: 0.85 },
      { transform: 'translate(-50%,-110%)' },
    ], 'cubic-bezier(.3,1.3,.5,1)', { duration: 2300 }));
    anima(e.querySelector('.estandarte-pano'), [{ transform: 'rotate(0)' }, { transform: 'rotate(1.5deg)', offset: 0.35 }, { transform: 'rotate(-1deg)', offset: 0.55 }, { transform: 'rotate(.5deg)', offset: 0.75 }, { transform: 'rotate(0)' }], 'ease-in-out', { duration: 2300 });
    depois(2300 * 0.25, () => {
      for (const lado of [-1, 1]) E.particulas(innerWidth / 2 + lado * 120, 120, { qtd: 14, cores: ['#f1d27a', '#d4af37', '#fff3c4', '#9b1b2a'], distancia: 120, tamanho: 6, duracao: 900 });
    });
  }

  // Espionar: o alvo é visto pelo buraco da fechadura.
  function cenaFechadura({ ator, alvo, alvoId }) {
    const c = E.centro(alvoId);
    const r = Math.max(60, Math.max(c.w, c.h) * 0.45);
    const f = criar('fechadura', {}, `<svg width="100%" height="100%"><defs><mask id="buraco">
        <rect width="100%" height="100%" fill="#fff"/>
        <circle cx="${c.x}" cy="${c.y - r * 0.35}" r="${r * 0.75}" fill="#000"/>
        <path d="M ${c.x - r * 0.45} ${c.y} L ${c.x + r * 0.45} ${c.y} L ${c.x + r * 0.8} ${c.y + r * 1.4} L ${c.x - r * 0.8} ${c.y + r * 1.4} Z" fill="#000"/>
      </mask></defs><rect width="100%" height="100%" fill="rgba(4,2,12,.88)" mask="url(#buraco)"/></svg>
      <div class="fechadura-texto" style="left:${c.x}px;top:${Math.min(innerHeight - 40, c.y + r * 1.7)}px"><b>Espionando…</b><span>${texto(ator)} espia ${texto(alvo)}</span></div>`);
    fade(f, 2000, 0.15, 0.8);
    anima(f.querySelector('svg'), [{ transform: 'scale(3)', transformOrigin: `${c.x}px ${c.y}px` }, { transform: 'scale(1)', transformOrigin: `${c.x}px ${c.y}px`, offset: 0.25 }, { transform: 'scale(1)', transformOrigin: `${c.x}px ${c.y}px` }], 'cubic-bezier(.2,.9,.3,1)', { duration: 2000 });
  }

  // Troca do Bobo: três cartas viradas embaralham no centro como no jogo do copo.
  function cenaCartas({ ator, alvo }) {
    const x = innerWidth / 2;
    const y = innerHeight * 0.45;
    const caixa = criar('bobo-mesa', { left: `${x}px`, top: `${y}px` }, `<b>Troca do Bobo</b><span>${texto(ator)} ⇄ ${texto(alvo)}</span>`);
    fade(caixa, 2100, 0.1, 0.85);
    const pos = [-90, 0, 90];
    const ordem = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1], [1, 2, 0]];
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('img');
      c.src = i === 1 ? J.cartas.bobo.imagem : J.verso;
      c.alt = '';
      c.className = 'fx bobo-carta';
      Object.assign(c.style, { left: `${x}px`, top: `${y - 20}px` });
      camada().append(c);
      const quadros = ordem.map((o, k) => ({ transform: `translate(calc(-50% + ${pos[o.indexOf(i)]}px), -50%) rotate(${(o.indexOf(i) - 1) * 6}deg) translateY(${k % 2 ? -18 : 0}px)`, offset: 0.12 + k * 0.15 }));
      remover(c, anima(c, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, ...quadros.map((q) => ({ ...q, opacity: 1 })), { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }], 'ease-in-out', { duration: 2100 }));
    }
    depois(250, () => E.particulas(x, y, { qtd: 18, cores: ['#d6453f', '#f1c40f', '#2e86de', '#27ae60', '#8e44ad'], distancia: 140, tamanho: 9, duracao: 900 }));
  }

  // Investimento: uma moeda gigante gira e mostra o lucro.
  function cenaMoeda({ ator, atorId }) {
    const c = E.centro(atorId);
    const m = criar('moeda-gigante', { left: `${innerWidth / 2}px`, top: `${innerHeight * 0.45}px` }, `
      <img src="${J.iconeMoeda}" alt=""><div class="moeda-texto"><b>Investimento</b><span>${texto(ator)}: +1 agora, +3 no próximo turno</span></div>`);
    fade(m, 2000, 0.1, 0.8);
    anima(m.querySelector('img'), [
      { transform: 'rotateY(0) scale(.2)' },
      { transform: 'rotateY(720deg) scale(1.15)', offset: 0.35 },
      { transform: 'rotateY(1080deg) scale(1)', offset: 0.8 },
      { transform: `rotateY(1440deg) scale(.3) translate(${(c.x - innerWidth / 2) * 1.5}px, ${(c.y - innerHeight * 0.45) * 1.5}px)` },
    ], 'cubic-bezier(.2,.8,.3,1)', { duration: 2000 });
    depois(700, () => E.particulas(innerWidth / 2, innerHeight * 0.45, { qtd: 22, distancia: 130, tamanho: 6 }));
  }

  // Absolvição: um vitral de catedral acende atrás de quem pede perdão.
  function cenaVitral({ ator, atorId }) {
    const c = E.centro(atorId);
    const v = criar('vitral', { left: `${c.x}px`, top: `${c.y}px` });
    fade(v, 2400, 0.2, 0.8);
    anima(v, [{ transform: 'translate(-50%,-50%) scale(.3) rotate(0)' }, { transform: 'translate(-50%,-50%) scale(1) rotate(40deg)', offset: 0.3 }, { transform: 'translate(-50%,-50%) scale(1.1) rotate(120deg)' }], 'ease-out', { duration: 2400 });
    const t = criar('titulo-luz', { left: `${innerWidth / 2}px`, top: `${innerHeight * 0.42}px` }, `<b>Absolvição</b><span>${texto(ator)} pede perdão ao Bispo</span>`);
    fade(t, 2200, 0.15, 0.8);
  }

  // ---------- Eventos da Corte: a carta do destino vira no centro ----------
  const ICONES_EVENTO = { generosidade: '🤲', impostos: '📜', banquete: '🍗', ladroes: '🗡️', tesouro: '💰', peste: '☠️' };
  function evento({ evento: id, nome, texto: desc }) {
    if (!ligado()) return;
    const x = innerWidth / 2;
    const y = innerHeight * 0.45;
    const f = criar('destino-fundo');
    fade(f, 3400, 0.08, 0.88);
    const carta = criar('destino', { left: `${x}px`, top: `${y}px` }, `
      <div class="destino-verso"><span>Evento da Corte</span></div>
      <div class="destino-frente"><i>${ICONES_EVENTO[id] || '✦'}</i><b>${texto(nome)}</b><span>${texto(desc)}</span></div>`);
    remover(carta, anima(carta, [
      { transform: 'translate(-50%,-50%) translateY(-60vh) rotate(-30deg) rotateY(0)' },
      { transform: 'translate(-50%,-50%) rotate(-4deg) rotateY(0)', offset: 0.18 },
      { transform: 'translate(-50%,-50%) rotate(-4deg) rotateY(0) scale(1.05)', offset: 0.28 },
      { transform: 'translate(-50%,-50%) rotate(0) rotateY(180deg) scale(1.1)', offset: 0.42 },
      { transform: 'translate(-50%,-50%) rotate(0) rotateY(180deg) scale(1)', offset: 0.88 },
      { transform: 'translate(-50%,-50%) rotate(0) rotateY(180deg) scale(0)' },
    ], 'cubic-bezier(.3,.9,.3,1)', { duration: 3400 }));
    depois(3400 * 0.42, () => {
      E.flash('rgba(255,240,200,.25)', 300);
      E.particulas(x, y, { qtd: 26, distancia: 170, tamanho: 6, duracao: 900 });
    });
  }


  // Ameaça: alguém juntou 7 moedas e já pode pagar uma Traição.
  const CENAS_GRANDES = '.estandarte, .versus, .titulo-sangue, .fechadura, .bobo-mesa, .moeda-gigante, .titulo-luz, .destino, .decreto, .cena';
  // Espera a tela ficar livre de outra cena grande (até 5 s) antes de rodar a próxima.
  function quandoLivre(fn, limite = Date.now() + 5000) {
    if (!camada().querySelector(CENAS_GRANDES) || Date.now() > limite) return fn();
    setTimeout(() => quandoLivre(fn, limite), 250);
  }

  function ameaca(id, nome, souEu, aoMostrar) {
    if (!ligado()) return aoMostrar?.();
    return quandoLivre(() => { ameacaJa(id, nome, souEu); aoMostrar?.(); });
  }
  function ameacaJa(id, nome, souEu) {
    const c = E.centro(id);
    holofote(id, 2600, 'rgba(30,0,4,.6)');
    const brilho = criar('ameaca-aura', { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w + 30}px`, height: `${c.h + 30}px` });
    remover(brilho, brilho.animate(
      [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.9)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.04)', offset: 0.2 }, { opacity: 0.6, transform: 'translate(-50%,-50%) scale(1)', offset: 0.4 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.04)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }],
      { duration: 2600 },
    ));
    const adaga = criar('ameaca-adaga', { left: `${c.x}px`, top: `${c.y - c.h / 2}px` });
    adaga.textContent = '🗡️';
    remover(adaga, anima(adaga, [
      { transform: 'translate(-50%,-150%) rotate(-40deg) scale(.3)', opacity: 0 },
      { transform: 'translate(-50%,-110%) rotate(-10deg) scale(1.2)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-115%) rotate(-14deg) scale(1)', opacity: 1, offset: 0.85 },
      { transform: 'translate(-50%,-160%) rotate(-14deg) scale(.8)', opacity: 0 },
    ], 'cubic-bezier(.2,.9,.3,1)', { duration: 2600 }));
    for (let i = 0; i < 7; i++) {
      const m = document.createElement('img');
      m.src = J.iconeMoeda;
      m.alt = '';
      m.className = 'fx moeda-voando';
      const ang = (Math.PI * 2 * i) / 7;
      const r = Math.max(70, c.w * 0.7);
      Object.assign(m.style, { left: `${c.x}px`, top: `${c.y}px` });
      camada().append(m);
      remover(m, m.animate([
        { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * r}px), calc(-50% + ${Math.sin(ang) * r}px)) scale(1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${Math.cos(ang + 1.2) * r}px), calc(-50% + ${Math.sin(ang + 1.2) * r}px)) scale(1)`, opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
      ], { duration: 2400, delay: i * 60, fill: 'backwards' }));
    }
    const t = criar('ameaca-texto', { left: `${innerWidth / 2}px`, top: `${innerHeight * 0.5}px` },
      souEu ? '<b>7 moedas!</b><span>Você já pode pagar uma Traição</span>'
        : `<b>Perigo na corte</b><span>${texto(nome)} juntou 7 moedas e já pode trair alguém</span>`);
    fade(t, 2800, 0.1, 0.85);
    anima(t, [{ transform: 'translate(-50%,-50%) scale(1.6)' }, { transform: 'translate(-50%,-50%) scale(1)', offset: 0.15 }, { transform: 'translate(-50%,-50%) scale(1)' }], 'cubic-bezier(.2,.9,.3,1)', { duration: 2800 });
  }

  // ---------- Reações rápidas: balão com emoji sobre o jogador ----------
  function reacao(id, emoji) {
    const c = E.centro(id);
    const b = criar('reacao-balao', { left: `${c.x + (Math.random() - 0.5) * 30}px`, top: `${c.y - c.h * 0.3}px` });
    b.textContent = emoji;
    remover(b, b.animate([
      { transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 },
      { transform: 'translate(-50%,-90%) scale(1.25)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-110%) scale(1)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%,-190%) scale(.9)', opacity: 0 },
    ], { duration: 2000, easing: 'ease-out' }));
  }

  // Escurece as bordas da tela.
  function vinheta(cor, duracao = 1600) {
    if (!ligado()) return;
    const v = criar('vinheta', { background: `radial-gradient(ellipse at center, transparent 35%, ${cor} 100%)` });
    remover(v, v.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: duracao }));
  }

  // Holofote: escurece tudo menos um círculo em volta do jogador.
  function holofote(id, duracao = 1700, cor = 'rgba(5,8,20,.72)') {
    if (!ligado()) return;
    const c = E.centro(id);
    const raio = Math.max(80, Math.max(c.w, c.h) * 0.75);
    const h = criar('holofote', { background: `radial-gradient(circle at ${c.x}px ${c.y}px, transparent ${raio}px, ${cor} ${raio + 60}px)` });
    remover(h, h.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: duracao }));
  }

  // Três cortes de lâmina riscando o alvo.
  function cortes(id) {
    if (!ligado()) return;
    const c = E.centro(id);
    const tam = Math.max(140, c.w * 1.3);
    [-28, 18, -8].forEach((ang, i) => {
      const r = criar('corte', { left: `${c.x}px`, top: `${c.y + (i - 1) * 16}px`, width: `${tam}px` });
      remover(r, r.animate(
        suave([
          { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(0)`, opacity: 1, transformOrigin: i % 2 ? '100% 50%' : '0 50%' },
          { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1)`, opacity: 1, offset: 0.25 },
          { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1)`, opacity: 0.9, offset: 0.7 },
          { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1.05)`, opacity: 0 },
        ], 'cubic-bezier(.2,.9,.3,1)'),
        { duration: 900, delay: i * 110, fill: 'backwards' },
      ));
      depois(i * 110 + 120, () => E.respingos(c.x, c.y + (i - 1) * 16, { qtd: 8, forca: 0.6 }));
    });
  }

  // Traição: holofote vermelho, adaga e três cortes.
  function traicao(alvoId) {
    if (!ligado()) return E.adaga(alvoId);
    holofote(alvoId, 2600, 'rgba(40,0,0,.7)');
    E.adaga(alvoId);
    depois(720, () => cortes(alvoId));
  }

  const SVG_ESPADA = `<svg viewBox="0 0 30 200" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="lam" x1="0" x2="1"><stop offset="0" stop-color="#9aa6b2"/><stop offset=".5" stop-color="#f4f8ff"/><stop offset="1" stop-color="#7d8894"/></linearGradient></defs>
    <path d="M15 0 L21 18 L21 140 L9 140 L9 18 Z" fill="url(#lam)" stroke="#3b4148" stroke-width="1"/>
    <line x1="15" y1="14" x2="15" y2="138" stroke="#c9d2dc" stroke-width="1"/>
    <rect x="0" y="140" width="30" height="8" rx="3" fill="#c9a23a" stroke="#5c4410"/>
    <rect x="11" y="148" width="8" height="38" rx="2" fill="#5a2d14"/>
    <circle cx="15" cy="191" r="7" fill="#c9a23a" stroke="#5c4410"/></svg>`;

  // Duelo: duas espadas cruzam sobre o alvo e soltam faíscas.
  function duelo(atorId, alvoId) {
    if (!ligado()) return E.espadas(alvoId);
    const c = E.centro(alvoId);
    holofote(alvoId, 1500, 'rgba(10,10,25,.55)');
    [-1, 1].forEach((lado) => {
      const e = criar('espada', { left: `${c.x}px`, top: `${c.y}px` }, SVG_ESPADA);
      remover(e, e.animate(
        suave([
          { transform: `translate(-50%,-50%) translate(${lado * 260}px,-120px) rotate(${lado * 80}deg)`, opacity: 0 },
          { transform: `translate(-50%,-50%) translate(${lado * 70}px,-60px) rotate(${lado * 60}deg)`, opacity: 1, offset: 0.25 },
          { transform: `translate(-50%,-50%) translate(${lado * 14}px,0) rotate(${lado * 35}deg)`, opacity: 1, offset: 0.38, easing: 'ease-out' },
          { transform: `translate(-50%,-50%) translate(${lado * 22}px,4px) rotate(${lado * 40}deg)`, opacity: 1, offset: 0.48 },
          { transform: `translate(-50%,-50%) translate(${lado * 16}px,0) rotate(${lado * 36}deg)`, opacity: 1, offset: 0.8 },
          { transform: `translate(-50%,-50%) translate(${lado * 120}px,40px) rotate(${lado * 70}deg)`, opacity: 0 },
        ], 'cubic-bezier(.5,0,.3,1)'),
        { duration: 1500 },
      ));
    });
    depois(1500 * 0.38, () => {
      E.hitstop(80);
      E.flash('rgba(230,240,255,.35)', 220);
      E.tremerTela(7);
      E.particulas(c.x, c.y - 20, { qtd: 26, cores: ['#ffffff', '#ffe28a', '#ffb347'], distancia: 110, tamanho: 4, duracao: 500 });
    });
    depois(1500 * 0.48, () => E.particulas(c.x, c.y - 20, { qtd: 12, cores: ['#fff', '#ffe28a'], distancia: 70, tamanho: 3, duracao: 400 }));
  }

  // Decreto Real: pergaminho se desenrola, o selo de cera desce e a corte treme.
  function decreto(atorId) {
    if (!ligado()) return E.pergaminho();
    const x = innerWidth / 2;
    const y = innerHeight * 0.42;
    const p = criar('decreto', { left: `${x}px`, top: `${y}px` }, `
      <div class="decreto-papel"><b>Por ordem da Coroa</b><i></i><i></i><i></i><i class="curta"></i></div>
      <div class="decreto-selo">♛</div>`);
    remover(p, p.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.7)' }], { duration: 2100 }));
    p.querySelector('.decreto-papel').animate(
      suave([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)', offset: 0.3 }, { clipPath: 'inset(0 0 0 0)' }], 'cubic-bezier(.3,.8,.3,1)'),
      { duration: 2100 },
    );
    p.querySelector('.decreto-selo').animate(
      suave([
        { transform: 'translate(-50%,-50%) scale(3) rotate(-30deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(3) rotate(-30deg)', opacity: 0, offset: 0.35 },
        { transform: 'translate(-50%,-50%) scale(.9) rotate(-8deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(-8deg)', opacity: 1 },
      ], 'cubic-bezier(.6,0,.9,.5)'),
      { duration: 2100, fill: 'forwards' },
    );
    depois(2100 * 0.45, () => {
      E.tremerTela(9);
      E.particulas(x, y + 50, { qtd: 18, cores: ['#9b1b2a', '#c0392b', '#f1d27a'], distancia: 80, tamanho: 6 });
      E.particulas(E.centro(atorId).x, E.centro(atorId).y, { qtd: 12, distancia: 60 });
    });
  }

  // Investimento: chafariz de moedas saindo do baú.
  function investimento(atorId) {
    if (!ligado()) return;
    E.bau(atorId);
    const c = E.centro(atorId);
    for (let i = 0; i < 12; i++) {
      const m = document.createElement('img');
      m.src = J.iconeMoeda;
      m.alt = '';
      m.className = 'fx moeda-voando';
      Object.assign(m.style, { left: `${c.x}px`, top: `${c.y - 20}px`, width: '22px' });
      camada().append(m);
      const dx = (Math.random() - 0.5) * 160;
      const alto = 90 + Math.random() * 90;
      remover(m, m.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
          { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% - ${alto}px)) scale(1) rotate(${dx * 2}deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + 30px)) scale(.8) rotate(${dx * 4}deg)`, opacity: 0 },
        ],
        { duration: 1100, delay: 250 + i * 45, easing: 'cubic-bezier(.2,.7,.5,1)', fill: 'backwards' },
      ));
    }
    depois(400, () => E.particulas(c.x, c.y - 30, { qtd: 16, distancia: 90, tamanho: 5 }));
  }

  // Espionar: a sala escurece, o holofote acha o alvo e a luneta passa.
  function espionar(alvoId) {
    if (!ligado()) return;
    holofote(alvoId, 1800);
    E.olho(alvoId);
  }

  // Troca do Bobo: cartas trocam de lugar com losangos coloridos de bufão.
  function troca(atorId, alvoId) {
    if (!ligado()) return;
    E.trocaCartas(atorId, alvoId);
    const cores = ['#d6453f', '#f1c40f', '#2e86de', '#27ae60', '#8e44ad'];
    for (const id of [atorId, alvoId]) {
      const c = E.centro(id);
      depois(450, () => E.particulas(c.x, c.y, { qtd: 16, cores, distancia: 90, tamanho: 9, duracao: 800 }));
    }
  }

  // Absolvição: feixe de luz do alto, halo e plumas caindo.
  function absolvicao(id) {
    if (!ligado()) return E.halo(id);
    const c = E.centro(id);
    const raio = criar('feixe', { left: `${c.x}px`, height: `${c.y + 40}px` });
    remover(raio, raio.animate(
      [{ opacity: 0, transform: 'translateX(-50%) scaleX(.2)' }, { opacity: 1, transform: 'translateX(-50%) scaleX(1)', offset: 0.25 }, { opacity: 0.8, offset: 0.7 }, { opacity: 0, transform: 'translateX(-50%) scaleX(1.3)' }],
      { duration: 2200, easing: 'ease-out' },
    ));
    E.flash('rgba(255,248,220,.3)', 500);
    depois(300, () => E.halo(id));
    for (let i = 0; i < 8; i++) {
      const p = criar('pluma', { left: `${c.x + (Math.random() - 0.5) * 160}px`, top: `${c.y - 160}px` });
      remover(p, p.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 0 },
          { transform: `translate(calc(-50% + ${(Math.random() - 0.5) * 40}px), -10%) rotate(${(Math.random() - 0.5) * 120}deg)`, opacity: 1, offset: 0.3 },
          { transform: `translate(calc(-50% + ${(Math.random() - 0.5) * 80}px), 150px) rotate(${(Math.random() - 0.5) * 300}deg)`, opacity: 0 },
        ],
        { duration: 2000 + Math.random() * 800, delay: 200 + i * 120, easing: 'ease-in-out', fill: 'backwards' },
      ));
    }
  }

  // Tributo e Coleta: brilho curto em quem recebeu.
  function brilho(id, qtd = 10) {
    if (!ligado()) return;
    const c = E.centro(id);
    E.particulas(c.x, c.y, { qtd, distancia: 60, tamanho: 5 });
  }

  return { cena, cartaz, evento, reacao, ameaca, vinheta, holofote, cortes, traicao, duelo, decreto, investimento, espionar, troca, absolvicao, brilho };
})();
