// All chat data from the server goes through these hooks (TanStack Query).
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { chatApi } from '../../api/chat'
import type { ChatReply, ConversationDetail, Message } from '../../api/types'

const PAGE = 30
export const chatKeys = {
  list: ['conversations'] as const,
  one: (id: number) => ['conversation', id] as const,
}

// The sidebar list, newest first, 30 at a time ("Show more" loads the next 30)
export function useConversationList() {
  return useInfiniteQuery({
    queryKey: chatKeys.list,
    queryFn: ({ pageParam }) => chatApi.list(pageParam, PAGE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * PAGE : undefined),
  })
}

export function useConversation(id: number | null) {
  return useQuery({
    queryKey: chatKeys.one(id ?? 0),
    queryFn: () => chatApi.get(id ?? 0),
    enabled: id !== null,
  })
}

// Puts a fresh reply into the cached chat, so the thread shows it without asking the server again
export function addReplyToCache(queryClient: QueryClient, reply: ChatReply, typed: string) {
  const message: Message = {
    id: reply.message_id,
    created_at: new Date().toISOString(),
    status: reply.status,
    question: reply.question,
    answer: reply.answer ?? null,
    user_message: reply.user_message ?? null,
    model: reply.model ?? null,
  }
  const key = chatKeys.one(reply.conversation_id)
  const cached = queryClient.getQueryData<ConversationDetail>(key)
  if (cached) {
    queryClient.setQueryData<ConversationDetail>(key, { ...cached, messages: [...cached.messages, message] })
  } else {
    // A brand-new chat: show it straight away, then load the real record (title, times) behind it
    const now = message.created_at
    queryClient.setQueryData<ConversationDetail>(key, {
      conversation: { id: reply.conversation_id, title: reply.question.slice(0, 60) || typed.slice(0, 60), created_at: now, updated_at: now },
      messages: [message],
    })
    void queryClient.invalidateQueries({ queryKey: key })
  }
  void queryClient.invalidateQueries({ queryKey: chatKeys.list }) // new title, or moved to the top
}

export function useRenameChat() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, title }: { id: number; title: string }) => chatApi.rename(id, title),
    onSuccess: (conversation) => {
      queryClient.setQueryData<ConversationDetail>(chatKeys.one(conversation.id),
        (old) => (old ? { ...old, conversation } : old))
      void queryClient.invalidateQueries({ queryKey: chatKeys.list })
    },
  })
}

export function useDeleteChat() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => chatApi.remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: chatKeys.one(id) })
      void queryClient.invalidateQueries({ queryKey: chatKeys.list })
    },
  })
}
