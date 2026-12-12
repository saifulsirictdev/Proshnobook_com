import type { Metadata } from "next";
import ProtectedQuestionBuilder from "@/components/protected-question-builder";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default ProtectedQuestionBuilder;
