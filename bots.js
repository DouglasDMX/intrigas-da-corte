const R = require('./regras');

const PERFIS = {
  facil: { blefe: 0.35, desconfianca: 0.2, desconfiancaSobAtaque: 0.25, desconfiancaUltimaCarta: 0.3, bloqueioFalso: 0.3, bloqueioFalsoUltimaCarta: 0.35, memoria: false, contaCartas: false, traicao: 0.6 },
  normal: { blefe: 0.25, desconfianca: 0.12, desconfiancaSobAtaque: 0.3, desconfiancaUltimaCarta: 0.45, bloqueioFalso: 0.25, bloqueioFalsoUltimaCarta: 0.5, memoria: false, contaCartas: true, traicao: 0.85 },
  dificil: { blefe: 0.3, desconfianca: 0.1, desconfiancaSobAtaque: 0.3, desconfiancaUltimaCarta: 0.5, bloqueioFalso: 0.25, bloqueioFalsoUltimaCarta: 0.55, memoria: true, contaCartas: true, traicao: 0.95 },
};
const perfil = (s) => PERFIS[s.config?.dificuldade] ?? PERFIS.normal;

function memoria(s, id) {
  s.memoria ??= {};
  return (s.memoria[id] ??= { alegou: new Set(), pegoBlefando: 0, atacou: {}, espiadas: {} });
}

// Chamado pelo servidor quando algo público acontece (ou, no caso da espiada, só para quem espionou).
function lembrar(s, evento) {
  switch (evento.tipo) {
    case 'alegou': memoria(s, evento.jogador).alegou.add(evento.papel); break;
    case 'blefou': memoria(s, evento.jogador).pegoBlefando++; break;
    case 'atacou': {
      const m = memoria(s, evento.alvo);
      m.atacou[evento.jogador] = (m.atacou[evento.jogador] ?? 0) + 1;
      break;
    }
    case 'espiou': memoria(s, evento.jogador).espiadas[evento.alvo] = { indice: evento.indice, papel: evento.papel }; break;
    case 'mudouCartas':
      for (const m of Object.values(s.memoria ?? {})) delete m.espiadas[evento.jogador];
      if (s.memoria?.[evento.jogador]) s.memoria[evento.jogador].alegou.clear();
      break;
  }
}

function suspeita(s, bot, acusadoId, papel) {
  if (!perfil(s).memoria) return 0;
  const acusado = s.jogadores.find((j) => j.id === acusadoId);
  if (!acusado) return 0;
  const espiada = memoria(s, bot.id).espiadas[acusadoId];
  if (espiada && !acusado.cartas[espiada.indice]?.revelada) {
    if (espiada.papel === papel) return -1;
    if (ocultas(acusado).length === 1) return 1;
  }
  const m = memoria(s, acusadoId);
  const papeis = new Set([...m.alegou, papel]);
  let extra = m.pegoBlefando * 0.08;
  if (papeis.size > ocultas(acusado).length) extra += 0.3;
  return Math.min(extra, 0.6);
}

const RITMO = {
  acao: [2200, 3600],
  resposta: [1500, 2800],
  escolha: [1600, 2600],
};

const VALOR = { cavaleiro: 5, rainha: 4, mercador: 4, bispo: 3, espiao: 2, bobo: 1 };

const NOMES = ['Lady Morgana', 'Sir Gawain', 'Barão Otto', 'Frei Tomás', 'Dama Isolda', 'Lorde Edmundo', 'Sir Percival', 'Lady Rowena'];

const vivo = (j) => j.cartas.some((c) => !c.revelada);
const ocultas = (j) => j.cartas.map((c, i) => ({ c, i })).filter((x) => !x.c.revelada);
const chance = (p) => Math.random() < p;
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
const tenho = (bot, papel) => ocultas(bot).some((x) => x.c.papel === papel);

function vistas(s, bot, papel) {
  let n = 0;
  for (const j of s.jogadores) {
    for (const c of j.cartas) if (c.papel === papel && (c.revelada || j === bot)) n++;
  }
  return n;
}

const blefeCerto = (s, bot, papel) => vistas(s, bot, papel) >= (s.config.copias[papel] ?? 3);

function maisPerigoso(s, bot) {
  const mem = perfil(s).memoria ? memoria(s, bot.id) : null;
  const peso = (j) => ocultas(j).length * 10 + j.moedas + Math.random()
    + (mem ? (mem.atacou[j.id] ?? 0) * 4 + (j.investimento ? 3 : 0) + (j.moedas >= 7 ? 5 : 0) : 0);
  return s.jogadores.filter((j) => j !== bot && vivo(j)).sort((a, b) => peso(b) - peso(a))[0];
}

const piorCarta = (bot) => ocultas(bot).sort((a, b) => VALOR[a.c.papel] - VALOR[b.c.papel])[0].i;

function escolherAcao(s, bot, disponiveis) {
  const ok = new Set(disponiveis.filter((a) => a.habilitada).map((a) => a.acao));
  const alvo = maisPerigoso(s, bot);
  const montar = (acao) => ({ tipo: 'acao', acao, alvo: R.ACOES[acao].alvo ? alvo.id : undefined });

  const P = perfil(s);
  if (ok.has('traicao') && (bot.moedas >= R.TRAICAO_OBRIGATORIA || chance(P.traicao))) return montar('traicao');
  if (ok.has('absolvicao') && tenho(bot, 'bispo')) return montar('absolvicao');

  const honestas = [];
  if (ok.has('duelo') && tenho(bot, 'cavaleiro')) honestas.push('duelo');
  if (ok.has('decreto') && tenho(bot, 'rainha')) honestas.push('decreto');
  if (ok.has('investimento') && tenho(bot, 'mercador')) honestas.push('investimento');
  if (ok.has('espionar') && tenho(bot, 'espiao') && chance(0.4)) honestas.push('espionar');
  if (ok.has('troca') && tenho(bot, 'bobo') && chance(0.3)) honestas.push('troca');
  if (honestas.length && chance(0.85)) return montar(sortear(honestas));

  const ultima = ocultas(bot).length === 1;
  const inicioDeJogo = s.jogadores.every((j) => j.cartas.every((c) => !c.revelada));
  const pBlefe = P.blefe * (ultima ? 0.4 : 1) * (inicioDeJogo ? 1.3 : 1);
  if (chance(pBlefe)) {
    const historia = perfil(s).memoria ? memoria(s, bot.id).alegou : new Set();
    const blefes = ['decreto', 'investimento', 'duelo', 'espionar']
      .filter((a) => ok.has(a) && !(P.contaCartas && blefeCerto(s, bot, R.ACOES[a].alega)));
    const coerentes = blefes.filter((a) => historia.has(R.ACOES[a].alega));
    const lista = coerentes.length && chance(0.7) ? coerentes : blefes;
    if (lista.length) return montar(sortear(lista));
  }
  return montar(ok.has('coleta') && chance(0.6) ? 'coleta' : 'tributo');
}

function responder(s, bot, opcoes) {
  const p = s.pendente;
  const resposta = (r, papel) => ({ tipo: 'resposta', resposta: r, papel });
  const ultimaCarta = ocultas(bot).length === 1;

  const P = perfil(s);
  const certo = (papel) => P.contaCartas && blefeCerto(s, bot, papel);

  if (s.fase === 'respostaBloqueio') {
    if (certo(p.bloqueio.papel)) return resposta('duvidar');
    const sus = suspeita(s, bot, p.bloqueio.jogador, p.bloqueio.papel);
    if (sus >= 1) return resposta('duvidar');
    return resposta(chance((p.ator === bot.id ? 0.3 : 0.1) + Math.max(0, sus)) ? 'duvidar' : 'passar');
  }

  const souAlvo = p.alvo === bot.id;
  const ator = s.jogadores.find((j) => j.id === p.ator);
  const afetado = souAlvo || (p.acao === 'decreto' && bot.moedas > 0) || (p.acao === 'coleta' && (ator?.moedas ?? 0) >= 5);
  if (afetado || chance(0.3)) for (const papel of opcoes.bloquear) if (tenho(bot, papel)) return resposta('bloquear', papel);
  if (opcoes.duvidar && certo(p.alega)) return resposta('duvidar');
  const sus = opcoes.duvidar ? suspeita(s, bot, p.ator, p.alega) : 0;
  if (sus >= 1) return resposta('duvidar');

  if (opcoes.bloquear.length && afetado) {
    const possiveis = opcoes.bloquear.filter((papel) => !certo(papel));
    const pBloqueio = souAlvo
      ? ultimaCarta ? P.bloqueioFalsoUltimaCarta : P.bloqueioFalso
      : 0.06;
    if (possiveis.length && chance(pBloqueio)) return resposta('bloquear', sortear(possiveis));
  }

  if (opcoes.duvidar && sus > -1) {
    const ataque = souAlvo && ['duelo', 'troca', 'espionar'].includes(p.acao);
    let pDuvida = P.desconfianca;
    if (ataque) pDuvida = ultimaCarta ? P.desconfiancaUltimaCarta : P.desconfiancaSobAtaque;
    if (chance(pDuvida + Math.max(0, sus))) return resposta('duvidar');
  }
  return resposta('passar');
}

function decidir(s, bot, { acoesDisponiveis, opcoesResposta }) {
  if (!vivo(bot) && s.fase !== 'perda') return null;
  const p = s.pendente;
  switch (s.fase) {
    case 'acao':
      return s.jogadores[s.vez] === bot ? escolherAcao(s, bot, acoesDisponiveis(s, bot)) : null;
    case 'resposta':
    case 'respostaBloqueio': {
      const opcoes = opcoesResposta(s, bot.id);
      return opcoes ? responder(s, bot, opcoes) : null;
    }
    case 'perda':
      return s.perda?.jogador === bot.id ? { tipo: 'perder', indice: piorCarta(bot) } : null;
    case 'duelo': {
      if (p.alvo !== bot.id) return null;
      const pagar = bot.moedas >= R.DUELO_RESGATE && (ocultas(bot).length === 1 || bot.moedas >= 6 || chance(0.5));
      return { tipo: 'duelo', escolha: pagar ? 'pagar' : 'perder' };
    }
    case 'espionagem':
      return p.ator === bot.id ? { tipo: 'espiao', forcar: VALOR[p.espiada.papel] >= 4 } : null;
    case 'troca':
      return p.ator === bot.id ? { tipo: 'troca', indice: piorCarta(bot) } : null;
    default:
      return null;
  }
}

function nomeLivre(s) {
  const usados = new Set(s.jogadores.map((j) => j.nome));
  return NOMES.find((n) => !usados.has(n)) ?? `Bot ${s.jogadores.length + 1}`;
}

function espera(decisao) {
  const [min, max] = decisao.tipo === 'acao' ? RITMO.acao : decisao.tipo === 'resposta' ? RITMO.resposta : RITMO.escolha;
  return min + Math.random() * (max - min);
}

module.exports = { decidir, nomeLivre, espera, lembrar, PERFIS };
