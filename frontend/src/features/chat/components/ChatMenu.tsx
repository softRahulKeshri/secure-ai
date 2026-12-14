// "..." on a chat: rename it, or delete it after a confirmation
import {
  Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, Menu, MenuItem,
  MenuList, MenuPopover, MenuTrigger, Toast, ToastTitle, useToastController,
} from '@fluentui/react-components'
import { Delete20Regular, MoreHorizontal20Regular, Rename20Regular } from '@fluentui/react-icons'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Conversation } from '../../../api/types'
import { errorText } from '../../../shared/errors'
import { TOASTER_ID } from '../../../shared/layout/navContext'
import { plainText } from '../../../shared/hiddenData'
import { useDeleteChat, useRenameChat } from '../queries'

export function ChatMenu({ chat }: { chat: Conversation }) {
  const navigate = useNavigate()
  const { dispatchToast } = useToastController(TOASTER_ID)
  const rename = useRenameChat()
  const remove = useDeleteChat()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const [title, setTitle] = useState(plainText(chat.title))

  const close = () => { setDialog(null); rename.reset(); remove.reset() }

  function saveName(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    rename.mutate({ id: chat.id, title: title.trim() }, { onSuccess: close })
  }

  function confirmDelete() {
    remove.mutate(chat.id, {
      onSuccess: () => {
        close()
        navigate('/chat', { replace: true })
        dispatchToast(<Toast><ToastTitle>Chat deleted</ToastTitle></Toast>, { intent: 'success' })
      },
    })
  }

  return (
    <>
      <Menu>
        <MenuTrigger disableButtonEnhancement>
          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label="Chat options" />
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItem icon={<Rename20Regular />} onClick={() => { setTitle(plainText(chat.title)); setDialog('rename') }}>Rename</MenuItem>
            <MenuItem icon={<Delete20Regular />} onClick={() => setDialog('delete')}>Delete</MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>

      <Dialog open={dialog === 'rename'} onOpenChange={(_, d) => { if (!d.open) close() }}>
        <DialogSurface>
          <form onSubmit={saveName}>
            <DialogBody>
              <DialogTitle>Rename chat</DialogTitle>
              <DialogContent>
                <Field label="Name" validationMessage={rename.isError ? errorText(rename.error) : undefined}>
                  <Input value={title} maxLength={120} onChange={(_, d) => setTitle(d.value)} autoFocus />
                </Field>
              </DialogContent>
              <DialogActions>
                <Button appearance="primary" type="submit" disabled={rename.isPending || !title.trim()}>
                  {rename.isPending ? 'Saving…' : 'Save'}
                </Button>
                <Button onClick={close}>Cancel</Button>
              </DialogActions>
            </DialogBody>
          </form>
        </DialogSurface>
      </Dialog>

      <Dialog open={dialog === 'delete'} onOpenChange={(_, d) => { if (!d.open) close() }}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Delete this chat?</DialogTitle>
            <DialogContent>
              "{plainText(chat.title)}" and all its messages will be removed from your chats. This can't be undone.
              {remove.isError && <><br />{errorText(remove.error)}</>}
            </DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={confirmDelete} disabled={remove.isPending}>
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </Button>
              <Button onClick={close}>Cancel</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </>
  )
}
