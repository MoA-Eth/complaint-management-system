import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiAcceptedResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import type { Env } from '../config/env.js';
import {
  AllowPendingPasswordChange,
  CurrentStaff,
  Public,
  type StaffPrincipal,
} from './auth.decorators.js';
import { AuthService, type StaffUserView } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { hasCsrfHeader, SESSION_COOKIE } from './session-token.js';

export interface MeResponse {
  user: StaffUserView;
  sessionExpiresAt: string;
  /** Shortest password allowed, for the password hint. */
  passwordMinLength: number;
}

@ApiTags('Staff sign-in')
@Controller('auth')
export class AuthController {
  private readonly secureCookie: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.secureCookie = config.get('SESSION_COOKIE_SECURE') ?? config.get('APP_ENV') !== 'dev';
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign in with email and password; sets the session cookie' })
  @ApiOkResponse({ description: 'The signed-in user' })
  @ApiUnauthorizedResponse({ description: 'Wrong email or password (`INVALID_CREDENTIALS`)' })
  @ApiTooManyRequestsResponse({ description: 'Account locked (`ACCOUNT_LOCKED`, `retryAt`)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @ReqMeta() meta: RequestMeta,
  ): Promise<MeResponse> {
    this.requireCsrfHeader(req);
    const signedIn = await this.auth.login(dto, meta);
    res.cookie(SESSION_COOKIE, signedIn.token, {
      httpOnly: true,
      secure: this.secureCookie,
      sameSite: 'strict',
      path: '/api',
      expires: signedIn.expiresAt,
    });
    return {
      user: signedIn.user,
      sessionExpiresAt: signedIn.expiresAt.toISOString(),
      passwordMinLength: this.auth.passwordMinLength,
    };
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  @ApiOperation({ summary: 'Ask the administrators for a new password' })
  @ApiAcceptedResponse({
    description: 'Always the same answer, whether or not the email address has an account',
  })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    this.requireCsrfHeader(req);
    await this.auth.requestPasswordReset(dto.email, meta);
  }

  @Post('logout')
  @AllowPendingPasswordChange()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'Sign out: ends this session' })
  @ApiNoContentResponse()
  async logout(
    @CurrentStaff() staff: StaffPrincipal,
    @Res({ passthrough: true }) res: Response,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    await this.auth.logout(staff, meta);
    this.clearCookie(res);
  }

  @Get('me')
  @AllowPendingPasswordChange()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'The signed-in staff member' })
  @ApiUnauthorizedResponse({ description: 'Not signed in, or the session ended' })
  me(@CurrentStaff() staff: StaffPrincipal): MeResponse {
    return {
      user: {
        id: staff.id,
        email: staff.email,
        fullName: staff.fullName,
        role: staff.role,
        permissions: staff.permissions,
        workUnitId: staff.workUnitId,
        mustChangePassword: staff.mustChangePassword,
      },
      sessionExpiresAt: staff.sessionExpiresAt.toISOString(),
      passwordMinLength: this.auth.passwordMinLength,
    };
  }

  @Post('change-password')
  @AllowPendingPasswordChange()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'Change your password; signs out your other sessions' })
  async changePassword(
    @CurrentStaff() staff: StaffPrincipal,
    @Body() dto: ChangePasswordDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<MeResponse> {
    const user = await this.auth.changePassword(staff, dto, meta);
    return {
      user,
      sessionExpiresAt: staff.sessionExpiresAt.toISOString(),
      passwordMinLength: this.auth.passwordMinLength,
    };
  }

  /** Public routes skip the guard's check; this stops forged requests from other sites. */
  private requireCsrfHeader(req: Request) {
    if (!hasCsrfHeader(req)) {
      throw new ForbiddenException({
        code: 'CSRF_HEADER_MISSING',
        message: 'This request was not sent by the EthicsPoint web app.',
      });
    }
  }

  private clearCookie(res: Response) {
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: this.secureCookie,
      sameSite: 'strict',
      path: '/api',
    });
  }
}
