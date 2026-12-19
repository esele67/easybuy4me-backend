import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import { purchasingGroupIdSchema } from "../validators/purchasing-group.validator.js";
import * as detailsService from "../services/group-details.service.js";

export const getGroupDetails = asyncHandler(async (req, res) => {
  const result = purchasingGroupIdSchema.safeParse(req.params);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);

  const data = await detailsService.getGroupDetails(result.data.id, req.user);

  res.json({ success: true, message: "Group details retrieved successfully.", data });
});

export const getLedGroups = asyncHandler(async (req, res) => {
  const groups = await detailsService.listLedGroups(req.user.id);

  res.json({ success: true, message: "Led groups retrieved successfully.", data: { groups } });
});