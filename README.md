# Painel Higiene

Painel operacional de higienização hospitalar. Aplicação React/TypeScript com TanStack Start, Vite e Tailwind; hospedagem em Cloudflare Workers e armazenamento em Supabase.

## Fluxos preservados

- `/tv`: Terminal, situação dos leitos, pausas, colaboradores e tempos operacionais.
- `/diaria`: rotinas concorrente e camareira consultadas na API Listo360.
- `/control`: operação e ações protegidas de gestão.
- `/admin`: disponibilidade do painel, restrita ao responsável autorizado.
- APIs e funções de servidor existentes, inclusive sincronização, leitura e importação.

O Terminal usa a sincronização Listo360, o executor `TerminalSyncDurableObject` e o agendamento Supabase Cron. A Diária consulta o Listo pelo servidor e mantém mecanismos de cache e indicação de dados antigos. Esta limpeza não altera esses fluxos.

## Configuração

As versões das dependências estão em `bun.lock`. O pipeline existente usa Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun run dev
```

Os valores públicos de conexão ao Supabase permanecem em `wrangler.jsonc`. Variáveis `VITE_` podem sobrescrevê-los no build. `.env.example` mostra os nomes de configuração, sem credenciais. Copie-o apenas se precisar de configuração local; nunca publique um arquivo preenchido.

Configure os segredos de servidor em Cloudflare Workers: `LISTO360_EMAIL`, `LISTO360_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`, `SYNC_CRON_SECRET` e, se usada a importação, `PREDICTIONS_IMPORT_KEY`. As referências a esses nomes no código são necessárias; os valores não devem estar no repositório nem no navegador. A chave publicável Supabase é configuração pública, não substitui a chave de serviço.

## Verificação e operação

```sh
bun run build
node scripts/check-public-build.mjs
bunx tsc --noEmit
```

A lista completa de testes está em `.github/workflows/build.yml`. Fixtures visuais usam dados sintéticos e exigem Playwright/Chromium disponíveis no ambiente de testes. Alterações de interface devem ser conferidas em celular e TV/desktop, incluindo overflow, tabelas, rolagem, legibilidade e controles.

`supabase/migrations/` contém o histórico de schema necessário à manutenção. O bootstrap é exclusivo para um projeto novo e vazio; não deve ser executado sobre produção. Consulte `docs/SYNC_RUNBOOK.md`, `docs/PANEL_AVAILABILITY.md`, `docs/TERMINAL_METRICS.md` e `docs/TI_REVIEW.md` antes de mudar infraestrutura ou autenticação.

Esta entrega é uma revisão em branch separada, sem deploy e sem alteração no banco. O CI de build/testes passou. A auditoria de dependências apontou duas críticas, e a validação responsiva da branch permanece pendente. O teste direto da produção confirmou o Terminal, mas a Diária permaneceu em carregamento. Consulte os detalhes e limites no relatório antes de integrar.
