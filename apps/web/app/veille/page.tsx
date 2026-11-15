import type { Metadata } from "next";
import { ResearchMonitor } from "../../components/research-monitor";

export const metadata: Metadata = { title: "Veille des sources | Agora" };

export default function Page() {
  return <ResearchMonitor />;
}
