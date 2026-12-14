import { Button, Input, type InputProps } from '@fluentui/react-components'
import { Eye20Regular, EyeOff20Regular } from '@fluentui/react-icons'
import { useState } from 'react'

// A password box with a show/hide button, so people can check what they typed
export function PasswordInput(props: Omit<InputProps, 'type' | 'contentAfter'>) {
  const [shown, setShown] = useState(false)
  return (
    <Input
      {...props}
      type={shown ? 'text' : 'password'}
      contentAfter={
        <Button appearance="transparent" size="small" icon={shown ? <EyeOff20Regular /> : <Eye20Regular />}
          aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} />
      }
    />
  )
}
