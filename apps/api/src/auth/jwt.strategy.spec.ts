import { createHmac } from 'node:crypto';
import { JwtStrategy } from './jwt.strategy';
import { JwtSecrets } from './jwt-secrets';
import { PrismaService } from '../prisma/prisma.service';

describe('JwtStrategy account controls', () => {
  const accessSecret = 'test-access-secret';
  const account = {
    id: 'user-1',
    email: 'admin@example.com',
    status: 'ACTIVE',
    deletedAt: null,
    passwordHash: 'original-hash',
    roles: [{ role: { name: 'ADMINISTRATOR' } }],
  };
  const payload = {
    sub: account.id,
    email: account.email,
    roles: ['ADMINISTRATOR'],
    credentialVersion: createHmac('sha256', accessSecret)
      .update(account.passwordHash)
      .digest('hex'),
  };
  const findUnique = jest.fn();
  const strategy = new JwtStrategy(
    { accessSecret } as JwtSecrets,
    { user: { findUnique } } as unknown as PrismaService,
  );

  it('accepts an active account with the unchanged role and password', async () => {
    findUnique.mockResolvedValue(account);
    await expect(strategy.validate(payload)).resolves.toMatchObject({
      id: account.id,
      roles: payload.roles,
    });
  });

  it('rejects access after deactivation', async () => {
    findUnique.mockResolvedValue({ ...account, status: 'INACTIVE' });
    await expect(strategy.validate(payload)).rejects.toThrow('inactive');
  });

  it('rejects access after a role change', async () => {
    findUnique.mockResolvedValue({ ...account, roles: [{ role: { name: 'CLINIC_STAFF' } }] });
    await expect(strategy.validate(payload)).rejects.toThrow('role has changed');
  });

  it('rejects access after a password reset', async () => {
    findUnique.mockResolvedValue({ ...account, passwordHash: 'new-hash' });
    await expect(strategy.validate(payload)).rejects.toThrow('password has changed');
  });
});
