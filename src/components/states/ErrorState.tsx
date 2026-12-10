import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  body?: string;
  onRetry: () => void;
}

export function ErrorState({
  title = "Couldn't load this page",
  body = "Check your connection and try again.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center rounded-3xl border border-destructive/30 bg-glass px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-destructive" />
      <h2 className="mt-3 text-lg font-heading font-bold text-foreground">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      <Button type="button" className="mt-5" onClick={onRetry}>
        <RotateCcw className="mr-2 h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}
