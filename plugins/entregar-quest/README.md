**Português** | [English](README.en.md)

# <img src="icon.svg" width="40" alt=""> Auto Turn In

Completa as quests aceitas quando você já tem todos os itens, sozinho ou com uma tecla.

**[Baixar este plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/entregar-quest.zip)** · [como instalar](https://github.com/Eldravan/aqw-launcher/tree/main/plugins#como-instalar)

## Como usar

1. Ligue o plugin na janela de plugins.
2. Aceite a quest no jogo, como sempre.
3. Junte os itens. Quando a quest fica pronta, o plugin completa.

## Opções

| Opção | O que faz | Padrão |
| --- | --- | --- |
| Completar sozinho | Completa assim que a quest fica pronta. Desligado, só quando você aperta a tecla | Ligado |
| Tecla para completar | Completa todas as quests prontas, uma depois da outra | F8 |
| Espera (ms) | Tempo antes de completar e entre uma quest e outra, de 400 a 60000. O launcher soma de 100 a 1000 ms sorteados | 1000 |
| Não completar estas quests | As que ficam de fora, uma por linha, por nome ou número | Vazia |

Para trocar a tecla, clique no botão dela e aperte outra: F1 a F10, ou Ctrl/Alt com letra ou número. Delete tira a tecla. Ela só funciona com o jogo na frente.

Entre quests diferentes, o jogo exige pelo menos 1250 ms, mesmo com uma espera menor.

## O que ele não completa

- Quests em que você escolhe a recompensa. Ele só avisa que estão prontas.
- Quests que não pedem itens ou que têm tempo mínimo.
- Quests com item equipado ou no banco: esses itens não contam.

## Bom saber

Se o servidor não responder em 10 segundos, ele tenta de novo, no máximo três vezes. Se a conexão cair antes do envio, ele completa quando ela voltar. Se o jogo recusar sem dizer o motivo, ele tenta só mais uma vez.

Se você tem itens para completar a mesma quest várias vezes, ela é completada tudo de uma vez. Para aproveitar isso, desligue **Completar sozinho** e use a tecla: no automático, ela é completada logo na primeira.

**Permissão:** ver e completar quests.
