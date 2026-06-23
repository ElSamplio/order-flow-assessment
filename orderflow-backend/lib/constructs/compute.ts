import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { Construct } from 'constructs';
import * as path from 'path';

export interface ComputeConstructProps {
  readonly vpc: ec2.IVpc;
  readonly workloadSecurityGroup: ec2.ISecurityGroup;
  readonly databaseSecret: secretsmanager.ISecret;
  readonly userPool: cognito.IUserPool;
  readonly userPoolClient: cognito.IUserPoolClient;
  readonly adminEmails?: string;
}

export class ComputeConstruct extends Construct {
  public readonly api: apigwv2.HttpApi;
  public readonly orderQueue: sqs.Queue;
  public readonly eventBus: events.EventBus;
  public readonly initDbFunction: lambda.IFunction;

  constructor(scope: Construct, id: string, props: ComputeConstructProps) {
    super(scope, id);

    const vpcConfig = {
      vpc: props.vpc,
      vpcSubnets: { subnetGroupName: 'Private' },
      securityGroups: [props.workloadSecurityGroup],
    };

    const lambdaDefaults = {
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      bundling: {
        minify: true,
        sourceMap: true,
        tsconfig: path.join(__dirname, '../../tsconfig.json'),
      },
    };

    this.orderQueue = new sqs.Queue(this, 'OrderQueue', {
      queueName: 'orderflow-order-queue',
      visibilityTimeout: cdk.Duration.seconds(60),
      deadLetterQueue: {
        queue: new sqs.Queue(this, 'OrderDlq', {
          queueName: 'orderflow-order-dlq',
          retentionPeriod: cdk.Duration.days(14),
        }),
        maxReceiveCount: 3,
      },
    });

    this.eventBus = new events.EventBus(this, 'OrderEventBus', {
      eventBusName: 'orderflow-bus',
    });

    const statusLogGroup = new logs.LogGroup(this, 'OrderStatusLogs', {
      logGroupName: '/orderflow/order-status',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    new logs.CfnResourcePolicy(this, 'OrderStatusLogsPolicy', {
      policyName: 'orderflow-order-status-events',
      policyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'AllowEventBridgeWrite',
            Effect: 'Allow',
            Principal: { Service: 'events.amazonaws.com' },
            Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
            Resource: `${statusLogGroup.logGroupArn}:*`,
          },
        ],
      }),
    });

    new events.CfnRule(this, 'OrderStatusChangedRule', {
      name: 'orderflow-order-status-changed',
      eventBusName: this.eventBus.eventBusName,
      eventPattern: {
        source: ['orderflow.orders'],
        'detail-type': ['OrderStatusChanged'],
      },
      targets: [
        {
          id: 'OrderStatusLogTarget',
          arn: statusLogGroup.logGroupArn,
        },
      ],
    });

    const loginFn = new NodejsFunction(this, 'LoginFn', {
      ...lambdaDefaults,
      functionName: 'orderflow-login',
      entry: path.join(__dirname, '../../src/handlers/auth/login.ts'),
      handler: 'handler',
      environment: {
        USER_POOL_CLIENT_ID: props.userPoolClient.userPoolClientId,
      },
    });
    loginFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['cognito-idp:InitiateAuth'],
        resources: [props.userPool.userPoolArn],
      }),
    );

    const createOrderFn = new NodejsFunction(this, 'CreateOrderFn', {
      ...lambdaDefaults,
      functionName: 'orderflow-create-order',
      entry: path.join(__dirname, '../../src/handlers/orders/create.ts'),
      handler: 'handler',
      environment: {
        ORDER_QUEUE_URL: this.orderQueue.queueUrl,
      },
    });
    this.orderQueue.grantSendMessages(createOrderFn);

    const listOrdersFn = new NodejsFunction(this, 'ListOrdersFn', {
      ...lambdaDefaults,
      ...vpcConfig,
      functionName: 'orderflow-list-orders',
      entry: path.join(__dirname, '../../src/handlers/orders/list.ts'),
      handler: 'handler',
      environment: {
        RDS_SECRET_ARN: props.databaseSecret.secretArn,
        ADMIN_EMAILS: props.adminEmails ?? 'admin@orderflow.local',
      },
    });
    props.databaseSecret.grantRead(listOrdersFn);

    const processorFn = new NodejsFunction(this, 'ProcessorFn', {
      ...lambdaDefaults,
      ...vpcConfig,
      functionName: 'orderflow-order-processor',
      entry: path.join(__dirname, '../../src/handlers/workers/processor.ts'),
      handler: 'handler',
      environment: {
        RDS_SECRET_ARN: props.databaseSecret.secretArn,
        EVENT_BUS_NAME: this.eventBus.eventBusName,
      },
    });
    props.databaseSecret.grantRead(processorFn);
    this.eventBus.grantPutEventsTo(processorFn);
    processorFn.addEventSource(
      new SqsEventSource(this.orderQueue, { batchSize: 1, maxConcurrency: 5 }),
    );

    const metricsFn = new NodejsFunction(this, 'MetricsFn', {
      ...lambdaDefaults,
      ...vpcConfig,
      functionName: 'orderflow-metrics-cron',
      entry: path.join(__dirname, '../../src/handlers/cron/metrics.ts'),
      handler: 'handler',
      environment: {
        RDS_SECRET_ARN: props.databaseSecret.secretArn,
      },
    });
    props.databaseSecret.grantRead(metricsFn);

    new events.Rule(this, 'MetricsSchedule', {
      ruleName: 'orderflow-metrics-hourly',
      schedule: events.Schedule.rate(cdk.Duration.hours(1)),
      targets: [new targets.LambdaFunction(metricsFn)],
    });

    const issuer = `https://cognito-idp.${cdk.Stack.of(this).region}.amazonaws.com/${props.userPool.userPoolId}`;
    const authorizer = new HttpJwtAuthorizer('CognitoJwtAuthorizer', issuer, {
      jwtAudience: [props.userPoolClient.userPoolClientId],
    });

    this.api = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: 'orderflow-api',
      corsPreflight: {
        allowHeaders: ['Authorization', 'Content-Type'],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: ['*'],
      },
    });

    this.api.addRoutes({
      path: '/auth/login',
      methods: [apigwv2.HttpMethod.POST],
      integration: new HttpLambdaIntegration('LoginIntegration', loginFn),
    });

    this.api.addRoutes({
      path: '/orders',
      methods: [apigwv2.HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateOrderIntegration', createOrderFn),
      authorizer,
    });

    this.api.addRoutes({
      path: '/orders',
      methods: [apigwv2.HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListOrdersIntegration', listOrdersFn),
      authorizer,
    });

    this.api.addRoutes({
      path: '/admin/orders',
      methods: [apigwv2.HttpMethod.GET],
      integration: new HttpLambdaIntegration('AdminListOrdersIntegration', listOrdersFn),
      authorizer,
    });

    const initDbFn = new NodejsFunction(this, 'InitDbFn', {
      ...lambdaDefaults,
      ...vpcConfig,
      functionName: 'orderflow-init-db',
      entry: path.join(__dirname, '../../src/scripts/init-db.ts'),
      handler: 'handler',
      timeout: cdk.Duration.seconds(60),
      environment: {
        RDS_SECRET_ARN: props.databaseSecret.secretArn,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        tsconfig: path.join(__dirname, '../../tsconfig.json'),
        commandHooks: {
          beforeBundling(inputDir: string, outputDir: string): string[] {
            return [
              `node -e "require('fs').copyFileSync('${inputDir.replace(/\\/g, '/')}/src/scripts/schema.sql','${outputDir.replace(/\\/g, '/')}/schema.sql')"`,
            ];
          },
          beforeInstall(): string[] {
            return [];
          },
          afterBundling(): string[] {
            return [];
          },
        },
      },
    });
    props.databaseSecret.grantRead(initDbFn);
    this.initDbFunction = initDbFn;
  }
}
