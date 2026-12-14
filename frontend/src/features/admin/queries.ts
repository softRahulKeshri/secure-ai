// All admin data from the server goes through these hooks (TanStack Query).
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi, type MessageFilters } from '../../api/admin'
import type { Role } from '../../api/types'

const PAGE = 50

// keepPreviousData: changing the period keeps the old numbers on screen until the new ones arrive
export const useOverview = (days: number) =>
  useQuery({ queryKey: ['admin', 'overview', days], queryFn: () => adminApi.overview(days), placeholderData: keepPreviousData })

export const useUsage = (days: number) =>
  useQuery({ queryKey: ['admin', 'usage', days], queryFn: () => adminApi.usage(days), placeholderData: keepPreviousData })

export const useSavings = (days: number) =>
  useQuery({ queryKey: ['admin', 'savings', days], queryFn: () => adminApi.savings(days), placeholderData: keepPreviousData })

export const useMessageLog = (filters: MessageFilters) =>
  useInfiniteQuery({
    queryKey: ['admin', 'messages', filters],
    queryFn: ({ pageParam }) => adminApi.messages(filters, pageParam, PAGE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * PAGE : undefined),
    placeholderData: keepPreviousData,
  })

export const useUsers = () => useQuery({ queryKey: ['admin', 'users'], queryFn: adminApi.users })

function useUserMutation<T, R>(fn: (v: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })
}

export const useCreateUser = () =>
  useUserMutation((body: { email: string; full_name: string; role: Role }) => adminApi.createUser(body))
export const useUpdateUser = () =>
  useUserMutation(({ id, ...body }: { id: number; role?: Role; is_active?: boolean }) => adminApi.updateUser(id, body))
export const useResetPassword = () => useUserMutation((id: number) => adminApi.resetPassword(id))
