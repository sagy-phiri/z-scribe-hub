import { forwardRef } from "react";

interface ShareCardProps {
  title: string;          // e.g. "92% on Biology Cell Division"
  subjectIcon: string;
  subjectName: string;
  metric: string;         // big text e.g. "A" or "92%"
  subline?: string;       // e.g. "Predicted grade"
  handle?: string;
}

const ShareCard = forwardRef<HTMLDivElement, ShareCardProps>(
  ({ title, subjectIcon, subjectName, metric, subline, handle }, ref) => (
    <div
      ref={ref}
      style={{ width: 600, height: 600 }}
      className="relative overflow-hidden rounded-3xl"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/80 to-accent" />
      <div className="absolute -top-20 -right-20 h-60 w-60 rounded-full bg-primary-foreground/10 blur-3xl" />
      <div className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-primary-foreground/10 blur-3xl" />

      <div className="relative h-full flex flex-col p-12 text-primary-foreground">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold tracking-widest opacity-80">Z-SCRIBE · LGCSE</div>
          <div className="text-5xl">{subjectIcon}</div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <div className="text-base opacity-80 uppercase tracking-widest mb-4">{subline || "I just scored"}</div>
          <div className="text-9xl font-heading font-black leading-none drop-shadow-lg">{metric}</div>
          <div className="text-2xl font-heading font-bold mt-6 max-w-xs">{title}</div>
          <div className="text-base opacity-80 mt-2">{subjectName}</div>
        </div>

        <div className="flex items-center justify-between text-xs font-bold opacity-90">
          <span>{handle ? `— ${handle}` : "Powered by AI tutoring"}</span>
          <span>zscribe.app</span>
        </div>
      </div>
    </div>
  )
);

ShareCard.displayName = "ShareCard";
export default ShareCard;
