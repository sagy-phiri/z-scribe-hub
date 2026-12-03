import Seo from "@/components/Seo";
import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import LivingLayout from "@/components/LivingLayout";
import ZScribeLogo from "@/components/ZScribeLogo";
import StudentText from "@/components/StudentText";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { subjects } from "@/data/subjects";
import { toast } from "sonner";
import {
  Send, Square, Plus, Trash2, Copy, RotateCcw, Pencil, ImagePlus, X, MessagesSquare, Search, Check, Pin, Loader2,
} from "lucide-react";

interface Msg { id?: string; role: "user" | "assistant"; content: string; images?: string[] }
interface Thread { id: string; title: string; pinned: boolean; updated_at: string }

const MODES = [
  { id: "tutor", label: "Tutor" },
  { id: "quiz", label: "Quiz me" },
  { id: "simple", label: "Simple" },
  { id: "exam", label: "Exam coach" },
];
const STARTERS = [
  "Explain photosynthesis simply",
  "Quiz me on quadratic equations",
  "How do I answer 'describe' questions?",
  "Balance: Fe + O₂ → Fe₂O₃",
];

const splitFollowups = (text: string) => {
  const m = text.match(/\n?FOLLOWUPS:\s*(.+)\s*$/i);
  if (!m) return { body: text.replace(/\n?FOLLOWUPS:?\s*$/i, ""), followups: [] as string[] };
  return { body: text.slice(0, m.index).trimEnd(), followups: m[1].split("|").map((s) => s.trim()).filter(Boolean).slice(0, 3) };
};

const compressImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });

const Chat = () => {
  const { threadId } = useParams();
  const navigate = useNavigate();
  const { isSuperAdmin, hasPermission } = useAdminAccess();
  const canTestProviders = isSuperAdmin || hasPermission("ai");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [search, setSearch] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [mode, setMode] = useState("tutor");
  const [subject, setSubject] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const activeRequestThreadRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadThreads = useCallback(async () => {
    const { data } = await supabase.from("chat_threads").select("id,title,pinned,updated_at")
      .order("pinned", { ascending: false }).order("updated_at", { ascending: false }).limit(100);
    setThreads((data as Thread[]) ?? []);
  }, []);

  useEffect(() => { loadThreads(); }, [loadThreads]);

  useEffect(() => {
    if (activeRequestThreadRef.current !== (threadId ?? null)) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
    setEditingIdx(null);
    if (!threadId) { setMessages([]); inputRef.current?.focus(); return; }
    let cancelled = false;
    supabase.from("chat_messages").select("id,role,content,attachments").eq("thread_id", threadId).order("created_at")
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) { toast.error("Couldn't open that chat"); return; }
        setMessages((data ?? []).map((m: any) => ({ id: m.id, role: m.role, content: m.content, images: m.attachments ?? [] })));
        inputRef.current?.focus();
      });
    return () => { cancelled = true; };
  }, [threadId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const saveMessage = async (tid: string, m: Msg) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return undefined;
    const { data, error } = await supabase.from("chat_messages")
      .insert({ thread_id: tid, user_id: user.id, role: m.role, content: m.content, attachments: m.images ?? [] })
      .select("id").single();
    if (error) { console.error(error); toast.error("Couldn't save this message"); return undefined; }
    return data.id as string;
  };

  const ensureThread = async (firstText: string): Promise<string | null> => {
    if (threadId) return threadId;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Please sign in to chat"); return null; }
    const title = firstText.slice(0, 60) || "Photo question";
    const { data, error } = await supabase.from("chat_threads")
      .insert({ user_id: user.id, title, subject: subject || null }).select("id").single();
    if (error) { toast.error("Couldn't start a new chat"); return null; }
    return data.id;
  };

  const run = async (tid: string, convo: Msg[]) => {
    setStreaming(true);
    setMessages([...convo, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    abortRef.current = controller;
    activeRequestThreadRef.current = tid;
    let text = "";
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${SUPABASE_URL}/functions/v1/ai-chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ messages: convo.map(({ role, content, images }) => ({ role, content, images })), mode, subject: subject || undefined }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "The AI tutor is unavailable right now.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          const line = p.replace(/^data:\s*/, "");
          if (line === "[DONE]") continue;
          try { text += JSON.parse(line).t ?? ""; } catch { /* skip */ }
        }
        setMessages([...convo, { role: "assistant", content: text }]);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        toast.error("Z-Scribe couldn't reply", { description: e?.message });
        if (!text) {
          setMessages(convo);
          setStreaming(false);
          abortRef.current = null;
          activeRequestThreadRef.current = null;
          return;
        }
      }
    }
    setStreaming(false);
    abortRef.current = null;
    if (text) {
      const id = await saveMessage(tid, { role: "assistant", content: text });
      setMessages([...convo, { id, role: "assistant", content: text }]);
      await supabase.from("chat_threads").update({ updated_at: new Date().toISOString() }).eq("id", tid);
      loadThreads();
    }
    inputRef.current?.focus();
    abortRef.current = null;
    activeRequestThreadRef.current = null;
  };

  const runProviderTests = async (tid: string, convo: Msg[], prompt: string) => {
    setStreaming(true);
    setMessages([...convo, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    abortRef.current = controller;
    activeRequestThreadRef.current = tid;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${SUPABASE_URL}/functions/v1/ai`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ action: "test-providers", prompt }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message || "Provider tests could not be completed.");
      }

      const results = payload.data.results as Array<{
        provider: string;
        secretName: string;
        status: "success" | "error" | "missing";
        latencyMs: number;
        httpStatus?: number;
        model?: string;
        output?: string;
        error?: string;
      }>;
      const report = [
        `Provider key test results for: ${JSON.stringify(prompt)}`,
        "",
        ...results.flatMap((result) => {
          const label = `${result.provider} / ${result.secretName}`;
          if (result.status === "success") {
            return [
              `### PASS — ${label}`,
              `HTTP ${result.httpStatus ?? "unknown"} · ${result.latencyMs} ms · ${result.model ?? "model unknown"}`,
              "",
              "```text",
              result.output ?? "",
              "```",
              "",
            ];
          }
          if (result.status === "missing") {
            return [`### NOT CONFIGURED — ${label}`, result.error ?? "", ""];
          }
          return [
            `### FAIL — ${label}`,
            `HTTP ${result.httpStatus ?? "unknown"} · ${result.latencyMs} ms`,
            result.error ?? "The provider request failed without a reason.",
            "",
          ];
        }),
        "Only text-generation provider secrets are tested here. Image-generation, email, search, and other service credentials require separate checks.",
      ].join("\n");
      const id = await saveMessage(tid, { role: "assistant", content: report });
      setMessages([...convo, { id, role: "assistant", content: report }]);
      await supabase.from("chat_threads").update({ updated_at: new Date().toISOString() }).eq("id", tid);
      loadThreads();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Provider tests could not be completed.";
      toast.error("Provider test failed", { description: message });
      setMessages(convo);
    } finally {
      setStreaming(false);
      abortRef.current = null;
      activeRequestThreadRef.current = null;
      inputRef.current?.focus();
    }
  };

  const send = async (override?: string) => {
    const content = (override ?? input).trim();
    if ((!content && !images.length) || streaming) return;
    const testCommand = content.match(/^\/test-providers(?:\s+([\s\S]*))?$/i);
    if (testCommand && !canTestProviders) {
      toast.error("Only AI administrators can test provider keys.");
      return;
    }
    if (testCommand && images.length) {
      toast.error("Remove attached images before running a provider test.");
      return;
    }
    const tid = await ensureThread(content);
    if (!tid) return;
    let base = messages;
    if (editingIdx !== null) {
      const dropIds = messages.slice(editingIdx).map((m) => m.id).filter(Boolean) as string[];
      if (dropIds.length) await supabase.from("chat_messages").delete().in("id", dropIds);
      base = messages.slice(0, editingIdx);
      setEditingIdx(null);
    }
    const userMsg: Msg = { role: "user", content: content || "Please help with this photo.", images };
    setInput(""); setImages([]);
    const convo = [...base, userMsg];
    setMessages(convo);
    userMsg.id = await saveMessage(tid, userMsg);
    if (!threadId) { navigate(`/chat/${tid}`, { replace: true }); loadThreads(); }
    if (testCommand) {
      await runProviderTests(tid, convo, testCommand[1]?.trim() || "hi");
      return;
    }
    await run(tid, convo);
  };

  const regenerate = async () => {
    if (!threadId || streaming) return;
    const last = messages[messages.length - 1];
    let convo = messages;
    if (last?.role === "assistant") {
      if (last.id) await supabase.from("chat_messages").delete().eq("id", last.id);
      convo = messages.slice(0, -1);
    }
    await run(threadId, convo);
  };

  const startEdit = (i: number) => {
    setEditingIdx(i);
    setInput(messages[i].content);
    setImages(messages[i].images ?? []);
    inputRef.current?.focus();
  };

  const copy = async (i: number) => {
    await navigator.clipboard.writeText(splitFollowups(messages[i].content).body);
    setCopied(i); setTimeout(() => setCopied(null), 1500);
  };

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, 3 - images.length);
    try { const urls = await Promise.all(list.map(compressImage)); setImages((p) => [...p, ...urls].slice(0, 3)); }
    catch { toast.error("Couldn't read that image"); }
  };

  const deleteThread = async (id: string) => {
    const { error } = await supabase.from("chat_threads").delete().eq("id", id);
    if (error) return toast.error("Couldn't delete chat");
    setThreads((t) => t.filter((x) => x.id !== id));
    if (id === threadId) navigate("/chat");
  };
  const renameThread = async (t: Thread) => {
    const title = window.prompt("Rename chat", t.title)?.trim();
    if (!title) return;
    await supabase.from("chat_threads").update({ title }).eq("id", t.id);
    loadThreads();
  };
  const togglePin = async (t: Thread) => {
    await supabase.from("chat_threads").update({ pinned: !t.pinned }).eq("id", t.id);
    loadThreads();
  };

  const threadList = (
    <div className="flex h-full flex-col gap-3">
      <Button onClick={() => { navigate("/chat"); setSheetOpen(false); }} className="w-full justify-start gap-2 rounded-xl">
        <Plus className="h-4 w-4" strokeWidth={1.75} /> New chat
      </Button>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-3">
        <Search className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats"
          className="h-9 flex-1 bg-transparent text-sm focus:outline-none" />
      </div>
      <div className="-mx-1 flex-1 space-y-1 overflow-y-auto px-1">
        {threads.filter((t) => t.title.toLowerCase().includes(search.toLowerCase())).map((t) => (
          <div key={t.id} className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 text-sm transition-colors ${t.id === threadId ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted"}`}>
            <button onClick={() => { navigate(`/chat/${t.id}`); setSheetOpen(false); }} className="flex-1 truncate text-left">
              {t.pinned && <Pin className="mr-1 inline h-3 w-3" strokeWidth={1.75} />}{t.title}
            </button>
            <button aria-label="Pin chat" onClick={() => togglePin(t)} className="rounded p-1 opacity-0 hover:text-foreground group-hover:opacity-100"><Pin className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
            <button aria-label="Rename chat" onClick={() => renameThread(t)} className="rounded p-1 opacity-0 hover:text-foreground group-hover:opacity-100"><Pencil className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
            <button aria-label="Delete chat" onClick={() => deleteThread(t.id)} className="rounded p-1 opacity-0 hover:text-destructive group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
          </div>
        ))}
        {!threads.length && <p className="px-2 py-4 text-xs text-muted-foreground">Your chats will appear here.</p>}
      </div>
    </div>
  );

  const lastIdx = messages.length - 1;

  return (
    <LivingLayout fullBleed>
      <Seo title="AI Study Tutor Chat — Z-Scribe" description="Ask an AI tutor about any LGCSE topic and get clear, step-by-step explanations." path="/chat" />
      <div className="flex h-[100dvh] w-full overflow-hidden">
        {/* Hover edge: reveals chat history on desktop */}
        <div className="group/history fixed left-0 top-0 z-40 hidden h-full lg:block">
          <div className="h-full w-3" aria-hidden />
          <aside className="absolute left-0 top-0 h-full w-72 -translate-x-full border-r border-border/60 bg-card/95 p-3 pt-4 shadow-2xl backdrop-blur-2xl transition-transform duration-300 ease-out group-hover/history:translate-x-0">
            {threadList}
          </aside>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60 bg-card/80 px-3 py-2 backdrop-blur-xl sm:px-5">
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Your chats"><MessagesSquare className="h-5 w-5" strokeWidth={1.75} /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-4">{threadList}</SheetContent>
            </Sheet>
            <ZScribeLogo size={34} />
            <h1 className="font-heading text-base font-bold text-foreground">Z-Scribe Chat</h1>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject"
                className="h-8 rounded-full border border-border bg-background px-3 text-xs text-foreground">
                <option value="">All subjects</option>
                {Object.entries(subjects).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
              </select>
              <div className="flex rounded-full border border-border bg-background p-0.5">
                {MODES.map((m) => (
                  <button key={m.id} onClick={() => setMode(m.id)}
                    className={`rounded-full px-2.5 py-1 text-xs transition-colors ${mode === m.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </header>

          <div ref={scrollRef} className="chat-scroll flex-1 overflow-y-auto overflow-x-hidden">
           <div className="mx-auto h-full max-w-3xl space-y-5 px-3 py-5 sm:px-6">
            {!messages.length && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <ZScribeLogo size={72} className="mb-4" linkTo={null} />
                <h2 className="font-heading text-2xl font-bold text-foreground">What are we mastering today?</h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">Ask anything, snap a photo of homework, or switch to Quiz mode to be tested like in the exam.</p>
                <div className="mt-5 grid w-full max-w-lg gap-2 sm:grid-cols-2">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl border border-border bg-background/70 px-3 py-2.5 text-left text-sm text-foreground transition hover:border-primary/50 hover:shadow-sm">{s}</button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => {
              const { body, followups } = m.role === "assistant" ? splitFollowups(m.content) : { body: m.content, followups: [] };
              const isLive = streaming && i === lastIdx;
              return (
                <div key={m.id ?? i} className={`group flex gap-3 animate-fade-in ${m.role === "user" ? "justify-end" : ""}`}>
                  {m.role === "assistant" && <ZScribeLogo size={28} className="mt-1 shrink-0" linkTo={null} />}
                  <div className={`min-w-0 ${m.role === "user" ? "max-w-[85%]" : "flex-1"}`}>
                    {m.role === "user" ? (
                      <div className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                        {!!m.images?.length && (
                          <div className="mb-2 flex flex-wrap gap-2">{m.images.map((src, k) => <img key={k} src={src} alt="Attached" className="h-24 rounded-lg object-cover" />)}</div>
                        )}
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ) : body ? (
                      <StudentText className="prose prose-sm dark:prose-invert max-w-none text-foreground prose-p:leading-7">{body}</StudentText>
                    ) : (
                      <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</div>
                    )}

                    {!isLive && (
                      <div className={`mt-1.5 flex gap-1 text-muted-foreground ${m.role === "user" ? "justify-end opacity-0 group-hover:opacity-100" : ""}`}>
                        {m.role === "assistant" ? (
                          <>
                            <button aria-label="Copy" onClick={() => copy(i)} className="rounded-md p-1.5 hover:bg-muted hover:text-foreground">{copied === i ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />}</button>
                            {i === lastIdx && <button aria-label="Regenerate" onClick={regenerate} className="rounded-md p-1.5 hover:bg-muted hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} /></button>}
                          </>
                        ) : (
                          <button aria-label="Edit message" onClick={() => startEdit(i)} className="rounded-md p-1.5 hover:bg-muted hover:text-foreground"><Pencil className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
                        )}
                      </div>
                    )}

                    {!isLive && i === lastIdx && followups.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {followups.map((f) => (
                          <button key={f} onClick={() => send(f)} className="rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs text-foreground transition hover:border-primary/50">{f}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
           </div>
          </div>

          <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-3 pl-16 pt-2 sm:px-6 lg:pl-6">
            {editingIdx !== null && (
              <div className="mb-2 flex items-center justify-between rounded-xl bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                Editing your message — the reply will be redone.
                <button onClick={() => { setEditingIdx(null); setInput(""); setImages([]); }} aria-label="Cancel edit"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            <div className="glass rounded-2xl p-2 shadow-lg shadow-primary/5"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
              {!!images.length && (
                <div className="flex gap-2 px-2 pt-1">
                  {images.map((src, k) => (
                    <div key={k} className="relative">
                      <img src={src} alt="To send" className="h-16 w-16 rounded-lg object-cover" />
                      <button onClick={() => setImages((p) => p.filter((_, j) => j !== k))} aria-label="Remove photo"
                        className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-0.5 text-background"><X className="h-3 w-3" /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-end gap-1">
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
                <Button variant="ghost" size="icon" onClick={() => fileRef.current?.click()} aria-label="Attach photo" className="shrink-0 rounded-lg">
                  <ImagePlus className="h-5 w-5" strokeWidth={1.75} />
                </Button>
                <textarea
                  ref={inputRef}
                  autoFocus
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={(e) => { if (e.clipboardData.files.length) onFiles(e.clipboardData.files); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder={mode === "quiz" ? "Name a topic and I'll test you…" : canTestProviders ? "Ask Z-Scribe anything… · /test-providers hi" : "Ask Z-Scribe anything…"}
                  className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                  rows={1}
                />
                {streaming ? (
                  <Button onClick={() => abortRef.current?.abort()} size="icon" variant="secondary" aria-label="Stop" className="shrink-0 rounded-lg"><Square className="h-4 w-4" /></Button>
                ) : (
                  <Button onClick={() => send()} disabled={!input.trim() && !images.length} size="icon" aria-label="Send" className="shrink-0 rounded-lg"><Send className="h-4 w-4" /></Button>
                )}
              </div>
            </div>
            <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Z-Scribe can make mistakes. Check important facts against your syllabus.</p>
          </div>
        </div>
      </div>
    </LivingLayout>
  );
};

export default Chat;
