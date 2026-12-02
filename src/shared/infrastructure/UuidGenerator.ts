import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '@shared/application/IdGenerator';

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
