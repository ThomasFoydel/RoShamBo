const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3')

const storage = new S3Client({
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  region: process.env.AWS_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
})

const bucket = 'roshambo'

module.exports = {
  upload: (key, body, contentType) =>
    storage.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    ),
  download: (key) => storage.send(new GetObjectCommand({ Bucket: bucket, Key: key })),
  delete: (key) => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })),
}
