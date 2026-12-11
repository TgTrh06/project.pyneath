import { useEffect, useState } from 'react';
import type { PomodoroTelemetry } from '@pyneath/contracts';
import { listTelemetry } from '../../shared/api/clients/projects';
import { CalibrationCharts } from './CalibrationCharts';
import { PilotEvaluationSection } from '../pilot/public-api';
import { StudyDashboard } from './StudyDashboard';
import './dashboard.css';

export function DashboardView({
  onContinue,
  onSession,
}: {
  onContinue: () => void;
  onSession: (id: string) => void;
}) {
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
    <div className="dashboard-page">
      <div className="workspace-heading">
        <div className="page-intro">
          <p className="eyebrow">PHÂN TÍCH HIỆU CHỈNH &amp; TIẾN ĐỘ</p>
          <h1>Nhìn rõ sai số &amp; nhịp tập trung của riêng bạn.</h1>
          <p>
            Theo dõi hiệu quả hiệu chỉnh Empirical Bayes, hồ sơ năng lượng E(h) và nhật ký các chặng học tập.
          </p>
        </div>
        <button type="button" className="primary" onClick={onContinue}>
          Hôm nay &amp; Pomodoro
        </button>
      </div>

      <CalibrationCharts telemetry={telemetry} />
      <PilotEvaluationSection />
      <StudyDashboard onContinue={onContinue} onSession={onSession} />
    </div>
  );
}
