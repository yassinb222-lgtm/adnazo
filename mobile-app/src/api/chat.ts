import { mobileGet, mobilePost, apiGet, apiPost, apiClient } from './client';

export interface Conversation {
  id: number;
  type: string;
  title?: string;
  otherUser: { id: number; name: string; email?: string };
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
  createdAt?: string;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  senderName?: string;
  receiverId?: number;
  content: string;
  messageType: string;
  deliveryStatus: string;
  isRead: boolean;
  readCount?: number;
  isReadByMe?: boolean;
  editedAt?: string;
  createdAt: string;
  attachments?: Array<{
    id?: number;
    attachment_type: string;
    file_url: string;
    file_name: string;
    mime_type?: string;
  }>;
}

export async function getConversations(page = 1, limit = 50): Promise<{
  conversations: Conversation[];
  unreadTotal: number;
  pagination?: { page: number; limit: number; count: number; hasMore: boolean };
}> {
  return apiGet('/api/chat/conversations', { params: { page, limit } });
}

export async function getConversation(id: number): Promise<{ conversation: Conversation }> {
  return apiGet(`/api/chat/conversations/${id}`);
}

export async function getConversationMessages(id: number, page = 1, limit = 50): Promise<{
  conversationId: number;
  messages: ChatMessage[];
  pagination?: { page: number; limit: number; count: number; hasMore: boolean };
}> {
  return apiGet(`/api/chat/conversations/${id}/messages`, { params: { page, limit } });
}

/** @deprecated Use getConversation + getConversationMessages */
export async function getConversationWithMessages(id: number, limit = 50, offset = 0): Promise<{
  conversation: Conversation;
  messages: ChatMessage[];
}> {
  return apiGet(`/api/chat/conversations/${id}`, { params: { limit, offset, includeMessages: 'true' } });
}

export async function createConversation(participantId: number, options?: {
  title?: string;
  adId?: number;
}): Promise<Conversation> {
  return apiPost('/api/chat/conversations', {
    participant_id: participantId,
    title: options?.title,
    ad_id: options?.adId
  });
}

export async function sendMessage(data: {
  conversationId?: number;
  receiverId?: number;
  content: string;
  messageType?: string;
}): Promise<ChatMessage> {
  return apiPost('/api/chat/messages', {
    conversation_id: data.conversationId,
    receiver_id: data.receiverId,
    content: data.content,
    message_type: data.messageType || 'text'
  });
}

export async function markMessageRead(messageId: number): Promise<{ messageId: number; read: boolean }> {
  const response = await apiClient.put(`/api/chat/messages/${messageId}/read`);
  return response.data;
}

export async function deleteMessage(messageId: number): Promise<{ id: number; deleted: boolean }> {
  const response = await apiClient.delete(`/api/chat/messages/${messageId}`);
  return response.data;
}

export async function getUnreadCount(): Promise<{ unreadCount: number }> {
  return apiGet('/api/chat/unread');
}

export async function reportAbuse(data: {
  reportedUserId?: number;
  messageId?: number;
  conversationId?: number;
  reason: string;
}): Promise<{ id: number; status: string }> {
  return apiPost('/api/chat/report', data);
}

export async function searchChat(params: {
  keyword?: string;
  conversation?: number;
  participant?: number;
  page?: number;
  limit?: number;
}): Promise<{
  messages: ChatMessage[];
  conversations: Conversation[];
  participants: Array<{ id: number; name: string; email?: string }>;
}> {
  return apiGet('/api/chat/search', { params });
}

export async function blockUser(userId: number, reason?: string): Promise<{ blocked: boolean }> {
  return apiPost('/api/chat/block', { user_id: userId, reason });
}

export async function unblockUser(userId: number): Promise<{ blocked: boolean }> {
  const response = await apiClient.delete(`/api/chat/block/${userId}`);
  return response.data;
}
