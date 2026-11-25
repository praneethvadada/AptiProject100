import type { ComponentType } from 'react';
import type { IconName } from '../components/ui';
import { adminModule } from '../modules/admin';
import { contentModule } from '../modules/content';
import { coordinatorModule } from '../modules/coordinator';
import { trainerModule } from '../modules/trainer';

/**
 * The staff console is a set of modules, one per area of work. A module owns a folder under `src/modules/<id>/`,
 * exports its definition from `index.ts*`, and is listed here. Adding a screen to a module never touches another module.
 */
export type MenuItem = { to: string; label: string; icon: IconName; end?: boolean; soon?: boolean };
export type ConsoleModule = {
  id: string;
  title: string;                         // shown next to the logo, e.g. "Admin console"
  roles: string[];                       // which roles land in this module
  menu: (role: string) => MenuItem[];    // the menu for that role
  Routes: ComponentType;                 // the module's own <Routes>, relative to /app
};

export const MODULES: ConsoleModule[] = [adminModule, contentModule, coordinatorModule, trainerModule];
export const moduleFor = (role: string) => MODULES.find((m) => m.roles.includes(role));
