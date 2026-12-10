import {createContext, useContext} from 'react';
// App-wide actions and state shared with deeply nested components.
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
