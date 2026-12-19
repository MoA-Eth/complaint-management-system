import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { createValidationPipe, validationFailed } from './validation.js';

/**
 * A JSON object sent as one field of a multipart/form-data request (next to files), parsed and
 * then validated against the parameter's class with the app-wide rules:
 *
 *   submit(@JsonPart('report') dto: SubmitComplaintDto, @UploadedFiles() files: ...)
 */
export const JsonPart = (field: string) =>
  createParamDecorator((name: string, context: ExecutionContext): unknown => {
    const body: unknown = context.switchToHttp().getRequest<Request>().body;
    const raw: unknown =
      typeof body === 'object' && body !== null ? Reflect.get(body, name) : undefined;
    if (typeof raw !== 'string') {
      throw validationFailed({ [name]: [`Send the form answers as the "${name}" field`] });
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      throw validationFailed({ [name]: ['The form answers could not be read'] });
    }
  })(field, createValidationPipe({ validateCustomDecorators: true }));
