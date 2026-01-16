# CC2025 – Project Part 2  
## Automated ETL Pipeline with AWS Glue, AWS Lambda, S3, CloudWatch, and Microsoft Teams

---

## 1. Project Overview

This project implements a fully automated, trigger-based ETL pipeline in AWS.

A CSV file uploaded to Amazon S3 is automatically processed by an AWS Glue ETL job,
triggered by an AWS Lambda function. The transformed data is written back to S3 as
harmonized JSON files (one per device, latest + historical versions). When processing
finishes, another Lambda function sends a success/failure notification to a Microsoft
Teams channel.

---

## 2. Technologies Used

### AWS Services
- Amazon S3 – object storage for raw and processed data
- AWS Glue – ETL service (Apache Spark)
- AWS Lambda – serverless functions
- AWS IAM – identity and access management
- Amazon CloudWatch – logging and monitoring

### External Services
- Microsoft Teams – Incoming Webhook for notifications

---

## 3. Architecture Overview

1. CSV uploaded to S3 (raw/)
2. S3 event triggers Lambda p2-start-glue
3. Lambda starts Glue ETL job
4. Glue processes data and writes outputs to S3
5. Glue writes status file
6. Status file triggers Lambda p2-notify-teams
7. Notification sent to Microsoft Teams

---

## 4. S3 Bucket Structure

s3://cc-bigbucket-assigment2/
- raw/
- harmonized/latest/
- harmonized/by-timestamp/
- harmonized/_status/

---

## 5. AWS Glue ETL Job

Job name: p2-etl-harmonize  
Runtime: AWS Glue Spark (Python)

Responsibilities:
- Read CSV from S3
- Validate schema
- Group by device_id
- Write JSON outputs
- Write status file

---

## 6. Lambda Function: p2-start-glue

Runtime: Python 3.11  
Trigger: S3 ObjectCreated on raw/*.csv

Responsibilities:
- Parse S3 event
- Start Glue job dynamically

Environment variables:
- GLUE_JOB_NAME
- OUT_PREFIX
- BUCKET_NAME

---

## 7. Lambda Function: p2-notify-teams

Runtime: Python 3.11  
Trigger: S3 ObjectCreated on harmonized/_status/*.json

Responsibilities:
- Read status JSON
- Send Teams notification

Environment variable:
- TEAMS_WEBHOOK_URL

---

## 8. CloudWatch

- Lambda logs stored in /aws/lambda/*
- Glue logs stored in CloudWatch for ETL debugging

---

## 9. How to Run

Upload CSV to raw/ and monitor Glue, S3, and Teams.

---

## 10. Conclusion

The solution is fully automated, serverless, and compliant with all project requirements.
