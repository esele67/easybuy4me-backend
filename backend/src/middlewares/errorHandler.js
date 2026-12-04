
export default function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "An unexpected error occurred";

  if (err.name === "SequelizeUniqueConstraintError") {
    statusCode = 409;
    message = "A record with these details already exists";
  }

  if (err.name === "SequelizeValidationError") {
    statusCode = 400;
    message = err.errors?.[0]?.message || "Invalid data provided";
  }

  // Handle Multer file upload errors
  if (err.name === "MulterError") {
    statusCode = 400;

    if (err.code === "LIMIT_FILE_SIZE") {
      message = "File size must not exceed 5MB";
    } else {
      message = err.message || "File upload failed";
    }
  }

  if (statusCode >= 500) {
    console.error(err);
    message = "An unexpected error occurred";
  }

  res.status(statusCode).json({
    success: false,
    message
  });
}
