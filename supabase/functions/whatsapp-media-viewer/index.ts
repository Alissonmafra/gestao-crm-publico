import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, accept, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Expose-Headers": "content-type, content-length, cache-control",
};

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function normalizeAudioContentType(contentType: string | null, mediaUrl: string): string {
  const clean = (contentType || "").split(";")[0].trim().toLowerCase();
  if (clean.startsWith("audio/")) return clean;

  const path = (() => {
    try {
      return new URL(mediaUrl).pathname.toLowerCase();
    } catch {
      return mediaUrl.toLowerCase();
    }
  })();

  if (path.endsWith(".mp3")) return "audio/mpeg";
  if (path.endsWith(".m4a")) return "audio/mp4";
  if (path.endsWith(".aac")) return "audio/aac";
  if (path.endsWith(".wav")) return "audio/wav";
  if (path.endsWith(".webm")) return "audio/webm";
  if (path.endsWith(".oga") || path.endsWith(".ogg") || path.endsWith(".opus")) return "audio/ogg";

  return "audio/ogg";
}

function parseStorageUrl(mediaUrl: string): { bucket: string; path: string } | null {
  const match = mediaUrl.match(/\/storage\/v1\/object\/(?:public\/|sign\/)?([^/]+)\/(.+?)(?:\?|$)/);
  if (!match) return null;
  return { bucket: match[1], path: decodeURIComponent(match[2]) };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const reqId = crypto.randomUUID().slice(0, 8);
  const log = (...args: unknown[]) => console.log(`[media-viewer ${reqId}]`, ...args);
  const errLog = (...args: unknown[]) => console.error(`[media-viewer ${reqId}]`, ...args);

  try {
    const url = new URL(req.url);
    const interactionId = url.searchParams.get("interaction_id");
    const directUrl = url.searchParams.get("url");

    log("==================== NEW REQUEST ====================");
    log("Params:", { interactionId, directUrl: directUrl?.substring(0, 80) });

    if (!interactionId && !directUrl) {
      return new Response(
        JSON.stringify({ error: "interaction_id ou url é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let mediaUrl: string | null = directUrl || null;
    let mediaType: string | null = null;
    let mediaMimeType: string | null = null;

    // Buscar dados da interação se tiver interaction_id
    if (interactionId) {
      log("Consultando lead_interactions:", interactionId);
      const { data, error } = await supabase
        .from("lead_interactions")
        .select("media_url, media_type, media_mime_type")
        .eq("id", interactionId)
        .maybeSingle();

      if (error) {
        errLog("Erro ao consultar interação:", error);
        return new Response(
          JSON.stringify({ error: "Erro ao buscar interação", details: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!data) {
        errLog("Interação não encontrada:", interactionId);
        return new Response(
          JSON.stringify({ error: "Interação não encontrada" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      mediaUrl = data.media_url;
      mediaType = data.media_type;
      mediaMimeType = data.media_mime_type;

      log("Dados da interação:", {
        mediaType,
        mediaMimeType,
        mediaUrlLength: mediaUrl?.length ?? 0,
        mediaUrlFull: mediaUrl, // URL completa para diagnóstico
      });
    }

    if (!mediaUrl) {
      errLog("Nenhuma media_url encontrada");
      return new Response(
        JSON.stringify({ error: "Nenhuma URL de mídia encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const wantsJson = url.searchParams.get("format") === "json" || req.headers.get("accept")?.includes("application/json");

    // Identifica o tipo de origem da URL
    const isSupabaseStorage = mediaUrl.includes("/storage/v1/object/");
    const isWhatsAppCdn = mediaUrl.includes("mmg.whatsapp.net") || mediaUrl.includes("web.whatsapp.net");
    log("Origem da URL:", { isSupabaseStorage, isWhatsAppCdn, host: new URL(mediaUrl).host });

    const parsedStorage = isSupabaseStorage ? parseStorageUrl(mediaUrl) : null;
    let fileResponse: Response | null = null;
    let fetchAttempt = "direct";

    if (parsedStorage) {
      fetchAttempt = "storage-api";
      const { bucket, path } = parsedStorage;
      log("Tentando download pelo Storage API:", { bucket, path });
      const { data: storageBlob, error: storageError } = await supabase.storage
        .from(bucket)
        .download(path);

      if (storageError || !storageBlob) {
        errLog("Storage API falhou, tentando fetch direto:", storageError);
        fetchAttempt = "direct";
      } else {
        fileResponse = new Response(storageBlob, {
          headers: {
            "Content-Type": storageBlob.type || mediaMimeType || "application/octet-stream",
            "Content-Length": String(storageBlob.size),
          },
        });
        log("Download pelo Storage API OK:", { bytes: storageBlob.size, contentType: storageBlob.type });
      }
    }

    if (!fileResponse) {
      log("Tentando fetch direto:", mediaUrl);
      try {
        fileResponse = await fetch(mediaUrl);
        log("Resposta direta:", {
          status: fileResponse.status,
          statusText: fileResponse.statusText,
          contentType: fileResponse.headers.get("content-type"),
          contentLength: fileResponse.headers.get("content-length"),
        });
      } catch (fetchErr) {
        errLog("Falha total no fetch direto:", fetchErr);
        return new Response(
          JSON.stringify({
            error: "Falha de rede ao baixar mídia",
            details: fetchErr instanceof Error ? fetchErr.message : String(fetchErr),
            url: mediaUrl,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Fallback: se URL do Storage falhou, tenta gerar signed URL com service role
    if (!fileResponse.ok && isSupabaseStorage) {
      log("Fetch direto do Storage falhou, tentando signed URL...");
      try {
        if (parsedStorage) {
          const { bucket, path } = parsedStorage;
          log("Bucket/path extraídos:", { bucket, path });

          const { data: signed, error: signErr } = await supabase.storage
            .from(bucket)
            .createSignedUrl(path, 60);

          if (signErr) {
            errLog("Erro ao gerar signed URL:", signErr);
          } else if (signed?.signedUrl) {
            log("Signed URL gerada, tentando novo fetch...");
            fetchAttempt = "signed";
            fileResponse = await fetch(signed.signedUrl);
            log("Resposta via signed URL:", {
              status: fileResponse.status,
              contentType: fileResponse.headers.get("content-type"),
            });
          }
        } else {
          errLog("Não foi possível extrair bucket/path da URL");
        }
      } catch (e) {
        errLog("Erro no fallback signed URL:", e);
      }
    }

    if (!fileResponse.ok) {
      errLog("Fetch final falhou:", fileResponse.status, fileResponse.statusText);
      return new Response(
        JSON.stringify({
          error: "Falha ao baixar mídia",
          status: fileResponse.status,
          statusText: fileResponse.statusText,
          attempt: fetchAttempt,
          url: mediaUrl,
          expired: isWhatsAppCdn || fileResponse.status === 404 || fileResponse.status === 410,
        }),
        { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const arrayBuffer = await fileResponse.arrayBuffer();
    let contentType = mediaType === "audio"
      ? normalizeAudioContentType(mediaMimeType || fileResponse.headers.get("content-type"), mediaUrl)
      : mediaMimeType || fileResponse.headers.get("content-type") || "application/octet-stream";

    // Normalizar mime de áudio: remover sufixo de codec (ex: "audio/ogg; codecs=opus" -> "audio/ogg")
    if (contentType.startsWith("audio/")) {
      const original = contentType;
      contentType = contentType.split(";")[0].trim();
      if (original !== contentType) {
        log("MIME normalizado:", { from: original, to: contentType });
      }
    }

    log("Mídia baixada com sucesso:", {
      bytes: arrayBuffer.byteLength,
      contentType,
      attempt: fetchAttempt,
    });

    if (arrayBuffer.byteLength === 0) {
      errLog("Arquivo baixado tem 0 bytes!");
      return new Response(
        JSON.stringify({ error: "Arquivo vazio", url: mediaUrl }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validação de áudio: arquivos antigos foram salvos criptografados (ciphertext do WhatsApp)
    // com extensão .ogg. O navegador não consegue decodificar. Detecta pelo magic byte.
    if (mediaType === "audio" && contentType.startsWith("audio/ogg")) {
      const head = new Uint8Array(arrayBuffer, 0, Math.min(4, arrayBuffer.byteLength));
      const isOgg = head[0] === 0x4f && head[1] === 0x67 && head[2] === 0x67 && head[3] === 0x53; // "OggS"
      if (!isOgg) {
        errLog("Áudio não é Ogg válido (provavelmente criptografado/legado). Magic:", Array.from(head));
        return new Response(
          JSON.stringify({
            error: "Áudio legado criptografado, não pode ser reproduzido",
            legacy_encrypted: true,
            expired: true,
          }),
          { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    if (!wantsJson) {
      log("Retornando arquivo binário direto para o navegador");
      return new Response(arrayBuffer, {
        headers: {
          ...corsHeaders,
          "Content-Type": contentType,
          "Content-Length": String(arrayBuffer.byteLength),
          "Cache-Control": "public, max-age=3600",
          "Accept-Ranges": "bytes",
        },
      });
    }

    const base64 = bufferToBase64(arrayBuffer);
    const dataUrl = `data:${contentType};base64,${base64}`;

    log("Retornando dataUrl, tamanho base64:", base64.length);

    return new Response(
      JSON.stringify({
        success: true,
        dataUrl,
        contentType,
        mediaType,
        bytes: arrayBuffer.byteLength,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    errLog("Erro inesperado:", err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown error",
        stack: err instanceof Error ? err.stack : undefined,
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
