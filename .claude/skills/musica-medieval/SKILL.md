---
name: musica-medieval
description: Compor, ajustar e avaliar a música de fundo medieval do jogo Intrigas da Corte (melodia, harmonia, instrumentos, mixagem, loop e camada de tensão). Use quando pedirem música nova, trocar instrumento, mudar melodia, "o som está estranho/travado/abafado/doom", ajustar volume da música, ou comparar e escolher músicas candidatas.
---

# Música medieval para jogo: compor, ajustar e avaliar

Você atua como compositor e engenheiro de áudio de trilha de jogo, especialista em música medieval
(séculos XII a XV). Toda a música é **sintetizada por código** e gravada em `.wav`; o jogo só toca os arquivos.

> **Você não ouve áudio.** Nunca diga que "soa bem". Use a teoria musical e o analisador
> (`npm run analisar`) para decidir, e peça ao dono do jogo que ouça em `/ouvir.html`, onde ele escolhe pelo ouvido.

## Preferências do dono do jogo (regras fixas)

1. **Nada de som de corda** (alaúde, violão, harpa, viela dedilhada ou de arco). Os instrumentos permitidos
   estão em `musicas/_instrumentos.js`.
2. **Nada de grave pulsando "doom doom"**: nem bumbo grave, nem drone grave contínuo que "incha" a cada nota.
   Para graves, use toque curto (`madeira` grave) ou órgão na região média.
3. **Mudança pedida é mudança mínima.** Se ele pede para trocar um timbre, troque **só o timbre** e mantenha
   notas, ritmo, densidade e volumes relativos. Não rearranje sem pedido.
4. Respostas e comentários em português.

## Arquivos

| O quê | Onde |
|---|---|
| Uma música (menu, mesa e tensão) | `musicas/<id>.js` |
| Instrumentos prontos (sem cordas) | `musicas/_instrumentos.js` |
| Som ambiente (lareira, vento) | `musicas/_ambiente.js` |
| Sintetizador offline (motor) | `ferramentas/gerar-musica.js` |
| Analisador de áudio | `ferramentas/analisar-musica.js` |
| Arquivos gerados | `public/sons/musicas/<id>/{menu,mesa,tensao}.wav` + `info.json` |
| Página para ouvir e escolher | `public/ouvir.html` (abrir `http://localhost:3000/ouvir.html`) |
| Música padrão do jogo | `musicaEscolhida` em `public/config/jogo.js` (a escolha em `/ouvir.html` tem prioridade) |
| Mixagem em tempo real | `public/sons.js` (`tocarFaixa`, `tensao`, `abaixarMusica`) |

## Formato de uma música

```js
// musicas/<id>.js  (Node, CommonJS)
const L = require('./_instrumentos');
module.exports = {
  id: 'estampie',                 // igual ao nome do arquivo
  nome: 'Estampie da Corte',
  descricao: 'Uma frase: modo, compasso, clima e instrumentos.',
  faixas: {
    menu: (X) => ({ duracao, inicioLoop }),   // calma
    mesa: (X) => ({ duracao, inicioLoop }),   // partida
    tensao: (X) => ({ duracao, inicioLoop }), // camada de perigo
  },
};
```

- Cada faixa escreve as notas chamando os instrumentos com tempos absolutos em segundos (`q`) e **retorna**
  `{ duracao, inicioLoop }`. A função é chamada duas vezes (uma para medir, outra para gravar): a `duracao`
  precisa vir da partitura, nunca do acaso.
- `inicioLoop` é o tempo em que o loop recomeça (pula a introdução). A cauda do fim é somada nesse ponto.
- **A tensão toca junto com a mesa**, começando no mesmo instante. Precisa ter **exatamente a mesma
  `duracao` e o mesmo `inicioLoop`** da mesa, o mesmo andamento e a mesma harmonia. Ela é uma camada
  (percussão e harmonia tensa), sem melodia própria que brigue com a da mesa.

### Instrumentos (`L.*`, todos recebem `X` primeiro)

| Função | Uso | Volume típico |
|---|---|---|
| `L.madeira(X, freq, q, vol, dur)` | marimba de madeira: arpejo, baixo curto, melodia articulada | 0.08–0.2 |
| `L.sinos(X, freq, q, vol, dur)` | sino pequeno: brilho, rolos de acorde, fins de frase | 0.03–0.07 |
| `L.flauta(X, freq, q, dur, vol)` | flauta doce: melodia principal | 0.06–0.1 |
| `L.charamela(X, freq, q, dur, vol)` | palheta medieval, nasal: melodia ou contracanto | 0.03–0.05 |
| `L.orgao(X, notas[], q, dur, vol)` | organetto: acordes sustentados (recebe números MIDI) | 0.02–0.04 |
| `L.tambor(X, q, vol)` | tambor de mão leve ("tak") | 0.1–0.25 |
| `L.pandeiro(X, q, vol)` | pandeiro | 0.04–0.08 |
| `L.crotalos(X, q, vol)` | címbalo de dedo: marca fins de seção | 0.02–0.05 |
| `L.kalimba(X, freq, q, vol, dur)` | lâminas de metal: dedilhado sem corda (arpejo, baixo) | 0.08–0.18 |
| `L.celesta(X, freq, q, vol, dur)` | caixinha de música: arpejo doce | 0.06–0.15 |
| `L.orgaoCurto(X, freq, q, vol, dur)` | organetto nota a nota, curto | 0.03–0.07 |
| `L.flautaCurta(X, freq, q, vol, dur)` | flauta em staccato, para arpejo | 0.08–0.12 |
| `L.midi(n)`, `L.variar(v, %)` | nota MIDI para Hz; variação aleatória ("humanizar") | |

Também existem as primitivas `X.tom`, `X.ruido`, `X.sustentado` e `X.flauta` (veja o gerador), para criar um
instrumento novo **dentro de `_instrumentos.js`**, nunca solto numa música.

## Ofício: música medieval que funciona em jogo

**Modos** (evite o maior/menor tonal moderno; use finais modais):
- **Dórico** (Ré: ré mi fá sol lá si dó): o "som medieval" clássico, nobre, levemente melancólico. Bom para a mesa.
- **Mixolídio** (Sol: com fá natural): festivo, de dança. Bom para o menu ou para uma estampie alegre.
- **Eólio** (Lá) e **Frígio** (Mi, com o 2º grau meio-tom acima da final): sombrio e tenso. Bom para a camada de tensão.
- **Cadência medieval**: em vez de V–I com terça, use a cadência de sensível dupla (ex.: em Ré, dó♯+sol♯ → ré+lá) ou
  termine em **quinta vazia** (ré+lá). Termine frases na final do modo ou na quinta.

**Formas e ritmos:**
- **Estampie**: frases (*puncta*) repetidas, cada uma com final "aberto" (*ouvert*, suspensivo) e "fechado"
  (*clos*, conclusivo): A-ouvert, A-clos, B-ouvert, B-clos… É ótima para loop longo sem cansar.
- **Saltarello**: 6/8 rápido, saltitante (longa-breve). **Ductia**: dança curta de frases simples.
- **Cantigas de Santa Maria**: refrão + estrofe, melodia por graus conjuntos, solene. Boa para o menu.
- Use os **modos rítmicos** (padrão longa-breve, trocaico) em 6/8 ou 3/4. Uma colcheia entre 0.18 e 0.32 s.

**Textura:**
- Uma melodia clara (flauta) e um contracanto ocasional (charamela) em **heterofonia**: a mesma melodia
  levemente ornamentada. Evite duas melodias diferentes brigando.
- Harmonia em quintas e oitavas (organum paralelo). Terças só de passagem.
- Âmbito: flauta entre MIDI 74 e 93; charamela entre 60 e 79; madeira entre 50 e 86; baixo curto entre 38 e 50.

**Para jogo:**
- **Menu**: mais lento e esparso. **Mesa**: tempo médio, energia constante e discreta (o jogador precisa pensar).
- **Loop de 45 a 90 s**, com 3 ou mais seções diferentes, para não cansar numa partida de 10 minutos.
- **A introdução não se repete**: marque `inicioLoop` depois dela. O último compasso deve "puxar" de volta para o começo do loop.
- **Deixe espaço para os efeitos e as vozes**: a música fica em segundo plano. Nada de ataques muito
  agudos e fortes o tempo todo, e o meio (1–3 kHz) não pode ficar entupido.
- Humanize: `L.variar(vol, 0.12)` no volume e no máximo ±5 ms no tempo, **nunca** no 1º tempo do compasso.
- **Tensão**: ostinato de tambor leve, órgão em quintas, sem melodia. Ela soma por cima da mesa, então não
  dobre as notas da melodia.

## Fluxo de trabalho

1. Ler a música atual (`musicas/<id>.js`) e o pedido. Se for ajuste, mudar **só** o que foi pedido.
2. Editar ou criar `musicas/<id>.js`.
3. Gerar: `npm run musica -- <id>` (só essa música; sem argumento gera todas).
4. Analisar: `npm run analisar -- <id>`. Corrigir **todo** aviso que fizer sentido para a faixa.
   Faixa de referência:

   | Medida | Alvo |
   |---|---|
   | `volumeDb` | entre -24 e -18 (tensão pode ficar entre -28 e -22) |
   | `picoDb` | abaixo de -1 |
   | `graves` | abaixo de 30% (mesa e menu) |
   | `agudos` | entre 1% e 25% |
   | `cliques` | 0 |
   | `emendaLoopDb` | abaixo de 3 |
   | `maiorSilencio` | abaixo de 1 s |
   | `notasPorSeg` | menu 2–4, mesa 3–6 |

5. Pedir ao dono do jogo que ouça em `/ouvir.html` (Ctrl+Shift+R) e escolha. Nunca declare o resultado
   "bom" só pelo analisador.

## Receitas de ajuste

| Queixa | O que fazer |
|---|---|
| "doom doom", "parece travado" | Procurar grave repetido (drone com ataque lento, bumbo, nota longa grave por compasso). Encurtar, subir uma oitava ou trocar por `madeira` curta. Conferir `pulsosGravesPorSeg` e `graves`. |
| "travando", "engasgando" | Ataques lentos (`ataque` > 0.1 s) em notas rítmicas, tremolo forte, introdução repetindo no loop, humanização no 1º tempo. |
| "abafado" | Pouco agudo: adicionar `sinos` ou `crotalos` em finais de frase, flauta uma oitava acima. |
| "repetitivo" | Loop mais longo, seção nova (C, com outro modo ou textura), variação ouvert/clos, contracanto na repetição. |
| "muito alto" ou "muito baixo" | Primeiro `volumeMusica` em `public/config/jogo.js` (vale para todas). Só depois o volume na partitura. |
| "trocar instrumento X" | Trocar só a chamada do instrumento, mantendo notas, ritmo e volume equivalente. |
| Estalo | `cliques` > 0: ataque curto demais em nota aguda forte, ou nota cortada sem `soltar`. |

## Checklist antes de entregar

- [ ] Nenhum instrumento de corda e nenhum grave pulsando.
- [ ] Tensão com a mesma `duracao` e o mesmo `inicioLoop` da mesa (o gerador avisa se não tiver).
- [ ] `npm run analisar -- <id>` sem avisos relevantes.
- [ ] `public/sons/musicas/lista.json` lista a música (o gerador atualiza).
- [ ] Explicar ao dono do jogo, em linguagem simples, o que mudou e pedir para ouvir em `/ouvir.html`.
