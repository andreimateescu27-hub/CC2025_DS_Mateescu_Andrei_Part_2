import sys
import json
from datetime import datetime, timezone

import boto3
from awsglue.utils import getResolvedOptions
from pyspark.sql import SparkSession
from pyspark.sql.functions import col

args = getResolvedOptions(sys.argv, ["JOB_NAME", "BUCKET", "RAW_KEY", "OUT_PREFIX"])

bucket = args["BUCKET"]
raw_key = args["RAW_KEY"]
out_prefix = args["OUT_PREFIX"]

spark = SparkSession.builder.getOrCreate()
s3 = boto3.client("s3")

run_ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
status_key = f"{out_prefix}/_status/run-{run_ts}.json"

required_cols = {"device_id", "timestamp"}
validation_errors = []

try:
    # Read CSV from S3 using s3a://
    s3_path = f"s3a://{bucket}/{raw_key}"
    df = spark.read.option("header", "true").csv(s3_path)

    cols = set(df.columns)
    missing = required_cols - cols
    if missing:
        validation_errors.append(f"Missing required columns: {sorted(list(missing))}")

    if "device_id" in cols:
        if df.filter(col("device_id").isNull() | (col("device_id") == "")).count() > 0:
            validation_errors.append("device_id contains empty values")
    if "timestamp" in cols:
        if df.filter(col("timestamp").isNull() | (col("timestamp") == "")).count() > 0:
            validation_errors.append("timestamp contains empty values")

    if validation_errors:
        payload = {
            "status": "failed",
            "raw_key": raw_key,
            "run_timestamp": run_ts,
            "errors": validation_errors,
        }
        s3.put_object(
            Bucket=bucket,
            Key=status_key,
            Body=json.dumps(payload, indent=2).encode("utf-8"),
            ContentType="application/json",
        )
        sys.exit(0)

    device_ids = [r["device_id"] for r in df.select("device_id").distinct().collect()]
    device_ids = sorted([d for d in device_ids if d is not None and d != ""])

    time_min = df.agg({"timestamp": "min"}).collect()[0][0]
    time_max = df.agg({"timestamp": "max"}).collect()[0][0]

    record_fields = [c for c in ["timestamp", "kwh", "location"] if c in df.columns]

    for device_id in device_ids:
        ddf = df.filter(col("device_id") == device_id).select(*record_fields)

        records = [row.asDict(recursive=True) for row in ddf.collect()]

        summary = {}
        if "kwh" in df.columns:
            # spark returns strings for CSV; cast to double for summary
            kwh_df = df.filter(col("device_id") == device_id).select(col("kwh").cast("double").alias("kwh"))
            total_kwh = kwh_df.agg({"kwh": "sum"}).collect()[0][0]
            avg_kwh = kwh_df.agg({"kwh": "avg"}).collect()[0][0]
            if total_kwh is not None:
                summary["total_kwh"] = float(total_kwh)
            if avg_kwh is not None:
                summary["avg_kwh"] = float(avg_kwh)

        out = {
            "device_id": device_id,
            "generation_timestamp": run_ts,
            "time_window": {"from": time_min, "to": time_max},
            "records": records,
        }
        if summary:
            out["summary"] = summary

        body = json.dumps(out, indent=2).encode("utf-8")
        latest_key = f"{out_prefix}/latest/device-{device_id}.json"
        hist_key = f"{out_prefix}/by-timestamp/{run_ts}/device-{device_id}.json"

        s3.put_object(Bucket=bucket, Key=latest_key, Body=body, ContentType="application/json")
        s3.put_object(Bucket=bucket, Key=hist_key, Body=body, ContentType="application/json")

    payload = {
        "status": "success",
        "raw_key": raw_key,
        "run_timestamp": run_ts,
        "devices": device_ids,
        "outputs": {
            "latest_prefix": f"{out_prefix}/latest/",
            "history_prefix": f"{out_prefix}/by-timestamp/{run_ts}/",
        },
    }
    s3.put_object(
        Bucket=bucket,
        Key=status_key,
        Body=json.dumps(payload, indent=2).encode("utf-8"),
        ContentType="application/json",
    )

except Exception as e:
    payload = {
        "status": "failed",
        "raw_key": raw_key,
        "run_timestamp": run_ts,
        "errors": [repr(e)],
    }
    s3.put_object(
        Bucket=bucket,
        Key=status_key,
        Body=json.dumps(payload, indent=2).encode("utf-8"),
        ContentType="application/json",
    )
    raise
