
import ApiError from "../utils/ApiError.js";

export default function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, "You are not permitted to perform this action"));
    }

    next();
  };
}
