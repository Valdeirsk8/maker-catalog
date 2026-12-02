# Arquitetura

O app segue **DDD** (Domain-Driven Design) com **arquitetura hexagonal** (Portas & Adaptadores) e organização de pastas **feature-first**: cada funcionalidade do negócio tem sua própria pasta, e as camadas ficam dentro dela.

```
src/
├── features/
│   ├── catalog/     Catálogo & Vitrine (produtos/kits, textos de venda)
│   ├── orders/      Fila de Pedidos & Prazos (prazos, pagamentos, cobrança)
│   ├── cashflow/    Fluxo de Caixa (lançamentos, balanço, reserva de 10%)
│   ├── pricing/     Calculadora Rápida de Preço
│   ├── sharing/     WhatsApp, área de transferência e card promocional
│   └── backup/      Exportar/Importar backup e dados de exemplo
│       ├── domain/          Entidades, Value Objects, serviços de domínio e portas de saída (repositórios)
│       ├── application/     Casos de uso, porta de entrada (Service), DTOs e facade
│       ├── infrastructure/  Adaptadores de saída: SQLite, Electron (diálogos, clipboard, shell)
│       └── ui/              Adaptador de entrada visual (tela no processo de renderização)
├── shared/          Shared kernel
│   ├── domain/          Money (centavos), LocalDate (fuso local), DomainError
│   ├── application/     Portas transversais: Clock, IdGenerator, UnitOfWork
│   ├── infrastructure/  SqliteDatabase + migrações, adaptador IPC, relógio e UUID
│   ├── ui/              Toast, modal de confirmação, abas, formatação, ponte `api`
│   └── testing/         Dublês de teste (relógio fixo, ids sequenciais)
├── main/            Processo principal do Electron: raiz de composição e registro IPC
├── preload/         Ponte segura (contextBridge) com os clientes IPC tipados
└── renderer/        index.html (marcação do protótipo), estilos Tailwind e bootstrap da UI
```

## Fluxo de uma ação

```
UI (renderer)            preload                 main
CatalogView ──► window.nessadaia.catalog.save() ──► ipc "catalog:save"
                                                     └► CatalogFacade (porta de entrada)
                                                          └► SaveProduct (caso de uso)
                                                               ├► Product.create() (regras de domínio)
                                                               └► ProductRepository (porta de saída)
                                                                    └► SqliteProductRepository (adaptador)
```

- A **UI** só conhece as portas de entrada (interfaces `*Service`) e seus DTOs, através de `window.nessadaia`. Não acessa Node, Electron nem banco.
- Os **casos de uso** dependem apenas de portas (`ProductRepository`, `Clock`, `ClipboardPort`...). Os adaptadores concretos são conectados em `src/main/composition.ts`.
- O **domínio** é puro TypeScript: valida regras (nome obrigatório, quantidade ≥ 1, valor > 0...) e calcula prazos, valores pendentes, balanço e preço sugerido.
- Erros de regra de negócio (`DomainError`) chegam à UI como mensagens amigáveis em toast.
- A feature **backup** orquestra as demais e usa um *tradutor anticorrupção* (`BackupTranslator`) para ler/escrever o JSON no mesmo formato do protótipo web.

Essas regras são verificadas automaticamente em `tests/unit/architecture.test.ts`.

## Persistência

- SQLite via `node:sqlite` (embutido no Electron 45 / Node 24): sem compilação nativa.
- Valores monetários em **centavos inteiros**; datas como `AAAA-MM-DD` no fuso local.
- Migrações versionadas em `src/shared/infrastructure/sqlite/migrations.ts` (`PRAGMA user_version`). Para mudar o esquema, **adicione** uma nova migração no fim da lista.
- A coluna `position` preserva a ordem "mais recente primeiro" do protótipo.

## Segurança do Electron

`contextIsolation`, `sandbox` e CSP restritiva; sem `nodeIntegration`; navegação e novas janelas bloqueadas; apenas links `https://api.whatsapp.com/` são abertos externamente. Todo texto digitado é escapado antes de ir para o HTML.

## Testes

| Tipo | Onde | O que cobre |
| --- | --- | --- |
| Unitários | `src/**/domain/*.test.ts` | Regras de domínio, mensagens, cálculo de preço |
| Integração | `src/**/application/*.test.ts` | Casos de uso com repositório em memória **e** SQLite |
| Arquitetura | `tests/unit/architecture.test.ts` | Dependências entre camadas e features |
| Ponta a ponta | `tests/e2e/app.spec.ts` | App Electron real via Playwright |
