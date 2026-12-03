const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');
const R = require('./regras');
const Bots = require('./bots');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const servidor = http.createServer(app);
const io = new Server(servidor);
const PORTA = process.env.PORT || 3000;
const VELOCIDADE_BOTS = Number(process.env.VELOCIDADE_BOTS) || 1;

const salas = new Map();

function embaralhar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}

function gerarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let codigo;
  do {
    codigo = Array.from({ length: 4 }, () => letras[crypto.randomInt(letras.length)]).join('');
  } while (salas.has(codigo));
  return codigo;
}

const ativo = (s, papel) => s.config.ativos.includes(papel);
const bloqueadores = (s, def) => def.bloqueadoPor.filter((p) => ativo(s, p));
const copias = (s, papel) => s.config.copias[papel] ?? 3;

function configPadrao() {
  return { ativos: [...R.PERSONAGENS_ATIVOS], copias: { ...R.COPIAS }, cartasPorJogador: R.CARTAS_POR_JOGADOR, dificuldade: 'normal', eventos: true };
}

function configurar(s, j, nova) {
  if (s.fase !== 'lobby') return 'A partida já começou.';
  if (s.anfitriao !== j.id) return 'Só o anfitrião pode mudar a configuração.';
  const todos = Object.keys(R.COPIAS);
  const ativos = Array.isArray(nova.ativos) ? todos.filter((p) => nova.ativos.includes(p)) : s.config.ativos;
  if (ativos.length < 2) return 'Deixe pelo menos 2 personagens no jogo.';
  const copiasNovas = {};
  for (const p of todos) {
    const n = Math.round(Number(nova.copias?.[p] ?? s.config.copias[p]));
    copiasNovas[p] = Math.min(Math.max(Number.isFinite(n) ? n : 3, 1), 6);
  }
  const cartas = Math.round(Number(nova.cartasPorJogador ?? s.config.cartasPorJogador));
  const dificuldade = Object.hasOwn(Bots.PERFIS, nova.dificuldade) ? nova.dificuldade : s.config.dificuldade ?? 'normal';
  const eventos = typeof nova.eventos === 'boolean' ? nova.eventos : s.config.eventos !== false;
  s.config = { ativos, copias: copiasNovas, cartasPorJogador: Math.min(Math.max(Number.isFinite(cartas) ? cartas : 2, 1), 4), dificuldade, eventos };
}

const vivo = (j) => j.cartas.some((c) => !c.revelada);
const ocultas = (j) => j.cartas.map((c, i) => ({ c, i })).filter((x) => !x.c.revelada);
const buscar = (s, id) => s.jogadores.find((j) => j.id === id);
const sortear = (lista) => lista[crypto.randomInt(lista.length)];

function estat(s, id) {
  s.stats ??= {};
  return (s.stats[id] ??= { moedas: 0, duvidasCertas: 0, duvidasErradas: 0, blefesPegos: 0, provou: 0, tiradas: 0, baniu: 0, bloqueios: 0, acoes: 0 });
}
const ganhou = (s, id, n) => { if (n > 0) estat(s, id).moedas += n; };

function registrar(s, texto) {
  s.log.push({ id: ++s.seq, texto });
  if (s.log.length > 80) s.log.shift();
}

function efeito(s, tipo, dados = {}) {
  io.to(s.codigo).emit('efeito', { tipo, ...dados });
}

function limparTimer(s) {
  clearTimeout(s.timer);
  s.timer = null;
  s.prazo = null;
  s.prazoTotal = null;
}

function definirTimer(s, ms, aoExpirar) {
  limparTimer(s);
  s.prazo = Date.now() + ms;
  s.prazoTotal = ms;
  s.timer = setTimeout(() => {
    s.timer = null;
    s.prazo = null;
    try {
      aoExpirar();
    } catch (e) {
      console.error(e);
    }
    emitir(s);
  }, ms);
}

function acoesDisponiveis(s, j) {
  return Object.entries(R.ACOES).filter(([, def]) => !def.alega || ativo(s, def.alega)).map(([acao, def]) => {
    let motivo = null;
    if (j.moedas >= R.TRAICAO_OBRIGATORIA && acao !== 'traicao') {
      motivo = `Com ${R.TRAICAO_OBRIGATORIA} ou mais moedas a Traição é obrigatória.`;
    } else if (j.moedas < def.custo) {
      motivo = `Precisa de ${def.custo} moedas.`;
    } else if (acao === 'absolvicao' && !j.cartas.some((c) => c.revelada)) {
      motivo = 'Você ainda não perdeu nenhuma influência.';
    } else if (acao === 'absolvicao' && (j.absolvicoes ?? 0) >= R.ABSOLVICOES_POR_JOGADOR) {
      motivo = 'Você já foi absolvido nesta partida.';
    }
    return { acao, custo: def.custo, alvo: def.alvo, alega: def.alega, habilitada: !motivo, motivo };
  });
}

function opcoesResposta(s, id) {
  const p = s.pendente;
  if (!p || !p.aptos.includes(id) || p.respostas[id]) return null;
  if (s.fase === 'respostaBloqueio') return { duvidar: true, bloquear: [] };
  if (s.fase !== 'resposta') return null;
  const def = R.ACOES[p.acao];
  const podeBloquear = bloqueadores(s, def).length > 0 && (def.qualquerUmBloqueia || p.alvo === id);
  return { duvidar: !!p.alega && !p.desafioFeito, bloquear: podeBloquear ? bloqueadores(s, def) : [] };
}

function visao(s, meuId) {
  const p = s.pendente;
  const eu = buscar(s, meuId);
  const minhaVez = s.fase === 'acao' && s.jogadores[s.vez]?.id === meuId;
  return {
    codigo: s.codigo,
    personagens: s.config.ativos,
    config: s.config,
    fase: s.fase,
    eu: meuId,
    anfitriao: s.anfitriao,
    vez: s.fase === 'lobby' ? null : s.jogadores[s.vez]?.id ?? null,
    vencedor: s.vencedor,
    baralho: s.baralho.length,
    restante: s.prazo ? Math.max(0, s.prazo - Date.now()) : null,
    total: s.prazoTotal,
    jogadores: s.jogadores.map((j) => ({
      id: j.id,
      nome: j.nome,
      moedas: j.moedas,
      investimento: j.investimento,
      conectado: !!j.socketId || !!j.bot,
      bot: !!j.bot,
      vivo: s.fase === 'lobby' || vivo(j),
      cartas: j.cartas.map((c) => ({ revelada: c.revelada, papel: c.revelada || j.id === meuId || s.fase === 'fim' ? c.papel : null })),
    })),
    pendente: p
      ? {
          acao: p.acao,
          ator: p.ator,
          alvo: p.alvo,
          alega: p.alega,
          bloqueio: p.bloqueio,
          aptos: p.aptos,
          respondidos: Object.keys(p.respostas),
          etapa: p.etapa ?? 0,
          espiada: p.ator === meuId && p.espiada ? p.espiada.papel : null,
        }
      : null,
    perda: s.perda ? { jogador: s.perda.jogador } : null,
    acoes: minhaVez ? acoesDisponiveis(s, eu) : null,
    opcoes: opcoesResposta(s, meuId),
    log: s.log.slice(-40),
    stats: s.fase === 'fim' ? s.stats ?? {} : null,
    duracao: s.fase === 'fim' && s.inicio ? Date.now() - s.inicio : null,
  };
}

function emitir(s) {
  for (const j of s.jogadores) {
    if (j.socketId) io.to(j.socketId).emit('estado', visao(s, j.id));
  }
  agendarBots(s);
}

function agendarBots(s) {
  for (const bot of s.jogadores.filter((j) => j.bot)) {
    const chave = `${s.fase}:${s.pendente?.etapa ?? ''}:${s.vez}:${s.perda?.jogador ?? ''}:${s.pendente?.respostas?.[bot.id] ?? ''}`;
    if (bot.timerBot && bot.chaveBot === chave) continue;
    clearTimeout(bot.timerBot);
    bot.timerBot = null;
    bot.chaveBot = chave;
    if (!salas.has(s.codigo) || !s.jogadores.some((x) => x.socketId)) continue;
    const decisao = Bots.decidir(s, bot, { acoesDisponiveis, opcoesResposta });
    if (!decisao) continue;
    const espera = Bots.espera(decisao) / VELOCIDADE_BOTS;
    bot.timerBot = setTimeout(() => {
      bot.timerBot = null;
      if (!salas.has(s.codigo)) return;
      try {
        executarBot(s, bot);
      } catch (e) {
        console.error(e);
      }
      emitir(s);
    }, espera);
  }
}

function executarBot(s, bot) {
  const d = Bots.decidir(s, bot, { acoesDisponiveis, opcoesResposta });
  if (!d) return;
  switch (d.tipo) {
    case 'acao': return declarar(s, bot, d.acao, d.alvo);
    case 'resposta': return responder(s, bot, d.resposta, d.papel, s.pendente.etapa);
    case 'perder': return escolherPerda(s, bot, d.indice);
    case 'duelo': return escolherDuelo(s, bot, d.escolha);
    case 'espiao': return escolherEspiao(s, bot, d.forcar);
    case 'troca': return escolherTroca(s, bot, d.indice);
  }
}

function adicionarBot(s, j) {
  if (s.fase !== 'lobby') return 'A partida já começou.';
  if (s.anfitriao !== j.id) return 'Só o anfitrião pode adicionar bots.';
  if (s.jogadores.length >= R.MAX_JOGADORES) return `Sala cheia (máximo ${R.MAX_JOGADORES}).`;
  const bot = novoJogador(Bots.nomeLivre(s), null);
  bot.bot = true;
  s.jogadores.push(bot);
}

function removerBot(s, j) {
  if (s.fase !== 'lobby') return 'A partida já começou.';
  if (s.anfitriao !== j.id) return 'Só o anfitrião pode remover bots.';
  const bot = [...s.jogadores].reverse().find((x) => x.bot);
  if (!bot) return 'Não há bots na sala.';
  s.jogadores = s.jogadores.filter((x) => x !== bot);
}

function verificarVencedor(s) {
  const vivos = s.jogadores.filter(vivo);
  if (vivos.length > 1) return false;
  limparTimer(s);
  s.vencedor = vivos[0]?.id ?? null;
  s.fase = 'fim';
  s.pendente = null;
  s.perda = null;
  if (s.vencedor) {
    registrar(s, `{j:${s.vencedor}} conquistou o trono!`);
    efeito(s, 'vitoria', { jogador: s.vencedor });
  }
  return true;
}

function revelar(s, j, indice) {
  const carta = j.cartas[indice];
  carta.revelada = true;
  registrar(s, `{j:${j.id}} perdeu uma influência: {carta:${carta.papel}}.`);
  efeito(s, 'perdeu', { jogador: j.id, indice });
  const culpado = s.culpado && s.culpado !== j.id ? s.culpado : null;
  if (culpado) estat(s, culpado).tiradas++;
  if (culpado && !vivo(j)) estat(s, culpado).baniu++;
  if (j.investimento > 0 && vivo(j)) {
    registrar(s, `{j:${j.id}} perdeu o retorno do {acao:investimento}.`);
    j.investimento = 0;
  }
  if (!vivo(j)) {
    j.investimento = 0;
    registrar(s, `{j:${j.id}} foi banido da corte.`);
    efeito(s, 'banido', { jogador: j.id });
  }
}

function perderInfluencia(s, id, depois) {
  const j = buscar(s, id);
  const continuar = () => {
    if (verificarVencedor(s)) return;
    depois();
  };
  const oc = ocultas(j);
  if (oc.length === 0) return continuar();
  if (oc.length === 1) {
    revelar(s, j, oc[0].i);
    return continuar();
  }
  s.perda = { jogador: id, depois: continuar };
  s.fase = 'perda';
  definirTimer(s, R.TEMPO_ESCOLHA_MS, () => escolherPerda(s, j, sortear(ocultas(j)).i));
}

function escolherPerda(s, j, indice) {
  if (s.fase !== 'perda' || s.perda?.jogador !== j.id) return 'Não é hora de escolher.';
  if (!j.cartas[indice] || j.cartas[indice].revelada) return 'Escolha uma carta escondida.';
  limparTimer(s);
  revelar(s, j, indice);
  const depois = s.perda.depois;
  s.perda = null;
  depois();
}

function desafiar(s, acusadoId, papel, desafianteId, seVerdade, seMentira) {
  const acusado = buscar(s, acusadoId);
  limparTimer(s);
  registrar(s, `{j:${desafianteId}} duvidou que {j:${acusadoId}} tenha {carta:${papel}}.`);
  efeito(s, 'duvido', { jogador: desafianteId, alvo: acusadoId });
  const indice = acusado.cartas.findIndex((c) => !c.revelada && c.papel === papel);
  if (indice >= 0) {
    registrar(s, `{j:${acusadoId}} mostrou {carta:${papel}}! A carta volta ao baralho e ele compra outra.`);
    efeito(s, 'verdade', { jogador: acusadoId, papel });
    reagirBot(s, acusado, ['😏', '😂', '👑'], 0.55);
    reagirBot(s, buscar(s, desafianteId), ['😱', '😠'], 0.4);
    estat(s, acusadoId).provou++;
    estat(s, desafianteId).duvidasErradas++;
    Bots.lembrar(s, { tipo: 'mudouCartas', jogador: acusadoId });
    s.culpado = acusadoId;
    efeito(s, 'embaralhar', { jogador: acusadoId, devolve: true });
    s.baralho.push(papel);
    embaralhar(s.baralho);
    acusado.cartas[indice] = { papel: s.baralho.pop(), revelada: false };
    perderInfluencia(s, desafianteId, seVerdade);
  } else {
    registrar(s, `{j:${acusadoId}} estava blefando!`);
    efeito(s, 'blefe', { jogador: acusadoId });
    reagirBot(s, acusado, ['😱', '😠', '🙏'], 0.55);
    reagirBot(s, buscar(s, desafianteId), ['😏', '🤔'], 0.4);
    estat(s, acusadoId).blefesPegos++;
    estat(s, desafianteId).duvidasCertas++;
    Bots.lembrar(s, { tipo: 'blefou', jogador: acusadoId });
    s.culpado = desafianteId;
    perderInfluencia(s, acusadoId, seMentira);
  }
}

// ---------- Eventos da Corte: de tempos em tempos uma carta do destino mexe nas moedas da mesa ----------
const EVENTOS = {
  generosidade: {
    nome: 'Generosidade do Rei',
    texto: 'Quem tem menos moedas ganha 2.',
    aplicar: (vivos) => {
      const menor = Math.min(...vivos.map((j) => j.moedas));
      return vivos.filter((j) => j.moedas === menor).map((j) => [j, 2]);
    },
  },
  impostos: {
    nome: 'Cobrança de Impostos',
    texto: 'Quem tem 7 moedas ou mais paga 2 ao tesouro.',
    aplicar: (vivos) => vivos.filter((j) => j.moedas >= 7).map((j) => [j, -2]),
  },
  banquete: {
    nome: 'Banquete Real',
    texto: 'O rei celebra: todos ganham 1 moeda.',
    aplicar: (vivos) => vivos.map((j) => [j, 1]),
  },
  ladroes: {
    nome: 'Ladrões na Estrada',
    texto: 'O mais rico da corte perde 2 moedas.',
    aplicar: (vivos) => {
      const maior = Math.max(...vivos.map((j) => j.moedas));
      return maior > 0 ? vivos.filter((j) => j.moedas === maior).map((j) => [j, -Math.min(2, j.moedas)]) : [];
    },
  },
  tesouro: {
    nome: 'Tesouro Escondido',
    texto: 'Um nobre sorteado encontra 3 moedas.',
    aplicar: (vivos) => [[sortear(vivos), 3]],
  },
  peste: {
    nome: 'Peste no Castelo',
    texto: 'Remédios custam caro: todos perdem 1 moeda.',
    aplicar: (vivos) => vivos.filter((j) => j.moedas > 0).map((j) => [j, -1]),
  },
};

function talvezEvento(s) {
  if (s.config.eventos === false) return;
  s.turnos = (s.turnos ?? 0) + 1;
  const vivos = s.jogadores.filter(vivo);
  s.proximoEvento ??= vivos.length * 2 + 1;
  if (s.turnos < s.proximoEvento) return;
  s.proximoEvento = s.turnos + Math.max(4, vivos.length * 2) + crypto.randomInt(3);
  const candidatos = Object.keys(EVENTOS).filter((k) => k !== s.ultimoEvento && EVENTOS[k].aplicar(vivos).length > 0);
  if (!candidatos.length) return;
  const id = sortear(candidatos);
  s.ultimoEvento = id;
  const ev = EVENTOS[id];
  const mudancas = ev.aplicar(vivos);
  registrar(s, `Evento da Corte: ${ev.nome}. ${ev.texto}`);
  for (const [j, delta] of mudancas) {
    j.moedas = Math.max(0, j.moedas + delta);
    if (delta > 0) ganhou(s, j.id, delta);
    registrar(s, `{j:${j.id}} ${delta > 0 ? 'ganhou' : 'perdeu'} ${Math.abs(delta)} moeda${Math.abs(delta) > 1 ? 's' : ''}.`);
  }
  efeito(s, 'evento', { evento: id, nome: ev.nome, texto: ev.texto, jogadores: mudancas.map(([j, d]) => ({ id: j.id, delta: d })) });
  for (const [j, delta] of mudancas) if (j.bot) reagirBot(s, j, delta > 0 ? ['😂', '👑'] : ['😠', '😱'], 0.5);
}

// ---------- Reações rápidas (emojis) ----------
const REACOES = ['😂', '😠', '🤔', '😏', '😱', '👑', '🗡️', '🙏'];
function reagir(s, j, r) {
  if (!REACOES.includes(r)) return 'Reação desconhecida.';
  const agora = Date.now();
  if (j.ultimaReacao && agora - j.ultimaReacao < 1500) return;
  j.ultimaReacao = agora;
  efeito(s, 'reacao', { jogador: j.id, reacao: r });
}
function reagirBot(s, j, opcoes, chance = 0.35) {
  if (!j?.bot || Math.random() > chance) return;
  setTimeout(() => salas.has(s.codigo) && reagir(s, j, sortear(opcoes)), 600 + crypto.randomInt(900));
}

function comecarTurno(s) {
  talvezEvento(s);
  const j = s.jogadores[s.vez];
  if (j.investimento > 0) {
    j.moedas += j.investimento;
    ganhou(s, j.id, j.investimento);
    registrar(s, `{j:${j.id}} recebeu ${j.investimento} moedas do {acao:investimento}.`);
    j.investimento = 0;
  }
  s.fase = 'acao';
  s.pendente = null;
  definirTimer(s, ausente(j) ? R.TEMPO_AUSENTE_MS : R.TEMPO_TURNO_MS, () => acaoAutomatica(s, j));
}

function acaoAutomatica(s, j) {
  registrar(s, `{j:${j.id}} demorou demais e agiu no automático.`);
  efeito(s, 'tempoEsgotado', { jogador: j.id });
  if (j.moedas >= R.TRAICAO_OBRIGATORIA) {
    const alvo = sortear(s.jogadores.filter((x) => x.id !== j.id && vivo(x)));
    declarar(s, j, 'traicao', alvo.id);
  } else {
    declarar(s, j, 'tributo');
  }
}

function proximoTurno(s) {
  const n = s.jogadores.length;
  let i = s.vez;
  do {
    i = (i + 1) % n;
  } while (!vivo(s.jogadores[i]));
  s.vez = i;
  comecarTurno(s);
}

function fimDeTurno(s) {
  limparTimer(s);
  s.pendente = null;
  if (verificarVencedor(s)) return;
  proximoTurno(s);
}

function declarar(s, j, acao, alvoId) {
  if (s.fase !== 'acao' || s.jogadores[s.vez].id !== j.id) return 'Não é a sua vez.';
  const opcao = acoesDisponiveis(s, j).find((a) => a.acao === acao);
  if (!opcao) return 'Ação desconhecida.';
  if (!opcao.habilitada) return opcao.motivo;
  const def = R.ACOES[acao];
  let alvo = null;
  if (def.alvo) {
    alvo = buscar(s, alvoId);
    if (!alvo || alvo.id === j.id || !vivo(alvo)) return 'Escolha um adversário válido.';
  }
  limparTimer(s);
  j.moedas -= def.custo;
  s.pendente = {
    acao,
    ator: j.id,
    alvo: alvo?.id ?? null,
    alega: def.alega,
    bloqueio: null,
    respostas: {},
    aptos: [],
    desafioFeito: false,
    espiada: null,
  };
  const contra = alvo ? ` contra {j:${alvo.id}}` : '';
  const alegando = def.alega ? ` alegando ser {carta:${def.alega}}` : '';
  registrar(s, `{j:${j.id}} declarou {acao:${acao}}${contra}${alegando}.`);
  efeito(s, 'acao', { acao, jogador: j.id, alvo: alvo?.id ?? null });
  estat(s, j.id).acoes++;
  if (def.alega) Bots.lembrar(s, { tipo: 'alegou', jogador: j.id, papel: def.alega });
  if (alvo) Bots.lembrar(s, { tipo: 'atacou', jogador: j.id, alvo: alvo.id });
  if (!def.alega && bloqueadores(s, def).length === 0) return resolverAcao(s);
  abrirRespostas(s);
}

function abrirRespostas(s) {
  const p = s.pendente;
  const def = R.ACOES[p.acao];
  let aptos = s.jogadores.filter((x) => x.id !== p.ator && vivo(x)).map((x) => x.id);
  if (p.desafioFeito) {
    if (bloqueadores(s, def).length === 0) return resolverAcao(s);
    if (!def.qualquerUmBloqueia) aptos = aptos.filter((id) => id === p.alvo);
  }
  if (aptos.length === 0) return resolverAcao(s);
  p.aptos = aptos;
  p.respostas = {};
  p.etapa = (p.etapa || 0) + 1;
  s.fase = 'resposta';
  definirTimer(s, R.TEMPO_RESPOSTA_MS, () => resolverAcao(s));
}

function abrirRespostasBloqueio(s) {
  const p = s.pendente;
  p.aptos = s.jogadores.filter((x) => x.id !== p.bloqueio.jogador && vivo(x)).map((x) => x.id);
  p.respostas = {};
  p.etapa = (p.etapa || 0) + 1;
  s.fase = 'respostaBloqueio';
  definirTimer(s, R.TEMPO_RESPOSTA_MS, () => bloqueioAceito(s));
}

function bloqueioAceito(s) {
  const p = s.pendente;
  efeito(s, 'bloqueioMantido', { jogador: p.bloqueio.jogador });
  registrar(s, `O bloqueio de {j:${p.bloqueio.jogador}} foi mantido. {acao:${p.acao}} não aconteceu.`);
  fimDeTurno(s);
}

const ausente = (j) => !j.bot && !j.socketId;

function resolverAusentes(s) {
  const p = s.pendente;
  if (!p || !['resposta', 'respostaBloqueio'].includes(s.fase) || !todosResponderam(s, p)) return;
  try {
    if (s.fase === 'respostaBloqueio') bloqueioAceito(s);
    else resolverAcao(s);
  } catch (e) {
    console.error(e);
  }
}
const todosResponderam = (s, p) => p.aptos.every((id) => {
  const j = buscar(s, id);
  return p.respostas[id] || !vivo(j) || ausente(j);
});

function responder(s, j, tipo, papel, etapa) {
  const opcoes = opcoesResposta(s, j.id);
  if (!opcoes) return 'Você não precisa responder agora.';
  const p = s.pendente;
  if (etapa !== p.etapa) return 'A situação mudou, veja de novo.';

  if (tipo === 'passar') {
    p.respostas[j.id] = 'passar';
    if (!todosResponderam(s, p)) return;
    return s.fase === 'respostaBloqueio' ? bloqueioAceito(s) : resolverAcao(s);
  }

  if (tipo === 'duvidar') {
    if (!opcoes.duvidar) return 'Não há o que duvidar.';
    p.respostas[j.id] = 'duvidar';
    if (s.fase === 'respostaBloqueio') {
      return desafiar(s, p.bloqueio.jogador, p.bloqueio.papel, j.id, () => bloqueioAceito(s), () => {
        registrar(s, `O bloqueio caiu. {acao:${p.acao}} segue em frente.`);
        efeito(s, 'bloqueioCaiu', { jogador: p.bloqueio.jogador });
        resolverAcao(s);
      });
    }
    p.desafioFeito = true;
    return desafiar(s, p.ator, p.alega, j.id, () => abrirRespostas(s), () => {
      registrar(s, `{acao:${p.acao}} foi cancelada.`);
      fimDeTurno(s);
    });
  }

  if (tipo === 'bloquear') {
    if (!opcoes.bloquear.includes(papel)) return 'Esse personagem não bloqueia esta ação.';
    limparTimer(s);
    p.bloqueio = { jogador: j.id, papel };
    registrar(s, `{j:${j.id}} bloqueou {acao:${p.acao}} alegando ser {carta:${papel}}.`);
    efeito(s, 'bloqueio', { jogador: j.id, papel });
    estat(s, j.id).bloqueios++;
    Bots.lembrar(s, { tipo: 'alegou', jogador: j.id, papel });
    return abrirRespostasBloqueio(s);
  }

  return 'Resposta inválida.';
}

function resolverAcao(s) {
  limparTimer(s);
  const p = s.pendente;
  const ator = buscar(s, p.ator);
  const alvo = p.alvo ? buscar(s, p.alvo) : null;
  const alvoVivo = alvo && vivo(alvo);
  if (!vivo(ator)) return fimDeTurno(s);

  switch (p.acao) {
    case 'tributo':
      ator.moedas += 1;
      ganhou(s, ator.id, 1);
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id });
      registrar(s, `{j:${ator.id}} recebeu 1 moeda.`);
      break;
    case 'coleta':
      ator.moedas += 2;
      ganhou(s, ator.id, 2);
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id });
      registrar(s, `{j:${ator.id}} recebeu 2 moedas.`);
      break;
    case 'traicao':
      if (alvoVivo) efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id, alvo: alvo.id });
      s.culpado = ator.id;
      if (alvoVivo) return perderInfluencia(s, alvo.id, () => fimDeTurno(s));
      break;
    case 'decreto': {
      const n = s.jogadores.length;
      const inicio = s.jogadores.indexOf(ator);
      let total = 0;
      for (let k = 1; k < n && total < R.DECRETO_MAXIMO; k++) {
        const outro = s.jogadores[(inicio + k) % n];
        if (vivo(outro) && outro.moedas > 0) {
          outro.moedas -= 1;
          total += 1;
        }
      }
      const doTesouro = Math.max(0, R.DECRETO_MINIMO - total);
      ator.moedas += total + doTesouro;
      ganhou(s, ator.id, total + doTesouro);
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id });
      registrar(s, `{j:${ator.id}} recolheu ${total} moeda(s) com o {acao:decreto}${doTesouro ? ` e o tesouro completou com ${doTesouro}` : ''}.`);
      break;
    }
    case 'investimento':
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id });
      ator.moedas += R.INVESTIMENTO_IMEDIATO;
      ganhou(s, ator.id, R.INVESTIMENTO_IMEDIATO);
      ator.investimento += R.INVESTIMENTO_RETORNO;
      registrar(s, `{j:${ator.id}} investiu: +${R.INVESTIMENTO_IMEDIATO} agora e +${R.INVESTIMENTO_RETORNO} no próximo turno.`);
      break;
    case 'duelo':
      if (!alvoVivo) break;
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id, alvo: alvo.id });
      if (alvo.moedas >= R.DUELO_RESGATE) {
        s.fase = 'duelo';
        definirTimer(s, R.TEMPO_ESCOLHA_MS, () => escolherDuelo(s, alvo, 'pagar'));
        return;
      }
      s.culpado = ator.id;
      return perderInfluencia(s, alvo.id, () => fimDeTurno(s));
    case 'espionar':
      if (!alvoVivo) break;
      efeito(s, 'resolvida', { acao: p.acao, jogador: ator.id, alvo: alvo.id });
      {
        const escolhida = sortear(ocultas(alvo));
        p.espiada = { indice: escolhida.i, papel: escolhida.c.papel };
        Bots.lembrar(s, { tipo: 'espiou', jogador: ator.id, alvo: alvo.id, indice: escolhida.i, papel: escolhida.c.papel });
      }
      s.fase = 'espionagem';
      definirTimer(s, R.TEMPO_ESCOLHA_MS, () => escolherEspiao(s, ator, false));
      return;
    case 'troca':
      if (!alvoVivo) break;
      s.fase = 'troca';
      definirTimer(s, R.TEMPO_ESCOLHA_MS, () => escolherTroca(s, ator, sortear(ocultas(ator)).i));
      return;
    case 'absolvicao': {
      const indice = ator.cartas.findIndex((c) => c.revelada);
      if (indice >= 0) {
        s.baralho.push(ator.cartas[indice].papel);
        embaralhar(s.baralho);
        ator.cartas[indice] = { papel: s.baralho.pop(), revelada: false };
        ator.absolvicoes = (ator.absolvicoes ?? 0) + 1;
        Bots.lembrar(s, { tipo: 'mudouCartas', jogador: ator.id });
        registrar(s, `{j:${ator.id}} foi absolvido e recuperou uma influência.`);
        efeito(s, 'absolvicao', { jogador: ator.id });
        efeito(s, 'embaralhar', { jogador: ator.id, devolve: false });
      }
      break;
    }
  }
  fimDeTurno(s);
}

function escolherDuelo(s, j, escolha) {
  const p = s.pendente;
  if (s.fase !== 'duelo' || p?.alvo !== j.id) return 'Não é hora de escolher.';
  limparTimer(s);
  const ator = buscar(s, p.ator);
  if (escolha === 'pagar' && j.moedas >= R.DUELO_RESGATE) {
    j.moedas -= R.DUELO_RESGATE;
    ator.moedas += R.DUELO_RESGATE;
    ganhou(s, ator.id, R.DUELO_RESGATE);
    registrar(s, `{j:${j.id}} pagou ${R.DUELO_RESGATE} moedas a {j:${ator.id}} para escapar do duelo.`);
    return fimDeTurno(s);
  }
  s.culpado = p.ator;
  perderInfluencia(s, j.id, () => fimDeTurno(s));
}

function escolherEspiao(s, j, forcar) {
  const p = s.pendente;
  if (s.fase !== 'espionagem' || p?.ator !== j.id) return 'Não é hora de escolher.';
  limparTimer(s);
  const alvo = buscar(s, p.alvo);
  const carta = alvo.cartas[p.espiada.indice];
  if (forcar && carta && !carta.revelada) {
    s.baralho.push(carta.papel);
    embaralhar(s.baralho);
    alvo.cartas[p.espiada.indice] = { papel: s.baralho.pop(), revelada: false };
    registrar(s, `{j:${j.id}} espionou {j:${alvo.id}} e o obrigou a trocar uma carta.`);
    efeito(s, 'embaralhar', { jogador: alvo.id, devolve: true });
    Bots.lembrar(s, { tipo: 'mudouCartas', jogador: alvo.id });
  } else {
    registrar(s, `{j:${j.id}} espionou uma carta de {j:${alvo.id}}.`);
  }
  fimDeTurno(s);
}

function escolherTroca(s, j, indice) {
  const p = s.pendente;
  if (s.fase !== 'troca' || p?.ator !== j.id) return 'Não é hora de escolher.';
  if (!j.cartas[indice] || j.cartas[indice].revelada) return 'Escolha uma carta escondida.';
  limparTimer(s);
  const alvo = buscar(s, p.alvo);
  const dele = sortear(ocultas(alvo));
  const minha = j.cartas[indice];
  [minha.papel, dele.c.papel] = [dele.c.papel, minha.papel];
  registrar(s, `{j:${j.id}} trocou uma carta com {j:${alvo.id}}.`);
  efeito(s, 'troca', { jogador: j.id, alvo: alvo.id });
  Bots.lembrar(s, { tipo: 'mudouCartas', jogador: alvo.id });
  Bots.lembrar(s, { tipo: 'mudouCartas', jogador: j.id });
  fimDeTurno(s);
}

function iniciar(s, j) {
  if (s.fase !== 'lobby') return 'A partida já começou.';
  if (s.anfitriao !== j.id) return 'Só quem criou a sala pode começar.';
  const offline = s.jogadores.filter((x) => !x.bot && !x.socketId && x.id !== j.id);
  if (s.jogadores.length - offline.length < 2) return 'Precisa de pelo menos 2 jogadores conectados.';
  for (const x of offline) clearTimeout(x.timerSaida);
  s.jogadores = s.jogadores.filter((x) => !offline.includes(x));
  const baralho = s.config.ativos.flatMap((p) => Array(copias(s, p)).fill(p));
  const necessario = s.jogadores.length * s.config.cartasPorJogador + 1;
  if (baralho.length < necessario) {
    return `O baralho tem ${baralho.length} cartas, mas ${s.jogadores.length} jogadores precisam de pelo menos ${necessario}. Aumente as cópias na configuração da sala.`;
  }
  s.baralho = embaralhar(baralho);
  for (const x of s.jogadores) {
    x.moedas = R.MOEDAS_INICIAIS;
    x.investimento = 0;
    x.absolvicoes = 0;
    x.cartas = Array.from({ length: s.config.cartasPorJogador }, () => ({ papel: s.baralho.pop(), revelada: false }));
  }
  s.vencedor = null;
  s.log = [];
  s.pendente = null;
  s.perda = null;
  s.stats = {};
  s.memoria = {};
  s.culpado = null;
  s.turnos = 0;
  s.proximoEvento = null;
  s.ultimoEvento = null;
  s.inicio = Date.now();
  s.vez = crypto.randomInt(s.jogadores.length);
  registrar(s, 'A partida começou! As cartas foram distribuídas.');
  comecarTurno(s);
}

function reiniciar(s, j) {
  if (s.fase !== 'fim') return 'A partida ainda não terminou.';
  if (s.anfitriao !== j.id) return 'Só o anfitrião pode reiniciar.';
  limparTimer(s);
  s.jogadores = s.jogadores.filter((x) => x.socketId || x.bot);
  for (const x of s.jogadores) {
    x.cartas = [];
    x.moedas = 0;
    x.investimento = 0;
  }
  s.fase = 'lobby';
  s.vencedor = null;
  s.log = [];
}

function novaSala() {
  const codigo = gerarCodigo();
  const sala = {
    codigo, jogadores: [], baralho: [], vez: 0, fase: 'lobby', pendente: null, perda: null,
    log: [], seq: 0, vencedor: null, timer: null, prazo: null, prazoTotal: null, anfitriao: null, limpeza: null, config: configPadrao(),
  };
  salas.set(codigo, sala);
  return sala;
}

function novoJogador(nome, token) {
  return { id: crypto.randomUUID(), token, nome, socketId: null, moedas: 0, cartas: [], investimento: 0 };
}

function ajustarSala(s) {
  if (!s.jogadores.some((x) => !x.bot)) {
    for (const b of s.jogadores) clearTimeout(b.timerBot);
    limparTimer(s);
    salas.delete(s.codigo);
    return;
  }
  const anfitriao = buscar(s, s.anfitriao);
  if (!anfitriao || (!anfitriao.socketId && s.fase !== 'lobby')) {
    const novo = s.jogadores.find((x) => x.socketId);
    if (novo) s.anfitriao = novo.id;
  }
  if (!s.jogadores.some((x) => x.socketId)) {
    clearTimeout(s.limpeza);
    s.limpeza = setTimeout(() => {
      if (!s.jogadores.some((x) => x.socketId)) {
        limparTimer(s);
        salas.delete(s.codigo);
      }
    }, 10 * 60 * 1000);
  }
}

io.on('connection', (socket) => {
  let sala = null;
  let meuId = null;

  const nomeValido = (n) => String(n ?? '').trim().slice(0, 16);

  function vincular(s, j) {
    sala = s;
    meuId = j.id;
    if (j.socketId && j.socketId !== socket.id) io.to(j.socketId).emit('semSala', 'Você abriu o jogo em outra aba.');
    j.socketId = socket.id;
    clearTimeout(j.timerSaida);
    socket.join(s.codigo);
    clearTimeout(s.limpeza);
    ajustarSala(s);
    emitir(s);
  }

  function desvincular(sairDeVez) {
    if (!sala) return;
    const s = sala;
    const j = buscar(s, meuId);
    socket.leave(s.codigo);
    sala = null;
    meuId = null;
    if (!j || j.socketId !== socket.id) return;
    j.socketId = null;
    if (sairDeVez && (s.fase === 'lobby' || s.fase === 'fim')) s.jogadores = s.jogadores.filter((x) => x !== j);
    else if (sairDeVez && vivo(j)) {
      // Saiu no meio da partida: um bot assume o lugar para a mesa não travar.
      j.bot = true;
      j.token = null;
      registrar(s, `{j:${j.id}} deixou a corte; um bot assume o lugar.`);
    } else if (s.fase === 'lobby') {
      // No celular, sair do navegador (ex.: para mandar o código no WhatsApp) derruba a conexão.
      // A vaga fica guardada por 10 minutos para a pessoa voltar para a MESMA sala.
      clearTimeout(j.timerSaida);
      j.timerSaida = setTimeout(() => {
        if (j.socketId || s.fase !== 'lobby' || !salas.has(s.codigo)) return;
        s.jogadores = s.jogadores.filter((x) => x !== j);
        ajustarSala(s);
        if (salas.has(s.codigo)) emitir(s);
      }, 10 * 60 * 1000);
    }
    ajustarSala(s);
    if (!salas.has(s.codigo)) return;
    resolverAusentes(s);
    emitir(s);
  }

  const objeto = (d) => (d && typeof d === 'object' ? d : {});
  const tokenValido = (t) => typeof t === 'string' && t.length >= 8 && t.length <= 100;

  socket.on('criar', (dados) => {
    const { nome, token } = objeto(dados);
    const n = nomeValido(nome);
    if (!n) return socket.emit('erro', 'Digite seu nome.');
    if (!tokenValido(token)) return socket.emit('erro', 'Recarregue a página.');
    desvincular(true);
    const s = novaSala();
    const j = novoJogador(n, token);
    s.jogadores.push(j);
    s.anfitriao = j.id;
    vincular(s, j);
  });

  socket.on('entrar', (dados) => {
    const { codigo, nome, token } = objeto(dados);
    if (!tokenValido(token)) return socket.emit('erro', 'Recarregue a página.');
    const s = salas.get(String(codigo ?? '').trim().toUpperCase());
    if (!s) return socket.emit('semSala', 'Sala não encontrada.');
    const existente = s.jogadores.find((j) => j.token === token);
    if (existente) {
      if (sala !== s) desvincular(false);
      return vincular(s, existente);
    }
    const n = nomeValido(nome);
    if (!n) return socket.emit('erro', 'Digite seu nome.');
    if (s.fase !== 'lobby') return socket.emit('semSala', 'Essa partida já começou.');
    if (s.jogadores.length >= R.MAX_JOGADORES) return socket.emit('erro', `Sala cheia (máximo ${R.MAX_JOGADORES}).`);
    desvincular(true);
    const j = novoJogador(n, token);
    s.jogadores.push(j);
    vincular(s, j);
  });

  socket.on('criarSolo', (dados) => {
    const { nome, token, bots } = objeto(dados);
    const n = nomeValido(nome);
    if (!n) return socket.emit('erro', 'Digite seu nome.');
    if (!tokenValido(token)) return socket.emit('erro', 'Recarregue a página.');
    const qtd = Math.min(Math.max(Number(bots) || 1, 1), R.MAX_JOGADORES - 1);
    desvincular(true);
    const s = novaSala();
    const j = novoJogador(n, token);
    s.jogadores.push(j);
    s.anfitriao = j.id;
    for (let i = 0; i < qtd; i++) adicionarBot(s, j);
    sala = s;
    meuId = j.id;
    j.socketId = socket.id;
    socket.join(s.codigo);
    emitir(s);
  });

  socket.on('sair', () => {
    desvincular(true);
    socket.emit('saiu');
  });

  const jogada = (fn) => (dados) => {
    if (!sala) return socket.emit('erro', 'Você não está em uma sala.');
    const s = sala;
    const j = buscar(s, meuId);
    if (!j) return;
    if (j.socketId !== socket.id) return socket.emit('erro', 'Este jogador está aberto em outra aba.');
    try {
      const erro = fn(s, j, objeto(dados));
      if (typeof erro === 'string') return socket.emit('erro', erro);
    } catch (e) {
      console.error(e);
      socket.emit('erro', 'Algo deu errado nessa jogada.');
    }
    emitir(s);
  };

  socket.on('iniciar', jogada((s, j) => iniciar(s, j)));
  socket.on('acao', jogada((s, j, d) => declarar(s, j, d.acao, d.alvo)));
  socket.on('resposta', jogada((s, j, d) => responder(s, j, d.tipo, d.papel, d.etapa)));
  socket.on('perder', jogada((s, j, d) => escolherPerda(s, j, Number(d.indice))));
  socket.on('duelo', jogada((s, j, d) => escolherDuelo(s, j, d.escolha)));
  socket.on('espiao', jogada((s, j, d) => escolherEspiao(s, j, !!d.forcar)));
  socket.on('troca', jogada((s, j, d) => escolherTroca(s, j, Number(d.indice))));
  socket.on('reiniciar', jogada((s, j) => reiniciar(s, j)));
  socket.on('configurar', jogada((s, j, d) => configurar(s, j, d)));
  socket.on('adicionarBot', jogada((s, j) => adicionarBot(s, j)));
  socket.on('removerBot', jogada((s, j) => removerBot(s, j)));
  socket.on('reacao', (d) => {
    if (!sala) return;
    const j = buscar(sala, meuId);
    if (j && j.socketId === socket.id && sala.fase !== 'lobby') reagir(sala, j, objeto(d).reacao);
  });

  socket.on('disconnect', () => desvincular(false));
});

servidor.listen(PORTA, () => {
  console.log(`Intrigas da Corte rodando em http://localhost:${PORTA}`);
});
