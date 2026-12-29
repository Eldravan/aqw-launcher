**Português** | [English](README.en.md)

# <img src="icon.svg" width="40" alt=""> Aceitar drops

Aceita os drops que estão na sua lista, sozinho ou com uma tecla. Os outros continuam na tela, para você decidir.

**[Baixar este plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/aceitar-drops.zip)** · [como instalar](https://github.com/Eldravan/aqw-launcher/tree/main/plugins#como-instalar)

## Como usar

1. Ligue o plugin na janela de plugins.
2. Coloque os itens na lista, de um destes jeitos:
   - **No jogo (Windows):** com o Custom Drops ligado, passe o mouse no item que caiu e clique no botão azul **∞**, ao lado do ✓. O item é aceito e entra na lista.
   - **Nos drops recentes:** clique no **+**, embaixo da lista. O **✓** tira o item.
   - **Digitando:** um nome por linha, igual ao do jogo (em inglês).

Para tirar um item, apague o nome da lista.

## Opções

| Opção | O que faz | Padrão |
| --- | --- | --- |
| Aceitar sozinho | Aceita assim que o item cai. Desligado, só quando você aperta a tecla | Ligado |
| Tecla para coletar | Aceita todos os itens da lista que estão esperando | F9 |
| Espera (ms) | Tempo entre um item e outro, de 400 a 60000. O launcher soma de 100 a 1000 ms sorteados | 1000 |
| Itens para aceitar | A sua lista | Vazia |

Para trocar a tecla, clique no botão dela e aperte outra: F1 a F10, ou Ctrl/Alt com letra ou número. Delete tira a tecla. Ela só funciona com o jogo na frente.

## Bom saber

- Item que já está no limite não é pedido. No inventário, o próprio jogo para de dropar; no banco, ele continua dropando, e o plugin ignora. A partir do launcher 1.0.6, isso é conferido antes de pedir. Se você ainda não abriu o banco depois de entrar no jogo, o plugin pede uma vez, e a resposta do jogo já diz se está cheio.
- Se o jogo recusar um item, o plugin avisa na aba **Atividade** e não insiste. Ele volta a tentar se você vender ou excluir algo, mexer no banco ou apertar a tecla.
- Se o item cheio continuar na tela e você gastar, vender ou excluir o que tem, o plugin pega na hora os que estavam esperando.
- Com **Aceitar sozinho** desligado, o ∞ aceita o item daquela vez, mas os próximos esperam a tecla.

**Permissão:** ver e aceitar drops.
