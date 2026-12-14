import { useId } from 'react';
import type { AssistanceInteraction, StuckMode } from '@pyneath/contracts';
import { SelectMenu } from '../../shared/components/SelectMenu';
import { Button, Label, Textarea } from '../../shared/components/ui';
import { assistanceDisclosure, assistanceFeedbackReasons, assistanceLabels } from './assistanceState';
import { useAssistance, type AssistanceOptions } from './useAssistance';

export function AssistanceCoach(props: AssistanceOptions) {
  const { capability, value, disabled = false, breakDisabled = false, onTakeBreak, onValueChange } = props;
  const {
    available,
    config,
    toolsConfig,
    mode,
    setMode,
    visibleResult,
    draft,
    pending,
    error,
    feedbackReason,
    setFeedbackReason,
    trigger,
    proposalInput,
    ask,
    dismiss,
    choose,
    takeBreak,
    editDraft,
  } = useAssistance(props);
  const stuckInputId = useId();
  const proposalId = useId();

  if (!available || !config) return null;

  return (
    <section
      className="my-5 grid gap-3 border-t border-border pt-5"
      aria-label={assistanceLabels[capability]}
    >
      <div className="rounded-xl border border-border bg-secondary/70 p-3.5 text-sm">
        <strong className="mb-1 block font-semibold text-foreground">Gợi ý khi cần</strong>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          {assistanceDisclosure(config.processing, toolsConfig?.provider)}
        </p>
      </div>

      {capability === 'stuck_recovery' && onValueChange && (
        <div className="grid gap-1.5">
          <Label htmlFor={stuckInputId}>Việc đang vướng</Label>
          <Textarea
            id={stuckInputId}
            value={value}
            maxLength={280}
            onChange={event => onValueChange(event.target.value)}
            placeholder="Mô tả bước bạn đang muốn tiếp tục"
          />
        </div>
      )}

      {capability === 'stuck_recovery' && (
        <SelectMenu
          label="Điều gì đang làm bạn mắc kẹt?"
          value={mode}
          onChange={val => setMode(val as StuckMode)}
          disabled={disabled}
          options={[
            { value: 'too_large', label: 'Việc đang quá lớn' },
            { value: 'unclear_next_step', label: 'Chưa rõ bước tiếp theo' },
            { value: 'distracted', label: 'Khó giữ tập trung' },
            { value: 'low_energy', label: 'Đang ít năng lượng' },
          ]}
        />
      )}

      <div className="grid justify-items-start gap-2">
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          AI sẽ dùng nội dung bạn nhập, phiên tập trung hiện tại và điểm tiếp tục của bạn để tạo gợi ý.
        </p>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          Hãy nêu tên việc hoặc màn hình đang làm và điều bạn muốn làm tiếp; một câu ngắn là đủ.
        </p>
        <Button
          ref={trigger}
          variant="link"
          size="sm"
          className="px-0"
          disabled={disabled || pending || !value.trim()}
          onClick={() => void ask()}
        >
          {pending ? 'Đang tạo gợi ý…' : visibleResult?.status === 'suggestion' ? 'Yêu cầu gợi ý khác' : assistanceLabels[capability]}
        </Button>
        {pending && (
          <p role="status" className="m-0 text-xs text-muted-foreground">
            Đang tạo bản nháp. Bạn vẫn có thể tự viết tiếp.
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 text-xs font-medium text-destructive">
            {error}
          </p>
        )}
        {visibleResult?.status !== 'suggestion' && visibleResult?.output.message && (
          <p role="status" className="m-0 text-xs text-muted-foreground">
            {visibleResult.status === 'boundary'
              ? visibleResult.output.message
              : visibleResult.reason === 'quota'
                ? 'Hôm nay đã hết lượt gợi ý. Nội dung bạn nhập vẫn ở đây; hãy tự viết tiếp.'
                : visibleResult.reason === 'context_unavailable'
                  ? 'Chưa đọc được ngữ cảnh nên AI chưa tạo gợi ý. Hãy thử lại; nội dung bạn nhập vẫn ở đây.'
                  : visibleResult.reason === 'invalid_output'
                    ? 'Gợi ý vừa tạo chưa dùng được. Nội dung bạn nhập vẫn ở đây; hãy tự viết tiếp hoặc yêu cầu gợi ý mới.'
                    : visibleResult.reason === 'timeout'
                      ? 'Dịch vụ AI phản hồi quá lâu. Nội dung bạn nhập vẫn ở đây; hãy tự viết tiếp hoặc thử lại.'
                      : visibleResult.reason === 'unavailable'
                        ? 'Dịch vụ AI đang không khả dụng. Nội dung bạn nhập vẫn ở đây; hãy tự viết tiếp hoặc thử lại sau.'
                        : 'Chưa đủ thông tin để gợi ý một bước cụ thể. Hãy thêm một câu về việc đang làm hoặc tiếp tục viết thủ công; nội dung bạn nhập vẫn ở đây.'}
          </p>
        )}
      </div>

      {visibleResult?.status === 'suggestion' && (
        <div
          className="grid gap-3 rounded-xl border border-input bg-secondary/80 p-4"
          aria-live="polite"
        >
          {visibleResult.output.recoveryAction === 'take_break' ? (
            <>
              <p className="m-0 text-sm">Bạn có thể nghỉ ngắn 2 phút. Đồng hồ Focus vẫn chạy.</p>
              <div>
                <Button variant="secondary" disabled={disabled || breakDisabled || !onTakeBreak} onClick={takeBreak}>
                  Nghỉ 2 phút
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor={proposalId}>Bản nháp gợi ý</Label>
                <Textarea
                  id={proposalId}
                  ref={proposalInput}
                  value={draft}
                  maxLength={capability === 'open_seed_draft' ? 500 : 280}
                  onChange={event => editDraft(event.target.value)}
                />
              </div>
              {visibleResult.output.estimatedMinutes && (
                <p className="m-0 text-xs text-muted-foreground">
                  Bước gợi ý: khoảng {visibleResult.output.estimatedMinutes} phút. Thời lượng Focus bạn đã chọn không thay đổi.
                </p>
              )}
              <div>
                <Button variant="secondary" disabled={disabled || !draft.trim()} onClick={choose}>
                  Dùng bản nháp
                </Button>
              </div>
            </>
          )}
          <SelectMenu
            label="Lý do bỏ gợi ý (không bắt buộc)"
            value={feedbackReason ?? ''}
            onChange={val => setFeedbackReason(val ? (val as AssistanceInteraction['reason']) : undefined)}
            options={[{ value: '', label: 'Không chọn' }, ...assistanceFeedbackReasons]}
          />
          <div>
            <Button variant="link" size="sm" className="px-0" onClick={dismiss}>
              Bỏ gợi ý
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
