// Roda as migrações num Postgres em memória e confere as regras de acesso.
// auth e storage são versões mínimas do que o Supabase fornece.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, afterEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = id(1), ALUNO = id(2), DE_FORA = id(3);
const CURSO = id(10), MODULO = id(11), PROVA = id(12), VIDEO = id(13);
const P1 = id(21), P2 = id(22);
const CERTA1 = id(31), ERRADA1 = id(32), CERTA2 = id(33), ERRADA2 = id(34);

const migration = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
const db = new PGlite({ extensions: { uuid_ossp } });

const as = async (user, role = 'authenticated') => {
  await db.exec(`reset role; select set_config('test.uid', '${user ?? ''}', false); set role ${role};`);
};
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const submit = async (o1, o2) =>
  (await rows('select public.submit_quiz_attempt($1, $2) as r', [
    PROVA,
    JSON.stringify([
      { question_id: P1, option_id: o1 },
      { question_id: P2, option_id: o2 },
    ]),
  ]))[0].r;

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as
      $$ select string_to_array(name, '/') $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  await db.exec(migration('001_schema_completo.sql'));
  await db.exec(migration('002_protege_papel_e_provas.sql'));
  await db.exec(migration('002_protege_papel_e_provas.sql'));
  await db.exec(`
    insert into auth.users (id) values ('${ADMIN}'), ('${ALUNO}'), ('${DE_FORA}');
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    insert into public.courses (id, title, slug, is_published) values ('${CURSO}', 'Curso', 'curso', true);
    insert into public.modules (id, course_id, title) values ('${MODULO}', '${CURSO}', 'Módulo');
    insert into public.videos (id, course_id, module_id, youtube_video_id, youtube_url, title)
      values ('${VIDEO}', '${CURSO}', '${MODULO}', 'x', 'x', 'Aula');
    insert into public.enrollments (user_id, course_id) values ('${ALUNO}', '${CURSO}');
    insert into public.module_quizzes (id, module_id, title, passing_score, max_attempts)
      values ('${PROVA}', '${MODULO}', 'Prova', 70, 2);
    insert into public.quiz_questions (id, quiz_id, question_text, order_index, explanation)
      values ('${P1}', '${PROVA}', 'Um', 1, 'segredo'), ('${P2}', '${PROVA}', 'Dois', 2, 'segredo');
    insert into public.quiz_options (id, question_id, option_text, is_correct) values
      ('${CERTA1}', '${P1}', 'a', true), ('${ERRADA1}', '${P1}', 'b', false),
      ('${CERTA2}', '${P2}', 'a', true), ('${ERRADA2}', '${P2}', 'b', false);
  `);
});
beforeEach(() => db.exec('begin'));
afterEach(() => db.exec('rollback; reset role;'));

test('o aluno não muda o próprio papel, mas edita o perfil', async () => {
  await as(ALUNO);
  await db.query('update public.profiles set full_name = $1 where id = $2', ['Ana', ALUNO]);
  assert.equal((await rows('select full_name from public.profiles'))[0].full_name, 'Ana');
  await assert.rejects(db.query(`update public.profiles set role = 'admin' where id = $1`, [ALUNO]), /administradores/);
});

test('o administrador muda o papel de outra pessoa', async () => {
  await as(ADMIN);
  const r = await rows(`update public.profiles set role = 'admin' where id = $1 returning role`, [ALUNO]);
  assert.deepEqual(r, [{ role: 'admin' }]);
});

test('o aluno não lê o gabarito', async () => {
  await as(ALUNO);
  assert.equal((await rows('select * from public.quiz_options')).length, 0);
  assert.equal((await rows('select * from public.quiz_questions')).length, 0);
  const [{ q }] = await rows('select public.get_module_quiz($1) as q', [MODULO]);
  assert.equal(q.questions.length, 2);
  assert.equal(q.questions[0].options.length, 2);
  assert.doesNotMatch(JSON.stringify(q), /is_correct|explanation|segredo/);
});

test('o administrador continua vendo e editando a prova', async () => {
  await as(ADMIN);
  assert.equal((await rows('select * from public.quiz_options')).length, 4);
  await db.query('insert into public.quiz_options (question_id, option_text) values ($1, $2)', [P1, 'c']);
});

test('o aluno não grava tentativa nem resposta por conta própria', async () => {
  await as(ALUNO);
  await assert.rejects(
    db.query('insert into public.quiz_attempts (quiz_id, module_id, user_id, score, passed) values ($1, $2, $3, 100, true)', [PROVA, MODULO, ALUNO]),
    /row-level security/,
  );
});

test('o aluno não altera nem apaga as próprias tentativas', async () => {
  await as(ALUNO);
  await submit(ERRADA1, ERRADA2);
  assert.equal((await rows('update public.quiz_attempts set passed = true returning id')).length, 0);
  assert.equal((await rows('delete from public.quiz_attempts returning id')).length, 0);
  assert.equal((await rows('select * from public.quiz_attempts')).length, 1);
});

test('a nota é calculada no banco e o gabarito só aparece no fim', async () => {
  await as(ALUNO);
  const first = await submit(CERTA1, ERRADA2);
  assert.deepEqual([first.score, first.passed, first.attempts_left], [50, false, 1]);
  assert.deepEqual(first.results.map((r) => r.is_correct), [true, false]);
  assert.doesNotMatch(JSON.stringify(first), /segredo/);
  assert.equal(first.results[1].correct_option_id, null);

  const last = await submit(ERRADA1, ERRADA2);
  assert.deepEqual([last.score, last.attempts_left], [0, 0]);
  assert.equal(last.results[1].correct_option_id, CERTA2);
  await assert.rejects(submit(CERTA1, CERTA2), /esgotadas/);
});

test('quem passou não refaz a prova', async () => {
  await as(ALUNO);
  const r = await submit(CERTA1, CERTA2);
  assert.deepEqual([r.score, r.passed], [100, true]);
  await assert.rejects(submit(CERTA1, CERTA2), /já passou/);
});

test('resposta faltando, repetida ou de outra pergunta é recusada', async () => {
  for (const answers of [
    [{ question_id: P1, option_id: CERTA1 }],
    [{ question_id: P1, option_id: CERTA1 }, { question_id: P1, option_id: CERTA1 }],
    [{ question_id: P1, option_id: CERTA1 }, { question_id: P2, option_id: CERTA1 }],
  ]) {
    await db.exec('savepoint s');
    await as(ALUNO);
    await assert.rejects(
      db.query('select public.submit_quiz_attempt($1, $2)', [PROVA, JSON.stringify(answers)]),
      /Responda todas/,
    );
    await db.exec('rollback to s');
  }
});

test('quem não está matriculado não vê nem faz a prova', async () => {
  await as(DE_FORA);
  assert.equal((await rows('select public.get_module_quiz($1) as q', [MODULO]))[0].q, null);
  await assert.rejects(submit(CERTA1, CERTA2), /não encontrada/);
});

test('quem não está logado não chama as funções', async () => {
  await as(null, 'anon');
  await assert.rejects(db.query('select public.get_module_quiz($1)', [MODULO]), /permission denied/);
});

test('o aluno não grava resumo de vídeo', async () => {
  await as(ALUNO);
  await assert.rejects(
    db.query('insert into public.video_summaries (video_id, generated_by) values ($1, $2)', [VIDEO, ALUNO]),
    /row-level security/,
  );
});
