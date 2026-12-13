# Terminal bed counters and Listo timing

“Em Limpeza” and “Altas Paradas” count bed records only. Operational box cards
remain visible. Waiting-by-block totals, queue history/alerts and cleaning-time
averages use the same bed-only scope. Staff assignment, concluded totals and source
synchronization retain their existing scopes. Queue history uses a new local key
to avoid comparing bed-only figures with old figures that included boxes.

The bed detail shows “Disponível no Listo”, “Início da limpeza” and “Tempo até
iniciar”. `source_available_at` stores an explicit Listo answer `date` timestamp;
`cleaning_started_at` stores its explicit `startTime`. Both timestamps belong to
`last_answer_id` and reset for a new answer/cycle. Status transitions preserve them.
Wait is the non-negative difference between these timestamps, including overnight
cycles. These are Listo registration times, not the patient's discharge time.

Date-only values, synthetic midnight availability, future dates and contradictory
availability after start do not establish a waiting interval. Missing source time
is shown as missing; neither `created_at`, cron time nor a status-change time is
substituted. While waiting, the detail says “Aguardando início”. The selected row
refreshes from current data while its modal remains open.

The technical divergence banner has been removed from the operational screen.
Backend integrity monitoring and the compact header status continue to function.

## Terminal /tv — Média de vago sujo

A pedido da operação, o intervalo é da Saída no Listo até o início da higiene,
independentemente da conclusão. Saída usa o mesmo `source_available_at` do
detalhe, sem substituição por `status_updated_at`. O cronômetro do card mantém
sua referência de estado anterior.

A média inclui os ciclos de leitos do escopo do Terminal cujo
`cleaning_started_at` esteja entre o início do turno atual e agora, inclusive.
Turnos em Brasília começam às 06:20, 13:40 e 22:00. A saída pode preceder o turno.
Usamos a linha atual `listo:answer:bed:…` de cada leito, já deduplicada pela
sincronização, mesmo após a conclusão. Ciclos anteriores substituídos na mesma
linha não estão disponíveis. Não é uma série histórica completa. Não entram
boxes, desmontagens, unidades excluídas nem cópias de conclusão. Ignoram-se
datas ausentes, sem horário, inválidas, futuras ou invertidas. Intervalo real
de zero é válido. Somamos as diferenças em milissegundos e arredondamos a
média uma única vez ao minuto mais próximo. Sem pares válidos mostramos “—”.

Finalizados conta os locais da lista, um por chave operacional, com a última
conclusão disponível desde o início do turno (snapshot do leito ou box
concluído), em ordem decrescente. Não representa o total de procedimentos.
A consulta usa a leitura paginada existente. Abrir ou fechar não busca dados.

Source Sans 3 vem de @fontsource-variable/source-sans-3 5.3.2, subconjunto
latino normal variável, com licença SIL OFL 1.1 em public/fonts/source-sans-3.

Para repetir a validação com dados sintéticos, inicie
`node tests/visual/paused-quality/server.mjs` e rode
`python tests/visual/paused-quality/terminal.py /tmp/terminal-audit`
com Playwright Python e Chromium (variável QH_CHROMIUM).
