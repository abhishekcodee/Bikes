import { createContext, useContext } from 'react'

/** Where the hosting screens live: riders' dashboard by default, the admin console for the platform's own fleet. */
export const HostBaseContext = createContext('/dashboard/host')
export const useHostBase = () => useContext(HostBaseContext)
