import { Router } from "express";
import authRoutes from "../modules/auth/routes/auth.routes.js";
import userRoutes from "../modules/users/routes/user.routes.js";
import productRoutes from "../modules/products/routes/product.routes.js";
import purchasingGroupRoutes from "../modules/purchasing-groups/routes/purchasing-group.routes.js";
import groupMemberRoutes from "../modules/group-members/routes/group-member.routes.js";
import contributionRoutes from "../modules/contributions/routes/contribution.routes.js";
import orderRoutes from "../modules/orders/routes/order.routes.js";
import deliveryRoutes from "../modules/deliveries/routes/delivery.routes.js";
import withdrawalRoutes from "../modules/withdrawals/routes/withdrawal.routes.js";
import reconciliationRoutes from "../modules/reconciliations/routes/reconciliation.routes.js";
import uploadRoutes from "../modules/uploads/routes/upload.routes.js";
import dashboardRoutes from "../modules/dashboard/routes/dashboard.routes.js";
import resolutionRoutes from "../modules/withdrawals/routes/resolution.routes.js";
import notificationRoutes from "../modules/notifications/routes/notification.routes.js";
import groupLeaderRoutes from "../modules/group-leader/routes/group-leader.routes.js";
import dataCleanupRoutes from "../modules/admin/routes/dataCleanup.routes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "EasyBuy4Me API is running",
    timestamp: new Date().toISOString()
  });
});

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/products", productRoutes);
router.use("/purchasing-groups", purchasingGroupRoutes);
router.use("/group-members", groupMemberRoutes);
router.use("/contributions", contributionRoutes);
router.use("/orders", orderRoutes);
router.use("/deliveries", deliveryRoutes);
router.use("/withdrawals", withdrawalRoutes);
router.use("/reconciliations", reconciliationRoutes);
router.use("/uploads", uploadRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationRoutes);
router.use("/withdrawal-resolutions", resolutionRoutes);
router.use("/group-leader", groupLeaderRoutes);
router.use("/admin/data-management", dataCleanupRoutes);

export default router;