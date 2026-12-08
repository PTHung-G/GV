"use client";
import { useState } from "react";
import {
  correctChoice,
  isCorrect,
  type Activity,
  type RoomMode,
} from "@/lib/games/activity";
import { GameDialog } from "./dialog";
import { GameText } from "./game-text";
import { QuestionFigures } from "./question-content";
import { AnswerForm } from "./room";
import { BuzzerKey, BuzzerSignal } from "./buzzer-stage";
import { BallotStatus, QuizTrack, Votes } from "./live-boards";
export function PhoneTrial({
  activity,
  mode,
  onClose,
}: {
  activity: Activity;
  mode: RoomMode;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0),
    [response, setResponse] = useState<string | null>(null),
    [buzz, setBuzz] = useState(false),
    [score, setScore] = useState(0);
  const q = activity.questions[index],
    points = activity.settings?.points ?? 1;
  return (
    <GameDialog label="Chơi thử trên điện thoại" onClose={onClose}>
      <div
        className={
          "game-sharing phone-trial" +
          (mode === "buzzer" ? " buzzer-trial" : ` live-${mode}`)
        }
      >
        <p className="game-eyeline">Đang chơi thử · Màn hình học sinh</p>
        {!q ? (
          <>
            <h2>Hoàn thành lượt chơi thử</h2>
            {mode !== "poll" && <p>{score} điểm</p>}
          </>
        ) : (
          <>
            <p>
              Câu {index + 1}/{activity.questions.length}
            </p>
            {mode === "quiz" && (
              <QuizTrack round={index} total={activity.questions.length} />
            )}
            {mode === "poll" && <BallotStatus received={response !== null} />}
            <h2 className="trial-question" key={index}>
              <GameText text={q.prompt} />
            </h2>
            <QuestionFigures figures={q.figures} />
            {response !== null ? (
              <>
                {mode === "poll" ? (
                  <Votes
                    responses={1}
                    chart
                    tally={q.choices.map((choice) => ({
                      choice,
                      count: Number(choice === response),
                    }))}
                  />
                ) : (
                  <div
                    className="stage-answer"
                    data-correct={isCorrect(q, response)}
                  >
                    <small>
                      {isCorrect(q, response)
                        ? "Trả lời đúng"
                        : "Trả lời chưa đúng"}
                    </small>
                    <GameText text={correctChoice(q) ?? q.answer} />
                  </div>
                )}
                <button
                  className="game-primary"
                  onClick={() => {
                    setIndex(index + 1);
                    setResponse(null);
                    setBuzz(false);
                  }}
                >
                  {index + 1 === activity.questions.length
                    ? "Xem kết quả"
                    : "Câu tiếp theo"}
                </button>
              </>
            ) : mode === "buzzer" && !buzz ? (
              <BuzzerSignal status="open" title="Chuông đã mở">
                <BuzzerKey onBuzz={() => setBuzz(true)} />
              </BuzzerSignal>
            ) : (
              <>
                {mode === "buzzer" && (
                  <BuzzerSignal
                    status="claimed"
                    title="Bạn giành quyền trả lời"
                  />
                )}
                <AnswerForm
                  key={index}
                  state={{ question: q, mode }}
                  disabled={false}
                  send={(value) => {
                    setResponse(value);
                    if (mode !== "poll" && isCorrect(q, value))
                      setScore((n) => n + points);
                  }}
                />
              </>
            )}
          </>
        )}
        <button className="game-secondary" onClick={onClose}>
          Đóng chơi thử
        </button>
      </div>
    </GameDialog>
  );
}
