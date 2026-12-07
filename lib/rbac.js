import { can as coreCan, visibleDivisions as coreVisible, hasRole, isSuper } from "./core/roles.js";
export { hasRole, isSuper };

// Thin wrappers: the staff object carries its resolved role map (`map`) so custom roles work everywhere.
export const can = (staff, cap, division = null) => coreCan(staff, cap, division, staff?.map);
export const visibleDivisions = (staff, cap = "requests:view") => coreVisible(staff, cap, staff?.map);
