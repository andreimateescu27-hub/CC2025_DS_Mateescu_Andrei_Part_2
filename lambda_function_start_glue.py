import os
import json
import urllib.parse
import boto3

glue = boto3.client("glue")

def lambda_handler(event, context):
    print("EVENT RECEIVED:")
    print(json.dumps(event, indent=2))

    glue_job = os.environ.get("GLUE_JOB_NAME")
    out_prefix = os.environ.get("OUT_PREFIX", "harmonized")
    bucket_lock = os.environ.get("BUCKET_NAME")

    if not glue_job:
        print("ERROR: GLUE_JOB_NAME env var missing")
        return {"ok": False, "error": "missing GLUE_JOB_NAME"}

    rec = event["Records"][0]
    bucket = rec["s3"]["bucket"]["name"]
    key = urllib.parse.unquote_plus(rec["s3"]["object"]["key"])

    print(f"S3 OBJECT: s3://{bucket}/{key}")

    if bucket_lock and bucket != bucket_lock:
        print(f"Bucket mismatch (got {bucket}, expected {bucket_lock}) - skipping")
        return {"ok": True, "skipped": True}

    if not key.startswith("raw/") or not key.lower().endswith(".csv"):
        print("Not a raw CSV - skipping")
        return {"ok": True, "skipped": True}

    print("STARTING GLUE JOB...")
    resp = glue.start_job_run(
        JobName=glue_job,
        Arguments={
            "--BUCKET": bucket,
            "--RAW_KEY": key,
            "--OUT_PREFIX": out_prefix
        }
    )
    print("GLUE STARTED:", resp["JobRunId"])
    return {"ok": True, "jobRunId": resp["JobRunId"]}
