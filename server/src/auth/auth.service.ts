import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth.types';

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL = '7d';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  private get secret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not set');
    return secret;
  }

  // Create the admin account from env vars on startup (if they are set).
  // Signup can never create an admin: the role is only set here.
  async onModuleInit() {
    const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      this.logger.warn('ADMIN_EMAIL / ADMIN_PASSWORD not set, no admin seeded');
      return;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await this.prisma.user.upsert({
      where: { email },
      update: { role: Role.ADMIN, passwordHash },
      create: { email, passwordHash, name: 'Admin', role: Role.ADMIN },
    });
  }

  async signup(body: unknown) {
    const { email, password, name } = this.readFields(body, [
      'email',
      'password',
      'name',
    ]);
    if (!EMAIL_RE.test(email)) throw new BadRequestException('Invalid email');
    if (password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }
    if (name.trim().length === 0 || name.length > 50) {
      throw new BadRequestException('Name must be 1-50 characters');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const user = await this.prisma.user.create({
      data: {
        email,
        name: name.trim(),
        passwordHash: await bcrypt.hash(password, 10),
        role: Role.FAN, // always fan; admin comes only from env seeding
      },
    });
    return this.issueToken(user);
  }

  async login(body: unknown) {
    const { email, password } = this.readFields(body, ['email', 'password']);
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Same message for "no user" and "wrong password" so we don't leak which emails exist.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.issueToken(user);
  }

  // Used by the auth guard: returns the user inside a valid token, or null.
  verifyToken(token: string): AuthUser | null {
    try {
      const payload = jwt.verify(token, this.secret) as TokenPayload;
      return {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
      };
    } catch {
      return null;
    }
  }

  private issueToken(user: User) {
    const publicUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
    const token = jwt.sign(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.secret,
      { expiresIn: TOKEN_TTL },
    );
    return { token, user: this.toApiUser(publicUser) };
  }

  // API shows roles in lowercase ("fan" / "admin") as in the problem statement.
  toApiUser(user: AuthUser) {
    return { ...user, role: user.role.toLowerCase() };
  }

  private readFields<K extends string>(
    body: unknown,
    keys: K[],
  ): Record<K, string> {
    const input = (body ?? {}) as Record<string, unknown>;
    const out = {} as Record<K, string>;
    for (const key of keys) {
      const value = input[key];
      if (typeof value !== 'string' || value.length === 0) {
        throw new BadRequestException(`${key} is required`);
      }
      out[key] = key === 'email' ? value.toLowerCase().trim() : value;
    }
    return out;
  }
}
