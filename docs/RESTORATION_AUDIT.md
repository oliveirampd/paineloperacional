# Restauração em produção na Losango

Destino: losangoparte@gmail.com, projeto rbrtkkeqytvnsoypylwv (sa-east-1). A conta original foi usada apenas para recuperação histórica, pois o usuário confirmou que a migração para Losango ocorreu por cota esgotada.

Worker publicado: versão 427, 8ed428f7-6bea-4d2b-a7cc-9e63a87653b9; deployment 1d28e453-f23f-4d00-a181-9b623fcd395b. Código e componentes da release/hsl-20261125; configurações e bundle recompilados para Losango. Segredos backend do novo projeto somente na Cloudflare e Vault, sem Git.

Sincronização manual: HTTP 200, ok=true, 3.879 respostas Listo em oito páginas, 69 colaboradores, 310 registros operacionais e 146 snapshots. Cron oficial listo-terminal-sync reativado a cada minuto após essa validação. Primeiro ciclo automático também HTTP 200, ok=true, sem alterações desnecessárias nem erros. Terminal exibiu dados atuais e confirmação de sync; Diária confirmou atualização em 30s com registros do turno.

Recuperação histórica: 221 colaboradores e 734 registros preservados em recovery_archive, privado e separado das tabelas operacionais. Não existe prova de recuperação integral do histórico posterior a outubro ou dos usuários Auth do projeto excluído. Não afirmar restauração literal de todos os dados.

Validação: build e check-public-build passaram. Teste SQL de privilégios passou na Losango. Fixture responsiva de Terminal e Diária passou de 320 a 3840px, sem overflow horizontal; modais em 320px, foco, Escape, filtros, temas, rolagem automática e áreas de toque conferidos. Console da fixture registrou apenas falhas do WebSocket de desenvolvimento do Vite; sem mutações encaminhadas ao backend. Nenhuma regra operacional alterada.

Limitação de capacidade: organização Losango também está acima da franquia no ciclo 17/11–17/12/2026: egress 6,80/5 GB e Realtime 2.109.398/2.000.000. API e sync funcionaram nas verificações, mas isso não elimina risco de restrição HTTP 402. Criar projeto não reinicia franquia. Nenhum plano pago contratado.

As seções abaixo são o registro cronológico do levantamento anterior; estados pendentes e contagens operacionais vazias nelas foram superados pelas verificações acima.

---

# Estado corrigido da reconstrução

Destino aprovado pelo usuário: organização losangoparte@gmail.com (swyhkaldrxmyastovoxc). A migração anterior para essa conta ocorreu por esgotamento da franquia da organização original, conforme confirmação do usuário. O projeto eofkwbbpltslfuyzcalj não será usado como destino de produção.

Novo projeto na Losango: rbrtkkeqytvnsoypylwv, região sa-east-1, plano gratuito. Estrutura da release reconstruída; cópia privada de 221 colaboradores e 734 registros em recovery_archive. As tabelas operacionais públicas continuam vazias para não apresentar estados antigos como atuais. Nenhuma chave do projeto original foi transferida para a Cloudflare nesta etapa.

Pendente antes de publicar: conferir a franquia atual da Losango no painel de uso, configurar a chave backend do NOVO projeto e validar Listo, cron e responsividade. A consulta externa de REST retornou HTTP 403 sem diagnóstico conclusivo de franquia; não interpretar isso como prova de API liberada ou de quota esgotada. A migração de esquema e a cópia foram verificadas por SQL.

As seções abaixo registram o levantamento anterior; qualquer menção ao eofkwbbpltslfuyzcalj como destino fica substituída por esta decisão.

---

# Auditoria para reconstrução fiel do Painel Higiene

Data da verificação: 08/12/2026, horário de Brasília. Escopo: GitHub, Cloudflare Workers e Supabase.

## Referência de código e publicação

- Repositório atual: oliveirampd/paineloperacional, mesmo ID 1302681183 do antigo painelhigienehsl.
- main: 64a207ddc38529796de002752d094d7b4175889a (07/11).
- release/hsl-20261125: e6a3ad04d1bf9cca9ae34117929ba97a994fc018. Um commit à frente de main, com alterações de segurança, dependências, validações e testes.
- Worker: painelhigienehsl, conta 28c72404d720a592d5faa97488c69bcc.
- Versão preservada 421: 7e510c44-3100-445a-ab10-86d63c60b9e3, criada em 25/11, alias release-hsl-20261125.
- O código baixado do Worker contém protectDynamicResponse, rejectUnauthorizedCron e auditoria de OS, compatíveis com a release de 25/11. Esta verificação de marcadores não é uma prova de igualdade binária.
- A listagem de deployments retorna como mais recente a versão 420 de 07/11; settings e recursos da versão 421 apontam o artefato de 25/11. Preservar ambos e esclarecer a seleção efetiva no próximo deploy.
- A referência de reconstrução é a release preservada, sem rebaixar para main.
- Rotas presentes: / (redirecionamento), /tv, /diaria, /control, sync-listo360 e sync-health. Terminal Geral/Gestão não constam como rotas atuais desta release; não inferir que telas antigas em branches eram as telas publicadas.

## Caminho dos dados

Terminal: Supabase Cron -> POST do Worker com X-Cron-Secret -> TerminalSyncDurableObject singleton listo360 -> API Listo -> Supabase -> leitura paginada + Realtime na TV.
Diária: server function -> API Listo diretamente -> cache temporário -> navegador. Não depende do banco para obter as rotinas diárias, mas consulta altas ativas para sobrepor o estado do leito.
Serviço Listo: API backoffice, estabelecimento 1; credenciais exclusivamente no backend.
Cron oficial: listo-terminal-sync, * * * * *, timeout HTTP 35s, segredo terminal_sync_cron_secret no Vault.
Cron da Cloudflare vazio não comprova desativação do sync: o agendador oficial estava no Supabase. Não adicionar um segundo agendador.

## Terminal e sincronização

- Consulta das últimas 24h, páginas de 500, até 50 páginas; limite excedido ou erro interrompe a execução.
- Token Listo reutilizado por 5min; uma renovação em HTTP 401/403.
- Orçamento de chamadas Listo 25s; lock do sync 50s com renovação e atualização condicionada ao dono.
- Backoff: 55s na primeira falha, 115s na segunda ou HTTP 429, 235s nas seguintes.
- Terminal de leitos, desmontagem e Limpeza Terminal Box são distinguidos por external_id.
- Boxes somente da rotina Limpeza Terminal Box nos setores 3C/3D/3E; localização começa por Box.
- Exclusões ordinárias do Terminal: 3D, 3C, 12C, 5B, 9C e 13C, preservada a exceção específica de boxes.
- Deduplicação por unidade + leito e rotina; answer ID maior determina a resposta mais nova.
- Mesmo answer não reabre conclusão; novo ciclo comprovado pode reabrir.
- Horários sem timezone são interpretados em Brasília UTC-3. Para Alta Parada, horário explícito válido da origem pode antecipar a primeira detecção; data sem hora/meia-noite artificial não comprova saída do paciente.
- Status: 4/7 pausado; 5 manutenção; 3/6 concluído; 2 em execução sem fim ou concluído com fim; demais derivam de fim/início/colaborador.
- Higiene iniciada/concluída supera desmontagem do mesmo ciclo; desmontagem antiga não reaparece como ativa.
- Mudanças da origem só gravam campos alterados. service_order é manual e fica fora do payload do sync.
- Ausência só permite remoção operacional de ativos cobertos pela janela após 3 consultas completas e pelo menos 90s. Resposta parcial/suspeita bloqueia limpeza. Concluídos e resoluções manuais são preservados.
- Snapshot da última alta fica na própria discharges com prefixo snapshot:last-completed:. O tipo TypeScript menciona last_completed_discharges, mas os handlers atuais não dependem dessa tabela adicional.
- TV lê staff/discharges em páginas de 500, assina Realtime, reconcilia a cada 60s e ao reconectar/voltar à aba.
- Desmontagem some da apresentação ativa após 35min; higiene terminal e boxes após 4h. Não altera o banco nem cria conclusão.
- Ordem dos cards: Alta Parada, Desmontagem, A Caminho, Execução; dentro do grupo, maior tempo primeiro.
- Cores: laranja, roxo, azul e verde; atraso de execução vermelho sem piscar. Manter tabelas e detalhes conforme a release.
- Médias de A Caminho e Em Execução usam os respectivos registros ativos. Concluídas do turno usam completed_at e status completed; completed_with_issues não é alta efetivamente concluída.
- Resolução pública limitada a pausado/manutenção -> completed_with_issues; OS pública limitada às mesmas pendências.

## Diária

- Turnos BRT: manhã 06:20–13:40; tarde 13:40–22:00; noite 22:00–06:20.
- Consulta do turno atual com margem de 10min antes do início, filtragem final pelo evento dentro do turno.
- Poll do navegador 30s; cache de resultado 30s; token 5min; orçamento Listo 9s.
- Cache anterior de até 12h é contingência identificada como dado anterior, não prova de operação atual.
- Mapa exclui 12C e 13C; concorrente exclui adicionalmente 5B, 5C, 9C, 3C e 3D.
- Concorrente e camareira mantidas separadamente por leito. Repetições somam ciclos distintos, preservando ×N.
- Estado de conclusão vence empate; nova execução posterior pode substituir conclusão antiga.
- Indicadores/cobertura usam os denominadores elegíveis de cada rotina; preservar filtros de bloco, rotina e situação.
- Animações contínuas dos ícones ativos estão preservadas; respeitar redução de movimento.

## Banco e permissões

Projeto reativado: eofkwbbpltslfuyzcalj, organização oliveirampd.
Projeto configurado no Worker/cliente antigo: onhseaydchlxldoypqjg; inacessível às conexões atuais e apontado pelo usuário como excluído.
A conta aberta no navegador, losangoparte@gmail.com, não possui projetos.

Consulta direta após reativação encontrou 734 registros em discharges e 221 em staff. As contagens iniciais de list_tables eram estimativas zero e estavam incorretas.
Datas dos registros: staff entre agosto e 11/10; discharges entre agosto e 11/10, status até 12/10/2026. São dados históricos, não sync atual.
Dos 734 registros, 354 têm prefixo listo: e 379 snapshot:. Não extrapolar completude do histórico.
Ainda existem status ativos antigos; não publicá-los como operação atual. Antes da migração operacional, preservar a cópia e estabelecer separação segura entre dados antigos e fonte atual, sem inventar conclusões.

Estrutura restaurada no projeto existente:
- staff e discharges pré-existentes, external_id único, vínculos entre equipe e alta;
- service_order, discharge_predictions, RPC de substituição, predicted_at e trigger;
- sync_runtime_state, lock/backoff, snapshot de origem e RLS;
- correção do trigger compartilhado para respeitar staff_status e horários da origem;
- privilégios clientes restritos conforme release de 25/11.

TV/Diária permitem leitura pública conforme o acesso original. Escritas gerais do Controle exigem Supabase Auth, usuário não anônimo e app_metadata.painel_role operator/admin. Nunca usar user_metadata para autorizar.
Importação de previsões exige PREDICTIONS_IMPORT_KEY, validação e descarte de colunas pessoais; novo lote substitui o anterior.
Service role/secret key somente no Worker. Publicável somente no cliente.
sync_runtime_state é privado, sem política pública e sem publicação Realtime: aviso informativo do advisor é esperado.

## Infraestrutura e recuperação

- Endereço workers.dev foi reabilitado. Código, assets, namespace Durable Object e nomes de segredos permanecem preservados.
- Segredos presentes: LISTO360_EMAIL, LISTO360_PASSWORD, SUPABASE_SERVICE_ROLE_KEY, SYNC_CRON_SECRET, PREDICTIONS_IMPORT_KEY. Presença não valida os valores ou sua vigência.
- Nenhum KV; R2 não habilitado; único D1 listado é Orbyt, sem relação com este painel.
- Durable Object usado como executor; implementação preservada não grava uma cópia do banco em seu storage.
- Sem artefatos Actions e sem releases GitHub. Na árvore atual não há dump de registros; SQLs são migrações de estrutura.
- O navegador abriu Terminal/Diária, porém sync-health estava unavailable. Abertura do layout não comprova restauração funcional.
- Não foram reativados agendamentos sem credenciais e conexão verificadas.
- A ligação com o novo projeto precisa de URL, chave pública, chave backend e novo build do cliente: VITE_SUPABASE_URL está incorporada no bundle. Alterar só variáveis do Worker é insuficiente.
- Recriar Vault/Cron somente após validar a chamada autenticada e o schema.

## Verificações realizadas e pendentes

Passaram 23 testes Bun de segurança, escrita limitada, timeout e alerta de sync; passaram também seis suítes Node existentes: CSV, XLS, sync safety, agregação Diária, paginação e motion do Terminal.
Teste SQL preservado client_table_privileges passou no projeto reativado.
Advisor não retornou alerta crítico; apenas informação esperada de tabela privada sem política pública.

Pendente: autenticar no dashboard da conta que administra eofkwbbpltslfuyzcalj para configurar acesso backend sem expor chave; validar credenciais Listo e dados atuais; habilitar cron oficial e observar sucessos consecutivos.
Pendente: build completo e comparação funcional com a release; TV/desktop e mobile 320/390px, incluindo overflow horizontal, tabelas, filtros, cards, carrosséis, rolagem, modais, legibilidade e áreas de toque.
A reconstrução não está concluída até essas validações. Não há prova de recuperação integral dos dados entre outubro e a exclusão.


## Franquia Losango verificada no dashboard

Ciclo atual: 17/11/2026 a 17/12/2026. Egress 6,80/5 GB (136%) e Realtime 2.109.398/2.000.000 (105%). A carência terminou em 05/12/2026. O dashboard alerta que projetos acima da franquia podem ter requisições restringidas com HTTP 402. Criar o projeto substituto não reinicia o consumo da organização. Antes de produção, validar a API e decidir sobre renovação do ciclo ou plano da própria Losango, sem fazer upgrade pago automaticamente. Não transferir a chave do projeto original para solucionar esse limite.
