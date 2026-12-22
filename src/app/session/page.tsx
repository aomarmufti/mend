import { SessionRunner } from "@/components/session/SessionRunner";

export default async function SessionPage({ searchParams }: { searchParams: Promise<{ slot?: string }> }) {
  const { slot } = await searchParams;
  return <SessionRunner slot={slot === "morning" || slot === "night" ? slot : undefined} />;
}
