import { Injectable } from '@nestjs/common';
import type { Role } from '../../../../shared/domain/auth.js';
import { ConflictError } from '../../../../shared/domain/errors.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { normalizeEmail, toPublicUser, type PublicUser } from '../../domain/user.js';
import { PasswordHasher } from '../ports/password-hasher.js';
import { UserRepository } from '../ports/user.repository.js';
import { UserLimit } from '../user-limit.js';

export interface CreateUserInput {
  email: string;
  name: string;
  password: string;
  role: Role;
}

@Injectable()
export class CreateUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly limit: UserLimit,
    private readonly audit: AuditTrail,
  ) {}

  async execute(input: CreateUserInput): Promise<PublicUser> {
    const email = normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) {
      throw new ConflictError('A user with this email already exists');
    }
    await this.limit.assertCanAddActiveUser();
    const user = await this.users.create({
      email,
      name: input.name.trim(),
      role: input.role,
      passwordHash: await this.hasher.hash(input.password),
    });
    this.audit.note({
      entityType: 'users',
      entityId: user.id,
      summary: `${user.email} (${user.role})`,
    });
    return toPublicUser(user);
  }
}
