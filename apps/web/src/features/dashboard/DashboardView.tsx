import { startTransition, useEffect, useState } from 'react';
import { m } from 'motion/react';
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
    void listTelemetry(500)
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
      <header className="desk-header-bar">
        <div className="workspace-compact-title">
          <h1 id="dashboard-heading">Nhìn lại</h1>
          <span className="compact-metric-pill">{telemetry.length} phiên</span>
        </div>

        <div className="dashboard-header-controls">
          <div className="dashboard-mode-tabs" role="tablist" aria-label="Góc nhìn tổng kết">
            {(
              [
                { id: 'insights', label: 'Nhịp tập trung & Ước lượng' },
                { id: 'history', label: 'Nhật ký phiên' },
              ] as const
            ).map(tabItem => {
              const selected = tab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => startTransition(() => setTab(tabItem.id))}
                >
                  {selected && (
                    <m.span
                      layoutId="dashboard-tab-pill"
                      className="dashboard-mode-tabs__pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="dashboard-mode-tabs__label">{tabItem.label}</span>
                </button>
              );
            })}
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
