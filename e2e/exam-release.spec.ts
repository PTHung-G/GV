import { test, expect } from "@playwright/test";
import { signInWithDocuments } from "./document-fixture";
test("teacher reviews legacy key, previews multiple codes and publishes an immutable re-openable print bundle", async ({
  page,
}) => {
  await signInWithDocuments(page);
  await page.goto("/doc/mau-de-toan-9-20-cau");
  await page
    .getByRole("button", { name: "Tải đề", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Tạo bộ mã đề", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Số mã đề").selectOption("2");
  await dialog.getByRole("button", { name: "Xem trước 2 mã đề" }).click();
  await dialog.getByRole("button", { name: "Đáp án và chấm bài" }).click();
  await dialog
    .getByRole("checkbox", { name: /Tôi đã đối chiếu barem cũ/ })
    .check();
  await dialog.getByRole("button", { name: "Xem trước mã đề kèm đáp án" }).click();
  await expect(dialog.getByRole("button", { name: "Tải đáp án PDF" })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Mã 101", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Mã 102", exact: true }),
  ).toBeVisible();
  const frame = page.frameLocator('iframe[title="Xem trước mã đề"]');
  await expect(frame.locator("body")).toContainText("Mã đề 101");
  await expect(frame.locator("body")).not.toContainText("HƯỚNG DẪN CHẤM");
  await dialog.getByRole("button", { name: "Mã 102", exact: true }).click();
  await expect(frame.locator("body")).toContainText("Mã đề 102");
  const [keyDownload] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Tải đáp án PDF" }).click(),
  ]);
  expect(keyDownload.suggestedFilename()).toMatch(/Đáp án bộ mã đề\.pdf$/);
  await dialog.getByRole("button", { name: "Đối chiếu", exact: true }).click();
  await dialog.getByLabel("Đối chiếu câu gốc").selectOption("1");
  await expect(dialog.getByText(/Mã 101 ·/)).toBeVisible();
  await expect(dialog.getByText(/Mã 102 ·/)).toBeVisible();
  const publish = dialog.getByRole("button", {
    name: "Chốt bộ in & tạo đợt chấm",
  });
  await expect(publish).toBeDisabled();
  await dialog
    .getByRole("checkbox", { name: /Tôi đã rà soát tất cả mã/ })
    .check();
  await publish.click();
  await expect(dialog.getByText(/Đã chốt bộ in:/)).toBeVisible({
    timeout: 20000,
  });
  await dialog.getByRole("link", { name: "Mở bộ in & chụp chấm" }).click();
  await expect(page).toHaveURL(/\/exam-releases\/[^/]+$/);
  await expect(
    page.getByRole("heading", { name: "Chụp chấm nhiều mã đề" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Mã 101 — xem & duyệt điểm" }),
  ).toBeVisible();
  await page.getByLabel("Loại bản in").selectOption("sheet");
  const stored = page.frameLocator('iframe[title="Bản in bất biến"]');
  await expect(stored.locator(".bubble").first()).toBeVisible();
  await expect(stored.locator("body")).toContainText("101");
  await expect(stored.locator("body")).toContainText("102");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Chụp chấm nhiều mã đề" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("creates a student paper without a barem and keeps publication unavailable", async ({
  page,
}) => {
  await signInWithDocuments(page);
  await page.goto("/doc/demo-de-giua-ky-toan-9");
  await page
    .getByRole("button", { name: "Tải đề", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Tạo bộ mã đề", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Chưa có đáp án liên kết/)).toBeHidden();
  await expect(dialog.getByLabel("Các mã đề")).toBeHidden();
  const count = dialog.getByLabel("Số mã đề");
  await expect(count).toHaveValue("4");
  await count.press("Space");
  await expect.poll(() => count.evaluate(select => select.matches(":open"))).toBe(true);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(count).toHaveValue("4");
  await expect(count).toBeFocused();
  await dialog.getByRole("button", { name: "Xem trước 4 mã đề" }).click();
  await expect(dialog.getByRole("button", { name: "Mã 101", exact: true })).toBeVisible();
  const [pdf, pdfRequest] = await Promise.all([
    page.waitForEvent("download"),
    page.waitForRequest("**/api/editor/export-pdf"),
    dialog.getByRole("button", { name: "Tải đề", exact: true }).click(),
  ]);
  expect(pdf.suggestedFilename()).toMatch(/Bộ mã đề\.pdf$/);
  expect(await pdf.failure()).toBeNull();
  const pdfHtml = pdfRequest.postDataJSON().html as string;
  for (const code of ["101", "102", "103", "104"]) expect(pdfHtml).toContain(`Mã đề ${code}`);
  expect(pdfHtml.match(/class="page-break"/g)).toHaveLength(3);
  expect(pdfHtml).not.toContain("HƯỚNG DẪN CHẤM");
  const [word] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Word cả bộ đề", exact: true }).click(),
  ]);
  expect(word.suggestedFilename()).toMatch(/\.docx$/);
  expect(await word.failure()).toBeNull();
  await dialog.getByRole("button", { name: "Đáp án và chấm bài" }).click();
  await expect(dialog.getByText(/Chưa có đáp án liên kết/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Xem trước mã đề kèm đáp án" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Đáp án và chấm bài" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByLabel("Số mã đề").selectOption("1");
  await expect(dialog.getByRole("button", { name: "Tải đề", exact: true })).toBeHidden();
  await dialog.getByRole("button", { name: "Xem trước 1 mã đề" }).click();
  await expect(dialog.getByRole("button", { name: "Tải đề", exact: true })).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Mã 101", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Mã 102", exact: true })).toBeHidden();
  await page
    .getByRole("button", { name: "Xuất đề gốc" })
    .click();
  await expect(
    page.frameLocator('iframe[title="Xem trước bản in"]').locator("body"),
  ).toContainText("Căn bậc hai");
});

test("reviewing replacements requires an answer and a separate decision for each code", async ({ page }) => {
  await signInWithDocuments(page);
  const posted: Array<{ replacements?: Array<{ code: string; teacherAnswer: string }> }> = [];
  await page.route("**/api/exam-releases/replacements", route => route.fulfill({ json: {
    suggestions: [
      { code: "101", questionNo: 1, candidate: {
        code: "101", questionNo: 1, mode: "bank", stem: "Căn bậc hai số học của 64 là",
        options: ["6", "7", "8", "9"], answer: "", explanation: "", bankUid: "fixture", proof: "x".repeat(43),
      } },
      { code: "102", questionNo: 1, candidate: {
        code: "102", questionNo: 1, mode: "bank", stem: "Căn bậc hai số học của 49 là",
        options: ["6", "7", "8", "9"], answer: "", explanation: "", bankUid: "fixture-2", proof: "x".repeat(43),
      } },
    ],
  } }));
  await page.route("**/api/exam-releases/preview", route => {
    posted.push(route.request().postDataJSON());
    return route.fulfill({ json: { variants: [], warnings: [], questions: [], algorithmVersion: 1 } });
  });
  await page.goto("/doc/demo-de-giua-ky-toan-9");
  await page.getByRole("button", { name: "Tải đề", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Tạo bộ mã đề", exact: true }).click();
  await dialog.getByRole("button", { name: "Chỉnh cách trộn" }).click();
  await dialog.getByLabel("Các mã đề").fill("101, 102");
  await dialog.getByText("Câu thay thế", { exact: true }).click();
  await dialog.getByLabel("Cách thay Phần 1 · Câu 1", { exact: true }).selectOption("bank");
  const build = dialog.getByRole("button", { name: /Xem trước \d+ mã đề/ });
  await expect(build).toBeDisabled();
  await dialog.getByRole("button", { name: "Tìm và kiểm tra câu", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Duyệt câu thay thế", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Dùng câu thay" })).toBeDisabled();
  await dialog.getByLabel("Đáp án Phần 1 · Câu 1 mã 101").selectOption("C");
  await dialog.getByRole("button", { name: "Dùng câu thay" }).click();
  await expect(build).toBeDisabled();
  await dialog.getByRole("button", { name: "Mã 102", exact: true }).click();
  await dialog.getByRole("button", { name: "Giữ câu gốc", exact: true }).click();
  await expect(build).toBeEnabled();
  await build.click();
  await expect.poll(() => posted[0]?.replacements?.map(row => [row.code, row.teacherAnswer])).toEqual([["101", "C"]]);
});

test("changing codes while suggestions are running discards the old result", async ({ page }) => {
  await signInWithDocuments(page);
  let releaseFirstResponse!: () => void;
  const firstResponse = new Promise<void>(resolve => { releaseFirstResponse = resolve; });
  await page.route("**/api/exam-releases/replacements", async route => {
    const code = route.request().postDataJSON().codes[0];
    if (code === "101") await firstResponse;
    await route.fulfill({ json: {
      suggestions: [{ code, questionNo: 1, reason: code === "101" ? "Gợi ý thuộc cấu hình cũ." : "Lượt mới giữ câu gốc." }],
    } }).catch(() => {});
  });
  await page.goto("/doc/demo-de-giua-ky-toan-9");
  await page.getByRole("button", { name: "Tải đề", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Tạo bộ mã đề", exact: true }).click();
  await dialog.getByRole("button", { name: "Chỉnh cách trộn" }).click();
  const codes = dialog.getByLabel("Các mã đề");
  await codes.fill("101, 102");
  await dialog.getByText("Câu thay thế", { exact: true }).click();
  await dialog.getByLabel("Cách thay Phần 1 · Câu 1", { exact: true }).selectOption("bank");
  const search = dialog.getByRole("button", { name: "Tìm và kiểm tra câu", exact: true });
  await Promise.all([page.waitForRequest("**/api/exam-releases/replacements"), search.click()]);
  await codes.fill("201, 202");
  try {
    await expect(search).toBeEnabled();
    await search.click();
    await expect(dialog.getByText("Lượt mới giữ câu gốc.")).toBeVisible();
  } finally {
    releaseFirstResponse();
  }
  await expect(dialog.getByRole("button", { name: "Mã 201", exact: true })).toBeVisible();
  await expect(dialog.getByText("Gợi ý thuộc cấu hình cũ.")).toHaveCount(0);
});
