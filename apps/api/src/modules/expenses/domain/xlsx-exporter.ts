import { deflateRawSync } from 'node:zlib';
import type { ReportsSummaryResponse } from '@verune/contracts';

type CellValue = string | number | null | undefined;

interface SheetSpec {
  name: string;
  headers: string[];
  rows: CellValue[][];
  colWidths?: number[];
  currencyCols?: number[];
  totalsRowIndex?: number;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSpreadsheetString(raw: string): string {
  // Neutralize Excel formula injection (OWASP CSV/Spreadsheet Formula Injection)
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

function colLetter(colIdx0: number): string {
  let n = colIdx0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(spec: SheetSpec): string {
  const currencySet = new Set(spec.currencyCols ?? []);
  const widths =
    spec.colWidths ??
    spec.headers.map((h, idx) => {
      let maxLen = h.length + 4;
      for (const r of spec.rows) {
        const cell = r[idx];
        const len = cell === null || cell === undefined ? 0 : String(cell).length + 3;
        if (len > maxLen) maxLen = len;
      }
      return Math.min(48, Math.max(10, maxLen));
    });

  const colsXml = widths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const buildRow = (rowNum1: number, values: CellValue[], isHeader: boolean, isTotals: boolean): string => {
    const cells = values
      .map((raw, colIdx) => {
        const ref = `${colLetter(colIdx)}${rowNum1}`;
        if (raw === null || raw === undefined || raw === '') {
          const styleId = isHeader ? 1 : isTotals ? 3 : 0;
          return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t></t></is></c>`;
        }
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          const isCurr = currencySet.has(colIdx);
          const styleId = isHeader ? 1 : isTotals ? (isCurr ? 4 : 3) : isCurr ? 2 : 0;
          return `<c r="${ref}" s="${styleId}" t="n"><v>${raw}</v></c>`;
        }
        const safeText = escapeXml(sanitizeSpreadsheetString(String(raw)));
        const styleId = isHeader ? 1 : isTotals ? 3 : 0;
        return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${safeText}</t></is></c>`;
      })
      .join('');
    return `<row r="${rowNum1}"${isHeader ? ' ht="24" customHeight="1"' : ''}>${cells}</row>`;
  };

  const xmlRows: string[] = [buildRow(1, spec.headers, true, false)];
  for (let i = 0; i < spec.rows.length; i += 1) {
    xmlRows.push(buildRow(i + 2, spec.rows[i]!, false, spec.totalsRowIndex === i));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
    `<cols>${colsXml}</cols>`,
    `<sheetData>${xmlRows.join('')}</sheetData>`,
    '</worksheet>',
  ].join('');
}

function buildStylesXml(): string {
  // Style IDs:
  // 0 = normal text/number
  // 1 = Deep Ocean Teal (#0E5B6B) header, white bold text
  // 2 = VND number (#,##0)
  // 3 = bold total text
  // 4 = bold VND total (#,##0) with soft aqua tint (#E6F4F6)
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>',
    '<fonts count="3">',
    '<font><sz val="11"/><name val="Calibri"/><color rgb="FF10242A"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0E5B6B"/></font>',
    '</fonts>',
    '<fills count="4">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0E5B6B"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F6"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="2">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><top style="thin"><color rgb="FF0E5B6B"/></top><bottom style="double"><color rgb="FF0E5B6B"/></bottom></border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="5">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>',
    '<xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>',
    '</cellXfs>',
    '</styleSheet>',
  ].join('');
}

function buildZipArchive(files: Array<{ path: string; content: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.path, 'utf8');
    const compressed = deflateRawSync(file.content);
    const checksum = crc32(file.content);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4); // version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // compression method: deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(file.content.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central dir signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(file.content.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra
    centralHeader.writeUInt16LE(0, 32); // comment
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(files.length, 8); // entries on disk
  eocd.writeUInt16LE(files.length, 10); // total entries
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildWorkbookXlsx(sheets: SheetSpec[]): Buffer {
  const sheetEntries = sheets.map((spec, idx) => ({
    id: idx + 1,
    rId: `rId${idx + 1}`,
    path: `xl/worksheets/sheet${idx + 1}.xml`,
    name: spec.name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31),
    xml: buildWorksheetXml(spec),
  }));

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ...sheetEntries.map(
      s =>
        `<Override PartName="/${s.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    ),
    '</Types>',
  ].join('');

  const rootRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>',
  ].join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',
    ...sheetEntries.map(
      s => `<sheet name="${escapeXml(s.name)}" sheetId="${s.id}" r:id="${s.rId}"/>`,
    ),
    '</sheets>',
    '</workbook>',
  ].join('');

  const workbookRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...sheetEntries.map(
      s =>
        `<Relationship Id="${s.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.id}.xml"/>`,
    ),
    `<Relationship Id="rId${sheetEntries.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    '</Relationships>',
  ].join('');

  const files: Array<{ path: string; content: Buffer }> = [
    { path: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf8') },
    { path: '_rels/.rels', content: Buffer.from(rootRels, 'utf8') },
    { path: 'xl/workbook.xml', content: Buffer.from(workbookXml, 'utf8') },
    { path: 'xl/_rels/workbook.xml.rels', content: Buffer.from(workbookRels, 'utf8') },
    { path: 'xl/styles.xml', content: Buffer.from(buildStylesXml(), 'utf8') },
    ...sheetEntries.map(s => ({ path: s.path, content: Buffer.from(s.xml, 'utf8') })),
  ];

  return buildZipArchive(files);
}

const AGING_LABELS: Record<string, string> = {
  current: 'Chưa đến hạn / Trong hạn',
  overdue_1_30: 'Quá hạn 1 – 30 ngày',
  overdue_31_60: 'Quá hạn 31 – 60 ngày',
  overdue_60_plus: 'Quá hạn trên 60 ngày',
};

const ELIGIBILITY_LABELS: Record<string, string> = {
  deductible: 'Đủ điều kiện khấu trừ',
  pending: 'Chờ duyệt / đối chiếu',
  ineligible: 'Không đủ điều kiện khấu trừ',
};

export function generateReportsXlsx(summary: ReportsSummaryResponse): Buffer {
  // Sheet 1: TT80 PL 01-2/GTGT — strictly deductible approved invoices
  const deductibleRows = summary.vatRegister.filter(r => r.vatEligibility === 'deductible');
  const tt80Rows: CellValue[][] = deductibleRows.map((r, idx) => [
    idx + 1,
    r.invoiceSeries || '',
    r.invoiceNumber || '',
    r.issueDate,
    r.vendorName,
    r.vendorTaxCode,
    r.subtotalVnd,
    r.vatRatePct ?? (r.subtotalVnd > 0 ? Math.round((r.vatAmountVnd / r.subtotalVnd) * 100) : 0),
    r.vatAmountVnd,
    r.totalVnd,
    r.expenseCode,
    r.expenseTitle,
  ]);
  tt80Rows.push([
    '',
    '',
    '',
    '',
    'TỔNG CỘNG KHẤU TRỪ (TT80)',
    `${deductibleRows.length} hóa đơn`,
    summary.totals.deductibleSubtotalVnd,
    '',
    summary.totals.deductibleVatVnd,
    summary.totals.deductibleTotalVnd,
    '',
    '',
  ]);

  // Sheet 2: MISA AMIS / SME Purchase Voucher Import Template
  const misaRows: CellValue[][] = summary.vatRegister
    .filter(r => r.expenseStatus !== 'cancelled')
    .map(r => [
      r.issueDate,
      r.issueDate,
      r.expenseCode,
      r.expenseTitle,
      r.vendorCode || '',
      r.vendorName,
      r.vendorTaxCode,
      '642',
      '1331',
      '331',
      r.subtotalVnd,
      r.vatAmountVnd,
      r.totalVnd,
      r.invoiceSeries || '',
      r.invoiceNumber || '',
      r.issueDate,
      ELIGIBILITY_LABELS[r.vatEligibility] ?? r.vatEligibility,
    ]);

  // Sheet 3: AP Aging & Vendor Payables Breakdown
  const agingAndVendorRows: CellValue[][] = [
    ['--- PHÂN TỔ TUỔI NỢ PHẢI TRẢ (AP AGING) ---', '', '', '', '', '', '', ''],
    ...summary.apAging.map(b => [
      AGING_LABELS[b.key] ?? b.key,
      '',
      b.count,
      '',
      '',
      '',
      b.totalVnd,
      '',
    ]),
    ['', '', '', '', '', '', '', ''],
    ['--- PHÂN BỔ CHI PHÍ THEO NHÀ CUNG CẤP ---', '', '', '', '', '', '', ''],
    ...summary.byVendor.map(v => [
      v.vendorTaxCode,
      v.vendorName,
      v.expenseCount,
      v.approvedCount,
      v.totalSubtotalVnd,
      v.totalVatVnd,
      v.totalVnd,
      v.fraudCount,
    ]),
  ];

  return buildWorkbookXlsx([
    {
      name: 'PL 01-2 GTGT (TT80)',
      headers: [
        'STT',
        'Ký hiệu HĐ',
        'Số hóa đơn',
        'Ngày lập (NLap)',
        'Tên người bán (NCC)',
        'MST người bán',
        'Doanh số mua chưa thuế (VND)',
        'Thuế suất (%)',
        'Thuế GTGT khấu trừ (VND)',
        'Tổng thanh toán (VND)',
        'Mã chi phí',
        'Diễn giải',
      ],
      rows: tt80Rows,
      currencyCols: [6, 8, 9],
      totalsRowIndex: tt80Rows.length - 1,
    },
    {
      name: 'MISA AMIS-SME',
      headers: [
        'Ngày hạch toán',
        'Ngày chứng từ',
        'Số chứng từ',
        'Diễn giải',
        'Mã NCC',
        'Tên nhà cung cấp',
        'MST',
        'TK Nợ chi phí',
        'TK Thuế GTGT',
        'TK Có công nợ',
        'Tiền hàng (VND)',
        'Thuế GTGT (VND)',
        'Tổng tiền (VND)',
        'Ký hiệu HĐ',
        'Số hóa đơn',
        'Ngày hóa đơn',
        'Trạng thái khấu trừ',
      ],
      rows: misaRows,
      currencyCols: [10, 11, 12],
    },
    {
      name: 'AP Aging & NCC',
      headers: [
        'Nhóm tuổi nợ / MST',
        'Nhà cung cấp',
        'Số khoản chi',
        'Đã duyệt',
        'Trước thuế (VND)',
        'Thuế GTGT (VND)',
        'Tổng giá trị (VND)',
        'Cảnh báo Fraud',
      ],
      rows: agingAndVendorRows,
      currencyCols: [4, 5, 6],
    },
  ]);
}
