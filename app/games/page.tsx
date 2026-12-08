import { Games } from "@/components/games/library";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string; blocks?: string }>;
}) {
  const params = await searchParams;
  return (
    <Games
      docId={typeof params.doc === "string" ? params.doc : undefined}
      selectedBlocks={
        typeof params.blocks === "string"
          ? params.blocks.slice(0, 2500)
          : undefined
      }
    />
  );
}
