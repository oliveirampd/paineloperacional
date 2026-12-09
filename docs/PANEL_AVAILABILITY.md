# Disponibilidade do painel

Área separada: `/admin`. Não aparece na navegação nem na tela indisponível. O login usa um link de uso único enviado pelo Supabase quando o responsável solicita o acesso. Apenas o e-mail verificado configurado em `panel_access_settings.owner_email` pode administrar; permissões de operador e metadados editáveis do usuário não autorizam o interruptor.

O painel permanece ligado após a instalação. Ao confirmar o desligamento, uma única transação altera a disponibilidade, pausa `listo-terminal-sync` e registra o responsável e a revisão. Ao ligar, retoma o mesmo agendador. Não há exclusão de registros. Alterações de sessões concorrentes exigem nova leitura do estado.

Todas as telas operacionais, inclusive `/control`, passam pelo bloqueio. Abas atualizadas verificam o estado a cada cinco segundos enquanto visíveis e desmontam os componentes, consultas e assinaturas quando indisponíveis. Ao voltar à aba, revalidam o estado. Falha de consulta bloqueia a apresentação. Abas com versões anteriores do aplicativo precisam ser recarregadas para receber esse comportamento. Dados já copiados, fotografados ou exportados não podem ser recolhidos.

Políticas restritivas de RLS impedem leitura direta de staff, discharges e discharge_predictions quando desligado, inclusive para usuários autenticados. Triggers impedem gravações operacionais e serializam alterações com o interruptor. Funções de Diária, última alta, importação e ações públicas verificam a disponibilidade no servidor. A rota autenticada do sync também recusa coleta quando desligado, mesmo se invocada manualmente. Uma requisição externa que já estava em andamento pode terminar, mas não consegue gravar após o desligamento.

A tela pública apresenta somente um símbolo de energia com animação de desligamento e “Painel temporariamente indisponível”. Não contém e-mail, cobrança, botão ou link administrativo. A animação respeita redução de movimento. Ligar permite a retomada automática da apresentação; a coleta atualiza no próximo minuto.

Configuração de produção: somente o backend lê o e-mail responsável. O Site URL do Supabase deve apontar para o endereço HTTPS `/admin` do Worker; não usar localhost. Nenhuma chave backend vai para o cliente.

Validação: build, TypeScript, inspeção do bundle público, testes de autorização e escrita; teste SQL transacional com rollback de bloqueio, retomada, concorrência, auditoria e cron; fixtures responsivas de Terminal/Diária 320–3840px e de administração 320/390/768/1920px, animação, movimento reduzido, confirmação, retirada de dados e retomada automática. Nenhuma interrupção de produção foi usada nos testes.
