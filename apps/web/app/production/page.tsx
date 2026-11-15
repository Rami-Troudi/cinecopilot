import type { Metadata } from "next";
import { ProductionWorkspace } from "../../components/production-workspace";
import "./production.css";

export const metadata: Metadata = { title: "Production · Agora" };

export default function Page() {
  return <ProductionWorkspace />;
}
