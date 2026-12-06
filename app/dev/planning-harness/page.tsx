import { notFound } from "next/navigation";
import { PlanningHarnessClient } from "./PlanningHarnessClient";

export const dynamic = "force-dynamic";

export default function PlanningHarnessPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <PlanningHarnessClient />;
}
