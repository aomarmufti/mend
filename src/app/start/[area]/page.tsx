import { notFound } from "next/navigation";
import { bodyAreas, conditionsForArea, getArea } from "@/data/conditions";
import { ConditionPicker } from "@/components/start/ConditionPicker";
import { SetupHeader } from "@/components/flow/SetupHeader";
import { BodyAreaIcon } from "@/components/BodyAreaIcon";

export function generateStaticParams() {
  return bodyAreas.map((area) => ({ area: area.slug }));
}

export default async function AreaPage({
  params,
  searchParams,
}: {
  params: Promise<{ area: string }>;
  searchParams: Promise<{ add?: string }>;
}) {
  const { area: areaSlug } = await params;
  const { add } = await searchParams;
  const area = getArea(areaSlug);
  if (!area) notFound();
  const q = add === "1" ? "?add=1" : "";

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-10">
      <SetupHeader
        step={2}
        back={`/start${q}`}
        title="What's the problem?"
        subtitle="Pick the closest match. If a clinician has diagnosed you, use that."
      />
      <div className="mt-4 flex items-center gap-3">
        <BodyAreaIcon slug={area.slug} className="h-12 w-12 drop-shadow-[0_6px_14px_rgba(52,140,170,0.18)]" />
        <div>
          <p className="font-sans text-sm font-extrabold">{area.label}</p>
          <p className="font-sans text-xs text-ink/55">{area.blurb}</p>
        </div>
      </div>
      <ConditionPicker conditions={conditionsForArea(areaSlug)} adding={add === "1"} />
    </div>
  );
}
