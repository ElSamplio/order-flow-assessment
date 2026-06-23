import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';

/**
 * Private VPC: no internet gateway, no NAT.
 * Workloads reach AWS APIs through VPC endpoints (cheaper than a NAT Gateway).
 */
export class NetworkConstruct extends Construct {
  public readonly vpc: ec2.Vpc;
  public readonly workloadSecurityGroup: ec2.SecurityGroup;
  public readonly rdsSecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: 'Private',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });

    this.workloadSecurityGroup = new ec2.SecurityGroup(this, 'WorkloadSg', {
      vpc: this.vpc,
      description: 'Lambda functions and admin EC2',
      allowAllOutbound: true,
    });

    this.rdsSecurityGroup = new ec2.SecurityGroup(this, 'RdsSg', {
      vpc: this.vpc,
      description: 'RDS PostgreSQL',
      allowAllOutbound: false,
    });

    this.rdsSecurityGroup.addIngressRule(
      this.workloadSecurityGroup,
      ec2.Port.tcp(5432),
      'PostgreSQL from internal workloads only',
    );

    const endpointSg = new ec2.SecurityGroup(this, 'EndpointSg', {
      vpc: this.vpc,
      description: 'VPC interface endpoints',
    });
    endpointSg.addIngressRule(
      this.workloadSecurityGroup,
      ec2.Port.tcp(443),
      'HTTPS from internal workloads',
    );

    const endpointOptions = {
      subnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [endpointSg],
    };

    // Required for SSM Session Manager on a private EC2 (no SSH).
    this.vpc.addInterfaceEndpoint('Ssm', {
      service: ec2.InterfaceVpcEndpointAwsService.SSM,
      ...endpointOptions,
    });
    this.vpc.addInterfaceEndpoint('SsmMessages', {
      service: ec2.InterfaceVpcEndpointAwsService.SSM_MESSAGES,
      ...endpointOptions,
    });
    this.vpc.addInterfaceEndpoint('Ec2Messages', {
      service: ec2.InterfaceVpcEndpointAwsService.EC2_MESSAGES,
      ...endpointOptions,
    });
    // Admin EC2 reads the RDS password from Secrets Manager during DB init.
    this.vpc.addInterfaceEndpoint('SecretsManager', {
      service: ec2.InterfaceVpcEndpointAwsService.SECRETS_MANAGER,
      ...endpointOptions,
    });
    // Lambdas inside the VPC use these to reach SQS and EventBridge without NAT.
    this.vpc.addInterfaceEndpoint('Sqs', {
      service: ec2.InterfaceVpcEndpointAwsService.SQS,
      ...endpointOptions,
    });
    this.vpc.addInterfaceEndpoint('EventBridge', {
      service: ec2.InterfaceVpcEndpointAwsService.EVENTBRIDGE,
      ...endpointOptions,
    });
  }
}
