import { expect, test, type Locator, type Page } from "@playwright/test";
import { join } from "node:path";
import { correctChoice, sample } from "../lib/games/activity";

async function photo(page: Page, name: string, subject: Page | Locator = page) {
  const directory = process.env.GAME_ARENA_SCREENSHOTS;
  if (!directory) return;
  await page.evaluate(() => document.fonts.ready);
  await subject.screenshot({
    path: join(directory, name + ".png"),
    animations: "disabled",
  });
}

async function printStage(page: Page, name: string) {
  await page.goto("/games");
  await page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name, exact: true }) })
    .getByRole("button", { name: "Dùng mẫu" })
    .click();
  await page
    .getByRole("button", { name: "Chiếu cho lớp", exact: true })
    .click();
  return page.getByRole("dialog", {
    name: "Màn hình trình chiếu",
    exact: true,
  });
}

for (const [screen, viewport] of [
  ["man-chieu", { width: 1280, height: 720 }],
  ["dien-thoai", { width: 390, height: 844 }],
] as const) {
  test.describe(screen, () => {
    test.use({
      viewport,
      isMobile: screen === "dien-thoai",
      hasTouch: screen === "dien-thoai",
    });

    test("Bingo prints distinct sheets and keeps the called answers when the stage resumes", async ({
      page,
    }) => {
      await page.addInitScript(() => {
        Math.random = () => 0.9999;
      });
      const stage = await printStage(page, "Bingo đáp án");
      const sheets = await page.locator(".bingo-cells").allTextContents();
      expect(sheets).toHaveLength(12);
      expect(new Set(sheets).size).toBe(12);
      for (const [i, q] of sample.entries()) {
        await stage.getByRole("button", { name: "Rút câu hỏi" }).click();
        await stage.getByRole("button", { name: "Đối chiếu đáp án" }).click();
        if (!i) {
          await stage.getByText("Đáp án đã gọi", { exact: true }).click();
          await expect(stage.locator(".bingo-history")).toContainText(q.answer);
          await page.keyboard.press("Escape");
          await stage.getByRole("button", { name: "Tiếp tục chơi" }).click();
          await expect(stage.locator(".bingo-history")).toBeVisible();
          await expect(stage.locator(".bingo-history li")).toHaveCount(1);
        }
        if (i === 1) await photo(page, `bingo-${screen}`, stage);
      }
      await stage.getByRole("button", { name: "Chốt ván Bingo" }).click();
      await expect(stage.getByText("Cả lớp đã ôn 6 câu hỏi.")).toBeVisible();
    });

    test("pair matching remembers an open card and completes both boards", async ({
      page,
    }) => {
      await page.addInitScript(() => {
        Math.random = () => 0.9999;
      });
      const stage = await printStage(page, "Tìm cặp kiến thức");
      await stage.getByRole("button", { name: "01", exact: true }).click();
      await page.keyboard.press("Escape");
      await stage.getByRole("button", { name: "Tiếp tục chơi" }).click();
      await expect(
        stage.getByRole("button", { name: sample[0].prompt, exact: true }),
      ).toBeDisabled();
      await stage.getByRole("button", { name: "03", exact: true }).click();
      await stage.getByRole("button", { name: "Chưa khớp · Úp thẻ" }).click();
      for (const numbers of [
        ["01", "02", "03", "04", "05", "06", "07", "08"],
        ["01", "02", "03", "04"],
      ]) {
        for (const [i, number] of numbers.entries()) {
          await stage
            .getByRole("button", { name: number, exact: true })
            .click();
          if (numbers.length === 8 && i === 3)
            await photo(page, `tim-cap-${screen}`, stage);
          if (i % 2 === 1) {
            await stage
              .getByRole("button", { name: "Đúng một cặp · Tiếp tục" })
              .click();
            if (numbers.length === 8 && i === 3) {
              await expect(
                stage.getByText("Cặp 1", { exact: true }),
              ).toHaveCount(2);
              await expect(
                stage.getByText("Cặp 2", { exact: true }),
              ).toHaveCount(2);
              await photo(page, `tim-cap-${screen}`);
            }
          }
        }
      }
      await expect(stage.getByText("Cả lớp đã ôn 6 câu hỏi.")).toBeVisible();
    });

    test("listening keeps a three-line transcript and reveal control in view", async ({
      page,
    }) => {
      await page.goto("/games");
      await page
        .getByRole("article")
        .filter({
          has: page.getByRole("heading", {
            name: "Nghe và bắt từ",
            exact: true,
          }),
        })
        .getByRole("button", { name: "Dùng mẫu" })
        .click();
      const question =
        "Đọc kỹ thông tin sau.\nÁnh sáng truyền theo đường thẳng.\nKhi nào ta nhìn thấy vật?";
      await page.locator(".question-toggle").first().click();
      await page
        .getByRole("textbox", { name: "Câu hỏi", exact: true })
        .fill(question);
      await page
        .getByRole("button", { name: "Chiếu cho lớp", exact: true })
        .click();
      const stage = page.getByRole("dialog", {
        name: "Màn hình trình chiếu",
        exact: true,
      });
      await stage
        .getByRole("button", { name: "Mở câu hỏi", exact: true })
        .click();
      await stage.getByRole("button", { name: "Mở lời câu hỏi" }).click();
      const transcript = stage.locator(".listening-transcript");
      await expect(transcript).toContainText("Khi nào ta nhìn thấy vật?");
      await expect(transcript).toBeInViewport({ ratio: 1 });
      await expect(
        stage.getByRole("button", { name: "Xem đáp án", exact: true }),
      ).toBeInViewport({ ratio: 1 });
      await expect(stage.locator(".listening-wave")).toBeHidden();
      await photo(page, `nghe-ba-dong-${screen}`);
      await stage.getByRole("button", { name: "Ẩn lời câu hỏi" }).click();
      await expect(transcript).toBeHidden();
      await expect(stage.locator(".listening-wave")).toBeVisible();
    });

    for (const [game, slug] of [
      ["Vòng quay câu hỏi", "vong-quay"],
      ["Thẻ hai mặt", "the-hai-mat"],
      ["Thử thách 30 giây", "thu-thach-30-giay"],
      ["Hành trình tiếp sức", "hanh-trinh"],
      ["Mở chữ đoán từ", "mo-chu"],
      ["Xếp lại đáp án", "xep-dap-an"],
      ["Nghe và bắt từ", "nghe-va-bat-tu"],
    ]) {
      test(`${game} finishes the sample deck`, async ({ page }) => {
        await page.addInitScript(() => {
          Math.random = () => 0.9999;
        });
        if (game === "Thử thách 30 giây") await page.clock.install();
        if (game === "Nghe và bắt từ") {
          await page.addInitScript(() => {
            let cancellations = 0;
            window.speechSynthesis.speak = () => {};
            window.speechSynthesis.cancel = () => {
              document.documentElement.dataset.speechCancelled = String(
                ++cancellations,
              );
            };
          });
        }
        const stage = await printStage(page, game);
        const retryQuestion =
          game === "Thẻ hai mặt" || game === "Hành trình tiếp sức";
        const deck =
          game === "Vòng quay câu hỏi"
            ? [...sample].reverse()
            : retryQuestion
              ? [...sample, sample[0]]
              : sample;
        for (const [round, q] of deck.entries()) {
          const wheel = game === "Vòng quay câu hỏi";
          const cards = game === "Thẻ hai mặt";
          if (wheel && round === 1) {
            await expect(
              stage.getByRole("button", { name: "Quay vòng", exact: true }),
            ).toBeInViewport({ ratio: 1 });
            await photo(page, `${slug}-${screen}`, stage);
          }
          await stage
            .getByRole("button", {
              name: wheel
                ? /Quay vòng|Mở câu cuối/
                : cards
                  ? "Mở thẻ"
                  : "Mở câu hỏi",
              exact: !wheel,
            })
            .click();
          if (wheel && !round)
            await expect(
              stage.getByRole("button", { name: "Câu 6 được chọn" }),
            ).toBeVisible();
          if (game === "Mở chữ đoán từ")
            await stage.getByRole("button", { name: "Gợi ý một chữ" }).click();
          if (game === "Mở chữ đoán từ" && round === 0)
            await photo(page, `${slug}-${screen}`, stage);
          if (game === "Nghe và bắt từ") {
            if (!round) {
              await stage.getByRole("button", { name: "Phát câu hỏi" }).click();
              await stage.getByRole("button", { name: "Dừng đọc" }).click();
              await stage.getByRole("button", { name: "Phát câu hỏi" }).click();
            }
            await stage.getByRole("button", { name: "Mở lời câu hỏi" }).click();
            if (!round) {
              await expect(stage.locator(".listening-deck")).toHaveAttribute(
                "data-playing",
                "true",
              );
              await expect(
                stage.getByRole("button", { name: "Xem đáp án", exact: true }),
              ).toBeInViewport({ ratio: 1 });
              await photo(page, `${slug}-${screen}`, stage);
            }
          }
          if (game === "Thử thách 30 giây" && !round) {
            await expect(
              stage.getByRole("progressbar", { name: "Thời gian suy nghĩ" }),
            ).toHaveAttribute("value", "30");
            await page.clock.runFor(9000);
            await photo(page, `${slug}-${screen}`, stage);
            await page.clock.runFor(30_100);
            await expect(
              stage.getByText("Hết giờ suy nghĩ", { exact: true }),
            ).toBeVisible();
          }
          if (game === "Nghe và bắt từ")
            await expect(
              stage.getByText(q.prompt, { exact: true }),
            ).toBeVisible();
          else
            await expect(
              stage.getByRole("heading", { name: q.prompt, exact: true }),
            ).toBeVisible();
          if (game === "Xếp lại đáp án") {
            const words = q.answer.split(" ");
            for (const [i, word] of words.entries()) {
              await stage
                .getByRole("button", { name: word, exact: true })
                .click();
              if (!round && !i) await photo(page, `${slug}-${screen}`, stage);
            }
            await stage
              .getByRole("button", { name: "Kiểm tra", exact: true })
              .click();
          } else
            await stage
              .getByRole("button", {
                name: cards ? "Lật thẻ" : "Xem đáp án",
                exact: true,
              })
              .click();
          if (game === "Nghe và bắt từ" && !round) {
            await expect(page.locator("html")).toHaveAttribute(
              "data-speech-cancelled",
              "4",
            );
          }
          if (cards && !round) {
            await expect(stage.locator(".flashcard")).toHaveAttribute(
              "data-turned",
              "true",
            );
            await photo(page, `${slug}-${screen}`, stage);
          }
          if (game === "Hành trình tiếp sức" && round === 2)
            await photo(page, `${slug}-${screen}`, stage);
          const finishRound = retryQuestion
            ? !round
              ? "Ôn lại"
              : cards
                ? "Đã nhớ"
                : "Vượt trạm"
            : round % 2 === 0
              ? "Đội 1 đúng +1"
              : "Đội 2 đúng +1";
          await stage
            .getByRole("button", { name: finishRound, exact: true })
            .click();
        }
        await expect(
          stage.getByRole("heading", {
            name: retryQuestion ? "Đã hoàn thành" : "Hai đội hòa nhau",
          }),
        ).toBeVisible();
        await expect(
          stage.getByRole("button", { name: "Chơi lại", exact: true }),
        ).toBeVisible();
      });
    }
  });
}

test("individual quiz finishes the deck and reports the score on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/games");
  await page
    .getByRole("button", { name: "Chơi thử Đố vui cá nhân", exact: true })
    .click();
  const trial = page.getByRole("dialog", { name: "Chơi thử trên điện thoại" });
  for (const [index, q] of sample.entries()) {
    if (q.choices.length) {
      await trial
        .getByRole("group", { name: "Phương án" })
        .getByRole("button", { name: new RegExp(correctChoice(q)!) })
        .click();
    } else await trial.getByLabel("Câu trả lời").fill(q.answer);
    await trial.getByRole("button", { name: "Gửi đáp án" }).click();
    await trial
      .getByRole("button", {
        name: index === sample.length - 1 ? "Xem kết quả" : "Câu tiếp theo",
      })
      .click();
  }
  await expect(trial.getByText("6 điểm", { exact: true })).toBeVisible();
});

for (const mode of ["quiz", "poll"] as const) {
  test(`live ${mode} completes two rounds on the shared stage and student phone`, async ({
    page: teacher,
    browser,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const poll = mode === "poll";
    const slug = poll ? "binh-chon" : "do-vui";
    const projector = await browser.newPage({
      baseURL,
      viewport: { width: 1280, height: 720 },
    });
    const student = await browser.newPage({
      baseURL,
      viewport: { width: 360, height: 780 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      const account = await teacher.request.post("/api/auth/register", {
        data: {
          name: "Giáo viên",
          email: `arena-${crypto.randomUUID()}@example.test`,
          password: "Fixture1234!",
        },
      });
      expect(account.ok(), await account.text()).toBe(true);
      const room = await teacher.request.post("/api/games/rooms", {
        data: {
          action: "create",
          mode,
          activity: {
            format: "tiles",
            title: poll
              ? "Khảo sát nhanh · Hệ Mặt Trời"
              : "Đố vui · Khám phá Hệ Mặt Trời",
            questions: sample.slice(0, 2),
            settings: { ranking: true },
          },
        },
      });
      expect(room.ok(), await room.text()).toBe(true);
      const { code } = await room.json();
      await Promise.all([
        teacher.goto(`/games/join?host=1&code=${code}`),
        student.goto(`/games/join?code=${code}`),
      ]);
      const projectionUrl = await teacher
        .getByRole("link", { name: "Màn chiếu" })
        .getAttribute("href");
      await projector.goto(projectionUrl!);
      const endpoint = "/api/games/rooms";
      const secondVote = poll
        ? await (
            await teacher.request.post(endpoint, {
              data: {
                action: "join",
                code,
                name: "Lan",
                identity: crypto.randomUUID(),
              },
            })
          ).json()
        : null;
      await student.getByLabel("Tên hiển thị").fill("Minh");
      await student
        .getByRole("button", { name: "Tham gia", exact: true })
        .click();
      await teacher
        .getByRole("button", { name: "Bắt đầu", exact: true })
        .click();
      for (const [round, q] of sample.slice(0, 2).entries()) {
        const choice = poll ? q.choices[0] : correctChoice(q)!;
        await student
          .getByRole("group", { name: "Phương án" })
          .getByRole("button", { name: new RegExp(choice) })
          .click();
        if (!poll && !round) await photo(student, `${slug}-dien-thoai`);
        await student
          .getByRole("button", {
            name: poll ? "Gửi bình chọn" : "Gửi đáp án",
            exact: true,
          })
          .click();
        if (secondVote) {
          const sent = await teacher.request.post(endpoint, {
            headers: { "x-player-token": secondVote.token },
            data: { action: "answer", code, round, answer: q.choices[1] },
          });
          expect(sent.ok()).toBe(true);
        }
        await expect(
          teacher.getByText(poll ? "2/2 đã trả lời" : "1/1 đã trả lời", {
            exact: true,
          }),
        ).toBeVisible();
        await teacher
          .getByRole("button", {
            name: poll ? "Khóa bình chọn" : "Khóa lượt",
            exact: true,
          })
          .click();
        if (poll)
          await expect(projector.locator(".ballot-chart")).toHaveCount(0);
        await teacher
          .getByRole("button", {
            name: poll ? "Hiện kết quả bình chọn" : "Hiện đáp án",
            exact: true,
          })
          .click();
        if (poll) {
          await expect(
            student.getByRole("meter", { name: choice, exact: true }),
          ).toHaveAttribute("value", "1");
          await expect(
            projector
              .locator(".ballot-chart")
              .getByText("50% · 1 phiếu", { exact: true }),
          ).toHaveCount(2);
          if (!round) await photo(student, `${slug}-dien-thoai`);
        } else {
          await expect(student.getByText(/Bạn trả lời đúng/)).toBeVisible();
          await expect(
            projector.locator('.game-options [data-correct="true"]'),
          ).toContainText(choice);
        }
        await expect(student.locator(".room-question h1")).toHaveCount(1);
        if (!round) await photo(projector, `${slug}-man-chieu`);
        await teacher
          .getByRole("button", {
            name: round ? "Xem kết quả" : "Câu tiếp theo",
            exact: true,
          })
          .click();
      }
      await expect(
        student.getByRole("heading", { name: "Kết quả lớp học" }),
      ).toBeVisible();
      await expect(
        student.getByText(poll ? "2/2 câu đã gửi" : "2/2 câu đã gửi · 2 điểm", {
          exact: true,
        }),
      ).toBeVisible();
      if (poll)
        await expect(student.getByText(/điểm|Bảng xếp hạng/)).toHaveCount(0);
      await expect(
        projector.getByRole("heading", { name: "Kết quả lớp học" }),
      ).toBeVisible();
      expect(
        await student.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    } finally {
      await Promise.all([student.close(), projector.close()]);
    }
  });
}
