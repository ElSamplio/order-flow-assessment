import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as rds from 'aws-cdk-lib/aws-rds';
import { Construct } from 'constructs';

export interface DatabaseConstructProps {
  readonly vpc: ec2.IVpc;
  readonly workloadSecurityGroup: ec2.ISecurityGroup;
  readonly rdsSecurityGroup: ec2.ISecurityGroup;
}

/** RDS PostgreSQL (private) + small EC2 to init the schema via SSM Session Manager. */
export class DatabaseConstruct extends Construct {
  public readonly database: rds.DatabaseInstance;
  public readonly adminInstance: ec2.Instance;

  constructor(scope: Construct, id: string, props: DatabaseConstructProps) {
    super(scope, id);

    this.database = new rds.DatabaseInstance(this, 'Postgres', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      vpc: props.vpc,
      vpcSubnets: { subnetGroupName: 'Private' },
      securityGroups: [props.rdsSecurityGroup],
      credentials: rds.Credentials.fromGeneratedSecret('orderflow_admin'),
      databaseName: 'orderflow',
      allocatedStorage: 20,
      maxAllocatedStorage: 20,
      multiAz: false,
      publiclyAccessible: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const adminRole = new iam.Role(this, 'AdminRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });
    this.database.secret?.grantRead(adminRole);

    this.adminInstance = new ec2.Instance(this, 'AdminHost', {
      vpc: props.vpc,
      vpcSubnets: { subnetGroupName: 'Private' },
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      securityGroup: props.workloadSecurityGroup,
      role: adminRole,
    });
  }
}
