import api from "./axios";

export const holidayApi = {
  getAll:  (year?: number) =>
    api.get("/api/holidays", { params: year ? { year } : {} }).then((r) => r.data),
  create:  (data: any) => api.post("/api/holidays", data).then((r) => r.data),
  update:  (id: string, data: any) => api.patch(`/api/holidays/${id}`, data).then((r) => r.data),
  delete:  (id: string) => api.delete(`/api/holidays/${id}`).then((r) => r.data),
};
