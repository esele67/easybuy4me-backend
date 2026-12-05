const KEYS = ["accessToken", "refreshToken", "token"];

const tokenStorage = {
  get(key) {
    return sessionStorage.getItem(key) || localStorage.getItem(key);
  },

  // Pass remember (true/false) on login. Omit it when refreshing.
  save({ accessToken, refreshToken }, remember) {
    let store;

    if (typeof remember === "boolean") {
      tokenStorage.clear();
      store = remember ? localStorage : sessionStorage;
    } else {
      store = sessionStorage.getItem("refreshToken")
        ? sessionStorage
        : localStorage;
    }

    if (accessToken) store.setItem("accessToken", accessToken);
    if (refreshToken) store.setItem("refreshToken", refreshToken);
  },

  clear() {
    KEYS.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  },
};

export default tokenStorage;