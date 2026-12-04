import Seo from "@/components/Seo";
import StudentText from "@/components/StudentText";
import { useState, useRef } from "react";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Camera, Upload, Loader2, BookOpen, Sparkles, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { humanizeAiError } from "@/lib/aiErrors";

const Scanner = () => {
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ question: string; explanation: string; solution: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => setImage(e.target?.result as string);
    reader.readAsDataURL(file);
    setResult(null);
  };

  const analyzeImage = async () => {
    if (!image) return;
    setLoading(true);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke("scan-question", {
        body: { image },
      });
      if (error) throw error;
      if (data?.fallback) throw new Error(data.message || "Could not read this question. Try a clearer photo.");
      setResult(data);
    } catch (err) {
      const f = humanizeAiError(err);
      toast.error(f.title, { description: f.message });
      setResult({ question: f.title, explanation: f.message, solution: "Try again with a clearer photo, or type the question into Chat." });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setResult(null);
  };

  return (
    <LivingLayout>
      <Seo title="Homework Scanner — Z-Scribe" description="Snap a photo of a question and get a worked LGCSE-style solution." path="/scanner" />
      <div className="space-y-5 max-w-2xl mx-auto">
        <div className="text-center">
          <div className="inline-flex bg-gradient-to-br from-primary/20 to-glow-accent/20 rounded-2xl p-4 mb-3">
            <Camera className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-xl font-heading font-bold text-foreground">AI Question Scanner</h2>
          <p className="text-sm text-muted-foreground mt-1">Take a photo or upload an image of any question</p>
        </div>

        {!image ? (
          <div className="glass rounded-2xl p-8 text-center space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button onClick={() => cameraRef.current?.click()} className="gap-2 glow-primary">
                <Camera className="h-4 w-4" /> Take Photo
              </Button>
              <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2">
                <Upload className="h-4 w-4" /> Upload Image
              </Button>
            </div>
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
            <p className="text-xs text-muted-foreground">Supports photos of textbook questions, worksheets, and exam papers</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Image preview */}
            <div className="glass rounded-xl overflow-hidden">
              <img src={image} alt="Question" className="w-full max-h-64 object-contain bg-secondary/30" />
              <div className="p-3 flex gap-2">
                <Button onClick={analyzeImage} disabled={loading} className="flex-1 gap-2">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {loading ? "Analyzing..." : "Analyze Question"}
                </Button>
                <Button variant="outline" onClick={reset} className="gap-1">
                  <RotateCcw className="h-4 w-4" /> New
                </Button>
              </div>
            </div>

            {/* Result */}
            {result && (
              <div className="space-y-3 animate-fade-in">
                {result.question && result.question !== "Error" && (
                  <div className="glass rounded-xl p-4">
                    <h4 className="text-xs font-bold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5" /> Question Detected
                    </h4>
                    <StudentText className="text-sm text-card-foreground">{result.question}</StudentText>
                  </div>
                )}

                <div className="glass rounded-xl p-4 border-l-4 border-primary">
                  <h4 className="text-xs font-bold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Simple Explanation
                  </h4>
                  <StudentText className="text-sm text-card-foreground leading-relaxed">{result.explanation}</StudentText>
                </div>

                {result.solution && (
                  <div className="glass rounded-xl p-4 border-l-4 border-stat-green">
                    <h4 className="text-xs font-bold text-stat-green uppercase tracking-wider mb-2">✅ Step-by-Step Solution</h4>
                    <StudentText className="text-sm text-card-foreground leading-relaxed">{result.solution}</StudentText>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Scanner;
