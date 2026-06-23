import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { Pool } from 'pg';

interface RdsSecret {
  username: string;
  password: string;
  host: string;
  port: number;
  dbname: string;
}

let pool: Pool | undefined;

async function loadSecret(): Promise<RdsSecret> {
  const client = new SecretsManagerClient({});
  const response = await client.send(
    new GetSecretValueCommand({ SecretId: process.env.RDS_SECRET_ARN }),
  );

  if (!response.SecretString) {
    throw new Error('RDS secret is empty');
  }

  return JSON.parse(response.SecretString) as RdsSecret;
}

export async function getPool(): Promise<Pool> {
  if (pool) {
    return pool;
  }

  const secret = await loadSecret();
  pool = new Pool({
    host: secret.host,
    port: secret.port,
    user: secret.username,
    password: secret.password,
    database: secret.dbname,
    max: 2,
    ssl: { rejectUnauthorized: false },
  });

  return pool;
}
