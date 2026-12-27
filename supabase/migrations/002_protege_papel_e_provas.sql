-- =====================================================
-- Fecha três falhas de acesso do schema inicial:
--   1. o aluno podia mudar o próprio papel para admin;
--   2. o aluno lia o gabarito e gravava a própria nota;
--   3. qualquer pessoa logada gravava resumo em qualquer vídeo.
-- Pode ser executada mais de uma vez.
-- =====================================================

begin;

-- =====================
-- PAPEL DO USUÁRIO
-- =====================
-- auth.uid() é nulo no SQL Editor e com a service role: é assim que se cria o
-- primeiro administrador.
create or replace function public.protege_papel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Só administradores podem mudar o papel' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protege_papel on public.profiles;
create trigger protege_papel
  before update on public.profiles
  for each row execute function public.protege_papel();

-- =====================
-- RESUMOS
-- =====================
-- Quem grava é a edge function, com a service role, que não passa por RLS.
drop policy if exists "summaries_insert_enrolled" on public.video_summaries;

-- =====================
-- PROVAS
-- =====================
-- O aluno deixa de ler perguntas e alternativas direto da tabela, porque nelas
-- estão is_correct e explanation. Ele usa as funções abaixo.
drop policy if exists "questions_select_enrolled" on public.quiz_questions;
drop policy if exists "options_select_enrolled"   on public.quiz_options;

-- Tentativas e respostas: o aluno só lê as próprias.
drop policy if exists "attempts_own"        on public.quiz_attempts;
drop policy if exists "attempts_select_own" on public.quiz_attempts;
create policy "attempts_select_own" on public.quiz_attempts
  for select using (user_id = auth.uid());

drop policy if exists "answers_own"        on public.quiz_answers;
drop policy if exists "answers_select_own" on public.quiz_answers;
create policy "answers_select_own" on public.quiz_answers
  for select using (
    exists (
      select 1 from public.quiz_attempts a
      where a.id = quiz_answers.attempt_id and a.user_id = auth.uid()
    )
  );

-- Mesma regra de modules_select_enrolled, mais o administrador.
create or replace function public.can_access_module(p_module_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1
    from public.modules m
    join public.enrollments e on e.course_id = m.course_id
    where m.id = p_module_id
      and m.is_published
      and e.user_id = auth.uid()
      and e.status = 'active'
  );
$$;

-- Prova de um módulo, sem o gabarito. Nulo se não houver prova ou acesso.
create or replace function public.get_module_quiz(p_module_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(q) || jsonb_build_object(
    'questions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', qq.id,
          'question_text', qq.question_text,
          'options', coalesce((
            select jsonb_agg(
              jsonb_build_object('id', o.id, 'option_text', o.option_text)
              order by o.id
            )
            from public.quiz_options o where o.question_id = qq.id
          ), '[]'::jsonb)
        ) order by qq.order_index, qq.id
      )
      from public.quiz_questions qq where qq.quiz_id = q.id
    ), '[]'::jsonb)
  )
  from public.module_quizzes q
  where q.module_id = p_module_id
    and public.can_access_module(p_module_id);
$$;

-- Corrige e grava uma tentativa.
-- p_answers: [{"question_id": "...", "option_id": "..."}], uma por pergunta.
-- O gabarito só volta quando a pessoa passou ou não tem mais tentativas.
create or replace function public.submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user     uuid := auth.uid();
  v_quiz     public.module_quizzes;
  v_attempt  public.quiz_attempts;
  v_used     int;
  v_total    int;
  v_valid    int;
  v_correct  int;
  v_score    int;
  v_reveal   boolean;
  v_results  jsonb;
begin
  select * into v_quiz from public.module_quizzes where id = p_quiz_id;
  if v_user is null or v_quiz.id is null or not public.can_access_module(v_quiz.module_id) then
    raise exception 'Prova não encontrada' using errcode = '42501';
  end if;

  -- Dois envios ao mesmo tempo não podem passar do limite de tentativas.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || p_quiz_id::text, 0));

  if exists (
    select 1 from public.quiz_attempts
    where user_id = v_user and quiz_id = p_quiz_id and passed
  ) then
    raise exception 'Você já passou nesta prova' using errcode = 'P0001';
  end if;

  select count(*) into v_used
  from public.quiz_attempts where user_id = v_user and quiz_id = p_quiz_id;
  if v_used >= v_quiz.max_attempts then
    raise exception 'Tentativas esgotadas' using errcode = 'P0001';
  end if;

  select count(*) into v_total from public.quiz_questions where quiz_id = p_quiz_id;

  select count(distinct qq.id), count(distinct qq.id) filter (where o.is_correct)
  into v_valid, v_correct
  from jsonb_to_recordset(p_answers) as a(question_id uuid, option_id uuid)
  join public.quiz_questions qq on qq.id = a.question_id and qq.quiz_id = p_quiz_id
  join public.quiz_options o on o.id = a.option_id and o.question_id = qq.id;

  -- Uma resposta válida por pergunta: sem faltar, repetir ou vir de outra prova.
  if v_total = 0 or v_valid <> v_total or jsonb_array_length(p_answers) <> v_total then
    raise exception 'Responda todas as perguntas uma única vez' using errcode = '22023';
  end if;

  v_score := round(v_correct * 100.0 / v_total);

  insert into public.quiz_attempts (quiz_id, module_id, user_id, score, passed, attempt_number)
  values (p_quiz_id, v_quiz.module_id, v_user, v_score, v_score >= v_quiz.passing_score, v_used + 1)
  returning * into v_attempt;

  insert into public.quiz_answers (attempt_id, question_id, option_id, is_correct)
  select v_attempt.id, a.question_id, a.option_id, o.is_correct
  from jsonb_to_recordset(p_answers) as a(question_id uuid, option_id uuid)
  join public.quiz_options o on o.id = a.option_id;

  v_reveal := v_attempt.passed or v_attempt.attempt_number >= v_quiz.max_attempts;

  select jsonb_agg(
    jsonb_build_object(
      'question_id', qq.id,
      'option_id', ans.option_id,
      'is_correct', ans.is_correct,
      'correct_option_id', case when v_reveal then (
        select o.id from public.quiz_options o
        where o.question_id = qq.id and o.is_correct order by o.id limit 1
      ) end,
      'explanation', case when v_reveal then qq.explanation end
    ) order by qq.order_index, qq.id
  ) into v_results
  from public.quiz_answers ans
  join public.quiz_questions qq on qq.id = ans.question_id
  where ans.attempt_id = v_attempt.id;

  return to_jsonb(v_attempt) || jsonb_build_object(
    'attempts_left', v_quiz.max_attempts - v_attempt.attempt_number,
    'results', v_results
  );
end;
$$;

-- O Supabase libera funções novas para anon por padrão; aqui só quem está logado.
revoke execute on function public.can_access_module(uuid)          from public, anon;
revoke execute on function public.get_module_quiz(uuid)            from public, anon;
revoke execute on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant  execute on function public.can_access_module(uuid)          to authenticated;
grant  execute on function public.get_module_quiz(uuid)            to authenticated;
grant  execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

commit;
