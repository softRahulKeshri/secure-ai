import { makeStyles, tokens } from '@fluentui/react-components'

// Layout shared by the admin pages
export const useAdminStyles = makeStyles({
  figures: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacingHorizontalL },
  twoCols: {
    display: 'grid', gridTemplateColumns: '2fr 1fr', gap: tokens.spacingHorizontalL,
    '@media (max-width: 1099px)': { gridTemplateColumns: '1fr' },
  },
  card: { gap: tokens.spacingVerticalM, minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  tableWrap: { overflowX: 'auto' },
  // Columns as wide as their content; on narrow screens the table scrolls sideways inside its card
  table: { tableLayout: 'auto', minWidth: '640px' },
  smallTable: { tableLayout: 'auto' }, // for tables in narrow cards
  num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  empty: { padding: `${tokens.spacingVerticalXXL} 0`, textAlign: 'center', color: tokens.colorNeutralForeground3 },
})
