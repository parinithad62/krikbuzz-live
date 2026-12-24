import { Role } from '@prisma/client';

// What we put inside the JWT and attach to request.user.
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}
