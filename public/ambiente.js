(() => {
  const J = window.JOGO;
  const reduzido = () => J.efeitosEspeciais === false || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.getElementById('ambiente');
  const c = canvas.getContext('2d');
  let brasas = [];
  const sprites = {};
  function sprite(cor) {
    if (sprites[cor]) return sprites[cor];
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const g = s.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, `rgba(${cor},1)`);
    grad.addColorStop(0.25, `rgba(${cor},.8)`);
    grad.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    sprites[cor] = s;
    return s;
  }
  let largura = 0;
  let altura = 0;

  function redimensionar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = innerWidth;
    altura = innerHeight;
    canvas.width = largura * dpr;
    canvas.height = altura * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function novaBrasa(inicio) {
    return {
      x: Math.random() * largura,
      y: inicio ? Math.random() * altura : altura + 10,
      r: 0.6 + Math.random() * 2,
      vy: 0.25 + Math.random() * 0.7,
      fase: Math.random() * Math.PI * 2,
      vida: 0.4 + Math.random() * 0.6,
      cor: Math.random() < 0.7 ? '255,170,70' : '255,230,150',
    };
  }

  function quadro(t) {
    if (!document.hidden && !reduzido()) {
      const alvo = document.body.dataset.tela === 'jogo' ? 34 : 55;
      while (brasas.length < alvo) brasas.push(novaBrasa(brasas.length < alvo / 2));
      if (brasas.length > alvo) brasas.length = alvo;
      c.clearRect(0, 0, largura, altura);
      c.globalCompositeOperation = 'lighter';
      for (const b of brasas) {
        b.y -= b.vy;
        b.x += Math.sin(t / 900 + b.fase) * 0.35;
        const brilho = b.vida * (0.55 + 0.45 * Math.sin(t / 200 + b.fase));
        const tam = b.r * 7;
        c.globalAlpha = Math.max(0, brilho * 0.85);
        c.drawImage(sprite(b.cor), b.x - tam / 2, b.y - tam / 2, tam, tam);
        if (b.y < -10) Object.assign(b, novaBrasa(false));
      }
    } else if (reduzido()) {
      c.clearRect(0, 0, largura, altura);
    }
    requestAnimationFrame(quadro);
  }

  redimensionar();
  addEventListener('resize', redimensionar);
  requestAnimationFrame(quadro);

  let pendenteMouse = null;
  document.addEventListener('mousemove', (ev) => {
    if (!pendenteMouse) requestAnimationFrame(() => { inclinar(pendenteMouse); pendenteMouse = null; });
    pendenteMouse = ev;
  });
  let ultimaCarta = null;
  function inclinar(e) {
    if (!e || reduzido()) return;
    const carta = e.target.closest('.jogador.eu .carta:not(.revelada), .carta.clicavel, .item-guia .carta');
    if (ultimaCarta && ultimaCarta !== carta) {
      ultimaCarta.classList.remove('inclinada');
      ultimaCarta.style.removeProperty('--rx');
      ultimaCarta.style.removeProperty('--ry');
    }
    ultimaCarta = carta;
    if (!carta) return;
    const r = carta.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    carta.classList.add('inclinada');
    carta.style.setProperty('--rx', `${-py * 22}deg`);
    carta.style.setProperty('--ry', `${px * 22}deg`);
    carta.style.setProperty('--brilho-x', `${(px + 0.5) * 100}%`);
    carta.style.setProperty('--brilho-y', `${(py + 0.5) * 100}%`);
  }
})();
