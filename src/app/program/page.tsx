import type { Metadata } from "next";
import { ProgramEditor } from "@/components/program-editor";

export const metadata: Metadata = { title: "Program" };

export default function ProgramPage() {
  return <ProgramEditor />;
}
