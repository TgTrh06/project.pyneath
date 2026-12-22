import { Button } from '../ui';
export function QueueNavigator({ contextKey, id, onNavigate }: {
    contextKey: string;
    id: string;
    onNavigate: (id: string) => void;
}) {
    let ids: string[] = [];
    try {
        ids = JSON.parse(sessionStorage.getItem(contextKey) || '{}').ids || [];
    }
    catch { /* unavailable */ }
    const index = ids.indexOf(id);
    if (index < 0)
        return null;
    return <nav aria-label="Hồ sơ trong bộ lọc" className="flex items-center justify-end gap-3 border-b border-border bg-card px-6 py-2 text-xs"><Button size="sm" variant="ghost" disabled={index === 0} onClick={() => onNavigate(ids[index - 1])}>‹ Hồ sơ trước</Button><span>{index + 1}/{ids.length}</span><Button size="sm" variant="ghost" disabled={index === ids.length - 1} onClick={() => onNavigate(ids[index + 1])}>Hồ sơ sau ›</Button></nav>;
}
