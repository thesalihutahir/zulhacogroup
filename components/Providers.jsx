"use client";
import { FeedbackProvider } from "@/components/ui/feedback";

export default function Providers({ children }) {
  return <FeedbackProvider>{children}</FeedbackProvider>;
}
