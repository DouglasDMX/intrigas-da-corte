(() => {
  const J = window.JOGO;
  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls, texto) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texto != null) e.textContent = texto;
    return e;
  };
  const imagem = (src, cls, alt = '') => {
    const i = document.createElement('img');
    i.src = src;
    i.alt = alt;
    i.draggable = false;
    if (cls) i.className = cls;
    return i;
  };
  const botao = (texto, cls, aoClicar, icone) => {
    const b = el('button', cls);
    if (icone) b.append(imagem(icone, 'icone-botao'));
    b.append(el('span', null, texto));
    b.onclick = aoClicar;
    return b;
  };

  function tornarBotao(e, rotulo) {
    e.tabIndex = 0;
    e.setAttribute('role', 'button');
    e.setAttribute('aria-label', rotulo);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"]')) {
      e.preventDefault();
      e.target.click();
    }
    if (e.key === 'Escape') {
      if (selecionandoAlvo) {
        selecionandoAlvo = null;
        render();
      } else if (!$('#guia').classList.contains('oculto')) $('#guia').classList.add('oculto');
    }
  });

  const novoToken = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const token = sessionStorage.getItem('token') || novoToken();
  sessionStorage.setItem('token', token);

  const som = (nome) => window.Sons.tocar(nome);
  const atualizarBotaoSom = () => {
    $('#btn-som').textContent = window.Sons.ligado() ? '🔊 Som' : '🔇 Mudo';
    $('#btn-musica').textContent = window.Sons.musicaLigada() ? '🎵 Música' : '🎵 Sem música';
    $('#btn-som').setAttribute('aria-pressed', String(window.Sons.ligado()));
    $('#btn-musica').setAttribute('aria-pressed', String(window.Sons.musicaLigada()));
  };
  const efeitosAtivos = () => J.efeitosEspeciais !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let batida = null;

  const socket = io();
  let estado = null;
  let selecionandoAlvo = null;
  let prazoLocal = null;
  let prazoTotal = null;
  let chaveAnuncio = null;
  let chaveModal = null;
  let ultimoLog = 0;
  let ultimoTique = null;
  let ultimaEscrita = 0;
  const alegacoesVistas = new Set();
  let fimDesde = null;
  let timerFim = null;
  const moedasAntes = new Map();

  document.title = J.titulo;
  document.querySelectorAll('[data-titulo]').forEach((e) => (e.textContent = J.titulo));
  document.querySelectorAll('h1.titulo').forEach((h) => {
    h.textContent = '';
    // Letras animadas agrupadas por palavra, para a quebra de linha nunca cortar uma palavra no meio.
    let i = 0;
    J.titulo.split(' ').forEach((palavra, k) => {
      if (k) h.append(' ');
      const p = el('span', 'palavra');
      for (const letra of palavra) {
        const s = el('span', 'letra', letra);
        s.style.setProperty('--i', i++);
        p.append(s);
      }
      h.append(p);
      i++;
    });
  });
  $('#subtitulo').textContent = J.subtitulo;
  $('#baralho-img').src = J.verso;
  for (let i = 0; i < 9; i++) {
    const m = imagem(J.iconeMoeda, 'moeda-pilha');
    m.style.setProperty('--i', i);
    $('#tesouro-pilha').append(m);
  }
  $('#nome').value = localStorage.getItem('nome') || '';

  const nomeDe = (id) => estado?.jogadores.find((j) => j.id === id)?.nome ?? '?';
  const nomeCarta = (p) => J.cartas[p]?.nome ?? p;
  const nomeAcao = (a) => J.acoes[a]?.nome ?? a;
  const eu = () => estado.jogadores.find((j) => j.id === estado.eu);

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('mostrar');
    void t.offsetWidth;
    t.classList.add('mostrar');
  }

  function mostrarTela(nome) {
    for (const t of ['inicio', 'lobby', 'jogo']) $(`#tela-${t}`).classList.toggle('oculto', t !== nome);
    document.body.dataset.tela = nome;
    window.Sons.definirCena(nome === 'jogo' ? 'mesa' : 'menu');
  }

  function lerNome() {
    const n = $('#nome').value.trim();
    if (!n) {
      toast('Digite seu nome.');
      $('#nome').focus();
      return null;
    }
    localStorage.setItem('nome', n);
    return n;
  }

  $('#btn-criar').onclick = () => {
    const nome = lerNome();
    if (nome) socket.emit('criar', { nome, token });
  };
  $('#btn-solo').onclick = () => {
    const nome = lerNome();
    if (nome) socket.emit('criarSolo', { nome, token, bots: Number($('#qtd-bots').value) });
  };
  $('#btn-add-bot').onclick = () => socket.emit('adicionarBot');
  $('#btn-rem-bot').onclick = () => socket.emit('removerBot');
  $('#btn-entrar').onclick = () => {
    const nome = lerNome();
    const codigo = $('#codigo').value.trim().toUpperCase();
    if (!codigo) return toast('Digite o código da sala.');
    if (nome) socket.emit('entrar', { codigo, nome, token });
  };
  $('#codigo').addEventListener('keydown', (e) => e.key === 'Enter' && $('#btn-entrar').click());
  // Convite: o link ?sala=ABCD já abre com o código preenchido, pronto para Entrar.
  const salaDoConvite = new URLSearchParams(location.search).get('sala');
  if (salaDoConvite && /^[A-Za-z]{4}$/.test(salaDoConvite)) {
    $('#codigo').value = salaDoConvite.toUpperCase();
    $('#btn-entrar').classList.remove('secundario');
    $('#btn-entrar').textContent = `Entrar na sala ${salaDoConvite.toUpperCase()}`;
    history.replaceState(null, '', location.pathname);
  }
  $('#btn-convite').onclick = async () => {
    const link = `${location.origin}${location.pathname}?sala=${estado.codigo}`;
    const texto = `Bora jogar Intrigas da Corte! Sala ${estado.codigo}: ${link}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: J.titulo, text: texto, url: link });
      else { await navigator.clipboard.writeText(texto); toast('Convite copiado! Cole no WhatsApp.'); }
    } catch { toast(`Mande este link: ${link}`); }
  };
  // Quem digitou um código e clicou em "Criar sala" na verdade queria entrar nela.
  const criarOriginal = $('#btn-criar').onclick;
  $('#btn-criar').onclick = () => {
    const codigo = $('#codigo').value.trim();
    if (codigo.length === 4) {
      toast(`Entrando na sala ${codigo.toUpperCase()}…`);
      return $('#btn-entrar').click();
    }
    criarOriginal();
  };
  $('#btn-iniciar').onclick = () => socket.emit('iniciar');
  document.querySelectorAll('[data-sair]').forEach((b) => (b.onclick = sair));
  document.querySelectorAll('[data-abrir-guia]').forEach((b) => (b.onclick = abrirGuia));
  atualizarBotaoSom();
  $('#btn-som').onclick = () => {
    window.Sons.alternar();
    atualizarBotaoSom();
  };
  $('#btn-musica').onclick = () => {
    window.Sons.alternarMusica();
    atualizarBotaoSom();
  };
  let ultimoHover = null;
  document.addEventListener('mouseover', (e) => {
    const alvo = e.target.closest('.botao-acao:not(:disabled), .linha-respostas button, .carta.clicavel, .jogador.alvavel');
    if (alvo && alvo !== ultimoHover) som(alvo.classList.contains('alvavel') ? 'mira' : 'hover');
    ultimoHover = alvo;
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('button:not(:disabled), .carta.clicavel, .jogador.alvavel')) som('clique');
  }, true);
  document.addEventListener('click', (e) => {
    if (selecionandoAlvo && e.target.closest('#centro, #minha-area, #log')) {
      selecionandoAlvo = null;
      render();
    }
  });
  $('#guia').onclick = (e) => e.target.id === 'guia' && $('#guia').classList.add('oculto');

  function sair() {
    socket.emit('sair');
  }

  // Volta para a tela inicial limpando tudo o que era da partida (janela do fim, efeitos, batida).
  function limparMesa() {
    sessionStorage.removeItem('sala');
    estado = null;
    selecionandoAlvo = null;
    clearTimeout(timerFim);
    fimDesde = null;
    fecharModal();
    $('#efeitos').replaceChildren();
    $('#cortinas').classList.remove('abrir');
    document.body.classList.remove('pressa');
    controlarBatida();
    mostrarTela('inicio');
  }

  const REACOES = ['😂', '😠', '🤔', '😏', '😱', '👑', '🗡️', '🙏'];
  const barraReacoes = $('#reacoes');
  const abrirReacoes = el('button', 'reacao-botao', '😀');
  abrirReacoes.title = 'Reagir';
  abrirReacoes.setAttribute('aria-label', 'Reagir com um emoji');
  const listaReacoes = el('div', 'reacoes-lista');
  for (const r of REACOES) {
    const b = el('button', 'reacao-botao', r);
    b.setAttribute('aria-label', 'Reagir ' + r);
    b.onclick = () => { socket.emit('reacao', { reacao: r }); barraReacoes.classList.remove('aberta'); };
    listaReacoes.append(b);
  }
  abrirReacoes.onclick = () => barraReacoes.classList.toggle('aberta');
  barraReacoes.append(abrirReacoes, listaReacoes);
  $('.barra-botoes').prepend(barraReacoes);
  document.addEventListener('click', (e) => !e.target.closest('#reacoes') && barraReacoes.classList.remove('aberta'));
  document.addEventListener('keydown', (e) => {
    if (!estado || estado.fase === 'lobby' || /input|select|textarea/i.test(e.target.tagName)) return;
    const n = Number(e.key);
    if (e.altKey && n >= 1 && n <= REACOES.length) socket.emit('reacao', { reacao: REACOES[n - 1] });
  });

  $('#btn-cronica').onclick = () => $('#log').classList.toggle('aberto');
  $('#log').addEventListener('click', (e) => e.target.closest('.fechar-log') && $('#log').classList.remove('aberto'));

  let confirmarSaida = null;
  $('#btn-sair-jogo').onclick = () => {
    const b = $('#btn-sair-jogo');
    if (estado?.fase === 'fim' || confirmarSaida) {
      clearTimeout(confirmarSaida);
      confirmarSaida = null;
      b.textContent = 'Sair';
      return sair();
    }
    b.textContent = 'Sair mesmo?';
    b.classList.add('confirmar');
    confirmarSaida = setTimeout(() => {
      confirmarSaida = null;
      b.textContent = 'Sair';
      b.classList.remove('confirmar');
    }, 3000);
  };

  socket.on('connect', () => {
    const codigo = sessionStorage.getItem('sala');
    if (codigo) socket.emit('entrar', { codigo, nome: localStorage.getItem('nome') || '', token });
  });
  socket.on('erro', toast);
  socket.on('semSala', (msg) => {
    limparMesa();
    toast(msg);
  });
  socket.on('saiu', limparMesa);
  socket.on('estado', (novo) => {
    const anterior = estado;
    estado = novo;
    sessionStorage.setItem('sala', novo.codigo);
    if (novo.restante != null) {
      prazoLocal = Date.now() + novo.restante;
      prazoTotal = novo.total;
    } else {
      prazoLocal = null;
    }
    if (novo.fase !== 'acao' || !novo.acoes) selecionandoAlvo = null;
    render();
    animarDiferencas(anterior, novo);
    sonsDeEstado(anterior, novo);
    sonsDeSala(anterior, novo);
  });
  socket.on('efeito', mostrarEfeito);

  function render() {
    controlarBatida();
    if (estado.fase === 'lobby') {
      fecharModal();
      document.body.classList.remove('pressa');
      $('#efeitos').replaceChildren();
      $('#cortinas').classList.remove('abrir');
      mostrarTela('lobby');
      renderLobby();
      return;
    }
    mostrarTela('jogo');
    $('#jogo-codigo').textContent = estado.codigo;
    $('#baralho-qtd').textContent = estado.baralho;
    renderOponentes();
    renderMinhaArea();
    renderAnuncio();
    renderPainel();
    renderModal();
    renderLog();
  }

  function renderLobby() {
    $('#lobby-codigo').textContent = estado.codigo;
    const lista = $('#lobby-jogadores');
    lista.replaceChildren();
    for (const j of estado.jogadores) {
      const li = el('li', j.id === estado.anfitriao ? 'anfitriao' : j.bot ? 'bot' : '', j.nome + (j.conectado ? '' : ' (saiu do app, aguardando voltar…)'));
      if (j.id === estado.eu) li.append(el('small', null, ' (você)'));
      lista.append(li);
    }
    const souAnfitriao = estado.anfitriao === estado.eu;
    $('#lobby-bots').classList.toggle('oculto', !souAnfitriao);
    $('#btn-add-bot').disabled = estado.jogadores.length >= 6;
    $('#btn-rem-bot').disabled = !estado.jogadores.some((j) => j.bot);
    const b = $('#btn-iniciar');
    b.classList.toggle('oculto', !souAnfitriao);
    b.disabled = estado.jogadores.length < 2;
    renderConfig(souAnfitriao);
    $('#lobby-aviso').textContent = !souAnfitriao
      ? `Aguardando ${nomeDe(estado.anfitriao)} começar a partida…`
      : estado.jogadores.length < 2
        ? 'Aguardando mais um jogador… ou adicione um bot.'
        : '';
  }

  function renderConfig(editavel) {
    const cfg = estado.config;
    const caixa = $('#lobby-config');
    caixa.replaceChildren();
    const enviar = (mudanca) => socket.emit('configurar', { ...cfg, ...mudanca });
    caixa.append(el('h3', null, 'Cartas da partida'));
    const lista = el('div', 'config-lista');
    for (const [papel, info] of Object.entries(J.cartas)) {
      const ativo = cfg.ativos.includes(papel);
      const linha = el('div', 'config-linha' + (ativo ? '' : ' fora'));
      const marcar = el('input');
      marcar.type = 'checkbox';
      marcar.checked = ativo;
      marcar.disabled = !editavel;
      marcar.onchange = () => enviar({ ativos: ativo ? cfg.ativos.filter((p) => p !== papel) : [...cfg.ativos, papel] });
      const nome = el('label', 'config-nome');
      nome.append(marcar, imagem(info.imagem, 'config-mini'), el('span', null, info.nome));
      const qtd = el('div', 'config-qtd');
      const menos = el('button', 'secundario mini', '−');
      const mais = el('button', 'secundario mini', '+');
      menos.disabled = !editavel || !ativo || cfg.copias[papel] <= 1;
      mais.disabled = !editavel || !ativo || cfg.copias[papel] >= 6;
      menos.onclick = () => enviar({ copias: { ...cfg.copias, [papel]: cfg.copias[papel] - 1 } });
      mais.onclick = () => enviar({ copias: { ...cfg.copias, [papel]: cfg.copias[papel] + 1 } });
      qtd.append(menos, el('b', null, `${cfg.copias[papel]}×`), mais);
      linha.append(nome, qtd);
      lista.append(linha);
    }
    caixa.append(lista);
    const porJogador = el('div', 'config-linha');
    const sel = el('select');
    sel.disabled = !editavel;
    for (const n of [1, 2, 3, 4]) {
      const o = el('option', null, `${n} carta${n > 1 ? 's' : ''}`);
      o.value = n;
      o.selected = n === cfg.cartasPorJogador;
      sel.append(o);
    }
    sel.onchange = () => enviar({ cartasPorJogador: Number(sel.value) });
    porJogador.append(el('span', 'config-nome', 'Cartas por jogador'), sel);
    caixa.append(porJogador);
    if (estado.jogadores.some((j) => j.bot)) {
      const linhaDif = el('div', 'config-linha');
      const dif = el('select');
      dif.disabled = !editavel;
      for (const [valor, nome] of [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil (com memória)']]) {
        const o = el('option', null, nome);
        o.value = valor;
        o.selected = valor === (cfg.dificuldade ?? 'normal');
        dif.append(o);
      }
      dif.onchange = () => enviar({ dificuldade: dif.value });
      linhaDif.append(el('span', 'config-nome', 'Dificuldade dos bots'), dif);
      caixa.append(linhaDif);
    }
    const linhaEv = el('div', 'config-linha');
    const marcarEv = el('input');
    marcarEv.type = 'checkbox';
    marcarEv.checked = cfg.eventos !== false;
    marcarEv.disabled = !editavel;
    marcarEv.onchange = () => enviar({ eventos: marcarEv.checked });
    const rotuloEv = el('label', 'config-nome');
    rotuloEv.append(marcarEv, el('span', null, 'Eventos da Corte (cartas do destino que mexem nas moedas)'));
    linhaEv.append(rotuloEv);
    caixa.append(linhaEv);
    const total = cfg.ativos.reduce((t, p) => t + cfg.copias[p], 0);
    const precisa = estado.jogadores.length * cfg.cartasPorJogador + 1;
    caixa.append(el('p', 'config-total' + (total < precisa ? ' alerta' : ''),
      `Baralho: ${total} cartas (${estado.jogadores.length} jogadores precisam de pelo menos ${precisa}).`));
  }

  function ordemDosAssentos() {
    const js = estado.jogadores;
    const i = js.findIndex((j) => j.id === estado.eu);
    return js.slice(i + 1).concat(js.slice(0, i));
  }

  function renderCarta(c, dono, indice, grande) {
    const d = el('div', 'carta' + (grande ? ' grande' : ''));
    d.dataset.chave = `${dono}:${indice}`;
    if (c.papel) {
      const info = J.cartas[c.papel];
      d.dataset.papel = c.papel;
      d.append(imagem(info.imagem, 'arte', info.nome), el('div', 'carta-nome', info.nome));
      d.title = `${info.nome}: ${info.acao}. ${info.descricao} ${info.bloqueio}`;
    } else {
      d.append(imagem(J.verso, 'arte', 'Carta escondida'));
    }
    if (c.revelada) d.classList.add('revelada');
    return d;
  }

  function renderJogador(j, grande) {
    const d = el('div', 'jogador' + (grande ? ' eu' : ''));
    d.dataset.id = j.id;
    if (j.id === estado.vez && estado.fase !== 'fim') d.classList.add('vez');
    if (!j.vivo) d.classList.add('eliminado');
    if (!j.conectado) d.classList.add('desconectado');
    if (j.vivo && j.cartas.filter((c) => !c.revelada).length === 1 && estado.fase !== 'fim') d.classList.add('por-um-fio');
    const p = estado.pendente;
    if (p?.aptos?.includes(j.id) && ['resposta', 'respostaBloqueio'].includes(estado.fase)) {
      d.classList.add(p.respondidos.includes(j.id) ? 'respondeu' : 'pensando');
    }
    if (selecionandoAlvo && !grande && j.vivo) {
      d.classList.add('alvavel');
      tornarBotao(d, `Mirar em ${j.nome}, ${j.moedas} moedas`);
      d.onclick = () => {
        socket.emit('acao', { acao: selecionandoAlvo, alvo: j.id });
        selecionandoAlvo = null;
        render();
      };
    }
    const topo = el('div', 'jogador-topo');
    topo.append(el('span', 'jogador-nome', j.nome + (grande ? ' (você)' : '')));
    if (j.id === estado.anfitriao) topo.append(el('span', 'selo', '♛'));
    if (j.bot) topo.append(el('span', 'selo bot', 'máquina'));
    if (!j.conectado) topo.append(el('span', 'selo off', 'offline'));
    const cartas = el('div', 'cartas');
    j.cartas.forEach((c, i) => cartas.append(renderCarta(c, j.id, i, grande)));
    const ouro = el('div', 'ouro');
    const pilha = el('div', 'pilha-jogador');
    for (let i = 0; i < Math.min(j.moedas, 12); i++) {
      const m = imagem(J.iconeMoeda, 'moeda-mini');
      m.style.setProperty('--i', i);
      pilha.append(m);
    }
    if (j.moedas > (moedasAntes.get(j.id) ?? j.moedas)) pilha.classList.add('ganhou');
    if (j.vivo && j.moedas >= 7 && (moedasAntes.get(j.id) ?? 0) < 7 && moedasAntes.has(j.id) && estado.fase !== 'fim') {
      setTimeout(() => {
        if (!estado || estado.fase === 'fim' || document.hidden) return;
        Cinema.ameaca(j.id, j.nome, j.id === estado.eu, () => {
          som(j.id === estado.eu ? 'bau' : 'batidaForte');
          if (j.id !== estado.eu) { setTimeout(() => som('batidaForte'), 650); voz('hehe', j.id, 0.3); }
        });
      }, 1000);
    }
    moedasAntes.set(j.id, j.moedas);
    ouro.append(pilha, el('span', 'qtd', j.moedas));
    if (j.vivo && j.moedas >= 10 && estado.fase !== 'fim') ouro.append(el('span', 'aviso-traicao', 'Traição obrigatória'));
    else if (j.vivo && j.moedas >= 7 && estado.fase !== 'fim') {
      const aviso = el('span', 'aviso-traicao ameaca', j.id === estado.eu ? '🗡️ Traição disponível' : '🗡️ Pode trair');
      aviso.title = j.id === estado.eu ? 'Você tem 7 moedas: pode pagar uma Traição.' : `${j.nome} tem 7 moedas ou mais e pode pagar uma Traição contra alguém.`;
      ouro.append(aviso);
    }
    if (j.investimento) ouro.append(el('span', 'invest', `+${j.investimento} no próximo turno`));
    d.append(topo, cartas, ouro);
    const pend = estado.pendente;
    const emResposta = ['resposta', 'respostaBloqueio'].includes(estado.fase);
    if (pend && emResposta) {
      let papel = null;
      let cls = '';
      if (pend.bloqueio?.jogador === j.id) {
        papel = pend.bloqueio.papel;
        cls = 'bloqueando';
      } else if (pend.ator === j.id && pend.alega) {
        papel = pend.alega;
      }
      if (papel) {
        const chaveAleg = `${j.id}|${papel}|${pend.etapa}`;
        const fantasma = el('div', 'alegacao ' + cls + (alegacoesVistas.has(chaveAleg) ? ' vista' : ''));
        alegacoesVistas.add(chaveAleg);
        fantasma.append(imagem(J.cartas[papel].imagem, '', J.cartas[papel].nome), el('span', 'interrogacao', '?'));
        fantasma.title = `Diz ser ${J.cartas[papel].nome}`;
        d.append(fantasma);
      }
    }
    return d;
  }

  function renderOponentes() {
    const area = $('#oponentes');
    area.replaceChildren(...ordemDosAssentos().map((j) => renderJogador(j, false)));
  }

  function renderMinhaArea() {
    $('#minha-area').replaceChildren(renderJogador(eu(), true));
  }

  function renderAnuncio() {
    const a = $('#anuncio');
    const p = estado.pendente;
    let chave;
    a.replaceChildren();
    if (estado.fase === 'fim') {
      chave = 'fim';
      a.append(el('div', 'anuncio-texto', estado.vencedor ? `${nomeDe(estado.vencedor)} conquistou o trono!` : 'Fim de jogo'));
    } else if (p) {
      chave = [p.ator, p.acao, p.alvo, p.bloqueio?.jogador].join('|');
      const info = J.acoes[p.acao];
      a.append(imagem(info.icone, 'anuncio-icone', info.nome));
      const t = el('div', 'anuncio-texto');
      t.append(el('b', null, nomeDe(p.ator)), ' usa ', el('b', 'destaque', info.nome));
      if (p.alvo) t.append(' contra ', el('b', null, nomeDe(p.alvo)));
      if (p.alega) t.append(el('div', 'alega', `alegando ser ${nomeCarta(p.alega)}`));
      if (p.bloqueio) {
        t.append(el('div', 'bloqueio-texto', `${nomeDe(p.bloqueio.jogador)} bloqueia como ${nomeCarta(p.bloqueio.papel)}`));
      }
      a.append(t);
    } else {
      chave = 'vez|' + estado.vez;
      const minha = estado.vez === estado.eu;
      a.append(el('div', 'anuncio-texto', minha ? 'Sua vez!' : `Vez de ${nomeDe(estado.vez)}`));
    }
    if (chave !== chaveAnuncio) {
      chaveAnuncio = chave;
      a.classList.remove('novo');
      void a.offsetWidth;
      a.classList.add('novo');
    }
  }

  function textoEspera() {
    const p = estado.pendente;
    switch (estado.fase) {
      case 'acao':
        return `Aguardando ${nomeDe(estado.vez)} escolher uma ação…`;
      case 'resposta':
      case 'respostaBloqueio':
        return 'Aguardando as respostas da corte…';
      case 'perda':
        return `${nomeDe(estado.perda.jogador)} escolhe qual influência perder…`;
      case 'duelo':
        return `${nomeDe(p.alvo)} decide: pagar ou perder uma influência…`;
      case 'espionagem':
        return `${nomeDe(p.ator)} está espionando ${nomeDe(p.alvo)}…`;
      case 'troca':
        return `${nomeDe(p.ator)} escolhe a carta para trocar…`;
      default:
        return '';
    }
  }

  function previaAcao(a, ganho) {
    document.querySelectorAll('.previa-moeda').forEach((x) => x.remove());
    document.querySelectorAll('.jogador.ameacado').forEach((x) => x.classList.remove('ameacado'));
    $('#tesouro')?.classList.remove('previa');
    if (!a || !a.habilitada) return;
    const ouro = document.querySelector('#minha-area .ouro');
    const delta = ganho ? `+${ganho}` : a.custo ? `−${a.custo}` : '';
    if (ouro && delta) ouro.append(el('span', 'previa-moeda ' + (ganho ? 'ganho' : 'perda'), delta));
    if (delta) $('#tesouro')?.classList.add('previa');
    if (a.alvo) document.querySelectorAll('#oponentes .jogador:not(.eliminado)').forEach((x) => x.classList.add('ameacado'));
  }

  function responder(tipo, papel) {
    socket.emit('resposta', { tipo, papel, etapa: estado.pendente.etapa });
  }

  function renderPainel() {
    const painel = $('#painel');
    painel.replaceChildren();
    if (estado.fase === 'fim') return;
    if (!eu().vivo) {
      painel.append(el('div', 'dica', 'Você foi banido da corte. Acompanhe o fim da partida.'));
      return;
    }
    if (selecionandoAlvo) {
      painel.append(el('div', 'dica', `Clique num adversário para usar ${nomeAcao(selecionandoAlvo)}.`));
      painel.append(botao('Cancelar', 'secundario', () => { selecionandoAlvo = null; render(); }));
      return;
    }
    if (estado.acoes) {
      painel.append(el('div', 'dica', 'Sua vez! Escolha uma ação.'));
      const grade = el('div', 'grade-acoes');
      for (const a of estado.acoes) {
        const info = J.acoes[a.acao];
        const b = el('button', 'botao-acao' + (a.alega ? ' de-personagem' : ''));
        b.disabled = !a.habilitada;
        b.title = a.motivo || info.descricao;
        b.append(imagem(info.icone, 'icone-acao'), el('span', 'nome-acao', info.nome));
        const detalhes = [a.custo ? `${a.custo} moedas` : null, a.alega ? nomeCarta(a.alega) : 'Geral'].filter(Boolean).join(' · ');
        b.append(el('span', 'sub-acao', a.habilitada ? detalhes : a.motivo || detalhes));
        if (a.alega) {
          b.dataset.papel = a.alega;
          const tenho = eu().cartas.some((c) => !c.revelada && c.papel === a.alega);
          b.append(el('span', 'selo-blefe ' + (tenho ? 'tenho' : 'blefe'), tenho ? '✓ Você tem' : 'Blefe'));
        }
        const ganho = { tributo: 1, coleta: 2, decreto: 3, investimento: 1 }[a.acao];
        b.onmouseenter = b.onfocus = () => previaAcao(a, ganho);
        b.onmouseleave = b.onblur = () => previaAcao(null);
        b.onclick = () => {
          if (a.alvo) {
            selecionandoAlvo = a.acao;
            render();
          } else {
            socket.emit('acao', { acao: a.acao });
          }
        };
        grade.append(b);
      }
      painel.append(grade);
      return;
    }
    if (estado.opcoes) {
      const p = estado.pendente;
      const pergunta = p.bloqueio
        ? `${nomeDe(p.bloqueio.jogador)} bloqueou como ${nomeCarta(p.bloqueio.papel)}. Você acredita?`
        : `${nomeDe(p.ator)} usou ${nomeAcao(p.acao)}${p.alvo ? (p.alvo === estado.eu ? ' contra você' : ` contra ${nomeDe(p.alvo)}`) : ''}. O que você faz?`;
      painel.append(el('div', 'dica', pergunta));
      const linha = el('div', 'linha-respostas');
      linha.append(botao('Deixar passar', 'secundario', () => responder('passar'), J.icones.passar));
      if (estado.opcoes.duvidar) {
        linha.append(botao('Duvido!', 'perigo', () => responder('duvidar'), J.icones.duvidar));
      }
      for (const papel of estado.opcoes.bloquear) {
        linha.append(botao(`Bloquear como ${nomeCarta(papel)}`, 'escudo', () => responder('bloquear', papel), J.icones.bloquear));
      }
      painel.append(linha);
      return;
    }
    painel.append(el('div', 'dica espera', textoEspera()));
  }

  function abrirModal(chave, construir) {
    const m = $('#modal');
    m.classList.remove('oculto');
    if (chave === chaveModal) return;
    chaveModal = chave;
    const caixa = $('#modal-caixa');
    caixa.replaceChildren();
    construir(caixa);
    if (chave !== 'fim|' + estado?.vencedor) som('pergaminhoAbre');
    caixa.classList.remove('entrar');
    void caixa.offsetWidth;
    caixa.classList.add('entrar');
  }

  function fecharModal() {
    chaveModal = null;
    $('#modal').classList.add('oculto');
  }

  function motivoPerda() {
    const ultimo = [...estado.log].reverse().find((l) => !/escolhe|perdeu/.test(l.texto));
    if (!ultimo) return '';
    const div = document.createElement('div');
    div.append(formatar(ultimo.texto));
    return div.textContent.endsWith('.') ? div.textContent : div.textContent + '.';
  }

  function escolherMinhaCarta(caixa, titulo, texto, evento) {
    caixa.append(el('h2', null, titulo), el('p', null, texto));
    const linha = el('div', 'cartas escolha');
    eu().cartas.forEach((c, i) => {
      if (c.revelada) return;
      const carta = renderCarta(c, estado.eu, i, true);
      carta.classList.add('clicavel');
      tornarBotao(carta, `Escolher ${nomeCarta(c.papel)}`);
      carta.onclick = () => socket.emit(evento, { indice: i });
      linha.append(carta);
    });
    caixa.append(linha);
  }

  function renderModal() {
    const p = estado.pendente;
    const f = estado.fase;
    if (f === 'perda' && estado.perda?.jogador === estado.eu) {
      return abrirModal('perda', (c) => escolherMinhaCarta(c, 'Perca uma influência', `${motivoPerda()} Escolha qual carta revelar.`, 'perder'));
    }
    if (f === 'duelo' && p?.alvo === estado.eu) {
      return abrirModal('duelo', (c) => {
        c.append(el('h2', null, 'Duelo!'), el('p', null, `${nomeDe(p.ator)} desafiou você. Pague 4 moedas ou perca uma influência.`));
        const linha = el('div', 'linha-respostas');
        const pagar = botao('Pagar 4 moedas', '', () => socket.emit('duelo', { escolha: 'pagar' }), J.iconeMoeda);
        pagar.disabled = eu().moedas < 4;
        if (pagar.disabled) pagar.title = 'Você não tem 4 moedas.';
        linha.append(pagar);
        linha.append(botao('Perder influência', 'perigo', () => socket.emit('duelo', { escolha: 'perder' }), J.acoes.duelo.icone));
        c.append(linha);
      });
    }
    if (f === 'espionagem' && p?.ator === estado.eu && p.espiada) {
      return abrirModal('espionagem', (c) => {
        c.append(el('h2', null, 'Espionagem'), el('p', null, `Uma das cartas de ${nomeDe(p.alvo)} é:`));
        const carta = renderCarta({ papel: p.espiada, revelada: false }, 'espiada', 0, true);
        carta.classList.add('virar');
        c.append(carta);
        const linha = el('div', 'linha-respostas');
        linha.append(botao('Obrigar a trocar', '', () => socket.emit('espiao', { forcar: true })));
        linha.append(botao('Deixar como está', 'secundario', () => socket.emit('espiao', { forcar: false })));
        c.append(linha);
      });
    }
    if (f === 'troca' && p?.ator === estado.eu) {
      return abrirModal('troca', (c) => escolherMinhaCarta(c, 'Troca do Bobo', `Escolha a carta que vai para ${nomeDe(p.alvo)}.`, 'troca'));
    }
    if (f === 'fim') {
      if (!fimDesde) fimDesde = Date.now();
      const espera = efeitosAtivos() ? 2600 - (Date.now() - fimDesde) : 0;
      if (espera > 0) {
        clearTimeout(timerFim);
        timerFim = setTimeout(() => estado?.fase === 'fim' && renderModal(), espera);
        return fecharModal();
      }
      return abrirModal('fim|' + estado.vencedor, (c) => {
        c.classList.add('vitoria');
        c.append(imagem(J.icones.coroa, 'coroa-vitoria'));
        const venci = estado.vencedor === estado.eu;
        c.append(el('h2', null, venci ? 'Você conquistou o trono!' : `${nomeDe(estado.vencedor)} conquistou o trono!`));
        if (estado.duracao) c.append(el('p', 'duracao', `Partida de ${Math.max(1, Math.round(estado.duracao / 60000))} min`));
        c.append(resumoFinal());
        const linha = el('div', 'linha-respostas');
        if (estado.anfitriao === estado.eu) linha.append(botao('Nova partida', '', () => socket.emit('reiniciar')));
        else linha.append(el('p', null, 'Aguardando o anfitrião começar outra partida…'));
        linha.append(botao('Sair', 'secundario', sair));
        c.append(linha);
      });
    }
    fimDesde = null;
    fecharModal();
  }

  function resumoFinal() {
    const st = estado.stats || {};
    const caixa = el('div', 'resumo');
    const premios = [
      ['Mestre da Verdade', 'provou', (n) => `provou a carta ${n}×`],
      ['Olho de Águia', 'duvidasCertas', (n) => `${n} dúvida(s) certeira(s)`],
      ['Carrasco da Corte', 'tiradas', (n) => `tirou ${n} influência(s)`],
      ['Tesoureiro', 'moedas', (n) => `ganhou ${n} moedas`],
      ['Muralha', 'bloqueios', (n) => `${n} bloqueio(s)`],
      ['Pego no Pulo', 'blefesPegos', (n) => `pego blefando ${n}×`],
    ];
    const lista = el('div', 'premios');
    for (const [titulo, campo, texto] of premios) {
      const melhor = estado.jogadores.map((j) => [j, st[j.id]?.[campo] ?? 0]).sort((a, b) => b[1] - a[1])[0];
      if (!melhor || melhor[1] <= 0) continue;
      const p = el('div', 'premio');
      p.append(el('b', null, titulo), el('span', null, `${melhor[0].nome}: ${texto(melhor[1])}`));
      lista.append(p);
    }
    if (lista.children.length) caixa.append(lista);
    const mesa = el('div', 'cartas-finais');
    for (const j of estado.jogadores) {
      const linha = el('div', 'final-jogador' + (j.id === estado.vencedor ? ' vencedor' : ''));
      linha.append(el('span', 'final-nome', j.nome));
      const cs = el('div', 'cartas');
      j.cartas.forEach((c, i) => cs.append(renderCarta(c, 'final-' + j.id, i, false)));
      linha.append(cs);
      mesa.append(linha);
    }
    caixa.append(el('h3', null, 'As cartas de todos'), mesa);
    return caixa;
  }

  function formatar(texto) {
    const frag = document.createDocumentFragment();
    let ultimo = 0;
    const re = /\{(acao|carta|j):([^}]+)\}/g;
    let m;
    while ((m = re.exec(texto))) {
      frag.append(texto.slice(ultimo, m.index));
      const [, tipo, valor] = m;
      const nome = tipo === 'acao' ? nomeAcao(valor) : tipo === 'carta' ? nomeCarta(valor) : nomeDe(valor);
      frag.append(el('b', 't-' + tipo, nome));
      ultimo = m.index + m[0].length;
    }
    frag.append(texto.slice(ultimo));
    return frag;
  }

  function renderLog() {
    const lista = $('#log-lista');
    const noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
    lista.replaceChildren();
    for (const item of estado.log) {
      const li = el('li', item.id > ultimoLog ? 'novo' : '');
      li.append(formatar(item.texto));
      lista.append(li);
    }
    ultimoLog = estado.log.at(-1)?.id ?? 0;
    if (noFim) lista.scrollTop = lista.scrollHeight;
  }

  function abrirGuia() {
    const caixa = $('#guia-caixa');
    caixa.replaceChildren();
    caixa.append(el('h2', null, 'Como jogar'));
    const ul = el('ul', 'regras');
    J.regrasResumo.forEach((r) => ul.append(el('li', null, r)));
    caixa.append(ul, el('h3', null, 'Personagens'));
    const grade = el('div', 'grade-guia');
    const emJogo = estado?.personagens;
    for (const [papel, info] of Object.entries(J.cartas).filter(([p]) => !emJogo || emJogo.includes(p))) {
      const item = el('div', 'item-guia');
      item.append(renderCarta({ papel, revelada: false }, 'guia', papel, false));
      const t = el('div');
      t.append(el('h4', null, info.nome), el('p', null, `${info.acao}: ${info.descricao}`), el('p', 'bloq', info.bloqueio));
      item.append(t);
      grade.append(item);
    }
    caixa.append(grade, el('h3', null, 'Ações gerais (qualquer um)'));
    const gerais = el('div', 'grade-guia');
    for (const a of ['tributo', 'coleta', 'traicao']) {
      const info = J.acoes[a];
      const item = el('div', 'item-guia');
      item.append(imagem(info.icone, 'icone-acao'));
      const t = el('div');
      t.append(el('h4', null, info.nome), el('p', null, info.descricao));
      item.append(t);
      gerais.append(item);
    }
    caixa.append(gerais, botao('Fechar', '', () => $('#guia').classList.add('oculto')));
    $('#guia').classList.remove('oculto');
  }

  function sonsDeSala(antes, depois) {
    if (!antes || antes.codigo !== depois.codigo || depois.fase !== 'lobby' || antes.fase !== 'lobby') return;
    if (depois.jogadores.length > antes.jogadores.length) som('entrou');
    else if (depois.jogadores.length < antes.jogadores.length) som('saiu');
    else if (JSON.stringify(antes.config) !== JSON.stringify(depois.config)) som('configurar');
  }

  function abrirCortinas() {
    const c = $('#cortinas');
    if (J.efeitosEspeciais === false) return;
    som('cortina');
    c.classList.remove('abrir');
    void c.offsetWidth;
    c.classList.add('abrir');
  }

  let ritmoBatida = 0;
  function tensao() {
    if (!estado || estado.fase === 'lobby' || estado.fase === 'fim') return 0;
    const restante = prazoLocal ? prazoLocal - Date.now() : Infinity;
    const p = estado.pendente;
    const souAlvo = p?.alvo === estado.eu && ['resposta', 'respostaBloqueio', 'duelo', 'perda'].includes(estado.fase);
    const devoPerder = estado.fase === 'perda' && estado.perda?.jogador === estado.eu;
    const ameacado = souAlvo || devoPerder || (estado.fase === 'duelo' && p?.alvo === estado.eu);
    if ((ameacado || selecionandoAlvo || estado.opcoes) && restante < 6000) return 3;
    if (ameacado) return 2;
    if (selecionandoAlvo) return 1;
    return 0;
  }

  function controlarBatida() {
    const nivel = tensao();
    const finalDuelo = estado && estado.fase !== 'fim' && estado.fase !== 'lobby' && estado.jogadores.filter((x) => x.vivo).length === 2;
    window.Sons.tensao(Math.max(nivel, finalDuelo ? 1 : 0));
    if (nivel === ritmoBatida) return;
    ritmoBatida = nivel;
    clearInterval(batida);
    batida = null;
    if (!nivel) return;
    const forte = nivel >= 2;
    const bater = () => som(forte ? 'batidaForte' : 'batida');
    bater();
    batida = setInterval(bater, [0, 1000, 800, 520][nivel]);
  }
  setInterval(controlarBatida, 500);

  function sonsDeEstado(antes, depois) {
    if (!antes || depois.fase === 'lobby') return;
    if (antes.fase === 'lobby' || (antes.fase === 'fim' && depois.fase !== 'fim')) {
      abrirCortinas();
      setTimeout(() => {
        Efeitos.embaralhar(null, false);
        som('embaralhar');
      }, 1300);
      return;
    }
    let ganho = false;
    let perda = false;
    let virou = false;
    for (const j of depois.jogadores) {
      const a = antes.jogadores.find((x) => x.id === j.id);
      if (!a) continue;
      if (j.moedas > a.moedas) ganho = true;
      if (j.moedas < a.moedas) perda = true;
      j.cartas.forEach((c, i) => {
        const ca = a.cartas[i];
        if (ca && !c.revelada && c.papel && ca.papel && c.papel !== ca.papel) virou = true;
      });
    }
    if (!efeitosAtivos()) {
      if (ganho) som('moedaGanho');
      else if (perda) som('moedaPerda');
    }
    if (virou) setTimeout(() => som('virar'), 120);
    if (depois.vez !== antes.vez && depois.vez !== depois.eu && depois.fase === 'acao') som('vezOutro');
    if (depois.log.length && antes.log.length && depois.log.at(-1).id !== antes.log.at(-1).id && Date.now() - ultimaEscrita > 400) {
      ultimaEscrita = Date.now();
      setTimeout(() => som('escrever'), 150);
    }
    const minhaVezAgora = depois.acoes && !antes.acoes;
    if (minhaVezAgora) {
      setTimeout(() => som('suaVez'), 250);
      Efeitos.faixa('Sua vez!');
    }
    const precisoEscolher = (e) => !!e.opcoes || (e.fase === 'perda' && e.perda?.jogador === e.eu)
      || (e.fase === 'duelo' && e.pendente?.alvo === e.eu);
    if (precisoEscolher(depois) && !precisoEscolher(antes)) setTimeout(() => som('atencao'), 200);
  }

  function animarDiferencas(antes, depois) {
    if (!antes || depois.fase === 'lobby') return;
    if (antes.fase === 'lobby' || (antes.fase === 'fim' && depois.fase !== 'fim')) {
      document.querySelectorAll('#tela-jogo .carta').forEach((c, i) => {
        c.style.setProperty('--atraso', `${i * 70}ms`);
        c.classList.add('distribuir');
      });
      return;
    }
    voarMoedas(antes, depois);
    for (const j of depois.jogadores) {
      const a = antes.jogadores.find((x) => x.id === j.id);
      if (!a) continue;
      const delta = j.moedas - a.moedas;
      if (delta) {
        moedaFlutuante(j.id, delta);
        Efeitos.contar(document.querySelector(`#tela-jogo .jogador[data-id="${j.id}"] .qtd`), a.moedas, j.moedas, delta > 0 ? 550 : 0);
      }
      j.cartas.forEach((c, i) => {
        const ca = a.cartas[i];
        if (!ca) return;
        const mudou = c.revelada !== ca.revelada || (c.papel && ca.papel && c.papel !== ca.papel);
        if (mudou) document.querySelector(`#tela-jogo [data-chave="${j.id}:${i}"]`)?.classList.add('virar');
      });
    }
  }

  function voarMoedas(antes, depois) {
    const ganhos = [];
    const perdas = [];
    for (const j of depois.jogadores) {
      const a = antes.jogadores.find((x) => x.id === j.id);
      if (!a) continue;
      const d = j.moedas - a.moedas;
      if (d > 0) ganhos.push({ id: j.id, qtd: d });
      if (d < 0) perdas.push({ id: j.id, qtd: -d });
    }
    for (const g of ganhos) {
      for (const p of perdas) {
        const n = Math.min(g.qtd, p.qtd);
        if (n > 0) {
          Efeitos.moedas(p.id, g.id, n);
          g.qtd -= n;
          p.qtd -= n;
        }
      }
      if (g.qtd > 0) Efeitos.moedas(null, g.id, g.qtd);
    }
    for (const p of perdas) if (p.qtd > 0) Efeitos.moedas(p.id, null, p.qtd);
  }

  function moedaFlutuante(id, delta) {
    const alvo = document.querySelector(`#tela-jogo .jogador[data-id="${id}"] .ouro`);
    if (!alvo) return;
    alvo.classList.add('pulsar');
    setTimeout(() => alvo.classList.remove('pulsar'), 600);
    const f = el('span', 'flutuante ' + (delta > 0 ? 'ganho' : 'perda'), (delta > 0 ? '+' : '') + delta);
    alvo.append(f);
    f.addEventListener('animationend', () => f.remove());
  }

  const EFEITOS = {
    duvido: { texto: 'Duvido!', cls: 'vermelho', icone: () => J.icones.duvidar },
    bloqueio: { texto: 'Bloqueio!', cls: 'azul', icone: () => J.icones.bloquear },
    verdade: { texto: 'Verdade!', cls: 'dourado' },
    blefe: { texto: 'Blefe!', cls: 'vermelho' },
    troca: { texto: 'Troca!', cls: 'roxo', icone: () => J.acoes.troca.icone },
    absolvicao: { texto: 'Absolvido!', cls: 'dourado', icone: () => J.acoes.absolvicao.icone },
    vitoria: { texto: 'Vitória!', cls: 'dourado' },
  };

  const ESPECIAIS = {
    // Espera a cena da declaração (sombra e "Traição") ser lida antes da facada.
    traicao: (ef) => setTimeout(() => { som('facada'); Cinema.traicao(ef.alvo); voz('argh', ef.alvo, 0.75); }, 1400),
    duelo: (ef) => { som('espadas'); Cinema.duelo(ef.jogador, ef.alvo); setTimeout(() => som('espadas'), 650); },
    decreto: (ef) => { som('pergaminho'); Cinema.decreto(ef.jogador); setTimeout(() => som('gongo'), 950); voz('haha', ef.jogador, 1.1); },
    espionar: (ef) => { som('espiar'); Cinema.espionar(ef.alvo); },
    investimento: (ef) => { som('bau'); voz('hehe', ef.jogador, 0.5); Cinema.investimento(ef.jogador); },
    tributo: (ef) => { som('moedaGanho'); Cinema.brilho(ef.jogador, 8); },
    coleta: (ef) => { som('moedaGanho'); Cinema.brilho(ef.jogador, 14); },
  };

  function perfilVoz(id, atraso = 0) {
    const j = estado?.jogadores.find((x) => x.id === id);
    const nome = j?.nome ?? '';
    let h = 0;
    for (const ch of id || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const feminina = /^(lady|dama|rainha|princesa|duquesa|condessa)/i.test(nome) || (!j?.bot && h % 2 === 0);
    const base = feminina ? 195 + (h % 45) : 98 + (h % 40);
    return { tom: base * (0.94 + Math.random() * 0.12), atraso };
  }
  const voz = (fala, id, atraso) => window.Sons.voz(fala, perfilVoz(id, atraso));

  function efeitosEspeciais(ef) {
    const eu = estado?.eu;
    switch (ef.tipo) {
      case 'duvido': voz('hm', ef.jogador, 0.05); break;
      case 'verdade': voz('ha', ef.jogador, 0.1); break;
      case 'blefe': voz('argh', ef.jogador, 0.1); break;
      case 'bloqueio': voz('nanana', ef.jogador, 0.15); break;
      case 'perdeu': voz(['ai', 'argh', 'oh'][Math.floor(Math.random() * 3)], ef.jogador, 0.05); som('chama'); break;
      case 'banido': voz('nao', ef.jogador, 0.6); Efeitos.desmoronar(ef.jogador); break;
      case 'vitoria': voz('rarara', ef.jogador, 0.5); break;
      case 'resolvida': if (ef.acao === 'espionar') voz('oh', ef.alvo, 0.4); break;
      case 'acao':
        if (!['tributo', 'coleta'].includes(ef.acao)) Cinema.cena({ acao: ef.acao, ator: nomeDe(ef.jogador), alvo: ef.alvo && nomeDe(ef.alvo), atorId: ef.jogador, alvoId: ef.alvo });
        if (ef.acao === 'traicao') { som('batidaForte'); setTimeout(() => som('batidaForte'), 700); }
        if (ef.alvo) {
          Efeitos.investida(ef.jogador, ef.alvo);
          voz(ef.acao === 'traicao' ? 'grr' : ef.acao === 'duelo' ? 'ha' : 'hm', ef.jogador, 0.1);
          voz('ahn', ef.alvo, 0.65);
        } else if (ef.acao === 'coleta') voz('hehe', ef.jogador, 0.3);
        break;
      case 'bloqueioMantido': voz('hehe', ef.jogador, 0.2); break;
      case 'tempoEsgotado': voz('hmpf', ef.jogador, 0.3); break;
      case 'troca': if (ef.alvo) voz('hmpf', ef.alvo, 0.8); break;
      case 'absolvicao': voz('ufa', ef.jogador, 0.4); break;
    }
    switch (ef.tipo) {
      case 'resolvida': return ESPECIAIS[ef.acao]?.(ef);
      case 'banido': som(ef.jogador === eu ? 'banidoEu' : 'banido'); Efeitos.hitstop(140); return Efeitos.banido(ef.jogador);
      case 'vitoria':
        Efeitos.coroar(ef.jogador);
        Efeitos.fogos(ef.jogador === eu ? 9 : 4);
        return ef.jogador === eu && Efeitos.confete();
      case 'duvido':
        Efeitos.raio(ef.jogador, ef.alvo);
        return Efeitos.flash('rgba(220,235,255,.3)', 300);
      case 'bloqueio': return Efeitos.escudo(ef.jogador);
      case 'blefe': return Efeitos.flash('rgba(214,69,69,.3)');
      case 'verdade': {
        const c = Efeitos.centro(ef.jogador);
        return Efeitos.particulas(c.x, c.y, { qtd: 20, distancia: 100 });
      }
      case 'perdeu':
        Efeitos.queimar(ef.jogador, ef.indice);
        return ef.jogador === eu ? Efeitos.flash() : Efeitos.tremerTela(4);
      case 'troca': return ef.alvo && Cinema.troca(ef.jogador, ef.alvo);
      case 'absolvicao': return Cinema.absolvicao(ef.jogador);
      case 'embaralhar': som('embaralhar'); return Efeitos.embaralhar(ef.jogador, ef.devolve);
    }
  }

  function mostrarEfeito(ef) {
    if (document.hidden) return;
    if (ef.tipo === 'vitoria') som(ef.jogador === estado?.eu ? 'vitoria' : 'derrota');
    else if (ef.tipo === 'acao') som('acao_' + ef.acao);
    else if (ef.tipo === 'tempoEsgotado' || ef.tipo === 'evento') som('gongo');
    else if (ef.tipo === 'reacao') { Cinema.reacao(ef.jogador, ef.reacao); return som('hover'); }
    else if (!['resolvida', 'banido', 'embaralhar'].includes(ef.tipo)) som(ef.tipo);
    if (ef.tipo === 'evento') {
      Cinema.evento(ef);
      return setTimeout(() => {
        for (const x of ef.jogadores || []) voz(x.delta > 0 ? 'haha' : 'hmpf', x.id, Math.random() * 0.4);
      }, 1500);
    }
    try {
      efeitosEspeciais(ef);
    } catch (e) {
      console.warn('Efeito falhou:', ef.tipo, e);
    }
    if (ef.tipo === 'acao') return;
    if (ef.tipo === 'perdeu') {
      const d = document.querySelector(`#tela-jogo .jogador[data-id="${ef.jogador}"]`);
      d?.classList.add('tremer');
      setTimeout(() => d?.classList.remove('tremer'), 500);
      return;
    }
    const conf = EFEITOS[ef.tipo];
    if (!conf) return;
    const origem = document.querySelector(`#tela-jogo .jogador[data-id="${ef.jogador}"]`) || $('#anuncio');
    const r = origem.getBoundingClientRect();
    const c = el('div', 'carimbo ' + conf.cls);
    if (conf.icone) c.append(imagem(conf.icone(), 'carimbo-icone'));
    c.append(el('span', null, conf.texto));
    c.style.left = `${r.left + r.width / 2}px`;
    c.style.top = `${r.top + r.height / 2}px`;
    $('#efeitos').append(c);
    c.addEventListener('animationend', () => c.remove());
  }

  const decidindoAgora = () => estado && estado.fase !== 'fim' && (estado.acoes || estado.opcoes || !$('#modal').classList.contains('oculto'));

  setInterval(() => {
    const barra = $('#cronometro-barra');
    const texto = $('#cronometro-texto');
    if (!prazoLocal || !prazoTotal) {
      barra.style.width = '0%';
      texto.textContent = '';
      return;
    }
    const resta = Math.max(0, prazoLocal - Date.now());
    const segundo = Math.ceil(resta / 1000);
    const decidindo = estado && (estado.acoes || estado.opcoes || $('#modal').classList.contains('oculto') === false);
    if (decidindo && resta > 0 && segundo <= 5 && segundo !== ultimoTique) {
      ultimoTique = segundo;
      som('tique');
    }
    barra.style.width = `${(resta / prazoTotal) * 100}%`;
    barra.classList.toggle('urgente', resta < 5000);
    document.body.classList.toggle('pressa', !!decidindoAgora() && resta > 0 && resta < 5000);
    texto.textContent = `${Math.ceil(resta / 1000)}s`;
  }, 200);
})();
