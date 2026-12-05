# 📘 Manual Prático — Maker Catalog
**Guia rápido de uso por tela, campos e importância para o seu ateliê 3D**

---

## 🧭 Visão Geral e Barra Superior (Topo do Sistema)

A barra superior fica sempre visível para que você navegue entre as áreas e mantenha seus dados protegidos.

```text
+---------------------------------------------------------------------------------------------------+
| [Cubo 3D] Nome do seu ateliê                                  [Limpar Exemplos] [⚙ Configurações ▾] |
|           Maker Catalog · Gestão, Pedidos & Catálogo                                              |
+---------------------------------------------------------------------------------------------------+
| [ Catálogo & Vitrine ]  [ Fila de Pedidos (2) ]  [ Clientes ]  [ Fluxo de Caixa ]  [ Calculadora ] |
+---------------------------------------------------------------------------------------------------+
```

### Recursos do Topo:
* **Configurações (⚙):** Abre um menu com **Exportar Backup**, **Importar Backup**, **Modo Vitrine**, **Categorias de Produtos**, **Etiquetas de Produtos**, **Categorias Financeiras**, **Dados do ateliê** e **Sobre o app**.
* **Exportar Backup** (em Configurações): Baixa um arquivo `.json` com todos os seus produtos, fotos, pedidos, clientes, lançamentos financeiros, seleções em PDF e os Dados do ateliê (os arquivos PDF em si ficam na pasta Documentos).
  * **Como usar:** Clique uma vez por semana (ou após cadastrar muitos itens) e salve o arquivo no seu Google Drive, computador ou mande para você mesma no WhatsApp.
  * **Por que importa:** Como o sistema roda direto no navegador sem depender de servidores pagos, o backup garante que você nunca perca seus dados se limpar o histórico do navegador ou trocar de celular/PC.
* **Importar Backup** (em Configurações): Restaura um arquivo `.json` salvo anteriormente.
  * **Como usar:** Clique no botão, selecione o arquivo de backup e tudo volta exatamente como estava.
  * **Por que importa:** Permite transferir seus dados do computador para o celular (ou vice-versa) em segundos.
* **Nome do ateliê:** o topo mostra o nome do seu ateliê, definido em **Dados do ateliê**. Sem nome, mostra **Maker Catalog**, o nome do app.
* **Dados do ateliê** (em Configurações): o **nome do ateliê**, que vai nas mensagens do WhatsApp, no card do produto, na imagem do orçamento, no PDF das seleções e no Modo Vitrine (sem nome, os textos ficam sem ele: *Feito sob encomenda!*), o **WhatsApp do ateliê**, que recebe as respostas das clientes pelos botões do PDF, a **validade das seleções e orçamentos** (padrão 7 dias), o **sinal sugerido** (padrão 50% do total), a **assinatura** que vai no fim das mensagens (opcional) e o **Pix**: tipo e chave, nome do recebedor e cidade.
  * O nome do recebedor vai **só no Pix**. Ele já vem preenchido com o nome do ateliê, mas pode ser outro (o seu nome pessoal, como está no banco); as mensagens e as imagens usam o nome do ateliê. O Pix não aceita acentos nem símbolos: embaixo dos campos aparece como o nome e a cidade vão sair (*Ateliê da Ana* vira *ATELIE DA ANA*).
  * Prefira chave **aleatória, e-mail ou CNPJ**: a chave vai em todas as cobranças, e o app avisa quando é CPF ou celular (dá para salvar assim mesmo). Celular fixo não serve como chave.
  * **Testar Pix de R$ 0,01** mostra o código e o QR Code de um Pix de 1 centavo para você pagar a si mesma pelo app do banco e conferir que está tudo certo antes de mandar para uma cliente.
  * Sem chave, tudo funciona sem Pix. A chave fica só no seu computador: o código Pix é montado pelo próprio app, sem internet.
* **Sobre o app** (em Configurações): Mostra a versão instalada e se há atualização. O app se atualiza sozinho: quando uma versão nova estiver pronta, aparece um aviso no canto da tela.
* **Corretor ortográfico:** Palavras escritas errado ficam sublinhadas em vermelho nos campos de texto. Clique com o botão direito na palavra para escolher a correção ou adicioná-la ao dicionário. O mesmo menu tem Recortar, Copiar e Colar.
* **Limpar Exemplos:** Apaga os itens fictícios iniciais. Só aparece enquanto os exemplos existem.
  * **Como usar:** Clique quando estiver pronta para começar seu cadastro real do zero.

---

## 🖼️ Tela 1: Catálogo & Vitrine

Esta tela substitui anotações soltas e tabelas confusas, transformando suas peças e kits em uma vitrine pronta para vender no WhatsApp e Instagram.

```text
+---------------------------------------------------------------------------------------------------+
| Catálogo de Peças & Kits        [+ Novo Produto / Kit]  [Copiar Lista Completa]  [Selecionar]     |
+---------------------------------------------------------------------------------------------------+
| [Buscar peça, kit ou descrição...]   Preço: [Até R$ 20] [Até R$ 50] [Qualquer]       [Seleções]  |
| [Todas] [Chaveiros] [Kits] [Decoração] [...]                                                      |
| Etiquetas: [Natal · 6] [Lembrancinha · 9] [Mais (4) ▾] [Sem etiqueta · 2]   3 produtos · Limpar  |
+---------------------------------------------------------------------------------------------------+
|  +---------------------------+   +---------------------------+   +---------------------------+    |
|  | [Categoria]      [Editar] |   | [Categoria]      [Editar] |   | [Categoria]      [Editar] |    |
|  |      FOTO DA PEÇA         |   |      FOTO DA PEÇA         |   |      FOTO DA PEÇA         |    |
|  |                           |   |                           |   |                           |    |
|  | Nome do Produto / Kit     |   | Nome do Produto / Kit     |   | Nome do Produto / Kit     |    |
|  | R$ 38,00                  |   | R$ 12,00                  |   | R$ 32,00                  |    |
|  | Descrição curta...        |   | Descrição curta...        |   | Descrição curta...        |    |
|  | (Natal) (Lembrancinha) +1 |   | (Infantil)                |   |                           |    |
|  | Interno: 2h10m | 68g PLA  |   | Interno: 35min | 12g PLA  |   | Interno: 1h25m | 38g PLA  |    |
|  |---------------------------|   |---------------------------|   |---------------------------|    |
|  | [Enviar Foto + Texto]     |   | [Enviar Foto + Texto]     |   | [Enviar Foto + Texto]     |    |
|  | [Copiar Foto][Card][Texto]|   | [Copiar Foto][Card][Texto]|   | [Copiar Foto][Card][Texto]|    |
|  +---------------------------+   +---------------------------+   +---------------------------+    |
+---------------------------------------------------------------------------------------------------+
```

### Campos do Cadastro (`+ Novo Produto / Kit`):
* **Nome do Produto ou Kit:** Título claro para o cliente (ex: *Kit Colorir Reutilizável Dino - 4 peças*).
* **Categoria (o que é):** Escolha uma das categorias cadastradas. *Chaveiros*, *Kits*, *Decoração* e *Utilidades* vêm com o app; para criar outras, clique em **Gerenciar** ao lado do campo (veja *Categorias de Produtos* abaixo).
* **Preço Unitário (R$):** Valor simples por unidade ou pelo kit fechado.
* **Etiquetas (para quem ou quando, opcional, até 8):** Marque a ocasião ou o público da peça: *Natal*, *Lembrancinha*, *Dia das Mães*, *Infantil*... Não precisa cadastrar nada antes.
  * **Como usar:** Digite e escolha na lista (Enter) ou aperte vírgula. A lista mostra as etiquetas que você já usa, com quantos produtos têm cada uma, e as sugestões prontas. Embaixo do campo há sugestões de um clique. O **×** tira uma etiqueta; o Backspace com o campo vazio tira a última. Pode colar várias de uma vez, separadas por vírgula ou uma por linha.
  * **Sem se preocupar com a grafia:** *natal*, *Natal* e *#natal* viram a mesma etiqueta, e *Pascoa* vira *Páscoa*. Se você clicar em **Salvar** com uma etiqueta ainda digitada, ela não se perde.
  * **Categoria × etiqueta:** a categoria diz **o que** a peça é (uma só, com selo colorido) e aparece para a cliente. A etiqueta diz **para quem ou quando** e é só sua: **nunca** vai para a cliente (nem no Modo Vitrine, nem no WhatsApp, nem no card).
* **Foto do Produto:** Permite escolher direto da galeria do celular/PC (o sistema reduz o peso da foto automaticamente) ou colar um link.
* **Descrição Curta:** Texto vendedora que vai junto na mensagem do WhatsApp (ex: *Escolha 2 cores! Acompanha argola reforçada*).
* **Tempo / Filamento Estimado (Interno):** Anotação só para você saber quanto tempo leva para imprimir. **Não aparece para o cliente no Modo Vitrine.**

### Recursos de Compartilhamento e Por que Importam:
1. **Enviar Foto + Texto (Zap/Insta):**
   * **Como usar:** Gera na hora uma imagem promocional (Card) com foto, nome e preço. No celular, abre o menu de compartilhamento nativo para mandar a imagem e o texto juntos no WhatsApp ou Instagram.
   * **Por que importa:** Clientes compram com os olhos. Mandar o card profissional com preço evita perguntas repetitivas e aumenta a conversão.
2. **Copiar Foto & Baixar Card (Para Computador / WhatsApp Web):**
   * **Como usar:** No PC, clique em **Copiar Foto**, abra a conversa no WhatsApp Web e aperte **`Ctrl + V`**. Ou clique em **Baixar Card** para salvar a imagem e postar no feed/stories.
   * **Por que importa:** Resolve a limitação dos navegadores de computador que não anexavam imagens automaticamente nos links do WhatsApp.
3. **Copiar Lista Completa (WhatsApp):**
   * **Como usar:** Copia todo o seu catálogo organizado por categorias e preços para a área de transferência.
   * **Por que importa:** Ideal para clientes que perguntam *"O que você faz? Me manda sua tabela de preços"*.
4. **Modo Vitrine para Print/Stories** (menu **Configurações**):
   * **Como usar:** Abre o catálogo e esconde botões de edição, menus e anotações internas, exibindo um cabeçalho promocional limpo.
   * **Por que importa:** Permite tirar um print bonito da tela inteira para postar nos Stories do Instagram ou Status do WhatsApp em 5 segundos.
5. **Filtrar por etiquetas:**
   * **Como usar:** Abaixo das categorias fica a faixa **Etiquetas**, com as mais usadas e quantos produtos têm cada uma. Clique em uma para ver só esses produtos; marque várias para ver quem tem **qualquer uma** delas (ex.: *Natal* + *Páscoa* mostra tudo de Natal e tudo de Páscoa). O filtro soma com a categoria, o preço e a busca: *Natal* + *Páscoa* em *Chaveiros* mostra só os chaveiros de Natal ou de Páscoa. As que não cabem na linha ficam em **Mais (N)**. **Sem etiqueta** mostra os produtos que ainda não têm nenhuma. Clicar numa etiqueta do card também liga ou desliga o filtro. **Limpar filtros** volta a mostrar tudo.
   * **A busca também acha a etiqueta:** buscar *natal* encontra a Rena, mesmo sem "Natal" no nome.
   * **Por que importa:** "O que tem para o Natal até R$ 30?" vira dois cliques, sem depender da memória.
6. **Selecionar e Etiquetar em lote** (botão **Selecionar** na barra do catálogo):
   * **Como usar:** Clique em **Selecionar**: os cards ficam menores e um clique marca ou desmarca o produto (ou use **Selecionar todos os visíveis**, que respeita os filtros). Na barra de baixo, **Etiquetar (N)** mostra as etiquetas dos selecionados: ✓ em todos, – em alguns. Clique para pôr em todos ou tirar de todos (num "alguns", o terceiro clique volta a deixar como estava) e use o campo para acrescentar uma etiqueta nova. Depois, **Aplicar aos N**.
   * Um produto que ficaria com mais de 8 etiquetas não é alterado; o painel avisa antes.
   * **Por que importa:** Etiquetar o catálogo inteiro leva poucos minutos.
7. **Filtro de preço** (**Até R$ 20 · Até R$ 50 · Qualquer**, ao lado da busca):
   * **Como usar:** Clique para ver só os produtos até aquele preço; soma com a busca, a categoria e as etiquetas. **Qualquer** volta a mostrar todos.
   * **Por que importa:** "Tem lembrancinha até R$ 20?" vira um clique.
8. **Seleção em PDF para a cliente que "não sabe o que quer"** (botão **Selecionar** → **Gerar PDF**):
   * **Como usar:** Clique em **Selecionar** e marque os produtos que quer mostrar (pode filtrar e usar **Selecionar todos os visíveis**). **A ordem em que você marca é a numeração do PDF** (o número aparece no canto do card). Clique em **Gerar PDF (N)**. Confira o **Título** (o app sugere, por exemplo, *Ideias de Natal* quando a etiqueta Natal está filtrada, ou *Ideias de Natal e Páscoa* com as duas), o **Para** (escolha a cliente do cadastro ou digite qualquer nome; só o primeiro nome vai no PDF), **Preços válidos até** e, se quiser, **Peça até**. Na primeira vez, o app pede o WhatsApp do ateliê, que é para onde vão as respostas. Clique em **Gerar PDF**.
   * **O PDF** tem o formato da tela do celular: uma capa com as fotos, uma página por produto (com 9 ou mais, duas por página) com o número grande e o botão **Quero este no WhatsApp**, e uma página final com **Escolher vários itens** e **Falar com o ateliê**. Ao tocar, a cliente cai na sua conversa com a mensagem pronta, por exemplo: *"Oi! Gostei do item 5 da lista L12 - Ideias de Natal: Chaveiro Rena - R$ 14,00. Quantidade: "*. Se preferir, ela responde só com o número, até por áudio. Anotações internas, telefone e endereço da cliente **nunca** entram no PDF. Até 30 produtos por PDF.
   * **Fotos:** vão as fotos do computador e as dos links da internet, em qualquer formato que o catálogo mostra (JPEG, PNG, WebP das lojas...). Fundo transparente vira branco. Se uma foto não puder ser usada (link fora do ar, que não é uma imagem ou que demora demais), aquele produto sai com um quadro cinza com a categoria, e o motivo fica registrado no log do app.
   * **Enviar em dois passos:** na tela **Seleção L12 pronta**, clique em **Abrir conversa** (abre o WhatsApp da cliente com a mensagem; sem cliente cadastrada, você escolhe a conversa) e depois em **Mostrar na pasta**, e anexe o PDF na conversa (📎 → Documento). Os PDFs ficam em `Documentos\Maker Catalog\Seleções`, com nomes como *Ideias de Natal - Camila - L12.pdf*. **Abrir PDF** mostra como ficou.
   * **Ajustar seleção:** volta ao catálogo com os itens marcados e o aviso *Ajustando L12*. Marque ou desmarque o que quiser e clique em **Gerar PDF** de novo: a mesma L12 é refeita (se o nome mudar, o arquivo antigo é trocado pelo novo). **Sair do modo** ou **Limpar** desistem do ajuste.
   * **Por que importa:** Em vez de 6 a 10 fotos soltas na conversa, a cliente recebe **1 PDF + 1 mensagem**, e a resposta já vem com o número do item.
9. **Gaveta Seleções** (botão **Seleções**, ao lado do filtro de preço):
   * **Como usar:** Mostra as seleções enviadas, as **fixadas** primeiro e depois as mais recentes. Busque por título, nome da cliente ou código (*L12*). Cada uma mostra as fotos, para quem foi, a data, a validade e os avisos **vencida** e *N itens não existem mais no catálogo*.
   * **Reusar:** a 2ª cliente pediu "algo para o Natal"? Clique em **Reusar**, troque o **Para** e gere: sai uma lista nova (L13) com os mesmos itens, na mesma ordem, com nome, foto e preço **atuais**. Itens que saíram do catálogo ficam de fora, com aviso.
   * **Criar orçamento:** a cliente respondeu "o 2 e o 5"? Clique em **Criar orçamento**, marque 2 e 5 e clique em **Abrir orçamento**. O app vai para a Fila de Pedidos e abre um pedido novo em **Orçamento**, prazo **A Definir**, com a cliente e os itens já preenchidos. Enquanto a lista estiver válida, vale o **preço da lista** (com a dica *Preço da lista L12: R$ 14,00 cada*), e mudar a quantidade recalcula o subtotal. Sem cliente cadastrada, a busca de cliente já vem com o nome, para escolher ou cadastrar. Nada é salvo até você clicar em **Salvar**.
   * **📌 Fixar** deixa no topo as listas que você usa sempre (ex.: *Ideias de Natal*). **🗑 Excluir** tira a seleção da gaveta (pede confirmação; o PDF continua na pasta).
10. **Etiquetas de Produtos** (**Configurações → Etiquetas de Produtos**):
   * **Como usar:** Lista as etiquetas em uso com quantos produtos têm cada uma. **Renomear** troca em todos os produtos (também serve para corrigir acento ou maiúscula). Renomear para um nome que já existe **junta** as duas: quem tinha as duas fica com uma só. **Tirar de todos** apaga a etiqueta dos produtos (eles continuam no catálogo).
   * Não existe "criar" nem "excluir": a etiqueta nasce no produto e some sozinha quando nenhum produto a usa.
11. **Categorias de Produtos** (link **Gerenciar** no cadastro de produto, ou **Configurações → Categorias de Produtos**):
   * **Como usar:** Digite o nome e clique em **Adicionar**. A categoria nova já aparece no cadastro de produto, ganha um botão de filtro no catálogo e entra na **Lista Completa** do WhatsApp. Pelo lápis você renomeia (os produtos passam a usar o novo nome) e pela lixeira você exclui. Só dá para excluir uma categoria sem produtos: antes, mude a categoria deles.
   * **Categorias padrão:** *Chaveiros*, *Kits*, *Decoração* e *Utilidades* vêm com o app, aparecem com o selo **Padrão** e não podem ser alteradas nem excluídas.
   * **Por que importa:** O catálogo cresce junto com o ateliê (brinquedos, luminárias, porta-retratos...) e a cliente encontra tudo pelo filtro certo.

---

## 📋 Tela 2: Fila de Pedidos & Prazos

O painel de controle diário para você nunca mais esquecer um prazo prometido ou cobrar errado.

```text
+-------------------------------+  +-------------------------------+  +-------------------------------+
| PEDIDOS EM ABERTO             |  | ATRASADOS / ENTREGAR HOJE     |  | TOTAL A RECEBER (PENDENTE)    |
| 3                             |  | 2  ⚠️ Atenção aos prazos!     |  | R$ 138,00                     |
+-------------------------------+  +-------------------------------+  +-------------------------------+
| [+ Novo Pedido / Orçamento]  [🔍 Buscar cliente ou produto...] [Produção v] [Pagamento v] [Ordem v]|
| 3 pedidos · por entrega mais próxima                                    [Limpar busca e filtros]  |
+---------------------------------------------------------------------------------------------------+
|  +---------------------------------------------+  +---------------------------------------------+ |
|  | Camila Andrade     [⏰ ENTREGAR HOJE 02/12] |  | Rafael Costa          [Entrega: 05/12/2026]  | |
|  | 2x Kit de Colorir Reutilizável              |  | 6x Chaveiro Nome Personalizado 3D           | |
|  |                                             |  | 4x Chaveiro com logo da empresa             | |
|  | 📝 Tema Dinossauros e Unicórnio.            |  | 📝 3 azul/branco e 3 rosa/branco.           | |
|  | [Imprimindo v] [Sinal Pago]       R$ 76,00  |  | [Aprovado / Na Fila v] [Pendente] R$ 100,00 | |
|  |                            falta R$ 38,00   |  |                          Total · 2 itens    | |
|  |---------------------------------------------|  |---------------------------------------------| |
|  | [+ Item] [✓ Receber R$ 38,00] [Cobrar]      |  | [+ Item] [✓ Receber R$ 100,00] [Cobrar]     | |
|  +---------------------------------------------+  +---------------------------------------------+ |
+---------------------------------------------------------------------------------------------------+
```

### Campos do Pedido (`+ Novo Pedido / Orçamento`):
* **Cliente:** Digite parte do nome ou do telefone e escolha a cliente na lista (dá para usar as setas e o Enter). Se ela ainda não estiver cadastrada, escolha **+ Cadastrar “nome” como nova cliente** e preencha ali mesmo o WhatsApp e o endereço: a cliente e o pedido são salvos juntos. Com a cliente escolhida, **Editar** abre o cadastro dela por cima do pedido (Esc fecha só o cadastro) e **Trocar** volta à busca.
* **Itens do pedido:** Um pedido pode ter vários itens. Na caixa **Incluir item**, digite parte do nome e escolha um produto do catálogo (o subtotal vem do preço × quantidade) ou escolha **+ Incluir “texto” como descrição livre** para algo fora do catálogo. Em cada linha você ajusta a descrição, a quantidade e o subtotal. Se mudar o subtotal à mão (um desconto, um kit combinado), a linha mostra **Valor alterado à mão** e o valor não muda mais quando a quantidade muda. Embaixo de cada item aparece de onde ele veio e o dia em que entrou no pedido. A lixeira remove o item.
* **Total, Já recebido e Falta receber:** O total é a soma dos itens. Em **Já recebido (R$)** informe quanto a cliente já pagou no total (os atalhos **Nada**, **50%** e **Tudo** preenchem para você). O app mostra quanto falta e a situação: *Pendente*, *Sinal Pago* ou *Pago Total*. Se o recebido passar do total (um item saiu depois de pago), aparece um aviso.
* **Prazo de Entrega:** A data combinada com a cliente.
* **A definir:** Marque quando ainda não há data de entrega (comum em orçamentos). Ao escolher *Orçamento* num pedido novo, ela já vem marcada. O card e a mensagem do WhatsApp mostram "A Definir" no lugar da data. Quando combinar o prazo, desmarque e informe a data.
* **Status da Produção:** *Orçamento*, *Aprovado / Na Fila*, *Imprimindo*, *Pronto* ou *Entregue*.
* **Observações:** Espaço para cores escolhidas, nomes personalizados ou detalhes de embalagem. Nunca vão para a cliente (nem na mensagem, nem na imagem).
* **Contato com a cliente:** Ao editar um pedido, aparece no fim do formulário o último contato (ex.: *Último: 04/12 14:20 · Orçamento aberto no WhatsApp · Pix R$ 54,00 · válido até 11/12*). Clique para ver a linha do tempo inteira: cada mensagem aberta no WhatsApp pela prévia, o **Cliente aprovou** e as mudanças de status (pelo cartão ou pelo formulário). O texto diz "aberto" porque o app não sabe se você chegou a enviar.

### Recursos da Tela e Por que Importam:
* **Cartões de Alerta no Topo e Etiquetas de Prazo:**
  * **Como usar:** Os pedidos são ordenados automaticamente pelo prazo mais próximo. Itens atrasados ficam com borda vermelha (`⚠️ ATRASADO`) e os do dia ficam destacados (`⏰ ENTREGAR HOJE`). Os pedidos com prazo "A Definir" vêm depois dos que têm data, e os entregues ficam no fim. Pedidos sem data não contam como atrasados.
  * **Por que importa:** Elimina o estresse de tentar lembrar de cabeça o que precisa ser impresso primeiro.
* **Busca e Ordem:**
  * **Como usar:** Digite na busca o nome ou o telefone da cliente, o produto ou algo das observações. Não precisa de acento nem de maiúsculas ("decoracao" encontra "Decoração"), e o telefone pode ser digitado sem a máscara. Escolha a ordem: entrega mais próxima, entrega mais distante, cadastrados recentemente ou cliente (A–Z). **Limpar busca e filtros** volta à lista completa.
  * **Por que importa:** Quando a cliente chama no WhatsApp, você acha o pedido dela em segundos.
* **Troca Rápida de Status, "+ Item" e "Receber":**
  * **Como usar:** Mude o status direto no cartão do pedido. A cliente pediu mais uma peça depois de pagar o sinal? Clique em **+ Item** no cartão: o pedido abre direto na caixa de incluir item, e o total e o que falta são recalculados (o sinal já pago continua valendo). Ao clicar em **Receber R$ X**, o pedido fica quitado e o sistema pergunta se você deseja lançar esse valor no Fluxo de Caixa. Ao salvar um pedido em que o **Já recebido** aumentou (o sinal, por exemplo), ele também oferece lançar a diferença.
  * **Por que importa:** Evita digitação dupla, mantém um pedido só por cliente mesmo quando ela pede mais coisas, e garante que nenhuma venda paga fique de fora do seu controle financeiro.
  * Um pedido **Entregue** não aceita itens novos: para mudar os itens, volte antes o status da produção (ou crie um pedido novo).
* **Ver os pedidos de uma cliente:** Na aba **Clientes**, clique em **Ver pedidos**. A Fila mostra todos os pedidos dela, inclusive os entregues, com a etiqueta **Cliente: nome ✕**. Clique no ✕ para voltar a todos.
* **Botão "Cobrar / Avisar no WhatsApp" (prévia antes de abrir):**
  * **Como usar:** Num orçamento, o botão se chama **Enviar orçamento** (e **↻ Retomar conversa** quando a cliente está há 3 dias sem responder). Ele abre uma **prévia**, com a cliente em destaque (nome e telefone do cadastro), a **etapa** e a mensagem pronta, que você pode mudar só neste envio. A etapa já vem certa: a do status do pedido, ou **Cobrança** quando o pedido está Pronto ou Entregue e ainda falta receber. Cada etapa tem o seu roteiro, que cumprimenta pelo primeiro nome: **Orçamento** (itens, total, validade e o sinal), **Retomada** (para retomar um orçamento sem resposta, sem pressão), **Aprovado / Na Fila**, **Imprimindo**, **Pronto** (retirada ou entrega e o restante), **Entregue** (agradecimento) e **Cobrança**.
  * **Pix deste envio:** escolha o valor na hora: **Sinal sugerido** (o % dos Dados do ateliê sobre o total, descontando o que já foi pago), **Restante** (o que falta receber), **Outro valor** (avisa se passar do restante) ou **Sem Pix**. Pedido quitado ou brinde de R$ 0,00 não tem Pix. Mudou o texto e depois trocou a etapa ou o valor? O app pergunta antes de refazer o texto.
  * **Imagem do orçamento ou da cobrança:** com **Incluir a imagem** marcado, vai junto um resumo bonito com os itens, o total, o prazo, a validade (no orçamento), o já pago e o que falta, o valor do Pix e o QR Code (que dá para desmarcar). A imagem nunca leva observações, endereço nem telefone.
  * **Como enviar (dois passos, porque o computador copia uma coisa por vez):** 1) **Abrir no WhatsApp**: a imagem é copiada e a conversa da cliente abre com o texto; cole a imagem com **Ctrl+V** e envie. 2) Volte ao app (a prévia continua aberta, com **Copiar Pix** em destaque), clique em **Copiar Pix** e cole numa **mensagem separada**: só o código, para a cliente copiar com um toque no celular. **Copiar texto** e **Copiar imagem** também estão ali.
  * **Cliente sem WhatsApp no cadastro:** **Abrir no WhatsApp** fica desativado e aparece **Editar cliente** para incluir o número sem sair da prévia; enquanto isso, as cópias funcionam.
  * **Sem chave Pix cadastrada:** a prévia avisa e o link **Abrir** leva aos Dados do ateliê; ao salvar, a prévia já mostra o Pix.
  * **Por que importa:** A cliente recebe um orçamento com cara de proposta e paga o valor certo sem perguntar "qual o Pix?" nem digitar centavos. O app só abre a conversa: quem envia é sempre você.
* **"Cliente aprovou" (nos cartões em Orçamento):**
  * **Como usar:** A cliente disse sim? Clique em **✓ Cliente aprovou** no cartão. Se o prazo ainda estiver "A Definir", o app pergunta a data combinada (ou **Deixar "A Definir"**). O pedido vai para **Aprovado / Na Fila** e já abre a prévia da **Cobrança** com o **sinal sugerido** no Pix; se o sinal já estiver pago, abre o aviso de **Aprovado / Na Fila**. Feche a prévia (Esc) se não quiser mandar nada agora.
  * **Por que importa:** Um clique faz três coisas: muda o status, guarda o prazo e prepara a cobrança do sinal, enquanto a conversa ainda está quente.
* **Validade e "Sem resposta" (orçamentos já enviados):**
  * **Como usar:** Depois que você abre o orçamento no WhatsApp pela prévia, o cartão mostra *💬 Enviado em 04/12 14:20 · válido até 11/12*. A validade é a que foi prometida naquele envio: mudar os dias nos Dados do ateliê depois não muda o que já foi prometido. Passou a data, aparece o selo **Vencido** (só um aviso: você decide se mantém o preço). Com **3 dias ou mais** sem aprovação, aparece **Sem resposta há N dias** e o botão do WhatsApp vira **↻ Retomar conversa**, que abre a prévia no roteiro de Retomada. No filtro de Produção, **Orçamentos sem resposta** mostra só esses. Orçamentos nunca enviados pelo app ficam de fora.
  * **Por que importa:** Nenhum orçamento esquecido: toda manhã, um filtro mostra quem precisa de um "oi" de novo.
* **Aviso ao mudar o status:** Ao trocar o status pela troca rápida do cartão, aparece por uns 8 segundos o aviso *Status atualizado para "Pronto". Avisar Camila no WhatsApp?* com o botão **Avisar no WhatsApp**, que abre a prévia na etapa nova (no Pronto, já com o restante no Pix). Ele some sozinho e não atrapalha quem muda vários status seguidos. Não aparece para cliente sem WhatsApp, nem quando o status muda pelo formulário do pedido.

---

## 👥 Tela 3: Clientes

O cadastro de quem compra de você: nome, WhatsApp e endereço, num lugar só.

```text
+---------------------------------------------------------------------------------------------------+
| Clientes                                [🔍 Nome, telefone ou endereço...] [Ordenar v] [+ Nova Cliente] |
| 3 clientes cadastradas · 3 com pedido em aberto                                                   |
+---------------------------------------------------------------------------------------------------+
|  +------------------------------------------+  +------------------------------------------+       |
|  | (CA) Camila Andrade             [✎] [🗑] |  | (RC) Rafael Costa               [✎] [🗑] |       |
|  |      (11) 98888-7777                     |  |      (11) 97777-6666                     |       |
|  | 📍 Rua das Acácias, 120...      [Copiar] |  | Sem endereço cadastrado                  |       |
|  | [1 pedido] [1 em aberto]                 |  | [1 pedido] [1 em aberto]                 |       |
|  | [Ver pedidos]       [+ Pedido] [WhatsApp]|  | [Ver pedidos]       [+ Pedido] [WhatsApp]|       |
|  +------------------------------------------+  +------------------------------------------+       |
+---------------------------------------------------------------------------------------------------+
```

### Campos da Cliente (`+ Nova Cliente`):
* **Nome:** Obrigatório.
* **WhatsApp:** Opcional, com DDD, como `(11) 99999-8888`. Se o número já for de outra cliente, aparece um aviso para conferir se não é a mesma pessoa, mas dá para salvar assim mesmo (mãe e filha podem dividir o número).
* **Endereço:** Opcional e livre: rua, número, complemento, bairro e cidade, ou algo como "Retira no ateliê".

### Recursos da Tela e Por que Importam:
* **Busca e Ordem:** Encontre a cliente pelo nome, telefone (sem a máscara) ou endereço. Ordene por nome ou por quem fez pedido mais recentemente.
* **Copiar endereço:** Põe o endereço na área de transferência, para colar no app de entrega.
* **WhatsApp, + Pedido e Ver pedidos:** Abrem a conversa com a cliente, um pedido novo já com ela escolhida e a Fila só com os pedidos dela.
* **Corrigir o telefone uma vez só:** O pedido usa o cadastro da cliente. Corrigiu o WhatsApp dela? Todos os pedidos já usam o número novo.
* **Excluir:** Só para cliente sem pedidos. Se ela tiver pedidos, exclua os pedidos antes.
* **Clientes que já existiam:** Ao atualizar o app, cada nome que aparecia nos pedidos virou uma cliente. Se o mesmo nome aparecia com telefones diferentes, ficou uma cliente para cada telefone. Confira a aba e edite o que precisar.

---

## 💰 Tela 4: Fluxo de Caixa & Reserva de Manutenção

Mostra claramente se o seu trabalho está dando lucro real e separa dinheiro para manter sua impressora funcionando.

```text
+-----------------------+  +-----------------------+  +-----------------------+  +-----------------------+
| RECEITA TOTAL (+)     |  | DESPESAS TOTAIS (-)   |  | SALDO LÍQUIDO (=)     |  | RESERVA MANUTENÇÃO    |
| R$ 70,00              |  | R$ 133,40             |  | -R$ 63,40             |  | R$ 7,00 (10% vendas)  |
+-----------------------+  +-----------------------+  +-----------------------+  +-----------------------+
| NOVO LANÇAMENTO RÁPIDO             | BALANÇO VISUAL & DISTRIBUIÇÃO DE GASTOS [Filtro Mês]        |
| [+ Entrada]   [- Saída]            |                                                               |
| Categoria:  (Gerenciar categorias) |                                                               |
| [Filamento PLA/PETG             v] |   [Gráfico de Barras:          [Gráfico de Rosca:             |
| Descrição: [Rolo PLA Preto 1kg ]   |    Entradas vs Saídas]          Gastos por Categoria]         |
| Valor: [108,90]  Data: [02/12/26]  |                                                               |
| [        Salvar Lançamento       ] |                                                               |
+------------------------------------+---------------------------------------------------------------+
```

### Recursos e Campos:
* **Novo Lançamento Rápido (+ Entrada / - Saída):**
  * **Como usar:** Escolha se entrou dinheiro (venda avulsa/sinal) ou saiu dinheiro (*Filamento PLA/PETG*, *Peças & Manutenção*, *Argolas/Embalagens/Insumos*, *Energia/Outros*), informe a descrição, valor e data.
  * **Por que importa:** Você passa a saber exatamente quanto gastou na reposição de filamentos e insumos no mês versus quanto faturou.
* **Categorias Financeiras** (link **Gerenciar categorias**, ao lado do campo Categoria, ou **Configurações → Categorias Financeiras**):
  * **Como usar:** Escolha a aba **Entradas** ou **Saídas**, digite o nome e clique em **Adicionar**. A categoria nova já aparece no lançamento rápido. Pelo lápis você renomeia (os lançamentos antigos passam a usar o novo nome) e pela lixeira você exclui (os lançamentos antigos continuam no histórico com o nome que tinham).
  * **Categorias padrão:** *Venda de Peça / Kit*, *Sinal / Encomenda* e *Outras Entradas*; *Filamento PLA/PETG*, *Peças & Manutenção*, *Argolas / Embalagens / Insumos* e *Energia / Outros*. Elas vêm com o app, aparecem com o selo **Padrão** e não podem ser alteradas nem excluídas (a *Venda de Peça* é a usada quando um pedido é quitado).
  * **Por que importa:** Cada ateliê tem gastos próprios (frete, anúncios, ferramentas...). Com categorias suas, o gráfico **Gastos por Categoria** mostra para onde o dinheiro está indo de verdade.
* **Card Reserva Manutenção (10%):**
  * **Como usar:** Calculado automaticamente sobre todas as entradas registradas.
  * **Por que importa:** Na impressão 3D, bicos desgastam e placas PEI precisam de reposição ou duplicação para agilizar a produção. Separar esses 10% garante que você tenha dinheiro reservado para comprar sua segunda placa e novos bicos sem tirar do seu lucro pessoal.
* **Gráficos Visuais e Filtro por Mês:**
  * **Como usar:** Selecione um mês específico ou clique em **Tudo** para comparar entradas e saídas e ver onde está concentrado o seu gasto.
  * **Por que importa:** Dá clareza imediata da saúde financeira do ateliê em segundos.

---

## 🧮 Tela 5: Calculadora Rápida de Preço

Ajuda a definir o preço justo antes de cadastrar um produto novo ou responder a um orçamento personalizado.

```text
+-------------------------------------------------------+  +-----------------------------------------+
| DADOS DA PEÇA OU KIT                                  |  | RESUMO DA PRECIFICAÇÃO                  |
| Peso do Fatiador (g): [ 35 ]   Preço Kg (R$): [110]   |  | Filamento + Energia + Extras:  R$ 9,10  |
| Tempo Impressão (h):  [ 1.5]   Hora-Máq (R$): [2.5]   |  | Reserva Manutenção (10%):      R$ 0,91  |
| Insumos Extras (R$):  [1.50]   Desgaste (%):  [ 10]   |  | Custo Real Total de Produção:  R$ 10,01 |
| Margem de Lucro (%):  [ 120]                          |  |                                         |
|                                                       |  | PREÇO SUGERIDO: R$ 22,02                |
|                                                       |  | Lucro líquido estimado: R$ 12,01        |
|                                                       |  | [ Salvar no Catálogo ] [Gerar Orçamento] |
+-------------------------------------------------------+  +-----------------------------------------+
```

### Campos e Recursos:
* **Peso (g) e Preço do Kg (R$):** Calcula o custo exato do filamento gasto segundo o seu fatiador (Cura, OrcaSlicer, Bambu Studio, etc.).
* **Tempo (h) e Hora-Máquina (R$/h):** Cobre a energia elétrica e o tempo que a impressora fica ocupada.
* **Insumos Extras (R$):** Valor de argolas, correntes, caixinhas de giz de cera, imãs ou saquinhos de embalagem.
* **Taxa Desgaste/Bico (%):** Embute no preço do cliente a manutenção da sua impressora.
* **Margem de Lucro (%):** Define quanto você quer ganhar livre acima do custo real.
* **Botão "Salvar direto no Catálogo":**
  * **Como usar:** Assim que chegar no preço ideal, clique neste botão para abrir o cadastro do catálogo já com o preço sugerido, peso e tempo preenchidos.
  * **Por que importa:** Evita que você cobre barato demais sem perceber e garante que cada kit ou peça nova já entre no catálogo dando lucro real.
* **Botão "Gerar Orçamento":**
  * **Como usar:** Para uma peça sob encomenda (que não vai para o catálogo), clique em **Gerar Orçamento**: a Fila abre um pedido novo em **Orçamento**, com prazo **A Definir** e um item **Peça 3D sob encomenda** (quantidade 1, valor = preço sugerido). Mude a descrição para o nome da peça, escolha a cliente e salve. O peso e o tempo de impressão ficam nas **observações**, que nunca vão para a cliente.
  * **Por que importa:** Do cálculo ao orçamento no WhatsApp em poucos cliques, sem copiar valores à mão.

---

## 💡 Rotina Sugerida (Passo a Passo no Dia a Dia)

1. **Criou uma peça ou kit novo?** Calcule na **Calculadora Rápida** e clique em **Salvar direto no Catálogo** com uma boa foto.
2. **Cliente pediu orçamento no WhatsApp?** Envie o card pelo botão **Enviar Foto + Texto** (ou **Copiar Foto** no PC). Ela não sabe o que quer ("o que tem para o Natal?")? Use **Selecionar → Gerar PDF** (ou **Seleções → Reusar**) e mande 1 PDF em vez de várias fotos; quando ela responder com os números, **Seleções → Criar orçamento**. Peça sob encomenda? **Calculadora → Gerar Orçamento**. Salve o pedido em *Orçamento* e use **Enviar orçamento** no cartão para mandar a imagem do orçamento e o Pix do sinal. Ela aprovou? **✓ Cliente aprovou** no cartão e mande a cobrança do sinal.
3. **Toda manhã:** No filtro de Produção, escolha **Orçamentos sem resposta** e use **↻ Retomar conversa** em quem está há 3 dias ou mais sem responder.
4. **Cliente fechou o pedido?** Cadastre na **Fila de Pedidos & Prazos** escolhendo a cliente (ou cadastrando-a ali mesmo), incluindo os itens (do catálogo ou com descrição livre), o sinal recebido e a data de entrega. Pediu mais uma peça depois? Use **+ Item** no cartão do pedido.
5. **Recebeu sinal, quitou pedido ou comprou rolo de filamento?** Registre no **Fluxo de Caixa** e acompanhe sua **Reserva de Manutenção** crescer para comprar sua nova placa e bicos.
6. **Toda sexta-feira:** Clique em **Configurações → Exportar Backup** no topo da tela para manter seus dados 100% seguros.