# DevFlix Café

[![CI](https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

Plataforma de cursos em vídeo da Comunidade Café Bugado, com provas por módulo, acompanhamento de progresso e resumos gerados por IA.

O site está fora do ar no momento. Para usar, rode o projeto localmente.

## Funcionalidades

- Catálogo de cursos, matrícula e aulas em vídeo do YouTube
- Progresso por aula e liberação da próxima aula em sequência
- Prova por módulo, com nota mínima e limite de tentativas
- Resumo da aula gerado por IA
- Painel administrativo para cursos, módulos, vídeos, provas e usuários

## Tecnologias

React, TypeScript, Vite, Material UI, TanStack Query, Supabase e Gemini.

## Como rodar

Você precisa do [Node.js](https://nodejs.org/) 22.12 ou superior, do [pnpm](https://pnpm.io/pt/installation) e de um projeto no [Supabase](https://supabase.com/).

1. Baixe e instale:

   ```bash
   git clone https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos.git
   cd plataforma_cursos
   pnpm install
   cp .env.example .env
   ```

2. Preencha o `.env` com a URL e a chave pública (anon) do seu projeto no Supabase.
3. No **SQL Editor** do Supabase, execute os arquivos de `supabase/migrations`, em ordem.
4. Rode `pnpm dev` e abra http://localhost:5173.

Para criar o primeiro administrador e ligar os resumos por IA, veja o [guia do projeto](CONTRIBUTING.md#configuração-do-supabase).

## Comandos

| Comando        | O que faz                                   |
| -------------- | ------------------------------------------- |
| `pnpm dev`     | Inicia o projeto em modo de desenvolvimento |
| `pnpm build`   | Confere os tipos e gera a versão de produção |
| `pnpm lint`    | Confere o código com o ESLint               |
| `pnpm test`    | Testa as regras de acesso do banco          |
| `pnpm check`   | Roda lint, testes e build                   |
| `pnpm preview` | Abre a versão de produção localmente        |

## Contribuição

Para participar, chame um dos [líderes do projeto](https://github.com/Comunidade-Cafe-Bugado/.github/blob/main/CONTRIBUTING.md#líderes). Depois, crie sua branch a partir da `develop` e abra o pull request para ela. O [guia deste projeto](CONTRIBUTING.md) explica o fluxo, a estrutura e o banco.

Para falhas de segurança, use o [relato privado](https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos/security/advisories/new).

## Autores

- Dario Reis ([@darioreisjr](https://github.com/darioreisjr))

Veja também [todas as pessoas que contribuíram](https://github.com/Comunidade-Cafe-Bugado/plataforma_cursos/graphs/contributors).

## Licença

Distribuído sob a licença [MIT](LICENSE). Feito pela [Comunidade Café Bugado](https://cafebugado.com.br).
