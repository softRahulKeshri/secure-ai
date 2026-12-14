// The frame of every admin page: header with title (and the period picker), then the scrolling content
import { Button, makeStyles, MessageBar, MessageBarActions, MessageBarBody, Spinner, Subtitle1, tokens } from '@fluentui/react-components'
import type { ReactNode } from 'react'
import { errorText } from '../../../shared/errors'
import { PageHeader } from '../../../shared/layout/PageHeader'

const useStyles = makeStyles({
  body: {
    flex: 1, minHeight: 0, overflowY: 'auto', backgroundColor: tokens.colorNeutralBackground2,
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXXL}`,
    '@media (max-width: 599px)': { padding: tokens.spacingHorizontalM },
  },
  inner: { maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  center: { padding: '15vh 0', display: 'flex', justifyContent: 'center' },
})

type Props = {
  title: string
  actions?: ReactNode
  loading?: boolean // first load: a spinner instead of the content
  error?: unknown
  onRetry?: () => void
  children?: ReactNode
}

export function AdminPage({ title, actions, loading, error, onRetry, children }: Props) {
  const s = useStyles()
  let content = children
  if (error) {
    content = (
      <MessageBar intent="error">
        <MessageBarBody>{errorText(error)}</MessageBarBody>
        {onRetry && <MessageBarActions><Button size="small" onClick={onRetry}>Try again</Button></MessageBarActions>}
      </MessageBar>
    )
  } else if (loading) {
    content = <div className={s.center}><Spinner label="Loading…" /></div>
  }
  return (
    <>
      <PageHeader title={<Subtitle1 as="h1">{title}</Subtitle1>} actions={actions} />
      <div className={s.body}><div className={s.inner}>{content}</div></div>
    </>
  )
}
