import { createContext, useContext } from 'react';

// Route-level introductions wait for the initial setup check and any welcome it opens.
// Outside FirstRun (including embedded routes) the page owns its own introductions.
export const FirstRunContext = createContext(false);
export const useWelcoming = () => useContext(FirstRunContext);
