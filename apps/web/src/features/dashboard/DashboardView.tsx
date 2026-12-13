import { startTransition, useEffect, useState } from 'react';
import type { PomodoroTelemetry } from '@pyneath/contracts';
import { listTelemetry } from '../../shared/api/clients/projects';
import { CalibrationCharts } from './CalibrationCharts';
import { StudyDashboard } from './StudyDashboard';
import './dashboard.css';

type DashboardTab = 'insights' | 'history';

export function DashboardView({
  onContinue,
  onSession,
}: {
  onContinue: () => void;
  onSession: (id: string) => void;
}) {
  const [tab, setTab] = useState<DashboardTab>('insights');
  const [telemetry, setTelemetry] = useState<PomodoroTelemetry[]>([]);

  useEffect(() => {
    let active = true;
    void listTelemetry(200)
      .then(res => {
        if (active && Array.isArray(res.telemetry)) setTelemetry(res.telemetry);
      })
      .catch(() => {
        // Cold-start empty curve fallback
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="dashboard-page" aria-labelledby="dashboard-heading">
      <header className="dashboard-header-row">
        <div className="workspace-compact-title">
          <h1 id="dashboard-heading">Nhìn lại</h1>
          <span className="compact-metric-pill">{telemetry.length} phiên</span>
        </div>

        <div className="dashboard-header-controls">
          <div className="dashboard-mode-tabs" role="tablist" aria-label="Góc nhìn tổng kết">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'insights'}
              onClick={() => startTransition(() => setTab('insights'))}
            >
              Nhịp tập trung &amp; Ước lượng
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'history'}
              onClick={() => startTransition(() => setTab('history'))}
            >
              Nhật ký phiên
            </button>
          </div>
          <button type="button" className="primary" onClick={onContinue}>
            Về Hôm nay
          </button>
        </div>
      </header>

      {tab === 'insights' ? (
        <CalibrationCharts telemetry={telemetry} />
      ) : (
        <StudyDashboard onContinue={onContinue} onSession={onSession} />
      )}
    </section>
  );
}
