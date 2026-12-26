import { handleApi } from "./api.mjs";

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    return url.pathname.startsWith("/api/") ? handleApi(url) : env.ASSETS.fetch(request);
  },
};
