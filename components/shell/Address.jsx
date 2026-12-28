"use client";
import { createContext, useContext } from "react";

/** True inside the admin on its own address (admin.zulhacogroup.com), where paths leave /admin out. */
const AdminAddress = createContext(false);
export const useAdminAddress = () => useContext(AdminAddress);
export const AddressProvider = ({ admin, children }) => (
  <AdminAddress.Provider value={admin}>{children}</AdminAddress.Provider>
);
