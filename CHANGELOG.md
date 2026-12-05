# Changelog

Todas as mudanças relevantes deste projeto. O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [1.11.1] - 2026-12-05

### Corrigido
- **Fotos no PDF das seleções**: fotos de links da internet ficavam de fora do PDF (com o quadro cinza da categoria) mesmo aparecendo no catálogo. Agora o PDF usa as mesmas fotos que o catálogo mostra:
  - fotos em **WebP**, **AVIF**, GIF ou BMP, comuns em lojas e CDNs, entram no PDF (antes só PNG e JPEG);
  - o download usa a mesma rede do catálogo, com o proxy e os certificados do Windows (antivírus que inspeciona HTTPS deixava todas as fotos de link de fora) e pedindo a foto como um navegador;
  - links que respondem sem tipo de imagem (S3, Firebase) e com até 5 redirecionamentos também entram, e o tempo para baixar cada foto passou de 3,5 s para 8 s, para seleções grandes numa internet de casa;
  - **PNG com fundo transparente** vai com fundo branco no PDF (antes, preto). Ao escolher uma foto do computador com fundo transparente, ela também fica com fundo branco no catálogo;
  - a foto vertical do celular respeita a orientação.
- Quando uma foto não entra no PDF, o motivo fica no log do app (por exemplo, *respondeu 404* ou *não respondeu em 8 s*), só com o domínio do link.

## [1.11.0] - 2026-12-05

### Alterado
- **O app agora se chama Maker Catalog**, e o nome do ateliê passou a ser seu: **Configurações → Dados do ateliê → Nome do ateliê** (até 40 caracteres). Ele vai nas mensagens do WhatsApp (catálogo, produto e os roteiros dos pedidos), no card do produto, na imagem do orçamento e da cobrança, no PDF das seleções, no Modo Vitrine e no topo do app. Sem nome, os textos ficam sem ele (*Feito sob encomenda!*, *CATÁLOGO*, *Segue o orçamento do seu pedido:*) e o topo mostra **Maker Catalog**.
- **Quem já usava o app não precisa fazer nada**: o nome que ia fixo nas mensagens vira o nome do ateliê, a pasta de dados passa a ser `%APPDATA%\Maker Catalog` (o banco vira `maker-catalog.db`) e as seleções vão para `Documentos\Maker Catalog\Seleções`. As pastas são movidas sozinhas na primeira abertura, sem perder nada; se não der para mover, o app continua usando as antigas.
- O instalador passa a ser `maker-catalog-<versão>-setup.exe` e o atalho, **Maker Catalog**. Se o app estava fixado na barra de tarefas, fixe de novo pelo atalho novo.
- O **nome do recebedor do Pix** já vem do nome do ateliê (e acompanha enquanto você não digitar outro). Não há mais um nome padrão: com chave Pix, o nome do recebedor é obrigatório.
- O código do Pix identifica o pedido com `MC` + o id (antes, `ND`).
- O backup (`.json`) passa para o formato versão 10, com o nome do ateliê. Backups antigos (inclusive os feitos com o nome antigo do app) continuam entrando e mantêm o nome atual. O arquivo exportado se chama `maker-catalog-backup-<data>.json`, e o card salvo, só `<produto>.png`.
- Banco de dados: migração 11 (só dados: o nome do ateliê de quem já usava o app), aplicada sozinha na abertura, com cópia de segurança antes.

## [1.10.0] - 2026-12-04

### Alterado
- **Filtro por etiquetas** ([#9](https://github.com/Valdeirsk8/maker-catalog/issues/9)): com várias etiquetas marcadas, o catálogo mostra os produtos que têm **qualquer uma** delas (antes, só os que tinham todas). Continua somando com a categoria, o preço e a busca.
- Com duas etiquetas marcadas, a seleção em PDF sugere o título **"Ideias de Natal e Páscoa"**.
- Quando as etiquetas marcadas não cabem numa linha, a faixa de etiquetas quebra em mais linhas, em vez de cortar as últimas.

## [1.9.0] - 2026-12-04

### Adicionado
- **Atendimento guiado no WhatsApp** ([#6](https://github.com/Valdeirsk8/maker-catalog/issues/6)): o botão **Cobrar / Avisar no WhatsApp** abre uma **prévia** antes da conversa, com a cliente em destaque, a etapa e a mensagem pronta (editável só neste envio). São 7 roteiros, um por etapa (**Orçamento**, **Retomada**, **Aprovado / Na Fila**, **Imprimindo**, **Pronto**, **Entregue** e **Cobrança**), que cumprimentam pelo primeiro nome e tratam um item ou vários, nada pago, parcial, quitado e brinde.
- **Pix copia e cola gerado no app**, sem internet: o valor é escolhido na hora (**sinal sugerido**, **restante**, **outro valor** ou **sem Pix**) e **Copiar Pix** copia só o código, para colar numa mensagem separada. Pedido quitado ou de R$ 0,00 não tem Pix.
- **Imagem do orçamento e da cobrança** (PNG, no padrão do card do produto): itens, total, prazo, validade, já pago e o que falta, o valor do Pix e o QR Code. Nunca leva observações, endereço nem telefone. **Abrir no WhatsApp** copia a imagem e abre a conversa da cliente; a prévia continua aberta para o passo 2, **Copiar Pix**.
- **Aviso ao mudar o status** pela troca rápida do cartão: *Status atualizado para "Pronto". Avisar Camila no WhatsApp?*, com o botão que abre a prévia na etapa nova. Some sozinho em cerca de 8 s.
- **Cliente aprovou** nos cartões em Orçamento: pergunta o prazo se estiver "A Definir", passa o pedido para **Aprovado / Na Fila** e já abre a prévia da **cobrança do sinal** (ou o aviso de Aprovado, se o sinal já foi pago).
- **Linha do tempo de contato** no pedido (*Contato com a cliente*): cada mensagem aberta no WhatsApp pela prévia, com o Pix e a validade, o **Cliente aprovou** e as mudanças de status, pelo cartão ou pelo formulário.
- **Validade e "Sem resposta"**: o cartão do orçamento enviado mostra quando foi e até quando vale (a validade prometida não muda se a configuração mudar), o selo **Vencido** e, com 3 dias ou mais sem aprovação, **Sem resposta há N dias**, com o botão do WhatsApp virando **Retomar conversa**. Num orçamento, o botão se chama **Enviar orçamento**. Novo filtro de Produção: **Orçamentos sem resposta**.
- **Calculadora → Gerar Orçamento**: abre um pedido novo em Orçamento, com prazo A Definir e uma **Peça 3D sob encomenda** pelo preço sugerido; o peso e o tempo ficam só nas observações.
- **Configurações → Dados do ateliê** ganha o **Pix** (tipo e chave, nome do recebedor e cidade, já no formato do Pix), o **sinal sugerido** (padrão 50%), a **assinatura** das mensagens e o botão **Testar Pix de R$ 0,01**.

### Alterado
- Cliente sem WhatsApp no cadastro: a prévia não abre a conversa (antes abria o WhatsApp sem número); as cópias funcionam e o atalho **Editar cliente** inclui o número sem sair da prévia.
- O backup (`.json`) passa para o formato versão 9, com o Pix, o sinal e a assinatura nos Dados do ateliê e a linha do tempo de cada pedido. Um backup da versão 8 mantém o Pix atual e importa os pedidos com a linha do tempo vazia; **Limpar Exemplos** mantém os Dados do ateliê.
- Banco de dados: migração 10 (tabela da linha do tempo dos pedidos), aplicada sozinha na abertura, com cópia de segurança antes.

## [1.8.0] - 2026-12-04

### Adicionado
- **Seleção de produtos em PDF** ([#7](https://github.com/Valdeirsk8/maker-catalog/issues/7)): para a cliente que "não sabe o que quer", marque alguns produtos e gere **um PDF no formato da tela do celular**, com capa em mosaico, uma página por produto com número grande e o botão **Quero este no WhatsApp**, e uma página final com **Escolher vários itens** e **Falar com o ateliê**. A cliente toca no botão e o WhatsApp do ateliê abre com a mensagem pronta ("Oi! Gostei do item 5 da lista L12 - Ideias de Natal: ... Quantidade: "). Com 9 itens ou mais, o PDF põe 2 produtos por página. Até 30 produtos por PDF.
- No modo seleção, a ordem em que os produtos são marcados é a numeração do PDF (o número aparece no card); a barra mostra a faixa de preço e **Gerar PDF (N)**. O título é sugerido pelo filtro ("Ideias de Natal" com a etiqueta Natal filtrada), e o PDF é gravado sem perguntar nada em `Documentos\nessadaia Maker 3D\Seleções`, com um nome legível (`Ideias de Natal - Camila - L12.pdf`).
- Tela **Seleção L12 pronta**: **Abrir conversa** (WhatsApp da cliente com a legenda pronta), **Mostrar na pasta** (para anexar o PDF), **Abrir PDF** e **Ajustar seleção** (volta ao catálogo e refaz a mesma L12).
- Gaveta **Seleções** no catálogo: fixadas e recentes, busca por título, cliente ou código, avisos de "vencida" e de itens que saíram do catálogo, **Reusar** (a mesma lista com nome, foto e preço atuais, para a próxima cliente), **Criar orçamento** (marque os itens que a cliente escolheu e o pedido abre em *Orçamento*, com o preço da lista enquanto ela vale), **Fixar** e **Excluir**.
- Filtro de preço **Até R$ 20 · Até R$ 50 · Qualquer** no catálogo.
- **Configurações → Dados do ateliê**: o WhatsApp do ateliê (que recebe as respostas do PDF) e a validade das seleções e orçamentos (padrão 7 dias).

### Alterado
- O formulário de pedido aceita itens com preço combinado por unidade (o da lista): mudar a quantidade recalcula o subtotal até você editá-lo à mão.
- Migração 9 do banco: cria as tabelas das seleções. Os dados existentes não mudam, e a cópia de segurança é feita antes, como sempre.
- O backup (`.json`) passa para o formato versão 8, com as seleções (mesmo código L, itens na ordem e o contador) e os Dados do ateliê. Um backup antigo entra sem seleções e mantém os Dados do ateliê atuais; **Limpar Exemplos** apaga as seleções e mantém os Dados do ateliê.

## [1.7.0] - 2026-12-04

### Adicionado
- **Etiquetas nos produtos** ([#8](https://github.com/Valdeirsk8/maker-catalog/issues/8)): marque para quem ou quando cada peça serve (*Natal*, *Lembrancinha*, *Dia das Mães*, *Infantil*...), até 8 por produto, sem cadastro prévio. O campo **Etiquetas** do produto tem autocompletar (sem se preocupar com acento ou maiúscula), sugestões de um clique e aceita colar várias de uma vez. *natal*, *Natal* e *#natal* são a mesma etiqueta. As etiquetas são só suas: nunca aparecem no Modo Vitrine, no WhatsApp nem no card.
- **Filtro por etiquetas** no catálogo: a faixa **Etiquetas** mostra as mais usadas com a contagem, **Mais (N)** guarda o resto e **Sem etiqueta** mostra o que falta etiquetar. Várias etiquetas marcadas mostram os produtos que têm todas, somando com a categoria e a busca. A busca por texto também encontra as etiquetas. Cada card mostra até 3 etiquetas, e clicar numa liga ou desliga o filtro.
- **Modo seleção** (botão **Selecionar**): marque vários produtos (ou todos os visíveis) e use **Etiquetar (N)** para pôr ou tirar etiquetas de todos de uma vez.
- **Configurações → Etiquetas de Produtos**: renomeie uma etiqueta em todos os produtos, junte duas parecidas ("Natalino" em "Natal") ou tire uma de todos.
- Os produtos de exemplo vêm com etiquetas.

### Alterado
- Com algum filtro ligado, o catálogo mostra quantos produtos sobraram e o botão **Limpar filtros**. Quando nada combina, aparece "Nenhum produto combina com esses filtros".
- Migração 8 do banco: cria a tabela das etiquetas dos produtos. Os dados existentes não mudam, e a cópia de segurança é feita antes, como sempre.
- O backup (`.json`) passa para o formato versão 7, com as etiquetas de cada produto. Um backup antigo entra sem etiquetas; um arquivo editado à mão com etiquetas demais ou inválidas entra com as que couberem.

## [1.6.0] - 2026-12-03

### Adicionado
- **Cadastro de clientes** ([#3](https://github.com/Valdeirsk8/maker-catalog/issues/3)): nova aba **Clientes**, com nome, WhatsApp e endereço (opcional). Busque por nome, telefone ou endereço e ordene por nome ou pelo pedido mais recente. Cada card mostra o telefone formatado, o endereço com o botão **Copiar** e quantos pedidos a cliente tem. Os botões **WhatsApp**, **+ Pedido** e **Ver pedidos** levam direto à conversa, a um pedido novo e à Fila filtrada por ela.
- No pedido, o campo **Cliente** busca no cadastro por nome ou telefone. Uma cliente nova pode ser cadastrada ali mesmo, com WhatsApp e endereço. Com a cliente escolhida, **Editar** abre o cadastro dela por cima do pedido.
- Telefone já cadastrado para outra cliente gera um aviso, sem impedir o cadastro.
- **Pedido com vários itens** ([#4](https://github.com/Valdeirsk8/maker-catalog/issues/4)): inclua quantos itens quiser no mesmo pedido, do catálogo (busca pelo nome, com o subtotal pelo preço × quantidade) ou com descrição livre. Cada item mostra de onde veio, o dia em que entrou e se o subtotal foi alterado à mão. O total é a soma dos itens.
- **Pagamento pelo valor recebido**: em vez de escolher "Sinal 50% Pago", informe quanto a cliente já pagou (com atalhos Nada, 50% e Tudo). O app calcula quanto falta e a situação (*Pendente*, *Sinal Pago* ou *Pago Total*), e avisa quando o recebido passa do total. Ao salvar com mais valor recebido, oferece lançar a diferença no Fluxo de Caixa.
- No card do pedido: a lista de itens (até 3, depois "+ N itens"), quanto falta receber e os botões **+ Item**, que abre o pedido direto na caixa de incluir item, e **Receber R$ X**, que quita o restante e oferece o lançamento no caixa.

### Alterado
- O pedido passa a apontar para a cliente do cadastro. Corrigir o telefone da cliente corrige o WhatsApp de todos os pedidos dela.
- Migração 6 do banco: cria as clientes a partir dos pedidos que já existem. Nomes iguais (sem diferenciar maiúsculas e acentos) viram uma cliente só; o mesmo nome com telefones diferentes vira uma cliente por telefone. A cópia de segurança é feita antes, como sempre.
- O backup (`.json`) passa para o formato versão 6, com as clientes. Um backup antigo, sem clientes, gera as clientes pela mesma regra da migração.
- A aba "Calculadora Rápida de Preço" passou a se chamar só **Calculadora**, para as cinco abas caberem na tela.
- Uma cliente pode ser excluída só se não tiver pedidos.
- A mensagem do WhatsApp lista os itens com o valor de cada um, o total, quanto já foi pago e quanto falta.
- O filtro de pagamento da Fila passa a ter *Pendente*, *Sinal Pago* e *Pago Total*.
- Um pedido entregue não aceita itens novos nem mudança nos itens: volte antes o status da produção ou crie um pedido novo.
- Migração 7 do banco: cada pedido existente vira um pedido de um item, e o valor recebido sai do status antigo do pagamento (*Sinal 50% Pago* = metade do total, *Pago Total* = tudo). A cópia de segurança é feita antes, como sempre.
- O backup versão 6 também leva os itens e o valor recebido de cada pedido. Backups antigos são convertidos pela mesma regra da migração 7.

### Corrigido
- O botão do WhatsApp com telefone de DDD 55 (Rio Grande do Sul) abria a conversa sem o código do país.

## [1.5.0] - 2026-12-03

### Adicionado
- **Busca na Fila de Pedidos** ([#1](https://github.com/Valdeirsk8/maker-catalog/issues/1)): encontre pedidos pelo nome ou telefone da cliente, pelo produto ou pelas observações, sem se preocupar com maiúsculas, acentos ou a máscara do telefone. Funciona junto com os filtros de produção e pagamento.
- **Ordenar a Fila** por entrega mais próxima (padrão), entrega mais distante, cadastrados recentemente ou cliente (A–Z). Uma linha mostra quantos pedidos foram encontrados, e **Limpar busca e filtros** volta à lista completa.
- **Prazo de entrega "A Definir"** ([#2](https://github.com/Valdeirsk8/maker-catalog/issues/2)): o prazo passou a ser opcional. Marque **A definir** no pedido (num orçamento novo ela já vem marcada) e o card e a mensagem do WhatsApp mostram "A Definir" no lugar da data. Pedidos sem data nunca aparecem como atrasados. Num pedido já aprovado, o selo fica em âmbar, para lembrar de combinar a data.
- **Corretor ortográfico em português** ([#5](https://github.com/Valdeirsk8/maker-catalog/issues/5)): clique com o botão direito numa palavra sublinhada para ver as sugestões ou adicioná-la ao dicionário. O botão direito também traz Recortar, Copiar, Colar e Selecionar tudo. O corretor fica desligado nas buscas, no nome da cliente e nas anotações internas do produto.

### Alterado
- Na ordem padrão da Fila, os pedidos entregues ficam no fim. Antes, um pedido entregue há meses aparecia no topo com o filtro em "Todos".
- A busca do catálogo também passou a ignorar acentos.
- O backup (`.json`) passa para o formato versão 5 e aceita pedidos sem prazo. Um backup feito numa versão mais nova do app é recusado com uma explicação.
- Migração 5 do banco: o prazo de entrega dos pedidos pode ficar vazio. A tabela de pedidos é recriada com os mesmos dados, e a cópia de segurança é feita antes, como sempre.

## [1.4.0] - 2026-12-03

### Adicionado
- **Categorias de Produtos** (em Configurações ou pelo link **Gerenciar** no cadastro de produto): cadastre categorias próprias para o catálogo, renomeie e exclua. As 4 que já existiam (Chaveiros, Kits, Decoração e Utilidades) continuam e vêm como padrão na instalação; elas não podem ser alteradas nem excluídas.
- Os botões de filtro do catálogo e a **Lista Completa** do WhatsApp seguem as categorias cadastradas, na ordem do cadastro. Cada categoria nova ganha uma cor própria no selo do card.
- O backup (`.json`) passa a levar as categorias de produtos criadas por você (formato versão 4). Backups antigos continuam abrindo e cadastram as categorias que os produtos do arquivo usam.

### Alterado
- Renomear uma categoria de produtos atualiza os produtos que a usam. Uma categoria só pode ser excluída quando nenhum produto a usa.
- Migração 4 do banco: cria a tabela de categorias de produtos com as padrão.

## [1.3.0] - 2026-12-03

### Adicionado
- **Categorias Financeiras** (em Configurações ou pelo link **Gerenciar categorias** no lançamento rápido): cadastre categorias próprias de entrada e de saída, renomeie e exclua. Renomear atualiza os lançamentos que usam a categoria; excluir mantém os lançamentos antigos com o nome que tinham. As 7 categorias que já existiam continuam e vêm como padrão na instalação; elas não podem ser alteradas nem excluídas.
- O backup (`.json`) passa a levar as categorias criadas por você (formato versão 3). Backups antigos continuam abrindo: as categorias atuais são mantidas e as que aparecem nos lançamentos do arquivo são cadastradas.

### Alterado
- O lançamento rápido só aceita categorias cadastradas para o tipo escolhido (entrada ou saída).
- O gráfico **Gastos por Categoria** repete as cores quando há mais categorias que cores, em vez de deixar fatias sem cor.
- Migração 3 do banco: cria a tabela de categorias com as padrão e cadastra as categorias que já aparecem em lançamentos antigos.

## [1.2.0] - 2026-12-02

### Alterado
- **Menu Configurações (⚙) no topo:** Exportar Backup, Importar Backup e Modo Vitrine saíram do topo e da barra do catálogo e foram para esse menu. Ele abre por clique e funciona pelo teclado (setas e Esc). O Modo Vitrine pode ser ligado de qualquer aba e leva direto ao catálogo. **Limpar Exemplos** continua no topo enquanto houver dados de exemplo.

### Adicionado
- **Sobre o app** (em Configurações): versão instalada e situação da atualização automática (em dia, baixando ou pronta para instalar).

### Corrigido
- Uma cópia do app aberta com outra pasta de dados (`NESSADAIA_DATA_DIR`, usada nos testes) não fecha mais por achar que o app instalado já estava aberto.

## [1.1.0] - 2026-12-02

### Adicionado
- **Atualização automática:** com o app aberto, ele procura versões novas no GitHub Releases (15 s depois de abrir e depois a cada 4 h) e baixa em segundo plano, só a diferença quando possível. Quando termina, mostra o aviso **Nova versão pronta**: **Atualizar agora** fecha, instala e reabre o app sozinho; com **Depois**, a versão é instalada em silêncio quando o app for fechado.
- **Migrações do banco:** o app cria e atualiza o banco sozinho ao abrir. Antes de alterar um banco existente, guarda uma cópia (`backups/`, 5 últimas). Cada migração roda em sua própria transação, então uma falha não deixa nada pela metade. O app também confere a integridade do arquivo e recusa abrir dados gravados por uma versão mais nova.
- Histórico das migrações aplicadas (`schema_migrations`) e log em arquivo (`logs/main.log`) para diagnóstico.
- Mensagens claras, em vez de falha silenciosa, quando o banco não pode ser aberto.

### Observação
- Quem usa a 1.0.0 precisa instalar a 1.1.0 manualmente uma vez. A partir dela, as próximas versões chegam sozinhas.

## [1.0.0] - 2026-12-02

Primeira versão desktop (Electron) do protótipo web validado.

### Adicionado
- **Catálogo & Vitrine:** cadastro de produtos/kits com foto (otimizada automaticamente), busca, filtro por categoria, Modo Vitrine para print/Stories, lista completa para o WhatsApp.
- **Compartilhamento:** card promocional com foto e preço; "Enviar Foto + Texto" copia o card e abre o WhatsApp com o texto; Copiar Foto, Baixar Card e Só Texto.
- **Fila de Pedidos & Prazos:** pedidos ordenados pelo prazo, alertas de atrasado/entregar hoje, troca rápida de status, "Marcar Pago Total" com lançamento automático no caixa e cobrança pelo WhatsApp.
- **Fluxo de Caixa:** lançamentos de entrada/saída, filtro por mês e tipo, gráficos, saldo líquido e reserva de manutenção de 10%.
- **Calculadora Rápida de Preço:** custo de filamento, hora-máquina, insumos, desgaste e margem, com "Salvar direto no Catálogo".
- **Backup:** exportar/importar `.json` compatível com a versão web (permite migrar os dados do navegador) e dados de exemplo na primeira execução.
- Banco de dados SQLite local, instalador Windows (NSIS) e janela ajustada ao notebook 1366×768.

### Corrigido (em relação ao protótipo)
- A data de "hoje" usava UTC e virava o dia após as 21h no horário de Brasília (prazos e lançamentos com a data errada).
- O botão "Sair do Modo Vitrine" aparecia sempre no computador, mesmo fora do Modo Vitrine.
- "Enviar Foto + Texto" no computador copiava o texto e logo em seguida sobrescrevia com a imagem; agora a imagem vai para a área de transferência e o texto vai direto no link do WhatsApp.
- Textos digitados (nomes, observações) eram inseridos como HTML; agora são exibidos como texto.

[1.2.0]: https://github.com/Valdeirsk8/maker-catalog/releases/tag/v1.2.0
[1.1.0]: https://github.com/Valdeirsk8/maker-catalog/releases/tag/v1.1.0
[1.0.0]: https://github.com/Valdeirsk8/maker-catalog/releases/tag/v1.0.0
