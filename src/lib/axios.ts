import axios from "axios";
import { getStoredAccessToken, setStoredAccessToken } from "./authToken";
import { refreshAccessToken } from "@/api/auth";

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// (刷新網頁時會附加 token)
// token 會隨著每一次的請求一併掛上並發送
api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// 過期後刷新 token。
// 從 response 檢查，確認是不是 401，然後重新整理，再寄一次
// 第一個參數，如果沒有收到 401，一切 ok，那我們收到 res，之後就繼續下去，什麼都不做
// 第二個參數，如果是錯誤，就是我們需要去做的地方 (有錯誤就會執行這裡)
// 攔截所有 API 回應，如果發現 token 過期（401），就自動去換新 token，然後把原本那個 API 再送一次。 (ChatGPT 的回答)
// 最簡單的白話就是，你去刷卡，然後門禁說你卡過期了，他自動幫你創一個新卡，又幫你刷卡之後，你就可以進門了 (你感覺不到你的卡片有過期)
api.interceptors.response.use(
  (res) => res, // 成功時，直接返回 res 就好
  async (error) => {
    // 不成功的話就執行以下
    const originalRequest = error.config;

    if (
      error.response?.status === 401 && // 後端說：你沒權限 / token 過期
      !originalRequest._retry && // 防止無限迴圈
      !originalRequest.url.includes("/auth/refresh") // 避免自己打自己
    ) {
      originalRequest._retry = true; // 所以我們用 _retry 當「旗子」：這支 API 最多只允許 refresh 一次

      try {
        const { accessToken: newToken } = await refreshAccessToken();
        setStoredAccessToken(newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (err) {
        console.error("Refresh token failed", err);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
