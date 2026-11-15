import type { Metadata } from "next";
import { TerritoryWorkspace } from "../../../components/territory-workspace";
import "./territory.css";

export const metadata: Metadata = { title: "Territoire et logistique · Agora" };

export default function Page() {
  return <TerritoryWorkspace />;
}
