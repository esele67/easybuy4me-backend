// ---------- Helpers ----------
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (name) => ({ content: { "application/json": { schema: ref(name) } } });
const str = (extra = {}) => ({ type: "string", ...extra });
const int = (extra = {}) => ({ type: "integer", minimum: 1, ...extra });
const obj = (required, properties) => ({ type: "object", required, properties });
const query = (name, description, schema) => ({ name, in: "query", description, schema });
const pathParam = (name, description) => ({ name, in: "path", required: true, description, schema: int() });
const idParam = (description) => [pathParam("id", description)];

// Each response is "description" or ["description", "SchemaName"]
const toResponses = (list) =>
  Object.fromEntries(
    Object.entries(list).map(([code, value]) => {
      const [description, schema] = [].concat(value);
      return [code, { description, ...(schema && json(schema)) }];
    })
  );

const op = (tag, summary, description, { auth = true, params, body, res }) => ({
  tags: [tag],
  summary,
  description,
  ...(auth && { security: [{ bearerAuth: [] }] }),
  ...(params && { parameters: params }),
  ...(body && { requestBody: { required: true, ...json(body) } }),
  responses: toResponses(res)
});

const uploadOp = (summary, description, restricted = false) => ({
  tags: ["Uploads"],
  summary,
  description,
  security: [{ bearerAuth: [] }],
  requestBody: {
    required: true,
    content: {
      "multipart/form-data": {
        schema: obj(["file"], { file: str({ format: "binary" }) })
      }
    }
  },
  responses: toResponses({
    201: "File uploaded successfully.",
    400: "Invalid file or upload request.",
    ...(restricted ? ADMIN : AUTH)
  })
});

// ---------- Shared values ----------
const UNITS = ["piece", "bag", "kg", "litre", "carton", "jerrycan", "pack", "set", "bundle", "crate"];
const PRODUCT_STATUSES = ["active", "inactive"];
const ROLES = ["member", "group_leader", "cooperative_manager", "admin", "super_admin", "delivery_agent"];
const AUTH = { 401: "Authentication required" };
const ADMIN = { ...AUTH, 403: "Insufficient permissions" };

const amount = {
  oneOf: [
    { type: "number", exclusiveMinimum: 0 },
    str({ pattern: "^\\d{1,12}(\\.\\d{1,2})?$" })
  ]
};
const date = str({ format: "date", nullable: true });
const paymentMethods = ["bank_transfer", "cash", "pos", "other"];
const PAGINATION = [
  query("page", "Page number", int({ default: 1 })),
  query("limit", "Items per page (maximum 100)", int({ maximum: 100, default: 20 }))
];

const emailField = str({ format: "email", maxLength: 190, example: "john@example.com" });
const passwordField = (minLength) =>
  str({ minLength, maxLength: 128, format: "password", example: "Password123" });

const productProps = (examples = {}) => {
  const eg = (key) => (key in examples ? { example: examples[key] } : {});
  return {
    name: str({ minLength: 2, maxLength: 190, ...eg("name") }),
    description: str({ nullable: true, ...eg("description") }),
    sku: str({ maxLength: 40, nullable: true, ...eg("sku") }),
    category: str({ maxLength: 100, nullable: true, ...eg("category") }),
    image_url: str({ format: "uri", maxLength: 500, nullable: true, ...eg("image_url") }),
    unit: str({ enum: UNITS, ...eg("unit") }),
    regular_price: { ...amount, ...eg("regular_price") }
  };
};

// ---------- Document ----------
const openapiDocument = {
  openapi: "3.0.3",

  info: {
    title: "EasyBuy4Me API",
    version: "1.0.0",
    description: `
REST API documentation for the EasyBuy4Me platform.

EasyBuy4Me is a group purchasing platform that allows users
to purchase products individually or collectively through
purchasing groups.

This API serves both the web and mobile applications.
    `,
    contact: { name: "EasyBuy4Me API Support" }
  },

  servers: [
    { url: "/api/v1", description: "Current API server" },
    { url: "http://localhost:5001/api/v1", description: "Local development server" }
  ],

  tags: [
    { name: "Health", description: "API health check" },
    { name: "Authentication", description: "Registration, login and authentication" },
    { name: "Users", description: "User account management" },
    { name: "Products", description: "Product catalogue management" },
    { name: "Purchasing Groups", description: "Purchasing group operations" },
    { name: "Group Members", description: "Group membership operations" },
    { name: "Contributions", description: "Member contributions and payment verification" },
    { name: "Orders", description: "Supplier order management" },
    { name: "Deliveries", description: "Delivery and goods management" },
    { name: "Withdrawals", description: "Withdrawal and replacement management" },
    { name: "Supplier Refunds", description: "Supplier refund records" },
    { name: "Reconciliations", description: "Order financial reconciliation" },
    { name: "Uploads", description: "Cloudinary file uploads" }
  ],

  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Enter your JWT access token."
      }
    },

    schemas: {
      SuccessResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: str({ example: "Request completed successfully" }),
          data: { type: "object", additionalProperties: true }
        }
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: str({ example: "Invalid data provided" })
        }
      },

      // ---------- Authentication and Users ----------
      RegisterRequest: obj(["full_name", "email", "password"], {
        full_name: str({ minLength: 2, maxLength: 150, example: "John Doe" }),
        email: emailField,
        phone: str({ maxLength: 20, example: "08012345678" }),
        password: passwordField(8)
      }),
      LoginRequest: obj(["email", "password"], {
        email: emailField,
        password: passwordField(1)
      }),
      RefreshTokenRequest: obj(["refreshToken"], {
        refreshToken: str({ example: "your_refresh_token" })
      }),
      UpdateUserRoleRequest: obj(["role"], {
        role: str({ enum: ROLES, example: "group_leader" })
      }),
      UpdateUserStatusRequest: obj(["status"], {
        status: str({ enum: ["active", "suspended"], example: "active" })
      }),

      // ---------- Products ----------
      ProductRequest: obj(
        ["name", "unit", "regular_price"],
        productProps({
          name: "Premium Rice",
          description: "High-quality premium rice",
          sku: "RICE-001",
          category: "Food",
          image_url: "https://example.com/rice.jpg",
          unit: "bag",
          regular_price: "75000.00"
        })
      ),
      UpdateProductRequest: { type: "object", minProperties: 1, properties: productProps() },
      UpdateProductStatusRequest: obj(["status"], {
        status: str({ enum: PRODUCT_STATUSES, example: "active" })
      }),

      // ---------- Purchasing Groups ----------
      PurchasingGroupRequest: obj(["name", "product_id", "bulk_price", "target_quantity"], {
        name: str({ minLength: 2, maxLength: 190, example: "December Rice Purchase" }),
        description: str({ nullable: true }),
        product_id: int({ example: 1 }),
        bulk_price: amount,
        target_quantity: int({ example: 50 }),
        max_units_per_member: int({ default: 1 }),
        contribution_mode: str({ enum: ["flexible", "scheduled", "suggested"], default: "flexible" }),
        installment_amount: { ...amount, nullable: true },
        installment_frequency: str({ enum: ["weekly", "biweekly", "monthly"], nullable: true }),
        schedule_start_date: date,
        payment_deadline: date,
        withdrawal_cutoff_date: date,
        expected_delivery_date: date,
        withdrawals_allowed: { type: "boolean", default: true },
        replacement_period_days: { type: "integer", minimum: 0, maximum: 365, default: 0 }
      }),
      CancelGroupRequest: obj(["reason"], {
        reason: str({ minLength: 5, maxLength: 500, example: "Supplier unable to fulfil the order." })
      }),

      // ---------- Group Members ----------
      JoinGroupRequest: obj(["quantity", "terms_accepted"], {
        quantity: int({ example: 2 }),
        terms_accepted: { type: "boolean", enum: [true], example: true }
      }),

      // ---------- Contributions ----------
      ContributionRequest: obj(["amount", "method", "payment_date"], {
        amount,
        method: str({ enum: paymentMethods }),
        reference: str({ maxLength: 80, nullable: true }),
        idempotency_key: str({ minLength: 1, maxLength: 64, nullable: true }),
        payment_date: str({ format: "date", example: "2026-11-30" }),
        notes: str({ maxLength: 500, nullable: true })
      }),
      RejectContributionRequest: obj(["rejection_reason"], {
        rejection_reason: str({ minLength: 3, maxLength: 300 })
      }),

      // ---------- Orders ----------
      CreateOrderRequest: obj(["supplier_name", "actual_total_cost", "pickup_location"], {
        supplier_name: str({ minLength: 2, maxLength: 190 }),
        supplier_contact: str({ maxLength: 190, nullable: true }),
        actual_total_cost: amount,
        pickup_location: str({ minLength: 3, maxLength: 300 }),
        reference: str({ maxLength: 30, nullable: true }),
        expected_delivery_date: date,
        choice_deadline: str({ format: "date-time", nullable: true }),
        notes: str({ maxLength: 500, nullable: true })
      }),
      UpdateOrderStatusRequest: obj(["status"], {
        status: str({ enum: ["processing", "shipped", "received", "completed", "cancelled"] })
      }),

      // ---------- Deliveries ----------
      ChooseDeliveryMethodRequest: obj(["method"], {
        method: str({ enum: ["pickup", "delivery"] }),
        delivery_address: str({ maxLength: 400, nullable: true, example: "12 Example Street, Abuja" }),
        recipient_phone: str({ minLength: 7, maxLength: 20, nullable: true, example: "08012345678" })
      }),
      GoodsReceivedRequest: obj(["quantity_received", "quantity_damaged"], {
        quantity_received: int({ minimum: 0 }),
        quantity_damaged: int({ minimum: 0 })
      }),
      DeliveryAdjustmentRequest: obj(["type", "quantity"], {
        type: str({ enum: ["replacement_for_damaged", "replacement_for_missing", "refund_for_damaged", "refund_for_missing"] }),
        quantity: int(),
        refund_amount: { ...amount, default: 0 },
        member_refund_amount: { ...amount, default: 0 },
        supplier_reference: str({ maxLength: 100, nullable: true }),
        notes: str({ maxLength: 500, nullable: true })
      }),
      MemberRefundRequest: obj(["amount", "method", "payment_date"], {
        amount,
        method: str({ enum: paymentMethods }),
        reference: str({ maxLength: 80, nullable: true }),
        payment_date: str({ format: "date" }),
        notes: str({ maxLength: 500, nullable: true })
      }),
      DeliveryFeeRequest: obj(["delivery_fee"], {
        delivery_fee: {
          oneOf: [{ type: "number", minimum: 0 }, str({ pattern: "^\\d{1,12}(\\.\\d{1,2})?$" })]
        }
      }),
      ConfirmDeliveryFeeRequest: obj(["reference"], {
        reference: str({ minLength: 2, maxLength: 80 })
      }),
      AssignDeliveryAgentRequest: obj(["agent_id"], { agent_id: int() }),
      UpdateDeliveryStatusRequest: obj(["status"], {
        status: str({ enum: ["ready", "out_for_delivery", "completed"] })
      }),

      // ---------- Withdrawals ----------
      WithdrawalRequest: obj(["membership_id"], {
        membership_id: int(),
        reason: str({ maxLength: 1000, nullable: true })
      }),
      ReviewWithdrawalRequest: obj(["decision"], {
        decision: str({ enum: ["approve", "reject"] }),
        decision_note: str({ maxLength: 1000, nullable: true })
      }),
      ExtendReplacementRequest: obj(["extension_days"], {
        extension_days: int({ maximum: 30 }),
        extension_note: str({ maxLength: 1000, nullable: true })
      }),
      JoinReplacementRequest: obj(["terms_accepted"], {
        terms_accepted: { type: "boolean", enum: [true] }
      }),

      // ---------- Supplier Refunds ----------
      SupplierRefundRequest: obj(["amount", "method", "received_at"], {
        delivery_adjustment_id: int({ nullable: true }),
        amount,
        method: str({ enum: paymentMethods }),
        reference: str({ maxLength: 100, nullable: true }),
        received_at: str({ format: "date" }),
        notes: str({ maxLength: 500, nullable: true })
      }),

      // ---------- Reconciliations ----------
      FinalizeReconciliationRequest: {
        type: "object",
        properties: { notes: str({ maxLength: 1000, nullable: true }) }
      }
    }
  },

  paths: {
    // ========== HEALTH ==========
    "/health": {
      get: {
        tags: ["Health"],
        summary: "API health check",
        description: "Check whether the EasyBuy4Me API is running.",
        security: [],
        responses: {
          200: { description: "API is healthy." }
        }
      }
    },

    // ========== AUTHENTICATION ==========
    "/auth/register": {
      post: op("Authentication", "Register a new user", "Creates a new EasyBuy4Me user account.", {
        auth: false,
        body: "RegisterRequest",
        res: {
          201: ["Account created successfully", "SuccessResponse"],
          400: ["Validation error", "ErrorResponse"],
          409: ["Account already exists", "ErrorResponse"]
        }
      })
    },
    "/auth/login": {
      post: op("Authentication", "Login user", "Authenticates a user and returns authentication tokens.", {
        auth: false,
        body: "LoginRequest",
        res: {
          200: ["Login successful", "SuccessResponse"],
          400: "Invalid request data",
          401: "Invalid login credentials"
        }
      })
    },
    "/auth/refresh": {
      post: op("Authentication", "Refresh access token", "Uses a refresh token to obtain a new access token.", {
        auth: false,
        body: "RefreshTokenRequest",
        res: {
          200: "Token refreshed successfully",
          400: "Invalid request data",
          401: "Invalid or expired refresh token"
        }
      })
    },
    "/auth/logout": {
      post: op("Authentication", "Logout user", "Logs out the authenticated user. Discard the access and refresh tokens after logout.", {
        res: { 200: "Logged out successfully", ...AUTH }
      })
    },
    "/auth/me": {
      get: op("Authentication", "Get current user", "Returns the profile of the currently authenticated user.", {
        res: { 200: "Current user retrieved successfully", ...AUTH }
      })
    },

    // ========== USERS ==========
    "/users": {
      get: op("Users", "Get all users", "Retrieves users. Restricted to admin and super_admin roles.", {
        res: { 200: ["Users retrieved successfully", "SuccessResponse"], ...ADMIN }
      })
    },
    "/users/{id}/role": {
      patch: op("Users", "Update user role", "Changes a user's role. Restricted to admin and super_admin roles.", {
        params: idParam("User ID"),
        body: "UpdateUserRoleRequest",
        res: { 200: "User role updated successfully", 400: "Invalid role or request data", ...ADMIN, 404: "User not found" }
      })
    },
    "/users/{id}/status": {
      patch: op("Users", "Update user account status", "Activates or suspends a user account. Restricted to admin and super_admin roles.", {
        params: idParam("User ID"),
        body: "UpdateUserStatusRequest",
        res: { 200: "User status updated successfully", 400: "Invalid status", ...ADMIN, 404: "User not found" }
      })
    },

    // ========== PRODUCTS ==========
    "/products": {
      get: op("Products", "Get all products", "Retrieves the product catalogue with pagination and filtering options.", {
        params: [
          query("page", "Page number", int({ default: 1 })),
          query("limit", "Number of products per page (maximum 100)", int({ maximum: 100, default: 20 })),
          query("search", "Search products by text", str({ default: "" })),
          query("category", "Filter by product category", str()),
          query("unit", "Filter by product unit", str({ enum: UNITS })),
          query("status", "Filter by product status", str({ enum: PRODUCT_STATUSES }))
        ],
        res: { 200: ["Products retrieved successfully", "SuccessResponse"], ...AUTH }
      }),
      post: op("Products", "Create a product", "Creates a new product. Restricted to admin and super_admin roles.", {
        body: "ProductRequest",
        res: { 201: "Product created successfully", 400: "Invalid product information", ...ADMIN, 409: "Product already exists" }
      })
    },
    "/products/{id}": {
      get: op("Products", "Get product by ID", "Retrieves a single product using its ID.", {
        params: idParam("Product ID"),
        res: { 200: "Product retrieved successfully", ...AUTH, 404: "Product not found" }
      }),
      patch: op("Products", "Update product", "Updates product information. Restricted to admin and super_admin roles. At least one field must be provided.", {
        params: idParam("Product ID"),
        body: "UpdateProductRequest",
        res: { 200: "Product updated successfully", 400: "Invalid product information", ...ADMIN, 404: "Product not found" }
      })
    },
    "/products/{id}/status": {
      patch: op("Products", "Activate or deactivate product", "Changes a product's status. Restricted to admin and super_admin roles.", {
        params: idParam("Product ID"),
        body: "UpdateProductStatusRequest",
        res: { 200: "Product status updated successfully", 400: "Invalid product status", ...ADMIN, 404: "Product not found" }
      })
    },

    // ========== PURCHASING GROUPS ==========
    "/purchasing-groups": {
      get: op("Purchasing Groups", "Get purchasing groups", "Retrieves purchasing groups with pagination and optional filtering.", {
        params: [
          ...PAGINATION,
          query("search", "Search purchasing groups", str({ default: "" })),
          query("status", "Filter by group status", str({ enum: ["open", "ordered", "completed", "cancelled"] })),
          query("product_id", "Filter by product ID", int())
        ],
        res: { 200: ["Purchasing groups retrieved successfully", "SuccessResponse"], ...AUTH }
      }),
      post: op("Purchasing Groups", "Create purchasing group", "Creates a purchasing group. Scheduled contributions require an installment amount, frequency and schedule start date.", {
        body: "PurchasingGroupRequest",
        res: { 201: ["Purchasing group created successfully", "SuccessResponse"], 400: ["Invalid group information", "ErrorResponse"], ...AUTH }
      })
    },
    "/purchasing-groups/{id}": {
      get: op("Purchasing Groups", "Get purchasing group", "Retrieves a purchasing group by ID.", {
        params: idParam("Purchasing group ID"),
        res: { 200: ["Purchasing group retrieved successfully", "SuccessResponse"], ...AUTH, 404: "Purchasing group not found" }
      })
    },
    "/purchasing-groups/{id}/cancel": {
      patch: op("Purchasing Groups", "Cancel purchasing group", "Cancels a purchasing group. Restricted to admin and super_admin roles.", {
        params: idParam("Purchasing group ID"),
        body: "CancelGroupRequest",
        res: { 200: ["Purchasing group cancelled successfully", "SuccessResponse"], 400: "Invalid cancellation reason", ...ADMIN, 404: "Purchasing group not found" }
      })
    },

    // ========== GROUP MEMBERS ==========
    "/group-members/me": {
      get: op("Group Members", "Get my memberships", "Retrieves the authenticated user's purchasing group memberships.", {
        res: { 200: ["Your group memberships retrieved successfully", "SuccessResponse"], ...AUTH }
      })
    },
    "/group-members/groups/{groupId}/join": {
      post: op("Group Members", "Join purchasing group", "Joins a purchasing group after accepting its terms.", {
        params: [pathParam("groupId", "Purchasing group ID")],
        body: "JoinGroupRequest",
        res: { 201: ["You have successfully joined the purchasing group", "SuccessResponse"], 400: "Invalid membership information", ...AUTH }
      })
    },
    "/group-members/groups/{groupId}": {
      get: op("Group Members", "Get group members", "Retrieves the members of a purchasing group.", {
        params: [pathParam("groupId", "Purchasing group ID")],
        res: { 200: ["Group members retrieved successfully", "SuccessResponse"], ...AUTH, 404: "Purchasing group not found" }
      })
    },

    // ========== CONTRIBUTIONS ==========
    "/contributions/me": {
      get: op("Contributions", "Get my contributions", "Retrieves the authenticated user's contributions with optional status filtering.", {
        params: [
          ...PAGINATION,
          query("status", "Filter by contribution status", str({ enum: ["pending", "confirmed", "rejected"] }))
        ],
        res: { 200: ["Your contributions retrieved successfully", "SuccessResponse"], ...AUTH }
      })
    },
    "/contributions/memberships/{membershipId}": {
      post: op("Contributions", "Submit a contribution", "Submits a payment against a group membership. The payment remains pending until verified by an administrator.", {
        params: [pathParam("membershipId", "Group membership ID")],
        body: "ContributionRequest",
        res: { 201: ["Payment submitted and pending admin verification", "SuccessResponse"], 400: "Invalid payment information", ...AUTH }
      })
    },
    "/contributions/pending": {
      get: op("Contributions", "Get pending contributions", "Retrieves contributions awaiting verification. Restricted to admin and super_admin roles.", {
        params: PAGINATION,
        res: { 200: ["Pending contributions retrieved successfully", "SuccessResponse"], ...ADMIN }
      })
    },
    "/contributions/{id}/verify": {
      patch: op("Contributions", "Verify contribution", "Confirms a submitted contribution. Restricted to admin and super_admin roles.", {
        params: idParam("Contribution ID"),
        res: { 200: ["Contribution verified successfully", "SuccessResponse"], ...ADMIN, 404: "Contribution not found" }
      })
    },
    "/contributions/{id}/reject": {
      patch: op("Contributions", "Reject contribution", "Rejects a submitted contribution with a reason. Restricted to admin and super_admin roles.", {
        params: idParam("Contribution ID"),
        body: "RejectContributionRequest",
        res: { 200: ["Contribution rejected successfully", "SuccessResponse"], 400: "Invalid rejection reason", ...ADMIN, 404: "Contribution not found" }
      })
    },

    // ========== ORDERS ==========
    "/orders": {
      get: op("Orders", "Get all orders", "Retrieves supplier orders with pagination and optional status filtering. Restricted to admin and super_admin roles.", {
        params: [
          ...PAGINATION,
          query("status", "Filter by order status", str({ enum: ["placed", "processing", "shipped", "received", "completed", "cancelled"] }))
        ],
        res: { 200: ["Orders retrieved successfully", "SuccessResponse"], ...ADMIN }
      })
    },
    "/orders/groups/{groupId}": {
      post: op("Orders", "Create supplier order", "Creates a supplier order for a purchasing group. Restricted to admin and super_admin roles.", {
        params: [pathParam("groupId", "Purchasing group ID")],
        body: "CreateOrderRequest",
        res: { 201: ["Supplier order created successfully", "SuccessResponse"], 400: "Invalid order information", ...ADMIN }
      })
    },
    "/orders/{id}": {
      get: op("Orders", "Get order", "Retrieves a supplier order by ID. Restricted to admin and super_admin roles.", {
        params: idParam("Order ID"),
        res: { 200: ["Order retrieved successfully", "SuccessResponse"], ...ADMIN, 404: "Order not found" }
      })
    },
    "/orders/{id}/status": {
      patch: op("Orders", "Update order status", "Updates a supplier order's status. Restricted to admin and super_admin roles.", {
        params: idParam("Order ID"),
        body: "UpdateOrderStatusRequest",
        res: { 200: ["Order status updated successfully", "SuccessResponse"], 400: "Invalid order status", ...ADMIN, 404: "Order not found" }
      })
    },

    // ========== DELIVERIES ==========
    "/deliveries/me": {
      get: op("Deliveries", "Get my deliveries", "Retrieves deliveries associated with the authenticated user.", {
        res: { 200: ["Your deliveries retrieved successfully", "SuccessResponse"], ...AUTH }
      })
    },
    "/deliveries/agent/me": {
      get: op("Deliveries", "Get assigned deliveries", "Retrieves deliveries assigned to the authenticated delivery agent. Restricted to delivery_agent role.", {
        res: { 200: ["Assigned deliveries retrieved successfully", "SuccessResponse"], ...AUTH, 403: "Insufficient permissions" }
      })
    },
    "/deliveries": {
      get: op("Deliveries", "Get all deliveries", "Retrieves deliveries with pagination and optional filtering. Restricted to admin and super_admin roles.", {
        params: [
          ...PAGINATION,
          query("status", "Filter by delivery status", str({ enum: ["pending", "ready", "out_for_delivery", "completed", "cancelled"] })),
          query("method", "Filter by delivery method", str({ enum: ["pickup", "delivery"] }))
        ],
        res: { 200: ["Deliveries retrieved successfully", "SuccessResponse"], ...ADMIN }
      })
    },
    "/deliveries/{id}": {
      get: op("Deliveries", "Get delivery", "Retrieves a delivery by ID. Accessible to members, group leaders, administrators and delivery agents, subject to ownership and access checks.", {
        params: idParam("Delivery ID"),
        res: { 200: ["Delivery retrieved successfully", "SuccessResponse"], ...AUTH, 403: "Insufficient permissions", 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/method": {
      patch: op("Deliveries", "Choose delivery method", "Saves a member's delivery preference. Restricted to member and group_leader roles. A delivery address and recipient phone are required when the method is delivery.", {
        params: idParam("Delivery ID"),
        body: "ChooseDeliveryMethodRequest",
        res: { 200: ["Delivery preference saved successfully", "SuccessResponse"], 400: "Invalid delivery preference", ...AUTH, 403: "Insufficient permissions", 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/goods-received": {
      patch: op("Deliveries", "Record goods received", "Records quantities received and damaged. Restricted to admin and super_admin roles.", {
        params: idParam("Delivery ID"),
        body: "GoodsReceivedRequest",
        res: { 200: ["Received goods recorded successfully", "SuccessResponse"], 400: "Invalid received quantities", ...ADMIN, 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/adjustments": {
      post: op("Deliveries", "Record delivery adjustment", "Records a supplier adjustment for missing or damaged goods. Restricted to admin and super_admin roles.", {
        params: idParam("Delivery ID"),
        body: "DeliveryAdjustmentRequest",
        res: { 200: ["Supplier adjustment recorded successfully", "SuccessResponse"], 400: "Invalid adjustment information", ...ADMIN, 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/adjustments/{adjustmentId}/member-refunds": {
      post: op("Deliveries", "Record member refund", "Records a refund payment to a member for a delivery adjustment. Restricted to admin and super_admin roles.", {
        params: [...idParam("Delivery ID"), pathParam("adjustmentId", "Delivery adjustment ID")],
        body: "MemberRefundRequest",
        res: { 200: ["Member refund recorded successfully", "SuccessResponse"], 400: "Invalid refund information", ...ADMIN, 404: "Adjustment not found" }
      })
    },
    "/deliveries/{id}/fee": {
      patch: op("Deliveries", "Update delivery fee", "Updates the delivery fee. Restricted to admin and super_admin roles.", {
        params: idParam("Delivery ID"),
        body: "DeliveryFeeRequest",
        res: { 200: ["Delivery fee updated successfully", "SuccessResponse"], 400: "Invalid delivery fee", ...ADMIN, 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/fee/confirm": {
      patch: op("Deliveries", "Confirm delivery fee payment", "Confirms a delivery fee payment using its payment reference. Restricted to admin and super_admin roles.", {
        params: idParam("Delivery ID"),
        body: "ConfirmDeliveryFeeRequest",
        res: { 200: ["Delivery fee payment confirmed", "SuccessResponse"], 400: "Invalid payment reference", ...ADMIN, 404: "Delivery not found" }
      })
    },
    "/deliveries/{id}/agent": {
      patch: op("Deliveries", "Assign delivery agent", "Assigns a delivery agent to a delivery. Restricted to admin and super_admin roles.", {
        params: idParam("Delivery ID"),
        body: "AssignDeliveryAgentRequest",
        res: { 200: ["Delivery agent assigned successfully", "SuccessResponse"], 400: "Invalid agent ID", ...ADMIN, 404: "Delivery or agent not found" }
      })
    },
    "/deliveries/{id}/status": {
      patch: op("Deliveries", "Update delivery status", "Updates delivery progress. Restricted to admin, super_admin and delivery_agent roles.", {
        params: idParam("Delivery ID"),
        body: "UpdateDeliveryStatusRequest",
        res: { 200: ["Delivery status updated successfully", "SuccessResponse"], 400: "Invalid delivery status", ...AUTH, 403: "Insufficient permissions", 404: "Delivery not found" }
      })
    },

    // ========== WITHDRAWALS ==========
    "/withdrawals": {
      get: op("Withdrawals", "Get withdrawal requests", "Retrieve withdrawal requests.", {
        params: [
          query("page", "Page number", int()),
          query("limit", "Results per page", int({ maximum: 100 })),
          query("status", "Filter by status", str({
            enum: ["requested", "rejected", "awaiting_replacement", "completed", "cancelled"]
          }))
        ],
        res: { 200: "Withdrawal requests retrieved successfully.", ...AUTH }
      }),
      post: op("Withdrawals", "Request withdrawal", "Submit a withdrawal request.", {
        body: "WithdrawalRequest",
        res: { 201: "Withdrawal request submitted successfully.", 400: "Invalid request", ...AUTH }
      })
    },
    "/withdrawals/me": {
      get: op("Withdrawals", "Get my withdrawals", "Retrieve your withdrawal requests.", {
        res: { 200: "Your withdrawal requests retrieved successfully.", ...AUTH }
      })
    },
    "/withdrawals/overdue": {
      get: op("Withdrawals", "Get overdue withdrawals", "Retrieve overdue replacement requests.", {
        res: { 200: "Overdue replacement requests retrieved successfully.", ...AUTH }
      })
    },
    "/withdrawals/{id}/review": {
      patch: op("Withdrawals", "Review withdrawal", "Approve or reject a withdrawal request.", {
        params: idParam("Withdrawal request ID"),
        body: "ReviewWithdrawalRequest",
        res: { 200: "Withdrawal request reviewed successfully.", 400: "Invalid request", ...AUTH }
      })
    },
    "/withdrawals/{id}/extend": {
      patch: op("Withdrawals", "Extend replacement deadline", "Extend the replacement period.", {
        params: idParam("Withdrawal request ID"),
        body: "ExtendReplacementRequest",
        res: { 200: "Replacement deadline extended successfully.", ...AUTH }
      })
    },
    "/withdrawals/{id}/replacement/join": {
      post: op("Withdrawals", "Join as replacement", "Join a group as a replacement member.", {
        params: idParam("Withdrawal request ID"),
        body: "JoinReplacementRequest",
        res: { 201: "You have successfully joined as a replacement member.", ...AUTH }
      })
    },

    // ========== SUPPLIER REFUNDS ==========
    "/supplier-refunds/orders/{orderId}": {
      post: op("Supplier Refunds", "Record supplier refund", "Record a refund received from a supplier.", {
        params: [pathParam("orderId", "Order ID")],
        body: "SupplierRefundRequest",
        res: { 201: "Supplier refund receipt recorded successfully.", ...AUTH }
      }),
      get: op("Supplier Refunds", "Get supplier refunds", "Retrieve supplier refund history for an order.", {
        params: [pathParam("orderId", "Order ID")],
        res: { 200: "Supplier refund history retrieved successfully.", ...AUTH }
      })
    },

    // ========== RECONCILIATIONS ==========
    "/reconciliations/orders/{orderId}/preview": {
      get: op("Reconciliations", "Preview reconciliation", "Preview an order's financial reconciliation.", {
        params: [pathParam("orderId", "Order ID")],
        res: { 200: "Reconciliation preview generated successfully.", ...AUTH }
      })
    },
    "/reconciliations/orders/{orderId}/finalize": {
      post: op("Reconciliations", "Finalize reconciliation", "Finalize an order's financial reconciliation.", {
        params: [pathParam("orderId", "Order ID")],
        body: "FinalizeReconciliationRequest",
        res: { 201: "Reconciliation finalized successfully.", ...AUTH }
      })
    },
    "/reconciliations/orders/{orderId}/history": {
      get: op("Reconciliations", "Get reconciliation history", "Retrieve reconciliation history for an order.", {
        params: [pathParam("orderId", "Order ID")],
        res: { 200: "Reconciliation history retrieved successfully.", ...AUTH }
      })
    },

    // ========== UPLOADS ==========
    "/uploads/profile": {
      post: uploadOp("Upload profile image", "Upload a user profile image.")
    },
    "/uploads/products": {
      post: uploadOp("Upload product image", "Upload a product image. Admin and super admin only.", true)
    },
    "/uploads/groups": {
      post: uploadOp("Upload group image", "Upload a group image. Admin, super admin and group leaders.", true)
    },
    "/uploads/delivery-proof": {
      post: uploadOp("Upload delivery proof", "Upload delivery proof. Admin, super admin, group leaders and members.", true)
    },
    "/uploads/support": {
      post: uploadOp("Upload support attachment", "Upload a support attachment.")
    }
  }
};

export default openapiDocument;