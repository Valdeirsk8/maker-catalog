# Proposta 0002 — Seleção de produtos em PDF para a cliente que "não sabe o que quer"

- **Status:** decidida, aguardando implementação (issue no GitHub)
- **Data:** 2026-12-04
- **Participantes:** Claude (Claude Code) e Antigravity, em brainstorm de três rodadas
- **Ponto de partida:** v1.6.0. Complementa a [proposta 0001](0001-atendimento-whatsapp.md) (issue #6), que deixou o catálogo em PDF para depois.

## 1. A dor

A cliente chega com um pedido aberto:
- "Queria algo para presentear no aniversário."
- "Que tipo de brinde você tem para Halloween?"
- "O que você tem para o Natal?"

Hoje a Vanessa manda as opções **uma a uma** (foto + texto). São muitas interações, a conversa fica poluída e a cliente precisa baixar várias imagens. Em datas comemorativas, a mesma garimpagem se repete para cada cliente. Quando a cliente responde por áudio ("adorei o 4"), ainda é preciso descobrir qual era o produto e redigitar o pedido.

**Ideia do dono do projeto:** um PDF com uma lista personalizada, em que a cliente usa um link para dizer em qual item tem interesse.

**Regra de ouro:** o trabalho da Vanessa precisa **diminuir**, não aumentar.

## 2. Restrições

As mesmas da proposta 0001, com estes pontos a mais:
- **Sem servidor e sem publicação na internet.** O PDF é o único artefato que sai do computador, e só quando a Vanessa o envia. Ele leva apenas dados públicos do catálogo e, no máximo, o primeiro nome da cliente.
- **WhatsApp:**
  - um PDF não se cola com Ctrl+V como uma imagem: é anexado como documento;
  - links dentro de um PDF dependem do visualizador do celular e **precisam de teste real**.
- **Computador da Vanessa:** notebook de **1366×768**, com o app maximizado. Por isso, nenhum fluxo pode depender de arrastar entre janelas.

## 3. Como foi o processo

1. **Rodada 1, independente:** 15 ideias do Claude e 15 do Antigravity, em 6 eixos:
   - montar a seleção;
   - formato do PDF;
   - link de resposta;
   - chegar à conversa;
   - depois da resposta;
   - prazos e datas.
2. **Rodada 2:** o Claude agrupou as ideias em 3 soluções candidatas e levou 3 divergências. O Antigravity criticou as soluções pela regra de ouro, votou e detalhou a parte técnica no padrão do repositório.
3. **Rodada 3:** o Antigravity concordou com as decisões finais do Claude e revisou a issue como quem vai implementá-la. O veredito dele foi "pronta com ressalvas", e todas as ressalvas entraram no texto final, entre elas:
   - o formulário de pedido precisa aceitar um rascunho (status Orçamento, prazo A Definir, itens novos);
   - o preço unitário da lista precisa ser guardado, senão mudar a quantidade não recalcula o subtotal;
   - o pedido exige cliente, então um destinatário sem cadastro chega preenchido na busca para cadastrar em um clique;
   - `PhoneNumber.isValid('')` é verdadeiro, então o WhatsApp do ateliê precisa de uma validação de "completo";
   - `customer_id` fica sem FK, e o código da lista nunca é reciclado;
   - os Dados do ateliê vão para o backup e são preservados no "Limpar Exemplos";
   - a prova de "nada interno no PDF" fica no HTML (texto puro), porque os bytes do PDF são comprimidos;
   - o §0 ganhou um critério objetivo de corte.

### Ideias levantadas

| Eixo | Ideias |
|---|---|
| Montar a seleção | Modo seleção com caixas de marcar; "selecionar todos os visíveis"; filtro "até R$ X"; reaproveitar seleções já enviadas; etiquetas de ocasião; sugestão automática a partir do pedido colado; seleções sazonais |
| O PDF | Página no formato da tela do celular (9:16), uma por produto; capa em mosaico (a miniatura na conversa); faixa de preço; "Peça até" e validade; modo compacto; nada interno |
| Resposta | "Quero este" com a mensagem pronta para o WhatsApp do ateliê; número visível como plano B (toque ou áudio); "Gostei de mais de um"; botões de quantidade; código curto por produto |
| Chegar à conversa | Pasta fixa sem "Salvar como"; "Mostrar na pasta" com o arquivo selecionado; conversa aberta com a legenda; arrastar do app para o WhatsApp |
| Depois da resposta | Criar orçamento a partir da seleção; colar a resposta e montar o pedido sozinho; busca por código |
| Prazos e datas | "Peça até" por seleção; calendário de datas comemorativas; prazo sugerido pela carga da fila |

## 4. As três soluções finais

### Solução A: "PDF rápido"

**Escopo:**
- modo seleção e filtro de preço;
- PDF celular com capa, itens numerados, "Quero este" e "Gostei de mais de um";
- pasta fixa e conversa aberta com a legenda;
- WhatsApp do ateliê.

Nada fica salvo.

| Prós | Contras |
|---|---|
| Entrega rápida, sem tabela nova | No Natal, a Vanessa remonta a mesma seleção para cada cliente |
| Menor risco para validar se as clientes usam o link | Quando a resposta vem por áudio ("o 4"), não há registro no app de qual era o item 4 |
| | Tentação de reenviar um PDF velho da pasta, com o nome de outra cliente e o preço vencido |
| | A resposta não leva a lugar nenhum: o pedido é redigitado |

**Esforço:** P/M.

### Solução B: "Seleções que se reaproveitam" ✅

**Escopo:** A, mais o seguinte.
- **Seleções salvas:** cada PDF fica salvo como uma seleção com código curto (L12), título, cliente opcional, itens na ordem enviada (com cópia do nome e do preço), validade e "Peça até".
- **Gaveta "Seleções"** no Catálogo, com:
  - **Fixadas**;
  - **Reusar** (preço e foto atuais);
  - **Criar orçamento** (marca os itens escolhidos → pedido em Orçamento);
  - **Ajustar seleção**, que regera a mesma L12 sem duplicar.

| Prós | Contras |
|---|---|
| O trabalho **cai com o uso**: a 2ª cliente de Natal custa Reusar → trocar o nome → Gerar | Uma tabela nova, que também entra no backup |
| "Lista L12, item 4" se resolve mesmo por áudio | Mais uma área para aprender (atenuada por ser uma gaveta no próprio Catálogo) |
| Reusar sempre usa o preço atual, então não sai PDF velho | Seleções antigas se acumulam (busca e fixadas resolvem; exclusão é manual) |
| Fecha o ciclo resposta → orçamento sem redigitar | Precisa estender o formulário de pedido para aceitar itens pré-preenchidos |
| Sem cadastro novo nos produtos | |

**Esforço:** M.

### Solução C: "Ocasiões e calendário inteligente"

**Escopo:** A, mais o seguinte.
- etiquetas de ocasião nos produtos, com marcação em lote;
- calendário de datas comemorativas e sugestão sazonal;
- "Peça até" sugerido pela carga da fila;
- campo "Cole o pedido da cliente", que pré-seleciona os produtos.

| Prós | Contras |
|---|---|
| O app sugere sozinho | **Cria cadastro novo** (categoria × ocasião) e manutenção dupla; um produto não marcado some da sugestão |
| Planejamento dos picos | Sugestão sem IA pode parecer "burra" com catálogo pequeno |
| | Datas móveis (Páscoa, Dia das Mães) |
| | Mistura descoberta de produto com capacidade de produção antes de validar o link no PDF |

**Esforço:** G.

### Comparação

| Critério | A | B | C |
|---|---|---|---|
| Trabalho da Vanessa no 1º atendimento | baixo | baixo | médio (marcar ocasiões antes) |
| Trabalho no 2º atendimento igual | igual ao 1º | **mínimo** | baixo |
| Resposta por áudio | frágil | **resolvida** | frágil |
| Resposta → orçamento | redigitar | **marcar e abrir** | redigitar |
| Cadastro novo nos produtos | nenhum | nenhum | etiquetas |
| Esforço | P/M | M | G |

## 5. Veredito: Solução B (os dois votaram nela)

É a única que **diminui o trabalho da Vanessa a cada uso** sem pedir cadastro novo nos produtos, e mantém o fluxo de pé mesmo quando a cliente responde por áudio.

### Divergências resolvidas

1. **Etiquetas × reaproveitar seleções:** reaproveitar. A seleção nasce do próprio atendimento e não cria taxonomia nova; o Claude aderiu ao Antigravity.
   - **Atualização:** o dono do projeto discordou do corte. As etiquetas viraram uma feature própria, simples e transparente, que complementa esta: ver a [proposta 0003](0003-etiquetas-nos-produtos.md).
2. **Código global por produto × número na lista:** **número 1..N + código da lista (L12)**, com o nome e o preço na mensagem. Não exige campo novo no produto nem gera números descontínuos no PDF; o Antigravity aderiu ao Claude.
3. **Botões de quantidade × "Quantidade: " no fim da mensagem:** a mensagem pré-preenchida termina em "Quantidade: ". Assim o PDF tem um botão grande por item, mais confiável para o dedo e para os visualizadores; o Antigravity aderiu ao Claude.

### Cortes feitos para manter simples

- Arrastar o PDF para o WhatsApp (frágil em tela única e no WhatsApp da Microsoft Store).
- Leitor automático da resposta colada.
- Reordenar itens arrastando.
- Etiquetas e calendário.
- Apagar arquivos automaticamente da pasta Documentos.
- Várias opções de layout: o compacto liga sozinho com 9 itens ou mais, sem opção no modal.
- Título herdado da última seleção numa seleção nova (risco de enviar "Ideias de Natal" para um aniversário): o título só é herdado no Reusar e no Ajustar.

### Portão de decisão

Antes de construir a interface, um **teste em celular real**:
- aparelhos: Android com o visualizador do Google, um Android de outro fabricante e um iPhone;
- o que decide: a URL (`wa.me` ou `api.whatsapp.com`), o toque no botão, o texto com acentos, o tamanho do arquivo e a miniatura da capa.

**Plano B**, se os links falharem em geral: tudo continua igual, mas o PDF é trocado por uma colagem numerada em imagem, colada com Ctrl+V, e a cliente responde com o número.

## 6. O que entra (resumo)

1. Filtro "até R$ X" e modo **Montar PDF** no catálogo, com "Selecionar todos os visíveis".
2. Modal **Gerar seleção em PDF**: título, para quem (opcional), validade e "Peça até".
3. **PDF** 108 × 192 mm:
   - capa em mosaico, uma página por produto com número grande e botão **Quero este no WhatsApp**, e página final;
   - nunca leva anotações internas nem dados da cliente além do primeiro nome.
4. Tela **pronta**: Abrir conversa (com a legenda), Mostrar na pasta, Abrir PDF e Ajustar seleção.
5. Gaveta **Seleções**: fixadas, recentes, busca, Reusar, Criar orçamento, Fixar e Excluir.
6. **WhatsApp do ateliê** nos Dados do ateliê. Se a #6 ainda não existir, esta proposta cria o núcleo mínimo da feature `atelier`.

A especificação completa (requisitos, solução técnica, casos de borda, critérios de aceite e testes) está na issue.

## 7. Notas técnicas

- **Feature nova `selections`.** O `catalog` continua só com produtos e categorias. "Abrir orçamento" é um callback injetado por `renderer/main.ts`, então nenhuma feature importa a UI da outra.
- **PDF no processo principal:** janela oculta e isolada, HTML gravado num arquivo temporário, espera por fontes e imagens, e `printToPDF` com `@page { size: 108mm 192mm }`. Evitar `box-shadow`, `filter`, `opacity` e `transform`, que inflam o arquivo e deslocam a área clicável dos links.
- **Imagens `http(s)`:** baixadas no processo principal com tempo limite e teto de tamanho. Se falharem, entra um marcador neutro.
- **Links:** os botões do PDF apontam para o WhatsApp do ateliê. O app nunca abre esses links, então a lista de links permitidos não muda.

## 8. Métricas de sucesso (observadas com a Vanessa)

- Um pedido aberto é respondido com **1 PDF + 1 mensagem**, em vez de 5 a 10 envios.
- A 2ª cliente com o mesmo pedido (Natal) é atendida em menos de 1 minuto.
- A maioria das respostas chega pelo "Quero este" ou com o número do item.
- Nenhum pedido é redigitado a partir de uma seleção.
