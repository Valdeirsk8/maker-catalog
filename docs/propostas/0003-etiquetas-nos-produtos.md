# Proposta 0003 — Etiquetas nos produtos

- **Status:** decidida, aguardando implementação (issue no GitHub)
- **Data:** 2026-12-04
- **Participantes:** Claude (Claude Code) e Antigravity, em brainstorm de duas rodadas
- **Relacionada:** [proposta 0002](0002-selecao-de-produtos-em-pdf.md) (issue #7), que tinha cortado as etiquetas

## 1. Por que reabrir o assunto

No brainstorm da seleção em PDF (0002), Claude e Antigravity cortaram as "etiquetas de ocasião". O medo era aumentar o cadastro da Vanessa e criar uma taxonomia dupla (categoria × etiqueta).

O dono do projeto discordou:

> Etiquetas podem ser muito boas para organizar e filtrar os produtos. Isso pode ser uma feature à parte que complementa o orçamento. Se a etiqueta puder ser reaproveitada e cadastrada de forma simples e transparente, pode ajudar sem criar um trabalho extra muito grande, e de quebra pode ajudar no filtro.

Com isso, a pergunta deixou de ser "etiquetas ou não" e passou a ser **"como fazer etiquetas que custem quase nada"**.

## 2. Como foi o processo

1. **Rodada 1, independente:** 11 ideias do Claude e 10 do Antigravity, cada um com o conjunto mínimo que implementaria. A convergência foi quase total.
2. **Rodada 2:** o Antigravity revisou a issue e o mockup contra o código. O veredito foi "pronta com ressalvas", e todas as ressalvas entraram no texto final, entre elas:
   - **Modo seleção compartilhado com a #7:** o botão passa a se chamar "Selecionar", e o limite de 30 itens vale só para o PDF.
   - **"Sem etiqueta":** fica sempre visível (com poucas etiquetas, não existiria o "Mais") e é exclusivo com as etiquetas no filtro.
   - **Grafia:** a regra ignora o próprio produto, senão corrigir "natal" para "Natal" seria revertido.
   - **Backup:** é sanitizado antes de chegar ao domínio, senão um backup com 9 etiquetas falharia.
   - **Etiquetar em lote:**
     - o ciclo do clique volta ao estado original;
     - primeiro se tira, depois se põe;
     - quem passaria de 8 etiquetas fica de fora, com aviso.
   - **Enter × vírgula** ficam bem separados.
   - **Cortes:**
     - a frase de resumo dos filtros vira só "N produtos";
     - sem busca dentro do "Mais";
     - o painel em lote lista só as etiquetas dos selecionados.

## 3. Ideias e o que foi decidido

| Ideia | Decisão |
|---|---|
| Criar a etiqueta digitando no produto, com autocompletar (sem acento, sem diferenciar maiúsculas) | **Entra** |
| Sugestões prontas (Natal, Dia das Mães, Lembrancinha…), que só passam a existir quando usadas | **Entra** |
| Etiqueta "viva": existe enquanto algum produto a usa; sem "criar" nem "excluir" | **Entra** |
| Uma grafia só ("natal" = "Natal"; "Pascoa" = "Páscoa"), prevalecendo a que já existe | **Entra** |
| Filtro com várias etiquetas (mostra quem tem **todas**), somado a categoria, busca e preço | **Entra**. **Atualização:** usando o app, o dono do projeto preferiu **qualquer uma** (OU); mudou na [#9](https://github.com/Valdeirsk8/maker-catalog/issues/9) |
| A busca por texto encontra a etiqueta | **Entra** |
| Etiquetar em lote pelo modo seleção (compartilhado com a #7) | **Entra** |
| Organizar: renomear, juntar duplicadas e tirar de todos | **Entra** |
| Chips cinza no card (clique filtra) | **Entra** |
| Mostrar as etiquetas no Modo Vitrine | **Não**: podem ser internas ("Ponta de estoque"). O Claude propôs mostrar; adotada a posição do Antigravity |
| Filtro "Sem etiqueta" | **Entra**, no "Mais (N)" |
| Etiquetas nos produtos de exemplo | **Entra**: ensina a diferença sem manual |
| Título "Ideias de {etiqueta}" no PDF da #7 | **Entra** |
| Cores manuais, hierarquia, etiqueta obrigatória, filtro OU | **Não** (o filtro OU entrou depois, na [#9](https://github.com/Valdeirsk8/maker-catalog/issues/9)) |
| Etiquetas em pedidos e clientes; calendário sazonal | **Não**, por enquanto |
| Etiquetas nas mensagens, no card PNG ou no PDF | **Nunca** |

## 4. Alternativas de modelo de dados

| Opção | Prós | Contras | Decisão |
|---|---|---|---|
| Tabela `tags` + junção `product_tags` | Etiqueta com id; daria para ter cor própria | Etiquetas órfãs, "excluir etiqueta em uso", coleta de lixo | Não |
| Coluna JSON em `products` | Uma tabela só | Recria `products` na migração; sem unicidade no banco; renomear/contar exige ler tudo | Não |
| **Só `product_tags (product_id, tag, tag_key, position)`** | Sem órfãs (cascade); unicidade por `tag_key` no banco; renomear e contar em SQL; migração só aditiva | Renomear/juntar precisa de cuidado com a chave primária | **Sim** |

## 5. Como a interface explica categoria × etiqueta

- **Categoria = o que é:**
  - uma, obrigatória;
  - selo **colorido** sobre a foto;
  - aparece na vitrine.
- **Etiqueta = para quem ou quando:**
  - 0 a 8, opcionais;
  - chips **cinza** abaixo do preço;
  - nunca vai para a cliente.
- **Onde isso aparece:**
  - nos rótulos do formulário: "Categoria · o que é" e "Etiquetas · para quem ou quando";
  - nos exemplos de fábrica, que já vêm etiquetados.

## 6. Notas técnicas

- **Feature `catalog`**, porque a etiqueta não vive sem o produto.
- **`tag_key` sem acento** calculado no domínio. O `COLLATE NOCASE` do SQLite não trata acentos.
- **Renomear para um nome que já existe junta as etiquetas:** primeiro apaga a etiqueta antiga nos produtos que já têm a nova, depois atualiza o resto. Tudo numa transação.
- **Backup:** `tags` dentro de cada produto. Um backup antigo entra sem etiquetas; "Limpar Exemplos" as leva junto com os produtos.

## 7. Métricas de sucesso (observadas com a Vanessa)

- Responder "o que tem para o Natal até R$ 30?" com 2 cliques de filtro.
- Etiquetar o catálogo existente em poucos minutos com "Etiquetar em lote".
- Nenhuma etiqueta duplicada por grafia ("natal" × "Natal").
