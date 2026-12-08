import { test, expect } from "@playwright/test";
import {
  formats,
  sample,
  validActivity,
  isCorrect,
  playIssue,
} from "../lib/games/activity";
import { signInWithDocuments } from "./document-fixture";
const example = {
  format: "tiles",
  title: "Ôn tập cùng lớp",
  questions: [sample[0]],
} as const;
test("kiểm tra bộ câu và chặng trước khi tổ chức", () => {
  expect(
    isCorrect({ prompt: "?", choices: ["Đỏ", "Xanh"], answer: "B" }, "xanh"),
  ).toBe(true);
  expect(validActivity({ ...example, questions: [] })).toBe(false);
  expect(
    validActivity({ ...example, legs: [{ name: "A", format: "race" }] }),
  ).toBe(false);
  expect(
    playIssue(
      {
        ...example,
        questions: [{ ...sample[0], answer: "Đáp án ngoài danh sách" }],
      },
      true,
    ),
  ).toBeTruthy();
});
test("thư viện, soạn từ văn bản và chơi hết ván trên điện thoại", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto("/games");
  await expect(
    page.getByRole("button", { name: "Dùng mẫu", exact: true }),
  ).toHaveCount(formats.length + 3);
  await page.getByRole("textbox", { name: "Tìm trò chơi" }).fill("Lật ô");
  await page.getByRole("button", { name: "Dùng mẫu", exact: true }).click();
  await page.getByRole("button", { name: "Nhập từ nguồn" }).click();
  await page
    .getByPlaceholder("Thủ đô của Nhật Bản là gì? | Tokyo")
    .fill("Thủ đô Nhật Bản? | Tokyo");
  await page.getByRole("button", { name: "Thay bộ câu hiện tại" }).click();
  await expect(
    page.getByRole("button", { name: "Câu hỏi · 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Chơi thử", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "01", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Thủ đô Nhật Bản?" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Xem đáp án" }).click();
  await expect(dialog.getByText("Tokyo", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Đội 1 đúng +1" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Đội 1 chiến thắng" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("mở các mẫu với cơ chế chơi riêng", async ({ page }) => {
  await page.goto("/games");
  for (const format of formats) {
    await page
      .getByRole("button", { name: "Chơi thử " + format.name, exact: true })
      .click();
    const stage = page.getByRole("dialog");
    await expect(stage).toBeVisible();
    if (format.id === "wheel") {
      await stage.getByRole("button", { name: "Quay vòng" }).click();
      await expect(
        stage.getByRole("button", { name: "Xem đáp án" }),
      ).toBeVisible();
    }
    if (format.id === "pairs") {
      await stage.getByRole("button", { name: "01", exact: true }).click();
      await stage.getByRole("button", { name: "02", exact: true }).click();
      await expect(
        stage.getByRole("button", { name: /Đúng một cặp|Chưa khớp/ }),
      ).toBeVisible();
    }
    if (format.id === "bingo") {
      await stage.getByRole("button", { name: "Rút câu hỏi" }).click();
      await stage.getByRole("button", { name: "Đối chiếu đáp án" }).click();
      await stage.getByRole("button", { name: "Chốt ván Bingo" }).click();
      await expect(
        stage.getByText("Đã hoàn thành", { exact: true }),
      ).toBeVisible();
    }
    if (
      format.id === "letters" ||
      format.id === "sequence" ||
      format.id === "listening" ||
      format.id === "expedition"
    ) {
      await stage.getByRole("button", { name: "Mở câu hỏi" }).click();
      if (format.id === "letters")
        await stage.getByRole("button", { name: "Gợi ý một chữ" }).click();
      if (format.id === "sequence")
        await expect(stage.getByText("Chọn mảnh đầu tiên")).toBeVisible();
      if (format.id === "listening")
        await stage.getByRole("button", { name: "Mở lời câu hỏi" }).click();
      await stage.getByRole("button", { name: "Xem đáp án" }).click();
      await expect(
        stage.getByText("Sao Thủy", { exact: true }).last(),
      ).toBeVisible();
    }
    await stage.press("Escape");
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page
    .getByRole("button", { name: "Chơi thử Đố vui cá nhân", exact: true })
    .click();
  const phone = page.getByRole("dialog", { name: "Chơi thử trên điện thoại" });
  await phone.getByRole("button", { name: /B.*Sao Thủy/ }).click();
  await phone.getByRole("button", { name: "Gửi đáp án" }).click();
  await expect(phone.getByText("Trả lời đúng")).toBeVisible();
  expect(
    await phone.evaluate((dialog) => {
      const contents = dialog.querySelector(".phone-trial")!;
      return (
        dialog.scrollWidth <= dialog.clientWidth &&
        contents.scrollWidth <= contents.clientWidth
      );
    }),
  ).toBe(true);
});
test("đề đã lưu, trò riêng, cộng đồng và phòng chơi hai thiết bị", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await signInWithDocuments(page);
  await page.goto("/games?doc=demo-de-giua-ky-toan-9");
  await expect(
    page.getByRole("button", { name: "Thay bộ câu hiện tại (5)" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Thay bộ câu hiện tại (5)" }).click();
  await expect(
    page.getByRole("button", { name: "Câu hỏi · 5", exact: true }),
  ).toBeVisible();
  const { id } = await (
    await page.request.post("/api/games", {
      data: { activity: example, action: "save" },
    })
  ).json();
  expect(id).toBeTruthy();
  const student = await browser.newContext({
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 390, height: 844 },
  });
  try {
    const gallery = () =>
      student.request.get("/api/games?scope=community").then((r) => r.json());
    expect(
      (await gallery()).games.some((g: { id: string }) => g.id === id),
    ).toBe(false);
    await page.request.post("/api/games", {
      data: { id, activity: example, action: "publish" },
    });
    expect(
      (await gallery()).games.some((g: { id: string }) => g.id === id),
    ).toBe(true);
    const { code } = await (
      await page.request.post("/api/games/rooms", {
        data: { action: "create", activity: example },
      })
    ).json();
    expect(code).toMatch(/^\d{6}$/);
    await page.goto("/games/join?host=1&code=" + code);
    const phone = await student.newPage();
    await phone.goto("/games/join?code=" + code);
    await phone.getByLabel("Tên hiển thị").fill("Minh");
    await phone.getByRole("button", { name: "Tham gia" }).click();
    await expect(page.getByText("1 học sinh", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Xem danh sách" }).click();
    await expect(page.getByText("Minh", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await phone.getByRole("button", { name: /B.*Sao Thủy/ }).click();
    await phone.route("**/api/games/rooms", async (route) => {
      if (
        route.request().method() === "POST" &&
        route.request().postDataJSON().action === "answer"
      ) {
        await route.fetch();
        await route.abort("internetdisconnected");
      } else await route.continue();
    });
    await phone.getByRole("button", { name: "Gửi đáp án" }).click();
    await expect(phone.getByText(/Đã gửi · Sao Thủy/)).toBeVisible();
    await phone.reload();
    await expect(phone.getByText(/Đã gửi · Sao Thủy/)).toBeVisible();
    const token = await phone.evaluate(
      (code) => sessionStorage.getItem("game-player:" + code)!,
      code,
    );
    const view = await (
      await student.request.get("/api/games/rooms?code=" + code, {
        headers: { "x-player-token": token },
      })
    ).json();
    expect(view.question.answer).toBeUndefined();
    expect(
      (
        await student.request.post("/api/games/rooms", {
          headers: { "x-player-token": token },
          data: { action: "answer", round: 0, code, answer: "Sao Thủy" },
        })
      ).status(),
    ).toBe(200);
    await expect(
      page.getByText("1/1 đã trả lời", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Khóa lượt", exact: true }).click();
    await expect(phone.getByText(/Đã khóa lượt/)).toBeVisible();
    await page.reload();
    await page
      .getByRole("button", { name: "Hiện đáp án", exact: true })
      .click();
    await page.getByRole("button", { name: "Xem kết quả" }).click();
    await expect(
      phone.getByRole("heading", { name: "Kết quả lớp học" }),
    ).toBeVisible();
    await expect(phone.getByText(/1 điểm/)).toBeVisible();
  } finally {
    await student.close();
  }
});

test("bình chọn ẩn danh và bấm chuông chỉ trao quyền cho một người", async ({
  request,
}) => {
  const reg = await request.post("/api/auth/register", {
    data: {
      name: "Giáo viên",
      email: "game-modes-" + crypto.randomUUID() + "@example.test",
      password: "Fixture1234!",
    },
  });
  expect(reg.ok()).toBe(true);
  for (const mode of ["poll", "buzzer"]) {
    const code = (
      await (
        await request.post("/api/games/rooms", {
          data: { action: "create", mode, activity: example },
        })
      ).json()
    ).code;
    const post = (
      action: string,
      data: Record<string, unknown> = {},
      token = "",
    ) =>
      request.post("/api/games/rooms", {
        headers: { "x-player-token": token },
        data: { action, code, ...data },
      });
    const one = (await (await post("join", { name: "Lan" })).json()).token;
    const two = (await (await post("join", { name: "Nam" })).json()).token;
    expect((await post("advance", { round: -1, phase: "lobby" })).ok()).toBe(
      true,
    );
    if (mode === "buzzer") {
      expect((await post("enable_buzz", { round: 0 })).ok()).toBe(true);
      const replies = await Promise.all(
        [one, two].map((t) => post("buzz", { round: 0 }, t)),
      );
      expect(replies.map((r) => r.status()).sort()).toEqual([200, 409]);
      const winner = replies[0].ok() ? one : two;
      expect(
        (
          await post(
            "answer",
            { round: 0, answer: "Sao Thủy" },
            winner === one ? two : one,
          )
        ).status(),
      ).toBe(409);
      expect(
        (await post("answer", { round: 0, answer: "Sao Thủy" }, winner)).ok(),
      ).toBe(true);
    } else {
      await Promise.all(
        [one, two].map((t) =>
          post("answer", { round: 0, answer: "Sao Kim" }, t),
        ),
      );
      await post("advance", { round: 0, phase: "open" });
      const view = await (
        await request.get("/api/games/rooms?code=" + code, {
          headers: { "x-player-token": one },
        })
      ).json();
      expect(
        view.tally.find((v: { choice: string }) => v.choice === "Sao Kim")
          .count,
      ).toBe(2);
      expect(view.players.every((p: { score: number }) => p.score === 0)).toBe(
        true,
      );
    }
  }
});

test("AI tạo hoạt động nhiều chặng và tính credit trên dịch vụ mô phỏng", async ({
  page,
}) => {
  test.skip(
    process.env.AI_BASE_URL !== "http://127.0.0.1:32191/v1" ||
      !process.env.EXAM_SYNC_TEST_PORT,
    "Cần DB và dịch vụ AI mô phỏng cục bộ",
  );
  const { createServer } = await import("node:http");
  const activity = {
    title: "Ôn tập nhiều chặng",
    questions: sample.slice(0, 4),
    legs: [
      { name: "Khởi động", format: "tiles", instruction: "Chọn ô để trả lời." },
      {
        name: "Về đích",
        format: "race",
        instruction: "Từng đội giải câu hỏi.",
      },
    ],
  };
  const provider = createServer((req, res) => {
    req.resume();
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        model: "local-game-fixture",
        choices: [{ message: { content: JSON.stringify(activity) } }],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 150,
          total_tokens: 250,
        },
      }),
    );
  });
  await new Promise<void>((ok, fail) => {
    provider.once("error", fail);
    provider.listen(32191, "127.0.0.1", ok);
  });
  try {
    await signInWithDocuments(page);
    const balance = async () =>
      (await (await page.request.get("/api/auth/me")).json()).user.credits;
    const before = await balance();
    await page.goto("/games");
    await expect(
      page.getByRole("button", { name: /Fixture Teacher/ }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Soạn với AI", exact: true })
      .click();
    await page
      .getByLabel("Thầy cô muốn lớp ôn gì?")
      .fill("Tạo hai chặng ôn khoa học");
    await page.getByRole("button", { name: "Soạn bộ câu mới" }).click();
    await expect(page.getByText("Kịch bản · 2 chặng")).toBeVisible({
      timeout: 20000,
    });
    expect(before - (await balance())).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Lưu trò", exact: true }).click();
    await expect(page.getByText("Đã lưu vào Trò của tôi.")).toBeVisible();
    await page.getByRole("button", { name: "Chơi thử", exact: true }).click();
    await expect(
      page.getByRole("dialog").getByText("Chọn ô để trả lời."),
    ).toBeVisible();
  } finally {
    provider.closeAllConnections();
    await new Promise<void>((ok) => provider.close(() => ok()));
  }
});

test("40 học sinh gửi cùng lúc, phòng khóa chính xác và tổng kết đủ hai câu", async ({
  request,
}) => {
  test.setTimeout(90000);
  const user = await request.post("/api/auth/register", {
    data: {
      name: "Giáo viên",
      email: "game-class-" + crypto.randomUUID() + "@example.test",
      password: "Fixture1234!",
    },
  });
  expect(user.ok()).toBe(true);
  const api = "/api/games/rooms";
  const requestId = crypto.randomUUID();
  const create = () =>
    request
      .post(api, {
        data: {
          action: "create",
          requestId,
          activity: { ...example, questions: sample.slice(0, 2) },
        },
      })
      .then((r) => r.json());
  const first = await create(),
    retry = await create(),
    code = first.code;
  expect(retry.code).toBe(code);
  const post = (action: string, data: Record<string, unknown>, player = "") =>
    request.post(api, {
      headers: { "x-player-token": player },
      data: { action, code, ...data },
    });
  const students = await Promise.all(
    Array.from({ length: 40 }, async (_, i) => {
      const res = await post("join", {
        name: "Học sinh " + i,
        identity: crypto.randomUUID(),
      });
      expect(res.ok(), await res.text()).toBe(true);
      return (await res.json()).token as string;
    }),
  );
  const host = () =>
    request.get(api + "?host=1&code=" + code).then((r) => r.json());
  expect((await host()).playerCount).toBe(40);
  expect((await post("advance", { phase: "lobby", round: -1 })).ok()).toBe(
    true,
  );
  for (let round = 0; round < 2; round++) {
    await Promise.all(
      students.map(async (token, i) => {
        const answer =
          round === 0 ? (i < 30 ? "Sao Thủy" : "Sao Kim") : "Lực hấp dẫn";
        expect((await post("answer", { round, answer }, token)).ok()).toBe(
          true,
        );
      }),
    );
    const live = await host();
    expect(live.responses).toBe(40);
    expect(live.question.answer).toBeUndefined();
    const projector = await request
      .get(api + "?code=" + code + "&projection=" + live.projectionToken)
      .then((r) => r.json());
    expect(projector.players).toEqual([]);
    expect(projector.projectionToken).toBeUndefined();
    expect((await post("advance", { phase: "open", round })).ok()).toBe(true);
    expect(
      (
        await post("answer", { round, answer: "Sao Hỏa" }, students[0])
      ).status(),
    ).toBe(409);
    expect((await post("advance", { phase: "locked", round })).ok()).toBe(true);
    expect((await post("advance", { phase: "reveal", round })).ok()).toBe(true);
  }
  const end = await host();
  expect(
    end.summary.map((q: { responses: number; correct: number }) => [
      q.responses,
      q.correct,
    ]),
  ).toEqual([
    [40, 30],
    [40, 40],
  ]);
  const player = await request
    .get(api + "?code=" + code, { headers: { "x-player-token": students[39] } })
    .then((r) => r.json());
  expect(player.me).toMatchObject({ answered: 2, score: 1, missed: [0] });
  expect(player.players).toEqual([]);
});

test("mở từ canvas, giữ hình SVG và công thức đến sân khấu", async ({
  page,
}) => {
  await signInWithDocuments(page);
  const user = (await (await page.request.get("/api/auth/me")).json()).user;
  const library = await (await page.request.get("/api/documents")).json();
  const now = new Date().toISOString();
  const doc = {
    id: "fixture-game-geometry",
    title: "Tam giác lớp 7",
    subject: "toan",
    grade: 7,
    createdAt: now,
    updatedAt: now,
    content:
      '<p><b>Câu 1.</b> Tính $x+2$ theo hình vẽ.</p><figure><svg viewBox="0 0 100 80" width="100" height="80" xmlns="http://www.w3.org/2000/svg"><path d="M 10 70 L 50 10 L 90 70 Z" fill="none" stroke="#16818a"/></svg><figcaption>Tam giác ABC</figcaption></figure><p>Câu 2. Hai góc đáy của tam giác cân có bằng nhau không?</p>',
  };
  expect(
    (
      await page.request.put("/api/documents", {
        data: {
          ownerId: user.id,
          revision: library.revision,
          documents: [doc],
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/doc/" + doc.id);
  await page
    .locator("#doc-surface > p")
    .filter({ hasText: "theo hình vẽ" })
    .evaluate((question) => {
      const range = document.createRange();
      range.selectNodeContents(question);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    });
  await page.getByRole("button", { name: "Tuỳ chọn tài liệu" }).click();
  await page.getByRole("button", { name: "Tạo trò từ đề này" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("checkbox").nth(0)).toBeChecked();
  await expect(page.getByRole("checkbox").nth(1)).not.toBeChecked();
  await page.getByRole("button", { name: "Chơi thử câu đã chọn" }).click();
  const stage = page.getByRole("dialog", { name: "Màn hình trình chiếu" });
  await stage.getByRole("button", { name: "01", exact: true }).click();
  await expect(stage.locator("math")).toBeVisible();
  const figure = stage.getByRole("img", { name: "Tam giác ABC" });
  await expect(figure).toBeVisible();
  expect(
    await figure.evaluate(
      (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
    ),
  ).toBe(true);
  await stage.getByRole("button", { name: "Phóng to Tam giác ABC" }).click();
  await expect(
    page.getByRole("dialog", { name: "Hình minh họa" }),
  ).toBeVisible();
});

test("exact decimal equivalence preserves text, identifiers and option identity", () => {
  const q = { prompt: "Nhập giá trị", choices: [] };
  expect(isCorrect({ ...q, answer: "0,5" }, "0.500")).toBe(true);
  expect(isCorrect({ ...q, answer: "−12,50" }, "-12.5")).toBe(true);
  expect(isCorrect({ ...q, answer: "0" }, "−.000")).toBe(true);
  expect(isCorrect({ ...q, answer: "0,5" }, "1,5")).toBe(false);
  expect(isCorrect({ ...q, answer: "0012" }, "12")).toBe(false);
  expect(isCorrect({ ...q, answer: "0,5 cm" }, "0.5 cm")).toBe(false);
  expect(isCorrect({ ...q, answer: "B", choices: ["0,5", "0.5"] }, "0,5")).toBe(
    false,
  );
  expect(
    isCorrect(
      { ...q, answer: "100000000000000000001" },
      "100000000000000000000",
    ),
  ).toBe(false);
});

test("saving a published game keeps public snapshot until explicit update", async ({
  page,
  browser,
}) => {
  await signInWithDocuments(page);
  const created = await page.request.post("/api/games", {
    data: {
      action: "publish",
      activity: { ...example, source: "Tên tài liệu riêng" },
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id } = await created.json();
  const guest = await browser.newContext({ baseURL: "http://127.0.0.1:3100" });
  const publicItem = () =>
    guest.request.get("/api/games?scope=community&id=" + id);
  try {
    await page.goto("/games");
    await page
      .getByRole("button", { name: "Trò của tôi", exact: true })
      .click();
    await page
      .locator("article")
      .filter({ hasText: example.title })
      .getByRole("button", { name: "Mở hoạt động" })
      .click();
    await page
      .getByRole("textbox", { name: "Tên hoạt động" })
      .fill("Bản chỉnh sửa riêng");
    await page.getByRole("button", { name: "Lưu trò", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Đã lưu bản riêng" }),
    ).toBeVisible();
    expect((await (await publicItem()).json()).activity).toMatchObject({
      title: example.title,
    });
    expect((await (await publicItem()).json()).activity.source).toBeUndefined();
    expect(
      (await (await page.request.get("/api/games?id=" + id)).json()).activity
        .title,
    ).toBe("Bản chỉnh sửa riêng");
    await page
      .getByRole("button", { name: "Cập nhật bản công khai", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Xác nhận cập nhật công khai", exact: true })
      .click();
    await expect(
      page.getByText("Đã cập nhật bản công khai.", { exact: true }),
    ).toBeVisible();
    expect((await (await publicItem()).json()).activity.title).toBe(
      "Bản chỉnh sửa riêng",
    );
    await page
      .getByRole("textbox", { name: "Tên hoạt động" })
      .fill("Nội dung chưa lưu");
    await page.getByRole("button", { name: "Gỡ chia sẻ", exact: true }).click();
    await expect(
      page.getByText("Đã gỡ trò khỏi thư viện cộng đồng.", { exact: true }),
    ).toBeVisible();
    expect((await publicItem()).status()).toBe(404);
    expect(
      (await (await page.request.get("/api/games?id=" + id)).json()).activity
        .title,
    ).toBe("Bản chỉnh sửa riêng");
    await expect(
      page.getByRole("textbox", { name: "Tên hoạt động" }),
    ).toHaveValue("Nội dung chưa lưu");
  } finally {
    await guest.close();
  }
});

test("buzzer deadline stops students while teacher can grade the assigned speaker", async ({
  page,
}) => {
  test.setTimeout(45000);
  await signInWithDocuments(page);
  const endpoint = "/api/games/rooms";
  const response = await page.request.post(endpoint, {
    data: {
      action: "create",
      mode: "buzzer",
      activity: { ...example, settings: { seconds: 15 } },
    },
  });
  const { code } = await response.json();
  const post = (
    action: string,
    data: Record<string, unknown> = {},
    token?: string,
  ) =>
    page.request.post(endpoint, {
      headers: token ? { "x-player-token": token } : {},
      data: { action, code, ...data },
    });
  const { token } = await (await post("join", { name: "Minh" })).json();
  expect((await post("advance", { round: -1, phase: "lobby" })).ok()).toBe(
    true,
  );
  expect((await post("enable_buzz", { round: 0 })).ok()).toBe(true);
  expect((await post("buzz", { round: 0 }, token)).ok()).toBe(true);
  await page.goto("/games/join?host=1&code=" + code);
  await expect(page.getByText("Hết giờ suy nghĩ", { exact: true })).toBeVisible(
    { timeout: 21000 },
  );
  expect(
    (await post("answer", { round: 0, answer: "Sao Thủy" }, token)).status(),
  ).toBe(409);
  expect(
    (
      await post("award_buzz", { round: 0, correct: true, recipient: "Khác" })
    ).status(),
  ).toBe(409);
  await page.getByRole("button", { name: "Khóa lượt", exact: true }).click();
  await page
    .getByRole("button", { name: "Chấm đúng (miệng)", exact: true })
    .click();
  await expect(
    page.getByText("Minh đã trả lời", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chấm đúng (miệng)", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Hiện đáp án", exact: true }).click();
  await page.getByRole("button", { name: "Xem kết quả", exact: true }).click();
  const end = await (
    await page.request.get(endpoint + "?code=" + code, {
      headers: { "x-player-token": token },
    })
  ).json();
  expect(end.me.score).toBe(1);
});

test("long projected question keeps controls in view and the mobile mode switch stays near play", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/games");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Lật ô bí mật", exact: true }),
    })
    .getByRole("button", { name: "Dùng mẫu" })
    .click();
  await page.getByRole("button", { name: "Nhập từ nguồn" }).click();
  await page
    .getByPlaceholder("Thủ đô của Nhật Bản là gì? | Tokyo")
    .fill(
      Array.from(
        { length: 24 },
        (_, i) =>
          "Dữ kiện " + (i + 1) + " bổ sung cho bài toán có nội dung dài.",
      ).join(" ") + " | Đáp án mẫu",
    );
  await page.getByRole("button", { name: "Thay bộ câu hiện tại" }).click();
  await page.getByRole("button", { name: "Chơi thử", exact: true }).click();
  const stage = page.getByRole("dialog");
  await stage.getByRole("button", { name: "01", exact: true }).click();
  await expect(
    stage.getByRole("button", { name: "Xem đáp án", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    stage.getByText("Đội 1", { exact: false }).last(),
  ).toBeInViewport();
  expect(
    await stage
      .locator("main")
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true);
  await stage.getByRole("button", { name: "Xem đáp án", exact: true }).click();
  await expect(
    stage.getByRole("button", { name: "Đội 1 đúng +1", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await stage.press("Escape");
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.getByLabel("Hình thức tham gia")).toBeInViewport({
    ratio: 1,
  });
  await page.getByLabel("Hình thức tham gia").selectOption("live");
  await expect(page.getByLabel("Cách trả lời trong phòng")).toBeInViewport({
    ratio: 1,
  });
  await page.getByLabel("Cách trả lời trong phòng").selectOption("buzzer");
  await expect(
    page.getByRole("heading", { name: "Bấm chuông", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mở phòng cho học sinh" }),
  ).toBeInViewport({ ratio: 1 });
  expect(
    await page
      .locator(".games-scroll")
      .evaluate((el) => el.scrollWidth === el.clientWidth),
  ).toBe(true);
});
