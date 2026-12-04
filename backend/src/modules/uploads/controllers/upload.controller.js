
import ApiError from "../../../utils/ApiError.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import uploadToCloudinary from "../services/upload.service.js";

const uploadFolders = {
  profile: "users/profiles",
  product: "products/images",
  group: "groups/images",
  deliveryProof: "deliveries/proof",
  support: "support/attachments"
};

const uploadFile = (type) =>
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, "Please select a file to upload");
    }

    const folder = uploadFolders[type];

    if (!folder) {
      throw new ApiError(400, "Invalid upload category");
    }

    const uploadedFile = await uploadToCloudinary(req.file, folder);

    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      data: {
        ...uploadedFile,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype
      }
    });
  });

export const uploadProfilePhoto = uploadFile("profile");
export const uploadProductImage = uploadFile("product");
export const uploadGroupImage = uploadFile("group");
export const uploadDeliveryProof = uploadFile("deliveryProof");
export const uploadSupportAttachment = uploadFile("support");
