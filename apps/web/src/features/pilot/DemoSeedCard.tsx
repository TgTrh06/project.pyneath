import { useState } from 'react';
import type { DemoSeedResult } from '@pyneath/contracts';
import { seedDemoWorkspace } from '../../shared/api/clients/pilot';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ErrorMessage } from '../../shared/components/ui';

export function DemoSeedCard({
  onSeeded,
}: {
  onSeeded?: (result: DemoSeedResult) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleSeed = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const { result } = await seedDemoWorkspace();
      setStatus(
        result.alreadySeeded
          ? `Không gian "${result.projectTitle}" đã sẵn sàng.`
          : `Đã tạo bộ khởi đầu "${result.projectTitle}": ${result.createdTasks} đầu việc, ${result.createdRagDocuments} tài liệu đính kèm, ${result.createdHabits} thói quen và ${result.createdTelemetrySessions} phiên tập trung.`,
      );
      await onSeeded?.(result);
    } catch (err) {
      setError((err as Error).message || 'Không thể khởi tạo dữ liệu làm việc.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="pilot-demo-card" aria-label="Khởi tạo không gian làm việc">
      <CardHeader>
        <CardTitle>Khởi tạo không gian làm việc</CardTitle>
        <CardDescription>
          Thiết lập sẵn 3 dự án khởi đầu, tài liệu ngữ cảnh, 2 thói quen hằng ngày, lịch trình hôm nay và lịch sử phiên tập trung để bạn bắt đầu sử dụng ngay.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {status && (
          <p className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-medium text-foreground" role="status">
            {status}
          </p>
        )}
        <ErrorMessage message={error} />
        <div>
          <Button type="button" disabled={busy} onClick={() => void handleSeed()}>
            {busy ? 'Đang khởi tạo…' : 'Khởi tạo dữ liệu làm việc'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
