import { api } from './client'
import type { ChatReply, Conversation, ConversationDetail, ConversationPage, ModelChoice } from './types'

export const chatApi = {
  // One question through the whole gateway. Leave conversationId null to start a new chat.
  send: (message: string, conversationId: number | null, model: ModelChoice, signal?: AbortSignal) =>
    api<ChatReply>('/chat', {
      body: { message, conversation_id: conversationId, model_preference: model },
      signal,
    }),

  list: (offset: number, limit: number) => api<ConversationPage>(`/conversations?offset=${offset}&limit=${limit}`),
  get: (id: number) => api<ConversationDetail>(`/conversations/${id}`),
  rename: (id: number, title: string) => api<Conversation>(`/conversations/${id}`, { method: 'PATCH', body: { title } }),
  remove: (id: number) => api<void>(`/conversations/${id}`, { method: 'DELETE' }),
}
