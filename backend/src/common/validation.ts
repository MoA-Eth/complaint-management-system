import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';

/** Field path (e.g. "subject") to the messages for that field. */
export type FieldErrors = Record<string, string[]>;

export function toFieldErrors(errors: ValidationError[], parent = ''): FieldErrors {
  const result: FieldErrors = {};
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) result[path] = Object.values(error.constraints);
    Object.assign(result, toFieldErrors(error.children ?? [], path));
  }
  return result;
}

/** 400 response with one entry per field, so forms can show each message next to its field. */
export function validationFailed(errors: FieldErrors): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    error: 'Bad Request',
    code: 'VALIDATION_FAILED',
    message: 'Some answers need correcting.',
    errors,
  });
}

/**
 * The app-wide validation rules. `validateCustomDecorators` is for pipes on parameters read by
 * custom decorators, such as the JSON part of a multipart request.
 */
export function createValidationPipe(options: { validateCustomDecorators?: boolean } = {}) {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => validationFailed(toFieldErrors(errors)),
    ...options,
  });
}
