import { buildSmartReview, evaluateApproval } from '@pyneath/contracts';
import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFileSync} from 'node:fs';
import fixture from './fixtures/p03.cjs';
const {detail}=fixture;
async function setup(page:Page, role='accountant', unknown=false){
 const record=structuredClone(detail);
 record.documents[0].ocrPayload={ocrFields:{invoiceNumber:record.invoiceNumber,totalVnd:37620000},lineItems:record.lineItems};
 record.smartReview=buildSmartReview(record,{ocrRequiredThreshold:85,exceptionCodes:[],revision:'2026-12-01T00:00:00.000Z'});
 record.eligibility=evaluateApproval(record,record.smartReview);
 record.correctionRate=record.smartReview.correctionRate;
 await page.route('**/api/v1/**',route=>{const u=route.request().url();const bundle=structuredClone(record);if(unknown)bundle.documents[0].boundingBoxes[0].source='synthetic';return u.includes('/content')?route.fulfill({contentType:'application/pdf',body:readFileSync('tests/e2e/fixtures/p03.pdf')}):route.fulfill({json:u.endsWith('/session')?{authenticated:true,account:{id:'12345678-1234-4234-8234-123456789abc',email:'anh@example.com',vendorId:null,organizationId:'12345678-1234-4234-8234-123456789abb',organizationName:'Công ty An Phú',role,fullName:'Nguyễn Ánh'},csrfToken:'a'.repeat(64)}:u.endsWith('/bundles')?{bundles:[bundle]}:u.endsWith('/'+detail.id)?{bundle}:{preferences:{ocrConfidenceThreshold:85}}});});
 return record;
}
for(const role of ['accountant','admin'])test(role+' renders real PDF pages and keyboard resize without overflow',async({page})=>{
 await setup(page,role);await page.setViewportSize({width:1366,height:768});await page.goto('/#'+role+'/bundles/'+detail.id);
 await expect(page.getByText('1/2',{exact:true})).toBeVisible({timeout:20000});
 const separator=page.getByRole('separator');await separator.focus();await page.keyboard.press('ArrowLeft');await expect(separator).toHaveAttribute('aria-valuenow','53');
 await page.getByRole('button',{name:'Sau',exact:true}).click();await expect(page.getByTestId('ocr-bbox-totalVnd')).toBeVisible();
 await page.getByRole('button',{name:'Phóng to tài liệu',exact:true}).click();await expect(page.getByTestId('ocr-bbox-totalVnd')).toBeVisible();
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Chứng từ',exact:true}).click();await expect(page.getByText('2/2',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const axe=await new AxeBuilder({page}).include('main').analyze();expect(axe.violations).toEqual([]);
});
test('synthetic and legacy coordinates never overlay a real page',async({page})=>{
 await setup(page,'accountant',true);await page.setViewportSize({width:1366,height:768});await page.goto('/#accountant/bundles/'+detail.id);
 await expect(page.getByText('1/2',{exact:true})).toBeVisible({timeout:20000});await page.getByRole('button',{name:'Sau',exact:true}).click();await expect(page.getByTestId('ocr-bbox-totalVnd')).toHaveCount(0);await expect(page.getByRole('link',{name:'Mở tệp gốc ↗'})).toBeVisible();
});

test('leaving while PDF code loads does not start a document request after unmount', async ({page}) => {
 await setup(page);
 let release!: () => void;
 const hold = new Promise<void>(resolve => { release = resolve; });
 let contentRequests = 0;
 page.on('request', request => { if (request.url().endsWith('/content')) contentRequests++; });
 await page.route('**/pdfjs-dist.js*', async route => { await hold; await route.continue(); });
 const moduleRequest = page.waitForRequest(request => /\/pdfjs-dist\.js\?/.test(request.url()));
 await page.goto('/#accountant/bundles/'+detail.id);
 const loading = await moduleRequest;
 await page.getByTestId('detail-back-btn').click();
 await expect(page.getByTestId('queue-bundle-'+detail.id)).toBeVisible();
 release();
 await page.evaluate(async url => { await import(/* @vite-ignore */ url); }, loading.url());
 expect(contentRequests).toBe(0);
});
test('queue restores search, filter and selected row after reading a bundle',async({page})=>{
 await setup(page);await page.goto('/#accountant/queue');await page.getByRole('textbox',{name:'Tìm kiếm hồ sơ đối chiếu'}).fill('0000127');await page.getByRole('button',{name:/Mở đối chiếu/}).click();await expect(page.getByTestId('detail-back-btn')).toBeVisible();await page.getByTestId('detail-back-btn').click();await expect(page.getByRole('textbox',{name:'Tìm kiếm hồ sơ đối chiếu'})).toHaveValue('0000127');await expect(page.getByRole('button',{name:/Mở đối chiếu/})).toBeFocused();
});

test('OCR draft survives inspector tabs and cancelled navigation',async({page})=>{
 await setup(page);await page.setViewportSize({width:1366,height:768});await page.goto('/#accountant/bundles/'+detail.id);
 await page.getByTestId('inspector-tab-ocr').click();await page.getByRole('button',{name:/^Tất cả ·/}).click();await page.getByLabel('Số hóa đơn',{exact:true}).fill('DRAFT-002');
 await page.getByTestId('inspector-tab-match').click();await page.getByTestId('inspector-tab-ocr').click();await expect(page.getByLabel('Số hóa đơn',{exact:true})).toHaveValue('DRAFT-002');
 page.once('dialog',dialog=>dialog.dismiss());await page.getByTestId('detail-back-btn').click();await expect(page).toHaveURL('/#accountant/bundles/'+detail.id);await expect(page.getByLabel('Số hóa đơn',{exact:true})).toHaveValue('DRAFT-002');
 page.once('dialog',dialog=>dialog.accept());await page.getByTestId('detail-back-btn').click();await expect(page).toHaveURL('/#accountant/queue');
});


test('return refreshes results and explains a row leaving the filter',async({page})=>{
 const record=await setup(page);await page.goto('/#accountant/queue');await page.locator('[data-work-tab=needs_action]').click();await page.getByRole('button',{name:/Mở đối chiếu/}).click();record.workGroup='completed';record.status='approved';record.workReasons=[];
 await page.getByTestId('detail-back-btn').click();await expect(page.locator('main tbody tr')).toHaveCount(0);await expect(page.getByRole('status').filter({hasText:'đã rời bộ lọc'})).toBeVisible();
});


test('Smart Review preserves a draft on failure and only submits the selected document field', async ({page}) => {
 await setup(page); await page.setViewportSize({width:1366,height:900});
 let payload:any, attempts=0;
 await page.route('**/api/v1/reconciliation/bundles/*/ocr-review', async route => { payload=route.request().postDataJSON(); attempts++; await route.fulfill({status:503,json:{error:{message:'Agent chưa sẵn sàng'}}}); });
 await page.goto('/#accountant/bundles/'+detail.id); await page.getByTestId('inspector-tab-ocr').click();
 await page.getByRole('button',{name:/^Tất cả ·/}).click();
 await page.getByLabel('Số hóa đơn',{exact:true}).fill('KEEP-DRAFT');
 const field=page.locator('[data-field="invoiceNumber"]'); await field.getByRole('button',{name:'Lưu và xác nhận'}).click();
 await expect(page.getByText(/Bản sửa đang nhập được giữ lại/)).toBeVisible();
 await expect(page.getByLabel('Số hóa đơn',{exact:true})).toHaveValue('KEEP-DRAFT');
 expect(payload.documentId).toBe('invoice-pdf'); expect(payload.items).toEqual([{fieldKey:'invoiceNumber',action:'edit',value:'KEEP-DRAFT'}]);
 const first=payload.operationId; await field.getByRole('button',{name:'Lưu và xác nhận'}).click();
 await expect.poll(()=>attempts).toBe(2); expect(payload.operationId).toBe(first);
 await page.getByRole('button',{name:'Tải phiên mới và giữ bản sửa'}).click(); await expect(page.getByLabel('Số hóa đơn',{exact:true})).toHaveValue('KEEP-DRAFT');
 page.once('dialog',dialog=>dialog.accept());
});

test('Smart Review excludes critical fields from grouped confirmation and remains usable on mobile', async ({page}) => {
 await setup(page); await page.setViewportSize({width:390,height:844}); await page.goto('/#accountant/bundles/'+detail.id);
 await page.getByRole('button',{name:'Kết quả và trao đổi',exact:true}).click(); await page.getByTestId('inspector-tab-ocr').click();
 const total=page.locator('[data-field="totalVnd"]'); await expect(total.getByRole('checkbox')).toHaveCount(0);
 await expect(total.getByRole('button',{name:'Xác nhận đúng'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const axe=await new AxeBuilder({page}).include('[data-testid="smart-review"]').analyze(); expect(axe.violations).toEqual([]);
});


for (const role of ['accountant', 'admin']) test(role+' clarification filters use remaining review and an actual human proposal', async ({page}) => {
 const record=await setup(page,role); record.status='proposed_approval'; record.proposedBy=null; record.workflowState='needs_action'; record.reviewRequiredCount=2;
 await page.goto('/#'+role+'/clarifications');
 await expect(page.getByText('Chưa trình',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Chờ phê duyệt',exact:true}).click();
 await expect(page.getByText('Hiện không có hồ sơ nào trong bộ lọc này.')).toBeVisible();
 await page.getByRole('button',{name:'Cần rà soát OCR',exact:true}).click();
 await expect(page.getByText('Chưa trình',{exact:true})).toBeVisible();
});
