import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

// Super admins can change anything. Admins get view access plus Excel import/export.
// Managers and employees are view-only apart from the leave workflow.
export function useCanEdit() {
  return useContext(AuthContext)?.role === 'super_admin';
}

export function useCanImport() {
  const role = useContext(AuthContext)?.role;
  return role === 'super_admin' || role === 'admin';
}

export function useUser() {
  return useContext(AuthContext);
}

export const VIEW_ONLY_TITLE = 'View-only access';
