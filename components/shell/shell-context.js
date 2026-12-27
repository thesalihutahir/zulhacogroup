"use client";
import { createContext, useContext } from "react";

/** What the admin shell offers to the page headers inside it: the menu, search and notifications. */
export const ShellContext = createContext(null);
export const useShell = () => useContext(ShellContext);
