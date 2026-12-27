# Como contribuir

Este guia explica o fluxo de trabalho e as regras do projeto. Para rodar o app, veja o [README](README.md).

## Antes de começar

- Para participar, chame um dos [líderes do projeto](https://github.com/Comunidade-Cafe-Bugado/.github/blob/main/CONTRIBUTING.md#líderes). Só quem é do time abre issues e pull requests.
- Para mudanças grandes, abra uma issue antes de escrever código.

## Fluxo

1. Crie sua branch a partir da `develop`, com o tipo da mudança no nome: `feat/busca-de-cursos`, `fix/nota-da-prova`.
2. Faça commits em [Conventional Commits](https://www.conventionalcommits.org/pt-br/), em português: `fix(player): mantém a aula concluída`.
3. Rode `pnpm check`.
4. Abra o PR para a `develop`. Um assunto por PR.

| Destino   | Aprovações | Como entra                                       |
| --------- | ---------- | ------------------------------------------------ |
| `develop` | 1          | squash; o título do PR vira a mensagem do commit |
| `main`    | 2          | merge commit, só a partir da `develop`           |

## Estrutura

```
src/
  app/          rotas, tema e provedores
  components/   componentes comuns e layouts
  features/     telas por área: admin, auth, courses, quiz, profile, progress, summaries
  pages/        página inicial
  services/     acesso ao Supabase, ao Gemini e ao YouTube
  types/        tipos do domínio
supabase/
  migrations/   schema e regras de acesso, em ordem
  functions/    edge function que gera os resumos
  tests/        testes das regras de acesso
```

## Configuração do Supabase

**Primeiro administrador.** Crie a conta pelo site e rode no SQL Editor, com o id da pessoa, que aparece em **Authentication > Users**:

```sql
update public.profiles set role = 'admin' where id = 'id-da-pessoa';
```

Depois disso, administradores mudam o papel dos outros pelo painel.

**Resumos por IA (opcional).** Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey) e publique a função:

```bash
pnpm dlx supabase login
pnpm dlx supabase link --project-ref SEU_PROJETO
pnpm dlx supabase secrets set GEMINI_API_KEY=sua-chave
pnpm dlx supabase functions deploy generate-summary
```

## Banco de dados

- O navegador fala direto com o banco, usando a chave pública. **Toda regra de acesso precisa estar no banco**, em RLS ou em função; esconder na tela não protege nada.
- Não edite uma migração já publicada: crie outra, com o próximo número.
- Mudou uma regra de acesso? Inclua um teste em `supabase/tests`. Ele roda as migrações em um Postgres em memória, sem precisar de Docker nem de projeto no Supabase.
- O aluno não lê `quiz_questions` nem `quiz_options`, porque nelas está o gabarito. A prova sai de `get_module_quiz` e é corrigida por `submit_quiz_attempt`. As respostas certas só voltam quando a pessoa passa ou usa todas as tentativas.

## Segredos

- Nunca versione `.env` nem cole chaves em issues, PRs ou commits.
- Variável `VITE_*` vai para o JavaScript do navegador: nela, só a URL e a chave pública do Supabase. A chave `service_role` e a do Gemini ficam apenas na edge function.
- Achou uma falha de segurança? Não abra issue pública. Use o [relato privado](https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos/security/advisories/new).
