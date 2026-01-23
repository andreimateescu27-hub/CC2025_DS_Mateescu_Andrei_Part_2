require("dotenv").config();
const serverless = require("serverless-http");
const express = require("express");
const jwt = require("jsonwebtoken");
const jwksClient = require("jwks-rsa");

// IMPORTANT: comes from the Layer you added
const { S3Client, GetObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");

const app = express();
app.use(express.json());

// ---------- Config ----------
const REGION = process.env.COGNITO_REGION;
const USER_POOL_ID = process.env.COGNITO_USER_POOL_ID;
const CLIENT_ID = process.env.COGNITO_CLIENT_ID;

const DATA_BUCKET = process.env.DATA_BUCKET || "cc-bigbucket-assigment2";
const DATA_PREFIX = process.env.DATA_PREFIX || "harmonized/latest/"; // must end with /

if (!REGION || !USER_POOL_ID) {
    console.error("Missing COGNITO_REGION or COGNITO_USER_POOL_ID");
}

// ---------- S3 client ----------
const s3 = new S3Client({});

// Convert stream to string (GetObject body is a stream)
async function streamToString(stream) {
    return await new Promise((resolve, reject) => {
        const chunks = [];
        stream.on("data", (chunk) => chunks.push(chunk));
        stream.on("error", reject);
        stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    });
}

async function getJsonFromS3(bucket, key) {
    const resp = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const text = await streamToString(resp.Body);
    return JSON.parse(text);
}

async function listDeviceJsonKeys(bucket, prefix) {
    const keys = [];
    let ContinuationToken = undefined;

    do {
        const resp = await s3.send(
            new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken })
        );

        for (const obj of resp.Contents || []) {
            if (!obj.Key) continue;
            if (obj.Key.endsWith(".json") && obj.Key.includes("device-")) {
                keys.push(obj.Key);
            }
        }

        ContinuationToken = resp.IsTruncated ? resp.NextContinuationToken : undefined;
    } while (ContinuationToken);

    return keys;
}

// ---------- Cognito JWKS ----------
const client = jwksClient({
    jwksUri: `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}/.well-known/jwks.json`,
});

function getKey(header, callback) {
    client.getSigningKey(header.kid, function (err, key) {
        if (err) return callback(err);
        callback(null, key.getPublicKey());
    });
}

// ---------- Auth middleware ----------
function authenticateToken(req, res, next) {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) return res.status(401).json({ error: "Missing Authorization: Bearer <token>" });

    const issuer = `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`;

    jwt.verify(token, getKey, { algorithms: ["RS256"], issuer }, (err, decoded) => {
        if (err) return res.status(401).json({ error: "Invalid or expired token" });

        if (
            CLIENT_ID &&
            ((decoded.client_id && decoded.client_id !== CLIENT_ID) ||
                (decoded.aud && decoded.aud !== CLIENT_ID))
        ) {
            return res.status(401).json({ error: "Token not issued for this client" });
        }

        const groups = decoded["cognito:groups"] || [];
        const role = groups.includes("admin")
            ? "admin"
            : groups.includes("user")
                ? "user"
                : "unknown";

        req.resolvedClaims = {
            role,
            device_id: decoded["custom:device_id"] || null,
        };
        next();
    });
}

// ---------- Routes ----------
app.get("/", (req, res) => {
    res.json({ message: "OK - backend running" });
});

app.get("/api/profile", authenticateToken, (req, res) => {
    res.json(req.resolvedClaims);
});

app.get("/api/data", authenticateToken, async (req, res) => {
    const { role, device_id } = req.resolvedClaims;

    try {
        if (role === "admin") {
            const keys = await listDeviceJsonKeys(DATA_BUCKET, DATA_PREFIX);

            const results = [];
            for (const key of keys) {
                const json = await getJsonFromS3(DATA_BUCKET, key);
                results.push(json);
            }

            return res.json({
                role,
                bucket: DATA_BUCKET,
                prefix: DATA_PREFIX,
                count: results.length,
                data: results,
            });
        }

        if (role === "user") {
            if (!device_id) return res.status(403).json({ error: "No device_id associated with this account" });

            const key = `${DATA_PREFIX}device-${device_id}.json`;
            const json = await getJsonFromS3(DATA_BUCKET, key);

            return res.json({
                role,
                device_id,
                bucket: DATA_BUCKET,
                key,
                data: json,
            });
        }

        return res.status(403).json({ error: "Insufficient permissions" });
    } catch (e) {
        console.error("Error reading S3:", e);

        return res.status(500).json({
            error: "Failed to read device data from S3",
            details: e.message || "unknown",
        });
    }
});

// Export Lambda handler
module.exports.handler = serverless(app);
