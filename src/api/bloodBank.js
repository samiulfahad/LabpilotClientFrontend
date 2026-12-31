import api from "./baseAPI";

const bloodBankService = {
  getAll: (params = {}) => api.get("/blood/all", { params }),
  getStock: () => api.get("/blood/stock"),
  collect: (data) => api.post("/blood/collect", data),
  update: (bloodId, data) => api.put(`/blood/${bloodId}`, data),
  release: (bloodId, data) => api.patch(`/blood/${bloodId}/release`, data),
  remove: (bloodId) => api.patch(`/blood/${bloodId}/delete`),
};

export default bloodBankService;
