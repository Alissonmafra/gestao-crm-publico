import { useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

export default function WaRedirect() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (!slug) return;
    const qs = searchParams.toString();
    const target = `${SUPABASE_URL}/functions/v1/wa-redirect/${slug}${qs ? `?${qs}` : ""}`;
    window.location.replace(target);
  }, [slug, searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
      <div className="text-center space-y-2">
        <p className="text-lg font-medium">Abrindo WhatsApp…</p>
        <p className="text-sm text-muted-foreground">Você será redirecionado em instantes.</p>
      </div>
    </div>
  );
}
