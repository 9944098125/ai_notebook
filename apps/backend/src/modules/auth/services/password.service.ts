import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';

import { BCRYPT_SALT_ROUNDS } from '../auth.constants';

@Injectable()
export class PasswordService {
  // Pre-computed dummy hash used to equalize login timing when a user is not found.
  private dummyHashPromise: Promise<string> | null = null;

  hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
  }

  verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }

  async verifyDummy(plainPassword: string): Promise<void> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = bcrypt.hash(
        'souvenir-dummy-timing-equalizer-value',
        BCRYPT_SALT_ROUNDS,
      );
    }
    const dummyHash = await this.dummyHashPromise;
    await bcrypt.compare(plainPassword, dummyHash);
  }
}
