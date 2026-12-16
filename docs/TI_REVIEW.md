# Revisão técnica para entrega à TI

Data: 16/12/2026. Base: `oliveirampd/paineloperacional`, commit `9165208208939af42cb2a50bc516d7f231f73688`.

## Resultado e limite da entrega

Limpeza de código em cópia e branch isoladas, preservando APIs, integrações, regras de cálculo, estilos e telas operacionais. Não houve merge na main, deploy, execução de SQL, mudança de segredos, desativação de coleta ou acesso de escrita aos serviços de produção. O painel publicado não foi alterado por este trabalho.

Esta revisão é uma análise estática com validações locais. Não constitui certificação de segurança, auditoria LGPD, teste de intrusão completo ou comprovação do estado dos serviços em produção.

## Limpeza realizada

- Removidos 48 arquivos sem uso pelas telas atuais: componentes de interface, um painel de previsões desconectado das rotas, hook mobile do scaffold e utilitário exclusivo desses componentes.
- Removidas as dependências diretas exclusivas desses arquivos. Mantido `@radix-ui/react-dialog`, usado diretamente pelos modais ativos.
- Retiradas a pasta de planos do gerador e sua configuração, exceções específicas no gerenciador de pacotes e imagens externas antigas de prévia social. Favicon institucional preservado.
- Substituído o encapsulamento de build do gerador pela configuração explícita dos mesmos plugins: Vite, React, Tailwind, TanStack Start, tsconfig paths e Nitro para Cloudflare. Mantidos SSR personalizado, proteção de imports de servidor, deduplicação React e o executor Durable Object.
- Removido `.env` da entrega. Seus valores eram de conexão pública já disponíveis em `wrangler.jsonc`. Criado `.env.example` sem valores; os defaults públicos continuam funcionando no build.
- Removidos relatórios e capturas de validações visuais antigas, relatório de restauração superado pela migração documentada e configuração do gerador de componentes cujo utilitário foi excluído. Esses documentos não eram importados pela aplicação.
- Removido um executor de auditoria antigo que dependia de caminhos privados de outra máquina. Preservados os testes e fixtures sintéticos reutilizáveis; os dois executores de navegador localizam o Vite por resolução de módulo.
- Atualizado o lockfile preservando versões e integridades das dependências mantidas e removendo entradas sem alcance. URLs de cache do fornecedor foram substituídas pela resolução npm padrão, sem alterar versões.

O manifesto anexo lista arquivos excluídos e alterados. Migrações, bootstrap, runbooks de operação, parsers, funções de importação e APIs não foram tratados como lixo apenas por serem antigos.

## Credenciais e proteção de dados

Não foi encontrada senha literal do Listo nos arquivos de código da versão analisada. Terminal e Diária autenticam usando `LISTO360_EMAIL` e `LISTO360_PASSWORD` do ambiente servidor. Apagar essas referências impediria a autenticação; por isso foram mantidas.

A chave de serviço Supabase fica no cliente servidor; clientes públicos continuam usando a chave publicável. O build público foi inspecionado pelo scanner existente contra marcadores privados e source maps. Também foi feita busca estática por chaves secretas Supabase, tokens GitHub, JWTs literais, chaves privadas e atribuições literais de senha. Uma busca por padrões não garante ausência de todos os formatos possíveis de segredo.

O runbook existente registra exposição de senha em commits antigos. Esta revisão não reescreveu o histórico e não confirmou se a senha antiga foi revogada. A TI deve conferir a revogação e, se necessária, coordenar rotação com a configuração do Worker, evitando interromper a coleta. O ZIP não contém `.git` nem histórico.

O código não depende de um modelo de IA para decidir estados operacionais ou calcular os indicadores analisados. A base dos cálculos permanece em regras TypeScript/SQL e dados de origem. Não foi adicionada API de IA nem envio de dados hospitalares a um serviço de IA por esta limpeza.

## Pontos reais para decisão da TI

| Prioridade | Evidência no código | Consequência e encaminhamento |
| --- | --- | --- |
| Alta | `updateDischargeServiceOrder` e `resolvePausedDischarge`, em `src/lib/hospital.functions.ts`, verificam painel ligado, mas não autenticam operador; logs usam `actor: unverified`. | Ações públicas podem modificar OS ou resolver pendências com um identificador válido. Avaliar autenticação e auditoria nominal em mudança própria, com adaptação do uso na TV/mobile. Fluxo preservado nesta limpeza. |
| Alta | `useHospitalData.ts` lê `staff` e `discharges` com `select('*')`; o schema prevê visualização por clientes públicos quando o painel está ligado. | Informações de colaboradores e operação podem ser consultadas conforme as políticas efetivamente implantadas. Conferir RLS real, exposição do endereço, campos necessários e eventual controle de rede/acesso. Não foi consultado nem alterado o banco em produção. |
| Média | A rota legada `src/routes/api/public/hooks/src/routes/api/public/hooks/sync-healthcon.ts` usa HTTP interno e devolve JSON da origem. | Integração antiga deve ter necessidade e exposição confirmadas pela TI. Foi mantida por ser API e por não haver autorização para alterar o contrato operacional. |
| Média | `responseHeaders.server.ts` aplica CSP em modo Report-Only. | O cabeçalho observa violações, mas não impõe bloqueio CSP. Uma política obrigatória exige homologação de scripts, hidratação, fontes e uso nas TVs. |
| Média | Há migrações históricas e bootstrap de restauração. | Não executar indiscriminadamente em produção. Preservação permite rastreabilidade; padronizar o procedimento de instalação e recuperação com a TI. |

Não foi declarado que o sistema está livre de vazamentos ou totalmente adequado à LGPD. A adequação depende também das políticas efetivamente implantadas, controles de acesso, contratos, base de tratamento e procedimentos do hospital.

## Validações

| Verificação | Resultado |
| --- | --- |
| Build de produção para Cloudflare sem o gerador | Aprovado localmente. Há avisos das dependências sobre `use client` e avisos Nitro sobre `main/assets` gerados; não houve erro de build. |
| TypeScript, após geração de rotas | Aprovado localmente. |
| Scanner existente do bundle público | Aprovado: nenhum marcador privado ou source map detectado pelo scanner. |
| Exportação `TerminalSyncDurableObject` e binding `TERMINAL_SYNC_DO` | Preservados no bundle e configuração gerada. |
| Testes Node de segurança, previsões CSV/XLS, sincronização, tempos Listo, agregação diária, paginação, movimento e expiração | Nove arquivos executados; 17 resultados aprovados pelo runner, sem falhas nessa execução. |
| Instalação congelada com Bun e testes exclusivos de `bun:test` | Pendentes no CI. Bun não está disponível neste ambiente; dependências locais existentes foram usadas para build/typecheck/testes Node. O núcleo TanStack local corresponde às versões fixadas do projeto; outras versões instaladas podem diferir do lockfile. |
| Teste automatizado de navegador TV/mobile | Tentado, mas o Chromium foi encerrado pelo ambiente antes de abrir a página, com erro de acesso. Nenhum resultado visual novo foi considerado aprovado. |
| Integridade responsiva por comparação de fontes | Rotas TV/Diária/Control/Admin, componentes ativos, hooks ativos e CSS mantidos. No layout raiz, só metadados sociais foram limpos. Isso reduz risco, mas não substitui a conferência em navegador. |
| Produção, banco, cron, segredos | Nenhuma alteração realizada. Disponibilidade real não foi medida como parte desta revisão isolada. |

Antes de integrar a branch, concluir os checks do CI e a conferência em navegador das telas Terminal, Diária, Control e Admin em celular e TV/desktop. Verificar largura, ausência de overflow da página, rolagem, modais, tabelas, filtros, carrosséis, legibilidade e controles. Enquanto essas verificações estiverem pendentes, esta branch é uma proposta de limpeza para revisão.
