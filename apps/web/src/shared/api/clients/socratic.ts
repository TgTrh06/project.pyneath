import {
  socraticStreamEventSchema,
  type BenchmarkReport,
  type CreateHitlNoteInput,
  type CreateProblemInput,
  type CreateSessionInput,
  type HitlNote,
  type InstructorOverview,
  type InstructorProblemView,
  type InstructorSessionDetail,
  type KgGraph,
  type RunBenchmarkInput,
  type SocraticSessionView,
  type SocraticStreamEvent,
  type SocraticTurn,
  type StartDetourInput,
  type StudentMemorySummary,
  type StudentProblemView,
  type SubmitTurnInput,
  type UpdateProblemInput,
} from '@pyneath/contracts';
import { expireSession, getCsrfToken } from '../../auth/auth';
import { logFrontendError } from '../../logging/logger';
import { apiUrl } from '../config';
import { ApiRequestError, mutation, request } from '../transport';

function unwrapSession(payload: SocraticSessionView | { session: SocraticSessionView }): SocraticSessionView {
  return 'session' in payload ? payload.session : payload;
}

export const getSocraticKg = () => request<KgGraph>('/socratic/kg');

export async function listSocraticProblems(): Promise<{ problems: StudentProblemView[] }> {
  const res = await request<{ problems: StudentProblemView[] } | StudentProblemView[]>('/socratic/problems');
  return Array.isArray(res) ? { problems: res } : res;
}

export async function listSocraticSessions(): Promise<{ sessions: SocraticSessionView[] }> {
  const res = await request<{ sessions: SocraticSessionView[] } | SocraticSessionView[]>('/socratic/sessions');
  return Array.isArray(res) ? { sessions: res } : res;
}

export async function createSocraticSession(
  input: CreateSessionInput,
  idempotencyKey?: string,
): Promise<SocraticSessionView> {
  const res = await mutation<SocraticSessionView | { session: SocraticSessionView }>(
    '/socratic/sessions',
    'POST',
    input,
    idempotencyKey,
  );
  return unwrapSession(res);
}

export async function getSocraticSession(sessionId: string): Promise<SocraticSessionView> {
  const res = await request<SocraticSessionView | { session: SocraticSessionView }>(
    `/socratic/sessions/${encodeURIComponent(sessionId)}`,
  );
  return unwrapSession(res);
}

export async function submitSocraticTurn(
  sessionId: string,
  input: SubmitTurnInput,
  idempotencyKey?: string,
): Promise<{ turn?: SocraticTurn; session: SocraticSessionView }> {
  const res = await mutation<
    { turn?: SocraticTurn; session: SocraticSessionView } | SocraticSessionView
  >(
    `/socratic/sessions/${encodeURIComponent(sessionId)}/turns`,
    'POST',
    input,
    idempotencyKey,
  );
  return 'problem' in res ? { session: res } : res;
}

export async function startSocraticDetour(
  sessionId: string,
  input: StartDetourInput,
): Promise<SocraticSessionView> {
  const res = await mutation<SocraticSessionView | { session: SocraticSessionView }>(
    `/socratic/sessions/${encodeURIComponent(sessionId)}/detour`,
    'POST',
    input,
  );
  return unwrapSession(res);
}

export const getStudentMemorySummary = () => request<StudentMemorySummary>('/socratic/memory');

export function parseSocraticSseFrame(rawFrame: string): SocraticStreamEvent | null {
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

  const validated = socraticStreamEventSchema.safeParse(candidate);
  return validated.success ? validated.data : null;
}

export async function streamSocraticTurn(
  sessionId: string,
  input: SubmitTurnInput,
  onEvent: (event: SocraticStreamEvent) => void,
  options?: { signal?: AbortSignal },
): Promise<void> {
  const path = `/socratic/sessions/${encodeURIComponent(sessionId)}/turns/stream`;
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
        400: 'Kiểm tra lại nội dung câu trả lời bạn vừa gửi.',
        403: 'Bạn chưa có quyền thực hiện thao tác trong phiên học này.',
        404: 'Không tìm thấy phiên học Socratic.',
        429: 'Bạn gửi phản hồi hơi nhanh. Vui lòng đợi vài giây.',
      };
      throw new ApiRequestError(
        messages[response.status] ?? 'Chưa thể xử lý lượt suy luận Socratic. Vui lòng thử lại.',
        response.status,
        errCode,
      );
    }

    if (!response.body) {
      throw new ApiRequestError('Trình duyệt không hỗ trợ luồng SSE trực tiếp.');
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
          const parsed = parseSocraticSseFrame(frame);
          if (parsed) onEvent(parsed);
        }
        boundary = buffer.indexOf('\n\n');
      }
    }

    const trailing = (buffer + decoder.decode()).trim();
    if (trailing) {
      const parsed = parseSocraticSseFrame(trailing);
      if (parsed) onEvent(parsed);
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    const failure = error instanceof ApiRequestError ? error : new ApiRequestError('Không thể kết nối luồng Socratic.');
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

// Instructor Endpoints
export const getInstructorOverview = () => request<InstructorOverview>('/socratic/instructor/overview');

export async function listInstructorProblems(): Promise<{ problems: InstructorProblemView[] }> {
  const res = await request<{ problems: InstructorProblemView[] } | InstructorProblemView[]>(
    '/socratic/instructor/problems',
  );
  return Array.isArray(res) ? { problems: res } : res;
}

export async function createInstructorProblem(input: CreateProblemInput): Promise<InstructorProblemView> {
  const res = await mutation<InstructorProblemView | { problem: InstructorProblemView }>(
    '/socratic/instructor/problems',
    'POST',
    input,
  );
  return 'problem' in res ? res.problem : res;
}

export async function updateInstructorProblem(
  problemId: string,
  input: UpdateProblemInput,
): Promise<InstructorProblemView> {
  const res = await mutation<InstructorProblemView | { problem: InstructorProblemView }>(
    `/socratic/instructor/problems/${encodeURIComponent(problemId)}`,
    'PATCH',
    input,
  );
  return 'problem' in res ? res.problem : res;
}

export const deleteInstructorProblem = (problemId: string) =>
  mutation<void>(`/socratic/instructor/problems/${encodeURIComponent(problemId)}`, 'DELETE');

export const getInstructorSessionDetail = (sessionId: string) =>
  request<InstructorSessionDetail>(`/socratic/instructor/sessions/${encodeURIComponent(sessionId)}`);

export async function createInstructorHitlNote(
  sessionId: string,
  input: CreateHitlNoteInput,
): Promise<HitlNote> {
  const res = await mutation<HitlNote | { note: HitlNote }>(
    `/socratic/instructor/sessions/${encodeURIComponent(sessionId)}/notes`,
    'POST',
    input,
  );
  return 'note' in res && typeof res.note === 'object' ? res.note : (res as HitlNote);
}

// Benchmarks Endpoints
export async function listBenchmarkRuns(): Promise<{ runs: BenchmarkReport[] }> {
  const res = await request<{ runs: BenchmarkReport[] } | BenchmarkReport[]>('/socratic/benchmarks');
  return Array.isArray(res) ? { runs: res } : res;
}

export const runSocraticBenchmark = (input: RunBenchmarkInput) =>
  mutation<BenchmarkReport>('/socratic/benchmarks/run', 'POST', input);
