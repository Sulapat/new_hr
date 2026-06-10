import api from "./axios";

export const otRateApi = {
  getAll:    () => api.get("/api/ot-rates").then((r) => r.data),
  getActive: () => api.get("/api/ot-rates/active").then((r) => r.data),
  create:    (data: any) => api.post("/api/ot-rates", data).then((r) => r.data),
  update:    (id: string, data: any) => api.patch(`/api/ot-rates/${id}`, data).then((r) => r.data),
  activate:  (id: string) => api.patch(`/api/ot-rates/${id}/activate`, {}).then((r) => r.data),
  delete:    (id: string) => api.delete(`/api/ot-rates/${id}`).then((r) => r.data),
};
