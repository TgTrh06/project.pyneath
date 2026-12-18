import type { WerewolfActionType, WerewolfRoomView } from '@pyneath/contracts';
import { RoundTableStage } from './RoundTableStage';
import type { ActiveSkillVfx } from './TableVfxOverlay';

export function VillageTableStage({
  view,
  selectedTargetId,
  onSelectTarget,
  busy,
  aiThinking = false,
  recentVfx = null,
  phaseBannerKey = null,
  onSubmitAction,
  onCopyCode,
}: {
  view: WerewolfRoomView;
  selectedTargetId: string | null;
  onSelectTarget: (seatId: string | null) => void;
  busy: boolean;
  aiThinking?: boolean;
  recentVfx?: ActiveSkillVfx | null;
  phaseBannerKey?: string | null;
  onSubmitAction: (actionType: WerewolfActionType, targetSeatId: string | null, reason?: string) => void;
  onCopyCode?: () => void;
}) {
  return (
    <RoundTableStage
      view={view}
      mode="active"
      selectedTargetId={selectedTargetId}
      onSelectTarget={onSelectTarget}
      busy={busy}
      aiThinking={aiThinking}
      recentVfx={recentVfx}
      phaseBannerKey={phaseBannerKey}
      onSubmitAction={onSubmitAction}
      onCopyCode={onCopyCode}
    />
  );
}
