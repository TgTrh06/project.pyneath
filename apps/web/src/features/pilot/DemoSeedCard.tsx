import { useState } from 'react';
import type { DemoSeedResult } from '@pyneath/contracts';
import { seedDemoWorkspace } from '../../shared/api/clients/pilot';
import { ErrorMessage } from '../../shared/components/ui';
import './pilot.css';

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
    <section className="pilot-demo-card" aria-label="Khởi tạo không gian làm việc">
      <div className="pilot-demo-card__copy">
        <h3>Khởi tạo không gian làm việc</h3>
        <p>
          Thiết lập sẵn 3 dự án khởi đầu, tài liệu ngữ cảnh, 2 thói quen hằng ngày, lịch trình hôm nay và lịch sử phiên tập trung để bạn bắt đầu sử dụng ngay.
        </p>
        {status && (
          <p className="notice" role="status">
            {status}
          </p>
        )}
        <ErrorMessage message={error} />
      </div>
      <button type="button" className="primary" disabled={busy} onClick={() => void handleSeed()}>
        {busy ? 'Đang khởi tạo…' : 'Khởi tạo dữ liệu làm việc'}
      </button>
    </section>
  );
}
