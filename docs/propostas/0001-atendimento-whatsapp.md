# Proposta 0001 — Atendimento guiado no WhatsApp: orçamento visual, Pix e mensagens por etapa

- **Status:** decidida, aguardando implementação (issue no GitHub)
- **Data:** 2026-12-04
- **Participantes:** Claude (Claude Code) e Antigravity, em brainstorm de três rodadas
- **Ponto de partida:** v1.6.0 (clientes cadastradas, pedido com vários itens e pagamento pelo valor recebido)

## 1. Pergunta

Como otimizar a integração com o WhatsApp, o catálogo, o orçamento e a interação com a cliente, tornando o processo **mais acessível, dinâmico, seguro e simples**, para a dona do ateliê e para a cliente no celular?

## 2. Restrições que guiaram a decisão

- Uma usuária só, num computador Windows, pouco técnica. Os dados ficam no computador (SQLite), sem servidor, conta nem login.
- Custo perto de zero e manutenção mínima. Nada de token, webhook ou hospedagem para configurar.
- **WhatsApp:** a API oficial (Cloud API) exige conta Meta Business, número dedicado e templates aprovados, e cobra por conversa. Automatizar o WhatsApp Web com bibliotecas não oficiais (whatsapp-web.js, Baileys) viola os termos e pode **banir o número do ateliê**. Por isso o app continua só **abrindo** a conversa; quem envia é sempre a dona.
- **LGPD:** nome, telefone e endereço das clientes não saem do computador, a não ser na conversa com a própria cliente.

## 3. Como foi o processo

1. **Rodada 1, independente:** cada um gerou suas ideias sem ver as do outro (15 do Claude, 14 do Antigravity).
2. **Rodada 2:** o Claude agrupou as ideias em 3 soluções candidatas. O Antigravity as criticou de forma adversarial, propôs cortes e ajustes, verificou a viabilidade técnica no código e votou.
3. **Rodada 3:** o Claude consolidou o veredito, registrou onde divergiu (seção 7) e escreveu o rascunho da issue. O Antigravity concordou com as divergências e revisou a issue como quem vai implementá-la. As 15 correções dele entraram no texto final, entre elas:
   - txid para ids antigos (`ord_1`);
   - `Clock.now()` para a linha do tempo;
   - preservar os dados do ateliê ao importar backup antigo ou limpar os exemplos;
   - feature própria `atelier`;
   - prévia aberta depois de "Abrir no WhatsApp";
   - validade gravada no envio;
   - entrega em duas fases.

### Ideias levantadas (união das duas rodadas)

| Tema | Ideias |
|---|---|
| Orçamento e pagamento | Orçamento/cobrança como imagem; Pix copia e cola e QR Code gerados offline; aprovação do orçamento com um clique; Calculadora → "Gerar Orçamento"; link de orçamento interativo sem servidor (`#hash`) |
| Mensagens | Roteiros por etapa (orçamento, aprovado, imprimindo, pronto, entregue); aviso "Avisar a cliente?" ao mudar o status; prévia editável antes de abrir o WhatsApp; modelos com variáveis; respostas rápidas do WhatsApp Business |
| Relacionamento | Linha do tempo de contato; follow-up de orçamentos sem resposta; cartão de pós-venda com cuidados com PLA e QR de recompra; cartão de progresso com foto da peça |
| Catálogo | Catálogo em PDF para o celular com "Quero este"; código curto por produto; colagem de 2 a 6 produtos; enviar produto escolhendo a cliente; vitrine web estática com sacola; paleta de cores e filamentos em estoque |
| Operação | `whatsapp://` nativo do WhatsApp Desktop; modo compacto ao lado do WhatsApp; colar a conversa e gerar um rascunho de pedido |
| Descartadas de saída | WhatsApp Cloud API (custo e complexidade); automação não oficial do WhatsApp (risco de banimento) |

## 4. As 3 soluções finais

### Solução A — Atendimento e fechamento 100% local

**O que entra:**
- Configurações do ateliê (chave Pix, sinal sugerido, validade do orçamento, assinatura), incluídas no backup.
- Pix copia e cola gerado offline.
- Orçamento e cobrança em imagem.
- Roteiros por etapa com prévia editável.
- Aviso ao mudar o status.
- "Cliente aprovou".
- Linha do tempo de contato com follow-up.
- Calculadora → Orçamento.

| Prós | Contras e riscos |
|---|---|
| Vale para **100% dos pedidos** (orçamento → aprovação → sinal → produção → pronto → saldo) | Pacote grande: precisa de recorte firme (seção 6) |
| Custo zero, sem conta nem hospedagem, nada de dados na internet | Chave Pix digitada errado: mitigado com o tipo da chave, validação e teste de R$ 0,01 |
| Zero risco com os termos do WhatsApp | A área de transferência guarda um item por vez: a ordem imagem → Pix precisa estar clara na tela |
| Reaproveita o que já existe: o card em Canvas, clientes, itens, valor recebido e a oferta de lançar no caixa | A imagem do orçamento com muitos itens perde legibilidade (limitar ou compactar) |
| Cria a base para as próximas versões (Configurações do ateliê, padrão de cards e prévia) | |

**Esforço:** M (depois dos cortes).

### Solução B — Catálogo portátil e envio ágil (100% local)

**O que entra:**
- WhatsApp do ateliê em Configurações.
- Código curto por produto.
- Catálogo em PDF vertical com fotos e links "Quero este" (`wa.me` da dona).
- Colagem de 2 a 6 produtos.
- Enviar produto ou colagem escolhendo a cliente.

| Prós | Contras e riscos |
|---|---|
| Vitrine bonita no celular, sem servidor | Só atua **antes** do orçamento: o fechamento continua sem documento, sem Pix e sem follow-up |
| Os códigos curtos evitam ambiguidade ("quero 2 C12") | O PDF fica desatualizado quando o preço muda (é preciso gerar de novo) |
| Custo zero, LGPD tranquila (só o catálogo público) | O PDF não se cola com Ctrl+V como uma imagem: é preciso anexar o arquivo |
| | Links dentro do PDF dependem do visualizador do celular (exige teste real) |

**Esforço:** M. A vitrine web com publicação em um clique foi **cortada** desta solução: é outro produto, com conta externa, token e o problema de preço desatualizado no site.

### Solução C — Orçamento interativo por link sem servidor

**O que entra:** uma página estática fixa lê a proposta comprimida no `#hash` da URL. A cliente confere, copia o Pix e toca em "Aprovar no WhatsApp", que devolve um código de confirmação. A dona cola esse código no app.

| Prós | Contras e riscos |
|---|---|
| A melhor experiência para copiar o Pix e aprovar no celular | **Segunda base de código** (web), com compatibilidade eterna com links antigos |
| Aprovação rastreável, sem servidor pago | Link longo, sem prévia personalizada, num domínio genérico: **parece golpe** para muitas clientes |
| | **Link desatualizado:** se a dona muda o preço, o link enviado continua com o valor antigo |
| | O `#hash` não é criptografado: quem recebe um link encaminhado vê o orçamento |
| | Risco de alguém montar um link falso com uma chave Pix adulterada |

**Esforço:** M/G.

### Comparativo

| Critério | A — Atendimento local | B — Catálogo portátil | C — Link interativo |
|---|---|---|---|
| Pedidos impactados | Todos | Só a fase de vitrine | Só a aprovação |
| Custo | Zero | Zero | Zero (domínio próprio opcional) |
| Dados na internet | Nenhum | Nenhum (catálogo público) | Orçamento no link |
| Termos do WhatsApp | Seguro | Seguro | Seguro |
| Manutenção | Baixa | Baixa/média | Alta |
| Simplicidade para a dona | Alta | Alta | Média |
| Confiança da cliente | Alta (imagem + Pix na conversa) | Alta | Baixa/média (link longo) |
| Esforço | M | M | M/G |

## 5. Veredito: Solução A

Votos: **Antigravity: A** · **Claude: A**.

**Por quê:**
1. É a única que melhora **todo** o caminho do dinheiro. Toda encomenda passa por orçamento → aprovação → sinal → produção → pronto → saldo.
2. Ataca as quatro dores reais da v1.6.0:
   - não existe um documento de orçamento;
   - a cliente precisa pedir a chave Pix e digitar o valor;
   - uma mensagem só serve para todas as etapas;
   - orçamentos esfriam sem histórico nem follow-up.
3. Respeita todas as restrições: custo zero, nenhum dado na internet, nenhum risco ao número do WhatsApp e nada técnico para configurar.
4. Prepara o terreno para a Solução B entrar limpa na versão seguinte (Configurações do ateliê, padrão de cards e prévia de envio).

## 6. Escopo da Solução A

### Entra
1. **Configurações do ateliê** (menu Configurações, feature `atelier`), gravadas em `app_settings` e no backup:
   - tipo e chave Pix, nome do recebedor e cidade;
   - % de sinal sugerido (padrão 50%);
   - validade do orçamento (padrão 7 dias);
   - assinatura opcional.
2. **Pix copia e cola offline**: BR Code estático (EMV + CRC16), gerado no domínio, com o valor escolhido na hora: sinal sugerido, restante ou outro valor.
3. **Orçamento/cobrança em imagem**: itens, total, prazo, validade, já pago, falta e QR Code do Pix. Sem anotações internas e sem endereço.
4. **Roteiros por etapa + prévia antes de abrir o WhatsApp**:
   - destinatário em destaque e texto editável;
   - opções de incluir imagem e de incluir o Pix;
   - botões "Copiar Pix" e "Abrir no WhatsApp".
5. **"Avisar {cliente}?"** ao mudar o status no card (aviso com botão, que some sozinho).
6. **"Cliente aprovou"**: Orçamento → Aprovado / Na Fila, com a data registrada. Pede o prazo se estiver "A Definir" e oferece cobrar o sinal.
7. **Linha do tempo de contato e follow-up**:
   - registra cada vez que a dona abre o WhatsApp a partir do pedido;
   - validade do orçamento;
   - filtro "Orçamentos sem resposta há 3+ dias" com mensagem de retomada.
8. **Calculadora → "Gerar Orçamento"**: pedido novo em Orçamento, com a descrição e o valor sugerido.

### Entrega em duas fases (uma versão, dois PRs)
- **Fase 1:** itens 1 a 5, sem migração de banco.
- **Fase 2:** itens 6 a 8, com a migração 8 (`order_events`) e o backup v7.

### Fica fora (vira issues futuras)
- Editor de modelos de mensagem com variáveis `{nome}`, `{itens}` etc. Os textos têm lógica (um item ou vários; pago, parcial ou brinde), e uma variável solta gera frases quebradas. A prévia editável cobre os casos pontuais.
- `whatsapp://` nativo do WhatsApp Desktop (ver seção 7).
- **Solução B**: catálogo em PDF, código curto, colagem, enviar produto escolhendo a cliente, WhatsApp do ateliê. Candidata à próxima versão.
- Vitrine web pública e link de orçamento interativo (Solução C).
- Cadastro de cores e filamentos; cartão de progresso com foto; colar conversa → rascunho de pedido; modo compacto lateral; respostas rápidas do WhatsApp Business; cartão de pós-venda.
- Qualquer envio automático pelo WhatsApp (API oficial ou não oficial) e Pix dinâmico com conciliação bancária.

## 7. Onde o Claude divergiu da proposta do Antigravity

1. **`whatsapp://` nativo saiu do escopo.** O Antigravity o incluía como ganho rápido, mas as armadilhas que ele mesmo levantou pesam:
   - no Windows, `shell.openExternal` pode não acusar erro quando o WhatsApp Desktop não está instalado;
   - a URL tem limite de cerca de 2 mil caracteres;
   - sem telefone, o app abre sem preencher o texto.

   Entregar isso com fallback confiável é uma issue à parte. Assim, a lista de links permitidos continua só com `https://api.whatsapp.com/`.
2. **O QR Code não é o caminho principal no celular.** A cliente recebe o orçamento no próprio celular e não consegue escanear um QR da própria tela. O caminho principal é o **Pix copia e cola numa mensagem separada**, só com o código. O QR fica no card para quem paga de outro aparelho, para bancos que leem QR de imagem e para impressão.
3. **Privacidade da própria dona.** A chave Pix vai em todas as cobranças. A tela recomenda chave aleatória, e-mail ou CNPJ, e avisa quando a chave é CPF ou celular (dado pessoal dela).

## 8. Notas técnicas verificadas

- **BR Code estático:** campos `00`=01, `26` (GUI `br.gov.bcb.pix` + chave ≤ 77 + descrição opcional; o grupo inteiro ≤ 99), `52`=0000, `53`=986, `54` valor com ponto e 2 casas (omitido quando zero), `58`=BR, `59` nome com 1–25 caracteres ASCII, `60` cidade com 1–15 caracteres ASCII, `62/05` txid com 1–25 caracteres `[A-Za-z0-9]` ou `***`, e `63` CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) sobre tudo, incluindo `6304`, em 4 dígitos hex maiúsculos. Armadilhas:
  - chave celular precisa de `+55` (sem ela, parece CPF);
  - o UUID do pedido não serve de txid (36 caracteres com hífen): use `ND` + 12 hex;
  - nome e cidade sem acento (o tamanho conta bytes);
  - não usar `010212` em QR estático.
- **QR Code:** precisa de uma biblioteca leve em JS puro (ainda não há no projeto). Usar correção M, margem de 4 módulos, preto sobre branco e pelo menos 240 px no card.
- **Área de transferência:** guarda um item por vez. Nunca copiar texto depois da imagem antes de a dona colar a imagem. O "Copiar Pix" é um passo explícito, depois do Ctrl+V da imagem.
- **Canvas:** o card do produto tem tamanho fixo (800×960); o orçamento precisa de altura dinâmica e um limite de itens antes de compactar. Fotos `https` sem CORS "sujam" o canvas, por isso o orçamento não depende de miniaturas.

## 9. Como medir sucesso

- % de orçamentos que viram **Aprovado** (visível na Fila) e queda de orçamentos parados há mais de 7 dias.
- Tempo para montar e cobrar um orçamento com sinal: menos de 1 minuto.
- Nenhum Pix com valor ou chave errados.
- A dona deixa de digitar a chave e o valor do Pix à mão.
