import type { AccountRole, ReconciliationBundleSummary, WorkGroup } from '@pyneath/contracts';
export type WorkOption = { key: string; label: string; section: string };
export function workGroup(bundle: ReconciliationBundleSummary, role: AccountRole): WorkGroup {
  if (bundle.workGroup) return bundle.workGroup;
  if (['approved', 'overridden', 'rejected'].includes(bundle.status)) return 'completed';
  if (role === 'vendor' || ['uploaded', 'processing'].includes(bundle.status)) return 'waiting';
  if (bundle.status === 'proposed_approval' && bundle.proposedBy) return 'awaiting_approval';
  return 'needs_action';
}
export function matchesWork(bundle: ReconciliationBundleSummary, key: string, role: AccountRole) {
  if (key === 'all') return true;
  if (key === 'risk' && bundle.workReasons && role !== 'vendor') return bundle.workReasons.includes('risk_verification') && workGroup(bundle,role) !== 'completed';
  if (key === 'risk') return !['approved', 'overridden', 'rejected'].includes(bundle.status) && ['high', 'critical'].includes(bundle.riskLevel);
  if (key.startsWith('status:')) return bundle.status === key.slice(7);
  return workGroup(bundle, role) === key || (bundle.workReasons ?? []).some(reason => reason === key);
}
export function matchesSearch(bundle: ReconciliationBundleSummary, query: string) {
  const term = query.trim().toLocaleLowerCase('vi');
  return [bundle.bundleCode, bundle.invoiceNumber, bundle.vendorName, bundle.vendorTaxCode]
    .some(text => text?.toLocaleLowerCase('vi').includes(term));
}
export function workOptions(role: AccountRole): WorkOption[] {
  const main = [
    { key: 'all', label: 'Tất cả', section: 'Nhóm công việc' },
    { key: 'needs_action', label: role === 'vendor' ? 'Cần phản hồi' : 'Cần xử lý', section: 'Nhóm công việc' },
    { key: role === 'vendor' ? 'waiting' : 'awaiting_approval', label: role === 'vendor' ? 'Đang chờ' : 'Chờ duyệt', section: 'Nhóm công việc' },
    { key: 'completed', label: 'Đã hoàn tất', section: 'Nhóm công việc' },
  ];
  const details = role === 'vendor'
    ? [['system_processing', 'Đang xử lý tự động', 'Đang chờ'], ['awaiting_response', 'Chờ doanh nghiệp', 'Đang chờ']]
    : [['waiting', 'Tất cả đang chờ', 'Đang chờ'], ['system_processing', 'Đang xử lý tự động', 'Đang chờ'], ['awaiting_response', 'Chờ nhà cung cấp', 'Đang chờ'],
       ['ocr_review', 'Rà soát OCR', 'Cần xử lý'], ['extraction_failed', 'Trích xuất thất bại', 'Cần xử lý'], ['missing_documents', 'Thiếu chứng từ', 'Cần xử lý'],
       ['discrepancy', 'Sai lệch đối chiếu', 'Cần xử lý'], ['risk', 'Rủi ro cao', 'Cần xử lý'], ['risk_verification', role === 'admin' ? 'Xác minh rủi ro' : 'Yêu cầu xác minh', 'Cần xử lý'], ['internal_return', 'Trả về kế toán', 'Cần xử lý'], ['response_received', 'Có phản hồi mới', 'Cần xử lý'], ['ready_to_submit', 'Sẵn sàng trình', 'Cần xử lý']];
  return [...main, ...details.map(([key, label, section]) => ({ key, label, section })),
    ...[['approved', 'Đã phê duyệt'], ['overridden', 'Đã duyệt ngoại lệ'], ['rejected', 'Đã từ chối']].map(([status, label]) => ({ key: 'status:' + status, label, section: 'Đã hoàn tất' }))];
}
export function fitWorkTabs(widths: number[], available: number, active: number) {
  const priority = [...new Set([active, 1, 0, 2, 3])].filter(i => i >= 0 && i < widths.length);
  const selected: number[] = [];
  for (const i of priority) {
    const needed = widths[i] + (selected.length ? 16 : 0);
    if (needed <= available) { selected.push(i); available -= needed; }
  }
  return selected.sort((a,b) => a-b);
}
