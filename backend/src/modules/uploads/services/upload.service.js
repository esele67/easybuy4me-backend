import cloudinary from "../../../config/cloudinary.js";

const uploadToCloudinary = (file, folder) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `easybuy4me/${folder}`,
        resource_type: "auto",
        unique_filename: true,
        overwrite: false
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format,
          resourceType: result.resource_type,
          bytes: result.bytes
        });
      }
    );

    uploadStream.end(file.buffer);
  });
};

// Profile pictures go to exactly "users/profiles" (not under "easybuy4me/").
export const PROFILE_PICTURE_FOLDER = "users/profiles";

export const uploadProfileImage = (file, publicId) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: PROFILE_PICTURE_FOLDER,
        public_id: publicId,
        resource_type: "image",
        overwrite: false,
        // Cloudinary decodes the file and refuses anything that is not one of these.
        allowed_formats: ["jpg", "png", "webp"],
        // Store a sensibly sized copy rather than the full camera original.
        transformation: [{ width: 800, height: 800, crop: "limit" }]
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id
        });
      }
    );

    uploadStream.end(file.buffer);
  });
};

// "not found" counts as success: the image is already gone.
export const deleteCloudinaryImage = async (publicId) => {
  const response = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true
  });

  if (response?.result !== "ok" && response?.result !== "not found") {
    throw new Error("Cloudinary did not delete the image");
  }
};

export default uploadToCloudinary;