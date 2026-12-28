import type { Metadata } from "next";
import { TerritoryWorkspace } from "../../../components/territory-workspace";
import "./territory.css";

export const metadata: Metadata = { title: "Territory and logistics · Agora" };

export default function Page() {
  return <TerritoryWorkspace />;
}
