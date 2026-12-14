import { Body1, makeStyles, Subtitle1, tokens } from '@fluentui/react-components'
import { PageHeader } from '../../shared/layout/PageHeader'

const useStyles = makeStyles({ body: { padding: tokens.spacingHorizontalXXL } })

export default function OverviewPage() {
  const s = useStyles()
  return (
    <>
      <PageHeader title={<Subtitle1 as="h1">Overview</Subtitle1>} />
      <Body1 block className={s.body}>Admin screens are built in F5.</Body1>
    </>
  )
}
