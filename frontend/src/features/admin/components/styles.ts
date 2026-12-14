import { makeStyles, tokens } from '@fluentui/react-components'

// Layout shared by the admin pages
export const useAdminStyles = makeStyles({
  figures: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacingHorizontalL },
  // Four figures: one row, then 2 x 2, then a column; never three and an orphan
  figures4: {
    display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: tokens.spacingHorizontalL,
    '@media (max-width: 1099px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
    '@media (max-width: 599px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  twoCols: {
    display: 'grid', gridTemplateColumns: '2fr 1fr', gap: tokens.spacingHorizontalL,
    '@media (max-width: 1099px)': { gridTemplateColumns: '1fr' },
  },
  twoEqual: {
    display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: tokens.spacingHorizontalL,
    '@media (max-width: 1099px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  card: { gap: tokens.spacingVerticalM, minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  tableWrap: { overflowX: 'auto' },
  // Columns as wide as their content; on narrow screens the table scrolls sideways inside its card
  table: { tableLayout: 'auto', minWidth: '640px' },
  smallTable: { tableLayout: 'auto' }, // for tables in narrow cards
  num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  // Emails and times stay on one line: a break after "qa-" or between day and time reads as two values
  nowrap: { whiteSpace: 'nowrap' },
  empty: { padding: `${tokens.spacingVerticalXXL} 0`, textAlign: 'center', color: tokens.colorNeutralForeground3 },
})
