import { AlurApp } from "@/components/AlurApp";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function FlowPage({ params }: PageProps) {
  const { id } = await params;
  return <AlurApp initialFlowId={id} />;
}
