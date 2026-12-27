import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider,
  FormControlLabel, LinearProgress, Radio, RadioGroup, Typography,
} from '@mui/material';
import { CheckCircle, Cancel, Replay, Quiz, ArrowForward, EmojiEvents } from '@mui/icons-material';
import { getAttemptsByUser, submitQuizAttempt } from '../../services/supabase/quiz';
import type { QuizAttempt, QuizSubmission, StudentQuiz } from '../../types';

interface Props {
  quiz: StudentQuiz;
  userId: string;
  onPassed?: () => void;
}

const StepQuizPanel: React.FC<Props> = ({ quiz, userId, onPassed }) => {
  const qc = useQueryClient();
  const questions = quiz.questions;

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submission, setSubmission] = useState<QuizSubmission | null>(null);

  const { data: attempts } = useQuery({
    queryKey: ['quiz-attempts', userId, quiz.id],
    queryFn: () => getAttemptsByUser(userId, quiz.id),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      submitQuizAttempt(
        quiz.id,
        questions.map((q) => ({ question_id: q.id, option_id: answers[q.id] })),
      ),
    onSuccess: (result) => {
      setSubmission(result);
      qc.invalidateQueries({ queryKey: ['quiz-attempts'] });
      qc.invalidateQueries({ queryKey: ['quiz-passed'] });
      if (result.passed) onPassed?.();
    },
  });

  const attemptsLeft = quiz.max_attempts - (attempts?.length ?? 0);
  const bestAttempt = attempts?.reduce(
    (best, a) => (!best || a.score > best.score ? a : best),
    null as QuizAttempt | null,
  );

  const handleRetry = () => {
    setStep(0);
    setAnswers({});
    setSubmission(null);
  };

  // Result screen
  if (submission) {
    return (
      <Card elevation={0} sx={{ border: '2px solid', borderColor: submission.passed ? 'success.main' : 'error.main', borderRadius: 3 }}>
        <CardContent>
          <Box sx={{ textAlign: 'center', py: 3 }}>
            {submission.passed ? (
              <CheckCircle sx={{ fontSize: 64, color: 'success.main', mb: 1 }} />
            ) : (
              <Cancel sx={{ fontSize: 64, color: 'error.main', mb: 1 }} />
            )}
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {submission.passed ? 'Parabéns! Você passou!' : 'Não foi dessa vez'}
            </Typography>
            <Typography variant="h2" sx={{ fontWeight: 800, mt: 1 }} color={submission.passed ? 'success.main' : 'error.main'}>
              {submission.score}%
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Nota mínima: {quiz.passing_score}%
            </Typography>
          </Box>

          <Divider sx={{ my: 2 }} />

          {questions.map((q, i) => {
            const result = submission.results.find((r) => r.question_id === q.id);
            const chosenOption = q.options.find((o) => o.id === result?.option_id);
            const correctOption = q.options.find((o) => o.id === result?.correct_option_id);
            const isCorrect = result?.is_correct;
            return (
              <Box key={q.id} sx={{ mb: 2, p: 2, borderRadius: 2, border: '1px solid', borderColor: isCorrect ? 'success.light' : 'error.light', bgcolor: isCorrect ? 'success.50' : 'error.50' }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                  {i + 1}. {q.question_text}
                </Typography>
                <Typography variant="body2" color={isCorrect ? 'success.main' : 'error.main'}>
                  Sua resposta: {chosenOption?.option_text ?? '—'}
                </Typography>
                {!isCorrect && correctOption && (
                  <Typography variant="body2" color="success.main">
                    Resposta correta: {correctOption.option_text}
                  </Typography>
                )}
                {!isCorrect && result?.explanation && (
                  <Alert severity="info" sx={{ mt: 1, py: 0 }}>{result.explanation}</Alert>
                )}
              </Box>
            );
          })}

          {!submission.passed && submission.attempts_left > 0 && (
            <>
              <Typography variant="body2" color="text.secondary">
                As respostas certas aparecem quando você passar ou usar todas as tentativas.
              </Typography>
              <Button fullWidth variant="contained" startIcon={<Replay />} onClick={handleRetry} sx={{ mt: 1 }}>
                Tentar novamente ({submission.attempts_left} tentativa{submission.attempts_left !== 1 ? 's' : ''} restante{submission.attempts_left !== 1 ? 's' : ''})
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  // Already passed
  if (bestAttempt?.passed) {
    return (
      <Card elevation={0} sx={{ border: '2px solid', borderColor: 'success.main', borderRadius: 3 }}>
        <CardContent sx={{ textAlign: 'center', py: 4 }}>
          <EmojiEvents sx={{ fontSize: 56, color: 'success.main', mb: 1 }} />
          <Typography variant="h6" sx={{ fontWeight: 700, color: 'success.main' }}>
            Quiz concluído!
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Sua melhor pontuação: <strong>{bestAttempt.score}%</strong>
          </Typography>
        </CardContent>
      </Card>
    );
  }

  // Exhausted attempts
  if (attemptsLeft <= 0 && !bestAttempt?.passed) {
    return (
      <Alert severity="error" icon={<Quiz />}>
        Tentativas esgotadas. Melhor pontuação: {bestAttempt?.score ?? 0}%.
      </Alert>
    );
  }

  // Step-by-step answering
  const currentQuestion = questions[step];
  const isLastStep = step === questions.length - 1;
  if (!currentQuestion) return null;

  const selected = answers[currentQuestion.id] ?? '';

  return (
    <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
      <CardContent>
        {/* Header */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <Quiz color="primary" />
          <Typography variant="h6" sx={{ fontWeight: 600, flexGrow: 1 }}>{quiz.title}</Typography>
          <Chip label={`${attemptsLeft} tentativa${attemptsLeft !== 1 ? 's' : ''}`} size="small" />
        </Box>

        {/* Progress bar */}
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              Questão {step + 1} de {questions.length}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {Math.round(((step) / questions.length) * 100)}%
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={(step / questions.length) * 100}
            sx={{ borderRadius: 4, height: 6 }}
          />
        </Box>

        {/* Question */}
        <Typography variant="body1" sx={{ fontWeight: 600, mb: 2 }}>
          {step + 1}. {currentQuestion.question_text}
        </Typography>

        {/* Options */}
        <RadioGroup
          value={selected}
          onChange={(_, v) => setAnswers((prev) => ({ ...prev, [currentQuestion.id]: v }))}
        >
          {currentQuestion.options.map((opt) => (
            <FormControlLabel
              key={opt.id}
              value={opt.id}
              disabled={submitMutation.isPending}
              control={<Radio size="small" />}
              label={opt.option_text}
              sx={{
                mb: 1, px: 1.5, py: 0.75, borderRadius: 2,
                border: '1px solid',
                borderColor: selected === opt.id ? 'primary.main' : 'divider',
                bgcolor: selected === opt.id ? 'primary.50' : 'transparent',
                transition: 'all 0.2s',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            />
          ))}
        </RadioGroup>

        {submitMutation.isError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            Não foi possível enviar suas respostas. Tente de novo.
          </Alert>
        )}

        <Divider sx={{ my: 2 }} />

        {/* Actions */}
        <Box sx={{ display: 'flex', gap: 1 }}>
          {step > 0 && (
            <Button onClick={() => setStep((s) => s - 1)} disabled={submitMutation.isPending}>
              Anterior
            </Button>
          )}
          <Button
            fullWidth
            variant="contained"
            endIcon={isLastStep ? undefined : <ArrowForward />}
            onClick={() => (isLastStep ? submitMutation.mutate() : setStep((s) => s + 1))}
            disabled={!selected || submitMutation.isPending}
          >
            {isLastStep
              ? (submitMutation.isPending ? 'Enviando...' : 'Enviar respostas')
              : 'Próxima questão'}
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
};

export default StepQuizPanel;
