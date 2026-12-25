import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceHeader } from '../WorkspaceHeader';
import {
  ActionMorphPill,
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  DueDateIndicator,
  EmptyState,
  ErrorMessage,
  FieldError,
  FolderTabsCard,
  getDueDateMeta,
  Input,
  KpiCard,
  Sheet,
  Skeleton,
  SlidingTabs,
  SlowLoadingNotice,
  SortableTableHead,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  VerticalFolderTabsCard,
} from './index';

describe('shadcn/ui shared primitives', () => {
  it('renders Button variants, Input with startIcon, Badge dot, Card, and WorkspaceHeader cleanly', () => {
    const html = renderToStaticMarkup(
      <div>
        <WorkspaceHeader
          icon="dag"
          title="Studio Học Tập"
          badge={<Badge variant="secondary" dot>3 khái niệm</Badge>}
        />
        <Card>
          <CardHeader>
            <CardTitle>Tiêu đề thẻ</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="secondary" dot>Nhãn phụ</Badge>
            <Input startIcon={<span data-testid="search-icon">@</span>} placeholder="Nhập tên..." readOnly value="" />
            <Button variant="outline" size="sm" type="button">
              Lưu thay đổi
            </Button>
          </CardContent>
        </Card>
      </div>,
    );
    expect(html).toContain('Studio Học Tập');
    expect(html).toContain('Tiêu đề thẻ');
    expect(html).toContain('Nhãn phụ');
    expect(html).toContain('rounded-full bg-current');
    expect(html).toContain('data-testid="search-icon"');
    expect(html).toContain('Lưu thay đổi');
  });

  it('exposes the busy state and blocks duplicate native button submissions', () => {
    const html = renderToStaticMarkup(<Button loading type="submit">Đang lưu</Button>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('Đang lưu');
  });

  it.each(['comfortable', 'standard', 'compact'] as const)('keeps numeric values intact at %s density', density => {
    const html = renderToStaticMarkup(
      <Table density={density}>
        <TableBody>
          <TableRow>
            <TableCell>0000128</TableCell>
            <TableCell className="text-right tabular-nums">−1.234.567.890 ₫</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(html).toContain(`data-density="${density}"`);
    expect(html).toContain('0000128');
    expect(html).toContain('−1.234.567.890 ₫');
  });

  it('renders AppSelect with empty string sentinel mapping and visible selected label', () => {
    const html = renderToStaticMarkup(
      <AppSelect
        ariaLabel="Lọc khái niệm"
        value=""
        onValueChange={vi.fn()}
        options={[
          { value: '', label: 'Tất cả khái niệm' },
          { value: 'c1', label: 'Quy tắc dây chuyền' },
        ]}
      />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Lọc khái niệm"');
    expect(html).toContain('Tất cả khái niệm');
  });

  it('renders Table with SortableTableHead aria-sort state, ErrorMessage, and closed Sheet', () => {
    const html = renderToStaticMarkup(
      <div>
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Khái niệm"
                active={true}
                direction="desc"
                onSort={vi.fn()}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Đạo hàm hàm hợp</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <ErrorMessage message="Lỗi kết nối" />
        <Sheet open={false} onClose={vi.fn()} title="Chi tiết">
          <span>Ẩn khi đóng</span>
        </Sheet>
      </div>,
    );
    expect(html).toContain('data-density="standard"');
    expect(html).toContain('aria-sort="descending"');
    expect(html).toContain('Đạo hàm hàm hợp');
    expect(html).toContain('Lỗi kết nối');
    expect(html).not.toContain('Ẩn khi đóng');
  });

  it('renders Vero EmptyState, Skeleton shimmer, SlowLoadingNotice, CopyButton, and FieldError', () => {
    const html = renderToStaticMarkup(
      <div>
        <Skeleton className="h-4 w-24" />
        <SlowLoadingNotice visible={true} onRetry={vi.fn()} />
        <CopyButton value="0109998888" label="Sao chép MST" />
        <FieldError id="tax-err" message="MST không hợp lệ" />
        <EmptyState title="Danh sách trống" description="Tạo mới để bắt đầu" />
      </div>,
    );
    expect(html).toContain('skeleton-shimmer');
    expect(html).toContain('data-testid="slow-loading-notice"');
    expect(html).toContain('Sao chép MST');
    expect(html).toContain('MST không hợp lệ');
    expect(html).toContain('data-brand="vero-mascot"');
    expect(html).toContain('Danh sách trống');
  });

  it('renders ActionMorphPill across idle/loading/success/error states and SlidingTabs cleanly', () => {
    const html = renderToStaticMarkup(
      <div>
        <ActionMorphPill status="idle" idleLabel="Xác minh chuỗi băm" />
        <ActionMorphPill status="loading" idleLabel="Xác minh" loadingLabel="Đang kiểm tra…" />
        <ActionMorphPill status="success" idleLabel="Xác minh" successLabel="Toàn vẹn 100%" />
        <ActionMorphPill status="error" idleLabel="Xác minh" errorLabel="Phát hiện sai lệch!" />
        <SlidingTabs
          value="a"
          onChange={vi.fn()}
          items={[
            { value: 'a', label: 'Tab A', count: 3 },
            { value: 'b', label: 'Tab B', count: 0 },
          ]}
        />
      </div>,
    );
    expect(html).toContain('Xác minh chuỗi băm');
    expect(html).toContain('Đang kiểm tra…');
    expect(html).toContain('Toàn vẹn 100%');
    expect(html).toContain('Phát hiện sai lệch!');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Tab A');
    expect(html).toContain('aria-selected="true"');
  });

  it('renders KpiCard across all 4 non-overlapping color tones (primary, indigo, amber, rose)', () => {
    const html = renderToStaticMarkup(
      <div>
        <KpiCard tone="primary" label="Tổng khoản chi" value={12} subtext="50 tr ₫" icon={<span>P</span>} onClick={vi.fn()} />
        <KpiCard tone="indigo" label="Chờ xử lý" value={3} subtext="Đang rà soát" icon={<span>I</span>} />
        <KpiCard tone="amber" label="Tỉ lệ khớp" value="94%" subtext="Ổn định" icon={<span>A</span>} />
        <KpiCard tone="rose" label="Cảnh báo Fraud" value={0} subtext="An toàn" icon={<span>R</span>} />
      </div>,
    );
    expect(html).toContain('data-kpi-tone="primary"');
    expect(html).toContain('data-kpi-tone="indigo"');
    expect(html).toContain('data-kpi-tone="amber"');
    expect(html).toContain('data-kpi-tone="rose"');
    expect(html).toContain('Tổng khoản chi');
    expect(html).toContain('Cảnh báo Fraud');
  });

  it('keeps Badge single-line and color-codes DueDateIndicator strictly by remaining days', () => {
    const refNow = new Date(2026, 11, 25); // 2026-12-25
    expect(getDueDateMeta('2026-12-23', { now: refNow }).level).toBe('overdue');
    expect(getDueDateMeta('2026-12-25', { now: refNow }).level).toBe('today');
    expect(getDueDateMeta('2026-12-26', { now: refNow }).level).toBe('soon');
    expect(getDueDateMeta('2026-12-30', { now: refNow }).level).toBe('soon');
    expect(getDueDateMeta('2026-12-31', { now: refNow }).level).toBe('normal');
    expect(getDueDateMeta('2026-12-20', { now: refNow, completed: true }).level).toBe('completed');
    expect(getDueDateMeta(null, { now: refNow }).level).toBe('none');

    const html = renderToStaticMarkup(
      <div>
        <Badge variant="chestnut">Lệch dữ liệu</Badge>
        <Badge variant="success">Đã phê duyệt</Badge>
        <DueDateIndicator dueDate="2026-12-23" now={refNow} />
        <DueDateIndicator dueDate="2026-12-28" now={refNow} />
        <DueDateIndicator dueDate="2027-01-05" now={refNow} />
        <DueDateIndicator dueDate="2026-12-23" completed now={refNow} />
      </div>,
    );
    expect(html).toContain('whitespace-nowrap');
    expect(html).toContain('bg-emerald-soft text-emerald');
    expect(html).not.toContain('bg-success text-success-foreground');
    expect(html).toContain('data-due-level="overdue"');
    expect(html).toContain('text-rose');
    expect(html).toContain('data-due-level="soon"');
    expect(html).toContain('text-amber');
    expect(html).toContain('data-due-level="normal"');
    expect(html).toContain('data-due-level="completed"');
    expect(html).toContain('Quá hạn 2 ngày');
    expect(html).toContain('Còn 3 ngày đến hạn');
  });

  it('renders connected FolderTabsCard with flush left corner on tab 0 and rounded corner on tab 1+', () => {
    const firstHtml = renderToStaticMarkup(
      <FolderTabsCard
        ariaLabel="Settings tabs"
        value="profile"
        onChange={vi.fn()}
        tabTestIdPrefix="demo-tab"
        items={[
          { value: 'profile', label: 'Profile', count: 2 },
          { value: 'settings', label: 'Settings' },
        ]}
        toolbar={<span>Toolbar controls</span>}
      >
        <div>Panel body</div>
      </FolderTabsCard>,
    );
    expect(firstHtml).toContain('data-folder-tabs-card="true"');
    expect(firstHtml).toContain('data-testid="demo-tab-profile"');
    expect(firstHtml).toContain('rounded-tl-none');
    expect(firstHtml).toContain('Toolbar controls');
    expect(firstHtml).toContain('Panel body');

    const secondHtml = renderToStaticMarkup(
      <FolderTabsCard
        ariaLabel="Settings tabs"
        value="settings"
        onChange={vi.fn()}
        items={[
          { value: 'profile', label: 'Profile' },
          { value: 'settings', label: 'Settings' },
        ]}
      >
        <div>Second body</div>
      </FolderTabsCard>,
    );
    expect(secondHtml).not.toContain('rounded-tl-none');
    expect(secondHtml).toContain('Second body');
  });

  it('renders VerticalFolderTabsCard with vertical rail, group headers, connected corner, and mobile fallback', () => {
    const items = [
      { value: 'account', label: 'Tài khoản & Bảo mật', group: 'Cá nhân' },
      { value: 'appearance', label: 'Giao diện & Ngôn ngữ', group: 'Cá nhân' },
      { value: 'enterprise', label: 'Thông tin doanh nghiệp', group: 'Doanh nghiệp' },
    ];
    const firstHtml = renderToStaticMarkup(
      <VerticalFolderTabsCard
        ariaLabel="Settings sections"
        value="account"
        onChange={vi.fn()}
        tabTestIdPrefix="settings-tab"
        items={items}
      >
        <div>Account panel</div>
      </VerticalFolderTabsCard>,
    );
    expect(firstHtml).toContain('data-vertical-folder-tabs-card="true"');
    expect(firstHtml).toContain('aria-orientation="vertical"');
    expect(firstHtml).toContain('data-testid="settings-tab-account"');
    expect(firstHtml).toContain('aria-selected="true"');
    expect(firstHtml).toContain('Cá nhân');
    expect(firstHtml).toContain('Doanh nghiệp');
    expect(firstHtml).toContain('rounded-tl-none lg:rounded-tl-xl');
    expect(firstHtml).toContain('Account panel');

    const ungroupedHtml = renderToStaticMarkup(
      <VerticalFolderTabsCard
        ariaLabel="Vendor settings"
        value="account"
        onChange={vi.fn()}
        items={[
          { value: 'account', label: 'Tài khoản & Bảo mật' },
          { value: 'appearance', label: 'Giao diện & Ngôn ngữ' },
        ]}
      >
        <div>Ungrouped panel</div>
      </VerticalFolderTabsCard>,
    );
    expect(ungroupedHtml).toContain('lg:rounded-tl-none');
    expect(ungroupedHtml).toContain('Ungrouped panel');
  });
});
