import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export function validationException(errors: ValidationError[]) {
  const fieldErrors: Record<string, string[]> = Object.create(null);
  function collect(items: ValidationError[], parent = '') {
    for (const item of items) {
      const path = parent ? `${parent}.${item.property}` : item.property;
      const messages = Object.values(item.constraints ?? {});
      if (messages.length) fieldErrors[path] = messages;
      if (item.children?.length) collect(item.children, path);
    }
  }
  collect(errors);
  return new BadRequestException({ message: Object.values(fieldErrors).flat(), fieldErrors }, { cause: { code: 'VALIDATION_FAILED' } });
}
