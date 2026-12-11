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
          ? `Kịch bản mẫu "${result.projectTitle}" đã sẵn sàng trong workspace.`
          : `Đã nạp "${result.projectTitle}": ${result.createdTasks} việc DAG, ${result.createdRagDocuments} tài liệu RAG, ${result.createdHabits} thói quen cứng và ${result.createdTelemetrySessions} phiên Pomodoro mẫu.`,
      );
      await onSeeded?.(result);
    } catch (err) {
      setError((err as Error).message || 'Không thể nạp kịch bản mẫu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pilot-demo-card" aria-label="Kịch bản mẫu Khóa luận">
      <div className="pilot-demo-card__copy">
        <h3>Kịch bản mẫu Khóa luận (1 chạm)</h3>
        <p>
          Khởi tạo sẵn Dự án đồ thị DAG 5 đầu việc, đặc tả RAG tiếng Việt, 2 khung giờ thói quen cứng và 12 phiên
          Pomodoro 7 ngày để kiểm chứng Empirical Bayes &amp; CP-SAT ngay lập tức.
        </p>
        {status && (
          <p className="notice" role="status">
            {status}
          </p>
        )}
        <ErrorMessage message={error} />
      </div>
      <button type="button" className="primary" disabled={busy} onClick={() => void handleSeed()}>
        {busy ? 'Đang nạp dữ liệu…' : 'Nạp dữ liệu mẫu Khóa luận'}
      </button>
    </section>
  );
}
