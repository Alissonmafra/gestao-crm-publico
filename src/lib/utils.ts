import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getFollowUpStatus(date: string | null): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!date) return 'none';

  const followUp = new Date(date);
  if (followUp < new Date()) return 'overdue';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const followUpDay = new Date(followUp);
  followUpDay.setHours(0, 0, 0, 0);

  if (followUpDay.getTime() === today.getTime()) return 'today';
  return 'upcoming';
}

// Verdadeiro só quando um horário específico foi definido (não meia-noite),
// pra diferenciar follow-ups antigos (só data) dos novos (data + hora).
export function followUpHasSpecificTime(date: string): boolean {
  const d = new Date(date);
  return d.getHours() !== 0 || d.getMinutes() !== 0;
}

export function getFollowUpDaysOverdue(date: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const followUp = new Date(date);
  followUp.setHours(0, 0, 0, 0);
  
  const diffTime = today.getTime() - followUp.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays;
}
