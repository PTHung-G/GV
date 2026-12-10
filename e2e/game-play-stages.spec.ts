import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { sample } from "../lib/games/activity";

async function photo(page: Page, name: string) {
  if (process.env.GAME_STAGE_SCREENSHOTS) {
    await page.screenshot({
      path: join(process.env.GAME_STAGE_SCREENSHOTS, name + ".png"),
      animations: "disabled",
    });
  }
}

async function noHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

for (const screen of ["man-chieu", "dien-thoai"] as const) {
  for (const game of ["dua-ve-dich", "lat-o-bi-mat"] as const) {
    test(`${game} plays a complete match on ${screen}`, async ({ page }) => {
      const mobile = screen === "dien-thoai";
      const race = game === "dua-ve-dich";
      await page.setViewportSize(
        mobile ? { width: 360, height: 780 } : { width: 1280, height: 720 },
      );
      if (mobile) await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/games");
      await page
        .getByRole("button", {
          name: race ? "Chơi thử Đua về đích" : "Chơi thử Lật ô bí mật",
          exact: true,
        })
        .click();
      const stage = page.getByRole("dialog", { name: "Màn hình trình chiếu" });
      const board = stage.getByRole("group", { name: "Bàn lật ô" });
      const track = stage.getByRole("region", { name: "Đường đua" });
      if (race) {
        await expect(
          track.getByRole("img", { name: "Đội 1: 0/3 chặng" }),
        ).toBeVisible();
        await expect(track.locator(".race-car").first()).toHaveCSS(
          "transition-duration",
          mobile ? "0s" : "0.64s",
        );
      } else {
        await expect(board.locator(".flip-tile-inner").first()).toHaveCSS(
          "transition-duration",
          mobile ? "0s" : "0.36s",
        );
      }
      const order = race ? [1, 2, 3, 4, 5, 6] : [2, 1, 3, 4, 6, 5];
      const startingCarX = race
        ? (await track.locator(".race-car").first().boundingBox())!.x
        : 0;
      const trackHeight = race ? (await track.boundingBox())!.height : 0;
      for (const [round, question] of order.entries()) {
        const number = String(question).padStart(2, "0");
        if (race) {
          await stage
            .getByRole("button", { name: "Mở câu hỏi", exact: true })
            .click();
          await expect(track).toBeInViewport();
          expect((await track.boundingBox())!.height).toBeLessThan(trackHeight);
        } else {
          const tile = board.getByRole("button", { name: number, exact: true });
          const before = await tile.boundingBox();
          await tile.click();
          await expect(tile).toHaveAttribute("data-state", "open");
          expect(await tile.boundingBox()).toEqual(before);
          await expect(tile).toBeDisabled();
        }
        await expect(
          stage.getByRole("heading", { name: sample[question - 1].prompt }),
        ).toBeVisible();
        const reveal = stage.getByRole("button", {
          name: "Xem đáp án",
          exact: true,
        });
        await expect(reveal).toBeInViewport({ ratio: 1 });
        await reveal.click();
        if (sample[question - 1].choices.length) {
          await expect(
            stage.locator('.game-options [data-correct="true"]'),
          ).toHaveCount(1);
        }
        if (round === 1) {
          await noHorizontalOverflow(page);
          await photo(page, `${game}-${screen}`);
        }
        const correct = round % 2 === 0;
        await stage
          .getByRole("button", {
            name: correct ? "Đội 1 đúng +1" : "Chưa đúng",
            exact: true,
          })
          .click();
        if (round === 5) break;
        if (race) {
          const progress = `${Math.floor(round / 2) + 1}/3 chặng`;
          await expect(
            track.getByRole("img", { name: `Đội 1: ${progress}` }),
          ).toBeVisible();
          await expect(track.locator(".race-rank").first()).toHaveText(
            "Hạng 1",
          );
          if (round === 1) await photo(page, `dua-ve-dich-sau-cham-${screen}`);
        } else {
          const playedTile = board.getByRole("button", {
            name: `${number} · Đã chơi`,
          });
          await expect(playedTile).toBeDisabled();
          await expect(playedTile.locator(".flip-tile-back")).toHaveText(
            number,
          );
          await expect(playedTile.locator(".flip-tile-check")).toBeVisible();
        }
        if (round === 0) {
          if (race) {
            await expect
              .poll(
                async () =>
                  (await track.locator(".race-car").first().boundingBox())!.x,
              )
              .toBeGreaterThan(startingCarX + 30);
          }
          await stage
            .getByRole("button", { name: "Hoàn tác lượt vừa chấm" })
            .click();
          if (race)
            await expect(
              track.getByRole("img", { name: "Đội 1: 0/3 chặng" }),
            ).toBeVisible();
          else
            await expect(
              board.getByRole("button", { name: number, exact: true }),
            ).toHaveAttribute("data-state", "open");
          await stage
            .getByRole("button", { name: "Đội 1 đúng +1", exact: true })
            .click();
        }
      }
      await expect(
        stage.getByRole("heading", { name: "Đội 1 chiến thắng" }),
      ).toBeVisible();
      await expect(
        stage.getByRole("list", { name: "Điểm chung cuộc" }),
      ).toContainText("3 điểm");
      await expect(
        stage.getByRole("button", { name: "Chơi lại", exact: true }),
      ).toBeVisible();
      await noHorizontalOverflow(page);
    });
  }
}

test("buzzer plays from lobby to results across projector and two phones", async ({
  page: teacher,
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const projector = await browser.newPage({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const minh = await browser.newPage({
    baseURL,
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  });
  const an = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await teacher.setViewportSize({ width: 1280, height: 720 });
    const registered = await teacher.request.post("/api/auth/register", {
      data: {
        name: "Giáo viên",
        email: `buzzer-stage-${crypto.randomUUID()}@example.test`,
        password: "Fixture1234!",
      },
    });
    expect(registered.ok(), await registered.text()).toBe(true);
    const response = await teacher.request.post("/api/games/rooms", {
      data: {
        action: "create",
        mode: "buzzer",
        activity: {
          format: "race",
          title: "Thử tài thiên văn",
          questions: sample.slice(0, 2),
          settings: { seconds: 30, ranking: true },
        },
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    const { code } = await response.json();
    await teacher.goto(`/games/join?host=1&code=${code}`);
    const stageLink = await teacher
      .getByRole("link", { name: "Màn chiếu" })
      .getAttribute("href");
    await Promise.all([
      projector.goto(stageLink!),
      ...(
        [
          [minh, "Minh"],
          [an, "An"],
        ] as const
      ).map(async ([page, name]) => {
        await page.goto(`/games/join?code=${code}`);
        await page.getByRole("textbox", { name: "Tên hiển thị" }).fill(name);
        await page
          .getByRole("button", { name: "Tham gia", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "Đã vào phòng" }),
        ).toBeVisible();
      }),
    ]);
    await expect(
      teacher.getByText("2 học sinh", { exact: true }),
    ).toBeVisible();
    await teacher.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(
      projector.getByText("Chuông đang đóng", { exact: true }),
    ).toBeVisible();
    const roomState = async () =>
      (
        await teacher.request.get(`/api/games/rooms?host=1&code=${code}`)
      ).json();
    expect((await roomState()).deadline).toBe(null);
    await expect(
      minh.getByRole("button", { name: "Bấm chuông", exact: true }),
    ).toHaveCount(0);
    await teacher
      .getByRole("button", { name: "Mở chuông", exact: true })
      .click();
    const buzzer = minh.getByRole("button", {
      name: "Bấm chuông",
      exact: true,
    });
    await expect(buzzer).toBeInViewport({ ratio: 1 });
    const touchArea = (await buzzer.boundingBox())!;
    expect(touchArea.width).toBeGreaterThanOrEqual(300);
    expect(touchArea.height).toBeGreaterThanOrEqual(150);
    expect(touchArea.y + touchArea.height / 2).toBeGreaterThan(780 * 0.66);
    const deadline = (await roomState()).deadline;
    expect(Date.parse(deadline)).toBeGreaterThan(Date.now() + 20_000);
    await noHorizontalOverflow(minh);
    await photo(minh, "bam-chuong-dien-thoai");
    let acknowledge!: () => void;
    const acknowledgeBuzz = new Promise<void>((resolve) => {
      acknowledge = resolve;
    });
    await minh.route("**/api/games/rooms", async (route) => {
      if (
        route.request().method() !== "POST" ||
        route.request().postDataJSON().action !== "buzz"
      )
        return route.continue();
      const won = await route.fetch();
      await acknowledgeBuzz;
      await route.fulfill({ response: won });
    });
    await buzzer.tap({ position: { x: 18, y: touchArea.height - 18 } });
    try {
      await expect(
        minh.getByText("Đã gửi tín hiệu", { exact: true }),
      ).toBeVisible();
      await expect(minh.getByText("Đang xác nhận ai bấm trước.")).toBeVisible();
      await expect(
        projector.getByText("Minh giành quyền trả lời"),
      ).toBeVisible();
    } finally {
      acknowledge();
    }
    await expect(minh.getByText("Bạn giành quyền trả lời")).toBeVisible();
    await expect(an.getByText("Minh đang trả lời")).toBeVisible();
    await expect(
      projector.getByRole("button", { name: "Chấm đúng (miệng)" }),
    ).toHaveCount(0);
    await photo(projector, "bam-chuong-man-chieu");
    await teacher.getByRole("button", { name: "Chấm sai (miệng)" }).click();
    await expect(
      teacher.getByText("Minh đã trả lời", { exact: true }),
    ).toBeVisible();
    await teacher.getByRole("button", { name: "Mời bạn khác" }).click();
    await expect(minh.getByText("Đã gửi", { exact: true })).toBeVisible();
    await expect(
      minh.getByRole("button", { name: "Bấm chuông", exact: true }),
    ).toHaveCount(0);
    await an.getByRole("button", { name: "Bấm chuông", exact: true }).click();
    expect((await roomState()).deadline).toBe(deadline);
    await an.getByRole("button", { name: /Sao Thủy/ }).click();
    await an.getByRole("button", { name: "Gửi đáp án" }).click();
    await expect(an.getByText("Đã gửi", { exact: true })).toBeVisible();
    await expect(
      teacher.getByText("An đã trả lời", { exact: true }),
    ).toBeVisible();
    await expect(
      teacher.getByRole("button", { name: "Mời bạn khác" }),
    ).toHaveCount(0);
    const extraTurn = await teacher.request.post("/api/games/rooms", {
      data: {
        action: "release_buzz",
        code,
        round: 0,
        recipient: "An",
      },
    });
    expect(extraTurn.status()).toBe(409);
    await teacher.getByRole("button", { name: "Khóa lượt" }).click();
    await teacher.getByRole("button", { name: "Hiện đáp án" }).click();
    await expect(
      projector.locator('.game-options [data-correct="true"]'),
    ).toContainText("Sao Thủy");
    await expect(an.getByText("Bạn trả lời đúng")).toBeVisible();
    await teacher.setViewportSize({ width: 390, height: 844 });
    await teacher.getByRole("button", { name: "Câu tiếp theo" }).click();
    const open = teacher.getByRole("button", {
      name: "Mở chuông",
      exact: true,
    });
    await expect(open).toBeInViewport({ ratio: 1 });
    await open.click();
    await minh.getByRole("button", { name: "Bấm chuông", exact: true }).click();
    await expect(teacher.getByText("Minh giành quyền trả lời")).toBeVisible();
    await teacher.getByRole("button", { name: "Khóa lượt" }).click();
    const grade = teacher.getByRole("button", { name: "Chấm đúng (miệng)" });
    await expect(grade).toBeInViewport({ ratio: 1 });
    await noHorizontalOverflow(teacher);
    await grade.click();
    await teacher.getByRole("button", { name: "Hiện đáp án" }).click();
    await teacher.getByRole("button", { name: "Xem kết quả" }).click();
    for (const page of [teacher, projector, minh, an]) {
      await expect(
        page.getByRole("heading", { name: "Kết quả lớp học" }),
      ).toBeVisible();
    }
    await expect(minh.getByText(/2\/2 câu đã gửi · 1 điểm/)).toBeVisible();
    await expect(an.getByText(/1\/2 câu đã gửi · 1 điểm/)).toBeVisible();
    await minh.goto("/games");
    await minh
      .getByRole("button", { name: "Chơi thử Bấm chuông", exact: true })
      .click();
    const trial = minh.getByRole("dialog", {
      name: "Chơi thử trên điện thoại",
    });
    await expect(trial.locator(".buzzer-trial")).toHaveCSS(
      "background-color",
      "rgb(24, 22, 33)",
    );
    await trial
      .getByRole("button", { name: "Bấm chuông", exact: true })
      .click();
    await expect(trial.getByText("Bạn giành quyền trả lời")).toBeVisible();
  } finally {
    await Promise.all([projector.close(), minh.close(), an.close()]);
  }
});

test("Escape preserves the active projected match until the teacher confirms", async ({
  page,
}) => {
  await page.goto("/games");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Lật ô bí mật", exact: true }),
    })
    .getByRole("button", { name: "Dùng mẫu" })
    .click();
  await page
    .getByRole("button", { name: "Chiếu cho lớp", exact: true })
    .click();
  const stage = page.getByRole("dialog", { name: "Màn hình trình chiếu" });
  await stage.getByRole("button", { name: "01", exact: true }).click();
  await stage.getByRole("button", { name: "Xem đáp án", exact: true }).click();
  await stage
    .getByRole("button", { name: "Đội 1 đúng +1", exact: true })
    .click();
  await stage.getByRole("button", { name: "02", exact: true }).click();
  await page.keyboard.press("Escape");
  const confirm = stage.getByRole("heading", {
    name: "Kết thúc lượt chơi này?",
  });
  await expect(confirm).toBeVisible();
  await stage.getByRole("button", { name: "Tiếp tục chơi" }).click();
  await expect(
    stage.getByRole("button", { name: "02", exact: true }),
  ).toHaveAttribute("data-state", "open");
  await expect(
    stage.getByRole("button", { name: "01 · Đã chơi" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await stage.getByRole("button", { name: "Kết thúc và xem kết quả" }).click();
  await expect(
    stage.getByRole("list", { name: "Điểm chung cuộc" }),
  ).toContainText("1 điểm");
});

test("opening a class waits for the account check while preview stays available", async ({
  page,
}) => {
  const registered = await page.request.post("/api/auth/register", {
    data: {
      name: "Giáo viên",
      email: `game-ready-${crypto.randomUUID()}@example.test`,
      password: "Fixture1234!",
    },
  });
  expect(registered.ok(), await registered.text()).toBe(true);
  let resume!: () => void;
  const readingSession = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/api/auth/me", async (route) => {
    await readingSession;
    await route.continue();
  });
  try {
    await page.goto("/games");
    await page
      .getByRole("article")
      .filter({
        has: page.getByRole("heading", { name: "Bấm chuông", exact: true }),
      })
      .getByRole("button", { name: "Dùng mẫu" })
      .click();
    await page.getByLabel("Tên hoạt động").fill("Bấm chuông ôn tập");
    await expect(
      page.getByRole("button", { name: "Mở phòng cho học sinh" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Chơi thử", exact: true }),
    ).toBeEnabled();
    await expect(page.getByRole("dialog", { name: "Đăng nhập" })).toHaveCount(
      0,
    );
  } finally {
    resume();
  }
  await expect(page.getByLabel("Tên hoạt động")).toHaveValue(
    "Bấm chuông ôn tập",
  );
  await page.getByRole("button", { name: "Mở phòng cho học sinh" }).click();
  await expect(
    page.getByRole("heading", { name: "Mời lớp vào chơi" }),
  ).toBeVisible();
  await expect(
    page.getByText("Bấm chuông ôn tập", { exact: true }),
  ).toBeVisible();
  await page.goto("/games");
  await expect(
    page.getByRole("button", { name: "Đăng xuất", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Bấm chuông", exact: true }),
    })
    .getByRole("button", { name: "Dùng mẫu" })
    .click();
  await page.getByLabel("Tên hoạt động").fill("Bản nháp tài khoản cũ");
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Trò chơi lớp học", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Tên hoạt động")).toHaveCount(0);
});
