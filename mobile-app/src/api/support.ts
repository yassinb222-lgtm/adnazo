import { apiGet, apiPost } from './client';
import { listOf } from './list';

export type SupportTicket = {
  id: number;
  subject?: string;
  title?: string;
  message?: string;
  status?: string;
  created_at?: string;
  replies?: SupportReply[];
};

export type SupportReply = {
  id?: number;
  message?: string;
  body?: string;
  created_at?: string;
};

export async function createTicket(subject: string, message: string) {
  return apiPost<SupportTicket>('/api/support/tickets', { subject, message, title: subject });
}

export async function listTickets(): Promise<SupportTicket[]> {
  const data = await apiGet<unknown>('/api/support/tickets');
  return listOf<SupportTicket>(data);
}

export async function replyToTicket(id: number, message: string) {
  return apiPost<SupportReply>(`/api/support/tickets/${id}/reply`, { message });
}
