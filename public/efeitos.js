window.Efeitos = (() => {
  const J = window.JOGO;
  const camada = () => document.getElementById('efeitos');
  const ligado = () => J.efeitosEspeciais !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function elementoDe(id) {
    if (id === 'baralho') return document.getElementById('baralho');
    if (!id) return document.getElementById('tesouro');
    return document.querySelector(`#tela-jogo .jogador[data-id="${id}"]`) || document.getElementById('anuncio');
  }

  function centro(id) {
    const r = elementoDe(id)?.getBoundingClientRect();
    if (!r) return { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }

  function criar(tag, cls, estilo = {}) {
    const e = document.createElement(tag);
    e.className = 'fx ' + cls;
    Object.assign(e.style, estilo);
    camada().append(e);
    return e;
  }

  function img(src, cls, estilo) {
    const e = criar('img', cls, estilo);
    e.src = src;
    e.alt = '';
    return e;
  }

  const remover = (e, anim) => anim.finished.then(() => e.remove()).catch(() => e.remove());

  function moedas(deId, paraId, qtd) {
    if (!ligado() || qtd <= 0) return;
    const de = centro(deId);
    const para = centro(paraId);
    const n = Math.min(qtd, 6);
    for (let i = 0; i < n; i++) {
      const m = img(J.iconeMoeda, 'moeda-voando', { left: `${de.x}px`, top: `${de.y}px` });
      const rastro = setInterval(() => {
        const r = m.getBoundingClientRect();
        if (r.width) particulas(r.left + r.width / 2, r.top + r.height / 2, { qtd: 1, distancia: 12, tamanho: 4, duracao: 380 });
      }, 140);
      setTimeout(() => {
        clearInterval(rastro);
        window.Sons?.tocar('moedaCai');
      }, 750 + i * 90);
      const dx = para.x - de.x;
      const dy = para.y - de.y;
      const arco = -60 - Math.random() * 60;
      const desvio = (Math.random() - 0.5) * 40;
      const a = m.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.6) rotate(0deg)', opacity: 0 },
          { transform: `translate(calc(-50% + ${dx / 2 + desvio}px), calc(-50% + ${dy / 2 + arco}px)) scale(1.3) rotate(360deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8) rotate(720deg)`, opacity: 1 },
        ],
        { duration: 750, delay: i * 90, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' },
      );
      remover(m, a);
    }
    const pilha = document.getElementById('tesouro');
    if (!deId || !paraId) {
      pilha.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(-3deg)' }, { transform: 'scale(1)' }], { duration: 350, delay: deId ? 750 : 0 });
    }
    const destino = elementoDe(paraId);
    if (destino && paraId) {
      setTimeout(() => {
        const c = centro(paraId);
        particulas(c.x, c.y + c.h / 3, { qtd: 10, distancia: 45, tamanho: 5 });
      }, 750 + (n - 1) * 90);
    }
  }

  function embaralhar(jogadorId, devolve) {
    if (!ligado()) return;
    const b = centro('baralho');
    const fase1 = devolve && jogadorId ? 650 : 0;
    if (fase1) voarCarta(jogadorId, 'baralho', 0);
    for (let i = 0; i < 8; i++) {
      const lado = i % 2 ? 1 : -1;
      const c = img(J.verso, 'carta-voando embaralho', { left: `${b.x}px`, top: `${b.y}px` });
      remover(c, c.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
          { transform: `translate(calc(-50% + ${lado * 55}px), calc(-50% - ${i * 3}px)) rotate(${lado * 12}deg)`, opacity: 1, offset: 0.35 },
          { transform: `translate(calc(-50% + ${lado * 10}px), calc(-50% - ${20 + i * 2}px)) rotate(${lado * -6}deg)`, opacity: 1, offset: 0.7 },
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 0.9 },
        ],
        { duration: 900, delay: fase1 + i * 40, easing: 'ease-in-out', fill: 'backwards' },
      ));
    }
    if (jogadorId) voarCarta('baralho', jogadorId, fase1 + 1000);
  }

  function voarCarta(deId, paraId, atraso) {
    const de = centro(deId);
    const para = centro(paraId);
    const c = img(J.verso, 'carta-voando', { left: `${de.x}px`, top: `${de.y}px` });
    remover(c, c.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(para.x - de.x) / 2}px), calc(-50% + ${(para.y - de.y) / 2 - 70}px)) scale(1.3) rotate(200deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${para.x - de.x}px), calc(-50% + ${para.y - de.y}px)) scale(.9) rotate(360deg)`, opacity: 0.3 },
      ],
      { duration: 650, delay: atraso, easing: 'ease-in-out', fill: 'backwards' },
    ));
    setTimeout(() => window.Sons?.tocar('cartaCai'), atraso + 650);
  }

  function tremerTela(forca = 8) {
    if (!ligado()) return;
    document.getElementById('tela-jogo').animate(
      [0, 1, 2, 3, 4, 5].map((i) => ({ transform: `translate(${(i % 2 ? -1 : 1) * forca * (1 - i / 6)}px, ${(i % 3 - 1) * forca * 0.5}px)` })).concat([{ transform: 'none' }]),
      { duration: 420, easing: 'ease-out' },
    );
  }

  function flash(cor = 'rgba(214,69,69,.45)', duracao = 450) {
    if (!ligado()) return;
    const f = criar('div', 'flash', { background: cor });
    remover(f, f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duracao, easing: 'ease-out' }));
  }

  function golpe(id) {
    if (!ligado()) return;
    const c = centro(id);
    for (let i = 0; i < 2; i++) {
      const corte = criar('div', 'corte', { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w * 1.3}px` });
      const giro = i ? 35 : -35;
      remover(corte, corte.animate(
        [
          { transform: `translate(-50%,-50%) rotate(${giro}deg) scaleX(0)`, opacity: 1 },
          { transform: `translate(-50%,-50%) rotate(${giro}deg) scaleX(1)`, opacity: 1, offset: 0.35 },
          { transform: `translate(-50%,-50%) rotate(${giro}deg) scaleX(1)`, opacity: 0 },
        ],
        { duration: 700, delay: i * 160, easing: 'ease-out', fill: 'backwards' },
      ));
    }
    setTimeout(() => {
      tremerTela(10);
      flash('rgba(160,0,0,.35)');
    }, 200);
  }


  const SVG_ADAGA = `<svg viewBox="0 0 60 220" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lamina" x1="0" x2="1"><stop offset="0" stop-color="#8d96a3"/><stop offset=".45" stop-color="#f4f7fb"/><stop offset=".55" stop-color="#c9d0da"/><stop offset="1" stop-color="#6b7480"/></linearGradient>
      <linearGradient id="ouro" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset=".5" stop-color="#d4a53c"/><stop offset="1" stop-color="#7a5714"/></linearGradient>
      <linearGradient id="sangueLamina" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#7a0000"/><stop offset=".55" stop-color="#b30f0f" stop-opacity=".9"/><stop offset="1" stop-color="#b30f0f" stop-opacity="0"/></linearGradient>
    </defs>
    <path d="M30 218 L19 92 L41 92 Z" fill="url(#lamina)" stroke="#4a515c" stroke-width="1.2"/>
    <path d="M30 205 L29 98 L31 98 Z" fill="#59626e" opacity=".7"/>
    <path class="sangue-lamina" d="M30 218 L22 128 L38 128 Z" fill="url(#sangueLamina)" opacity="0"/>
    <rect x="4" y="82" width="52" height="11" rx="5" fill="url(#ouro)" stroke="#5c400c"/>
    <circle cx="6" cy="87.5" r="6" fill="url(#ouro)" stroke="#5c400c"/><circle cx="54" cy="87.5" r="6" fill="url(#ouro)" stroke="#5c400c"/>
    <rect x="23" y="26" width="14" height="57" rx="4" fill="#4b2a17" stroke="#24130a"/>
    <path d="M23 34 L37 40 M23 44 L37 50 M23 54 L37 60 M23 64 L37 70 M23 74 L37 80" stroke="#8a5a34" stroke-width="2.4"/>
    <circle cx="30" cy="16" r="12" fill="url(#ouro)" stroke="#5c400c"/><circle cx="30" cy="16" r="5" fill="#a3121c" stroke="#5c0a0f"/>
  </svg>`;

  const VERMELHOS = ['#8a0303', '#a30d0d', '#c21414', '#6e0202'];

  function respingos(x, y, { qtd = 22, forca = 1, direcao = -Math.PI / 2, abertura = Math.PI * 1.3 } = {}) {
    for (let i = 0; i < qtd; i++) {
      const tam = 3 + Math.random() * 9;
      const g = criar('div', 'gota', { left: `${x}px`, top: `${y}px`, width: `${tam}px`, height: `${tam * 1.25}px`, background: VERMELHOS[i % 4] });
      const ang = direcao + (Math.random() - 0.5) * abertura;
      const v = (90 + Math.random() * 170) * forca;
      const vx = Math.cos(ang) * v;
      const vy = Math.sin(ang) * v;
      const quadros = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const px = vx * t;
        const py = vy * t + 380 * t * t;
        quadros.push({ transform: `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${Math.atan2(vy + 760 * t, vx) * 57.3 + 90}deg) scale(${1 - t * 0.45})`, opacity: k === 8 ? 0 : 1 });
      }
      remover(g, g.animate(quadros, { duration: 650 + Math.random() * 450, easing: 'linear', delay: Math.random() * 60, fill: 'backwards' }));
    }
  }

  function mancha(x, y, tamanho) {
    const pontos = [];
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 32 + Math.random() * 16;
      pontos.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
    }
    let d = `M${pontos[0][0]},${pontos[0][1]}`;
    for (let i = 1; i <= n; i++) {
      const [x1, y1] = pontos[i % n];
      const [x0, y0] = pontos[i - 1];
      d += ` Q${x0 + (Math.random() - 0.5) * 10},${y0 + (Math.random() - 0.5) * 10} ${(x0 + x1) / 2},${(y0 + y1) / 2}`;
    }
    let gotas = '';
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 52 + Math.random() * 40;
      gotas += `<circle cx="${50 + Math.cos(a) * r}" cy="${50 + Math.sin(a) * r}" r="${1.5 + Math.random() * 4}"/>`;
    }
    const e = criar('div', 'mancha-sangue', { left: `${x}px`, top: `${y}px`, width: `${tamanho}px`, height: `${tamanho}px` });
    e.innerHTML = `<svg viewBox="-20 -20 140 140"><g fill="#7d0606">${gotas}<path d="${d} Z"/></g><path d="${d} Z" fill="none" stroke="#3d0000" stroke-width="2" opacity=".5"/><ellipse cx="40" cy="38" rx="12" ry="6" fill="#ff6b6b" opacity=".25"/></svg>`;
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.1) rotate(0deg)', opacity: 0.95 },
        { transform: 'translate(-50%,-50%) scale(1.05) rotate(8deg)', opacity: 0.95, offset: 0.08 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(8deg)', opacity: 0.9, offset: 0.7 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(8deg)', opacity: 0 },
      ],
      { duration: 3200, easing: 'ease-out' },
    ));
    for (let i = 0; i < 4; i++) {
      const escorrer = criar('div', 'escorrer', {
        left: `${x + (Math.random() - 0.5) * tamanho * 0.5}px`, top: `${y + tamanho * 0.12}px`, width: `${3 + Math.random() * 4}px`,
      });
      const altura = 30 + Math.random() * 70;
      remover(escorrer, escorrer.animate(
        [
          { height: '0px', opacity: 1 },
          { height: `${altura}px`, opacity: 1, offset: 0.75 },
          { height: `${altura}px`, opacity: 0 },
        ],
        { duration: 2600 + Math.random() * 900, delay: 250 + i * 180, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'backwards' },
      ));
    }
  }

  function adaga(id) {
    if (!ligado()) return golpe(id);
    const c = centro(id);
    const altura = Math.max(150, Math.min(240, c.h * 1.5));
    const e = criar('div', 'adaga', { left: `${c.x}px`, top: `${c.y}px`, height: `${altura}px`, width: `${altura * 0.273}px` });
    e.innerHTML = SVG_ADAGA;
    const base = 'translate(-50%,-100%)';
    const a = e.animate(
      [
        { transform: `${base} translate(140px,-220px) rotate(-60deg) scale(.6)`, opacity: 0 },
        { transform: `${base} translate(70px,-150px) rotate(-18deg) scale(1.1)`, opacity: 1, offset: 0.16 },
        { transform: `${base} translate(60px,-175px) rotate(-12deg) scale(1.1)`, opacity: 1, offset: 0.24, easing: 'cubic-bezier(.7,0,1,.6)' },
        { transform: `${base} translate(0,${altura * 0.35}px) rotate(0deg) scale(1)`, opacity: 1, offset: 0.29 },
        { transform: `${base} translate(-3px,${altura * 0.35}px) rotate(-3deg) scale(1)`, opacity: 1, offset: 0.33 },
        { transform: `${base} translate(3px,${altura * 0.35}px) rotate(3deg) scale(1)`, opacity: 1, offset: 0.37 },
        { transform: `${base} translate(0,${altura * 0.35}px) rotate(0deg) scale(1)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.3,0,.2,1)' },
        { transform: `${base} translate(-20px,-140px) rotate(14deg) scale(1.05)`, opacity: 1, offset: 0.74 },
        { transform: `${base} translate(-80px,-200px) rotate(40deg) scale(.7)`, opacity: 0 },
      ],
      { duration: 2400, fill: 'forwards' },
    );
    remover(e, a);
    const sangue = e.querySelector('.sangue-lamina');
    setTimeout(() => {
      hitstop(110);
      tremerTela(14);
      flash('rgba(150,0,0,.45)', 380);
      respingos(c.x, c.y, { qtd: 26, forca: 1.1 });
      mancha(c.x, c.y, Math.max(90, c.w * 0.75));
      elementoDe(id)?.animate(
        [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(6px) scale(.96)' }, { transform: 'translateY(0) scale(1)' }],
        { duration: 380, easing: 'ease-out' },
      );
      sangue?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards', delay: 300 });
    }, 2400 * 0.29);
    setTimeout(() => respingos(c.x, c.y - 10, { qtd: 14, forca: 0.7, direcao: -Math.PI / 2 - 0.5, abertura: 1.1 }), 2400 * 0.6);
  }

  function hitstop(ms = 90) {
    if (!ligado()) return;
    const anims = document.getAnimations().filter((a) => a.playState === 'running');
    anims.forEach((a) => a.pause());
    setTimeout(() => anims.forEach((a) => { try { a.play(); } catch {} }), ms);
  }

  function particulas(x, y, { qtd = 14, cores = ['#f1d27a', '#fff3c4', '#ff9f43'], distancia = 70, tamanho = 6, duracao = 650 } = {}) {
    const ocupado = camada().childElementCount;
    if (ocupado > 500) return;
    if (ocupado > 250) qtd = Math.ceil(qtd / 3);
    for (let i = 0; i < qtd; i++) {
      const p = criar('div', 'particula', {
        left: `${x}px`, top: `${y}px`, width: `${tamanho}px`, height: `${tamanho}px`, background: cores[i % cores.length],
      });
      const ang = (Math.PI * 2 * i) / qtd + Math.random() * 0.4;
      const d = distancia * (0.6 + Math.random() * 0.6);
      remover(p, p.animate(
        [
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d}px)) scale(.2)`, opacity: 0 },
        ],
        { duration: duracao * (0.7 + Math.random() * 0.5), easing: 'cubic-bezier(.2,.8,.3,1)' },
      ));
    }
  }

  function iconeGrande(src, id, { tamanho = 120, duracao = 1100 } = {}) {
    const c = centro(id);
    const e = img(src, 'icone-fx', { left: `${c.x}px`, top: `${c.y}px`, width: `${tamanho}px` });
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.2) rotate(-25deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1.15) rotate(5deg)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-80%) scale(.9)', opacity: 0 },
      ],
      { duration: duracao, easing: 'ease-out' },
    ));
    return c;
  }

  function espadas(id) {
    if (!ligado()) return;
    const c = iconeGrande(J.acoes.duelo.icone, id, { tamanho: 110 });
    setTimeout(() => {
      particulas(c.x, c.y, { qtd: 18, cores: ['#ffffff', '#f1d27a', '#8cc3ff'], distancia: 90, tamanho: 5 });
      tremerTela(5);
    }, 260);
  }

  function pergaminho() {
    if (!ligado()) return;
    const c = centro(null);
    const e = img(J.acoes.decreto.icone, 'icone-fx', { left: `${innerWidth / 2}px`, top: `${c.y}px`, width: '150px' });
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-50%) scaleY(0)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scaleY(1.1)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%,-50%) scaleY(1)', opacity: 1, offset: 0.8 },
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
      ],
      { duration: 1300, easing: 'ease-out' },
    ));
  }

  function olho(id) {
    if (!ligado()) return;
    const c = centro(id);
    const v = criar('div', 'luneta', { left: `${c.x}px`, top: `${c.y}px` });
    remover(v, v.animate(
      [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(2.5)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.3 },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.75 },
        { opacity: 0, transform: 'translate(-50%,-50%) scale(1.2)' },
      ],
      { duration: 1400, easing: 'ease-in-out' },
    ));
    const e = img(J.acoes.espionar.icone, 'icone-fx', { left: `${c.x - 60}px`, top: `${c.y}px`, width: '70px' });
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-50%)', opacity: 0 },
        { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.2 },
        { transform: 'translate(calc(-50% + 120px),-50%)', opacity: 1, offset: 0.8 },
        { transform: 'translate(calc(-50% + 120px),-50%)', opacity: 0 },
      ],
      { duration: 1400, easing: 'ease-in-out' },
    ));
  }

  function trocaCartas(idA, idB) {
    if (!ligado()) return;
    const a = centro(idA);
    const b = centro(idB);
    [[a, b], [b, a]].forEach(([de, para], i) => {
      const carta = img(J.verso, 'carta-voando', { left: `${de.x}px`, top: `${de.y}px` });
      const meioY = (de.y + para.y) / 2 + (i ? 60 : -60);
      remover(carta, carta.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 0 },
          { transform: `translate(calc(-50% + ${(para.x - de.x) / 2}px), calc(-50% + ${meioY - de.y}px)) rotate(${i ? -180 : 180}deg) scale(1.2)`, opacity: 1, offset: 0.5 },
          { transform: `translate(calc(-50% + ${para.x - de.x}px), calc(-50% + ${para.y - de.y}px)) rotate(${i ? -360 : 360}deg)`, opacity: 0.2 },
        ],
        { duration: 900, easing: 'ease-in-out' },
      ));
    });
  }

  function halo(id) {
    if (!ligado()) return;
    const c = centro(id);
    const h = criar('div', 'halo', { left: `${c.x}px`, top: `${c.y}px` });
    remover(h, h.animate(
      [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(90deg)', offset: 0.3 },
        { opacity: 0, transform: 'translate(-50%,-50%) scale(1.3) rotate(220deg)' },
      ],
      { duration: 1800, easing: 'ease-out' },
    ));
    particulas(c.x, c.y, { qtd: 20, cores: ['#fff3c4', '#ffffff'], distancia: 110, tamanho: 4, duracao: 1200 });
  }

  function bau(id) {
    if (!ligado()) return;
    const c = iconeGrande(J.acoes.investimento.icone, id, { tamanho: 90, duracao: 1200 });
    setTimeout(() => particulas(c.x, c.y - 20, { qtd: 10, distancia: 60 }), 300);
  }

  function banido(id) {
    if (!ligado()) return;
    const c = centro(id);
    const e = criar('div', 'banido', { left: `${c.x}px`, top: `${c.y}px` });
    e.textContent = 'Banido';
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(3) rotate(-20deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(-12deg)', opacity: 1, offset: 0.2 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(-12deg)', opacity: 1, offset: 0.85 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(-12deg)', opacity: 0 },
      ],
      { duration: 2200, easing: 'ease-out' },
    ));
    setTimeout(() => {
      tremerTela(12);
      particulas(c.x, c.y, { qtd: 24, cores: ['#555', '#888', '#3a1a1a'], distancia: 120, tamanho: 8, duracao: 900 });
    }, 300);
  }

  function faixa(texto) {
    if (!ligado()) return;
    const f = criar('div', 'faixa');
    f.textContent = texto;
    remover(f, f.animate(
      [
        { transform: 'translate(-150%,-50%) skewX(-12deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) skewX(-12deg)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%,-50%) skewX(-12deg)', opacity: 1, offset: 0.75 },
        { transform: 'translate(50%,-50%) skewX(-12deg)', opacity: 0 },
      ],
      { duration: 1500, easing: 'cubic-bezier(.3,.8,.4,1)' },
    ));
  }

  function confete() {
    if (!ligado()) return;
    const cores = ['#d4af37', '#f1d27a', '#8a2433', '#2f5f94', '#ffffff', '#4cc47f'];
    for (let i = 0; i < 90; i++) {
      const p = criar('div', 'confete', {
        left: `${Math.random() * innerWidth}px`, top: '-20px', background: cores[i % cores.length],
      });
      const queda = innerHeight + 40;
      const lado = (Math.random() - 0.5) * 200;
      remover(p, p.animate(
        [
          { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${lado}px, ${queda}px) rotate(${720 + Math.random() * 720}deg)`, opacity: 0.8 },
        ],
        { duration: 2200 + Math.random() * 1800, delay: Math.random() * 900, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'backwards' },
      ));
    }
  }

  function raio(deId, paraId) {
    if (!ligado()) return;
    const a = centro(deId);
    const b = centro(paraId);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'fx raio');
    svg.setAttribute('width', innerWidth);
    svg.setAttribute('height', innerHeight);
    const pontos = [[a.x, a.y]];
    const passos = 9;
    for (let i = 1; i < passos; i++) {
      const t = i / passos;
      const desvio = (Math.random() - 0.5) * 70;
      const nx = -(b.y - a.y);
      const ny = b.x - a.x;
      const n = Math.hypot(nx, ny) || 1;
      pontos.push([a.x + (b.x - a.x) * t + (nx / n) * desvio, a.y + (b.y - a.y) * t + (ny / n) * desvio]);
    }
    pontos.push([b.x, b.y]);
    const d = pontos.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    for (const [cls, largura] of [['raio-brilho', 12], ['raio-nucleo', 3]]) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', cls);
      p.setAttribute('stroke-width', largura);
      svg.append(p);
    }
    camada().append(svg);
    const anim = svg.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.3, offset: 0.2 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }],
      { duration: 650, easing: 'linear' },
    );
    remover(svg, anim);
    particulas(b.x, b.y, { qtd: 16, cores: ['#fff', '#cfe6ff', '#8cc3ff'], distancia: 80, tamanho: 4 });
  }

  function escudo(id) {
    if (!ligado()) return;
    const c = iconeGrande(J.icones.bloquear, id, { tamanho: 110, duracao: 1300 });
    for (let i = 0; i < 3; i++) {
      const o = criar('div', 'onda-escudo', { left: `${c.x}px`, top: `${c.y}px` });
      remover(o, o.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0.9 },
          { transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 },
        ],
        { duration: 900, delay: 150 + i * 180, easing: 'ease-out', fill: 'backwards' },
      ));
    }
  }

  function queimar(jogadorId, indice) {
    if (!ligado()) return;
    const carta = document.querySelector(`#tela-jogo [data-chave="${jogadorId}:${indice}"]`);
    if (!carta) return;
    const r = carta.getBoundingClientRect();
    const f = criar('div', 'fogo-carta', { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    remover(f, f.animate(
      [
        { backgroundPosition: '0 100%', opacity: 1 },
        { backgroundPosition: '0 0%', opacity: 1, offset: 0.8 },
        { backgroundPosition: '0 0%', opacity: 0 },
      ],
      { duration: 1100, easing: 'ease-in' },
    ));
    const passos = 8;
    for (let i = 0; i < passos; i++) {
      setTimeout(() => {
        const y = r.bottom - (r.height * i) / passos;
        particulas(r.left + Math.random() * r.width, y, { qtd: 4, cores: ['#ff9f1a', '#ffd166', '#ff4d00'], distancia: 30, tamanho: 4, duracao: 700 });
      }, i * 110);
    }
  }

  function fogos(qtd = 7) {
    if (!ligado()) return;
    const cores = [['#f1d27a', '#fff3c4'], ['#ff6b6b', '#ffd0d0'], ['#8cc3ff', '#ffffff'], ['#4cc47f', '#d6ffe6'], ['#d3a6ff', '#fff']];
    for (let i = 0; i < qtd; i++) {
      setTimeout(() => {
        const x = innerWidth * (0.15 + Math.random() * 0.7);
        const y = innerHeight * (0.12 + Math.random() * 0.35);
        window.Sons?.tocar('fogos');
        const foguete = criar('div', 'particula', { left: `${x}px`, top: `${innerHeight}px`, width: '4px', height: '12px', background: '#fff3c4' });
        const subida = foguete.animate(
          [{ transform: 'translate(-50%,0)' }, { transform: `translate(-50%, ${y - innerHeight}px)` }],
          { duration: 600, easing: 'cubic-bezier(.2,.7,.4,1)' },
        );
        subida.finished.then(() => {
          foguete.remove();
          particulas(x, y, { qtd: 34, cores: cores[i % cores.length], distancia: 130, tamanho: 5, duracao: 1300 });
        }).catch(() => foguete.remove());
      }, i * 380);
    }
  }

  function coroar(id) {
    if (!ligado()) return;
    const c = centro(id);
    const e = img(J.icones.coroa, 'icone-fx', { left: `${c.x}px`, top: `${c.y - c.h / 2}px`, width: '90px' });
    remover(e, e.animate(
      [
        { transform: 'translate(-50%,-300%) rotate(-30deg)', opacity: 0 },
        { transform: 'translate(-50%,-60%) rotate(8deg)', opacity: 1, offset: 0.4 },
        { transform: 'translate(-50%,-70%) rotate(0deg)', opacity: 1, offset: 0.5 },
        { transform: 'translate(-50%,-60%) rotate(0deg)', opacity: 1, offset: 0.9 },
        { transform: 'translate(-50%,-60%) scale(1.3)', opacity: 0 },
      ],
      { duration: 3200, easing: 'ease-out' },
    ));
    setTimeout(() => particulas(c.x, c.y - c.h / 2, { qtd: 30, distancia: 120 }), 1300);
  }

  function contar(elemento, de, para, atraso = 0) {
    if (!elemento || !ligado()) return;
    const inicio = performance.now() + atraso;
    const dur = 500;
    elemento.textContent = de;
    const passo = (agora) => {
      const t = Math.min(1, Math.max(0, (agora - inicio) / dur));
      elemento.textContent = Math.round(de + (para - de) * t);
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  function investida(atorId, alvoId) {
    if (!ligado() || !atorId || !alvoId) return;
    const ator = elementoDe(atorId);
    const alvo = elementoDe(alvoId);
    if (!ator || !alvo) return;
    const a = centro(atorId);
    const b = centro(alvoId);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const n = Math.hypot(dx, dy) || 1;
    const ux = (dx / n) * 40;
    const uy = (dy / n) * 40;
    ator.animate(
      [{ transform: 'none' }, { transform: `translate(${-ux * 0.3}px, ${-uy * 0.3}px) scale(.97)`, offset: 0.3 }, { transform: `translate(${ux}px, ${uy}px) scale(1.06)`, offset: 0.55 }, { transform: 'none' }],
      { duration: 650, easing: 'ease-in-out' },
    );
    setTimeout(() => {
      alvo.animate(
        [{ transform: 'none' }, { transform: `translate(${ux * 0.4}px, ${uy * 0.4}px) rotate(${ux > 0 ? 3 : -3}deg)` }, { transform: 'none' }],
        { duration: 350, easing: 'ease-out' },
      );
      particulas(b.x - (dx / n) * 60, b.y - (dy / n) * 30, { qtd: 10, cores: ['#fff', '#f1d27a'], distancia: 40, tamanho: 4 });
    }, 330);
  }

  function desmoronar(id) {
    if (!ligado()) return;
    const el = elementoDe(id);
    if (!el) return;
    el.animate(
      [
        { transform: 'none', filter: 'none' },
        { transform: 'translateY(-6px) rotate(-2deg)', offset: 0.15 },
        { transform: 'translateY(14px) rotate(3deg) scale(.95)', filter: 'grayscale(1) brightness(.5)', offset: 0.6 },
        { transform: 'none', filter: 'grayscale(1) brightness(.6)' },
      ],
      { duration: 1200, easing: 'ease-in' },
    );
  }

  return { hitstop, adaga, respingos, investida, desmoronar, raio, escudo, queimar, fogos, coroar, contar, moedas, embaralhar, voarCarta, tremerTela, flash, golpe, espadas, pergaminho, olho, trocaCartas, halo, bau, banido, faixa, confete, particulas, centro };
})();
