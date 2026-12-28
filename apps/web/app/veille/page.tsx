import type { Metadata } from "next";
import { ResearchMonitor } from "../../components/research-monitor";

export const metadata: Metadata = { title: "Source monitoring | Agora" };

export default function Page() {
  return <ResearchMonitor />;
}
