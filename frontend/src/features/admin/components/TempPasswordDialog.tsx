// Shows a temporary password once, with a copy button. The admin passes it on; it is never shown again.
import {
  Body1, Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Input, makeStyles, tokens,
} from '@fluentui/react-components'
import { Checkmark20Regular, Copy20Regular } from '@fluentui/react-icons'
import { useState } from 'react'

const useStyles = makeStyles({ content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } })

type Props = { open: boolean; title: string; who: string; password: string; onClose: () => void }

export function TempPasswordDialog({ open, title, who, password, onClose }: Props) {
  const s = useStyles()
  const [copied, setCopied] = useState(false)
  const copy = async () => { await navigator.clipboard.writeText(password); setCopied(true) }
  return (
    <Dialog open={open} modalType="alert" onOpenChange={(_, d) => { if (!d.open) { setCopied(false); onClose() } }}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent className={s.content}>
            <Body1>Give this temporary password to {who}. They'll choose their own when they sign in. It won't be shown again.</Body1>
            <Input readOnly value={password} aria-label="Temporary password"
              contentAfter={<Button appearance="transparent" size="small" icon={copied ? <Checkmark20Regular /> : <Copy20Regular />}
                aria-label={copied ? 'Copied' : 'Copy password'} onClick={copy} />} />
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={() => { setCopied(false); onClose() }}>Done</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
