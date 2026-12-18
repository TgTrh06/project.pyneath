import {
  chessStreamEventSchema,
  type ChessBenchmarkReport,
  type ChessSessionView,
  type ChessStreamEvent,
  type ChessTurn,
  type CoachOverview,
  type CoachPuzzleView,
  type CoachSessionDetail,
  type CreateChessPuzzleInput,
  type CreateChessSessionInput,
  type CreateHitlNoteInput,
  type DiagnosticResult,
  type HitlNote,
  type KgGraph,
  type LearnerDashboard,
  type LearnerProfile,
  type RunBenchmarkInput,
  type StartDetourInput,
  type StudentPuzzleView,
  type SubmitChessChatInput,
  type SubmitChessMoveInput,
  type SubmitDiagnosticInput,
  type UpdateChessPuzzleInput,
  type UpdateLearnerProfileInput,
  type UpdateScratchpadInput,
} from '@pyneath/contracts';
import { expireSession, getCsrfToken } from '../../auth/auth';
import { logFrontendError } from '../../logging/logger';
import { apiUrl } from '../config';
import { ApiRequestError, mutation, request } from '../transport';

function unwrapSession(payload: ChessSessionView | { session: ChessSessionView }): ChessSessionView {
  return 'session' in payload ? payload.session : payload;
}

// Learner Profile, Diagnostic, Dashboard & Path
export const getLearnerProfile = () => request<LearnerProfile>('/chess/learner/profile');

export const updateLearnerProfile = (input: UpdateLearnerProfileInput) =>
  mutation<LearnerProfile>('/chess/learner/profile', 'PATCH', input);

export const submitDiagnostic = (input: SubmitDiagnosticInput) =>
  mutation<DiagnosticResult>('/chess/learner/diagnostic', 'POST', input);

export const getLearnerDashboard = () => request<LearnerDashboard>('/chess/learner/dashboard');

export const getChessPath = () => request<KgGraph>('/chess/path');

export async function listChessPuzzles(): Promise<{ puzzles: StudentPuzzleView[] }> {
  const res = await request<{ puzzles: StudentPuzzleView[] } | StudentPuzzleView[]>('/chess/puzzles');
  return Array.isArray(res) ? { puzzles: res } : res;
}

export async function listChessSessions(): Promise<{ sessions: ChessSessionView[] }> {
  const res = await request<{ sessions: ChessSessionView[] } | ChessSessionView[]>('/chess/sessions');
  return Array.isArray(res) ? { sessions: res } : res;
}

export async function createChessSession(
  input: CreateChessSessionInput,
  idempotencyKey?: string,
): Promise<ChessSessionView> {
  const res = await mutation<ChessSessionView | { session: ChessSessionView }>(
    '/chess/sessions',
    'POST',
    input,
    idempotencyKey,
  );
  return unwrapSession(res);
}

export async function getChessSession(sessionId: string): Promise<ChessSessionView> {
  const res = await request<ChessSessionView | { session: ChessSessionView }>(
    `/chess/sessions/${encodeURIComponent(sessionId)}`,
  );
  return unwrapSession(res);
}

export async function submitChessMove(
  sessionId: string,
  input: SubmitChessMoveInput,
  idempotencyKey?: string,
): Promise<{ turn?: ChessTurn; session: ChessSessionView }> {
  const res = await mutation<{ turn?: ChessTurn; session: ChessSessionView } | ChessSessionView>(
    `/chess/sessions/${encodeURIComponent(sessionId)}/move`,
    'POST',
    input,
    idempotencyKey,
  );
  return 'currentFen' in res ? { session: res } : res;
}

export async function submitChessChat(
  sessionId: string,
  input: SubmitChessChatInput,
  idempotencyKey?: string,
): Promise<{ turn?: ChessTurn; session: ChessSessionView }> {
  const res = await mutation<{ turn?: ChessTurn; session: ChessSessionView } | ChessSessionView>(
    `/chess/sessions/${encodeURIComponent(sessionId)}/chat`,
    'POST',
    input,
    idempotencyKey,
  );
  return 'currentFen' in res ? { session: res } : res;
}

export async function updateChessScratchpad(
  sessionId: string,
  input: UpdateScratchpadInput,
): Promise<ChessSessionView | { scratchpadText: string }> {
  return mutation<ChessSessionView | { scratchpadText: string }>(
    `/chess/sessions/${encodeURIComponent(sessionId)}/scratchpad`,
    'PATCH',
    input,
  );
}

export async function startChessDetour(
  sessionId: string,
  input: StartDetourInput,
): Promise<ChessSessionView> {
  const res = await mutation<ChessSessionView | { session: ChessSessionView }>(
    `/chess/sessions/${encodeURIComponent(sessionId)}/detour`,
    'POST',
    input,
  );
  return unwrapSession(res);
}

export function parseChessSseFrame(rawFrame: string): ChessStreamEvent | null {
  const lines = rawFrame.split(/\r?\n/);
  let eventName = '';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return null;
  const rawJson = dataLines.join('\n');
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  const candidate =
    parsed && typeof parsed === 'object' && !('type' in parsed) && eventName
      ? { type: eventName, ...(parsed as Record<string, unknown>) }
      : parsed;

  const validated = chessStreamEventSchema.safeParse(candidate);
  return validated.success ? validated.data : null;
}

export async function streamChessChat(
  sessionId: string,
  input: SubmitChessChatInput,
  onEvent: (event: ChessStreamEvent) => void,
  options?: { signal?: AbortSignal },
): Promise<void> {
  const path = `/chess/sessions/${encodeURIComponent(sessionId)}/chat/stream`;
  try {
    const csrf = await getCsrfToken();
    const response = await fetch(`${apiUrl}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': csrf,
      },
      body: JSON.stringify(input),
      signal: options?.signal,
    });

    if (response.status === 401) {
      expireSession();
      throw new ApiRequestError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401, 'UNAUTHENTICATED');
    }

    if (!response.ok) {
      let errCode: string | undefined;
      try {
        const body = (await response.json()) as { code?: string };
        errCode = body.code;
      } catch {
        // Ignore malformed error body
      }
      const messages: Record<number, string> = {
        400: 'Kiểm tra lại câu hỏi bạn vừa gửi.',
        403: 'Bạn chưa có quyền thực hiện thao tác trong ván cờ này.',
        404: 'Không tìm thấy phiên luyện cờ.',
        429: 'Bạn gửi tin nhắn hơi nhanh. Vui lòng đợi vài giây.',
      };
      throw new ApiRequestError(
        messages[response.status] ?? 'Chưa thể kết nối với huấn luyện viên. Vui lòng thử lại.',
        response.status,
        errCode,
      );
    }

    if (!response.body) {
      throw new ApiRequestError('Trình duyệt không hỗ trợ luồng phản hồi trực tiếp.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 2);
        if (frame) {
          const parsed = parseChessSseFrame(frame);
          if (parsed) onEvent(parsed);
        }
        boundary = buffer.indexOf('\n\n');
      }
    }

    const trailing = (buffer + decoder.decode()).trim();
    if (trailing) {
      const parsed = parseChessSseFrame(trailing);
      if (parsed) onEvent(parsed);
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    const failure =
      error instanceof ApiRequestError
        ? error
        : new ApiRequestError('Không thể kết nối luồng phản hồi trực tiếp.');
    logFrontendError({
      event: 'api_request_failed',
      area: 'api',
      method: 'POST',
      path,
      status: failure.status,
      code: failure.code,
    });
    throw failure;
  }
}

// Coach RBAC Endpoints (instructor | admin only)
export const getCoachOverview = () => request<CoachOverview>('/chess/coach/overview');

export async function listCoachPuzzles(): Promise<{ puzzles: CoachPuzzleView[] }> {
  const res = await request<{ puzzles: CoachPuzzleView[] } | CoachPuzzleView[]>('/chess/coach/puzzles');
  return Array.isArray(res) ? { puzzles: res } : res;
}

export async function createCoachPuzzle(input: CreateChessPuzzleInput): Promise<CoachPuzzleView> {
  const res = await mutation<CoachPuzzleView | { puzzle: CoachPuzzleView }>(
    '/chess/coach/puzzles',
    'POST',
    input,
  );
  return 'puzzle' in res ? res.puzzle : res;
}

export async function updateCoachPuzzle(
  puzzleId: string,
  input: UpdateChessPuzzleInput,
): Promise<CoachPuzzleView> {
  const res = await mutation<CoachPuzzleView | { puzzle: CoachPuzzleView }>(
    `/chess/coach/puzzles/${encodeURIComponent(puzzleId)}`,
    'PATCH',
    input,
  );
  return 'puzzle' in res ? res.puzzle : res;
}

export const deleteCoachPuzzle = (puzzleId: string) =>
  mutation<void>(`/chess/coach/puzzles/${encodeURIComponent(puzzleId)}`, 'DELETE');

export const getCoachSessionDetail = (sessionId: string) =>
  request<CoachSessionDetail>(`/chess/coach/sessions/${encodeURIComponent(sessionId)}`);

export async function createCoachHitlNote(
  sessionId: string,
  input: CreateHitlNoteInput,
): Promise<HitlNote> {
  const res = await mutation<HitlNote | { note: HitlNote }>(
    `/chess/coach/sessions/${encodeURIComponent(sessionId)}/notes`,
    'POST',
    input,
  );
  return 'note' in res && typeof res.note === 'object' ? res.note : (res as HitlNote);
}

export async function listChessBenchmarks(): Promise<{ runs: ChessBenchmarkReport[] }> {
  const res = await request<{ runs: ChessBenchmarkReport[] } | ChessBenchmarkReport[]>('/chess/coach/benchmarks');
  return Array.isArray(res) ? { runs: res } : res;
}

export const runChessBenchmark = (input: RunBenchmarkInput) =>
  mutation<ChessBenchmarkReport>('/chess/coach/benchmarks/run', 'POST', input);
