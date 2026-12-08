import { renderMath, splitMath } from "@/lib/math";
export function GameText({ text }: { text: string }) {
  return (
    <>
      {splitMath(text).map((part, i) =>
        part.type === "text" ? (
          part.value
        ) : (
          <span
            key={i}
            dangerouslySetInnerHTML={{
              __html: renderMath(part.latex, part.display, "mathml"),
            }}
          />
        ),
      )}
    </>
  );
}
