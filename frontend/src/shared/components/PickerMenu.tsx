// A compact picker: a small button with an icon and the current choice, opening a menu that explains
// each option. Used for the model in the chat box and for the period and filters on the admin pages.
import {
  makeStyles, Menu, MenuButton, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, mergeClasses, shorthands, Tooltip, tokens,
} from '@fluentui/react-components'
import type { FluentIcon } from '@fluentui/react-icons'

export type Choice<T extends string> = {
  value: T
  label: string // in the menu
  short?: string // on the button, when the menu label is too long for it
  description?: string // a second line in the menu
  icon?: FluentIcon
}

type Props<T extends string> = {
  name: string // what is being picked, e.g. "Model": the tooltip and the screen-reader label
  icon: FluentIcon // shown on the button when the current choice has no icon of its own
  value: T
  choices: Choice<T>[]
  onChange: (value: T) => void
  active?: boolean // a filter that is set: the button is drawn in the brand colour
}

const useStyles = makeStyles({
  button: { minWidth: 'auto', fontWeight: tokens.fontWeightRegular, whiteSpace: 'nowrap' },
  active: { color: tokens.colorBrandForeground1, ...shorthands.borderColor(tokens.colorBrandStroke1) },
  list: { maxHeight: '320px', overflowY: 'auto' },
})

export function PickerMenu<T extends string>({ name, icon, value, choices, onChange, active }: Props<T>) {
  const s = useStyles()
  const current = choices.find((c) => c.value === value) ?? choices[0]!
  const Icon = current.icon ?? icon
  const shown = current.short ?? current.label
  return (
    <Menu checkedValues={{ [name]: [value] }} onCheckedValueChange={(_, d) => onChange(d.checkedItems[0] as T)}
      positioning="below-start">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content={name} relationship="description" withArrow>
          <MenuButton size="small" appearance="outline" icon={<Icon />} aria-label={`${name}: ${shown}`}
            className={mergeClasses(s.button, active && s.active)}>
            {shown}
          </MenuButton>
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList className={s.list}>
          {choices.map((c) => {
            const ItemIcon = c.icon
            return (
              <MenuItemRadio key={c.value} name={name} value={c.value} icon={ItemIcon ? <ItemIcon /> : undefined}
                subText={c.description}>
                {c.label}
              </MenuItemRadio>
            )
          })}
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
