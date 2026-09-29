import Seo from "@/components/Seo";
import { useState, useRef, useEffect } from "react";
import LivingLayout from "@/components/LivingLayout";
import ZScribeLogo from "@/components/ZScribeLogo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Send, User, Loader2, ShieldCheck } from "lucide-react";
import StudentText from "@/components/StudentText";
import { toast } from "sonner";
import { humanizeAiError } from "@/lib/aiErrors";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const ChatMessage = ({ content }: { content: string }) => (
  <StudentText className="prose prose-sm dark:prose-invert max-w-none text-card-foreground prose-p:my-2 prose-p:leading-7 prose-li:my-1 prose-li:leading-6">{content}</StudentText>
);

const Chat = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg: Message = { role: "user", content: input };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("ai-chat", {
        body: {
          messages: newMessages,
          personality: "tutor",
        },
      });
      if (error) throw error;
      setMessages([...newMessages, { role: "assistant", content: data.reply }]);
    } catch (err) {
      const f = humanizeAiError(err);
      toast.error(f.title, { description: f.message });
      setMessages([...newMessages, { role: "assistant", content: `⚠️ **${f.title}** — ${f.message} You can retry, or keep studying with your saved summaries and questions.` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LivingLayout>
      <Seo title="AI Study Tutor Chat — Z-Scribe" description="Ask an AI tutor about any LGCSE topic and get clear, step-by-step explanations." path="/chat" />
      <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-4xl flex-col py-4 sm:py-6">
        <header className="mb-4 flex items-center justify-between rounded-2xl border border-border/60 bg-card/80 px-4 py-3 shadow-sm backdrop-blur-xl sm:px-5">
          <div className="flex items-center gap-3">
            <ZScribeLogo size={42} />
            <div>
              <h1 className="font-heading text-lg font-bold tracking-tight text-foreground sm:text-xl">Z-Scribe</h1>
              <p className="text-xs text-muted-foreground">Your intelligent study assistant</p>
            </div>
          </div>
          <div className="hidden items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5" /> Ready to help
          </div>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto rounded-2xl border border-border/60 bg-card/45 px-3 py-4 shadow-sm backdrop-blur-sm sm:px-5">
          {messages.length === 0 && (
            <div className="flex min-h-[min(55vh,34rem)] flex-col items-center justify-center px-4 text-center">
              <ZScribeLogo size={76} className="mb-5" />
              <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">What are you studying today?</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Ask Z-Scribe to explain a concept, work through a calculation, create practice questions, or help you prepare for an exam.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
                {['Explain a topic', 'Make a quiz', 'Check my answer'].map((suggestion) => (
                  <span key={suggestion} className="rounded-full border border-border bg-background/70 px-3 py-1.5">{suggestion}</span>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-2.5 animate-fade-in ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "assistant" && (
                <ZScribeLogo size={30} className="mt-1 shrink-0" />
              )}
              <div className={`max-w-[min(88%,48rem)] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary text-primary-foreground rounded-br-md"
                  : "bg-card border border-border rounded-bl-md shadow-sm"
              }`}>
                {msg.role === "assistant" ? (
                  <ChatMessage content={msg.content} />
                ) : (
                  msg.content
                )}
              </div>
              {msg.role === "user" && (
                <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary p-1.5">
                  <User className="h-4 w-4 text-foreground" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex gap-2.5 animate-fade-in">
              <ZScribeLogo size={30} className="shrink-0" />
              <div className="bg-card border border-border rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 pt-3">
          <div className="glass flex items-end gap-2 rounded-2xl p-2 shadow-lg shadow-primary/5">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder="Ask Z-Scribe anything..."
              className="flex-1 bg-transparent text-foreground text-sm resize-none min-h-[40px] max-h-[120px] px-3 py-2 focus:outline-none placeholder:text-muted-foreground"
              rows={1}
            />
            <Button onClick={sendMessage} disabled={loading || !input.trim()} size="icon" className="shrink-0 rounded-lg">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </LivingLayout>
  );
};

export default Chat;
