# Integrated Cloud Architecture – Energy Monitoring Platform

## Overview
This project implements a full **cloud‑native, secure, serverless data platform** on AWS.  
It integrates **data ingestion, ETL, secure authentication, backend APIs, and a frontend dashboard**.

The system supports **role‑based access**:
- **Admin users** can view data for all devices
- **Standard users** can only view data for their assigned device

The solution is fully hosted on AWS and uses managed services wherever possible.

---

## High‑Level Architecture

1. **Raw data ingestion**
2. **Automated ETL pipeline**
3. **Harmonized data storage**
4. **Secure API access**
5. **Frontend visualization with authentication**

---

## AWS Services Used

### 1. Amazon S3
Buckets:
- **`cc-bigbucket-assigment2`**
  - `raw/` – raw uploaded CSV files
  - `harmonized/latest/` – processed JSON files (one per device)

Purpose:
- Persistent object storage
- Input for ETL
- Backend data source

---

### 2. AWS Glue
Jobs:
- **ETL job** (Spark‑based)

Responsibilities:
- Read raw CSV data from `raw/`
- Normalize and aggregate data per device
- Output one JSON file per device
- Write results to `harmonized/latest/`

Triggered by:
- **AWS Lambda (S3 event trigger)**

---

### 3. AWS Lambda
Multiple Lambda functions are used.

#### a) ETL Trigger Lambda
- Triggered by S3 `ObjectCreated` events on `raw/`
- Starts the AWS Glue job
- Passes bucket/key parameters dynamically

Runtime:
- Python 3.x

---

#### b) Backend API Lambda
Runtime:
- **Node.js 18.x**

Responsibilities:
- Express‑based REST API
- Verify JWT tokens issued by Cognito
- Enforce role‑based authorization
- Read harmonized JSON files from S3
- Serve data to frontend

Endpoints:
- `/api/profile` – returns user role & device_id
- `/api/data` – returns device data (filtered by role)

Data Access:
- Uses AWS SDK v3 (`@aws-sdk/client-s3`)
- Reads from `s3://cc-bigbucket-assigment2/harmonized/latest/`

Security:
- IAM role allows `s3:GetObject` and `s3:ListBucket`

---

### 4. Amazon API Gateway (HTTP API)
Purpose:
- Public HTTPS interface for backend Lambda

Features:
- HTTP API (low cost)
- Native CORS support
- `$default` stage with auto‑deploy

Public API URL:
```
https://bh8d31ooz9.execute-api.us-east-1.amazonaws.com
```

---

### 5. Amazon Cognito
Components:
- **User Pool**
- **App Client (SPA, no secret)**
- **Hosted UI**

Authentication:
- OAuth2 / OIDC
- Authorization Code flow

Custom Claims:
- `custom:device_id`
- `cognito:groups` (`admin`, `user`)

Used by:
- Frontend (login/logout)
- Backend (JWT validation)

Cognito Domain:
```
https://<your-domain>.auth.us-east-1.amazoncognito.com
```

---

### 6. Amazon CloudFront
Purpose:
- HTTPS frontend delivery (required by Cognito)
- Global CDN

Origin:
- S3 frontend bucket

CloudFront URL:
```
https://d93rm2hazmsbe.cloudfront.net
```

---

### 7. Frontend (React)
Framework:
- React (SPA)

Libraries:
- `react-oidc-context` – Cognito authentication
- `recharts` – data visualization

Responsibilities:
- Authenticate users via Cognito
- Fetch data from backend API
- Render charts:
  - Admin: all devices
  - User: own device only

Deployment:
- `npm run build`
- Upload build files to S3
- CloudFront invalidation (`/*`)

---

### 8. Amazon CloudWatch
Used for:
- Lambda logs
- Error diagnosis
- Execution tracing
- CORS / runtime debugging

---

## End‑to‑End Data Flow

### 1. Data Ingestion
```
CSV uploaded → S3 (raw/)
```

### 2. ETL Processing
```
S3 event → Lambda → AWS Glue → JSON files → S3 (harmonized/latest/)
```

### 3. Authentication
```
User → CloudFront → Cognito Hosted UI → JWT issued
```

### 4. API Access
```
Frontend → API Gateway → Lambda → S3 → JSON response
```

### 5. Visualization
```
React renders charts based on role & device
```

---

## Security Model

- HTTPS enforced (CloudFront + API Gateway)
- OAuth2 / OIDC with Cognito
- JWT signature validation via JWKS
- Role‑based access enforced in backend
- IAM least‑privilege policies
- No secrets in frontend

---

## Key URLs Summary

| Component | URL |
|---------|-----|
| Frontend | https://d93rm2hazmsbe.cloudfront.net |
| Backend API | https://bh8d31ooz9.execute-api.us-east-1.amazonaws.com |
| Cognito Login | https://<domain>.auth.us-east-1.amazoncognito.com |

---

## Final Notes
This architecture is:
- Fully serverless
- Secure by design
- Scalable
- Cost‑efficient (free‑tier friendly)
- Suitable for real‑world production systems

It demonstrates **cloud data pipelines, security, backend APIs, and frontend integration** in a single cohesive system.
