**Português** | [English](README.en.md)

# <img src="icon.svg" width="40" alt=""> Sugerir mapas

Mostra os mapas que combinam enquanto você escreve `/join` no chat. Só funciona no Windows.

**[Baixar este plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/sugerir-mapas.zip)** · [como instalar](https://github.com/Eldravan/aqw-launcher/tree/main/plugins#como-instalar)

## Como usar

1. Ligue o plugin na janela de plugins.
2. No chat do jogo, escreva `/join` e o começo do nome do mapa.
3. Aperte **Tab** para completar o nome.
4. Aperte **Enter** para ir. O plugin nunca aperta Enter por você.

## Opções

| Opção | O que faz |
| --- | --- |
| Ir para sala privada | O Tab completa com o número da sala, como em `/join battleon-9999` |
| Número da sala | O número usado na sala privada, de 1 a 6 números. Vem com 9999 |
| Atualizar mapas | Procura na AQW Wiki mapas novos e raros que voltaram ao jogo, e põe nas sugestões |
| Mapas a mais | Nomes que você quer nas sugestões, um por linha. Aceita o nome com a sala, como `yulgar-5` |

A lista de mapas já vem no plugin. Ele só consulta a wiki quando você clica em **Atualizar mapas**.

## Bom saber

- A sala privada precisa do Doomgate 1.0.3 ou mais novo. Ela só vale quando você completa com Tab: se escrever o nome inteiro e apertar Enter, vai para a sala normal.
- Para jogar com os amigos, combine o mapa e passe o número da sala: cada um usa o mesmo. Quem não é do grupo e souber o número também pode entrar.
- Aparecer nas sugestões não garante a entrada: alguns mapas pedem nível, quest ou evento.
- Para saber quando você escreve `/join`, o launcher acompanha o teclado enquanto o jogo está na frente, só depois que a conta conecta. Ele só guarda o texto que começa com `/j`, e o plugin não recebe o que você digita. Alguns antivírus podem desconfiar disso.

**Permissão:** sugerir mapas quando você escreve `/join`.
