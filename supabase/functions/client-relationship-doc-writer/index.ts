import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function getGoogleDocsAccessToken(): Promise<string> {
  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_DOCS_CLIENT_ID") || "",
      client_secret: Deno.env.get("GOOGLE_DOCS_CLIENT_SECRET") || "",
      refresh_token: Deno.env.get("GOOGLE_DOCS_REFRESH_TOKEN") || "",
      grant_type: "refresh_token",
    }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Falha ao renovar access token do Google Docs: HTTP ${resp.status}: ${text.slice(0, 300)}`);
  }
  const json = await resp.json();
  return json.access_token;
}

async function createDocInFolder(accessToken: string, title: string, folderId: string): Promise<string> {
  const createResp = await fetch("https://docs.googleapis.com/v1/documents", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title }),
  });
  if (!createResp.ok) {
    const text = await createResp.text();
    throw new Error(`Falha ao criar Google Doc: HTTP ${createResp.status}: ${text.slice(0, 300)}`);
  }
  const created = await createResp.json();
  const documentId = created.documentId as string;

  const moveResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${documentId}?addParents=${folderId}&removeParents=root&fields=id,parents`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!moveResp.ok) {
    const text = await moveResp.text();
    throw new Error(`Falha ao mover Google Doc para a pasta: HTTP ${moveResp.status}: ${text.slice(0, 300)}`);
  }

  return documentId;
}

async function appendToDoc(accessToken: string, documentId: string, text: string): Promise<void> {
  const getResp = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!getResp.ok) {
    const errText = await getResp.text();
    throw new Error(`Falha ao ler Google Doc: HTTP ${getResp.status}: ${errText.slice(0, 300)}`);
  }
  const doc = await getResp.json();
  const content = doc?.body?.content || [];
  const lastElement = content[content.length - 1];
  const endIndex: number = lastElement?.endIndex || 1;
  const insertIndex = Math.max(1, endIndex - 1);

  const updateResp = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: insertIndex },
            text,
          },
        },
      ],
    }),
  });
  if (!updateResp.ok) {
    const errText = await updateResp.text();
    throw new Error(`Falha ao escrever no Google Doc: HTTP ${updateResp.status}: ${errText.slice(0, 300)}`);
  }
}

function formatWeekBlock(
  clientName: string,
  entries: {
    summary_date: string;
    summary: string;
    sentiment: string | null;
    engagement: string | null;
    max_response_gap_hours: number | null;
    highlights: string[] | null;
  }[],
): string {
  const start = entries[0].summary_date;
  const end = entries[entries.length - 1].summary_date;
  const lines: string[] = [`\n\n=== Semana de ${start} a ${end} ===\n`];
  for (const e of entries) {
    const engagementTxt = e.engagement ? ` — engajamento: ${e.engagement}` : "";
    lines.push(`\n${e.summary_date} — sentimento: ${e.sentiment || "neutro"}${engagementTxt}`);
    lines.push(e.summary);
    if (e.max_response_gap_hours != null && e.max_response_gap_hours >= 12) {
      lines.push(`⏱️ Maior intervalo sem resposta do cliente: ${e.max_response_gap_hours}h`);
    }
    if (e.highlights && e.highlights.length > 0) {
      lines.push("Pontos-chave:");
      e.highlights.forEach((h) => lines.push(`- ${h}`));
    }
  }
  return lines.join("\n") + "\n";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const folderId = Deno.env.get("GOOGLE_DRIVE_RELATIONSHIP_FOLDER_ID");
    if (!folderId) {
      return new Response(JSON.stringify({ error: "GOOGLE_DRIVE_RELATIONSHIP_FOLDER_ID não configurado" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let onlyAccountId: string | null = null;
    try {
      const body = await req.json();
      if (body?.account_id) onlyAccountId = body.account_id;
    } catch {
      // corpo vazio é normal (chamada do cron)
    }

    let settingsQuery = supabase
      .from("client_relationship_settings")
      .select("account_id, google_doc_id, whatsapp_group_jid, direct_contact_phones");
    if (onlyAccountId) settingsQuery = settingsQuery.eq("account_id", onlyAccountId);
    const { data: allSettingsRows, error: settingsErr } = await settingsQuery;
    if (settingsErr) throw settingsErr;

    // Só processa contas com pelo menos uma fonte configurada (grupo ou
    // contato direto) — evita criar um doc vazio pra conta sem nada vinculado.
    const settingsRows = (allSettingsRows || []).filter(
      (r: any) => r.whatsapp_group_jid || (Array.isArray(r.direct_contact_phones) && r.direct_contact_phones.length > 0),
    );

    const accessToken = await getGoogleDocsAccessToken();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sinceDate = sevenDaysAgo.toISOString().slice(0, 10);

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const errors: { account_id: string; error: string }[] = [];

    for (const row of settingsRows || []) {
      const accountId = row.account_id as string;
      try {
        const { data: clientRow } = await supabase
          .from("agency_clients")
          .select("name")
          .eq("account_id", accountId)
          .maybeSingle();
        const clientName = clientRow?.name || "Cliente";

        let googleDocId = row.google_doc_id as string | null;
        if (!googleDocId) {
          googleDocId = await createDocInFolder(accessToken, `Relacionamento — ${clientName}`, folderId);
          const { error: updErr } = await supabase
            .from("client_relationship_settings")
            .update({ google_doc_id: googleDocId })
            .eq("account_id", accountId);
          if (updErr) throw updErr;
          created++;
        }

        const { data: entries, error: entriesErr } = await supabase
          .from("client_relationship_history")
          .select("summary_date, summary, sentiment, engagement, max_response_gap_hours, highlights")
          .eq("account_id", accountId)
          .gte("summary_date", sinceDate)
          .order("summary_date", { ascending: true });
        if (entriesErr) throw entriesErr;

        if (!entries || entries.length === 0) {
          skipped++;
          continue;
        }

        const block = formatWeekBlock(clientName, entries);
        await appendToDoc(accessToken, googleDocId, block);
        updated++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`❌ Erro ao processar doc de relacionamento da conta ${accountId}:`, message);
        errors.push({ account_id: accountId, error: message });
      }
    }

    return new Response(
      JSON.stringify({ accounts_configured: (settingsRows || []).length, created, updated, skipped, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("client-relationship-doc-writer error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
