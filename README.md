# Intrigas da Corte

Jogo de blefe online para 2 a 6 jogadores, com tema de corte medieval.

## Rodar

```bash
npm install
npm start
```

Abra http://localhost:3000. Para testar sozinho, abra duas abas: cada aba é um jogador.

## Jogar contra a máquina

Na tela inicial, escolha quantos adversários quer (1 a 5) e clique em **Jogar contra a máquina**.
Numa sala online, o anfitrião também pode completar a mesa com **+ Adicionar bot**.

Os bots só sabem o que um jogador saberia (as próprias cartas e as reveladas). Eles blefam, duvidam e
bloqueiam. Para deixá-los mais ousados ou mais desconfiados, mude `PERSONALIDADE` no topo de `bots.js`.
Os nomes deles ficam em `NOMES`, e o tempo que eles "pensam" antes de jogar fica em `RITMO` (em milissegundos).

## Jogar online com amigos

- **Mesma rede (Wi-Fi):** os amigos acessam `http://SEU_IP:3000`. Para descobrir o IP, rode `hostname -I`.
- **Pela internet, rápido:** rode `npx cloudflared tunnel --url http://localhost:3000` (ou use o ngrok) e mande o link gerado.
- **Hospedado de vez (Render, grátis):** clique no botão abaixo, entre com o GitHub e confirme. O Render lê o
  `render.yaml` e publica o jogo num link `https://intrigas-da-corte.onrender.com` (ou parecido).

  [![Publicar no Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/DouglasDMX/intrigas-da-corte)

  No plano grátis o servidor dorme depois de 15 minutos sem ninguém e demora uns 50 segundos para acordar no
  primeiro acesso. As salas ficam na memória: se o servidor reiniciar ou dormir, as salas abertas somem.

**Como jogar com a galera:** uma pessoa clica em **Criar sala** e manda o código de 4 letras. Os outros digitam o
nome, o código e clicam em **Entrar**. Funciona no celular. Dá para completar a mesa com bots.

## Onde editar

| O quê | Arquivo |
|---|---|
| Nomes dos personagens, descrições, nome das ações, título do jogo, resumo das regras | `public/config/jogo.js` |
| Imagens das cartas | `public/img/cartas/*.svg` (o verso é `verso.svg`) |
| Ícones das ações, da moeda e dos botões | `public/img/icones/*.svg` |
| Quais personagens entram, quantas cópias de cada, cartas por jogador | Na tela da sala (padrão em `regras.js`) |
| Números das regras (custos, moedas iniciais, tempos, quem bloqueia o quê) | `regras.js` |
| Efeitos especiais (ligar/desligar) | `public/config/jogo.js` → `efeitosEspeciais`; o código fica em `public/efeitos.js` |
| Comportamento e nomes dos bots | `bots.js` |
| Sons (trocar por arquivos seus, volume) | `public/config/jogo.js` → `sons` e `volumeSons` |
| Cenário (brasas, castelo, tochas) | `public/ambiente.js`, `public/img/castelo.svg` e o fim de `public/style.css` |
| Música (melodia, acordes, instrumentos) | `musicas/<id>.js` (depois rode `npm run musica`) — veja a seção Música |
| Cores, tamanhos e animações | `public/style.css` (animações no fim, em `@keyframes`) |

Para trocar uma imagem, coloque o arquivo novo (`.png`, `.jpg`, `.webp` ou `.svg`) na pasta e aponte o
caminho em `public/config/jogo.js`. As cartas usam proporção 5:7 (ex.: 500×700 px). O nome da carta é
escrito por cima da imagem, na parte de baixo; deixe essa faixa sem detalhes importantes.

Se mudar um número em `regras.js`, atualize o texto da descrição em `public/config/jogo.js`.

## Sons

Os sons são gerados pelo próprio navegador, sem arquivos. Para usar um som seu, coloque o arquivo
(`.mp3`, `.ogg` ou `.wav`) em `public/sons/` e aponte em `public/config/jogo.js`, por exemplo
`duvido: 'sons/duvido.mp3'`. O que ficar `null` continua com o som gerado. Na mesa, o botão 🔊 liga e desliga.

A música de fundo vem dos arquivos gerados (veja abaixo). Para usar uma música sua, coloque o arquivo em `public/sons/` e
aponte em `musica: 'sons/minha-musica.mp3'` (toca em loop). O volume fica em `volumeMusica`, e o botão 🎵 na mesa
liga e desliga.

## Música

Cada música de fundo fica em `musicas/<id>.js`, com três faixas: **menu**, **mesa** e **tensão** (a camada
que entra por cima da mesa nos momentos de perigo). Os instrumentos, todos sem corda, ficam em
`musicas/_instrumentos.js`, e o som ambiente (lareira, vento) em `musicas/_ambiente.js`.

- `npm run musica`: gera os `.wav` de todas as músicas em `public/sons/musicas/` (ou `npm run musica -- classica` para uma só).
- `npm run analisar`: mede volume, graves, estalos e a emenda do loop, e avisa o que pode soar mal.
- **Para escolher pelo ouvido**, abra `http://localhost:3000/ouvir.html` (ou clique em "🎼 Escolher a música"
  na tela inicial) e clique em "Usar esta". A padrão é `musicaEscolhida` em `public/config/jogo.js`.

Para compor ou ajustar com o Claude Code, peça, por exemplo, "ajusta a melodia da mesa" ou "cria uma música
nova mais sombria": a skill `musica-medieval` (em `.claude/skills/`) tem as regras e o passo a passo.
As vozes dos personagens podem ser desligadas com `vozes: false` em `public/config/jogo.js`.

## Dificuldade dos bots e fim de partida

Na sala, quando houver bots, o anfitrião escolhe a dificuldade:

- **Fácil:** blefa mais e duvida ao acaso.
- **Normal:** conta as cartas já reveladas para pegar blefes impossíveis.
- **Difícil:** além disso, lembra o que cada jogador já alegou, quem foi pego blefando, quem o atacou e o que espionou.

No fim da partida aparecem os prêmios (Mestre da Verdade, Olho de Águia, Carrasco da Corte…) e as cartas de todos.

## Eventos da Corte e reações

- **Eventos da Corte**: a cada volta e pouco na mesa, uma carta do destino vira no centro e mexe nas moedas
  (Generosidade do Rei, Cobrança de Impostos, Banquete Real, Ladrões na Estrada, Tesouro Escondido, Peste no Castelo).
  Liga e desliga na configuração da sala. As regras de cada evento ficam em `EVENTOS`, no `server.js`.
- **Reações**: botão 😀 no canto da mesa (ou Alt+1 a Alt+8) solta um emoji sobre o seu lugar. Os bots também reagem.
- **Perigo na corte**: quando alguém junta 7 moedas aparece uma cena avisando que ele já pode pagar uma Traição, e o selo "🗡️ Pode trair" fica junto das moedas dele.
- **Cenas das ações**: cada ação tem a sua animação ao ser declarada e ao ser resolvida (`public/cinema.js`).

## Personagens e quantidade de cartas

Na tela da sala, antes de começar, o anfitrião escolhe quais personagens entram, quantas cópias de cada
(1 a 6) e quantas cartas cada jogador recebe (1 a 4). Quem fica fora some das ações, dos bloqueios e do guia.
O baralho precisa ter pelo menos `jogadores × cartas por jogador + 1` cartas; a sala mostra o total e avisa.

Os valores que já vêm marcados ficam em `regras.js` (`PERSONAGENS_ATIVOS`, `COPIAS`, `CARTAS_POR_JOGADOR`).
