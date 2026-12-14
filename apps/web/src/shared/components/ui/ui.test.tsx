import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceHeader } from '../WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DurationPicker,
  ErrorMessage,
  Input,
  Sheet,
  SortableTableHead,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from './index';

describe('shadcn/ui shared primitives', () => {
  it('renders Button variants, Input with startIcon, Badge dot, Card, and WorkspaceHeader cleanly', () => {
    const html = renderToStaticMarkup(
      <div>
        <WorkspaceHeader
          icon="projects"
          title="Sổ dự án"
          badge={<Badge variant="secondary" dot>3 dự án</Badge>}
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
    expect(html).toContain('Sổ dự án');
    expect(html).toContain('Tiêu đề thẻ');
    expect(html).toContain('Nhãn phụ');
    expect(html).toContain('rounded-full bg-current');
    expect(html).toContain('data-testid="search-icon"');
    expect(html).toContain('Lưu thay đổi');
  });

  it('renders AppSelect with empty string sentinel mapping and visible selected label', () => {
    const html = renderToStaticMarkup(
      <AppSelect
        ariaLabel="Lọc thói quen"
        value=""
        onValueChange={vi.fn()}
        options={[
          { value: '', label: 'Tất cả thói quen' },
          { value: 'h1', label: 'Chạy bộ' },
        ]}
      />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Lọc thói quen"');
    expect(html).toContain('Tất cả thói quen');
  });

  it('renders Table with SortableTableHead aria-sort state, DurationPicker, ErrorMessage, and closed Sheet', () => {
    const html = renderToStaticMarkup(
      <div>
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Công việc"
                active={true}
                direction="desc"
                onSort={vi.fn()}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Đọc tài liệu</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <DurationPicker value={25} onChange={vi.fn()} />
        <ErrorMessage message="Lỗi kết nối" />
        <Sheet open={false} onClose={vi.fn()} title="Chi tiết">
          <span>Ẩn khi đóng</span>
        </Sheet>
      </div>,
    );
    expect(html).toContain('<table');
    expect(html).toContain('aria-sort="descending"');
    expect(html).toContain('25 phút');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Lỗi kết nối');
    expect(html).not.toContain('Ẩn khi đóng');
  });
});
