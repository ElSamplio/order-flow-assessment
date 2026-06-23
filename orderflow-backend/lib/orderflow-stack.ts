import * as cdk from 'aws-cdk-lib';
import { AuthConstruct } from '@lib/constructs/auth';
import { ComputeConstruct } from '@lib/constructs/compute';
import { DatabaseConstruct } from '@lib/constructs/database';
import { NetworkConstruct } from '@lib/constructs/network';
import { Construct } from 'constructs';

export class OrderFlowStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const network = new NetworkConstruct(this, 'Network');
    const auth = new AuthConstruct(this, 'Auth');
    const database = new DatabaseConstruct(this, 'Database', {
      vpc: network.vpc,
      workloadSecurityGroup: network.workloadSecurityGroup,
      rdsSecurityGroup: network.rdsSecurityGroup,
    });

    const compute = new ComputeConstruct(this, 'Compute', {
      vpc: network.vpc,
      workloadSecurityGroup: network.workloadSecurityGroup,
      databaseSecret: database.database.secret!,
      userPool: auth.userPool,
      userPoolClient: auth.userPoolClient,
    });

    new cdk.CfnOutput(this, 'ApiUrl', { value: compute.api.apiEndpoint });
    new cdk.CfnOutput(this, 'UserPoolId', { value: auth.userPool.userPoolId });
    new cdk.CfnOutput(this, 'UserPoolClientId', { value: auth.userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, 'RdsEndpoint', { value: database.database.dbInstanceEndpointAddress });
    new cdk.CfnOutput(this, 'RdsSecretArn', { value: database.database.secret!.secretArn });
    new cdk.CfnOutput(this, 'AdminInstanceId', { value: database.adminInstance.instanceId });
    new cdk.CfnOutput(this, 'OrderQueueUrl', { value: compute.orderQueue.queueUrl });
    new cdk.CfnOutput(this, 'EventBusName', { value: compute.eventBus.eventBusName });
    new cdk.CfnOutput(this, 'InitDbFunctionName', { value: 'orderflow-init-db' });
  }
}
