import { AiConsent } from "@/components/coach/AiConsent";

export default function CoachLayout({ children }: { children: React.ReactNode }) {
  return <AiConsent>{children}</AiConsent>;
}
