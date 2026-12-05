# Arquitetura

O app segue **DDD** (Domain-Driven Design) com **arquitetura hexagonal** (Portas & Adaptadores) e organização de pastas **feature-first**: cada funcionalidade do negócio tem sua própria pasta, e as camadas ficam dentro dela.

```
src/
├── features/
│   ├── catalog/     Catálogo & Vitrine (produtos/kits, categorias, etiquetas, filtro de preço, modo seleção, textos de venda)
│   ├── selections/  Seleções de produtos em PDF (L12): HTML do PDF, links do WhatsApp do ateliê, gaveta, Reusar e rascunho de orçamento
│   ├── atelier/     Dados do ateliê (nome, WhatsApp, validade, Pix, sinal sugerido e assinatura) e o Pix copia e cola (BR Code, offline)
│   ├── orders/      Fila de Pedidos & Prazos: agregado Order com seus itens (OrderItem), valor recebido, prazos, roteiros por etapa, prévia da mensagem e linha do tempo de contato
│   ├── customers/   Clientes (nome, WhatsApp, endereço); não depende de orders: os contadores de pedidos vêm pela porta CustomerOrdersReader
│   ├── cashflow/    Fluxo de Caixa (lançamentos, categorias, balanço, reserva de 10%)
│   ├── pricing/     Calculadora Rápida de Preço
│   ├── sharing/     WhatsApp, área de transferência e card promocional
│   ├── backup/      Exportar/Importar backup e dados de exemplo
│   ├── updates/     Atualização automática pelo GitHub Releases
│   └── about/       Tela "Sobre" (versão instalada)
│       ├── domain/          Entidades, Value Objects, serviços de domínio e portas de saída (repositórios)
│       ├── application/     Casos de uso, porta de entrada (Service), DTOs e facade
│       ├── infrastructure/  Adaptadores de saída: SQLite, Electron (diálogos, clipboard, shell)
│       └── ui/              Adaptador de entrada visual (tela no processo de renderização)
├── shared/          Shared kernel
│   ├── domain/          Money (centavos), LocalDate (fuso local), PhoneNumber, SearchText, DomainError
│   ├── application/     Portas transversais: Clock, IdGenerator, UnitOfWork, Logger, Scheduler
│   ├── infrastructure/  SqliteDatabase + Migrator + migrações, adaptador IPC, log, relógio e UUID
│   ├── ui/              Toast, modal de confirmação, abas, combobox, formatação, ponte `api`
│   └── testing/         Dublês de teste (relógio fixo, ids sequenciais)
├── main/            Processo principal do Electron: raiz de composição, registro IPC e menu do botão direito (corretor pt-BR)
├── preload/         Ponte segura (contextBridge) com os clientes IPC tipados
└── renderer/        index.html (marcação do protótipo), estilos Tailwind e bootstrap da UI
```

## Fluxo de uma ação

```
UI (renderer)            preload                 main
CatalogView ──► window.makerCatalog.catalog.save() ──► ipc "catalog:save"
                                                     └► CatalogFacade (porta de entrada)
                                                          └► SaveProduct (caso de uso)
                                                               ├► Product.create() (regras de domínio)
                                                               └► ProductRepository (porta de saída)
                                                                    └► SqliteProductRepository (adaptador)
```

- A **UI** só conhece as portas de entrada (interfaces `*Service`) e seus DTOs, através de `window.makerCatalog`. Não acessa Node, Electron nem banco.
- Os **casos de uso** dependem apenas de portas (`ProductRepository`, `Clock`, `ClipboardPort`...). Os adaptadores concretos são conectados em `src/main/composition.ts`.
- O **domínio** é puro TypeScript: valida regras (nome obrigatório, quantidade ≥ 1, valor > 0...) e calcula prazos, valores pendentes, balanço e preço sugerido.
- Erros de regra de negócio (`DomainError`) chegam à UI como mensagens amigáveis em toast.
- As **etiquetas** dos produtos ficam na feature `catalog`, porque não vivem sem o produto (o agregado raiz). Não há cadastro de etiquetas: a tabela `product_tags` guarda as do produto, únicas pela chave sem acento e sem maiúscula (`tagKey`), e excluir o produto as leva junto. Os textos de venda e o card promocional recebem tipos **sem** etiquetas (`ProductForMessage`, `ProductCardData`), para elas nunca chegarem à cliente.
- O **modo seleção** do catálogo (botão "Selecionar") é compartilhado: cada feature acrescenta o próprio botão à barra de baixo ("Etiquetar" e "Gerar PDF"). A ordem em que os produtos são marcados (um `Set`, que guarda a ordem de inserção) é a numeração do PDF.
- As **seleções em PDF** são a feature `selections`, que usa as portas de saída (os repositórios do domínio) de `catalog`, `customers` e `atelier`, nunca a infraestrutura nem a UI delas. O domínio é puro: `Selection` (código L, itens com a cópia do nome e do preço enviados, validade, `priceFor`), `SelectionLinks` (as mensagens), `SelectionDocument` (o HTML do PDF, que só recebe nome, preço, descrição, foto, categoria e número, nunca as anotações internas nem dados da cliente além do primeiro nome) e `SelectionFileName`. O PDF é feito no processo principal (`ElectronPdfRenderer`): o HTML vai para um arquivo temporário e é impresso (`printToPDF`, 108 × 192 mm) numa janela oculta, com sandbox e uma CSP que só aceita imagens `data:`. As fotos `http(s)` são baixadas pelo `ImageDownloader` pela rede do Chromium (`chromiumFetch`, sobre `net.request`: o mesmo proxy, certificados do Windows e formatos aceitos que as fotos do catálogo), com tempo limite de 8 s, até 5 MB, só `image/*` (menos SVG) ou bytes sem tipo, nunca de endereço local ou de rede privada, nem pelo nome, nem pelo IP do DNS, nem depois de um dos até 5 redirecionamentos. Fotos baixadas, grandes ou em formato que não seja PNG/JPEG/WebP/GIF são reduzidas para 600 px em JPEG pelo `ChromiumImageShrinker`, que decodifica no próprio Chromium (WebP, AVIF, BMP, orientação EXIF, transparência sobre branco) numa janela oculta e isolada; o `nativeImage` não é usado, porque só lê PNG e JPEG. Se uma foto falhar, entra um marcador neutro com a categoria e o motivo vai para o log (só o domínio do link, nunca a foto).
- Os botões do PDF apontam para o WhatsApp **do ateliê** e quem os abre é o celular da cliente: o app nunca abre esses links, e a lista de links permitidos não muda. A Catálogo, a gaveta e o formulário de pedido se falam por callbacks em `renderer/main.ts` ("Gerar PDF", "Ajustar seleção", "Reusar", "Abrir orçamento"); nenhuma feature importa a UI de outra.
- Os **Dados do ateliê** (`atelier`) são um núcleo pequeno, guardado em `app_settings` (um JSON), que não conhece as outras features. O **nome do ateliê** (`brandName`, até 40 caracteres, vazio = sem nome) é a marca que vai para a cliente: os textos do catálogo (`BuildCatalogTexts` lê o perfil pela porta `AtelierProfileRepository`), as mensagens dos pedidos (`ComposeOrderMessage`, que também o põe no DTO da imagem), o PDF das seleções (escapado no HTML) e, na UI, o card do produto, o cabeçalho e a vitrine (`BrandName`). Sem nome, cada texto tem a sua forma neutra. O nome do app (**Maker Catalog**) é fixo e não se mistura com o do ateliê. O domínio tem o Pix: `PixKey` (normaliza e valida a chave por tipo: CPF e CNPJ com dígito verificador, inclusive o CNPJ alfanumérico; e-mail; celular `+55` + 11 dígitos; aleatória em UUID) e `PixPayload` (o BR Code estático, campo a campo, com o CRC-16/CCITT-FALSE, o nome e a cidade sem acentos e o txid `MC` + id do pedido). Nada vai para a internet.
- O **atendimento guiado no WhatsApp** fica em `orders`. O domínio (`OrderMessages`) tem um roteiro por etapa (Orçamento, Retomada, Aprovado, Imprimindo, Pronto, Entregue, Cobrança), o sinal sugerido, os padrões de imagem e Pix de cada etapa e o título da imagem; ele não conhece `atelier`, `sharing` nem a UI (há um teste de arquitetura). O caso de uso `ComposeOrderMessage` lê o perfil do ateliê pela porta (`AtelierProfileRepository`) e devolve a prévia: destinatário, texto, valor e código do Pix e os dados da imagem, que nunca incluem observações, endereço nem telefone. A imagem (`orderMessageImage`, canvas no padrão do card do produto, com o QR Code de `shared/ui/qrCode`, que usa a biblioteca `qrcode-generator`, em JS puro) e a prévia (`OrderMessageModal`) ficam na UI de `orders` e usam `api.sharing` para copiar e abrir a conversa; a lista de links permitidos continua só com `https://api.whatsapp.com/`. O atalho **Editar cliente** chega à prévia por callback em `renderer/main.ts`; o **Abrir** dos Dados do ateliê usa o mesmo `data-action="open-atelier"` do menu de Configurações, e o aviso de que os dados foram salvos (para a prévia refazer o Pix) volta por callback em `renderer/main.ts`.
- A **linha do tempo de contato** também é de `orders`: `OrderEvent` (aberto no WhatsApp, aprovado, status mudou) tem a porta própria `OrderEventRepository` (tabela `order_events`, migração 10, que sai junto com o pedido por `ON DELETE CASCADE`). Os eventos são gravados pela aplicação na mesma transação da mudança: `ApproveOrder` ("Cliente aprovou", com `Order.approve(dueDate?)`), `ChangeOrderStatus` e `SaveOrder` (status mudou), e `RecordMessageOpened` ("Abrir no WhatsApp" da prévia, que guarda a validade prometida naquele envio: hoje + os dias configurados agora). `QuoteFollowUp` (domínio, puro) calcula, de um pedido em Orçamento e dos eventos dele, o último envio, a validade, o "Vencido" e o "sem resposta" (3 dias corridos ou mais pela data local). A hora vem da porta `Clock.now()` (`AAAA-MM-DDTHH:mm:ss` local); o `SystemClock` aceita `MAKER_CATALOG_NOW` para os testes E2E. A Calculadora chega ao formulário de pedido ("Gerar Orçamento") por callback em `renderer/main.ts`, sem uma feature importar a outra.
- A feature **backup** orquestra as demais e usa um *tradutor anticorrupção* (`BackupTranslator`) para ler/escrever o JSON no mesmo formato do protótipo web.

Essas regras são verificadas automaticamente em `tests/unit/architecture.test.ts`.

## Persistência

- SQLite via `node:sqlite` (embutido no Electron 45 / Node 24): sem compilação nativa.
- Valores monetários em **centavos inteiros**; datas como `AAAA-MM-DD` no fuso local.
- A coluna `position` preserva a ordem "mais recente primeiro" do protótipo.

### Migrações

O banco é criado e mantido pelo próprio app, toda vez que ele abre (`SqliteDatabase.open` → `Migrator`):

1. **Configura e confere**: WAL, `synchronous=NORMAL`, `busy_timeout` e `PRAGMA quick_check`. Um arquivo danificado não é tocado: o app mostra onde estão as cópias e fecha.
2. **Compara versões**: a versão do esquema fica em `PRAGMA user_version`. Se o banco for **mais novo** que o app (por exemplo, depois de reinstalar um instalador antigo), o app recusa abrir em vez de estragar os dados.
3. **Faz uma cópia de segurança** com `VACUUM INTO` (banco consistente, com o WAL incluído) em `backups/pre-migration-<data>-v<versão>.db`, mas só se o banco já existia e há migração pendente. Ficam as 5 últimas.
4. **Aplica cada migração pendente em sua própria transação** (`BEGIN IMMEDIATE`). O `user_version` muda no mesmo COMMIT. Se algo falhar, aquela migração é desfeita por inteiro, o app avisa e fecha, e os dados ficam como estavam.
5. As chaves estrangeiras ficam desligadas durante a migração e são conferidas (`foreign_key_check`) antes do COMMIT, como recomenda o SQLite para recriar tabelas.
6. A tabela `schema_migrations` registra versão, nome e data de cada migração aplicada, para diagnóstico.

**Para mudar o esquema:** crie `src/shared/infrastructure/sqlite/migrations/000N_descricao.ts` com a próxima `version` e acrescente-a no **fim** de `migrations/index.ts`. Uma migração já publicada **nunca** é editada; uma correção vira uma nova migração. Não há "down": para voltar atrás, use a cópia automática. Os testes (`Migrator.test.ts` e o e2e "atualiza o banco da versão 1.0.0") conferem a ordem da lista e a atualização a partir de um banco da 1.0.0 com dados.

### Do nome antigo para o Maker Catalog (1.11.0)

Até a 1.10.0 o app se chamava "nessadaia Maker 3D", e esse nome era fixo nas mensagens, nas imagens e no PDF. Na 1.11.0 o app passou a se chamar **Maker Catalog** e o nome do ateliê virou configuração. Quem atualiza não perde nada nem precisa fazer nada:

1. **Pasta de dados** (`src/shared/infrastructure/LegacyFolders.ts`, `resolveDataDir`), no processo principal **antes** da trava de instância única (que fica dentro da pasta) e do log: se só a pasta antiga (`%APPDATA%\nessadaia Maker 3D`) tem banco, ela é renomeada inteira para `%APPDATA%\Maker Catalog` (com backups, logs e o WAL juntos). A pasta nova vazia é removida antes (no Windows, o rename falha se o destino existe). Se não der, o app continua com a pasta antiga (`app.setPath('userData', ...)`); se outra instância acabou de mover, usa a nova. O que aconteceu é registrado no log depois que ele existe.
2. **Arquivo do banco** (`resolveDbFile`), **depois** da trava: `nessadaia.db` vira `maker-catalog.db`. Antes, o banco antigo é aberto e o `PRAGMA wal_checkpoint(TRUNCATE)` grava o WAL no arquivo principal, porque renomear só o `.db` com um `-wal` pendente perderia as últimas alterações. Qualquer falha mantém o nome antigo.
3. **Pasta das seleções** (`resolveDocumentsFolder`, uma vez por execução): `Documentos\nessadaia Maker 3D` vira `Documentos\Maker Catalog`; se não der (um PDF aberto), continua a antiga.
4. **Nome do ateliê** (migração 11, `brand_name`): num banco já em uso (app iniciado, Dados do ateliê salvos ou qualquer registro), o JSON dos Dados do ateliê ganha `brandName = "nessadaia Maker 3D"`, sem apagar nada. Banco novo começa sem nome.
5. **Backup**: o arquivo passa a ter `app: "maker-catalog"` e a versão 10 (com o nome do ateliê); a importação não confere o `app`, então os backups antigos continuam entrando.

O nome antigo só aparece nesses pontos (e nos testes deles), além do `appId` do instalador (`com.nessadaia.maker3d`), mantido para o instalador novo substituir o app instalado em vez de instalar outro ao lado. O txid do Pix passou de `ND` para `MC`.

## Atualização automática

A feature `updates` segue o mesmo desenho hexagonal:

- **domain**: `UpdateStatus` (idle → checking → downloading → ready) e as regras de transição. Uma versão já baixada não se perde se uma verificação posterior falhar, por exemplo sem internet. `UpdatePolicy` define quando verificar: 15 s depois de abrir e depois a cada 4 h.
- **application**: `UpdatesFacade` agenda as verificações (porta `Scheduler`), evita verificações simultâneas, registra no log e publica a situação para a UI (porta `UpdateStatusPublisher`). `installNow` só funciona com uma versão pronta.
- **infrastructure**: `ElectronAutoUpdater` (electron-updater, provedor GitHub) baixa sozinho e confere o SHA-512. Também instala em silêncio ao fechar o app ou, a pedido, com `quitAndInstall(silencioso, reabrir)`. Não aceita pré-lançamentos nem versões mais antigas e fica desligado fora do instalador. `ElectronUpdateStatusPublisher` envia o evento `updates:event:status-changed` às janelas.
- **ui**: `UpdateBanner`, um aviso discreto que só aparece quando a versão está pronta e fica fora do Modo Vitrine.

O repositório é público para que o app leia as releases sem embutir um token do GitHub no instalador. A [documentação do electron-builder](https://www.electron.build/auto-update) desaconselha o uso de repositório privado para isso.

## Segurança do Electron

`contextIsolation`, `sandbox` e CSP restritiva; sem `nodeIntegration`; navegação e novas janelas bloqueadas; apenas links `https://api.whatsapp.com/` são abertos externamente. Todo texto digitado é escapado antes de ir para o HTML.

## Testes

| Tipo | Onde | O que cobre |
| --- | --- | --- |
| Unitários | `src/**/domain/*.test.ts` | Regras de domínio, mensagens, cálculo de preço |
| Integração | `src/**/application/*.test.ts` | Casos de uso com repositório em memória **e** SQLite |
| Arquitetura | `tests/unit/architecture.test.ts` | Dependências entre camadas e features |
| Migrações | `src/shared/infrastructure/sqlite/Migrator.test.ts` | Banco novo, atualização da 1.0.0, falha com rollback, banco mais novo, cópias, corrupção |
| Ponta a ponta | `tests/e2e/*.spec.ts` | App Electron real via Playwright, incluindo a migração da 1.0.0, o aviso de atualização, as etiquetas, as seleções em PDF (o PDF gravado é lido: páginas, tamanho, links) e o atendimento guiado no WhatsApp (área de transferência, link aberto e o relógio fixado por `MAKER_CATALOG_NOW`) |
