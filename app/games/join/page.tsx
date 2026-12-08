import { GameRoom } from "@/components/games/room";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; host?: string; projection?: string }>;
}) {
  const params = await searchParams;
  return (
    <GameRoom
      key={
        String(params.code ?? "") +
        String(params.host ?? "") +
        String(params.projection ?? "")
      }
      code={/^\d{6}$/.test(params.code || "") ? params.code! : ""}
      host={params.host === "1" && /^\d{6}$/.test(params.code || "")}
      projection={
        typeof params.projection === "string" ? params.projection : undefined
      }
    />
  );
}
