"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Play,
  Plus,
  Printer,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  formats,
  maxQuestions,
  legActivity,
  correctChoice,
  playIssue,
  roomIssue,
  type RoomMode,
  validActivity,
  type Activity,
  type Question,
  type SavedActivity,
} from "@/lib/games/activity";
import { gameRequest } from "@/lib/games/client";
import { Sources } from "./sources";
import { Projector } from "./projector";
import { BingoSheets } from "./bingo";
import { GameText } from "./game-text";
import { QuestionFigures, QuestionOptions } from "./question-content";
import { GameDialog } from "./dialog";
import { PhoneTrial } from "./phone-trial";

export function Workshop({
  initial,
  initialDoc,
  selectedBlocks,
  aiFirst,
  onBack,
}: {
  initial: SavedActivity;
  initialDoc?: string;
  selectedBlocks?: string;
  aiFirst?: boolean;
  onBack: () => void;
}) {
  const { user, ready, openDialog } = useAuth(),
    router = useRouter();
  const [activity, setActivity] = useState(initial.activity),
    [id, setId] = useState(initial.id),
    [published, setPublished] = useState(initial.published);
  const [hasPrivateChanges, setHasPrivateChanges] = useState(
    !!initial.hasPrivateChanges,
  );
  const [section, setSection] = useState(
      initialDoc ? "source" : aiFirst ? "ai" : "questions",
    ),
    [editing, setEditing] = useState(-1);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [stage, setStage] = useState<{ activity: Activity; trial: boolean } | null>(
      null,
    );
  const [sharing, setSharing] = useState(false);
  const [phoneTrial, setPhoneTrial] = useState(false);
  const roomRequest = useRef("");
  const saveRequest = useRef("");
  const [prompt, setPrompt] = useState(""),
    [source, setSource] = useState(""),
    [files, setFiles] = useState<{ id: string; title: string }[]>([]),
    [fileList, setFileList] = useState(false);
  const [multiStage, setMultiStage] = useState(
    !!aiFirst || !!initial.activity.legs,
  );
  const [replaceLeg, setReplaceLeg] = useState<number | null>(null);
  const [useCurrent, setUseCurrent] = useState(false),
    [dirty, setDirty] = useState(false),
    [leaving, setLeaving] = useState(false);
  const meta = formats.find((f) => f.id === activity.format)!;
  const settings = activity.settings ?? {};
  const mode = settings.mode ?? "quiz";
  const delivery = activity.legs
    ? "projector"
    : (settings.delivery ??
      (activity.format === "bingo" ? "paper" : "projector"));
  const heading = activity.legs
    ? {
        name: "Trò chơi nhiều chặng",
        detail: "Mỗi chặng dùng một phần của bộ câu hỏi theo thứ tự.",
      }
    : delivery !== "live"
      ? meta
      : {
          quiz: {
            name: "Đố nhanh",
            detail:
              "Học sinh trả lời trên điện thoại và nhận điểm khi trả lời đúng.",
          },
          poll: {
            name: "Bình chọn",
            detail:
              "Học sinh gửi bình chọn trên điện thoại và cả lớp xem kết quả.",
          },
          buzzer: {
            name: "Bấm chuông",
            detail:
              "Học sinh bấm chuông giành quyền trả lời. Giáo viên chấm câu trả lời.",
          },
        }[mode];
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  function update(next: Activity) {
    roomRequest.current = "";
    setActivity(next);
    setDirty(true);
    setNotice("");
    setError("");
  }
  function replaceQuestions(
    questions: Question[],
    title?: string,
    trial = false,
  ) {
    const next = {
      ...activity,
      legs: activity.legs?.map(({ count, ...leg }) => leg),
      title: title?.slice(0, 120) || activity.title,
      source: title?.slice(0, 160),
      questions,
    };
    update(next);
    setSection("questions");
    setEditing(-1);
    if (trial) play(false, next);
  }
  function patch(i: number, value: Partial<Question>) {
    update({
      ...activity,
      questions: activity.questions.map((q, j) =>
        j === i ? { ...q, ...value } : q,
      ),
    });
  }
  function editDeck(index: number, question?: Question) {
    const questions = [...activity.questions];
    if (question) questions.push(question);
    else questions.splice(index, 1);
    let previous = 0;
    const legs = activity.legs?.flatMap((leg, i) => {
      const size = legActivity(activity, i).questions.length;
      const count =
        size +
        (question
          ? i === activity.legs!.length - 1
            ? 1
            : 0
          : index >= previous && index < previous + size
            ? -1
            : 0);
      previous += size;
      return count ? [{ ...leg, count }] : [];
    });
    update({
      ...activity,
      questions,
      ...(activity.legs
        ? {
            legs: legs && legs.length >= 2 ? legs : undefined,
            format: legs?.length === 1 ? legs[0].format : activity.format,
          }
        : {}),
    });
    setEditing(question ? questions.length - 1 : -1);
  }
  async function run(task: string, action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(task);
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chưa thực hiện được. Hãy thử lại.",
      );
    } finally {
      setBusy("");
    }
  }
  function auth() {
    if (!ready) return false;
    if (user) return true;
    openDialog("Đăng nhập để lưu hoặc tổ chức hoạt động trực tuyến");
    return false;
  }
  function configure(patch: Activity["settings"]) {
    update({ ...activity, settings: { ...settings, ...patch } });
  }
  function play(live = false, input = activity, trial = true) {
    const issue = live ? roomIssue(input, mode) : playIssue(input);
    if (issue) {
      setError(issue);
      return;
    }
    if (!live) {
      setStage({ activity: input, trial });
      return;
    }
    if (auth())
      void run("room", async () => {
        if (!roomRequest.current) roomRequest.current = crypto.randomUUID();
        const { code } = await gameRequest<{ code: string }>(
          "/api/games/rooms",
          {
            action: "create",
            activity: input,
            mode,
            requestId: roomRequest.current,
          },
        );
        router.push("/games/join?host=1&code=" + code);
      });
  }
  function save(
    action: "save" | "publish" | "unpublish" = "save",
    leave = false,
    copy = false,
  ) {
    if (action !== "unpublish" && !validActivity(activity)) {
      setError(
        "Kiểm tra tên, nội dung, đáp án và lựa chọn của từng câu trước khi lưu.",
      );
      return;
    }
    if (auth())
      void run("save", async () => {
        if (!saveRequest.current) saveRequest.current = crypto.randomUUID();
        const res = await gameRequest<
          Pick<SavedActivity, "id" | "published" | "hasPrivateChanges">
        >("/api/games", {
          id: copy ? undefined : id || undefined,
          action,
          ...(action !== "unpublish"
            ? { activity, requestId: saveRequest.current }
            : {}),
        });
        saveRequest.current = "";
        setId(res.id);
        setPublished(res.published);
        setHasPrivateChanges(!!res.hasPrivateChanges);
        setSharing(false);
        if (action !== "unpublish") setDirty(false);
        if (leave) {
          onBack();
          return;
        }
        setNotice(
          action === "publish"
            ? "Đã cập nhật bản công khai."
            : action === "unpublish"
              ? "Đã gỡ trò khỏi thư viện cộng đồng."
              : res.hasPrivateChanges
                ? "Đã lưu bản riêng. Bản công khai vẫn dùng nội dung đã duyệt."
                : "Đã lưu vào Trò của tôi.",
        );
      });
  }
  async function generate() {
    if (!auth()) return;
    await run("ai", async () => {
      const currentLeg =
        replaceLeg !== null && activity.legs
          ? legActivity(activity, replaceLeg)
          : null;
      const current = currentLeg ?? activity;
      const material = [
        source,
        ...(currentLeg
          ? [JSON.stringify(currentLeg.questions.map(({ figures, ...q }) => q))]
          : []),
      ]
        .filter(Boolean)
        .join("\n");
      if (material.length > 24000)
        throw new Error("Hãy chọn trích đoạn nguồn ngắn hơn 24.000 ký tự.");
      const result = await gameRequest<{ activity: Activity }>(
        "/api/games/generate",
        {
          prompt,
          format: current.format,
          source: material,
          multiStage: currentLeg ? false : multiStage,
          ...(useCurrent ? { preserve: current } : {}),
        },
      );
      if (replaceLeg !== null && activity.legs && currentLeg) {
        const decks = activity.legs.map((_, i) =>
          i === replaceLeg
            ? result.activity.questions
            : legActivity(activity, i).questions,
        );
        const next = {
          ...activity,
          legs: activity.legs.map((leg, i) => ({
            ...leg,
            count: decks[i].length,
          })),
          questions: decks.flat(),
        };
        if (!validActivity(next))
          throw new Error("Bộ trò vượt giới hạn 40 câu sau khi thay chặng.");
        update(next);
      } else
        update({
          ...result.activity,
          settings: activity.settings,
          source: activity.source,
        });
      setReplaceLeg(null);
      setEditing(-1);
      setSection("questions");
      setNotice(
        useCurrent
          ? "AI đã soạn luật chơi. Các câu và hình từ nguồn được giữ nguyên."
          : "Đã tạo bộ câu mới bằng AI. Thầy cô xem lại câu hỏi và đáp án trước khi chơi.",
      );
    });
  }
  return (
    <div className="game-studio">
      <button
        className="game-back"
        onClick={() => (dirty ? setLeaving(true) : onBack())}
      >
        <ArrowLeft size={16} />{" "}
        {initialDoc ? "Về đề đang soạn" : "Thư viện trò chơi"}
      </button>
      {leaving && (
        <div className="game-msg">
          Thay đổi chưa được lưu.{" "}
          <button
            disabled={!!busy || !ready}
            onClick={() => save("save", true)}
          >
            Lưu và rời
          </button>{" "}
          · <button onClick={() => setLeaving(false)}>Ở lại</button> ·{" "}
          <button onClick={onBack}>Rời bản chỉnh sửa</button>
        </div>
      )}
      <div className="studio-top">
        <div>
          <p className="game-eyeline">Chuẩn bị hoạt động</p>
          <h1>{heading.name}</h1>
          <p>{heading.detail}</p>
        </div>
        <button
          disabled={!!busy || !ready}
          className="game-secondary"
          onClick={() => save()}
        >
          <Save size={17} />
          {busy === "save" ? "Đang lưu…" : "Lưu trò"}
        </button>
      </div>
      <div className="studio-grid">
        <fieldset className="studio-main" disabled={!!busy}>
          <label>
            Tên hoạt động
            <input
              value={activity.title}
              maxLength={120}
              onChange={(e) => update({ ...activity, title: e.target.value })}
            />
          </label>
          {activity.legs && (
            <details open className="leg-editor">
              <summary>Kịch bản · {activity.legs.length} chặng</summary>
              {activity.legs.map((leg, i) => (
                <label key={i}>
                  {leg.name}
                  <select
                    aria-label={"Cách chơi chặng " + (i + 1)}
                    value={leg.format}
                    onChange={(e) =>
                      update({
                        ...activity,
                        legs: activity.legs?.map((v, j) =>
                          i === j
                            ? {
                                ...v,
                                format: e.target.value as Activity["format"],
                              }
                            : v,
                        ),
                      })
                    }
                  >
                    {formats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <span>{legActivity(activity, i).questions.length} câu</span>
                  <textarea
                    aria-label={"Hướng dẫn chặng " + (i + 1)}
                    maxLength={240}
                    value={leg.instruction}
                    onChange={(e) =>
                      update({
                        ...activity,
                        legs: activity.legs?.map((item, j) =>
                          j === i
                            ? { ...item, instruction: e.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <button
                    className="game-back"
                    onClick={() => {
                      setReplaceLeg(i);
                      setUseCurrent(false);
                      setSection("ai");
                    }}
                  >
                    Soạn lại câu của chặng này
                  </button>
                </label>
              ))}
              <button
                className="game-back"
                onClick={() => update({ ...activity, legs: undefined })}
              >
                Chuyển về một kiểu chơi
              </button>
            </details>
          )}
          <div className="game-pills">
            {[
              ["questions", "Câu hỏi · " + activity.questions.length],
              ["source", "Nhập từ nguồn"],
              ["ai", "Soạn với AI"],
            ].map(([key, text]) => (
              <button
                key={key}
                aria-pressed={section === key}
                onClick={() => {
                  setSection(key);
                  setError("");
                }}
              >
                {text}
              </button>
            ))}
          </div>
          {section === "source" ? (
            <Sources
              initialDoc={initialDoc}
              selectedBlocks={selectedBlocks}
              apply={replaceQuestions}
              preview={(questions, title) =>
                replaceQuestions(questions, title, true)
              }
            />
          ) : section === "ai" ? (
            <div className="ai-form">
              {replaceLeg !== null && (
                <p>
                  Đang soạn chặng {replaceLeg + 1}{" "}
                  <button
                    className="game-back"
                    onClick={() => setReplaceLeg(null)}
                  >
                    Bỏ chọn chặng
                  </button>
                </p>
              )}
              <label>
                Thầy cô muốn lớp ôn gì?
                <textarea
                  rows={3}
                  value={prompt}
                  maxLength={1500}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ví dụ: 8 câu về lực ma sát cho lớp 6, có tình huống thực tế"
                />
              </label>
              {replaceLeg === null && (
                <label className="game-check">
                  <input
                    type="checkbox"
                    checked={multiStage}
                    onChange={(e) => setMultiStage(e.target.checked)}
                  />
                  Thiết kế trò mới gồm nhiều chặng, mỗi chặng có luật chơi riêng
                </label>
              )}
              <details>
                <summary>Tài liệu cho AI</summary>
                <label>
                  Trích đoạn bài học
                  <textarea
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    rows={4}
                  />
                </label>
                <button
                  className="game-secondary"
                  disabled={!ready}
                  onClick={() => {
                    if (auth())
                      void run("files", async () => {
                        const data = await gameRequest<{ files: typeof files }>(
                          "/api/libraries",
                        );
                        setFiles(data.files);
                        setFileList(true);
                      });
                  }}
                >
                  Chọn từ kho tài liệu
                </button>
                {fileList &&
                  (files.length ? (
                    <select
                      aria-label="Tài liệu nguồn"
                      defaultValue=""
                      onChange={(e) => {
                        const fid = e.target.value;
                        if (fid)
                          void run("file", async () => {
                            const { file } = await gameRequest<{
                              file: { fullText: string };
                            }>("/api/libraries/" + encodeURIComponent(fid));
                            setSource(file.fullText);
                          });
                      }}
                    >
                      <option value="">Chọn tài liệu</option>
                      {files.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p>Kho tài liệu đang trống.</p>
                  ))}
                <label className="game-check">
                  <input
                    type="checkbox"
                    checked={useCurrent}
                    onChange={(e) => setUseCurrent(e.target.checked)}
                  />
                  Giữ nguyên câu hỏi, đáp án và hình hiện tại
                </label>
              </details>
              <button
                className="game-primary"
                disabled={!prompt.trim() || !ready}
                onClick={generate}
              >
                <Sparkles size={16} />
                {busy === "ai" ? "Đang soạn…" : "Soạn bộ câu mới"}
              </button>
              <small>Dùng 2–10 credit cho mỗi lượt tạo thành công.</small>
            </div>
          ) : (
            <>
              <div className="question-list">
                {activity.questions.map((q, i) => (
                  <div key={i} className="question-row">
                    <button
                      className="question-toggle"
                      aria-expanded={editing === i}
                      onClick={() => setEditing(editing === i ? -1 : i)}
                    >
                      <b>{q.label || String(i + 1).padStart(2, "0")}</b>
                      <span>{q.prompt || "Câu hỏi mới"}</span>
                      {(!q.answer.trim() ||
                        (q.choices.length > 0 && !correctChoice(q))) && (
                        <small className="game-review">Kiểm tra đáp án</small>
                      )}
                      <ChevronDown size={15} />
                    </button>
                    {editing === i && (
                      <div className="question-fields">
                        <QuestionFigures figures={q.figures} />
                        <label>
                          Câu hỏi
                          <textarea
                            rows={2}
                            maxLength={2400}
                            value={q.prompt}
                            onChange={(e) =>
                              patch(i, { prompt: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Lựa chọn (mỗi dòng một phương án)
                          <textarea
                            rows={3}
                            value={q.choices.join("\n")}
                            onChange={(e) =>
                              patch(i, {
                                choices: e.target.value
                                  ? e.target.value.split("\n")
                                  : [],
                              })
                            }
                          />
                        </label>
                        <label>
                          Giải thích (tùy chọn)
                          <textarea
                            maxLength={1200}
                            value={q.explanation ?? ""}
                            onChange={(e) =>
                              patch(i, { explanation: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Đáp án
                          <input
                            maxLength={600}
                            value={q.answer}
                            onChange={(e) =>
                              patch(i, { answer: e.target.value })
                            }
                          />
                        </label>
                        <button
                          className="game-back"
                          onClick={() => editDeck(i)}
                        >
                          <Trash2 size={14} /> Xóa câu này
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <button
                className="game-secondary"
                disabled={activity.questions.length >= maxQuestions}
                onClick={() =>
                  editDeck(activity.questions.length, {
                    prompt: "",
                    answer: "",
                    choices: [],
                  })
                }
              >
                <Plus size={16} />
                Thêm câu hỏi
              </button>
            </>
          )}
        </fieldset>
        <aside className="studio-aside">
          <h2>Tổ chức trên lớp</h2>
          {!activity.legs && delivery !== "live" && (
            <label>
              Kiểu trò chơi
              <select
                value={activity.format}
                disabled={!!busy}
                onChange={(e) =>
                  update({
                    ...activity,
                    format: e.target.value as Activity["format"],
                  })
                }
              >
                {formats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <small>
            {Math.max(1, Math.ceil(activity.questions.length * 0.6))}–
            {Math.max(2, Math.ceil(activity.questions.length * 1.5))} phút ·{" "}
            {activity.questions.length} câu
          </small>
          <div className="studio-cta">
            {!activity.legs && (
              <div className="studio-delivery">
                <label>
                  <span>Hình thức tham gia</span>
                  <select
                    disabled={!!busy}
                    value={delivery}
                    onChange={(e) =>
                      configure({ delivery: e.target.value as typeof delivery })
                    }
                  >
                    <option value="projector">Máy chiếu</option>
                    <option value="live">Điện thoại</option>
                    <option value="paper">Phiếu giấy</option>
                  </select>
                </label>
                {delivery === "live" && (
                  <label>
                    <span>Cách trả lời trong phòng</span>
                    <select
                      disabled={!!busy}
                      value={mode}
                      onChange={(e) =>
                        configure({ mode: e.target.value as RoomMode })
                      }
                    >
                      <option value="quiz">Đố vui</option>
                      <option value="buzzer">Bấm chuông</option>
                      <option value="poll">Bình chọn</option>
                    </select>
                  </label>
                )}
              </div>
            )}
            <button
              className="game-primary"
              disabled={!!busy}
              onClick={() => {
                if (delivery !== "live") {
                  play();
                  return;
                }
                const issue = roomIssue(activity, mode);
                if (issue) setError(issue);
                else setPhoneTrial(true);
              }}
            >
              <Play size={17} /> Chơi thử
            </button>
            {delivery === "live" ? (
              <button
                className="game-secondary"
                disabled={!!busy || !ready}
                aria-label="Mở phòng cho học sinh"
                onClick={() => play(true)}
              >
                <Smartphone size={17} />
                {busy === "room" ? "Đang mở…" : "Mở phòng"}
              </button>
            ) : delivery === "paper" ? (
              <>
                <button
                  className="game-secondary"
                  onClick={() => {
                    const issue =
                      activity.format === "bingo"
                        ? playIssue(activity)
                        : !validActivity(activity)
                          ? "Hãy hoàn thiện câu hỏi trước khi in."
                          : "";
                    if (issue) setError(issue);
                    else window.print();
                  }}
                >
                  <Printer size={16} />
                  {activity.format === "bingo"
                    ? "In 12 phiếu Bingo"
                    : "In thẻ câu hỏi"}
                </button>
                <button
                  className="game-secondary"
                  onClick={() => play(false, activity, false)}
                >
                  Chiếu cho lớp
                </button>
              </>
            ) : (
              <button
                className="game-secondary"
                disabled={!!busy}
                onClick={() => play(false, activity, false)}
              >
                <Play size={17} /> Chiếu cho lớp
              </button>
            )}
          </div>
          <details className="game-config" inert={!!busy}>
            <summary>Tùy chỉnh</summary>
            <label className="game-check">
              <input
                type="checkbox"
                checked={!!settings.shuffle}
                onChange={(e) => configure({ shuffle: e.target.checked })}
              />{" "}
              Xáo thứ tự câu
            </label>
            {delivery === "live" && mode !== "poll" && (
              <label className="game-check">
                <input
                  type="checkbox"
                  checked={!!settings.ranking}
                  onChange={(e) => configure({ ranking: e.target.checked })}
                />{" "}
                Hiện bảng xếp hạng
              </label>
            )}
            {mode !== "poll" && delivery !== "paper" && (
              <label>
                Điểm mỗi câu đúng
                <select
                  value={settings.points ?? 1}
                  onChange={(e) =>
                    configure({ points: Number(e.target.value) })
                  }
                >
                  {[1, 2, 5, 10].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            {delivery === "live" && (
              <label>
                Thời gian mỗi câu
                <select
                  value={settings.seconds ?? 0}
                  onChange={(e) =>
                    configure({ seconds: Number(e.target.value) })
                  }
                >
                  <option value={0}>Giáo viên chủ động khóa</option>
                  {[15, 30, 60].map((n) => (
                    <option key={n} value={n}>
                      {n} giây
                    </option>
                  ))}
                </select>
              </label>
            )}
            {delivery === "projector" &&
              ["tiles", "race", "wheel", "quick"].includes(activity.format) && (
                <>
                  <label>
                    Số đội
                    <select
                      value={settings.teams?.length ?? 2}
                      onChange={(e) =>
                        configure({
                          teams: Array.from(
                            { length: Number(e.target.value) },
                            (_, i) => settings.teams?.[i] || "Đội " + (i + 1),
                          ),
                        })
                      }
                    >
                      {[2, 3, 4, 5, 6].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  {(settings.teams ?? ["Đội 1", "Đội 2"]).map(
                    (name, i, teams) => (
                      <label key={i}>
                        Tên đội {i + 1}
                        <input
                          maxLength={32}
                          value={name}
                          onChange={(e) =>
                            configure({
                              teams: teams.map((v, j) =>
                                j === i ? e.target.value : v,
                              ),
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </>
              )}
          </details>
          <div className="game-actions">
            <button
              className="game-back"
              disabled={!!busy || !ready}
              onClick={() => setSharing(true)}
            >
              {published ? "Cập nhật bản công khai" : "Chia sẻ cộng đồng"}
            </button>
            {published && (
              <button
                className="game-back"
                disabled={!!busy || !ready}
                onClick={() => save("unpublish")}
              >
                Gỡ chia sẻ
              </button>
            )}
            {id && (
              <button
                className="game-back"
                disabled={!!busy || !ready}
                onClick={() => save("save", false, true)}
              >
                Nhân bản
              </button>
            )}
          </div>
          {published && (hasPrivateChanges || dirty) && (
            <small>Có thay đổi riêng chưa đưa lên cộng đồng.</small>
          )}
          {(error || notice) && (
            <p className="game-msg" role={error ? "alert" : "status"}>
              {error || notice}
            </p>
          )}
        </aside>
      </div>
      {sharing && (
        <GameDialog label="Nội dung chia sẻ" onClose={() => setSharing(false)}>
          <div className="game-sharing">
            <h2>Chia sẻ với cộng đồng</h2>
            <p>
              {activity.title} · {activity.questions.length} câu
            </p>
            <p>
              Giáo viên khác sẽ thấy các câu, hình và đáp án hiển thị bên dưới.
            </p>
            <ol>
              {activity.questions.map((q, i) => (
                <li key={i}>
                  <b>Câu {i + 1}</b>
                  <GameText text={q.prompt} />
                  <QuestionFigures figures={q.figures} />
                  <QuestionOptions choices={q.choices} />
                  <small>
                    Đáp án · <GameText text={correctChoice(q) ?? q.answer} />
                  </small>
                  {q.explanation && (
                    <small>
                      <GameText text={q.explanation} />
                    </small>
                  )}
                </li>
              ))}
            </ol>
            <div className="game-actions">
              <button
                className="game-secondary"
                onClick={() => setSharing(false)}
              >
                Đóng
              </button>
              <button
                className="game-primary"
                onClick={() => {
                  if (!user) {
                    setSharing(false);
                    auth();
                  } else save("publish");
                }}
                disabled={!!busy || !ready}
              >
                {published ? "Xác nhận cập nhật công khai" : "Công khai trò"}
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
        </GameDialog>
      )}
      {stage && (
        <Projector
          activity={stage.activity}
          trial={stage.trial}
          onClose={() => setStage(null)}
        />
      )}
      {phoneTrial && (
        <PhoneTrial
          activity={activity}
          mode={mode}
          onClose={() => setPhoneTrial(false)}
        />
      )}
      <div className="game-print">
        <h1>{activity.title}</h1>
        {activity.format === "bingo" ? (
          <BingoSheets questions={activity.questions} />
        ) : (
          <div>
            {activity.questions.map((q, i) => (
              <article key={i}>
                <b>Câu {i + 1}</b>
                <p>
                  <GameText text={q.prompt} />
                </p>
                {q.figures?.map((f, i) => (
                  <img key={i} src={f.src} alt={f.alt} />
                ))}
                {q.choices.map((c, j) => (
                  <p key={j}>
                    {String.fromCharCode(65 + j)}. <GameText text={c} />
                  </p>
                ))}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
