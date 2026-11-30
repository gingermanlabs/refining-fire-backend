// The R2 bucket that holds profile photos
const { randomBytes } = require('crypto');
const { S3Client, DeleteObjectCommand, CopyObjectCommand } = require('@aws-sdk/client-s3');

const s3 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const avatarKey = userId => `avatars/${userId}.jpg`;

async function deleteAvatar(userId) {
  await s3.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: avatarKey(userId) }));
}

// A reported photo is copied, because uploads overwrite it and deleting the account removes it.
// The bucket is public, so the copy gets a name that can't be guessed. Returns null on failure:
// a report must be accepted even if the photo can't be copied.
async function copyAvatarForReport(userId) {
  const key = `reports/${randomBytes(24).toString('hex')}.jpg`;
  try {
    await s3.send(new CopyObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      CopySource: `${process.env.R2_BUCKET_NAME}/${avatarKey(userId)}`,
      Key: key,
    }), { abortSignal: AbortSignal.timeout(8000) });
    return key;
  } catch (err) {
    console.error(`[report] photo copy failed ${err.name}`);
    return null;
  }
}

module.exports = { s3, avatarKey, deleteAvatar, copyAvatarForReport };
