# Maker Catalog

Aplicativo desktop (Windows) para o dia a dia de um ateliê de impressão 3D (o Maker): **catálogo & vitrine**, **fila de pedidos & prazos**, **fluxo de caixa com reserva de manutenção** e **calculadora rápida de preço**.

É a versão Electron de um protótipo web validado, com os dados salvos em **SQLite** no próprio computador em vez do cache do navegador. O **nome do ateliê** que aparece nas mensagens, nas imagens, no PDF e na vitrine é configurado em **Configurações → Dados do ateliê**.

## Para a usuária

- **Instalar:** baixe `maker-catalog-<versão>-setup.exe` em [Releases](https://github.com/Valdeirsk8/maker-catalog/releases/latest) e execute. Cria atalhos na Área de Trabalho e no Menu Iniciar.
- **Atualizações (a partir da 1.1.0):** o app procura versões novas sozinho enquanto está aberto e baixa em segundo plano. Quando terminar, aparece o aviso **Nova versão pronta**: clique em **Atualizar agora** (o app fecha e abre de novo em cerca de 1 minuto) ou ignore. Nesse caso, a atualização é instalada na próxima vez que você fechar o app. Quem tem a 1.0.0 precisa instalar a 1.1.0 uma vez, à mão.
- **Qual versão está instalada:** **Configurações → Sobre o app**.
- **Onde ficam os dados:** `%APPDATA%\Maker Catalog\maker-catalog.db`. Desinstalar o app **não** apaga os dados. Antes de cada atualização do banco, o app guarda uma cópia automática em `%APPDATA%\Maker Catalog\backups\` (mantém as 5 últimas). O registro do que aconteceu fica em `logs\main.log`, na mesma pasta. As seleções em PDF ficam em `Documentos\Maker Catalog\Seleções`.
- **Quem vem do nome antigo (até a 1.10.0):** na primeira abertura, o app move sozinho a pasta de dados e a pasta das seleções para os nomes novos e renomeia o banco, sem perder nada. Se não conseguir mover (um arquivo aberto, por exemplo), continua usando a pasta antiga e registra o motivo no log. O nome do ateliê nas mensagens continua o mesmo. Se o app estava fixado na barra de tarefas, fixe de novo pelo atalho novo **Maker Catalog**.
- **Trazer os dados da versão do navegador:** abra a versão antiga no navegador, clique em **Exportar Backup** e, no app novo, abra **Configurações → Importar Backup** e escolha o arquivo `.json`. O formato é o mesmo nas duas versões.
- **Backup:** continue usando **Configurações → Exportar Backup** toda sexta-feira e guarde o arquivo no Google Drive.
- **Enviar Foto + Texto:** no computador, o botão copia o card (foto + preço) e abre o WhatsApp com o texto pronto. Na conversa, aperte **Ctrl+V** para colar a foto.

O manual completo de cada tela está em [`docs/manual_do_usuario_maker_catalog.md`](docs/manual_do_usuario_maker_catalog.md).

## Para desenvolvimento

Requisitos: Node.js 24+ (o SQLite usado é o `node:sqlite`, embutido no Node/Electron, sem módulos nativos).

```bash
npm install          # instala dependências e baixa o Electron
npm run dev          # abre o app com recarregamento automático
npm run typecheck    # checagem de tipos (TypeScript)
npm test             # testes unitários, de integração (SQLite) e de arquitetura
npm run test:e2e     # build + testes ponta a ponta com Playwright no app real
npm run dist         # gera o instalador Windows + latest.yml em release/<versão>/
npm run release      # publica a versão no GitHub Releases (o app instalado se atualiza a partir daí)
```

Variáveis úteis: `MAKER_CATALOG_DATA_DIR` (pasta alternativa para o banco, usada nos testes), `MAKER_CATALOG_SELECTIONS_DIR` (pasta alternativa das seleções), `MAKER_CATALOG_NOW` (fixa a data e a hora nos testes), `MAKER_CATALOG_NO_MAXIMIZE` e `MAKER_CATALOG_DISABLE_UPDATES` (desliga a atualização automática no app instalado).

O `appId` do instalador continua `com.nessadaia.maker3d` de propósito: é ele que faz o instalador novo substituir o app já instalado (em vez de instalar um segundo app ao lado) e mantém o mesmo identificador do Windows. Não aparece para quem usa o app.

### Publicar uma nova versão

1. Atualize o `CHANGELOG.md` e a versão com `npm version <patch|minor|major> --no-git-tag-version`.
2. Faça o commit (`chore(release): x.y.z`) e crie a tag: `git tag -a vX.Y.Z -m "Maker Catalog vX.Y.Z"`.
3. `npm run dist`: gera o instalador, o `.blockmap` (download diferencial) e o `latest.yml` (versão + SHA-512).
4. `npm run release`: confere tudo, envia o commit e a tag, e cria a release no GitHub com esses três arquivos.

O app instalado lê as releases públicas de `Valdeirsk8/maker-catalog` (configuradas em `build.publish`). Ele ignora rascunhos e pré-lançamentos e nunca volta para uma versão mais antiga. Se precisar desfazer uma versão, publique uma versão nova com a correção.

A arquitetura (DDD, hexagonal e organização feature-first) está descrita em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Commits e versões

Commits seguem [Conventional Commits](https://www.conventionalcommits.org/pt-br/) e as versões seguem [SemVer](https://semver.org/lang/pt-BR/). Veja o [CHANGELOG](CHANGELOG.md).
