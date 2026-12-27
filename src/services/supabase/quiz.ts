import { supabase } from './client';
import type { ModuleQuiz, QuizAttempt, QuizSubmission, StudentQuiz } from '../../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

// Inclui o gabarito: só o administrador consegue ler as perguntas por aqui.
export const getQuizByModule = async (moduleId: string) => {
  const { data, error } = await db
    .from('module_quizzes')
    .select('*, quiz_questions(*, quiz_options(*))')
    .eq('module_id', moduleId)
    .single();
  if (error && error.code !== 'PGRST116') throw error;
  if (!data) return null;
  // Supabase returns joined tables with the table name as key — map to domain type
  const raw = data as Record<string, unknown>;
  return {
    ...raw,
    questions: ((raw.quiz_questions as Record<string, unknown>[] ?? []).map((q) => ({
      ...q,
      options: q.quiz_options ?? [],
    }))),
  } as unknown as ModuleQuiz;
};

export const createQuiz = async (quiz: Omit<ModuleQuiz, 'id' | 'created_at' | 'questions'>) => {
  const { data, error } = await db
    .from('module_quizzes')
    .insert(quiz)
    .select()
    .single();
  if (error) throw error;
  return data as unknown as ModuleQuiz;
};

export const updateQuiz = async (id: string, updates: Partial<ModuleQuiz>) => {
  const { data, error } = await db
    .from('module_quizzes')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as unknown as ModuleQuiz;
};

export const deleteQuiz = async (id: string) => {
  const { error } = await db.from('module_quizzes').delete().eq('id', id);
  if (error) throw error;
};

export const addQuestion = async (
  quizId: string,
  questionText: string,
  orderIndex: number,
  explanation?: string,
) => {
  const { data, error } = await db
    .from('quiz_questions')
    .insert({ quiz_id: quizId, question_text: questionText, order_index: orderIndex, explanation: explanation ?? null })
    .select()
    .single();
  if (error) throw error;
  return data as unknown as { id: string };
};

export const addOption = async (questionId: string, optionText: string, isCorrect: boolean) => {
  const { data, error } = await db
    .from('quiz_options')
    .insert({ question_id: questionId, option_text: optionText, is_correct: isCorrect })
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const getQuizPassedByModule = async (userId: string, moduleId: string): Promise<boolean> => {
  const { data: quiz, error: quizErr } = await db
    .from('module_quizzes')
    .select('id')
    .eq('module_id', moduleId)
    .single();
  if (quizErr || !quiz) return false;

  const { data: attempts, error } = await db
    .from('quiz_attempts')
    .select('passed')
    .eq('user_id', userId)
    .eq('quiz_id', (quiz as { id: string }).id);
  if (error) return false;
  return (attempts ?? []).some((a: { passed: boolean }) => a.passed);
};

export const getAttemptsByUser = async (userId: string, quizId: string) => {
  const { data, error } = await db
    .from('quiz_attempts')
    .select('*')
    .eq('user_id', userId)
    .eq('quiz_id', quizId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as QuizAttempt[];
};

export const getStudentQuiz = async (moduleId: string): Promise<StudentQuiz | null> => {
  const { data, error } = await db.rpc('get_module_quiz', { p_module_id: moduleId });
  if (error) throw error;
  return data as StudentQuiz | null;
};

export const submitQuizAttempt = async (
  quizId: string,
  answers: { question_id: string; option_id: string }[],
): Promise<QuizSubmission> => {
  const { data, error } = await db.rpc('submit_quiz_attempt', { p_quiz_id: quizId, p_answers: answers });
  if (error) throw error;
  return data as QuizSubmission;
};
