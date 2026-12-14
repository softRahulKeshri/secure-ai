// One headline number in a card: a label (with an (i) explanation if needed), the number, a note
import { Caption1, Card, InfoLabel, makeStyles, tokens } from '@fluentui/react-components'
import { CountUp } from '../../../shared/motion/CountUp'

const useStyles = makeStyles({
  card: { gap: tokens.spacingVerticalXS, height: '100%', boxSizing: 'border-box' },
  label: { color: tokens.colorNeutralForeground3 },
  number: { fontSize: tokens.fontSizeHero800, lineHeight: tokens.lineHeightHero800, fontWeight: tokens.fontWeightSemibold },
})

type Props = { label: string; value: number; format: (n: number) => string; note?: string; info?: string }

export function Figure({ label, value, format, note, info }: Props) {
  const s = useStyles()
  return (
    <Card className={s.card}>
      <Caption1 className={s.label}>{info ? <InfoLabel info={info} size="small">{label}</InfoLabel> : label}</Caption1>
      <span className={s.number}><CountUp to={value} format={format} /></span>
      {note && <Caption1>{note}</Caption1>}
    </Card>
  )
}

