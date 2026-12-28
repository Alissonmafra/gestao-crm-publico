import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Limite de mídia processada inline no background (acima disso, ignora
// para evitar "Memory limit exceeded" — a URL original do WhatsApp fica salva mesmo assim).
const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB

// Normaliza número BR para o formato canônico 55+DDD+9+8dígitos (13 dígitos).
// - remove não-dígitos
// - 12 dígitos começando com 55 (55+DDD+8) → insere '9' depois do DDD (vira 13)
// - 10-11 dígitos (DDD+número, sem 55) → prefixa 55 e insere '9' se faltar (vira 13)
// - 13 dígitos começando com 55 → mantém
// - qualquer outro caso (internacional, curtinho) → devolve como veio
function normalizeBrPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 13 && digits.startsWith("55")) return digits;
  if (digits.length === 12 && digits.startsWith("55")) {
    // 55 + DDD(2) + 8 → inserir 9
    return digits.slice(0, 4) + "9" + digits.slice(4);
  }
  if (digits.length === 11) {
    // DDD + 9 + 8
    return "55" + digits;
  }
  if (digits.length === 10) {
    // DDD + 8 → inserir 9
    return "55" + digits.slice(0, 2) + "9" + digits.slice(2);
  }
  return digits;
}

// Gera variantes para lookup no banco: a canônica (13 dígitos com 9) e a legada
// (12 dígitos sem o 9). Isso permite bater com leads antigos gravados sem o 9.
function phoneVariants(phone: string | null): string[] {
  if (!phone) return [];
  const digits = phone.replace(/\D/g, "");
  const set = new Set<string>();
  set.add(digits);

  const addBrazilVariants = (value: string) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) return;
    set.add(clean);

    const local = clean.startsWith("55") ? clean.slice(2) : clean;
    if (local.length >= 10 && local.length <= 11) {
      set.add(local);
      set.add(`55${local}`);

      if (local.length === 11 && local[2] === "9") {
        const legacyLocal = local.slice(0, 2) + local.slice(3);
        set.add(legacyLocal);
        set.add(`55${legacyLocal}`);
      }

      if (local.length === 10) {
        const canonicalLocal = local.slice(0, 2) + "9" + local.slice(2);
        set.add(canonicalLocal);
        set.add(`55${canonicalLocal}`);
      }
    }
  };

  addBrazilVariants(digits);

  if (digits.length === 13 && digits.startsWith("55") && digits[4] === "9") {
    // remove o 9 → versão legada de 12 dígitos
    set.add(digits.slice(0, 4) + digits.slice(5));
  }
  if (digits.length === 12 && digits.startsWith("55")) {
    // insere o 9 → versão canônica
    set.add(digits.slice(0, 4) + "9" + digits.slice(4));
  }
  return Array.from(set);
}

// Dispara uma promise em background sem bloquear a resposta HTTP.
function runBackground(promise: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  const safe = Promise.resolve(promise).catch((e) =>
    console.error("⚠️ Tarefa em background falhou:", e),
  );
  if (rt && typeof rt.waitUntil === "function") {
    try {
      rt.waitUntil(safe);
    } catch {
      // ignore
    }
  }
}

// Dispara (sem bloquear) o agente de IA de follow-up comercial para gerar/enviar
// a próxima resposta ao lead, quando ele estiver inscrito em uma cadência ativa.
async function triggerAiFollowUpReply(
  supabaseUrl: string,
  serviceRoleKey: string,
  payload: { leadId: string; accountId: string; instanceId: string; instanceName: string; incomingMessage: string },
): Promise<void> {
  try {
    await fetch(`${supabaseUrl}/functions/v1/lead-followup-ai-reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("⚠️ Falha ao acionar lead-followup-ai-reply:", err);
  }
}

// Tamanho declarado da mídia (em bytes), quando disponível no payload.
function getDeclaredMediaSize(msg: any): number | null {
  const m = msg?.message || {};
  const candidates = [
    m.audioMessage?.fileLength,
    m.videoMessage?.fileLength,
    m.imageMessage?.fileLength,
    m.documentMessage?.fileLength,
    m.stickerMessage?.fileLength,
  ];
  for (const c of candidates) {
    if (c == null) continue;
    if (typeof c === "number") return c;
    if (typeof c === "string") {
      const n = Number(c);
      if (!Number.isNaN(n)) return n;
    }
    if (typeof c === "object" && typeof c.low === "number") {
      return c.low + (c.high ? c.high * 2 ** 32 : 0);
    }
  }
  return null;
}

// ============================================================
// FUNÇÃO PARA PERSISTIR MÍDIA NO STORAGE
// ============================================================

async function persistMediaToStorage(
  supabase: any,
  mediaUrl: string | null,
  mediaType: string | null,
  accountId: string,
  mediaMimeType: string | null,
  msg: any,
  instanceName: string | null
): Promise<string | null> {
  // Só processa se tiver URL e for tipo de mídia suportado
  if (!mediaUrl || !mediaType) return mediaUrl;
  
  // URLs do WhatsApp expiram, então precisamos baixar e salvar
  if (!mediaUrl.includes('mmg.whatsapp.net') && !mediaUrl.includes('.enc')) {
    return mediaUrl; // Já é uma URL permanente
  }
  
  try {
    console.log("📥 Obtendo mídia DECRIPTOGRAFADA via Evolution API (getBase64FromMediaMessage)");

    // WhatsApp media URLs (.enc) são AES-256-CBC criptografadas com chaves
    // derivadas via HKDF a partir do mediaKey. Não dá para fazer fetch direto
    // e tocar — o player fica com "DEMUXER_ERROR_COULD_NOT_OPEN".
    // A Evolution API expõe um endpoint que decripta e devolve em base64.
    const evoUrl = (Deno.env.get("EVOLUTION_API_URL") || "")
      .replace(/\/+$/, "")
      .replace(/\/(manager|api)$/, "");
    const evoKey = Deno.env.get("EVOLUTION_API_KEY") || "";

    let bytes: Uint8Array | null = null;

    if (evoUrl && evoKey && instanceName && msg?.key) {
      const endpoint = `${evoUrl}/chat/getBase64FromMediaMessage/${instanceName}`;
      const evoResp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evoKey,
        },
        body: JSON.stringify({
          message: { key: msg.key },
          convertToMp4: false,
        }),
      });

      if (evoResp.ok) {
        const json: any = await evoResp.json().catch(() => null);
        const b64: string | undefined = json?.base64 || json?.media || json?.data;
        if (b64 && typeof b64 === "string") {
          const binary = atob(b64);
          bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          console.log("✅ Mídia decriptografada via Evolution API:", bytes.byteLength, "bytes");
        } else {
          console.error("⚠️ Resposta da Evolution sem base64:", JSON.stringify(json).slice(0, 200));
        }
      } else {
        const errText = await evoResp.text().catch(() => "");
        console.error("⚠️ getBase64FromMediaMessage falhou:", evoResp.status, errText.slice(0, 200));
      }
    } else {
      console.error("⚠️ Faltam EVOLUTION_API_URL/KEY/instanceName/msg.key — pulando decrypt");
    }

    if (!bytes) {
      // Não salva lixo criptografado — devolve a URL original e segue o jogo.
      console.error("❌ Não consegui obter bytes decriptografados — mantendo URL original");
      return mediaUrl;
    }
    const arrayBuffer = bytes.buffer;
    
    // Determinar extensão baseada no tipo
    let extension = 'bin';
    if (mediaType === 'audio') extension = 'ogg';
    else if (mediaType === 'image') extension = 'jpg';
    else if (mediaType === 'video') extension = 'mp4';
    else if (mediaType === 'document') {
      // Tentar extrair extensão do mime type
      if (mediaMimeType?.includes('pdf')) extension = 'pdf';
      else if (mediaMimeType?.includes('word')) extension = 'docx';
      else if (mediaMimeType?.includes('excel')) extension = 'xlsx';
    }
    
    const fileName = `${accountId}/${Date.now()}_${mediaType}.${extension}`;
    
    // Upload para o Storage
    const { data: uploadData, error: uploadError } = await supabase
      .storage
      .from('whatsapp-media')
      .upload(fileName, bytes, {
        contentType: mediaMimeType || 'application/octet-stream',
        upsert: false
      });
    
    if (uploadError) {
      console.error("❌ Erro ao fazer upload para Storage:", uploadError);
      return mediaUrl; // Retorna URL original como fallback
    }
    
    // Obter URL pública
    const { data: publicUrl } = supabase
      .storage
      .from('whatsapp-media')
      .getPublicUrl(fileName);
    
    console.log("✅ Mídia salva no Storage:", publicUrl.publicUrl);
    return publicUrl.publicUrl;
  } catch (error) {
    console.error("❌ Erro ao persistir mídia:", error);
    return mediaUrl; // Retorna URL original como fallback
  }
}

// Agenda a persistência da mídia no Storage em background e atualiza
// `lead_interactions.media_url` quando o upload terminar. Não bloqueia a resposta.
function schedulePersistMedia(
  supabase: any,
  interactionId: string | null | undefined,
  mediaInfo: { mediaType: string | null; mediaUrl: string | null; mediaMimeType: string | null },
  accountId: string,
  msg: any,
  instanceName: string | null,
) {
  if (!interactionId) return;
  if (!mediaInfo.mediaType || !mediaInfo.mediaUrl) return;
  // Só faz sentido para URLs efêmeras do WhatsApp (.enc / mmg.whatsapp.net).
  if (!mediaInfo.mediaUrl.includes("mmg.whatsapp.net") && !mediaInfo.mediaUrl.includes(".enc")) {
    return;
  }
  const declared = getDeclaredMediaSize(msg);
  if (declared != null && declared > MAX_MEDIA_BYTES) {
    console.log(`⏭️ Mídia muito grande (${declared} bytes) — pulando upload e mantendo URL original.`);
    return;
  }

  runBackground((async () => {
    const persistedUrl = await persistMediaToStorage(
      supabase,
      mediaInfo.mediaUrl,
      mediaInfo.mediaType,
      accountId,
      mediaInfo.mediaMimeType,
      msg,
      instanceName,
    );
    if (persistedUrl && persistedUrl !== mediaInfo.mediaUrl) {
      const { error } = await supabase
        .from("lead_interactions")
        .update({ media_url: persistedUrl })
        .eq("id", interactionId);
      if (error) {
        console.error("⚠️ Falha ao atualizar media_url da interação:", error);
      } else {
        console.log("✅ media_url atualizada para URL permanente:", interactionId);
      }
    }
  })());
}



type LeadSource =
  | 'Meta Ads'
  | 'Google Ads'
  | 'TikTok Ads'
  | 'YouTube Ads'
  | 'Orgânico - Instagram'
  | 'Orgânico - WhatsApp'
  | 'Direto';

function detectLeadSourceFromWebhook(payload: any, msg: any): LeadSource {
  // 1. Extrair dados de referral (Click to WhatsApp Ads)
  const referral = msg?.contextInfo?.externalAdReply || 
                   msg?.message?.extendedTextMessage?.contextInfo?.externalAdReply ||
                   payload?.data?.contextInfo?.externalAdReply;
  
  console.log("🎯 Detectando origem do lead...");
  console.log("📦 Referral data:", JSON.stringify(referral, null, 2));
  
  // 2. Verificar se veio de anúncio do Facebook/Instagram (CTWA)
  if (referral) {
    const sourceType = (referral?.sourceType || '').toLowerCase();
    const sourceUrl = (referral?.sourceUrl || '').toLowerCase();
    const title = (referral?.title || '').toLowerCase();
    const body = (referral?.body || '').toLowerCase();
    
    // Meta Ads (Facebook/Instagram Click to WhatsApp)
    if (sourceType.includes('ad') || 
        sourceUrl.includes('facebook') || 
        sourceUrl.includes('instagram') ||
        sourceUrl.includes('fb.com') ||
        title.includes('sponsored')) {
      console.log("🏷️ Origem detectada: Meta Ads (via referral)");
      return 'Meta Ads';
    }
    
    // Google Ads
    if (sourceUrl.includes('google') || sourceUrl.includes('gclid')) {
      console.log("🏷️ Origem detectada: Google Ads (via referral)");
      return 'Google Ads';
    }
    
    // TikTok Ads
    if (sourceUrl.includes('tiktok') || sourceUrl.includes('ttclid')) {
      console.log("🏷️ Origem detectada: TikTok Ads (via referral)");
      return 'TikTok Ads';
    }
    
    // YouTube Ads
    if (sourceUrl.includes('youtube') || sourceUrl.includes('youtu.be')) {
      console.log("🏷️ Origem detectada: YouTube Ads (via referral)");
      return 'YouTube Ads';
    }
  }

  // 3. Verificar campos personalizados de referência e mensagem
  const messageText = msg?.message?.conversation || 
                      msg?.message?.extendedTextMessage?.text || '';
  const customRef = payload?.ref ||
                    payload?.metadata?.source ||
                    payload?.data?.ref ||
                    messageText;
  
  const refLower = String(customRef).toLowerCase();
  console.log("📝 Custom ref/message:", refLower.substring(0, 200));

  // Palavras-chave para ads
  if (refLower.includes('meta_ads') || 
      refLower.includes('fbads') || 
      refLower.includes('igads') ||
      refLower.includes('utm_source=facebook') ||
      refLower.includes('utm_source=instagram') ||
      refLower.includes('utm_source=meta')) {
    console.log("🏷️ Origem detectada: Meta Ads (via keyword)");
    return 'Meta Ads';
  }

  if (refLower.includes('google_ads') || 
      refLower.includes('gads') ||
      refLower.includes('utm_source=google') ||
      refLower.includes('gclid=')) {
    console.log("🏷️ Origem detectada: Google Ads (via keyword)");
    return 'Google Ads';
  }

  if (refLower.includes('tiktok_ads') || 
      refLower.includes('ttads') ||
      refLower.includes('utm_source=tiktok') ||
      refLower.includes('ttclid=')) {
    console.log("🏷️ Origem detectada: TikTok Ads (via keyword)");
    return 'TikTok Ads';
  }

  if (refLower.includes('youtube_ads') || 
      refLower.includes('utm_source=youtube')) {
    console.log("🏷️ Origem detectada: YouTube Ads (via keyword)");
    return 'YouTube Ads';
  }

  // Palavras-chave para orgânico
  if (refLower.includes('organic_instagram') || 
      refLower.includes('insta_org') ||
      refLower.includes('bio_instagram') ||
      refLower.includes('utm_source=instagram') && refLower.includes('organic')) {
    console.log("🏷️ Origem detectada: Orgânico - Instagram");
    return 'Orgânico - Instagram';
  }

  if (refLower.includes('organic_whatsapp') || 
      refLower.includes('wa_org')) {
    console.log("🏷️ Origem detectada: Orgânico - WhatsApp");
    return 'Orgânico - WhatsApp';
  }

  // 4. Fallback: Lead direto via WhatsApp
  console.log("🏷️ Origem detectada: Direto (fallback)");
  return 'Direto';
}

function extractUtmsFromPayload(payload: any, msg: any): {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
} {
  const emptyUtms = {
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_content: null,
    utm_term: null,
  };

  // Tentar extrair de referral (Meta Ads CTWA)
  const referral = msg?.contextInfo?.externalAdReply || 
                   msg?.message?.extendedTextMessage?.contextInfo?.externalAdReply;
  
  if (referral?.sourceUrl) {
    try {
      const url = new URL(referral.sourceUrl);
      const utms = {
        utm_source: url.searchParams.get('utm_source'),
        utm_medium: url.searchParams.get('utm_medium'),
        utm_campaign: url.searchParams.get('utm_campaign'),
        utm_content: url.searchParams.get('utm_content'),
        utm_term: url.searchParams.get('utm_term'),
      };
      if (utms.utm_source || utms.utm_campaign) {
        console.log("📊 UTMs extraídos do referral:", utms);
        return utms;
      }
    } catch {
      // URL inválida, continuar
    }
  }
  
  // Tentar extrair da primeira mensagem (se contiver link com UTMs)
  const messageText = msg?.message?.conversation || 
                      msg?.message?.extendedTextMessage?.text || '';
  
  const urlMatch = messageText.match(/https?:\/\/[^\s]+/);
  if (urlMatch) {
    try {
      const url = new URL(urlMatch[0]);
      const utms = {
        utm_source: url.searchParams.get('utm_source'),
        utm_medium: url.searchParams.get('utm_medium'),
        utm_campaign: url.searchParams.get('utm_campaign'),
        utm_content: url.searchParams.get('utm_content'),
        utm_term: url.searchParams.get('utm_term'),
      };
      if (utms.utm_source || utms.utm_campaign) {
        console.log("📊 UTMs extraídos da mensagem:", utms);
        return utms;
      }
    } catch {
      // URL inválida
    }
  }
  
  return emptyUtms;
}

// ============================================================
// FUNÇÃO PARA EXTRAIR INFORMAÇÕES DE MÍDIA
// ============================================================

interface MediaInfo {
  messageText: string;
  mediaType: string | null;
  mediaUrl: string | null;
  mediaMimeType: string | null;
  mediaDuration: number | null;
  mediaFilename: string | null;
}

function extractMediaInfo(msg: any): MediaInfo {
  const message = msg?.message || {};
  
  // Texto simples
  if (message.conversation) {
    return { 
      messageText: message.conversation, 
      mediaType: null, 
      mediaUrl: null, 
      mediaMimeType: null, 
      mediaDuration: null, 
      mediaFilename: null 
    };
  }
  
  // Texto estendido (com preview de link, etc)
  if (message.extendedTextMessage?.text) {
    return { 
      messageText: message.extendedTextMessage.text, 
      mediaType: null, 
      mediaUrl: null, 
      mediaMimeType: null, 
      mediaDuration: null, 
      mediaFilename: null 
    };
  }
  
  // Áudio / Mensagem de voz
  if (message.audioMessage) {
    const duration = message.audioMessage.seconds || null;
    const durationText = duration ? ` (${duration}s)` : '';
    return {
      messageText: `🎵 Mensagem de voz${durationText}`,
      mediaType: 'audio',
      mediaUrl: message.audioMessage.url || null,
      mediaMimeType: message.audioMessage.mimetype || null,
      mediaDuration: duration,
      mediaFilename: null
    };
  }
  
  // Imagem
  if (message.imageMessage) {
    const caption = message.imageMessage.caption;
    return {
      messageText: caption || '📷 Imagem',
      mediaType: 'image',
      mediaUrl: message.imageMessage.url || null,
      mediaMimeType: message.imageMessage.mimetype || null,
      mediaDuration: null,
      mediaFilename: null
    };
  }
  
  // Vídeo
  if (message.videoMessage) {
    const caption = message.videoMessage.caption;
    const duration = message.videoMessage.seconds || null;
    const durationText = duration ? ` (${duration}s)` : '';
    return {
      messageText: caption || `🎬 Vídeo${durationText}`,
      mediaType: 'video',
      mediaUrl: message.videoMessage.url || null,
      mediaMimeType: message.videoMessage.mimetype || null,
      mediaDuration: duration,
      mediaFilename: null
    };
  }
  
  // Documento
  if (message.documentMessage) {
    const fileName = message.documentMessage.fileName || message.documentMessage.title;
    return {
      messageText: fileName || '📄 Documento',
      mediaType: 'document',
      mediaUrl: message.documentMessage.url || null,
      mediaMimeType: message.documentMessage.mimetype || null,
      mediaDuration: null,
      mediaFilename: fileName || null
    };
  }
  
  // Sticker
  if (message.stickerMessage) {
    return {
      messageText: '😀 Sticker',
      mediaType: 'sticker',
      mediaUrl: message.stickerMessage.url || null,
      mediaMimeType: message.stickerMessage.mimetype || null,
      mediaDuration: null,
      mediaFilename: null
    };
  }
  
  // Contato
  if (message.contactMessage) {
    const contactName = message.contactMessage.displayName || 'Contato';
    return {
      messageText: `👤 ${contactName}`,
      mediaType: 'contact',
      mediaUrl: null,
      mediaMimeType: null,
      mediaDuration: null,
      mediaFilename: null
    };
  }
  
  // Localização
  if (message.locationMessage) {
    return {
      messageText: '📍 Localização',
      mediaType: 'location',
      mediaUrl: null,
      mediaMimeType: null,
      mediaDuration: null,
      mediaFilename: null
    };
  }
  
  // Reação (fallback caso passe pelo filtro principal)
  if (message.reactionMessage) {
    const emoji = message.reactionMessage.text || '👍';
    console.log("⏭️ Mensagem de reação detectada:", emoji);
    return {
      messageText: `[Reação: ${emoji}]`,
      mediaType: 'reaction',
      mediaUrl: null,
      mediaMimeType: null,
      mediaDuration: null,
      mediaFilename: null
    };
  }
  
  // Protocolo/Sistema (fallback)
  if (message.protocolMessage || message.senderKeyDistributionMessage) {
    console.log("⏭️ Mensagem de protocolo/sistema detectada");
    return {
      messageText: '[Mensagem de sistema]',
      mediaType: 'system',
      mediaUrl: null,
      mediaMimeType: null,
      mediaDuration: null,
      mediaFilename: null
    };
  }

  // Mensagem não reconhecida
  const unknownType = Object.keys(message).find(k => k.endsWith('Message')) || 'unknown';
  console.log("⚠️ Tipo de mensagem não reconhecido:", unknownType, JSON.stringify(message, null, 2));
  return {
    messageText: '[Mídia não suportada]',
    mediaType: 'unknown',
    mediaUrl: null,
    mediaMimeType: null,
    mediaDuration: null,
    mediaFilename: null
  };
}

// Captura mensagens do grupo do WhatsApp do cliente (quando cadastrado em
// client_relationship_settings) para o histórico de relacionamento — usado
// pelo CS, nunca visível ao cliente. Diferente do fluxo 1:1: o remetente real
// dentro do grupo vem de key.participant/participantAlt, não de remoteJid
// (que é o JID do próprio grupo).
//
// Importante: a instância que recebe o grupo é COMPARTILHADA entre vários
// clientes (um único número da agência costuma estar em todos os grupos),
// então o cliente dono da mensagem NÃO é o account_id da instância que
// recebeu o webhook — é resolvido pelo JID do próprio grupo.
async function captureGroupRelationshipMessage(
  supabase: any,
  groupJid: string,
  msg: any,
  mediaInfo: MediaInfo,
  pushName: string,
): Promise<void> {
  try {
    const { data: settings } = await supabase
      .from("client_relationship_settings")
      .select("account_id")
      .eq("whatsapp_group_jid", groupJid)
      .maybeSingle();

    if (!settings?.account_id) {
      console.log("📢 Mensagem de grupo não vinculado a nenhum cliente, ignorada:", groupJid);
      return;
    }
    const accountId = settings.account_id as string;

    let senderPhone: string | null = null;
    const participantAlt = msg?.key?.participantAlt || "";
    const participant = msg?.key?.participant || "";
    if (participantAlt.includes("@s.whatsapp.net")) {
      senderPhone = participantAlt.replace("@s.whatsapp.net", "");
    } else if (participant.includes("@s.whatsapp.net")) {
      senderPhone = participant.replace("@s.whatsapp.net", "");
    } else if (participant.includes("@lid")) {
      senderPhone = participant.replace("@lid", "");
    }

    const { error } = await supabase.from("client_relationship_messages").insert({
      account_id: accountId,
      source: "group",
      sender_phone: senderPhone,
      sender_name: pushName,
      message: mediaInfo.messageText,
      media_type: mediaInfo.mediaType,
      direction: msg?.key?.fromMe ? "out" : "in",
      wa_message_id: msg?.key?.id || null,
    });
    if (error && error.code !== "23505") {
      // 23505 = unique_violation (mensagem já capturada antes, reentrega do webhook)
      console.error("❌ Erro ao gravar mensagem de grupo no histórico de relacionamento:", error);
    }
  } catch (err) {
    console.error("⚠️ Falha ao processar mensagem de grupo para histórico de relacionamento:", err);
  }
}

// Captura mensagens 1:1 de contatos que preferem falar no particular em vez
// do grupo (cadastrados em client_relationship_settings.direct_contact_phones),
// pro histórico de relacionamento. Roda em PARALELO ao fluxo normal de lead
// 1:1 — não interfere na criação/match de lead, só espelha a mensagem no
// histórico de relacionamento do cliente certo (que pode ser diferente da
// conta dona da instância compartilhada).
async function captureDirectRelationshipMessage(
  supabase: any,
  phone: string,
  msg: any,
  mediaInfo: MediaInfo,
  pushName: string,
): Promise<void> {
  try {
    const { data: settings } = await supabase
      .from("client_relationship_settings")
      .select("account_id")
      .contains("direct_contact_phones", [phone])
      .maybeSingle();

    if (!settings?.account_id) return;

    const { error } = await supabase.from("client_relationship_messages").insert({
      account_id: settings.account_id,
      source: "direct",
      sender_phone: phone,
      sender_name: pushName,
      message: mediaInfo.messageText,
      media_type: mediaInfo.mediaType,
      direction: msg?.key?.fromMe ? "out" : "in",
      wa_message_id: msg?.key?.id || null,
    });
    if (error && error.code !== "23505") {
      console.error("❌ Erro ao gravar mensagem direta no histórico de relacionamento:", error);
    }
  } catch (err) {
    console.error("⚠️ Falha ao processar mensagem direta para histórico de relacionamento:", err);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const payload = await req.json();

    console.log("=== WEBHOOK RECEBIDO ===");
    console.log("Timestamp:", new Date().toISOString());
    console.log("Evento:", payload.event);
    console.log("Instance:", payload.instance);
    // Resumo apenas: o payload completo inclui miniaturas binárias enormes e sobrecarregava os registros.
    console.log("Resumo:", JSON.stringify({
      remoteJid: payload?.data?.key?.remoteJid ?? payload?.data?.remoteJid,
      fromMe: payload?.data?.key?.fromMe,
      type: payload?.data?.messageType ?? Object.keys(payload?.data?.message ?? {})[0],
      state: payload?.data?.state,
    }));
    console.log("========================");

    const event = payload.event as string;
    const data = payload.data;

    // Helper: normalizar nome da instância (igual à função de create/refresh)
    const normalizeInstanceName = (name?: string | null) => (name || "").toLowerCase().trim().replace(/\s+/g, "-");

    // Atualiza last_webhook_at em background — não bloquear a resposta.
    const rawInstanceName = payload.instance as string | undefined;
    const instanceNameForWebhook = normalizeInstanceName(rawInstanceName);
    const isMessageUpsert = event === "MESSAGES_UPSERT" || event === "messages.upsert";

    // MESSAGES_UPSERT já busca a instância e atualiza last_webhook_at abaixo.
    // Evitar a consulta duplicada reduz a pressão no banco em rajadas de mensagens.
    if (instanceNameForWebhook && !isMessageUpsert) {
      runBackground((async () => {
        const { data: instanceRows } = await supabase
          .from("whatsapp_instances")
          .select("id")
          .eq("instance_name", instanceNameForWebhook)
          .limit(1);
        const instanceRow = instanceRows?.[0] || null;
        if (instanceRow) {
          await supabase
            .from("whatsapp_instances")
            .update({ last_webhook_at: new Date().toISOString() })
            .eq("id", instanceRow.id);
        }
      })());
    }

    // ============================================================
    // CONNECTION_UPDATE
    // ============================================================
    if (event === "CONNECTION_UPDATE" || event === "connection.update") {
      console.log("=".repeat(60));
      console.log("🔄 PROCESSANDO CONNECTION_UPDATE");
      console.log("=".repeat(60));

      const rawInstanceName = payload.instance as string | undefined;
      const instanceName = normalizeInstanceName(rawInstanceName);

      const state = data?.state || data?.instance?.state || payload?.state || data?.connection?.state;

      const statusReasonRaw = data?.statusReason || data?.instance?.statusReason;
      const statusReason = statusReasonRaw != null ? Number(statusReasonRaw) : undefined;

      console.log("📱 Instance (raw):", rawInstanceName);
      console.log("📱 Instance (normalized):", instanceName);
      console.log("🔌 State extraído:", state);
      console.log("⚠️ Status Reason:", statusReason);
      console.log("📦 Data completo:", JSON.stringify(data, null, 2));

      if (instanceName && state) {
        let newStatus: "connected" | "pending_qr" | "disconnected" = "pending_qr";
        let shouldGenerateNewQR = false;

        if (state === "open") {
          newStatus = "connected";
          console.log("✅ CONEXÃO ESTABELECIDA!");
          
          // Extrair número do WhatsApp conectado
          const wuid = data?.wuid || payload?.sender;
          const profilePictureUrl = data?.profilePictureUrl;
          
          if (wuid) {
            const phone = String(wuid).replace("@s.whatsapp.net", "");
            console.log("📱 Número conectado:", phone);
            
            // Atualizar instância com número conectado e limpar QR code
            const { error: connectedError } = await supabase
              .from("whatsapp_instances")
              .update({
                status: newStatus,
                connected_phone: phone,
                profile_picture_url: profilePictureUrl || null,
                qr_code_data: null, // Limpar QR code ao conectar
                updated_at: new Date().toISOString(),
              })
              .eq("instance_name", instanceName);

            if (connectedError) {
              console.error("❌ Erro ao salvar número conectado:", connectedError);
            } else {
              console.log("✅ Número conectado salvo:", phone);
              
              return new Response(
                JSON.stringify({
                  success: true,
                  message: "Connected with phone number saved",
                  phone,
                }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } },
              );
            }
          }
        } else if (state === "close") {
          newStatus = "disconnected";

          if (statusReason === 401) {
            console.log("=".repeat(60));
            console.log("🚨 ERRO CRÍTICO 401: PROBLEMA DE PERSISTÊNCIA!");
            console.log(
              "⚠️ Sessão perdida após conectar (falta de Redis/MongoDB/Postgres configurado direito no Evolution)",
            );
            console.log("=".repeat(60));
            shouldGenerateNewQR = true;
          } else if (statusReason === 408) {
            console.log("⚠️ Erro 408: Timeout na conexão");
          } else if (statusReason === 440) {
            console.log("⚠️ Erro 440: Sessão expirada");
            shouldGenerateNewQR = true;
          } else {
            console.log("❌ Conexão fechada. Reason:", statusReason ?? "desconhecido");
          }
        } else if (state === "connecting") {
          newStatus = "pending_qr";
          console.log("🔄 Conectando...");
        } else {
          console.log("⚠️ State desconhecido:", state);
        }

        console.log("Atualizando status no banco para:", newStatus);

        // Limpar número conectado quando desconectar
        const updateData: any = {
          status: newStatus,
          updated_at: new Date().toISOString(),
        };
        
        if (newStatus === "disconnected") {
          updateData.connected_phone = null;
          updateData.profile_picture_url = null;
        }

        const { error: updateError } = await supabase
          .from("whatsapp_instances")
          .update(updateData)
          .eq("instance_name", instanceName);

        if (updateError) {
          console.error("❌ Erro ao atualizar status:", updateError);
        } else {
          console.log("✅ Status atualizado com sucesso para:", newStatus);

          if (shouldGenerateNewQR && newStatus === "disconnected") {
            console.log("🔄 Marcando instância como pending_qr para gerar novo QR");

            await supabase
              .from("whatsapp_instances")
              .update({
                status: "pending_qr",
                updated_at: new Date().toISOString(),
              })
              .eq("instance_name", instanceName);
          }
        }
      } else {
        console.log("⚠️ Instance ou state não encontrado no payload");
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: "Connection update processed",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================================================
    // QRCODE_UPDATED
    // ============================================================
    if (event === "QRCODE_UPDATED" || event === "qrcode.updated") {
      console.log("📱 Processando QRCODE_UPDATED");

      const rawInstanceName = payload.instance as string | undefined;
      const instanceName = normalizeInstanceName(rawInstanceName);
      const qrcodeData = data?.qrcode;

      if (instanceName && qrcodeData?.base64) {
        console.log("Atualizando QR code no banco a partir do webhook...");

        let base64 = qrcodeData.base64 as string;

        // Se vier sem prefixo, adiciona para funcionar direto em <img src="...">
        if (!base64.startsWith("data:image")) {
          base64 = `data:image/png;base64,${base64}`;
        }

        const { error: updateError } = await supabase
          .from("whatsapp_instances")
          .update({
            qr_code_data: base64,
            status: "pending_qr",
            updated_at: new Date().toISOString(),
          })
          .eq("instance_name", instanceName);

        if (updateError) {
          console.error("❌ Erro ao atualizar QR code:", updateError);
        } else {
          console.log("✅ QR code atualizado com sucesso pelo webhook");
        }
      } else {
        console.log("⚠️ Não há base64 em data.qrcode ou instanceName inválido em QRCODE_UPDATED");
      }

      return new Response(JSON.stringify({ success: true, message: "QR code updated" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // LOGOUT_INSTANCE
    // ============================================================
    if (event === "LOGOUT_INSTANCE" || event === "logout.instance") {
      console.log("🚪 Processando LOGOUT_INSTANCE");

      const rawInstanceName = payload.instance as string | undefined;
      const instanceName = normalizeInstanceName(rawInstanceName);

      if (instanceName) {
        const { error: updateError } = await supabase
          .from("whatsapp_instances")
          .update({
            status: "disconnected",
            updated_at: new Date().toISOString(),
          })
          .eq("instance_name", instanceName);

        if (updateError) {
          console.error("❌ Erro ao atualizar status:", updateError);
        } else {
          console.log("✅ Status atualizado para disconnected após logout");
        }
      }

      return new Response(JSON.stringify({ success: true, message: "Logout processed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // MESSAGES_UPSERT (recebimento de mensagem)
    // ============================================================
    if (event === "MESSAGES_UPSERT" || event === "messages.upsert") {
      const webhookReceivedAt = new Date();
      console.log("📩 Processando MESSAGES_UPSERT");
      console.log("⏱️ [TIMING] Webhook recebido:", webhookReceivedAt.toISOString());

      // 1) Descobrir qual instância disparou o evento
      const rawInstanceName = payload.instance as string | undefined;
      const instanceName = normalizeInstanceName(rawInstanceName);

      console.log("📱 Instância do evento:", rawInstanceName, "-> normalizada:", instanceName);

      if (!instanceName) {
        console.log("⚠️ Sem instanceName no payload, não vou criar lead.");
        return new Response(JSON.stringify({ success: true, skip: "no_instance" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // 2) Buscar no banco qual account_id está vinculado a essa instância
      const { data: instanceRows, error: instanceError } = await supabase
        .from("whatsapp_instances")
        .select("id, account_id")
        .eq("instance_name", instanceName)
        .limit(1);

      const instanceRow = instanceRows?.[0] || null;

      if (instanceError) {
        console.error("❌ Erro ao buscar whatsapp_instances:", instanceError);
        return new Response(JSON.stringify({ success: false, error: "instance_lookup_failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        });
      }

      if (!instanceRow?.account_id) {
        console.log("⚠️ Não encontrei account_id para essa instância, não vou criar lead.");
        return new Response(JSON.stringify({ success: true, skip: "no_account_for_instance" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const accountId = instanceRow.account_id;
      console.log("🏷️ account_id da instância:", accountId);

      // Update do timestamp em background — não bloqueia a inserção do lead.
      runBackground(
        supabase
          .from("whatsapp_instances")
          .update({ last_webhook_at: new Date().toISOString() })
          .eq("id", instanceRow.id),
      );

      // 3) Tratar formato de data (pode ser array direto ou data.messages)
      let messages: any[] = [];

      if (Array.isArray(data)) {
        messages = data;
      } else if (data?.messages && Array.isArray(data.messages)) {
        messages = data.messages;
      } else if (data) {
        messages = [data];
      }

      console.log("📨 Quantidade de mensagens recebidas:", messages.length);

      for (const msg of messages) {
        console.log("🔍 Processando mensagem individual (key):", JSON.stringify(msg.key, null, 2));

        // ===== FILTRAR MENSAGENS DE SISTEMA/REAÇÃO =====
        const messageType = msg?.messageType || '';
        const msgContent = msg?.message || {};
        
        // Lista de tipos a ignorar (reações, protocolos, sistema)
        const ignoredTypes = [
          'reactionMessage',
          'protocolMessage',
          'senderKeyDistributionMessage',
          'ephemeralMessage',
          'pollUpdateMessage',
        ];
        
        if (ignoredTypes.includes(messageType) || 
            msgContent.reactionMessage ||
            msgContent.protocolMessage ||
            msgContent.senderKeyDistributionMessage) {
          console.log("⏭️ Tipo de mensagem ignorado:", messageType || 'sistema/reação');
          continue;
        }
        // ===== FIM DO FILTRO =====

        let phone: string | null = null;
        let pushName = "Contato WhatsApp";

        // PRIORIDADE 1: remoteJidAlt (número real no formato tradicional - usado quando remoteJid é @lid)
        if (msg?.key?.remoteJidAlt && msg.key.remoteJidAlt.includes("@s.whatsapp.net")) {
          phone = String(msg.key.remoteJidAlt).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de remoteJidAlt:", phone);
        }
        // PRIORIDADE 2: remoteJid tradicional (formato @s.whatsapp.net)
        else if (msg?.key?.remoteJid && msg.key.remoteJid.includes("@s.whatsapp.net")) {
          phone = String(msg.key.remoteJid).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de remoteJid:", phone);
        }
        // PRIORIDADE 3: participantAlt (para mensagens em formato LID)
        else if (msg?.key?.participantAlt && msg.key.participantAlt.includes("@s.whatsapp.net")) {
          phone = String(msg.key.participantAlt).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de participantAlt:", phone);
        }
        // PRIORIDADE 4: remoteJid legado (sem @s.whatsapp.net)
        else if (msg?.remoteJid && msg.remoteJid.includes("@s.whatsapp.net")) {
          phone = String(msg.remoteJid).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de remoteJid legado:", phone);
        }
        // PRIORIDADE 5: senderPn / senderAlt (versões novas da Evolution em LID)
        else if (msg?.key?.senderPn && String(msg.key.senderPn).includes("@s.whatsapp.net")) {
          phone = String(msg.key.senderPn).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de senderPn:", phone);
        }
        else if (msg?.key?.senderAlt && String(msg.key.senderAlt).includes("@s.whatsapp.net")) {
          phone = String(msg.key.senderAlt).replace("@s.whatsapp.net", "");
          console.log("📞 Telefone extraído de senderAlt:", phone);
        }

        // Normaliza para o formato canônico BR (55+DDD+9+8) antes de gravar/buscar
        if (phone) {
          const normalized = normalizeBrPhone(phone);
          if (normalized && normalized !== phone) {
            console.log("🔧 Telefone normalizado:", phone, "→", normalized);
          }
          phone = normalized;
        } else {
          // Só chega aqui se remoteJid for @lid puro e nenhuma alt veio no payload
          const rj = msg?.key?.remoteJid || "";
          if (rj.includes("@lid")) {
            console.log("⚠️ Mensagem descartada: LID sem número real |", rj, "| pushName:", msg?.pushName);
          }
        }

        pushName = msg?.pushName || msg?.message?.pushName || pushName;
        console.log("👤 Nome extraído:", pushName);
        console.log("📨 fromMe:", msg?.key?.fromMe);

        // Extrair texto da mensagem e informações de mídia
        const mediaInfo = extractMediaInfo(msg);
        
        // Ignorar reações e mensagens de sistema
        if (mediaInfo.mediaType === 'reaction' || mediaInfo.mediaType === 'system') {
          console.log("⏭️ Mensagem de", mediaInfo.mediaType, "ignorada após extração");
          continue;
        }

        // OBS: a persistência da mídia no Storage foi movida para background
        // (após o INSERT da interação), para o lead aparecer no CRM
        // instantaneamente. A URL original do WhatsApp é gravada primeiro;
        // o registro é atualizado com a URL permanente quando o upload termina.

        const messageText = mediaInfo.messageText;
        const messagePreview = messageText.substring(0, 100);
        console.log("💬 Preview da mensagem:", messagePreview);
        if (mediaInfo.mediaType) {
          console.log("📎 Tipo de mídia:", mediaInfo.mediaType);
        }

        // Mensagens de grupo (@g.us) nunca entram no fluxo de lead 1:1 — se o
        // grupo estiver vinculado ao histórico de relacionamento do cliente
        // (client_relationship_settings), capturamos separadamente; senão, ignoramos.
        // Listas de transmissão (@broadcast) são sempre ignoradas.
        const remoteJid = msg?.key?.remoteJid || "";
        if (remoteJid.includes("@g.us")) {
          await captureGroupRelationshipMessage(supabase, remoteJid, msg, mediaInfo, pushName);
          continue;
        }
        if (remoteJid.includes("@broadcast")) {
          console.log("📢 Mensagem de lista de transmissão ignorada:", remoteJid);
          continue;
        }

        if (!phone) {
          console.log("⚠️ Telefone não encontrado neste msg, pulando...");
          continue;
        }

        // Verificar se é um número válido (apenas dígitos)
        if (!/^\d+$/.test(phone)) {
          console.log("⚠️ Telefone inválido ignorado:", phone);
          continue;
        }

        // Espelha a mensagem no histórico de relacionamento se esse número for
        // um contato direto cadastrado (roda em paralelo, não afeta o fluxo
        // normal de lead abaixo).
        await captureDirectRelationshipMessage(supabase, phone, msg, mediaInfo, pushName);

        // Mensagens enviadas pelo próprio número (fromMe: true)
        // Em vez de ignorar, salvamos como histórico para ter conversa completa
        if (msg?.key?.fromMe === true) {
          console.log("📤 Mensagem enviada pelo próprio número (fromMe=true):", phone);
          
          // Buscar lead existente para registrar a mensagem como histórico
          const { data: leadForFromMe, error: leadFromMeError } = await supabase
            .from("leads")
            .select("id")
            .in("telefone", phoneVariants(phone))
            .eq("account_id", accountId)
            .order("data_criacao", { ascending: false })
            .limit(1)
            .maybeSingle();
          
          if (leadFromMeError) {
            console.error("❌ Erro ao buscar lead para fromMe:", leadFromMeError);
          } else if (leadForFromMe) {
            // Registrar a mensagem como "out" para manter histórico completo
            const { error: fromMeInteractionError } = await supabase
              .from("lead_interactions")
              .insert({
                lead_id: leadForFromMe.id,
                account_id: accountId,
                canal: "WhatsApp",
                origem: "Envio Externo",
                push_name: null, // Não tem pushName para mensagens próprias
                message: messageText,
                direction: "out",
                media_type: mediaInfo.mediaType,
                media_url: mediaInfo.mediaUrl,
                media_mime_type: mediaInfo.mediaMimeType,
                media_duration: mediaInfo.mediaDuration,
                media_filename: mediaInfo.mediaFilename,
                created_at: new Date().toISOString(),
              });
            
            if (fromMeInteractionError) {
              console.error("❌ Erro ao registrar interação fromMe:", fromMeInteractionError);
            } else {
              console.log("✅ Mensagem própria registrada no histórico do lead:", leadForFromMe.id);
            }
          } else {
            console.log("⚠️ Nenhum lead encontrado para registrar mensagem fromMe");
          }
          
          continue; // Não criar novo lead, apenas registrar
        }

        console.log("✅ Mensagem individual válida detectada! Processando lead...");

        // 4) Buscar configuração de duplicidade do account
        const { data: accountConfig, error: configError } = await supabase
          .from("accounts")
          .select("lead_duplicate_policy, lead_duplicate_days")
          .eq("id", accountId)
          .single();

        if (configError) {
          console.error("❌ Erro ao buscar config do account:", configError);
        }

        const policy = accountConfig?.lead_duplicate_policy || 'single';
        const policyDays = accountConfig?.lead_duplicate_days || 30;
        console.log("📋 Política de duplicidade:", policy, "| Dias:", policyDays);

        // 5) Buscar lead existente (mais recente) com este telefone PARA ESTE ACCOUNT
        const { data: existingLead, error: selectError } = await supabase
          .from("leads")
          .select("id, data_criacao, telefone")
          .in("telefone", phoneVariants(phone))
          .eq("account_id", accountId)
          .order("data_criacao", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (selectError) {
          console.error("❌ Erro ao buscar lead:", selectError);
          continue;
        }

        // 6) Decidir se cria novo lead ou atualiza existente baseado na política
        let shouldCreateNewLead = false;

        if (policy === 'always') {
          // Sempre cria novo lead
          shouldCreateNewLead = true;
          console.log("🔄 Política 'always': criando novo lead");
        } else if (policy === 'time_window' && existingLead) {
          // Verifica se passou mais de X dias desde a criação
          const daysDiff = Math.floor(
            (Date.now() - new Date(existingLead.data_criacao).getTime()) / (1000 * 60 * 60 * 24)
          );
          shouldCreateNewLead = daysDiff > policyDays;
          console.log(`🕐 Política 'time_window': ${daysDiff} dias desde criação (limite: ${policyDays}). Criar novo: ${shouldCreateNewLead}`);
        } else if (!existingLead) {
          // Não existe lead, criar novo
          shouldCreateNewLead = true;
          console.log("🆕 Nenhum lead existente, criando novo");
        } else {
          console.log("📌 Política 'single': lead já existe, apenas atualizando interação");
        }

        // Detectar origem e extrair UTMs automaticamente (usado em ambos os casos)
        let detectedSource: any = detectLeadSourceFromWebhook(payload, msg);
        let extractedUtms: any = extractUtmsFromPayload(payload, msg);
        let leadGclid: string | null = null;
        let leadFbclid: string | null = null;

        // Sobrescrever via código [ref:CODE] presente em qualquer mensagem (texto/caption)
        try {
          const refMatch = String(messageText || '').match(/\[ref:([a-z0-9]{6,12})\]/i);
          if (refMatch) {
            const code = refMatch[1].toLowerCase();
            console.log("🔗 Código de tracking detectado:", code);
            const { data: clickRow } = await supabase
              .from("wa_tracking_clicks")
              .select("utm_source, utm_medium, utm_campaign, utm_content, utm_term, gclid, fbclid, account_id, id")
              .eq("code", code)
              .maybeSingle();
            if (clickRow && clickRow.account_id === accountId) {
              extractedUtms = {
                utm_source: clickRow.utm_source,
                utm_medium: clickRow.utm_medium,
                utm_campaign: clickRow.utm_campaign,
                utm_content: clickRow.utm_content,
                utm_term: clickRow.utm_term,
              };
              leadGclid = clickRow.gclid || null;
              leadFbclid = clickRow.fbclid || null;
              // Re-mapear lead_source com base nos UTMs do clique
              const s = (clickRow.utm_source || '').toLowerCase();
              const m = (clickRow.utm_medium || '').toLowerCase();
              if ((s.includes('facebook') || s.includes('instagram') || s.includes('meta') || s.includes('fb'))) {
                detectedSource = 'Meta Ads';
              } else if (s.includes('google')) {
                detectedSource = 'Google Ads';
              } else if (s.includes('tiktok')) {
                detectedSource = 'TikTok Ads';
              } else if (s.includes('youtube')) {
                detectedSource = 'YouTube Ads';
              } else if (m.includes('organic') || s.includes('organic')) {
                detectedSource = 'Tráfego Orgânico';
              }
              // gclid/fbclid são um sinal mais forte e explícito que os UTMs — têm prioridade
              if (leadFbclid) detectedSource = 'Meta Ads';
              if (leadGclid) detectedSource = 'Google Ads';
              // Marcar clique como consumido
              await supabase
                .from("wa_tracking_clicks")
                .update({ consumed_at: new Date().toISOString() })
                .eq("id", clickRow.id);
              console.log("✅ UTMs aplicados a partir do código de tracking");
            } else {
              console.log("⚠️ Código não encontrado ou de outra account");
            }
          }
        } catch (refErr) {
          console.error("❌ Erro processando [ref:CODE]:", refErr);
        }

        console.log("🎯 Origem detectada:", detectedSource);

        if (shouldCreateNewLead) {
          console.log("🆕 Criando novo lead para telefone:", phone);

          // Buscar a etapa "Novo Lead" para ESTE account
          const { data: novoLeadStage, error: stageError } = await supabase
            .from("pipeline_stages")
            .select("id")
            .eq("account_id", accountId)
            .eq("name", "Novo Lead")
            .maybeSingle();

          if (stageError) {
            console.error("❌ Erro ao buscar etapa 'Novo Lead':", stageError);
          }

          const insertStartAt = new Date();
          console.log("⏱️ [TIMING] Iniciando inserção do lead:", insertStartAt.toISOString());

          const { data: newLead, error: insertError } = await supabase
            .from("leads")
            .insert({
              account_id: accountId,
              nome: pushName,
              telefone: phone,
              stage_id: novoLeadStage?.id ?? null,
              etapa_funil: "Novo Lead",
              lead_source: detectedSource,
              has_unread_message: true,
              last_message_preview: messagePreview,
              utm_source: extractedUtms.utm_source,
              utm_medium: extractedUtms.utm_medium,
              utm_campaign: extractedUtms.utm_campaign,
              utm_content: extractedUtms.utm_content,
              utm_term: extractedUtms.utm_term,
              gclid: leadGclid,
              fbclid: leadFbclid,
              data_criacao: new Date().toISOString(),
              ultima_interacao_at: new Date().toISOString(),
            })
            .select()
            .single();

          const insertEndAt = new Date();
          const latencyMs = insertEndAt.getTime() - webhookReceivedAt.getTime();

          if (insertError) {
            console.error("❌ Erro ao criar lead:", insertError);
          } else {
            console.log("✅ Lead criado com sucesso:", newLead);
            console.log("⏱️ [TIMING] Latência total:", latencyMs, "ms");
            
            // Criar primeira interação para o novo lead com a mensagem e mídia
            const { data: firstInteraction, error: firstInteractionError } = await supabase
              .from("lead_interactions")
              .insert({
                lead_id: newLead.id,
                account_id: accountId,
                canal: "WhatsApp",
                origem: detectedSource,
                push_name: pushName,
                message: messageText,
                direction: "in",
                media_type: mediaInfo.mediaType,
                media_url: mediaInfo.mediaUrl,
                media_mime_type: mediaInfo.mediaMimeType,
                media_duration: mediaInfo.mediaDuration,
                media_filename: mediaInfo.mediaFilename,
                created_at: new Date().toISOString(),
              })
              .select("id")
              .single();

            if (firstInteractionError) {
              console.error("❌ Erro ao criar primeira interação:", firstInteractionError);
            } else {
              console.log("✅ Primeira interação registrada com sucesso");
              schedulePersistMedia(supabase, firstInteraction?.id, mediaInfo, accountId, msg, instanceName);
            }
          }
        } else if (existingLead) {
          // Atualizar última interação, marcar como não lida e criar registro de histórico
          console.log("📝 Atualizando interação do lead existente:", existingLead.id);

          const { error: updateError } = await supabase
            .from("leads")
            .update({ 
              ultima_interacao_at: new Date().toISOString(),
              has_unread_message: true,
              last_message_preview: messagePreview
            })
            .eq("id", existingLead.id);

          if (updateError) {
            console.error("❌ Erro ao atualizar lead:", updateError);
          } else {
            console.log("✅ Lead marcado com nova mensagem não lida");
          }

          // Registrar interação no histórico com mensagem e mídia
          const { data: existingInteraction, error: interactionError } = await supabase
            .from("lead_interactions")
            .insert({
              lead_id: existingLead.id,
              account_id: accountId,
              canal: "WhatsApp",
              origem: detectedSource,
              push_name: pushName,
              message: messageText,
              direction: "in",
              media_type: mediaInfo.mediaType,
              media_url: mediaInfo.mediaUrl,
              media_mime_type: mediaInfo.mediaMimeType,
              media_duration: mediaInfo.mediaDuration,
              media_filename: mediaInfo.mediaFilename,
              created_at: new Date().toISOString(),
            })
            .select("id")
            .single();

          if (interactionError) {
            console.error("❌ Erro ao registrar interação:", interactionError);
          } else {
            console.log("✅ Interação registrada com sucesso");
            schedulePersistMedia(supabase, existingInteraction?.id, mediaInfo, accountId, msg, instanceName);

            // Se o lead estiver inscrito numa cadência ativa do agente de IA comercial,
            // dispara (em background) a geração da próxima resposta contextual.
            runBackground(
              triggerAiFollowUpReply(supabaseUrl, supabaseKey, {
                leadId: existingLead.id,
                accountId,
                instanceId: instanceRow.id,
                instanceName,
                incomingMessage: messageText,
              }),
            );
          }
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // CALL_UPSERT (chamadas de voz/vídeo)
    // ============================================================
    if (event === "CALL_UPSERT" || event === "call.upsert") {
      console.log("📞 Processando CALL_UPSERT (chamada de voz/vídeo)");

      const rawInstanceName = payload.instance as string | undefined;
      const instanceName = normalizeInstanceName(rawInstanceName);

      if (!instanceName) {
        console.log("⚠️ Sem instanceName no payload de call");
        return new Response(JSON.stringify({ success: true, skip: "no_instance" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Buscar account_id da instância
      const { data: callInstanceRows } = await supabase
        .from("whatsapp_instances")
        .select("id, account_id")
        .eq("instance_name", instanceName)
        .limit(1);

      const callInstanceRow = callInstanceRows?.[0] || null;

      if (!callInstanceRow?.account_id) {
        console.log("⚠️ Sem account_id para instância de call");
        return new Response(JSON.stringify({ success: true, skip: "no_account" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const callAccountId = callInstanceRow.account_id;

      // Extrair dados da chamada
      const callData = data;
      const callFrom = callData?.from || callData?.remoteJid || "";
      const callPhone = String(callFrom).replace("@s.whatsapp.net", "").replace(/\D/g, "");
      const callStatus = callData?.status || "unknown"; // offer, timeout, reject, accept
      const isVideoCall = callData?.isVideo === true;
      const callType = isVideoCall ? "vídeo" : "voz";

      console.log("📱 Chamada de:", callPhone, "| Status:", callStatus, "| Tipo:", callType);

      if (!callPhone || !/^\d+$/.test(callPhone)) {
        console.log("⚠️ Telefone inválido em call:", callPhone);
        return new Response(JSON.stringify({ success: true, skip: "invalid_phone" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Buscar lead pelo telefone
      const normalizedCallPhone = normalizeBrPhone(callPhone) || callPhone;
      const { data: callLead } = await supabase
        .from("leads")
        .select("id")
        .in("telefone", phoneVariants(normalizedCallPhone))
        .eq("account_id", callAccountId)
        .order("data_criacao", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (callLead) {
        // Determinar mensagem baseada no status
        let callMessage = `📞 Chamada de ${callType}`;
        if (callStatus === "offer") {
          callMessage = `📞 Chamada de ${callType} recebida`;
        } else if (callStatus === "timeout" || callStatus === "reject") {
          callMessage = `📞 Chamada de ${callType} perdida`;
        } else if (callStatus === "accept") {
          callMessage = `📞 Chamada de ${callType} atendida`;
        }

        // Registrar interação de chamada
        const { error: callInteractionError } = await supabase
          .from("lead_interactions")
          .insert({
            lead_id: callLead.id,
            account_id: callAccountId,
            canal: "WhatsApp",
            origem: "Chamada",
            message: callMessage,
            direction: "in",
            media_type: "call",
            created_at: new Date().toISOString(),
          });

        if (callInteractionError) {
          console.error("❌ Erro ao registrar chamada:", callInteractionError);
        } else {
          console.log("✅ Chamada registrada para lead:", callLead.id);
        }

        // Atualizar última interação do lead
        await supabase
          .from("leads")
          .update({
            ultima_interacao_at: new Date().toISOString(),
            has_unread_message: true,
            last_message_preview: callMessage.substring(0, 100),
          })
          .eq("id", callLead.id);
      } else {
        console.log("⚠️ Nenhum lead encontrado para chamada de:", callPhone);
      }

      return new Response(
        JSON.stringify({ success: true, message: "Call event processed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================================================
    // SEND_MESSAGE / SESSION_CONFIG_UPDATE (só log)
    // ============================================================
    if (event === "SEND_MESSAGE" || event === "send.message") {
      console.log("📤 Processando SEND_MESSAGE (mensagem enviada)");
      return new Response(
        JSON.stringify({
          success: true,
          message: "Send message event logged",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (event === "SESSION_CONFIG_UPDATE" || event === "session.config.update") {
      console.log("⚙️ Processando SESSION_CONFIG_UPDATE");
      return new Response(
        JSON.stringify({
          success: true,
          message: "Session config update logged",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================================================
    // EVENTO DESCONHECIDO
    // ============================================================
    console.log("=".repeat(60));
    console.log("⚠️ EVENTO NÃO PROCESSADO");
    console.log("Evento recebido:", event);
    console.log("💡 Eventos suportados:");
    console.log("  - CONNECTION_UPDATE");
    console.log("  - MESSAGES_UPSERT");
    console.log("  - QRCODE_UPDATED");
    console.log("  - LOGOUT_INSTANCE");
    console.log("  - SEND_MESSAGE");
    console.log("  - SESSION_CONFIG_UPDATE");
    console.log("=".repeat(60));

    return new Response(
      JSON.stringify({
        success: true,
        message: "Event received but not processed",
        event,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Erro no webhook:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
