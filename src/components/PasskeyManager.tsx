import { useState } from "react";
import { Fingerprint, Pencil, Trash2, Check, X, Plus } from "lucide-react";
import { toast } from "sonner";
import { usePasskeys, passkeysSupported, guessDeviceName } from "@/hooks/usePasskeys";

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Never");

const PasskeyManager = () => {
  const { passkeys, loading, add, rename, remove } = usePasskeys();
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const supported = passkeysSupported();

  const onAdd = async () => {
    setBusy(true);
    try {
      const ok = await add(guessDeviceName());
      if (ok) toast.success("Passkey added. Next time, sign in with your face, fingerprint or PIN.");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onRemove = async (id: string, name: string) => {
    if (!confirm(`Remove the passkey for "${name}"? You can still sign in with email.`)) return;
    try { await remove(id); toast.success("Passkey removed"); } catch (e: any) { toast.error(e.message); }
  };

  const onSaveName = async (id: string) => {
    if (!editName.trim()) return;
    try { await rename(id, editName); setEditId(null); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5 rounded-xl bg-primary/5 border border-primary/15 p-3">
        <Fingerprint className="h-5 w-5 text-primary shrink-0 mt-0.5" strokeWidth={1.75} />
        <p className="text-[12px] text-muted-foreground">
          Sign in with Face ID, your fingerprint or your device PIN. Your face, fingerprint and PIN never leave your device. Z-Scribe never sees them.
        </p>
      </div>

      {loading ? (
        <p className="text-[12px] text-muted-foreground">Loading passkeys…</p>
      ) : passkeys.length === 0 ? (
        <p className="text-[12px] text-muted-foreground">No passkeys yet.</p>
      ) : (
        <ul className="space-y-2">
          {passkeys.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5">
              <Fingerprint className="h-4 w-4 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                {editId === p.id ? (
                  <input
                    autoFocus
                    value={editName}
                    maxLength={60}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && onSaveName(p.id)}
                    className="w-full rounded-lg border border-border bg-background px-2 py-1 text-sm text-foreground"
                  />
                ) : (
                  <p className="text-[13px] font-semibold text-foreground truncate">{p.device_name}</p>
                )}
                <p className="text-[10px] text-muted-foreground">Added {fmt(p.created_at)} · Last used {fmt(p.last_used_at)}</p>
              </div>
              {editId === p.id ? (
                <>
                  <button onClick={() => onSaveName(p.id)} aria-label="Save name" className="p-1.5 text-primary"><Check className="h-4 w-4" /></button>
                  <button onClick={() => setEditId(null)} aria-label="Cancel" className="p-1.5 text-muted-foreground"><X className="h-4 w-4" /></button>
                </>
              ) : (
                <>
                  <button onClick={() => { setEditId(p.id); setEditName(p.device_name); }} aria-label="Rename passkey" className="p-1.5 text-muted-foreground hover:text-foreground"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => onRemove(p.id, p.device_name)} aria-label="Remove passkey" className="p-1.5 text-destructive"><Trash2 className="h-4 w-4" /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {supported ? (
        <button
          onClick={onAdd}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60"
        >
          <Plus className="h-4 w-4" /> {busy ? "Waiting for your device…" : "Add a passkey on this device"}
        </button>
      ) : (
        <p className="text-[12px] text-muted-foreground">This browser doesn't support passkeys. Try a recent version of Chrome, Safari or Edge.</p>
      )}
    </div>
  );
};

export default PasskeyManager;
