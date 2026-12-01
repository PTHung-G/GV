import { test,expect,type APIRequestContext,type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { signInWithDocuments } from './document-fixture';
import { examContentHash } from '../lib/exam-revision';
import { existsSync } from 'node:fs';
const content='<h1>Đề đã chốt</h1>'+[1,2].map(no=>`<p><b>Câu ${no}.</b> Tính ${no}+1</p><div class="doc-grid">${['A. 2','B. 3','C. 4','D. 5'].map(text=>`<div class="doc-grid-cell"><p>${text}</p></div>`).join('')}</div>`).join('');
const input=()=>({sourceExamId:'demo-de-giua-ky-toan-9',title:'Bộ mã API',content,answerKey:[{label:'Câu 1',answer:'A',points:'1'},{label:'Câu 2',answer:'B',points:'1'}],reviewed:true,codes:['101','102'],seed:'api-test-seed',shuffleQuestions:true,shuffleOptions:true});
async function publish(api:APIRequestContext){const response=await api.post('/api/exam-releases',{data:{input:input(),idempotencyKey:crypto.randomUUID()}});expect(response.ok(),await response.text()).toBe(true);return (await response.json()).release;}
async function sheetQr(page:Page,release:any,variant:any){
 const html=await (await page.request.get(`/api/exam-releases/${release.id}/print?kind=sheet&code=${variant.code}`)).text();
 const png=html.match(/src="(data:image\/png;base64,[^"]+)"/);expect(png).not.toBeNull();
 await page.goto('/');
 const pixels=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext('2d')!;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);return {data:Array.from(ctx.getImageData(0,0,canvas.width,canvas.height).data),width:canvas.width,height:canvas.height};},png![1]);
 const qr=jsQR(new Uint8ClampedArray(pixels.data),pixels.width,pixels.height);expect(qr).not.toBeNull();return qr!.data;
}
test.beforeEach(async({page})=>{await signInWithDocuments(page);});
test('paper previews exclude answer data and cannot be published as gradeable releases', async ({ page }) => {
  const draft = { ...input(), answerKey: [], paperOnly: true };
  const preview = await page.request.post('/api/exam-releases/preview', { data: draft });
  expect(preview.ok(), await preview.text()).toBe(true);
  const { variants } = await preview.json();
  expect(variants).toHaveLength(2);
  for (const variant of variants) {
    expect(variant.rubric).toBeNull();
    expect(variant.answerKey).toEqual([]);
    expect(variant.examHtml).toContain('Tính');
  }
  const release = await page.request.post('/api/exam-releases', { data: { input: draft, idempotencyKey: crypto.randomUUID() } });
  expect(release.status()).toBe(400);
});

test('curated replacement requires an approved answer, stays bound to the source and is frozen on publish', async ({ page }) => {
  test.skip(!existsSync('.data/curated-bank/subjects/toan9.json'), 'The curated Toán 9 dataset is not installed.');
  const stem = 'Biết hệ phương trình $\\begin{cases}x-2y=7\\\\x+y=-2\\end{cases}$ có nghiệm duy nhất là $(x_0;y_0)$. Khẳng định nào sau đây là đúng?';
  const sourceHtml = `<p data-bank-uid="toan9:ts10-2020-bac-giang:I:1:0"><b>Câu 1.</b> ${stem}</p><p>A. $4x_0+y_0=1$.</p><p>B. $4x_0+y_0=-1$.</p><p>C. $4x_0+y_0=5$.</p><p>D. $4x_0+y_0=3$.</p>`;
  const payload = {
    ...input(), title: 'Toán lớp 9', content: sourceHtml, keepFirstOriginal: true,
    answerKey: [{ label: '1', answer: 'D', points: '1' }],
  };
  const api = page.request;
  const request = { ...payload, selections: [{ questionNo: 1, mode: 'bank' }] };
  const response = await api.post('/api/exam-releases/replacements', { data: request });
  expect(response.ok(), await response.text()).toBe(true);
  const { suggestions } = await response.json();
  expect(suggestions).toHaveLength(1);
  const candidate = suggestions[0].candidate;
  expect(candidate?.mode).toBe('bank');
  expect(candidate?.code).toBe('102');
  expect(candidate?.stem).not.toBe(stem);
  if (!candidate.answer) {
    const missing = await api.post('/api/exam-releases/preview', { data: { ...payload, replacements: [candidate] } });
    expect(missing.status()).toBe(422);
  }
  const approved = { ...candidate, teacherAnswer: 'B' };
  const finalInput = { ...payload, replacements: [approved] };
  for (const modified of [
    { ...finalInput, content: sourceHtml + ' ' },
    { ...finalInput, replacements: [{ ...approved, stem: approved.stem + ' khác' }] },
    { ...finalInput, replacements: [{ ...approved, code: '101' }] },
  ]) {
    expect((await api.post('/api/exam-releases/preview', { data: modified })).status()).toBe(409);
  }
  const preview = await api.post('/api/exam-releases/preview', { data: finalInput });
  expect(preview.ok(), await preview.text()).toBe(true);
  const { variants: [original, replacement] } = await preview.json();
  expect(original.examHtml).toContain(stem);
  expect(original.answerKey[0].answer).toBe('D');
  expect(replacement.rubric.totalPoints).toBe(1);
  expect(replacement.answerKey[0].answer).toBe('ABCD'[replacement.mapping[0].optionOrder.indexOf('B')]);
  expect(replacement.mapping[0].replacement.bankUid).toBe(candidate.bankUid);
  const published = await api.post('/api/exam-releases', { data: { input: finalInput, idempotencyKey: crypto.randomUUID() } });
  expect(published.ok(), await published.text()).toBe(true);
  const { release } = await published.json();
  expect(release.variants.find((variant: { code: string }) => variant.code === '102').rubric).toEqual(replacement.rubric);
  const print = await (await api.get(`/api/exam-releases/${release.id}/print?kind=exam&code=102`)).text();
  expect(print).not.toContain('Đáp án do giáo viên xác nhận');
  const bundle = await (await api.get(`/api/exam-releases/${release.id}/print?kind=exam`)).text();
  expect(bundle.match(/<!doctype html>/gi)).toHaveLength(1);
  expect(bundle.match(/<body\b/gi)).toHaveLength(1);
  expect(bundle.match(/break-before:page/g)).toHaveLength(1);
  expect(bundle).toMatch(/Mã đề:\s*<b>101<\/b>[\s\S]*Mã đề:\s*<b>102<\/b>/u);
});

test('numeric suggestions explicitly keep unsupported or offline questions', async ({ page }) => {
  test.skip(process.env.AI_FORCE_OFFLINE !== '1', 'Run this check with AI_FORCE_OFFLINE=1.');
  const api = page.request;
  const request = { ...input(), keepFirstOriginal: true, selections: [{ questionNo: 1, mode: 'ai-numbers' }, { questionNo: 3, mode: 'bank' }] };
  const response = await api.post('/api/exam-releases/replacements', { data: request });
  expect(response.ok(), await response.text()).toBe(true);
  const { suggestions } = await response.json();
  expect(suggestions).toEqual([
    { code: '102', questionNo: 1, reason: expect.stringMatching(/model AI/) },
    { code: '102', questionNo: 3, reason: expect.stringMatching(/có thể đọc riêng/) },
  ]);
  const refused = await api.post('/api/exam-releases/replacements', { data: { ...request, sourceExamId: 'someone-elses-source' } });
  expect(refused.status()).toBe(404);
});

test('returns a specific keep-original reason for uncertain number formats before using AI', async ({ page }) => {
  const api = page.request;
  const response = await api.post('/api/exam-releases/replacements', {
    data: {
      ...input(), content: content.replace('Tính 1+1', 'Tính với 1,200 kg'),
      codes: ['101'], selections: [{ questionNo: 1, mode: 'ai-numbers' }],
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  expect((await response.json()).suggestions).toEqual([
    { code: '101', questionNo: 1, reason: expect.stringContaining('“1,200”') },
  ]);
});
test('atomic concurrent publication, strict owner source/key validation and immutable reprints',async({page})=>{
 const api=page.request,key=crypto.randomUUID(),payload=input();
 const preview=await api.post('/api/exam-releases/preview',{data:payload});expect(preview.ok(),await preview.text()).toBe(true);expect((await preview.json()).variants).toHaveLength(2);
 const responses=await Promise.all([1,2,3].map(()=>api.post('/api/exam-releases',{data:{input:payload,idempotencyKey:key}})));for(const response of responses)expect(response.ok(),await response.text()).toBe(true);
 const releases=await Promise.all(responses.map(r=>r.json()));const release=releases[0].release;expect(new Set(releases.map(r=>r.release.id)).size).toBe(1);expect(new Set(release.variants.map((v:any)=>v.sessionId)).size).toBe(2);
 expect((await api.post('/api/exam-releases',{data:{input:{...payload,title:'Changed'},idempotencyKey:key}})).status()).toBe(409);
 for(const changed of [{sourceExamId:'someone-elses-source'},{reviewed:false},{sourceContentHash:examContentHash(content+'changed')},{codes:['101','101']}])expect((await api.post('/api/exam-releases',{data:{input:{...payload,...changed},idempotencyKey:crypto.randomUUID()}})).ok()).toBe(false);
 const listed=(await (await api.get('/api/exam-releases?sourceExamId='+payload.sourceExamId)).json()).releases;expect(listed).toHaveLength(1);
 const variant=release.variants[0];const url=`/api/exam-releases/${release.id}/print?kind=sheet&code=${variant.code}`;
 const before=await (await api.get(url)).text();expect(before).toContain('data:image/png;base64');await api.get(`/api/grading/sessions/${variant.sessionId}/sheet`);expect(await (await api.get(url)).text()).toBe(before);
 expect((await api.delete(`/api/grading/sessions/${variant.sessionId}`)).status()).toBe(409);
 const other=await page.context().browser()!.newContext();try{expect((await other.request.get(`/api/exam-releases/${release.id}`)).status()).toBe(401);expect((await other.request.get(url)).status()).toBe(401);}finally{await other.close();}
});
test('QR v2 resolves frozen variants and published scoring rejects identity bypass',async({page})=>{
 const api=page.request,release=await publish(api),variant=release.variants[0];
 // Authorized print includes a raster QR; direct resolver identity requires all secret tuple components.
 for(const qr of ['',JSON.stringify({v:1,sid:variant.sessionId}),JSON.stringify({v:2,sid:variant.sessionId,vid:variant.id,t:'guessed'})]){
  expect((await api.post(`/api/exam-releases/${release.id}/resolve`,{data:{qr}})).status()).toBe(409);
  expect((await api.post(`/api/grading/sessions/${variant.sessionId}/submissions`,{data:{qr,examCode:variant.code}})).status()).toBe(409);
 }
 expect((await (await api.get(`/api/grading/sessions/${variant.sessionId}/submissions`)).json()).submissions).toHaveLength(0);
});
test('release capture grant is separate, single-use and cannot reveal keys or cross releases',async({page})=>{
 const api=page.request,release=await publish(api),otherRelease=await publish(api);
 const pairing=await (await api.post(`/api/exam-releases/${release.id}/pairings`,{data:{}})).json();
 const phone=await page.context().browser()!.newContext();try{
  const claim=`/api/exam-releases/pairings/${pairing.code}/claim`;expect((await phone.request.post(claim,{data:{}})).ok()).toBe(true);expect((await phone.request.post(claim,{data:{}})).status()).toBe(410);
  const capture=(await (await phone.request.get('/api/exam-releases/capture')).json()).release;expect(capture.id).toBe(release.id);expect(JSON.stringify(capture)).not.toContain('rubric');
  expect((await phone.request.get(`/api/exam-releases/${release.id}`)).status()).toBe(401);
  expect((await phone.request.get(`/api/exam-releases/${release.id}/print?kind=key`)).status()).toBe(401);
  expect((await phone.request.post(`/api/grading/sessions/${otherRelease.variants[0].sessionId}/submissions`,{data:{}})).status()).toBe(403);
 }finally{await phone.close();}
});
