# Changelog

Todas as mudanças relevantes deste projeto. O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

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

[1.0.0]: #100---2026-12-02
