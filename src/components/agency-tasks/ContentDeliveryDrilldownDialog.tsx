import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useContentDeliveryWeeklyBreakdown } from '@/hooks/useContentDeliveryBacklog';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Props {
  accountId: string | null;
  clientName: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function ContentDeliveryDrilldownDialog({ accountId, clientName, open, onOpenChange }: Props) {
  const { data: weeks = [], isLoading } = useContentDeliveryWeeklyBreakdown(open ? accountId : null);

  const semanasSemCriativo = weeks.filter((w) => w.entregueCriativos < w.metaCriativos).length;
  const semanasSemVideo = weeks.filter((w) => w.entregueVideos < w.metaVideos).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Atraso acumulado — {clientName}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">
          Semana a semana, nas últimas {weeks.length} semanas fechadas. Em vermelho: semana que não bateu a meta.
        </p>
        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4">Carregando...</p>
        ) : weeks.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">Sem semanas fechadas nessa janela (cliente sem histórico ainda).</p>
        ) : (
          <>
            <div className="text-xs text-muted-foreground mb-1">
              {semanasSemCriativo} de {weeks.length} semanas sem bater a meta de criativos · {semanasSemVideo} de {weeks.length} sem bater a de vídeos.
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground border-b sticky top-0 bg-background">
                    <th className="py-1.5 pr-2 font-medium">Semana</th>
                    <th className="py-1.5 pr-2 font-medium text-right">Criativos</th>
                    <th className="py-1.5 pr-2 font-medium text-right">Vídeos</th>
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => {
                    const faltouCriativo = w.entregueCriativos < w.metaCriativos;
                    const faltouVideo = w.entregueVideos < w.metaVideos;
                    return (
                      <tr key={w.semana} className="border-b last:border-0">
                        <td className="py-1 pr-2">
                          {format(parseISO(w.semana), "dd/MM", { locale: ptBR })}
                        </td>
                        <td className={`py-1 pr-2 text-right ${faltouCriativo ? 'text-red-600 font-medium' : ''}`}>
                          {w.entregueCriativos}/{w.metaCriativos}
                        </td>
                        <td className={`py-1 pr-2 text-right ${faltouVideo ? 'text-red-600 font-medium' : ''}`}>
                          {w.entregueVideos}/{w.metaVideos}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
