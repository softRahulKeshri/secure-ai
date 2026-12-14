// The list of chats in the side navigation, grouped by when they were last used
import { Button, makeStyles, NavDrawerBody, NavItem, NavSectionHeader, Skeleton, SkeletonItem, tokens } from '@fluentui/react-components'
import { Add20Regular, Chat20Regular } from '@fluentui/react-icons'
import { Fragment, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Conversation } from '../../../api/types'
import { useNav } from '../../../shared/layout/navContext'
import { plainText } from '../../../shared/hiddenData'
import { useConversationList } from '../queries'

const useStyles = makeStyles({
  newChat: { margin: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalM}` },
  more: { margin: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalS}` },
  note: { padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`, color: tokens.colorNeutralForeground3 },
  skeleton: { display: 'grid', gap: tokens.spacingVerticalS, padding: tokens.spacingHorizontalM },
})

function groupByDay(chats: Conversation[]): [string, Conversation[]][] {
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const day = 86_400_000
  const groups = new Map<string, Conversation[]>()
  for (const chat of chats) {
    const at = new Date(chat.updated_at).getTime()
    const label = at >= startOfToday.getTime() ? 'Today'
      : at >= startOfToday.getTime() - day ? 'Yesterday'
        : at >= startOfToday.getTime() - 7 * day ? 'Previous 7 days'
          : 'Older'
    groups.set(label, [...(groups.get(label) ?? []), chat])
  }
  return [...groups]
}

export function ChatNav() {
  const s = useStyles()
  const navigate = useNavigate()
  const { closeNav } = useNav()
  const list = useConversationList()
  const chats = list.data?.pages.flatMap((page) => page.conversations) ?? []

  const go = (to: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return // let "open in new tab" work
    e.preventDefault()
    navigate(to)
    closeNav()
  }

  return (
    <NavDrawerBody>
      <Button className={s.newChat} icon={<Add20Regular />} onClick={go('/chat')}>New chat</Button>

      {list.isPending && (
        <Skeleton className={s.skeleton} aria-label="Loading your chats">
          <SkeletonItem /><SkeletonItem /><SkeletonItem />
        </Skeleton>
      )}
      {list.isError && <div className={s.note}>Couldn't load your chats. <Button appearance="transparent" size="small" onClick={() => list.refetch()}>Try again</Button></div>}
      {list.isSuccess && chats.length === 0 && <div className={s.note}>Your chats will show here.</div>}

      {groupByDay(chats).map(([label, group]) => (
        <Fragment key={label}>
          <NavSectionHeader>{label}</NavSectionHeader>
          {group.map((chat) => (
            <NavItem key={chat.id} value={String(chat.id)} href={`/chat/${chat.id}`} onClick={go(`/chat/${chat.id}`)}
              icon={<Chat20Regular />} title={plainText(chat.title)}>
              {plainText(chat.title)}
            </NavItem>
          ))}
        </Fragment>
      ))}

      {list.hasNextPage && (
        <Button className={s.more} appearance="subtle" size="small" disabled={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}>
          {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </NavDrawerBody>
  )
}
