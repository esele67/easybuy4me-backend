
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

export default uploadToCloudinary;
