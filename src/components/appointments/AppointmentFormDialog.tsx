import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarIcon, Clock, MapPin, User, Mail, Phone, Video } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Appointment, useAppointments } from '@/hooks/useAppointments';
import { supabase } from '@/integrations/supabase/client';
import { LeadSearchCombobox } from './LeadSearchCombobox';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';

interface Lead {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
}

interface AppointmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment?: Appointment | null;
  defaultDate?: Date;
}

interface FormData {
  title: string;
  description: string;
  date: Date;
  startTime: string;
  endTime: string;
  location: string;
  attendee_name: string;
  attendee_email: string;
  attendee_phone: string;
  lead_id: string;
}

const timeSlots = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const minute = i % 2 === 0 ? '00' : '30';
  return `${hour.toString().padStart(2, '0')}:${minute}`;
});

export function AppointmentFormDialog({
  open,
  onOpenChange,
  appointment,
  defaultDate,
}: AppointmentFormDialogProps) {
  const { currentAccountId } = useCurrentAccount();
  const { createAppointment, updateAppointment } = useAppointments();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);

  const isEditing = !!appointment;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    defaultValues: {
      title: '',
      description: '',
      date: defaultDate || new Date(),
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      attendee_name: '',
      attendee_email: '',
      attendee_phone: '',
      lead_id: '',
    },
  });

  const selectedDate = watch('date');
  const selectedLeadId = watch('lead_id');

  useEffect(() => {
    if (open && currentAccountId) {
      loadLeads();
    }
  }, [open, currentAccountId]);

  useEffect(() => {
    if (appointment) {
      const startDate = new Date(appointment.start_time);
      const endDate = new Date(appointment.end_time);

      reset({
        title: appointment.title,
        description: appointment.description || '',
        date: startDate,
        startTime: format(startDate, 'HH:mm'),
        endTime: format(endDate, 'HH:mm'),
        location: appointment.location || '',
        attendee_name: appointment.attendee_name || '',
        attendee_email: appointment.attendee_email || '',
        attendee_phone: appointment.attendee_phone || '',
        lead_id: appointment.lead_id || '',
      });
    } else {
      reset({
        title: '',
        description: '',
        date: defaultDate || new Date(),
        startTime: '09:00',
        endTime: '10:00',
        location: '',
        attendee_name: '',
        attendee_email: '',
        attendee_phone: '',
        lead_id: '',
      });
    }
  }, [appointment, defaultDate, reset, open]);

  useEffect(() => {
    if (selectedLeadId && leads.length > 0) {
      const lead = leads.find((l) => l.id === selectedLeadId);
      if (lead) {
        setValue('attendee_name', lead.nome);
        setValue('attendee_email', lead.email || '');
        setValue('attendee_phone', lead.telefone);
      }
    }
  }, [selectedLeadId, leads, setValue]);

  const loadLeads = async () => {
    if (!currentAccountId) return;

    setIsLoadingLeads(true);
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('id, nome, telefone, email')
        .eq('account_id', currentAccountId)
        .order('nome');

      if (error) throw error;
      setLeads(data || []);
    } catch (error) {
      console.error('Error loading leads:', error);
    } finally {
      setIsLoadingLeads(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    const startDateTime = new Date(data.date);
    const [startHour, startMinute] = data.startTime.split(':').map(Number);
    startDateTime.setHours(startHour, startMinute, 0, 0);

    const endDateTime = new Date(data.date);
    const [endHour, endMinute] = data.endTime.split(':').map(Number);
    endDateTime.setHours(endHour, endMinute, 0, 0);

    const appointmentData = {
      title: data.title,
      description: data.description || undefined,
      start_time: startDateTime.toISOString(),
      end_time: endDateTime.toISOString(),
      location: data.location || undefined,
      attendee_name: data.attendee_name || undefined,
      attendee_email: data.attendee_email || undefined,
      attendee_phone: data.attendee_phone || undefined,
      lead_id: data.lead_id || undefined,
    };

    if (isEditing && appointment) {
      await updateAppointment.mutateAsync({
        id: appointment.id,
        ...appointmentData,
      });
    } else {
      await createAppointment.mutateAsync(appointmentData);
    }

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Editar Agendamento' : 'Novo Agendamento'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Título *</Label>
            <Input
              id="title"
              {...register('title', { required: 'Título é obrigatório' })}
              placeholder="Ex: Reunião com cliente"
            />
            {errors.title && (
              <p className="text-sm text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Data *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !selectedDate && 'text-muted-foreground'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {selectedDate ? (
                    format(selectedDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
                  ) : (
                    <span>Selecione uma data</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 z-[100]" align="start">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(date) => date && setValue('date', date)}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="startTime">Hora Início *</Label>
              <Select
                value={watch('startTime')}
                onValueChange={(value) => setValue('startTime', value)}
              >
                <SelectTrigger>
                  <Clock className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Início" />
                </SelectTrigger>
                <SelectContent className="z-[100] max-h-[200px]">
                  {timeSlots.map((time) => (
                    <SelectItem key={time} value={time}>
                      {time}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="endTime">Hora Fim *</Label>
              <Select
                value={watch('endTime')}
                onValueChange={(value) => setValue('endTime', value)}
              >
                <SelectTrigger>
                  <Clock className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Fim" />
                </SelectTrigger>
                <SelectContent className="z-[100] max-h-[200px]">
                  {timeSlots.map((time) => (
                    <SelectItem key={time} value={time}>
                      {time}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Descrição</Label>
            <Textarea
              id="description"
              {...register('description')}
              placeholder="Detalhes do agendamento..."
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">Local</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="location"
                  {...register('location')}
                  placeholder="Endereço ou link da reunião"
                  className="pl-10"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                title="Criar link do Google Meet"
                onClick={() => {
                  // Generate Google Meet link
                  const meetCode = Math.random().toString(36).substring(2, 5) + '-' +
                    Math.random().toString(36).substring(2, 6) + '-' +
                    Math.random().toString(36).substring(2, 5);
                  const meetLink = `https://meet.google.com/${meetCode}`;
                  setValue('location', meetLink);
                }}
              >
                <Video className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="border-t pt-4">
            <h4 className="font-medium mb-3">Participante</h4>

            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Vincular a Lead</Label>
                <LeadSearchCombobox
                  leads={leads}
                  value={watch('lead_id') || ''}
                  onValueChange={(value) => setValue('lead_id', value)}
                  isLoading={isLoadingLeads}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="attendee_name">Nome</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="attendee_name"
                    {...register('attendee_name')}
                    placeholder="Nome do participante"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="attendee_email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="attendee_email"
                    type="email"
                    {...register('attendee_email')}
                    placeholder="email@exemplo.com"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="attendee_phone">Telefone</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="attendee_phone"
                    {...register('attendee_phone')}
                    placeholder="(00) 00000-0000"
                    className="pl-10"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  💬 Preencha para receber lembretes por WhatsApp (24h e 2h antes)
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar' : 'Criar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
