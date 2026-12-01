export function AnswerKeyReview({ notes, onReviewed }: { notes?: string[]; onReviewed: () => void }) {
  if (!notes?.length) return null;
  return (
    <div className="my-2 rounded-md border border-warn/30 bg-warn/10 px-3 py-2 text-xs">
      <strong className="text-warn">Cần duyệt</strong>
      <ul className="my-1 list-disc space-y-1 pl-4">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <button
        type="button"
        className="rounded px-1 py-1 font-medium text-accent hover:underline"
        onClick={onReviewed}
      >
        Đã duyệt câu này
      </button>
    </div>
  );
}
