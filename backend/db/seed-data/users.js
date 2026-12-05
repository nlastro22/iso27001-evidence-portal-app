import { ROLE_ADMIN, ROLE_EMPLOYEE } from "./roles.js";

export const users = [
  {
    name: "Marko Horvat",
    email: "marko.horvat@portal.local",
    password: process.env.SEED_PASSWORD_MARKO,
    roleId: ROLE_ADMIN,
  },
  {
    name: "Ana Kovač",
    email: "ana.kovac@portal.local",
    password: process.env.SEED_PASSWORD_ANA,
    roleId: ROLE_EMPLOYEE,
  },
  {
    name: "Ivan Babić",
    email: "ivan.babic@portal.local",
    password: process.env.SEED_PASSWORD_IVAN,
    roleId: ROLE_EMPLOYEE,
  },
];
