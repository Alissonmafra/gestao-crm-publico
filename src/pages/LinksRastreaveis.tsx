import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentAccount } from "@/hooks/useCurrentAccount";
import { toast } from "@/hooks/use-toast";
import { Copy, Plus, Trash2, BarChart3, Link as LinkIcon } from "lucide-react";

interface TrackingLink {
  id: string;
  slug: string;
  destination_phone: string;
  default_message: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

export default function LinksRastreaveis() {
  const { currentAccountId } = useCurrentAccount();
  const [links, setLinks] = useState<TrackingLink[]>([]);
  const [clickCounts, setClickCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TrackingLink | null>(null);

  const [slug, setSlug] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const load = async () => {
    if (!currentAccountId) return;
    setLoading(true);
    const { data: linksData } = await supabase
      .from("wa_tracking_links")
      .select("*")
      .eq("account_id", currentAccountId)
      .order("created_at", { ascending: false });
    setLinks((linksData as TrackingLink[]) || []);

    const { data: clicks } = await supabase
      .from("wa_tracking_clicks")
      .select("link_id")
      .eq("account_id", currentAccountId);
    const counts: Record<string, number> = {};
    (clicks || []).forEach((c: any) => {
      if (c.link_id) counts[c.link_id] = (counts[c.link_id] || 0) + 1;
    });
    setClickCounts(counts);
    setLoading(false);
  };

  useEffect(() => { load(); }, [currentAccountId]);

  const resetForm = () => {
    setEditing(null);
    setSlug(""); setPhone(""); setMessage(""); setDescription(""); setIsActive(true);
  };

  const openCreate = () => { resetForm(); setOpen(true); };
  const openEdit = (l: TrackingLink) => {
    setEditing(l);
    setSlug(l.slug);
    setPhone(l.destination_phone);
    setMessage(l.default_message || "");
    setDescription(l.description || "");
    setIsActive(l.is_active);
    setOpen(true);
  };

  const save = async () => {
    if (!currentAccountId) return;
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const cleanPhone = phone.replace(/\D/g, "");
    if (!cleanSlug || !cleanPhone) {
      toast({ title: "Preencha slug e telefone", variant: "destructive" });
      return;
    }
    const payload = {
      account_id: currentAccountId,
      slug: cleanSlug,
      destination_phone: cleanPhone,
      default_message: message.trim() || null,
      description: description.trim() || null,
      is_active: isActive,
    };
    if (editing) {
      const { error } = await supabase.from("wa_tracking_links").update(payload).eq("id", editing.id);
      if (error) return toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    } else {
      const { error } = await supabase.from("wa_tracking_links").insert(payload);
      if (error) return toast({ title: "Erro ao criar", description: error.message, variant: "destructive" });
    }
    toast({ title: "Salvo" });
    setOpen(false);
    resetForm();
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Excluir este link?")) return;
    const { error } = await supabase.from("wa_tracking_links").delete().eq("id", id);
    if (error) return toast({ title: "Erro", description: error.message, variant: "destructive" });
    toast({ title: "Excluído" });
    load();
  };

  const buildUrl = (l: TrackingLink) => `${SUPABASE_URL}/functions/v1/wa-redirect/${l.slug}`;

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copiado!" });
  };

  return (
    <MainLayout>
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Links Rastreáveis (WhatsApp)</h1>
            <p className="text-muted-foreground mt-1">
              Crie links curtos para seus anúncios. Os UTMs do clique são capturados e atribuídos automaticamente ao lead criado pelo WhatsApp.
            </p>
          </div>
          <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" /> Novo Link</Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><LinkIcon className="h-5 w-5" /> Como usar</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-1">
            <p>1. Crie um link com um slug (ex: <code>promo-maio</code>) e o telefone do WhatsApp.</p>
            <p>2. Use a URL gerada nos seus anúncios, adicionando UTMs: <code>?utm_source=facebook&utm_medium=cpc&utm_campaign=promo</code></p>
            <p>3. Quando a pessoa clicar, será redirecionada para o WhatsApp com um código <code>[ref:xxxxxxxx]</code> na mensagem.</p>
            <p>4. Ao receber a mensagem, o webhook detecta o código e aplica os UTMs ao lead criado.</p>
          </CardContent>
        </Card>

        {loading ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : links.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">Nenhum link criado ainda.</CardContent></Card>
        ) : (
          <div className="grid gap-4">
            {links.map(l => {
              const url = buildUrl(l);
              return (
                <Card key={l.id}>
                  <CardContent className="pt-6 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-lg">/{l.slug}</h3>
                          {l.is_active ? <Badge variant="default">Ativo</Badge> : <Badge variant="secondary">Inativo</Badge>}
                          <Badge variant="outline" className="gap-1"><BarChart3 className="h-3 w-3" /> {clickCounts[l.id] || 0} cliques</Badge>
                        </div>
                        {l.description && <p className="text-sm text-muted-foreground mt-1">{l.description}</p>}
                        <p className="text-sm mt-2"><strong>Telefone:</strong> {l.destination_phone}</p>
                        {l.default_message && <p className="text-sm"><strong>Mensagem:</strong> {l.default_message}</p>}
                        <div className="mt-3 flex items-center gap-2 bg-muted px-3 py-2 rounded text-xs font-mono break-all">
                          <span className="flex-1">{url}</span>
                          <Button size="sm" variant="ghost" onClick={() => copy(url)}><Copy className="h-3 w-3" /></Button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEdit(l)}>Editar</Button>
                        <Button size="sm" variant="ghost" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>{editing ? "Editar Link" : "Novo Link Rastreável"}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Slug (identificador na URL)</Label>
                <Input value={slug} onChange={e => setSlug(e.target.value)} placeholder="promo-maio" />
              </div>
              <div>
                <Label>Telefone destino (com DDD e país, só números)</Label>
                <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="5511999999999" />
              </div>
              <div>
                <Label>Mensagem padrão (opcional)</Label>
                <Textarea value={message} onChange={e => setMessage(e.target.value)} placeholder="Olá, vi o anúncio e quero saber mais" />
                <p className="text-xs text-muted-foreground mt-1">Um código <code>[ref:xxxxxxxx]</code> é adicionado automaticamente ao final.</p>
              </div>
              <div>
                <Label>Descrição interna (opcional)</Label>
                <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Campanha Meta - promo de maio" />
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={isActive} onCheckedChange={setIsActive} />
                <Label>Ativo</Label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button onClick={save}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
