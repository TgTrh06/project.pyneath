import { useMemo, useState } from 'react';
import { Chess, type Square as ChessJsSquare } from 'chess.js';
import type { CoachPuzzleView, KgConceptNode, PuzzleDifficulty, UciMove } from '@pyneath/contracts';
import { createCoachPuzzle, deleteCoachPuzzle, updateCoachPuzzle } from '../../shared/api/clients/chess';
import { PixelChessBoard } from '../../shared/components/chess/PixelChessBoard';
import { Badge, Button, Dialog, Input, Label, Textarea } from '../../shared/components/ui';

function validatePuzzleDraft(fen: string, movesText: string): {
  valid: boolean;
  error?: string;
  uciMoves: UciMove[];
  sanMoves: string[];
} {
  const tokens = movesText
    .split(/[\s,]+/)
    .map(t => t.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, error: 'Cần ít nhất 1 nước đi UCI (VD: d1d8).', uciMoves: [], sanMoves: [] };
  }

  try {
    const chess = new Chess(fen.trim());
    const sanMoves: string[] = [];
    for (const uci of tokens) {
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
        return { valid: false, error: `Nước UCI "${uci}" không đúng định dạng.`, uciMoves: [], sanMoves: [] };
      }
      const moved = chess.move({
        from: uci.slice(0, 2) as ChessJsSquare,
        to: uci.slice(2, 4) as ChessJsSquare,
        promotion: (uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
      });
      if (!moved) {
        return { valid: false, error: `Nước "${uci}" không hợp lệ trên thế cờ này.`, uciMoves: [], sanMoves: [] };
      }
      sanMoves.push(moved.san);
    }
    return { valid: true, uciMoves: tokens as UciMove[], sanMoves };
  } catch {
    return { valid: false, error: 'Chuỗi FEN không hợp lệ.', uciMoves: [], sanMoves: [] };
  }
}

export function CoachPuzzleBankTab({
  skills,
  puzzles,
  onPuzzlesChanged,
  onNotice,
}: {
  skills: KgConceptNode[];
  puzzles: CoachPuzzleView[];
  onPuzzlesChanged: () => Promise<void>;
  onNotice: (text: string) => void;
}) {
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string>(puzzles[0]?.id ?? '');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CoachPuzzleView | null>(null);
  const [busyCrud, setBusyCrud] = useState(false);

  const [skillId, setSkillId] = useState(skills[0]?.id ?? 'chess_hanging_piece');
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty>('intermediate');
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [promptVi, setPromptVi] = useState('');
  const [promptEn, setPromptEn] = useState('');
  const [fen, setFen] = useState('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  const [solutionMovesText, setSolutionMovesText] = useState('d1d8');
  const [tacticalMotifNotes, setTacticalMotifNotes] = useState('');

  const selectedPuzzle = useMemo(
    () => puzzles.find(p => p.id === selectedPuzzleId) ?? puzzles[0] ?? null,
    [puzzles, selectedPuzzleId],
  );

  const draftCheck = useMemo(() => validatePuzzleDraft(fen, solutionMovesText), [fen, solutionMovesText]);

  const openCreate = () => {
    setEditing(null);
    setSkillId(skills[0]?.id ?? 'chess_hanging_piece');
    setDifficulty('intermediate');
    setTitleVi('');
    setTitleEn('');
    setPromptVi('');
    setPromptEn('');
    setFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    setSolutionMovesText('d1d8');
    setTacticalMotifNotes('');
    setCreating(true);
  };

  const openEdit = (p: CoachPuzzleView) => {
    setCreating(false);
    setEditing(p);
    setSkillId(p.skillId);
    setDifficulty(p.difficulty);
    setTitleVi(p.titleVi);
    setTitleEn(p.titleEn);
    setPromptVi(p.promptVi);
    setPromptEn(p.promptEn);
    setFen(p.fen);
    setSolutionMovesText(p.solutionMovesUci.join(' '));
    setTacticalMotifNotes(p.tacticalMotifNotes);
  };

  const handleSavePuzzle = async () => {
    if (!titleVi.trim() || !promptVi.trim() || !draftCheck.valid) {
      onNotice(draftCheck.error ?? 'Vui lòng điền đủ tiêu đề, đề bài và nước giải hợp lệ.');
      return;
    }
    setBusyCrud(true);
    try {
      const payload = {
        skillId,
        difficulty,
        titleVi: titleVi.trim(),
        titleEn: titleEn.trim() || titleVi.trim(),
        promptVi: promptVi.trim(),
        promptEn: promptEn.trim() || promptVi.trim(),
        fen: fen.trim(),
        solutionMovesUci: draftCheck.uciMoves,
        tacticalMotifNotes: tacticalMotifNotes.trim(),
      };
      if (editing) {
        await updateCoachPuzzle(editing.id, payload);
        onNotice('Đã cập nhật thế cờ.');
      } else {
        await createCoachPuzzle(payload);
        onNotice('Đã thêm thế cờ mới vào kho.');
      }
      setCreating(false);
      setEditing(null);
      await onPuzzlesChanged();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể lưu thế cờ.');
    } finally {
      setBusyCrud(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyCrud(true);
    try {
      await deleteCoachPuzzle(id);
      onNotice('Đã xóa thế cờ.');
      await onPuzzlesChanged();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể xóa thế cờ.');
    } finally {
      setBusyCrud(false);
    }
  };

  return (
    <div data-testid="coach-puzzle-bank-tab" className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
        {/* Left: Puzzle Bank List */}
        <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-sm font-semibold text-foreground">Kho thế cờ ({puzzles.length})</h2>
              <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                Chế độ Coach hiển thị đầy đủ <code className="font-mono">solutionMovesUci</code> và ghi chú chiến thuật.
              </p>
            </div>
            <Button type="button" size="sm" onClick={openCreate} className="h-8 rounded-[2px] text-xs font-semibold">
              + Thêm thế cờ
            </Button>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Danh sách thế cờ trong kho"
            className="grid max-h-[520px] gap-2 overflow-y-auto pr-1"
          >
            {puzzles.map(p => {
              const active = selectedPuzzle?.id === p.id;
              return (
                <div
                  key={p.id}
                  className={`grid gap-1.5 rounded-[2px] border p-3 text-xs ${
                    active ? 'border-primary bg-primary/[0.06]' : 'border-border/85 bg-background/85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        Ch.{p.chapterNumber} · {p.skillId}
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[10px]">{p.difficulty}</Badge>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedPuzzleId(p.id)}
                        className="h-6 rounded-[2px] px-2 text-[11px]"
                      >
                        Xem bàn
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(p)}
                        className="h-6 rounded-[2px] px-2 text-[11px]"
                      >
                        Sửa
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busyCrud}
                        onClick={() => void handleDelete(p.id)}
                        className="h-6 rounded-[2px] px-2 text-[11px]"
                      >
                        Xóa
                      </Button>
                    </div>
                  </div>
                  <strong className="text-foreground">{p.titleVi}</strong>
                  <p className="m-0 text-muted-foreground">{p.promptVi}</p>
                  <div className="rounded-[2px] bg-primary/10 px-2 py-1 font-mono text-[10.5px] text-primary">
                    Solution: {p.solutionSan.join(' ')} ({p.solutionMovesUci.join(' ')})
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Live PixelChessBoard Preview + 16-Skill KG */}
        <div className="grid min-w-0 content-start gap-4">
          {selectedPuzzle && (
            <div className="grid gap-3 rounded-[2px] border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="m-0 text-sm font-semibold text-foreground">{selectedPuzzle.titleVi}</h3>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {selectedPuzzle.sideToMove === 'w' ? 'White to move' : 'Black to move'}
                </Badge>
              </div>
              <div className="mx-auto w-full max-w-[340px]">
                <PixelChessBoard
                  fen={selectedPuzzle.fen}
                  orientation={selectedPuzzle.sideToMove}
                  interactive={false}
                />
              </div>
              <div className="rounded-[2px] border border-border/80 bg-secondary/45 p-2.5 text-xs">
                <span className="block font-mono text-[10.5px] font-semibold text-primary">
                  Tactical Notes: {selectedPuzzle.solutionSan.join(' → ')}
                </span>
                <p className="m-0 mt-1 text-muted-foreground">{selectedPuzzle.tacticalMotifNotes}</p>
              </div>
            </div>
          )}

          {/* 16-Skill KG Overview */}
          <div className="grid gap-2 rounded-[2px] border border-border bg-card p-4">
            <h3 className="m-0 text-sm font-semibold text-foreground">Đồ thị 16 kỹ năng (4 tầng)</h3>
            <div
              tabIndex={0}
              role="region"
              aria-label="Danh sách 16 kỹ năng cờ vua"
              className="grid max-h-[240px] gap-1.5 overflow-y-auto pr-1 text-xs"
            >
              {skills.map(sk => (
                <div key={sk.id} className="flex items-center justify-between gap-2 rounded-[2px] border border-border/75 bg-background px-2.5 py-1.5">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold text-primary">{sk.code}</span>{' '}
                    <span className="font-medium text-foreground">{sk.titleVi}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    Tier {sk.tier} · Prereqs: {sk.prerequisiteIds.length}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Puzzle Modal */}
      {(creating || editing) && (
        <Dialog
          title={editing ? 'Chỉnh sửa thế cờ' : 'Thêm thế cờ mới'}
          description="Kiểm tra hợp lệ trực tiếp bằng chess.js trước khi lưu vào ngân hàng."
          onClose={() => {
            if (!busyCrud) {
              setCreating(false);
              setEditing(null);
            }
          }}
        >
          <div className="grid max-h-[75dvh] gap-3 overflow-y-auto pr-1 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label htmlFor="coach-skill">Kỹ năng (KG)</Label>
                <select
                  id="coach-skill"
                  value={skillId}
                  onChange={e => setSkillId(e.target.value)}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs"
                >
                  {skills.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.titleVi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="coach-diff">Độ khó</Label>
                <select
                  id="coach-diff"
                  value={difficulty}
                  onChange={e => setDifficulty(e.target.value as PuzzleDifficulty)}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs"
                >
                  <option value="foundational">foundational</option>
                  <option value="intermediate">intermediate</option>
                  <option value="advanced">advanced</option>
                </select>
              </div>
            </div>

            <div className="grid gap-1">
              <Label htmlFor="coach-title-vi">Tiêu đề (VI)</Label>
              <Input id="coach-title-vi" value={titleVi} onChange={e => setTitleVi(e.target.value)} className="h-8 text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="coach-title-en">Tiêu đề (EN)</Label>
              <Input id="coach-title-en" value={titleEn} onChange={e => setTitleEn(e.target.value)} className="h-8 text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="coach-prompt-vi">Mô tả thế cờ (VI)</Label>
              <Textarea id="coach-prompt-vi" rows={2} value={promptVi} onChange={e => setPromptVi(e.target.value)} className="text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="coach-prompt-en">Mô tả thế cờ (EN)</Label>
              <Textarea id="coach-prompt-en" rows={2} value={promptEn} onChange={e => setPromptEn(e.target.value)} className="text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="coach-fen">Chuỗi FEN</Label>
              <Input id="coach-fen" value={fen} onChange={e => setFen(e.target.value)} className="h-8 font-mono text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="coach-uci">Chuỗi nước giải UCI (cách nhau bởi dấu cách)</Label>
              <Input
                id="coach-uci"
                value={solutionMovesText}
                onChange={e => setSolutionMovesText(e.target.value)}
                placeholder="VD: d1d8"
                className="h-8 font-mono text-xs"
              />
              {draftCheck.valid ? (
                <span className="font-mono text-[10.5px] text-primary">
                  Hợp lệ (chess.js): {draftCheck.sanMoves.join(' ')}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-destructive">{draftCheck.error}</span>
              )}
            </div>

            {draftCheck.valid && (
              <div className="mx-auto w-full max-w-[220px]">
                <PixelChessBoard fen={fen} interactive={false} compact={true} showFlipButton={false} />
              </div>
            )}

            <div className="grid gap-1">
              <Label htmlFor="coach-notes">Ghi chú chiến thuật (ẩn với học viên)</Label>
              <Textarea id="coach-notes" rows={2} value={tacticalMotifNotes} onChange={e => setTacticalMotifNotes(e.target.value)} className="text-xs" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyCrud}
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                Hủy
              </Button>
              <Button type="button" size="sm" disabled={busyCrud || !draftCheck.valid} onClick={() => void handleSavePuzzle()}>
                {busyCrud ? 'Đang lưu…' : 'Lưu thế cờ'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
