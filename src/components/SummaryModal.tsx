import { X } from "lucide-react";

interface SummaryModalProps {
  summary: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

const SummaryModal = ({ summary, loading, error, onClose }: SummaryModalProps) => {
  if (!loading && !summary && !error) return null;

  return (
    <div className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="mt-4 text-muted-foreground text-sm">Generating summary...</p>
          </div>
        )}

        {error && (
          <div className="text-center py-8">
            <p className="text-destructive font-medium">{error}</p>
            <button
              onClick={onClose}
              className="mt-4 px-5 py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors text-sm"
            >
              Go Back
            </button>
          </div>
        )}

        {summary && !loading && (
          <>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-heading font-bold text-card-foreground">Topic Summary</h3>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="prose prose-sm max-w-none text-card-foreground">
              {summary.split("\n").map((line, i) => (
                <p key={i} className="mb-3 leading-relaxed">
                  {line}
                </p>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SummaryModal;
