// GENERATED from common/ui-contract.json by common/generate-ui-contract.mjs. Do not edit.
module.exports = {
  "limits": {
    "usernameSignUp": {
      "min": 3,
      "max": 30,
      "counter": true,
      "pattern": "^[a-z0-9._-]+$"
    },
    "usernameSignIn": {
      "min": 1,
      "max": 30,
      "counter": false
    },
    "passwordSignUp": {
      "min": 6,
      "max": 72,
      "counter": true,
      "unit": "utf8Bytes"
    },
    "displayName": {
      "min": 1,
      "max": 50,
      "counter": true
    },
    "groupName": {
      "min": 1,
      "max": 60,
      "counter": true
    },
    "taskTitle": {
      "min": 1,
      "max": 200,
      "counter": true
    },
    "prayerMessage": {
      "min": 1,
      "max": 500,
      "counter": true
    },
    "inviteCode": {
      "min": 1,
      "max": 8,
      "counter": false
    }
  },
  "values": {
    "counterThreshold": 0.8,
    "avatarMaxBytes": 5242880,
    "avatarMaxEdge": 800,
    "avatarJpegQuality": 85,
    "requestTimeoutSeconds": 60,
    "slowRequestNoticeSeconds": 8
  }
};
