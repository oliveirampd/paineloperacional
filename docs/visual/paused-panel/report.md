# Auditoria visual — faixa recolhível de pausados

## Decisão: PASS no escopo verificado

Avaliação da mudança em `/tv`, com regressão da `/diaria`. Referência de código:
`80fdce404ddb50e94424656ee7bb64a1e45992de`. A versão anterior é uma referência
registrada, sem promover automaticamente a candidata a baseline aprovada.
Identidade Quiet Operations preservada. Modo web/código com comparação técnica.

Não há P0/P1 pendente no escopo. A comparação final registrou zero pixels alterados nas áreas protegidas e na Diária. As dimensões móveis do Terminal mudaram conforme o contrato; a checagem regional explícita confirmou a preservação do cabeçalho e colaboradores. Capturas e evidências completas estão no relatório HTML entregue junto à alteração.

## Cobertura

- Viewports: 320×844, 390×844, 768×900, 1366×900, 1920×1080 e 3840×2160.
- Capturas da skill com Python Playwright 1.62.0 / Chromium 158.0.8127.0,
  DPR 1, locale pt-BR, Brasília, dados sintéticos e relógio fixo.
- Mouse, saída com tolerância de 180 ms, reentrada rápida, clique, toque,
  teclado, foco restaurado, Escape, edição de OS e ação de concluir.
- Atualização da origem durante edição, rolagem preservada e zero consultas
  adicionais causadas por abertura/fechamento.
- Estados vazio, carregando, erro, nomes/motivos longos e movimento reduzido.
- Regressão adicional existente: 18 viewports, 22 cenários, modais, filtros,
  controles touch e verificações de contraste, sem erros da aplicação.

## Resultado funcional medido

Altura recuperada pelos cards ao recolher, mantendo o mesmo viewport:

| Largura | Cards recolhido | Cards expandido | Ganho |
|---|---:|---:|---:|
| 320 | 641 px | 506 px | 135 px |
| 390 | 641 px | 506 px | 135 px |
| 768 | 672 px | 520 px | 152 px |
| 1366 | 560 px | 364 px | 196 px |
| 1920 | 740 px | 494 px | 246 px |
| 3840 | 1820 px | 1556 px | 264 px |

A faixa recolhida ocupa apenas o cabeçalho (aproximadamente 56–58 px), sem uma
linha vazia reservada para a tabela. Não houve overflow horizontal da página.

## Achados priorizados

| ID | Severidade | Estado | Evidência / impacto | Tratamento |
|---|---|---|---|---|
| F01 | P2 | Confirmado / corrigido | A tabela anterior reservava uma linha grande mesmo sem interação | Faixa compacta; grid e altura mobile redistribuem espaço |
| F02 | P1 | Confirmado / corrigido antes da publicação | Primeira candidata deixava área vazia no celular ao ocultar o conteúdo | Limite real de altura e teste geométrico de cabeçalho versus seção |
| F03 | P2 | Confirmado / corrigido | Escape no editor poderia chamar o salvamento no blur com o valor anterior do render | Cancelamento explícito do próximo blur; teste de zero gravações |
| F04 | P2 | Confirmado / corrigido | Campo de OS com altura de 28–32 px era menos confortável ao toque | Campo com mínimo de 44 px dentro desta seção |
| F05 | P2 | Confirmado / recomendação fora do escopo | Em celular, colaboradores ocupam 340 px antes dos cards principais | Considerar cards antes dos colaboradores ou colaboradores recolhíveis |
| F06 | P3 | Observação / recomendação | O total de pausados aparece no KPI e na faixa compacta | Reavaliar essa repetição no desktop para priorizar o fluxo principal |

## Contrato e comparação

O cabeçalho, os indicadores, a apresentação dos colaboradores, o resumo do turno
e a Diária são áreas protegidas. Cards e pausados podem mudar de altura/posição.
Política com threshold 12 por canal, sem máscaras. A altura total mobile pode
mudar por causa da retirada do espaço da tabela; essa mudança não é uma falha por si.

As primeiras capturas da Diária mostraram diferenças causadas pelo carregamento
incompleto da fixture e por seu popup inicial. A fixture foi corrigida para aguardar
as duas fontes, ocultar o aviso inicial somente no teste e isolar caches por raiz.
A comparação final usa a mesma fixture e as mesmas condições em referência e
candidata; as execuções anteriores não foram substituídas silenciosamente.

## Reprodução

1. `python tests/visual/paused-quality/run-audit.py --out <diretório-novo>`
2. `python tests/visual/paused-quality/interactions.py <diretório-novo>`
3. Usar a skill `compare.py` com os manifests completos e `policy.json`.
4. Inspecionar as imagens e triar diferenças; o código de saída do comparador
   não concede aprovação visual automaticamente.

Para recriar a referência, usar os arquivos de produção do commit registrado e a
mesma fixture de teste. Não sobrescrever resultados anteriores. Os testes não
alteram dados de produção; chamadas de escrita só atingem respostas sintéticas.

## Limitações

Teste web emulado, sem telefone físico, teclado virtual real ou distância de leitura
de uma TV. A cobertura de teclado/contraste não é uma certificação WCAG completa.
Não foi executado axe-core. Temas claros da Diária têm regressão funcional na suíte
existente; a comparação pixel a pixel desta auditoria usa o tema escuro.

## Próximos passos

Checks e comparação concluídos. Manter as sugestões F05/F06
como propostas, sem redesenhar outras áreas automaticamente.
