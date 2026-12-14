# AWS deployment outline

1. Create a DynamoDB table named `TugOfQuiz` with partition key `pk` (String) and sort key `sk` (String).
2. Create a global secondary index named `entity-index`, partition key `entity` (String). Projection: ALL. This supports listing game records for player token lookup.
3. Deploy the Node server to a persistent AWS compute service such as EC2 or App Runner. Set environment variables:
   - `STORAGE_DRIVER=dynamodb`
   - `AWS_REGION=ap-south-1`
   - `DYNAMODB_TABLE=TugOfQuiz`
   - `JWT_SECRET` to a long random secret
   - `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH`
   - `CLIENT_ORIGIN` to the deployed frontend origin
4. Give the compute role least-privilege DynamoDB access. Do not put AWS credentials in source code.
5. Build the client with `VITE_API_URL` and `VITE_SOCKET_URL` pointing to the backend HTTPS/WSS origin, then host the `client/dist` folder using S3 + CloudFront or Amplify Hosting.
6. Use HTTPS, configure CORS to the exact frontend origin, and set up CloudWatch logs/alarms.

## Cost notes
DynamoDB on-demand pricing depends on region, reads/writes, storage and data transfer. EC2/App Runner, load balancers, NAT gateways, CloudFront/S3 and logs can add costs. Free-tier eligibility and limits change. Check the AWS Pricing Calculator and current AWS Free Tier terms before deployment. A NAT gateway can be a significant avoidable cost for a small demo; design networking carefully.
