import type { ReactNode } from "react";
import { FlashProvider } from "@/components/curriculum/master-actions";

export default function CurriculumLayout({ children }: { children: ReactNode }) {
  return <FlashProvider>{children}</FlashProvider>;
}
