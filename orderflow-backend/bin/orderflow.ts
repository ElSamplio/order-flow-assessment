#!/usr/bin/env node
import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as dotenv from 'dotenv';
import { OrderFlowStack } from '@lib/orderflow-stack';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const account = process.env.CDK_DEFAULT_ACCOUNT;
const region = process.env.CDK_DEFAULT_REGION;

if (!account || !region) {
  throw new Error(
    'Missing CDK_DEFAULT_ACCOUNT or CDK_DEFAULT_REGION in .env — copy .env.example and fill in your assessment account values.',
  );
}

const app = new cdk.App();

new OrderFlowStack(app, 'OrderFlowStack', {
  description: 'OrderFlow serverless backend - foundational infrastructure',
  env: { account, region },
});
