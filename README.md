# nessadaia Maker 3D

Aplicativo desktop (Windows) para o dia a dia do ateliê de impressão 3D: **catálogo & vitrine**, **fila de pedidos & prazos**, **fluxo de caixa com reserva de manutenção** e **calculadora rápida de preço**.

É a versão Electron do protótipo web validado (`docs/`), com os dados salvos em **SQLite** no próprio computador em vez do cache do navegador.

## Para a usuária

- **Instalar:** execute `nessadaia-maker-3d-<versão>-setup.exe` (gerado em `release/<versão>/`). Cria atalhos na Área de Trabalho e no Menu Iniciar.
- **Onde ficam os dados:** `%APPDATA%\nessadaia Maker 3D\nessadaia.db`. Desinstalar o app **não** apaga os dados.
- **Trazer os dados da versão do navegador:** abra a versão antiga no navegador, clique em **Exportar Backup** e, no app novo, clique em **Importar Backup** e escolha o arquivo `.json`. O formato é o mesmo nas duas versões.
- **Backup:** continue usando **Exportar Backup** toda sexta-feira e guarde o arquivo no Google Drive.
- **Enviar Foto + Texto:** no computador, o botão copia o card (foto + preço) e abre o WhatsApp com o texto pronto. Na conversa, aperte **Ctrl+V** para colar a foto.

O manual completo de cada tela está em [`docs/manual_do_usu_rio_nessadaia_maker_3d.md`](docs/manual_do_usu_rio_nessadaia_maker_3d.md).

## Para desenvolvimento

Requisitos: Node.js 24+ (o SQLite usado é o `node:sqlite`, embutido no Node/Electron, sem módulos nativos).

```bash
npm install          # instala dependências e baixa o Electron
npm run dev          # abre o app com recarregamento automático
npm run typecheck    # checagem de tipos (TypeScript)
npm test             # testes unitários, de integração (SQLite) e de arquitetura
npm run test:e2e     # build + testes ponta a ponta com Playwright no app real
npm run dist         # gera o instalador Windows em release/<versão>/
```

Variáveis úteis: `NESSADAIA_DATA_DIR` (pasta alternativa para o banco, usada nos testes) e `NESSADAIA_NO_MAXIMIZE`.

A arquitetura (DDD, hexagonal e organização feature-first) está descrita em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Commits e versões

Commits seguem [Conventional Commits](https://www.conventionalcommits.org/pt-br/) e as versões seguem [SemVer](https://semver.org/lang/pt-BR/). Veja o [CHANGELOG](CHANGELOG.md).
