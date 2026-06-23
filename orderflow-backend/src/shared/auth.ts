import type { APIGatewayProxyEventV2 } from 'aws-lambda';

type JwtRequestContext = APIGatewayProxyEventV2['requestContext'] & {
  authorizer?: {
    jwt?: {
      claims?: Record<string, string>;
    };
  };
};

export interface AuthenticatedUser {
  userId: string;
  userEmail: string;
}

export function getJwtClaims(event: APIGatewayProxyEventV2): Record<string, string> | undefined {
  const context = event.requestContext as JwtRequestContext;
  return context.authorizer?.jwt?.claims;
}

/**
 * Resolves the caller from JWT claims.
 * - idToken includes email (preferred for admin routes).
 * - accessToken includes sub; email may be absent, so we fall back safely.
 */
export function getUserFromClaims(event: APIGatewayProxyEventV2): AuthenticatedUser | null {
  const claims = getJwtClaims(event);
  if (!claims?.sub) {
    return null;
  }

  const emailClaim = claims.email;
  const usernameClaim = claims.username ?? claims['cognito:username'];
  const userEmail =
    emailClaim ??
    (usernameClaim?.includes('@') ? usernameClaim : undefined) ??
    claims.sub;

  return {
    userId: claims.sub,
    userEmail,
  };
}

export function isAdmin(email: string): boolean {
  const admins = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return admins.includes(email.toLowerCase());
}
