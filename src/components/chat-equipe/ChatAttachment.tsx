import { useEffect, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { FileText, Download, Loader2 } from 'lucide-react';
import { getChatAttachmentUrl } from '@/hooks/useTeamChat';

interface ChatAttachmentProps {
  path?: string | null;
  name?: string | null;
  mime?: string | null;
  size?: number | null;
  localUrl?: string;
  mine?: boolean;
}

function formatSize(bytes?: number | null) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChatAttachment({ path, name, mime, size, localUrl, mine }: ChatAttachmentProps) {
  const [url, setUrl] = useState<string | null>(localUrl ?? null);
  const [zoom, setZoom] = useState(false);
  const isImage = (mime || '').startsWith('image/');

  useEffect(() => {
    let cancelled = false;
    if (localUrl) {
      setUrl(localUrl);
      return;
    }
    if (!path) return;
    (async () => {
      const signed = await getChatAttachmentUrl(path);
      if (!cancelled) setUrl(signed);
    })();
    return () => {
      cancelled = true;
    };
  }, [path, localUrl]);

  if (isImage) {
    return (
      <>
        <button
          type="button"
          onClick={() => url && setZoom(true)}
          className="block mb-1 rounded overflow-hidden"
        >
          {url ? (
            <img
              src={url}
              alt={name || 'Imagem'}
              className="max-h-64 max-w-[260px] rounded object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex items-center gap-2 text-xs opacity-80 py-6 px-8">
              <Loader2 className="h-4 w-4 animate-spin" /> carregando imagem
            </span>
          )}
        </button>
        <Dialog open={zoom} onOpenChange={setZoom}>
          <DialogContent className="max-w-3xl p-2">
            {url && <img src={url} alt={name || 'Imagem'} className="w-full h-auto rounded" />}
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <a
      href={url || undefined}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-2 mb-1 rounded px-2 py-2 ${
        mine ? 'bg-primary-foreground/10' : 'bg-background/60'
      }`}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <span className="min-w-0">
        <span className="block text-xs font-medium truncate max-w-[180px]">{name || 'Arquivo'}</span>
        {size ? <span className="block text-[10px] opacity-70">{formatSize(size)}</span> : null}
      </span>
      <Download className="h-4 w-4 shrink-0 opacity-70" />
    </a>
  );
}
