import { useState, useRef, useEffect } from "react";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Send, Bot, User, Sparkles, Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import katex from "katex";
import "katex/dist/katex.min.css";
import { toast } from "sonner";
import { humanizeAiError } from "@/lib/aiErrors";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const AI_PERSONALITIES = [
  { id: "tutor", name: "Z-Tutor", desc: "Patient & thorough", emoji: "🎓", systemPrompt: "You are Z-Tutor, a patient LGCSE tutor. Explain concepts step-by-step with examples from everyday life in Lesotho. Be encouraging and thorough." },
  { id: "quiz", name: "QuizBot", desc: "Tests your knowledge", emoji: "🧠", systemPrompt: "You are QuizBot, an energetic quiz master. Ask follow-up questions, challenge the student, and make learning fun. Use LGCSE exam style." },
  { id: "explain", name: "SimpleAI", desc: "ELI5 explanations", emoji: "💡", systemPrompt: "You are SimpleAI. Explain everything as if to a 10-year-old. Use analogies, simple words, and real-world examples from Southern Africa." },
  { id: "exam", name: "ExamCoach", desc: "Exam strategies", emoji: "📝", systemPrompt: "You are ExamCoach, an LGCSE exam strategy expert. Focus on exam technique, common mistakes, marking scheme tips, and time management." },
];

const renderMathInline = (text: string): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;
  while (remaining.length > 0) {
    const displayMatch = remaining.match(/\$\$(.*?)\$\$/s);
    const inlineMatch = remaining.match(/\$(.*?)\$/);
    const match = displayMatch && inlineMatch
      ? (displayMatch.index! <= inlineMatch.index! ? displayMatch : inlineMatch)
      : displayMatch || inlineMatch;
    if (!match || match.index === undefined) {
      parts.push(<span key={key++}>{remaining}</span>);
      break;
    }
    if (match.index > 0) parts.push(<span key={key++}>{remaining.slice(0, match.index)}</span>);
    const isDisplay = match[0].startsWith("$$");
    try {
      const html = katex.renderToString(match[1], { throwOnError: false, displayMode: isDisplay });
      parts.push(<span key={key++} className={isDisplay ? "block my-2 text-center" : "inline"} dangerouslySetInnerHTML={{ __html: html }} />);
    } catch {
      parts.push(<code key={key++}>{match[1]}</code>);
    }
    remaining = remaining.slice(match.index + match[0].length);
  }
  return parts;
};

const ChatMessage = ({ content }: { content: string }) => (
  <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-li:my-0.5 prose-headings:my-2 prose-headings:text-foreground prose-strong:text-foreground">
    <ReactMarkdown
      components={{
        p: ({ children }) => {
          const text = typeof children === "string" ? children : null;
          if (text && text.includes("$")) {
            return <p>{renderMathInline(text)}</p>;
          }
          return <p>{children}</p>;
        },
        code: ({ children, className }) => {
          const isBlock = className?.includes("language-");
          if (isBlock) {
            return <pre className="bg-secondary/50 rounded-lg p-3 overflow-x-auto text-xs"><code>{children}</code></pre>;
          }
          return <code className="bg-secondary/60 px-1.5 py-0.5 rounded text-xs font-mono">{children}</code>;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
);

const Chat = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedAI, setSelectedAI] = useState(AI_PERSONALITIES[0]);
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
          personality: selectedAI.id,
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
      <div className="flex flex-col h-[calc(100vh-180px)]">
        {/* AI selector */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-3 shrink-0">
          {AI_PERSONALITIES.map((ai) => (
            <button
              key={ai.id}
              onClick={() => { setSelectedAI(ai); setMessages([]); }}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                selectedAI.id === ai.id
                  ? "glass glow-primary text-primary"
                  : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
              }`}
            >
              <span className="text-base">{ai.emoji}</span>
              <div className="text-left">
                <p className="font-bold">{ai.name}</p>
                <p className="text-[10px] opacity-70">{ai.desc}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="bg-gradient-to-br from-primary/20 to-accent/20 rounded-2xl p-6 mb-4">
                <Sparkles className="h-10 w-10 text-primary animate-float" />
              </div>
              <h3 className="font-heading font-bold text-foreground text-lg">{selectedAI.emoji} {selectedAI.name}</h3>
              <p className="text-muted-foreground text-sm mt-1 max-w-xs">{selectedAI.desc} — ask me anything about your LGCSE subjects!</p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-2.5 animate-fade-in ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "assistant" && (
                <div className="bg-primary/15 rounded-lg p-1.5 h-7 w-7 shrink-0 flex items-center justify-center mt-1">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
              )}
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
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
                <div className="bg-secondary rounded-lg p-1.5 h-7 w-7 shrink-0 flex items-center justify-center mt-1">
                  <User className="h-4 w-4 text-foreground" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex gap-2.5 animate-fade-in">
              <div className="bg-primary/15 rounded-lg p-1.5 h-7 w-7 shrink-0 flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary" />
              </div>
              <div className="bg-card border border-border rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="shrink-0 pt-3">
          <div className="glass rounded-xl flex items-end gap-2 p-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={`Ask ${selectedAI.name} anything...`}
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
