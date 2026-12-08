"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Gamepad2,
  Play,
  Search,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { AppFrame } from "@/components/shell/app-frame";
import { ShellHeader } from "@/components/shell/app-shell";
import { useAuth } from "@/lib/auth-context";
import {
  formats,
  sample,
  playIssue,
  roomIssue,
  type Format,
  type SavedActivity,
  type Activity,
  type RoomMode,
} from "@/lib/games/activity";
import { gameRequest } from "@/lib/games/client";
import { GameArt } from "./game-art";
import { Workshop } from "./workshop";
import { Projector } from "./projector";
import { PhoneTrial } from "./phone-trial";
function starter(format: Format): SavedActivity {
  return {
    id: "",
    published: false,
    activity: { format, title: "Khám phá Hệ Mặt Trời", questions: sample },
  };
}
const liveFormats = [
  {
    mode: "quiz",
    title: "Đố vui cá nhân",
    detail: "Mỗi em gửi đáp án, cả lớp cùng thảo luận khi mở kết quả.",
    art: "quick",
  },
  {
    mode: "buzzer",
    title: "Bấm chuông",
    detail: "Thầy cô mở chuông và mời người bấm nhanh nhất trả lời.",
    art: "race",
  },
  {
    mode: "poll",
    title: "Bình chọn và thảo luận",
    detail: "Gửi phiếu rồi cùng xem ý kiến của cả lớp.",
    art: "tiles",
  },
] as const;
type Card = {
  id: string;
  title: string;
  format: Format;
  count: number;
  mode?: RoomMode;
};
export function Games({
  docId,
  selectedBlocks,
}: {
  docId?: string;
  selectedBlocks?: string;
}) {
  const { user } = useAuth();
  const owner = user?.id ?? null;
  const [workspace, setWorkspace] = useState({ owner, revision: 0 });
  if (owner !== workspace.owner) {
    setWorkspace({
      owner,
      // Keep a guest draft through sign-in. Drop private state when leaving an account.
      revision: workspace.owner ? workspace.revision + 1 : workspace.revision,
    });
  }
  return (
    <AppFrame>
      <ShellHeader
        title="Trò chơi lớp học"
        icon={<Gamepad2 size={18} />}
        actions={
          <Link className="game-back" href="/games/join">
            <Smartphone size={16} />
            Nhập mã phòng
          </Link>
        }
      />
      <Library
        key={workspace.revision}
        docId={docId}
        selectedBlocks={selectedBlocks}
      />
    </AppFrame>
  );
}
function Library({
  docId,
  selectedBlocks,
}: {
  docId?: string;
  selectedBlocks?: string;
}) {
  const { user, ready, openDialog } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState("templates"),
    [term, setTerm] = useState(""),
    [family, setFamily] = useState("Tất cả");
  const [draft, setDraft] = useState<SavedActivity | null>(
      docId
        ? {
            id: "",
            published: false,
            activity: { title: "Ôn tập", format: "tiles", questions: [] },
          }
        : null,
    ),
    [ai, setAi] = useState(false),
    [initialDoc, setInitialDoc] = useState(docId);
  const [preview, setPreview] = useState<Activity | null>(null),
    [saved, setSaved] = useState<Card[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false);
  const [rooms, setRooms] = useState<
    { code: string; title: string; phase: string }[]
  >([]);
  useEffect(() => {
    if (tab !== "mine" || !user || draft) return;
    const c = new AbortController();
    gameRequest<{ rooms: typeof rooms }>(
      "/api/games/rooms?scope=mine",
      undefined,
      undefined,
      c.signal,
    )
      .then((data) => {
        if (!c.signal.aborted) setRooms(data.rooms);
      })
      .catch(() => {
        if (!c.signal.aborted) setRooms([]);
      });
    return () => c.abort();
  }, [tab, user, draft]);
  useEffect(() => {
    setSaved([]);
    setError("");
    setBusy(false);
    if (draft || tab === "templates" || (tab === "mine" && !user)) return;
    const ctrl = new AbortController();
    setBusy(true);
    const timer = setTimeout(
      () =>
        void gameRequest<{ games: Card[]; more: boolean }>(
          "/api/games?" +
            new URLSearchParams({
              scope: tab,
              page: String(page),
              q: term,
              family,
            }),
          undefined,
          undefined,
          ctrl.signal,
        )
          .then((data) => {
            if (!ctrl.signal.aborted) {
              setSaved(data.games);
              setMore(data.more);
            }
          })
          .catch((e) => {
            if (!ctrl.signal.aborted) setError(e.message);
          })
          .finally(() => {
            if (!ctrl.signal.aborted) setBusy(false);
          }),
      150,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [tab, user?.id, draft, retry, page, term, family]);
  const cards: Card[] = [
    ...formats.map((f) => ({
      id: "",
      title: f.name,
      format: f.id,
      count: sample.length,
    })),
    ...liveFormats.map((f) => ({
      id: "",
      title: f.title,
      format: f.art,
      count: f.mode === "poll" ? 4 : sample.length,
      mode: f.mode,
    })),
  ];
  const filtered =
    tab !== "templates"
      ? saved
      : cards.filter((c) => {
          const f = formats.find((f) => f.id === c.format)!;
          return (
            (family === "Tất cả" ||
              (c.mode ? "Điện thoại" : f.family) === family) &&
            [c.title, c.mode ? "Điện thoại" : f.family]
              .join(" ")
              .toLocaleLowerCase("vi")
              .includes(term.trim().toLocaleLowerCase("vi"))
          );
        });
  function open(item: SavedActivity, withAi = false) {
    setAi(withAi);
    setInitialDoc(undefined);
    setDraft(
      tab === "community" ? { ...item, id: "", published: false } : item,
    );
  }
  async function select(card: Card, trial: boolean) {
    setError("");
    try {
      const item = card.id
        ? await gameRequest<SavedActivity>(
            "/api/games?" + new URLSearchParams({ scope: tab, id: card.id }),
          )
        : starter(card.format);
      if (card.mode)
        item.activity = {
          ...item.activity,
          title: card.title,
          settings: {
            mode: card.mode,
            delivery: "live",
            ...(card.mode === "buzzer" ? { seconds: 30 } : {}),
          },
          questions:
            card.mode === "poll"
              ? sample.filter((q) => q.choices.length)
              : sample,
        };
      if (trial) {
        const mode =
          item.activity.settings?.delivery === "live"
            ? (item.activity.settings.mode ?? "quiz")
            : null;
        const issue = mode
          ? roomIssue(item.activity, mode)
          : playIssue(item.activity);
        if (issue) throw new Error(issue);
        setPreview(item.activity);
      } else open(item);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa mở được trò chơi.");
    }
  }
  return (
    <div className="games-scroll">
      {draft ? (
        <Workshop
          initial={draft}
          aiFirst={ai}
          initialDoc={initialDoc}
          selectedBlocks={selectedBlocks}
          onBack={() => {
            if (initialDoc) {
              router.push("/doc/" + encodeURIComponent(initialDoc));
              return;
            }
            setDraft(null);
            setInitialDoc(undefined);
          }}
        />
      ) : (
        <div className="games-home">
          <div className="games-heading">
            <div>
              <h1>Trò chơi lớp học</h1>
              <p>
                Ôn bài từ đề đang soạn, trên máy chiếu hoặc điện thoại của học
                sinh.
              </p>
            </div>
            <button
              className="game-primary"
              onClick={() => open(starter("tiles"), true)}
            >
              <Sparkles size={17} />
              Soạn với AI
            </button>
          </div>
          {tab === "mine" && user && rooms.length > 0 && (
            <section className="resume-rooms">
              <h2>Phòng gần đây</h2>
              {rooms.map((room) => (
                <Link
                  key={room.code}
                  href={"/games/join?host=1&code=" + room.code}
                >
                  <span>{room.title}</span>
                  <small>
                    {room.phase === "done" ? "Xem kết quả" : "Mở lại phòng"} ·{" "}
                    {room.code}
                  </small>
                  <ArrowRight size={16} />
                </Link>
              ))}
            </section>
          )}
          <div className="library-tabs">
            {[
              ["templates", "Thư viện mẫu"],
              ["mine", "Trò của tôi"],
              ["community", "Cộng đồng"],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={tab === key}
                onClick={() => {
                  setTab(key);
                  setPage(0);
                  setFamily("Tất cả");
                  setTerm("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="library-tools">
            <label className="game-search">
              <Search size={17} />
              <input
                aria-label="Tìm trò chơi"
                placeholder="Tìm trò chơi…"
                value={term}
                onChange={(e) => {
                  setPage(0);
                  setTerm(e.target.value);
                }}
              />
            </label>
            <select
              aria-label="Nhóm trò chơi"
              value={family}
              onChange={(e) => {
                setPage(0);
                setFamily(e.target.value);
              }}
            >
              {[
                "Tất cả",
                ...new Set(formats.map((f) => f.family)),
                ...(tab === "templates" ? ["Điện thoại"] : []),
              ].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          {busy ? (
            <p role="status">Đang tải thư viện…</p>
          ) : error ? (
            <div className="game-empty">
              {error}
              <button
                className="game-secondary"
                onClick={() => setRetry((x) => x + 1)}
              >
                Thử lại
              </button>
            </div>
          ) : filtered.length ? (
            <div className="catalog-grid">
              {filtered.map((c) => {
                const f = formats.find((f) => f.id === c.format)!;
                const live = liveFormats.find((v) => v.mode === c.mode);
                return (
                  <article
                    className="game-card"
                    key={c.id || live?.mode || f.id}
                  >
                    <button
                      className="art-button"
                      aria-label={"Chơi thử " + c.title}
                      onClick={() => void select(c, true)}
                    >
                      <GameArt format={f.id} />
                      <span>
                        <Play size={14} />
                        Chơi thử
                      </span>
                    </button>
                    <div className="card-copy">
                      <small>
                        {live ? "Điện thoại" : f.family}
                        {!c.id &&
                          !live &&
                          (f.id === "bingo" ? " · Phiếu giấy" : " · Máy chiếu")}
                        {c.id ? " · " + c.count + " câu" : ""}
                      </small>
                      <h2>{c.title}</h2>
                      <p>{live?.detail ?? f.detail}</p>
                      <button onClick={() => void select(c, false)}>
                        {tab === "mine"
                          ? "Mở hoạt động"
                          : tab === "community"
                            ? "Dùng bản sao"
                            : "Dùng mẫu"}
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="game-empty">
              <BookOpen />
              <h2>
                {term || family !== "Tất cả"
                  ? "Chưa tìm thấy trò phù hợp"
                  : tab === "mine"
                    ? "Chưa có trò đã lưu"
                    : "Chưa có trò được chia sẻ"}
              </h2>
              <button
                className="game-secondary"
                disabled={tab === "mine" && !ready}
                onClick={() => {
                  if (tab === "mine" && !user) {
                    openDialog();
                    return;
                  }
                  setTab("templates");
                  setTerm("");
                  setFamily("Tất cả");
                  setPage(0);
                }}
              >
                {tab === "mine" && !user ? "Đăng nhập" : "Chọn mẫu trò chơi"}
              </button>
            </div>
          )}
          {tab !== "templates" && !busy && !error && (page > 0 || more) && (
            <nav aria-label="Trang hoạt động" className="game-actions">
              <button
                className="game-secondary"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </button>
              <span>Trang {page + 1}</span>
              <button
                className="game-secondary"
                disabled={!more}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </button>
            </nav>
          )}
        </div>
      )}
      {preview &&
        (preview.settings?.delivery === "live" ? (
          <PhoneTrial
            activity={preview}
            mode={preview.settings.mode ?? "quiz"}
            onClose={() => setPreview(null)}
          />
        ) : (
          <Projector activity={preview} onClose={() => setPreview(null)} />
        ))}
    </div>
  );
}
