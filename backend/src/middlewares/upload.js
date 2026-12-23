import multer from "multer";
import ApiError from "../utils/ApiError.js";

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
];

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return callback(
        new ApiError(400, "Only JPEG, PNG, WEBP images and PDF files are allowed")
      );
    }

    callback(null, true);
  }
});

// ---------------------------------------------------------------------------
// Profile pictures: images only (no PDF), one file in the "picture" field.
// ---------------------------------------------------------------------------
const PROFILE_PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PROFILE_PICTURE_TYPE_MESSAGE = "Only JPEG, PNG and WEBP images are allowed";

const profilePicture = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, callback) => {
    if (!PROFILE_PICTURE_TYPES.includes(file.mimetype)) {
      return callback(new ApiError(400, PROFILE_PICTURE_TYPE_MESSAGE));
    }

    callback(null, true);
  }
}).single("picture");

// The type sent by the browser can be faked, so check the file's first bytes.
function isRealImage(buffer) {
  const isJpeg =
    buffer.length > 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  const isPng =
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );

  const isWebp =
    buffer.length > 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  return isJpeg || isPng || isWebp;
}

export function receiveProfilePicture(req, res, next) {
  profilePicture(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      return next(
        error.code === "LIMIT_FILE_SIZE"
          ? new ApiError(413, "The picture must be 5 MB or smaller")
          : new ApiError(400, "Upload one picture in the \"picture\" field")
      );
    }

    // Our own type error, or a badly formed multipart request.
    if (error) {
      return next(
        error instanceof ApiError
          ? error
          : new ApiError(400, "The upload could not be read. Please try again.")
      );
    }

    if (!req.file) {
      return next(new ApiError(400, "Please choose a picture to upload"));
    }

    if (!isRealImage(req.file.buffer)) {
      return next(new ApiError(400, PROFILE_PICTURE_TYPE_MESSAGE));
    }

    next();
  });
}

export default upload;