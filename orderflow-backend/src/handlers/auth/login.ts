import { InitiateAuthCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { json } from '@shared/response';

const cognito = new CognitoIdentityProviderClient({});

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    const body = JSON.parse(event.body ?? '{}') as { email?: string; password?: string };

    if (!body.email || !body.password) {
      return json(400, { error: 'email and password are required' });
    }

    const result = await cognito.send(
      new InitiateAuthCommand({
        ClientId: process.env.USER_POOL_CLIENT_ID,
        AuthFlow: 'USER_PASSWORD_AUTH',
        AuthParameters: {
          USERNAME: body.email,
          PASSWORD: body.password,
        },
      }),
    );

    if (!result.AuthenticationResult) {
      return json(401, { error: 'Authentication failed' });
    }

    return json(200, {
      accessToken: result.AuthenticationResult.AccessToken,
      idToken: result.AuthenticationResult.IdToken,
      refreshToken: result.AuthenticationResult.RefreshToken,
      expiresIn: result.AuthenticationResult.ExpiresIn,
      tokenType: result.AuthenticationResult.TokenType,
      // Convenience field for API calls (includes email claim for admin routes)
      apiAuthorizationToken: result.AuthenticationResult.IdToken,
    });
  } catch (error) {
    console.error('Login failed', error);
    return json(401, { error: 'Invalid credentials' });
  }
}
