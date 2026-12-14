import { makeStyles, Spinner } from '@fluentui/react-components'

const useStyles = makeStyles({ root: { height: '100vh', display: 'grid', placeItems: 'center' } })

export function FullPageSpinner() {
  return <div className={useStyles().root}><Spinner label="Loading" labelPosition="below" /></div>
}
