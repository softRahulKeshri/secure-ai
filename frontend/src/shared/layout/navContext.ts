import { createContext, useContext } from 'react'

// Lets a page's header open the side navigation on narrow screens, where it is hidden
export type NavControl = { narrow: boolean; openNav: () => void; closeNav: () => void }
export const NavContext = createContext<NavControl>({ narrow: false, openNav: () => {}, closeNav: () => {} })
export const useNav = () => useContext(NavContext)

export const TOASTER_ID = 'app-toaster'
