import { useEffect, useState } from 'react';
import { getSharedActivity } from '../../shared/api/clients/smart-upload';
import { Card, CardContent, CardHeader, CardTitle, ErrorMessage } from '../../shared/components/ui';
import { formatDateTimeVi } from '../../shared/lib/format';

export function SharedTimeline({ bundleId, revision }: { bundleId: string; revision: string }) {
  const [activity, setActivity] = useState<Awaited<ReturnType<typeof getSharedActivity>> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    void getSharedActivity(bundleId).then(result => { if (active) setActivity(result); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [bundleId, revision]);
  return (
    <Card>
      <CardHeader><CardTitle>Lịch sử hồ sơ</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <ErrorMessage message={error} />
        {!activity && !error && <p className="text-sm text-muted-foreground">Đang tải lịch sử…</p>}
        {activity && <>
          <p role="status" className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
            {activity.waitingOn === 'vendor' ? 'Đang chờ bạn phản hồi yêu cầu từ doanh nghiệp.' :
              activity.waitingOn === 'company' ? 'Đang chờ doanh nghiệp xử lý. Bạn chưa cần thao tác thêm.' :
                activity.waitingOn === 'history' ? 'Đây là phiên lịch sử. Hãy mở phiên hiện hành để tiếp tục.' : 'Hồ sơ đã có kết quả.'}
          </p>
          <ol className="space-y-4 border-l border-border pl-4">
            {activity.entries.map(entry => <li key={entry.id} className="min-w-0 space-y-1">
              <time dateTime={entry.at} className="text-xs text-muted-foreground">{formatDateTimeVi(entry.at)}</time>
              <p className="text-sm font-medium">{entry.title}</p>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{entry.body}</p>
            </li>)}
          </ol>
        </>}
      </CardContent>
    </Card>
  );
}
