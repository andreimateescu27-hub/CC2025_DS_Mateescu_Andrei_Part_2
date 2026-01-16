import json
import os
import urllib.parse
import urllib.request

import boto3

s3 = boto3.client("s3")
TEAMS_WEBHOOK_URL = os.environ["TEAMS_WEBHOOK_URL"]

def post_to_teams(text: str):
    payload = {"text": text}
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        TEAMS_WEBHOOK_URL,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        resp.read()

def lambda_handler(event, context):
    # S3 put event
    rec = event["Records"][0]
    bucket = rec["s3"]["bucket"]["name"]
    key = urllib.parse.unquote_plus(rec["s3"]["object"]["key"])

    if not key.startswith("harmonized/_status/") or not key.endswith(".json"):
        return {"ok": True, "skipped": True, "reason": "not a status json"}

    obj = s3.get_object(Bucket=bucket, Key=key)
    status = json.loads(obj["Body"].read().decode("utf-8"))

    run_ts = status.get("run_timestamp", "unknown")
    raw_key = status.get("raw_key", "unknown")
    st = status.get("status", "unknown")

    if st == "success":
        devices = status.get("devices", [])
        msg = (
            f"✅ ETL SUCCESS\n"
            f"- Run: {run_ts}\n"
            f"- Input: s3://{bucket}/{raw_key}\n"
            f"- Devices: {devices}\n"
            f"- Status file: s3://{bucket}/{key}"
        )
    else:
        errors = status.get("errors", [])
        msg = (
            f"❌ ETL FAILED\n"
            f"- Run: {run_ts}\n"
            f"- Input: s3://{bucket}/{raw_key}\n"
            f"- Errors: {errors}\n"
            f"- Status file: s3://{bucket}/{key}"
        )

    post_to_teams(msg)
    return {"ok": True, "posted": True, "status": st}
