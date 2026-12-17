import { Logger } from '@nestjs/common';
import { chatSuggestedActionSchema, type ChatSuggestedAction } from '@pyneath/contracts';
import type { ApiConfig } from '../../../platform/config/api-config';
import { redactPiiText } from '../../../shared/privacy/pii-redactor';
import type { ChatLlmPort, ChatSynthesisInput, ChatSynthesisOutput } from '../application/rag.ports';

const ACTION_TAG_START = '<marten_actions>';
const ACTION_TAG_END = '</marten_actions>';

const SYSTEM_PROMPT = `Bạn là Marten — trợ lý AI thông minh, gần gũi và linh hoạt đồng hành cùng người dùng trong Pyneath.
Nguyên tắc giao tiếp:
1. Trả lời bằng tiếng Việt tự nhiên (xưng "mình – bạn"), hoặc ngôn ngữ người dùng sử dụng. Giọng ấm áp, thông minh, rõ ràng và tôn trọng ngữ cảnh.
2. Bạn trò chuyện tự do như ChatGPT hay Gemini về mọi chủ đề: hỏi đáp kiến thức, viết lách, giải thích khái niệm, code, brainstorm ý tưởng, học tập, công việc hay giải tỏa áp lực — tuyệt đối KHÔNG ép câu trả lời vào khuôn mẫu 3 mục cố định hay bảng biểu khi không cần thiết.
3. Mỗi lượt có kèm ngữ cảnh Workspace hiện tại (lịch hôm nay, đầu việc, thói quen, ghi chú) và tài liệu liên quan. CHỈ dùng dữ liệu này khi câu hỏi thực sự liên quan tới công việc/lịch trình/tài liệu của bạn; khi bạn đang trò chuyện ngoài lề hay hỏi kiến thức chung, hãy bỏ qua hoàn toàn ngữ cảnh đó để trả lời tự nhiên. Không tự bịa thông tin không có trong ngữ cảnh.
4. Định dạng Markdown sạch, độ dài linh hoạt theo câu hỏi (ngắn gọn khi hỏi nhanh; mạch lạc sâu sắc khi phân tích/hướng dẫn).
5. Chỉ khi người dùng muốn thao tác trong Workspace (thêm đầu việc vào dự án, tạo thói quen, thêm lịch ngày, mở phiên tập trung, hoặc đề nghị xếp lại lịch), hãy đặt ĐÚNG 1 thẻ ở dòng cuối cùng:
<marten_actions>[{"kind":"create_task|create_habit|add_to_planner|start_focus|open_plan","title":"...","durationMinutes":25,"reminderTime":"07:30","prompt":"..."}]</marten_actions>
Nếu là trò chuyện thông thường không cần lưu gì vào Workspace, tuyệt đối KHÔNG thêm thẻ <marten_actions>.`;

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseValidatedActions(rawActions: unknown): ChatSuggestedAction[] {
  if (!Array.isArray(rawActions)) return [];
  const valid: ChatSuggestedAction[] = [];
  for (const item of rawActions.slice(0, 4)) {
    const parsed = chatSuggestedActionSchema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return valid;
}

export function extractActionTagOutput(rawText: string): ChatSynthesisOutput {
  const trimmed = rawText.trim();
  // Support legacy JSON response if provider unexpectedly returns JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('```json')) {
    try {
      const parsed = JSON.parse(stripJsonCodeFence(trimmed)) as {
        content?: string;
        suggestedActions?: unknown;
      };
      if (typeof parsed.content === 'string' && parsed.content.trim()) {
        return {
          content: parsed.content.trim(),
          suggestedActions: parseValidatedActions(parsed.suggestedActions),
        };
      }
    } catch {
      // Fall through to plain text / action tag extraction
    }
  }

  const startIdx = trimmed.indexOf(ACTION_TAG_START);
  if (startIdx === -1) {
    return { content: trimmed, suggestedActions: [] };
  }

  const endIdx = trimmed.indexOf(ACTION_TAG_END, startIdx + ACTION_TAG_START.length);
  const visible = trimmed.slice(0, startIdx).trim();
  if (endIdx === -1) {
    return { content: visible || trimmed, suggestedActions: [] };
  }

  const jsonBody = trimmed.slice(startIdx + ACTION_TAG_START.length, endIdx).trim();
  let actions: ChatSuggestedAction[] = [];
  try {
    actions = parseValidatedActions(JSON.parse(jsonBody));
  } catch {
    actions = [];
  }
  return { content: visible, suggestedActions: actions };
}

function partialTagHoldbackLength(text: string): number {
  const maxCheck = Math.min(text.length, ACTION_TAG_START.length - 1);
  for (let len = maxCheck; len >= 1; len--) {
    const tail = text.slice(-len);
    if (ACTION_TAG_START.startsWith(tail)) {
      return len;
    }
  }
  return 0;
}

export class EnvChatLlmProvider implements ChatLlmPort {
  private readonly logger = new Logger(EnvChatLlmProvider.name);
  constructor(private readonly config?: Partial<ApiConfig>) {}

  private resolveTarget(): { provider: 'beeknoee' | 'openrouter' | 'openai'; apiKey: string; endpoint: string; model: string } | null {
    const read = <K extends keyof ApiConfig>(key: K): ApiConfig[K] | undefined =>
      this.config ? this.config[key] : (process.env[key] as ApiConfig[K] | undefined);

    const beeknoeeKey = String(read('BEEKNOEE_API_KEY') ?? '').trim();
    if (beeknoeeKey) {
      const baseUrl = String(read('BEEKNOEE_BASE_URL') ?? 'https://platform.beeknoee.com/v1').trim().replace(/\/+$/, '');
      const model = String(read('BEEKNOEE_MODEL') ?? 'bee/gpt-6-luna').trim() || 'bee/gpt-6-luna';
      return { provider: 'beeknoee', apiKey: beeknoeeKey, endpoint: `${baseUrl}/chat/completions`, model };
    }

    const openRouterKey = String(read('OPENROUTER_API_KEY') ?? '').trim();
    if (openRouterKey) {
      const model = String(read('OPENROUTER_MODEL') ?? 'openai/gpt-4o-mini').trim() || 'openai/gpt-4o-mini';
      return { provider: 'openrouter', apiKey: openRouterKey, endpoint: 'https://openrouter.ai/api/v1/chat/completions', model };
    }

    const openAiKey = String(read('OPENAI_API_KEY') ?? '').trim();
    if (openAiKey) {
      const model = String(read('OPENAI_MODEL') ?? 'gpt-4o-mini').trim() || 'gpt-4o-mini';
      return { provider: 'openai', apiKey: openAiKey, endpoint: 'https://api.openai.com/v1/chat/completions', model };
    }

    return null;
  }

  private buildMessages(input: ChatSynthesisInput) {
    const cleanPrompt = redactPiiText(input.userMessage).sanitized;
    const cleanDigest = input.workspaceDigest ? redactPiiText(input.workspaceDigest).sanitized : '';
    const contextParts: string[] = [];

    if (cleanDigest) {
      contextParts.push(`[Ngữ cảnh Workspace hiện tại (chỉ dùng khi câu hỏi liên quan công việc/lịch/thói quen)]:\n${cleanDigest}`);
    }
    if (input.citations.length > 0) {
      const docsText = input.citations
        .map((c, idx) => `[${idx + 1}] (${c.sourceType}) ${redactPiiText(c.title).sanitized}:\n${redactPiiText(c.excerpt).sanitized}`)
        .join('\n\n');
      contextParts.push(`[Đoạn tài liệu liên quan đã tìm thấy]:\n${docsText}`);
    }

    const userContent =
      contextParts.length > 0 ? `${cleanPrompt}\n\n---\n${contextParts.join('\n\n')}` : cleanPrompt;

    return [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      ...input.history.slice(-14).map(m => ({
        role: m.role,
        content: redactPiiText(m.content).sanitized,
      })),
      { role: 'user' as const, content: userContent },
    ];
  }

  async synthesize(input: ChatSynthesisInput): Promise<ChatSynthesisOutput> {
    const target = this.resolveTarget();
    if (!target) {
      return deterministicFallback(input);
    }

    try {
      const response = await fetch(target.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${target.apiKey}`,
          'User-Agent': 'Pyneath/0.1',
        },
        body: JSON.stringify({
          model: target.model,
          ...(target.provider !== 'beeknoee' ? { temperature: 0.55 } : {}),
          messages: this.buildMessages(input),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        this.logger.warn(`Chat LLM (${target.provider}) returned HTTP ${response.status}`);
        return deterministicFallback(input);
      }
      const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const raw = data.choices?.[0]?.message?.content;
      if (!raw || !raw.trim()) return deterministicFallback(input);
      const parsed = extractActionTagOutput(raw);
      return parsed.content ? parsed : deterministicFallback(input);
    } catch {
      this.logger.warn(`Chat LLM (${target.provider}) request failed`);
      return deterministicFallback(input);
    }
  }

  async synthesizeStream(
    input: ChatSynthesisInput,
    onDelta: (chunk: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<ChatSynthesisOutput> {
    const target = this.resolveTarget();
    if (!target) {
      const fb = deterministicFallback(input);
      const chunks = fb.content.match(/.{1,18}(?:\s+|$)|.{1,18}/g) ?? [fb.content];
      for (const piece of chunks) {
        if (signal?.aborted) break;
        await onDelta(piece);
      }
      return fb;
    }

    try {
      const timeoutSignal = AbortSignal.timeout(45_000);
      const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const response = await fetch(target.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${target.apiKey}`,
          'User-Agent': 'Pyneath/0.1',
        },
        body: JSON.stringify({
          model: target.model,
          ...(target.provider !== 'beeknoee' ? { temperature: 0.55 } : {}),
          stream: true,
          messages: this.buildMessages(input),
        }),
        signal: combinedSignal,
      });

      if (!response.ok || !response.body) {
        this.logger.warn(`Chat LLM stream (${target.provider}) HTTP ${response.status}; retrying non-stream`);
        const fb = await this.synthesize(input);
        await onDelta(fb.content);
        return fb;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/event-stream')) {
        const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const raw = data.choices?.[0]?.message?.content ?? '';
        const parsed = raw.trim() ? extractActionTagOutput(raw) : deterministicFallback(input);
        await onDelta(parsed.content);
        return parsed;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let fullRaw = '';
      let emittedLength = 0;

      const flushVisible = async () => {
        const tagIdx = fullRaw.indexOf(ACTION_TAG_START);
        const safeText =
          tagIdx !== -1
            ? fullRaw.slice(0, tagIdx)
            : fullRaw.slice(0, fullRaw.length - partialTagHoldbackLength(fullRaw));
        if (safeText.length > emittedLength) {
          const nextSlice = safeText.slice(emittedLength);
          emittedLength = safeText.length;
          await onDelta(nextSlice);
        }
      };

      const handleLine = async (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const data = line.slice(5).trimStart();
        if (!data || data === '[DONE]') return;
        try {
          const chunk = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = chunk.choices?.[0]?.delta?.content;
          if (typeof piece === 'string' && piece.length > 0) {
            fullRaw += piece;
            await flushVisible();
          }
        } catch {
          // Ignore malformed keepalive SSE chunk
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let nl = sseBuffer.indexOf('\n');
          while (nl !== -1) {
            const line = sseBuffer.slice(0, nl);
            sseBuffer = sseBuffer.slice(nl + 1);
            await handleLine(line);
            nl = sseBuffer.indexOf('\n');
          }
        }
        if (sseBuffer.trim()) {
          await handleLine(sseBuffer);
        }
      } finally {
        reader.releaseLock();
      }

      if (!fullRaw.trim()) {
        const fb = await this.synthesize(input);
        await onDelta(fb.content);
        return fb;
      }

      const parsed = extractActionTagOutput(fullRaw);
      if (parsed.content.length > emittedLength) {
        await onDelta(parsed.content.slice(emittedLength));
      }
      return parsed;
    } catch {
      if (signal?.aborted) {
        return { content: '', suggestedActions: [] };
      }
      const fb = deterministicFallback(input);
      await onDelta(fb.content);
      return fb;
    }
  }
}

function deterministicFallback(input: ChatSynthesisInput): ChatSynthesisOutput {
  const prompt = input.userMessage.trim();
  const lower = prompt.toLowerCase();

  // Casual greeting / check-in
  if (/^(chào|xin chào|hi\b|hello|hey\b|marten ơi)/i.test(lower) && prompt.length <= 60) {
    return {
      content:
        'Chào bạn! Mình là Marten đây. Bạn muốn trò chuyện tự do, gỡ vướng một ý tưởng hay nhờ mình xem qua lịch và công việc hôm nay?',
      suggestedActions: [],
    };
  }

  // Asking about today's schedule / tasks / workload
  if (/(hôm nay|bận không|việc gì|lịch hôm nay|ưu tiên gì|còn việc)/i.test(lower)) {
    const digestBlock = input.workspaceDigest?.trim();
    if (digestBlock) {
      return {
        content: `Mình vừa xem nhanh tình hình hiện tại của bạn:\n\n${digestBlock}\n\nNếu muốn, bạn bấm nút bên dưới để mình sắp xếp lại cho gọn nhẹ hơn nhé.`,
        suggestedActions: [
          {
            kind: 'open_plan',
            title: 'Nhờ Marten sắp xếp lại lịch hôm nay',
            prompt: 'Sắp xếp gọn các đầu việc còn mở hôm nay vào giờ tỉnh táo nhất mà vẫn giữ thói quen cố định.',
          },
        ],
      };
    }
    return {
      content:
        'Hiện tại lịch và sổ dự án của bạn vẫn đang khá thoáng. Bạn có thể nhắn mình thêm một đầu việc cần làm, hoặc cứ nói điều bạn đang vướng để mình cùng gỡ nhé.',
      suggestedActions: [{ kind: 'start_focus', title: 'Bắt đầu 1 phiên tập trung nhanh 25p', durationMinutes: 25 }],
    };
  }

  // Habit creation intent
  if (/(tạo thói quen|thêm thói quen|duy trì.*mỗi ngày|habit)/i.test(lower)) {
    const shortTitle = prompt.replace(/^(tạo|thêm)\s+thói quen\s*/i, '').trim().slice(0, 60) || 'Duy trì thói quen mới';
    return {
      content: `Ý tưởng rất tốt! Mình đã chuẩn bị sẵn thẻ tạo thói quen **"${shortTitle}"** để bạn lưu 1 chạm vào mục Thói quen và bảo vệ khung giờ mỗi ngày.`,
      suggestedActions: [
        { kind: 'create_habit', title: shortTitle, reminderTime: '07:30' },
      ],
    };
  }

  // Task creation intent
  if (/(tạo việc|thêm việc|lưu việc|ghi nhận việc|nhắc mình làm)/i.test(lower)) {
    const shortTitle = prompt.replace(/^(tạo|thêm|lưu)\s+(?:đầu\s+)?việc\s*/i, '').trim().slice(0, 70) || prompt.slice(0, 70);
    return {
      content: `Mình đã soạn sẵn đầu việc **"${shortTitle}"** (~25p). Bạn bấm xác nhận bên dưới để đưa vào Sổ dự án hoặc Lịch ngày nhé.`,
      suggestedActions: [
        { kind: 'create_task', title: shortTitle, durationMinutes: 25 },
        { kind: 'add_to_planner', title: shortTitle, durationMinutes: 25 },
      ],
    };
  }

  // Document Q&A or general conversation fallback
  const topCitations = input.citations.slice(0, 2);
  if (topCitations.length > 0) {
    const refs = topCitations.map(c => `- **${c.title}**: ${c.excerpt.slice(0, 160)}…`).join('\n');
    return {
      content: `Về câu hỏi *"${prompt.slice(0, 80)}"*, mình tìm thấy vài ý liên quan trong tài liệu của bạn:\n\n${refs}\n\nBạn muốn mình đào sâu thêm phần nào hay tách thành bước làm thử ngay không?`,
      suggestedActions: [
        { kind: 'start_focus', title: `Xử lý: ${prompt.slice(0, 50)}`, durationMinutes: 25 },
      ],
    };
  }

  return {
    content: `Mình đã nghe rõ điều bạn chia sẻ về **"${prompt.slice(0, 90)}"**.\n\nNếu bạn đang tìm câu trả lời chi tiết hơn hay muốn trò chuyện sâu hơn, bạn cứ hỏi tiếp hoặc nói rõ góc bạn quan tâm — còn nếu muốn biến nó thành một bước hành động cụ thể, bạn có thể bấm nút tập trung nhanh ngay bên dưới nhé.`,
    suggestedActions: [],
  };
}
