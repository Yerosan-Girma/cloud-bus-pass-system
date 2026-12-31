import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { env } from '../config/environment.js';
import { authService } from '../services/auth/index.js';
import { REFRESH_COOKIE_NAME, CSRF_COOKIE_NAME } from '../middleware/csrf.js';
import { parseExpiryToMs } from '../utils/tokens.js';

function buildRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.headers['user-agent'] || null,
    correlationId: req.requestId || null
  };
}

function setAuthCookies(res, { refreshToken, csrfToken }) {
  const maxAge = parseExpiryToMs(env.jwt.refreshExpiry);
  const cookieBase = {
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge
  };

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...cookieBase,
    httpOnly: true,
    path: '/api/v1/auth'
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...cookieBase,
    httpOnly: false,
    path: '/'
  });
}

function clearAuthCookies(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, buildRequestContext(req));
  setAuthCookies(res, result);

  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'User registered successfully',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.csrfToken
    }
  }).send(res);
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, buildRequestContext(req));
  setAuthCookies(res, result);

  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Login successful',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.csrfToken
    }
  }).send(res);
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  const result = await authService.refreshSession({ refreshToken: token }, buildRequestContext(req));
  setAuthCookies(res, result);

  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Session refreshed successfully',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.csrfToken
    }
  }).send(res);
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
  const result = await authService.logout(
    {
      refreshToken: token,
      allSessions: Boolean(req.body?.allSessions),
      userId: req.user?.id || null
    },
    buildRequestContext(req)
  );
  clearAuthCookies(res);

  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Logout successful',
    data: result
  }).send(res);
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body, buildRequestContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'If an account exists for that email, password reset instructions have been queued',
    data: result
  }).send(res);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body, buildRequestContext(req));
  clearAuthCookies(res);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Password has been reset successfully',
    data: result
  }).send(res);
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Profile retrieved successfully',
    data: { user }
  }).send(res);
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body, buildRequestContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Profile updated successfully',
    data: { user }
  }).send(res);
});
