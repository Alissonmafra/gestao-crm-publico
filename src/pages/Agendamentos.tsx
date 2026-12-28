import { useState } from 'react';
import { format, startOfDay, endOfDay, addDays, isAfter, isBefore, isToday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Plus, CalendarDays, List, Loader2 } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAppointments, Appointment } from '@/hooks/useAppointments';
import { AppointmentFormDialog } from '@/components/appointments/AppointmentFormDialog';
import { AppointmentCard } from '@/components/appointments/AppointmentCard';
import { GoogleCalendarConnect } from '@/components/appointments/GoogleCalendarConnect';
import { AppointmentsCalendarView } from '@/components/appointments/AppointmentsCalendarView';

export default function Agendamentos() {
  const { appointments, isLoading, deleteAppointment } = useAppointments();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [searchTerm, setSearchTerm] = useState('');

  const handleEdit = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    await deleteAppointment.mutateAsync(id);
  };

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    setSelectedAppointment(null);
    setIsFormOpen(true);
  };

  const handleAppointmentClick = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
    setIsFormOpen(true);
  };

  const handleNewAppointment = () => {
    setSelectedAppointment(null);
    setSelectedDate(undefined);
    setIsFormOpen(true);
  };

  // Filter appointments by search term
  const filteredAppointments = appointments.filter((apt) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      apt.title?.toLowerCase().includes(term) ||
      apt.attendee_name?.toLowerCase().includes(term) ||
      apt.attendee_email?.toLowerCase().includes(term) ||
      apt.attendee_phone?.includes(term) ||
      apt.description?.toLowerCase().includes(term)
    );
  });

  // Group appointments
  const today = new Date();
  const todayAppointments = filteredAppointments.filter((apt) => {
    const aptDate = new Date(apt.start_time);
    return isToday(aptDate);
  });

  const upcomingAppointments = filteredAppointments.filter((apt) => {
    const aptDate = new Date(apt.start_time);
    return isAfter(aptDate, endOfDay(today));
  });

  const pastAppointments = filteredAppointments.filter((apt) => {
    const aptDate = new Date(apt.start_time);
    return isBefore(aptDate, startOfDay(today));
  }).reverse();

  return (
    <MainLayout searchTerm={searchTerm} onSearchChange={setSearchTerm} totalLeads={appointments.length}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Agendamentos</h1>
            <p className="text-muted-foreground">
              Gerencie suas reuniões e compromissos
            </p>
          </div>
          <Button onClick={handleNewAppointment}>
            <Plus className="mr-2 h-4 w-4" />
            Novo Agendamento
          </Button>
        </div>

        {/* Google Calendar Connection */}
        <GoogleCalendarConnect />

        {/* View Toggle */}
        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === 'list' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('list')}
          >
            <List className="mr-2 h-4 w-4" />
            Lista
          </Button>
          <Button
            variant={viewMode === 'calendar' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('calendar')}
          >
            <CalendarDays className="mr-2 h-4 w-4" />
            Calendário
          </Button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : viewMode === 'calendar' ? (
          <AppointmentsCalendarView
            appointments={filteredAppointments}
            onDateClick={handleDateClick}
            onAppointmentClick={handleAppointmentClick}
          />
        ) : (
          <Tabs defaultValue="today" className="space-y-4">
            <TabsList>
              <TabsTrigger value="today">
                Hoje ({todayAppointments.length})
              </TabsTrigger>
              <TabsTrigger value="upcoming">
                Próximos ({upcomingAppointments.length})
              </TabsTrigger>
              <TabsTrigger value="past">
                Passados ({pastAppointments.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="today" className="space-y-3">
              {todayAppointments.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <CalendarDays className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-medium mb-1">Nenhum agendamento para hoje</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Crie um novo agendamento para começar
                    </p>
                    <Button onClick={handleNewAppointment} variant="outline">
                      <Plus className="mr-2 h-4 w-4" />
                      Novo Agendamento
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                todayAppointments.map((apt) => (
                  <AppointmentCard
                    key={apt.id}
                    appointment={apt}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    isDeleting={deleteAppointment.isPending}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent value="upcoming" className="space-y-3">
              {upcomingAppointments.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <CalendarDays className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-medium mb-1">Nenhum agendamento futuro</h3>
                    <p className="text-sm text-muted-foreground">
                      Seus próximos compromissos aparecerão aqui
                    </p>
                  </CardContent>
                </Card>
              ) : (
                upcomingAppointments.map((apt) => (
                  <AppointmentCard
                    key={apt.id}
                    appointment={apt}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    isDeleting={deleteAppointment.isPending}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent value="past" className="space-y-3">
              {pastAppointments.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <CalendarDays className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-medium mb-1">Nenhum agendamento passado</h3>
                    <p className="text-sm text-muted-foreground">
                      Seu histórico aparecerá aqui
                    </p>
                  </CardContent>
                </Card>
              ) : (
                pastAppointments.map((apt) => (
                  <AppointmentCard
                    key={apt.id}
                    appointment={apt}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    isDeleting={deleteAppointment.isPending}
                  />
                ))
              )}
            </TabsContent>
          </Tabs>
        )}

        {/* Form Dialog */}
        <AppointmentFormDialog
          open={isFormOpen}
          onOpenChange={setIsFormOpen}
          appointment={selectedAppointment}
          defaultDate={selectedDate}
        />
      </div>
    </MainLayout>
  );
}
