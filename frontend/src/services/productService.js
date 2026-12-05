import api from "./api";

const productService = {
  getProducts: async (params = {}) => {
    const response = await api.get("/products", { params });
    return response.data;
  },

  getProduct: async (productId) => {
    const response = await api.get(`/products/${productId}`);
    return response.data;
  },

  createProduct: async (productData) => {
    const response = await api.post("/products", productData);
    return response.data;
  },

  updateProduct: async (productId, productData) => {
    const response = await api.patch(`/products/${productId}`, productData);
    return response.data;
  },

  updateProductStatus: async (productId, status) => {
    const response = await api.patch(`/products/${productId}/status`, {
      status,
    });
    return response.data;
  },

  uploadProductImage: async (file) => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await api.post("/uploads/products", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });

    return response.data;
  },
};

export default productService;