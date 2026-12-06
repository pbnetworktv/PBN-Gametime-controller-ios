(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/@capacitor/core/dist/index.js
  var ExceptionCode, CapacitorException, getPlatformId, createCapacitor, initCapacitorGlobal, Capacitor, registerPlugin, WebPlugin, encode, decode, CapacitorCookiesPluginWeb, CapacitorCookies, readBlobAsBase64, normalizeHttpHeaders, buildUrlParams, buildRequestInit, CapacitorHttpPluginWeb, CapacitorHttp, SystemBarsStyle, SystemBarType, SystemBarsPluginWeb, SystemBars;
  var init_dist = __esm({
    "node_modules/@capacitor/core/dist/index.js"() {
      (function(ExceptionCode2) {
        ExceptionCode2["Unimplemented"] = "UNIMPLEMENTED";
        ExceptionCode2["Unavailable"] = "UNAVAILABLE";
      })(ExceptionCode || (ExceptionCode = {}));
      CapacitorException = class extends Error {
        constructor(message, code, data) {
          super(message);
          this.message = message;
          this.code = code;
          this.data = data;
        }
      };
      getPlatformId = (win) => {
        var _a, _b;
        if (win === null || win === void 0 ? void 0 : win.androidBridge) {
          return "android";
        } else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) {
          return "ios";
        } else {
          return "web";
        }
      };
      createCapacitor = (win) => {
        const capCustomPlatform = win.CapacitorCustomPlatform || null;
        const cap = win.Capacitor || {};
        const Plugins = cap.Plugins = cap.Plugins || {};
        const getPlatform = () => {
          return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
        };
        const isNativePlatform = () => getPlatform() !== "web";
        const isPluginAvailable = (pluginName) => {
          const plugin = registeredPlugins.get(pluginName);
          if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) {
            return true;
          }
          if (getPluginHeader(pluginName)) {
            return true;
          }
          return false;
        };
        const getPluginHeader = (pluginName) => {
          var _a;
          return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h2) => h2.name === pluginName);
        };
        const handleError = (err) => win.console.error(err);
        const registeredPlugins = /* @__PURE__ */ new Map();
        const registerPlugin2 = (pluginName, jsImplementations = {}) => {
          const registeredPlugin = registeredPlugins.get(pluginName);
          if (registeredPlugin) {
            console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
            return registeredPlugin.proxy;
          }
          const platform = getPlatform();
          const pluginHeader = getPluginHeader(pluginName);
          let jsImplementation;
          const loadPluginImplementation = async () => {
            if (!jsImplementation && platform in jsImplementations) {
              jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
            } else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) {
              jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
            }
            return jsImplementation;
          };
          const createPluginMethod = (impl, prop) => {
            var _a, _b;
            if (pluginHeader) {
              const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
              if (methodHeader) {
                if (methodHeader.rtype === "promise") {
                  return (options3) => cap.nativePromise(pluginName, prop.toString(), options3);
                } else {
                  return (options3, callback) => cap.nativeCallback(pluginName, prop.toString(), options3, callback);
                }
              } else if (impl) {
                return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
              }
            } else if (impl) {
              return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
            } else {
              throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
            }
          };
          const createPluginMethodWrapper = (prop) => {
            let remove;
            const wrapper = (...args) => {
              const p = loadPluginImplementation().then((impl) => {
                const fn = createPluginMethod(impl, prop);
                if (fn) {
                  const p2 = fn(...args);
                  remove = p2 === null || p2 === void 0 ? void 0 : p2.remove;
                  return p2;
                } else {
                  throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
                }
              });
              if (prop === "addListener") {
                p.remove = async () => remove();
              }
              return p;
            };
            wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
            Object.defineProperty(wrapper, "name", {
              value: prop,
              writable: false,
              configurable: false
            });
            return wrapper;
          };
          const addListener = createPluginMethodWrapper("addListener");
          const removeListener = createPluginMethodWrapper("removeListener");
          const addListenerNative = (eventName, callback) => {
            const call = addListener({ eventName }, callback);
            const remove = async () => {
              const callbackId = await call;
              removeListener({
                eventName,
                callbackId
              }, callback);
            };
            const p = new Promise((resolve) => call.then(() => resolve({ remove })));
            p.remove = async () => {
              console.warn(`Using addListener() without 'await' is deprecated.`);
              await remove();
            };
            return p;
          };
          const proxy2 = new Proxy({}, {
            get(_, prop) {
              switch (prop) {
                // https://github.com/facebook/react/issues/20030
                case "$$typeof":
                  return void 0;
                case "toJSON":
                  return () => ({});
                case "addListener":
                  return pluginHeader ? addListenerNative : addListener;
                case "removeListener":
                  return removeListener;
                default:
                  return createPluginMethodWrapper(prop);
              }
            }
          });
          Plugins[pluginName] = proxy2;
          registeredPlugins.set(pluginName, {
            name: pluginName,
            proxy: proxy2,
            platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
          });
          return proxy2;
        };
        if (!cap.convertFileSrc) {
          cap.convertFileSrc = (filePath) => filePath;
        }
        cap.getPlatform = getPlatform;
        cap.handleError = handleError;
        cap.isNativePlatform = isNativePlatform;
        cap.isPluginAvailable = isPluginAvailable;
        cap.registerPlugin = registerPlugin2;
        cap.Exception = CapacitorException;
        cap.DEBUG = !!cap.DEBUG;
        cap.isLoggingEnabled = !!cap.isLoggingEnabled;
        return cap;
      };
      initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
      Capacitor = /* @__PURE__ */ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
      registerPlugin = Capacitor.registerPlugin;
      WebPlugin = class {
        constructor() {
          this.listeners = {};
          this.retainedEventArguments = {};
          this.windowListeners = {};
        }
        addListener(eventName, listenerFunc) {
          let firstListener = false;
          const listeners = this.listeners[eventName];
          if (!listeners) {
            this.listeners[eventName] = [];
            firstListener = true;
          }
          this.listeners[eventName].push(listenerFunc);
          const windowListener = this.windowListeners[eventName];
          if (windowListener && !windowListener.registered) {
            this.addWindowListener(windowListener);
          }
          if (firstListener) {
            this.sendRetainedArgumentsForEvent(eventName);
          }
          const remove = async () => this.removeListener(eventName, listenerFunc);
          const p = Promise.resolve({ remove });
          return p;
        }
        async removeAllListeners() {
          this.listeners = {};
          for (const listener in this.windowListeners) {
            this.removeWindowListener(this.windowListeners[listener]);
          }
          this.windowListeners = {};
        }
        notifyListeners(eventName, data, retainUntilConsumed) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            if (retainUntilConsumed) {
              let args = this.retainedEventArguments[eventName];
              if (!args) {
                args = [];
              }
              args.push(data);
              this.retainedEventArguments[eventName] = args;
            }
            return;
          }
          listeners.forEach((listener) => listener(data));
        }
        hasListeners(eventName) {
          var _a;
          return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
        }
        registerWindowListener(windowEventName, pluginEventName) {
          this.windowListeners[pluginEventName] = {
            registered: false,
            windowEventName,
            pluginEventName,
            handler: (event) => {
              this.notifyListeners(pluginEventName, event);
            }
          };
        }
        unimplemented(msg = "not implemented") {
          return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
        }
        unavailable(msg = "not available") {
          return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
        }
        async removeListener(eventName, listenerFunc) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            return;
          }
          const index = listeners.indexOf(listenerFunc);
          if (index !== -1) {
            this.listeners[eventName].splice(index, 1);
          }
          if (!this.listeners[eventName].length) {
            this.removeWindowListener(this.windowListeners[eventName]);
          }
        }
        addWindowListener(handle) {
          window.addEventListener(handle.windowEventName, handle.handler);
          handle.registered = true;
        }
        removeWindowListener(handle) {
          if (!handle) {
            return;
          }
          window.removeEventListener(handle.windowEventName, handle.handler);
          handle.registered = false;
        }
        sendRetainedArgumentsForEvent(eventName) {
          const args = this.retainedEventArguments[eventName];
          if (!args) {
            return;
          }
          delete this.retainedEventArguments[eventName];
          args.forEach((arg) => {
            this.notifyListeners(eventName, arg);
          });
        }
      };
      encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
      decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
      CapacitorCookiesPluginWeb = class extends WebPlugin {
        async getCookies() {
          const cookies = document.cookie;
          const cookieMap = {};
          cookies.split(";").forEach((cookie) => {
            if (cookie.length <= 0)
              return;
            let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
            key = decode(key).trim();
            value = decode(value).trim();
            cookieMap[key] = value;
          });
          return cookieMap;
        }
        async setCookie(options3) {
          try {
            const encodedKey = encode(options3.key);
            const encodedValue = encode(options3.value);
            const expires = options3.expires ? `; expires=${options3.expires.replace("expires=", "")}` : "";
            const path = (options3.path || "/").replace("path=", "");
            const domain = options3.url != null && options3.url.length > 0 ? `domain=${options3.url}` : "";
            document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async deleteCookie(options3) {
          try {
            document.cookie = `${options3.key}=; Max-Age=0`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearCookies() {
          try {
            const cookies = document.cookie.split(";") || [];
            for (const cookie of cookies) {
              document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
            }
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearAllCookies() {
          try {
            await this.clearCookies();
          } catch (error) {
            return Promise.reject(error);
          }
        }
      };
      CapacitorCookies = registerPlugin("CapacitorCookies", {
        web: () => new CapacitorCookiesPluginWeb()
      });
      readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64String = reader.result;
          resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(blob);
      });
      normalizeHttpHeaders = (headers = {}) => {
        const originalKeys = Object.keys(headers);
        const loweredKeys = Object.keys(headers).map((k) => k.toLocaleLowerCase());
        const normalized = loweredKeys.reduce((acc, key, index) => {
          acc[key] = headers[originalKeys[index]];
          return acc;
        }, {});
        return normalized;
      };
      buildUrlParams = (params, shouldEncode = true) => {
        if (!params)
          return null;
        const output = Object.entries(params).reduce((accumulator, entry) => {
          const [key, value] = entry;
          let encodedValue;
          let item;
          if (Array.isArray(value)) {
            item = "";
            value.forEach((str) => {
              encodedValue = shouldEncode ? encodeURIComponent(str) : str;
              item += `${key}=${encodedValue}&`;
            });
            item.slice(0, -1);
          } else {
            encodedValue = shouldEncode ? encodeURIComponent(value) : value;
            item = `${key}=${encodedValue}`;
          }
          return `${accumulator}&${item}`;
        }, "");
        return output.substr(1);
      };
      buildRequestInit = (options3, extra = {}) => {
        const output = Object.assign({ method: options3.method || "GET", headers: options3.headers }, extra);
        const headers = normalizeHttpHeaders(options3.headers);
        const type = headers["content-type"] || "";
        if (typeof options3.data === "string") {
          output.body = options3.data;
        } else if (type.includes("application/x-www-form-urlencoded")) {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(options3.data || {})) {
            params.set(key, value);
          }
          output.body = params.toString();
        } else if (type.includes("multipart/form-data") || options3.data instanceof FormData) {
          const form = new FormData();
          if (options3.data instanceof FormData) {
            options3.data.forEach((value, key) => {
              form.append(key, value);
            });
          } else {
            for (const key of Object.keys(options3.data)) {
              form.append(key, options3.data[key]);
            }
          }
          output.body = form;
          const headers2 = new Headers(output.headers);
          headers2.delete("content-type");
          output.headers = headers2;
        } else if (type.includes("application/json") || typeof options3.data === "object") {
          output.body = JSON.stringify(options3.data);
        }
        return output;
      };
      CapacitorHttpPluginWeb = class extends WebPlugin {
        /**
         * Perform an Http request given a set of options
         * @param options Options to build the HTTP request
         */
        async request(options3) {
          const requestInit = buildRequestInit(options3, options3.webFetchExtra);
          const urlParams = buildUrlParams(options3.params, options3.shouldEncodeUrlParams);
          const url = urlParams ? `${options3.url}?${urlParams}` : options3.url;
          const response = await fetch(url, requestInit);
          const contentType = response.headers.get("content-type") || "";
          let { responseType = "text" } = response.ok ? options3 : {};
          if (contentType.includes("application/json")) {
            responseType = "json";
          }
          let data;
          let blob;
          switch (responseType) {
            case "arraybuffer":
            case "blob":
              blob = await response.blob();
              data = await readBlobAsBase64(blob);
              break;
            case "json":
              data = await response.json();
              break;
            case "document":
            case "text":
            default:
              data = await response.text();
          }
          const headers = {};
          response.headers.forEach((value, key) => {
            headers[key] = value;
          });
          return {
            data,
            headers,
            status: response.status,
            url: response.url
          };
        }
        /**
         * Perform an Http GET request given a set of options
         * @param options Options to build the HTTP request
         */
        async get(options3) {
          return this.request(Object.assign(Object.assign({}, options3), { method: "GET" }));
        }
        /**
         * Perform an Http POST request given a set of options
         * @param options Options to build the HTTP request
         */
        async post(options3) {
          return this.request(Object.assign(Object.assign({}, options3), { method: "POST" }));
        }
        /**
         * Perform an Http PUT request given a set of options
         * @param options Options to build the HTTP request
         */
        async put(options3) {
          return this.request(Object.assign(Object.assign({}, options3), { method: "PUT" }));
        }
        /**
         * Perform an Http PATCH request given a set of options
         * @param options Options to build the HTTP request
         */
        async patch(options3) {
          return this.request(Object.assign(Object.assign({}, options3), { method: "PATCH" }));
        }
        /**
         * Perform an Http DELETE request given a set of options
         * @param options Options to build the HTTP request
         */
        async delete(options3) {
          return this.request(Object.assign(Object.assign({}, options3), { method: "DELETE" }));
        }
      };
      CapacitorHttp = registerPlugin("CapacitorHttp", {
        web: () => new CapacitorHttpPluginWeb()
      });
      (function(SystemBarsStyle2) {
        SystemBarsStyle2["Dark"] = "DARK";
        SystemBarsStyle2["Light"] = "LIGHT";
        SystemBarsStyle2["Default"] = "DEFAULT";
      })(SystemBarsStyle || (SystemBarsStyle = {}));
      (function(SystemBarType2) {
        SystemBarType2["StatusBar"] = "StatusBar";
        SystemBarType2["NavigationBar"] = "NavigationBar";
      })(SystemBarType || (SystemBarType = {}));
      SystemBarsPluginWeb = class extends WebPlugin {
        async setStyle() {
          this.unavailable("not available for web");
        }
        async setAnimation() {
          this.unavailable("not available for web");
        }
        async show() {
          this.unavailable("not available for web");
        }
        async hide() {
          this.unavailable("not available for web");
        }
      };
      SystemBars = registerPlugin("SystemBars", {
        web: () => new SystemBarsPluginWeb()
      });
    }
  });

  // node_modules/@capacitor/app/dist/esm/web.js
  var web_exports = {};
  __export(web_exports, {
    AppWeb: () => AppWeb
  });
  var AppWeb;
  var init_web = __esm({
    "node_modules/@capacitor/app/dist/esm/web.js"() {
      init_dist();
      AppWeb = class extends WebPlugin {
        constructor() {
          super();
          this.handleVisibilityChange = () => {
            const data = {
              isActive: document.hidden !== true
            };
            this.notifyListeners("appStateChange", data);
            if (document.hidden) {
              this.notifyListeners("pause", null);
            } else {
              this.notifyListeners("resume", null);
            }
          };
          document.addEventListener("visibilitychange", this.handleVisibilityChange, false);
        }
        exitApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getInfo() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getLaunchUrl() {
          return { url: "" };
        }
        async getState() {
          return { isActive: document.hidden !== true };
        }
        async minimizeApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async toggleBackButtonHandler() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getAppLanguage() {
          return {
            value: navigator.language.split("-")[0].toLowerCase()
          };
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js
  var StorageErrorType, KeychainAccess, StorageError;
  var init_definitions = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js"() {
      (function(StorageErrorType2) {
        StorageErrorType2["missingKey"] = "missingKey";
        StorageErrorType2["invalidData"] = "invalidData";
        StorageErrorType2["osError"] = "osError";
        StorageErrorType2["unknownError"] = "unknownError";
      })(StorageErrorType || (StorageErrorType = {}));
      (function(KeychainAccess2) {
        KeychainAccess2[KeychainAccess2["whenUnlocked"] = 0] = "whenUnlocked";
        KeychainAccess2[KeychainAccess2["whenUnlockedThisDeviceOnly"] = 1] = "whenUnlockedThisDeviceOnly";
        KeychainAccess2[KeychainAccess2["afterFirstUnlock"] = 2] = "afterFirstUnlock";
        KeychainAccess2[KeychainAccess2["afterFirstUnlockThisDeviceOnly"] = 3] = "afterFirstUnlockThisDeviceOnly";
        KeychainAccess2[KeychainAccess2["whenPasscodeSetThisDeviceOnly"] = 4] = "whenPasscodeSetThisDeviceOnly";
      })(KeychainAccess || (KeychainAccess = {}));
      StorageError = class extends Error {
        constructor(message, code) {
          super(message);
          this.name = "StorageError";
          this.code = code;
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js
  function isStorageErrorType(value) {
    return value !== void 0 && Object.keys(StorageErrorType).includes(value);
  }
  function parseISODate(isoDate) {
    const match = isoDateRE.exec(isoDate);
    if (match) {
      const year = Number.parseInt(match[1], 10);
      const month = Number.parseInt(match[2], 10) - 1;
      const day = Number.parseInt(match[3], 10);
      const hour = Number.parseInt(match[4], 10);
      const minute = Number.parseInt(match[5], 10);
      const second = Number.parseInt(match[6], 10);
      const millis = Number.parseInt(match[7], 10);
      const epochTime = Date.UTC(year, month, day, hour, minute, second, millis);
      return new Date(epochTime);
    }
    return null;
  }
  var SecureStorageBase, isoDateRE;
  var init_base = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js"() {
      init_dist();
      init_definitions();
      SecureStorageBase = class _SecureStorageBase extends WebPlugin {
        constructor() {
          super(...arguments);
          this.prefix = "capacitor-storage_";
          this.sync = false;
          this.access = KeychainAccess.whenUnlocked;
        }
        async setSynchronize(sync) {
          this.sync = sync;
          if (Capacitor.getPlatform() === "ios") {
            return this.setSynchronizeKeychain({ sync });
          }
        }
        async getSynchronize() {
          return this.sync;
        }
        async setDefaultKeychainAccess(access) {
          this.access = access;
        }
        async tryOperation(operation) {
          try {
            return await operation();
          } catch (error) {
            if (error instanceof CapacitorException && isStorageErrorType(error.code)) {
              throw new StorageError(error.message, error.code);
            }
            throw error;
          }
        }
        async get(key, convertDate = true, sync) {
          if (key) {
            const { data } = await this.tryOperation(async () => this.internalGetItem({
              prefixedKey: this.prefixedKey(key),
              sync: sync !== null && sync !== void 0 ? sync : this.sync
            }));
            if (data === null) {
              return null;
            }
            if (convertDate) {
              const date = parseISODate(data);
              if (date) {
                return date;
              }
            }
            try {
              return JSON.parse(data);
            } catch (_a) {
              throw new StorageError("Invalid data", StorageErrorType.invalidData);
            }
          }
          return _SecureStorageBase.missingKey();
        }
        async getItem(key) {
          if (key) {
            const { data } = await this.tryOperation(async () => this.internalGetItem({
              prefixedKey: this.prefixedKey(key),
              sync: this.sync
            }));
            return data;
          }
          return null;
        }
        async set(key, data, convertDate = true, sync, access) {
          if (key) {
            let convertedData = data;
            if (convertDate && data instanceof Date) {
              convertedData = data.toISOString();
            }
            return this.tryOperation(async () => this.internalSetItem({
              prefixedKey: this.prefixedKey(key),
              data: JSON.stringify(convertedData),
              sync: sync !== null && sync !== void 0 ? sync : this.sync,
              access: access !== null && access !== void 0 ? access : this.access
            }));
          }
          return _SecureStorageBase.missingKey();
        }
        async setItem(key, value) {
          if (key) {
            return this.tryOperation(async () => this.internalSetItem({
              prefixedKey: this.prefixedKey(key),
              data: value,
              sync: this.sync,
              access: this.access
            }));
          }
          return _SecureStorageBase.missingKey();
        }
        async remove(key, sync) {
          if (key) {
            const { success } = await this.tryOperation(async () => this.internalRemoveItem({
              prefixedKey: this.prefixedKey(key),
              sync: sync !== null && sync !== void 0 ? sync : this.sync
            }));
            return success;
          }
          return _SecureStorageBase.missingKey();
        }
        async removeItem(key) {
          if (key) {
            await this.tryOperation(async () => this.internalRemoveItem({
              prefixedKey: this.prefixedKey(key),
              sync: this.sync
            }));
            return;
          }
          _SecureStorageBase.missingKey();
        }
        async keys(sync) {
          const { keys } = await this.tryOperation(async () => this.getPrefixedKeys({
            prefix: this.prefix,
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
          const prefixLength = this.prefix.length;
          return keys.map((key) => key.slice(prefixLength));
        }
        async getKeyPrefix() {
          return this.prefix;
        }
        async setKeyPrefix(prefix) {
          this.prefix = prefix;
        }
        prefixedKey(key) {
          return this.prefix + key;
        }
        static missingKey() {
          throw new StorageError("No key provided", StorageErrorType.missingKey);
        }
      };
      isoDateRE = /^"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}).(\d{3})Z"$/u;
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js
  var web_exports2 = {};
  __export(web_exports2, {
    SecureStorageWeb: () => SecureStorageWeb
  });
  var SecureStorageWeb;
  var init_web2 = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js"() {
      init_base();
      SecureStorageWeb = class extends SecureStorageBase {
        // @native
        async setSynchronizeKeychain(_options) {
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalGetItem(options3) {
          return { data: localStorage.getItem(options3.prefixedKey) };
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalSetItem(options3) {
          localStorage.setItem(options3.prefixedKey, options3.data);
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalRemoveItem(options3) {
          const item = localStorage.getItem(options3.prefixedKey);
          if (item !== null) {
            localStorage.removeItem(options3.prefixedKey);
            return { success: true };
          }
          return { success: false };
        }
        async clear() {
          const { keys } = await this.getPrefixedKeys({ prefix: this.prefix });
          for (const key of keys) {
            localStorage.removeItem(key);
          }
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async clearItemsWithPrefix(_options) {
          console.warn("clearItemsWithPrefix is native only");
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async getPrefixedKeys(options3) {
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key === null || key === void 0 ? void 0 : key.startsWith(options3.prefix)) {
              keys.push(key);
            }
          }
          return { keys };
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js
  var native_exports = {};
  __export(native_exports, {
    SecureStorageNative: () => SecureStorageNative
  });
  var SecureStorageNative;
  var init_native = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js"() {
      init_base();
      SecureStorageNative = class extends SecureStorageBase {
        constructor(capProxy) {
          super();
          const proxy2 = capProxy;
          this.setSynchronizeKeychain = proxy2.setSynchronizeKeychain;
          this.internalGetItem = proxy2.internalGetItem;
          this.internalSetItem = proxy2.internalSetItem;
          this.internalRemoveItem = proxy2.internalRemoveItem;
          this.clearItemsWithPrefix = proxy2.clearItemsWithPrefix;
          this.getPrefixedKeys = proxy2.getPrefixedKeys;
        }
        // @native
        async setSynchronizeKeychain(_options) {
        }
        // @native
        async internalGetItem(_options) {
          return { data: "" };
        }
        // @native
        async internalSetItem(_options) {
        }
        // @native
        async internalRemoveItem(_options) {
          return { success: true };
        }
        async clear(sync) {
          return this.tryOperation(async () => this.clearItemsWithPrefix({
            prefix: this.prefix,
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
        }
        // @native
        async clearItemsWithPrefix(_options) {
        }
        // @native
        async getPrefixedKeys(_options) {
          return { keys: [] };
        }
      };
    }
  });

  // node_modules/@capacitor/geolocation/dist/esm/web.js
  var web_exports3 = {};
  __export(web_exports3, {
    Geolocation: () => Geolocation,
    GeolocationWeb: () => GeolocationWeb
  });
  var GeolocationWeb, Geolocation;
  var init_web3 = __esm({
    "node_modules/@capacitor/geolocation/dist/esm/web.js"() {
      init_dist();
      GeolocationWeb = class extends WebPlugin {
        constructor() {
          super();
          this.latestOrientation = null;
          if (typeof window !== "undefined") {
            const win = window;
            if ("ondeviceorientationabsolute" in win) {
              win.addEventListener("deviceorientationabsolute", (event) => this.updateOrientation(event, true), true);
            } else if ("ondeviceorientation" in win) {
              win.addEventListener("deviceorientation", (event) => this.updateOrientation(event, false), true);
            }
          }
        }
        updateOrientation(event, isAbsolute) {
          let trueHeading = null;
          let magneticHeading = null;
          let headingAccuracy = null;
          if (isAbsolute && event.alpha !== null) {
            trueHeading = (360 - event.alpha) % 360;
          } else if (event.webkitCompassHeading !== void 0 && event.webkitCompassHeading !== null) {
            magneticHeading = event.webkitCompassHeading;
            headingAccuracy = event.webkitCompassAccuracy;
          } else if (event.alpha !== null && event.absolute === true) {
            trueHeading = (360 - event.alpha) % 360;
          } else if (event.alpha !== null) {
            magneticHeading = (360 - event.alpha) % 360;
          }
          if (trueHeading !== null || magneticHeading !== null) {
            this.latestOrientation = {
              trueHeading,
              magneticHeading,
              headingAccuracy
            };
          }
        }
        augmentPosition(pos, isWatch = false) {
          var _a, _b, _c, _d, _e, _f, _g;
          const coords = pos.coords;
          const orientation = isWatch ? this.latestOrientation : null;
          const heading = (_c = (_b = (_a = orientation === null || orientation === void 0 ? void 0 : orientation.trueHeading) !== null && _a !== void 0 ? _a : orientation === null || orientation === void 0 ? void 0 : orientation.magneticHeading) !== null && _b !== void 0 ? _b : isWatch ? coords.heading : null) !== null && _c !== void 0 ? _c : null;
          return {
            timestamp: pos.timestamp,
            coords: {
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
              altitude: coords.altitude,
              altitudeAccuracy: coords.altitudeAccuracy,
              speed: coords.speed,
              heading,
              magneticHeading: (_d = orientation === null || orientation === void 0 ? void 0 : orientation.magneticHeading) !== null && _d !== void 0 ? _d : null,
              trueHeading: (_e = orientation === null || orientation === void 0 ? void 0 : orientation.trueHeading) !== null && _e !== void 0 ? _e : null,
              headingAccuracy: (_f = orientation === null || orientation === void 0 ? void 0 : orientation.headingAccuracy) !== null && _f !== void 0 ? _f : null,
              course: (_g = isWatch ? coords.heading : null) !== null && _g !== void 0 ? _g : null
            }
          };
        }
        async getCurrentPosition(options3) {
          return new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition((pos) => {
              resolve(this.augmentPosition(pos, false));
            }, (err) => {
              reject(err);
            }, Object.assign({ enableHighAccuracy: false, timeout: 1e4, maximumAge: 0 }, options3));
          });
        }
        async watchPosition(options3, callback) {
          const id = navigator.geolocation.watchPosition((pos) => {
            callback(this.augmentPosition(pos, true));
          }, (err) => {
            callback(null, err);
          }, Object.assign({ enableHighAccuracy: false, timeout: 1e4, maximumAge: 0, minimumUpdateInterval: 5e3 }, options3));
          return `${id}`;
        }
        async clearWatch(options3) {
          navigator.geolocation.clearWatch(parseInt(options3.id, 10));
        }
        async checkPermissions() {
          if (typeof navigator === "undefined" || !navigator.permissions) {
            throw this.unavailable("Permissions API not available in this browser");
          }
          const permission = await navigator.permissions.query({
            name: "geolocation"
          });
          return { location: permission.state, coarseLocation: permission.state };
        }
        async requestPermissions() {
          throw this.unimplemented("Not implemented on web.");
        }
      };
      Geolocation = new GeolocationWeb();
    }
  });

  // src/tournament-registration.js
  var h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var options = (values, value) => values.map((item) => {
    const [id, label] = Array.isArray(item) ? item : [item, item];
    return `<option value="${h(id)}"${String(id) === String(value) ? " selected" : ""}>${h(label)}</option>`;
  }).join("");
  function newRegistrationDivision(name = "Open", date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
    const day = (offset) => new Date(Date.parse(date + "T12:00:00Z") + offset * 864e5).toISOString().slice(0, 10) + "T23:59";
    return { id: "division-" + crypto.randomUUID(), name, format: "Race-to", teamSize: 5, maxRoster: 8, markerType: "Electronic", registrationKind: "TEAM", capacity: 24, earlyPriceCents: 0, regularPriceCents: 0, latePriceCents: 0, earlyEndsAt: day(-30), regularEndsAt: day(-7), registrationClosesAt: day(-2), rosterLocksAt: day(-1) };
  }
  function defaultRegistrationProfile(date) {
    return { competitionType: "PRACTICE", eventScope: "ONE_OFF", organizerType: "PERSONAL", organizerId: "", leagueId: "", leagueName: "", seriesId: null, seriesName: "", seasonId: null, seasonName: "", timeZone: "America/Chicago", seriesPoints: [100, 80, 60, 40, 20, 10], registrationNotes: "", revision: 0, divisions: [newRegistrationDivision("Open", date)] };
  }
  function registrationIdentity(profile = {}, context = {}) {
    const league = (context.leagues || []).find((item) => item.id === profile.organizerId || !profile.organizerType && item.id === profile.leagueId);
    const field = profile.organizerType === "FIELD" && (context.fields || []).find((item) => item.id === profile.organizerId);
    const type = profile.organizerType || (league ? "LEAGUE" : "PERSONAL"), id = profile.organizerId || (type === "LEAGUE" ? profile.leagueId : "");
    return { ...profile, organizerType: type, organizerId: id, competitionType: profile.competitionType || (type === "PERSONAL" ? "PRACTICE" : "RANKED"), eventScope: profile.eventScope || (profile.seriesId ? "SERIES" : "ONE_OFF"), organizerName: league?.name || field?.name || profile.organizerName || "", leagueName: league?.name || field?.name || profile.leagueName || "" };
  }
  function local(value, zone) {
    if (!value || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return value || "";
    try {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
      const p = (k) => parts.find((p2) => p2.type === k).value;
      return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}`;
    } catch {
      return "";
    }
  }
  function registrationFields(prefix, profile, context = {}) {
    const p = registrationIdentity(profile || defaultRegistrationProfile(), context), personal = p.organizerType === "PERSONAL", ranked = !personal && p.competitionType === "RANKED";
    const input2 = (key, label, value, type = "text", extra = "") => `<div class="field"><label for="${prefix}-${key}">${label}</label><input id="${prefix}-${key}" data-registration="${key}" type="${type}" value="${h(value)}" ${extra}></div>`;
    const select2 = (key, label, values, value, extra = "") => `<div class="field"><label for="${prefix}-${key}">${label}</label><select id="${prefix}-${key}" data-registration="${key}" ${extra}>${options(values, value)}</select></div>`;
    const organizerKey = personal ? "PERSONAL" : p.organizerType + ":" + p.organizerId;
    const organizers = [...window.pbnControllerProduct === "FIELD_MANAGER" ? [] : [["PERSONAL", "Personal \xB7 free practice event"]], ...(context.leagues || []).map((l) => ["LEAGUE:" + l.id, "League \xB7 " + l.name]), ...(context.fields || []).map((f2) => ["FIELD:" + f2.id, "Verified venue \xB7 " + f2.name])];
    if (!personal && !organizers.some(([id]) => id === organizerKey)) organizers.push([organizerKey, "Saved organizer \xB7 " + (p.organizerName || p.leagueName || p.organizerId)]);
    const programs = (context.programs || []).filter((item) => item.organizerType === p.organizerType && item.organizerId === p.organizerId && item.kind === p.eventScope);
    const programKey = p.eventScope === "SEASON" ? "seasonId" : "seriesId", currentId = p[programKey];
    const programOptions = [["", "Choose a " + p.eventScope.toLowerCase()], ...programs.map((item) => [item.id, item.name])];
    if (currentId && !programOptions.some(([id]) => id === currentId)) programOptions.push([currentId, p.seasonName || p.seriesName || "Saved competition"]);
    return `<section class="setup-full registration-setup" data-registration-prefix="${prefix}"><h3>Organizer & tournament</h3><div class="field-grid">${select2("organizerKey", "Organize as", organizers, organizerKey)}${select2("competitionType", "Tournament type", personal ? [["PRACTICE", "Practice \xB7 free and unranked"]] : [["RANKED", "Ranked tournament"], ["PRACTICE", "Practice \xB7 free and unranked"]], personal ? "PRACTICE" : p.competitionType)}${personal ? '<p class="form-note setup-full">Personal events are one-off practice tournaments. To run ranked tournaments, a series or a season, create a league or use a venue verified by PBN.</p>' : select2("eventScope", "Event structure", [["ONE_OFF", "One-off event"], ["SERIES", "Round in a series"], ["SEASON", "Event in a season"]], p.eventScope)}${!personal && p.eventScope !== "ONE_OFF" ? select2(programKey, p.eventScope === "SEASON" ? "Season" : "Series", programOptions, currentId || "", "required") + '<p class="form-note setup-full">Create a series or season in your league or venue area, then add events to that saved competition.</p>' : ""}${select2("timeZone", "Venue time zone", ["America/Chicago", "America/New_York", "America/Denver", "America/Los_Angeles", "America/Phoenix", "Pacific/Honolulu", "America/Anchorage", "UTC"], p.timeZone)}${ranked && p.eventScope !== "ONE_OFF" ? input2("seriesPoints", "Standings points by place (1st, 2nd, 3rd\u2026)", (p.seriesPoints || []).join(", "), "text", 'required maxlength="450"') : ""}${!ranked ? '<p class="fm-notice setup-full">Free practice tournament. Entry fees, payment links and ranked standings are unavailable.</p>' : ""}</div>
 ${p.divisions.map((d, index) => `<fieldset class="registration-division" data-registration-division="${h(d.id)}"><legend>Division ${index + 1}</legend><div class="field-grid">${input2(index + "-name", "Division", d.name, "text", 'required maxlength="60"')}${select2(index + "-format", "Game format", ["Race-to", "Xball", "Capture the flag", "Elimination", "Center flag", "Other"], d.format)}${input2(index + "-teamSize", "Players on field per team (5 = 5v5)", d.teamSize, "number", 'min="1" max="20" required')}${input2(index + "-maxRoster", "Maximum roster size", d.maxRoster, "number", 'min="1" max="40" required')}${select2(index + "-markerType", "Marker type", ["Electronic", "Mechanical", "Pump", "Mixed"], d.markerType)}${select2(index + "-registrationKind", "Register as", ["TEAM", "PLAYER"], d.registrationKind)}${input2(index + "-capacity", "Maximum entries", d.capacity, "number", 'min="1" max="256" required')}
 ${ranked ? [["earlyPriceCents", "Early entry fee (USD)"], ["regularPriceCents", "On-time entry fee (USD)"], ["latePriceCents", "Late entry fee (USD)"]].map(([key, label]) => input2(index + "-" + key, label, (d[key] / 100).toFixed(2), "number", 'min="0" max="100000" step="0.01" required')).join("") : ""}
 ${[["earlyEndsAt", "Early price ends"], ["regularEndsAt", "On-time price ends"], ["registrationClosesAt", "Online registration closes"], ["rosterLocksAt", "Rosters lock"]].filter(([key]) => ranked || !["earlyEndsAt", "regularEndsAt"].includes(key)).map(([key, label]) => input2(index + "-" + key, label, local(d[key], p.timeZone), "datetime-local", "required")).join("")}</div><p class="muted">${ranked ? "Enter $0 for free registration. " : ""}Registration closes before rosters lock; only the organizer can add late entries.</p>${p.divisions.length > 1 ? `<button type="button" class="secondary" data-action="remove-registration-division" data-division="${h(d.id)}">REMOVE DIVISION</button>` : ""}</fieldset>`).join("")}
 <div class="field"><label for="${prefix}-registrationNotes">Registration information & rules</label><textarea id="${prefix}-registrationNotes" data-registration="registrationNotes" maxlength="2000" rows="4">${h(p.registrationNotes)}</textarea></div></section>`;
  }
  function readRegistrationFields(prefix, previous = {}, context = {}) {
    const section = document.querySelector(`[data-registration-prefix="${prefix}"]`), read = (key2, fallback = "") => section.querySelector(`[data-registration="${key2}"]`)?.value ?? fallback;
    const key = read("organizerKey", "PERSONAL"), split = key.indexOf(":"), organizerType = split < 0 ? "PERSONAL" : key.slice(0, split), organizerId = split < 0 ? "" : key.slice(split + 1);
    const personal = organizerType === "PERSONAL", competitionType = personal ? "PRACTICE" : read("competitionType", "PRACTICE"), eventScope = personal ? "ONE_OFF" : read("eventScope", "ONE_OFF");
    const org = (organizerType === "LEAGUE" ? context.leagues || [] : context.fields || []).find((item) => item.id === organizerId);
    const programId = eventScope === "SERIES" ? read("seriesId") : eventScope === "SEASON" ? read("seasonId") : null, program = (context.programs || []).find((item) => item.id === programId);
    const leagueId = personal ? "" : organizerType === "FIELD" ? "field:" + organizerId : organizerId, leagueName = personal ? "" : org?.name || previous.leagueName || "";
    return { ...previous, organizerType, organizerId, organizerName: org?.name || "", competitionType, eventScope, leagueId, leagueName, seriesId: eventScope === "SERIES" ? programId : null, seriesName: eventScope === "SERIES" ? program?.name || previous.seriesName || "" : "", seasonId: eventScope === "SEASON" ? programId : null, seasonName: eventScope === "SEASON" ? program?.name || previous.seasonName || "" : "", timeZone: read("timeZone", "America/Chicago"), seriesPoints: read("seriesPoints", (previous.seriesPoints || [100, 80, 60, 40, 20, 10]).join(",")).split(",").map((x) => Number(x.trim())), registrationNotes: read("registrationNotes"), divisions: [...section.querySelectorAll("[data-registration-division]")].map((node, i) => ({ ...previous.divisions?.find((d) => d.id === node.dataset.registrationDivision) || {}, id: node.dataset.registrationDivision, ...Object.fromEntries(["name", "format", "markerType", "registrationKind", "registrationClosesAt", "rosterLocksAt"].map((k) => [k, read(i + "-" + k)])), ...Object.fromEntries(["earlyEndsAt", "regularEndsAt"].map((k) => [k, read(i + "-" + k, read(i + "-registrationClosesAt"))])), ...Object.fromEntries(["teamSize", "maxRoster", "capacity"].map((k) => [k, Number(read(i + "-" + k))])), ...Object.fromEntries(["earlyPriceCents", "regularPriceCents", "latePriceCents"].map((k) => [k, competitionType === "PRACTICE" ? 0 : Math.round(Number(read(i + "-" + k)) * 100)])) })) };
  }

  // src/access-loading.js
  var escape2 = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function accessLoadingHtml({ product = "game-time", message = "Connecting to Game Time\u2026", progress = 0.08, error = "", retry = false, decline = false } = {}) {
    const controller = product === "controller", name = controller ? "PBN Game Time Field Manager" : "PBN Game Time";
    const ticks = Math.max(0, Math.min(60, Math.floor((Number.isFinite(progress) ? progress : 0) * 60)));
    const dial = Array.from({ length: 60 }, (_, i) => `<line class="pbn-access-tick${i < ticks ? " is-filled" : ""}" x1="60" y1="${i % 5 === 0 ? 8 : 11}" x2="60" y2="18" transform="rotate(${i * 6} 60 60)"/>`).join("");
    return `<style>
.pbn-access-loading{position:fixed;inset:0;z-index:50000;box-sizing:border-box;display:grid;place-items:center;min-height:100dvh;overflow:auto;padding:max(24px,env(safe-area-inset-top)) 20px max(24px,env(safe-area-inset-bottom));background:radial-gradient(ellipse at 50% 40%,#15304888,transparent 65%),#040b13;color:#edf5e5;font:16px/1.5 system-ui,sans-serif;text-align:center;color-scheme:dark}
.pbn-access-stage{width:min(100%,420px);display:flex;flex-direction:column;align-items:center;gap:16px;transform:translateY(-3vh)}.pbn-access-brand{margin:0}.pbn-access-brand img{display:block;width:min(76vw,310px);height:115px;object-fit:cover;object-position:center;filter:drop-shadow(0 8px 18px #0008)}.pbn-access-product{display:block;font-size:16px;letter-spacing:.18em;font-weight:800;color:#dcebbf}.pbn-access-clock{width:112px;height:112px;margin:12px 0 0}.pbn-access-clock svg{display:block;width:100%;height:100%}.pbn-access-tick{stroke:#c1d5c42e;stroke-width:2;stroke-linecap:round;transition:stroke .2s}.pbn-access-tick.is-filled{stroke:#b9dd68}.pbn-access-message{margin:0;color:#d4dedc;font-size:14px;max-width:100%;overflow-wrap:anywhere}.pbn-access-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}.pbn-access-actions button{min-height:44px;padding:10px 17px;border:1px solid #c5dbb75c;border-radius:8px;background:#0a1923;color:#eef6df;font:inherit;cursor:pointer}.pbn-access-actions button:focus-visible{outline:2px solid #b9dd68;outline-offset:3px}@media(prefers-reduced-motion:reduce){.pbn-access-tick{transition:none}}
</style><section class="pbn-access-loading" aria-label="Loading ${name}"><div class="pbn-access-stage"><h1 class="pbn-access-brand"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" width="310" height="115" fetchpriority="high"/>${controller ? '<span class="pbn-access-product">FIELD MANAGER</span>' : ""}</h1><div class="pbn-access-clock" role="progressbar" aria-label="${name} loading progress" aria-valuemin="0" aria-valuemax="60" aria-valuenow="${ticks}" aria-valuetext="${escape2(message)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="37" fill="#06111970" stroke="#d8ebcd18" stroke-width=".7"/>${dial}<path d="M60 37v23l16 10" fill="none" stroke="#eef6df" stroke-width="2" stroke-linecap="round"/><circle cx="60" cy="60" r="3" fill="#b9dd68"/></svg></div><p class="pbn-access-message" role="${error ? "alert" : "status"}" aria-live="polite">${escape2(error || message)}</p>${retry || decline ? `<div class="pbn-access-actions">${retry ? '<button type="button" data-access-retry>Try again</button>' : ""}${decline ? '<button type="button" data-access-decline>Sign out</button>' : ""}</div>` : ""}</div></section>`;
  }
  function showAccessLoading(root, options3 = {}, onRetry, onDeclined) {
    root.innerHTML = accessLoadingHtml(options3);
    if (onRetry) root.querySelector("[data-access-retry]")?.addEventListener("click", onRetry);
    if (onDeclined) root.querySelector("[data-access-decline]")?.addEventListener("click", onDeclined);
  }

  // src/nda-ui.js
  function mountNdaGate(root, { request, onAccepted, onDeclined, onStateChange = void 0, product = "game-time", guardianToken = "", review = false }) {
    const originalClass = root.className;
    let alive = true, busy = false, status = null, guardianMode = Boolean(guardianToken), message = "";
    const el = (tag, text, attrs = {}) => {
      const n = document.createElement(tag);
      if (text) n.textContent = text;
      Object.assign(n, attrs);
      return n;
    };
    const button = (text, run) => {
      const n = el("button", text, { type: "button" });
      n.addEventListener("click", run);
      return n;
    };
    const api = (suffix = "", body) => request("/api/game-time/player/nda" + suffix, body === void 0 ? { method: "GET" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    function error(e) {
      if (!alive) return;
      message = e?.message || "Unable to connect. Please try again.";
      busy = false;
      render();
    }
    function legal(documentText) {
      const article = el("article", "", { className: "pbn-nda-document", tabIndex: 0 });
      article.setAttribute("aria-label", "Complete non-disclosure agreement");
      for (const line of documentText.split("\n")) {
        if (!line.trim()) continue;
        const heading = /^(#{1,3})\s+/.exec(line);
        const n = el(heading ? "h3" : "p", line.replace(/^#{1,3}\s+/, "").replaceAll("**", ""));
        article.append(n);
      }
      return article;
    }
    function render() {
      if (!alive) return;
      if (!status) {
        root.className = originalClass;
        showAccessLoading(root, { product, message: "Checking your account\u2026", progress: 0.26, error: busy ? "" : message, retry: !busy, decline: !busy && Boolean(onDeclined) }, () => void load(), onDeclined);
        return;
      }
      root.replaceChildren();
      root.className = "pbn-nda";
      const style = el("style", `@font-face{font-family:"PBN NDA Display";src:url('/nda-brand/display.ttf') format('truetype');font-style:normal;font-weight:700;font-display:swap}
@font-face{font-family:"PBN NDA Body";src:url('/nda-brand/body.ttf') format('truetype');font-style:normal;font-weight:400 700;font-display:swap}
.pbn-nda{position:relative;min-height:100%;box-sizing:border-box;background:radial-gradient(ellipse at 50% 0,rgba(38,120,255,.12),transparent 50%),#091522;color:#e9f2ff;font-family:var(--font-body,"PBN NDA Body"),system-ui,sans-serif;font-size:16px;line-height:1.5;padding:max(24px,env(safe-area-inset-top)) 20px max(32px,env(safe-area-inset-bottom));overflow:auto;isolation:isolate;color-scheme:dark}
.pbn-nda *{box-sizing:border-box}
.pbn-nda section{max-width:780px;margin:auto}
.pbn-nda .pbn-nda-brand{padding:0 0 20px;margin:0 0 24px;border-bottom:1px solid rgba(119,244,226,.22)}
.pbn-nda .pbn-nda-brand img{display:block;width:240px;height:89px;max-width:100%;object-fit:cover;object-position:center}
.pbn-nda h1,.pbn-nda h2,.pbn-nda article h3{font-family:var(--font-display,"PBN NDA Display"),"Arial Narrow",sans-serif}
.pbn-nda h1{font-size:clamp(44px,10vw,64px);font-weight:900;line-height:1;letter-spacing:.02em;color:#fff;margin:12px 0 20px}
.pbn-nda .legal-warning{font-size:18px;font-weight:700;line-height:1.5;color:#e9f2ff}
.pbn-nda h2{font-size:26px;font-weight:700;letter-spacing:.02em}
.pbn-nda .eyebrow{color:#59d8ff;letter-spacing:.14em;font-size:12px;font-weight:700}
.pbn-nda p{margin:12px 0}
.pbn-nda .muted{color:#a9bfd8}
.pbn-nda article{max-height:44vh;max-height:44dvh;min-height:200px;overflow:auto;background:linear-gradient(160deg,rgba(21,40,60,.96),rgba(13,27,42,.96));border:1px solid rgba(119,244,226,.22);border-radius:16px;padding:20px;margin:22px 0;white-space:normal;overscroll-behavior:contain;scrollbar-color:#476d85 #0c1c2d}
.pbn-nda article h3{font-size:22px;font-weight:700;line-height:1.2;letter-spacing:.02em;margin:20px 0 8px}
.pbn-nda article p{font-size:16px;line-height:1.65}
.pbn-nda label{display:block;margin:15px 0}
.pbn-nda input:not([type=checkbox]){display:block;width:100%;padding:14px;margin-top:7px;color:#e9f2ff;background:#07121c;border:1px solid rgba(255,255,255,.25);border-radius:12px;font:inherit}
.pbn-nda input[type=checkbox]{width:20px;height:20px;vertical-align:middle;margin:0 10px 3px 0;accent-color:#1de2d2}
.pbn-nda button,.pbn-nda a{font:inherit}
.pbn-nda button{cursor:pointer;border:1px solid rgba(89,216,255,.32);border-radius:12px;padding:13px 17px;margin:6px 10px 6px 0;color:#e9f2ff;background:rgba(12,28,45,.62);min-height:46px;font-weight:700;transition:border-color 140ms ease,background-color 140ms ease}
.pbn-nda button:hover{border-color:rgba(89,216,255,.58);background:rgba(16,42,64,.8)}
.pbn-nda button[type=submit]{border-color:transparent;background:linear-gradient(120deg,#2678ff,#1de2d2);color:#001722;font-weight:900}
.pbn-nda button[type=submit]:hover{box-shadow:0 8px 24px rgba(27,174,255,.2)}
.pbn-nda button:disabled{opacity:.5;cursor:wait}
.pbn-nda :focus-visible{outline:3px solid #59d8ff;outline-offset:3px}
.pbn-nda .notice{padding:14px;border-left:3px solid #59d8ff;background:rgba(37,81,130,.22);color:#d8f8ff}
.pbn-nda .error{color:#ffb9c0}
.pbn-nda .receipt{overflow-wrap:anywhere}
.pbn-nda a{color:#59d8ff;text-decoration:underline;text-underline-offset:3px}
@media(max-width:480px){.pbn-nda .pbn-nda-brand img{width:210px;height:78px}.pbn-nda article{padding:16px}}`);
      root.append(style);
      const section = el("section");
      root.append(section);
      const brand = el("header", null, { className: "pbn-nda-brand" });
      brand.append(el("img", null, { src: "/nda-brand/game-time-logo.png", alt: "PBN Game Time", width: 1080, height: 1023, decoding: "async" }));
      section.append(brand);
      section.append(el("p", "IMPORTANT LEGAL DOCUMENT", { className: "eyebrow" }), el("h1", status?.receipt ? "YOUR SIGNED NDA" : "THIS IS AN NDA"));
      const alert = el("p", message, { className: "error", role: "alert" });
      section.append(alert);
      if (!status) {
        section.append(el("p", busy ? "Loading your agreement\u2026" : "We need a connection to verify your agreement."), button("Try again", load));
        if (onDeclined) section.append(button("Sign out", onDeclined));
        return;
      }
      const receipt = status.receipt;
      if (receipt) {
        section.append(el("h2", "Your signed agreement"), el("p", `${receipt.signerName} \u2022 ${receipt.capacity === "GUARDIAN" ? "Parent / legal guardian" : "Adult recipient"}`), el("p", `Signed ${new Date(receipt.signedAt).toLocaleString()} \u2022 Version ${receipt.version}`), el("p", `Account: ${receipt.accountEmail}`, { className: "receipt" }), legal(receipt.document));
        const copy2 = JSON.stringify(receipt, null, 2);
        section.append(button("Copy signed agreement", async () => {
          try {
            await navigator.clipboard.writeText(copy2);
            message = "Signed copy copied.";
            render();
          } catch {
            const area = el("textarea", null, { value: copy2, readOnly: true, rows: 8 });
            section.append(area);
            area.focus();
            area.select();
          }
        }));
        if (!guardianToken) section.append(button("Continue to Game Time", () => onAccepted(receipt)));
        else section.append(el("p", "The account can now return to Game Time or Field Manager and select \u201CCheck signing status.\u201D"));
        return;
      }
      section.append(el("p", "By signing, you are entering a legally binding non-disclosure agreement with GRT Paintball LLC d/b/a Paintball Broadcast Network. Read the full NDA before signing.", { className: "legal-warning" }));
      section.append(el("p", "Read and sign this NDA to access PBN Game Time and Game Time Field Manager. One signature covers both apps and the website.", { className: "muted" }));
      section.append(el("p", "A breach can result in a permanent ban from PBN subscription services and legal action, as set out in the agreement.", { className: "notice" }));
      if (guardianToken) section.append(el("p", `Signing as parent or legal guardian for ${status.accountEmail}. Email confirmed by this private link: ${status.guardianEmail}.`));
      section.append(legal(status.document));
      const form = el("form");
      section.append(form);
      if (status.guardianRequired && !guardianToken) guardianMode = true;
      if (guardianMode && !guardianToken) {
        form.append(el("h2", "Parent or legal guardian required"), el("p", "Send a private signing link to your parent or legal guardian. They must open the email, read the agreement and sign for this account."));
        const email = el("input", null, { type: "email", required: true, autoComplete: "email", placeholder: "Parent or guardian email" }), label = el("label", "Parent or guardian email");
        label.append(email);
        form.append(label);
        form.append(el("button", busy ? "Sending\u2026" : "Email guardian signing link", { type: "submit", disabled: busy }));
        form.onsubmit = async (e) => {
          e.preventDefault();
          if (busy) return;
          busy = true;
          try {
            await api("/guardian-invite", { email: email.value });
            message = "Email sent. Ask your guardian to open the private signing link.";
            busy = false;
            render();
          } catch (e2) {
            error(e2);
          }
        };
        section.append(button("Check signing status", load));
        if (!status.guardianRequired) section.append(button("I am signing as an adult", () => {
          guardianMode = false;
          message = "";
          render();
        }));
      } else {
        const name = el("input", null, { type: "text", required: true, minLength: 3, maxLength: 160, autoComplete: "name" }), label = el("label", "Full legal name");
        label.append(name);
        form.append(label);
        const check = (text) => {
          const c = el("input", null, { type: "checkbox", required: true });
          const l = el("label");
          l.append(c, document.createTextNode(text));
          form.append(l);
          return c;
        };
        const majority = check("I have reached the age of legal majority where I live.");
        const guardian = guardianToken ? check("I am the parent or legal guardian of the user named above and have authority to sign in this capacity.") : null;
        const accepted = check(status.acknowledgement);
        form.append(el("button", busy ? "Saving signature\u2026" : "Sign NDA & Continue", { type: "submit", disabled: busy }));
        form.onsubmit = async (e) => {
          e.preventDefault();
          if (busy) return;
          busy = true;
          form.querySelector("button").disabled = true;
          try {
            const data = await api(guardianToken ? "/guardian" : "", { name: name.value, version: status.version, hash: status.hash, accepted: accepted.checked, majority: majority.checked, guardian: guardian?.checked ?? false, ...guardianToken ? { token: guardianToken } : {} });
            status = { ...status, receipt: data.receipt };
            message = "Your signature has been saved.";
            busy = false;
            render();
          } catch (e2) {
            if (e2.code === "NDA_VERSION_CHANGED") {
              status = null;
              message = e2.message;
              await load();
            } else error(e2);
          }
        };
        if (!guardianToken) section.append(button("I need a parent or guardian to sign", () => {
          guardianMode = true;
          message = "";
          render();
        }));
      }
      if (onDeclined) section.append(button("Decline & sign out", onDeclined));
      const help = el("a", "Account support", { href: "mailto:team@pbnetwork.tv", target: "_blank", rel: "noopener noreferrer" });
      section.append(help);
    }
    async function load() {
      busy = true;
      status = null;
      message = "";
      onStateChange?.({ loading: true, error: "" });
      render();
      try {
        const data = await api(guardianToken ? "/guardian" : "", guardianToken ? { action: "READ", token: guardianToken } : void 0);
        if (!alive) return;
        if (!data || !Object.prototype.hasOwnProperty.call(data, "receipt") || !data.receipt && (!data.version || !data.hash || !data.document || !data.acknowledgement)) throw Error("Your account access could not be verified. Please try again.");
        status = data;
        busy = false;
        if (data.receipt && !review && !guardianToken) {
          onAccepted(data.receipt);
          return;
        }
        render();
        onStateChange?.({ loading: false, error: "" });
      } catch (e) {
        if (!alive) return;
        onStateChange?.({ loading: false, error: e?.message || "Unable to check your agreement." });
        error(e);
      }
    }
    void load();
    return () => {
      alive = false;
      root.replaceChildren();
      root.className = originalClass;
    };
  }

  // src/venue-native.js
  var origin = "https://www.pbnetwork.tv";
  var apiPath = /^\/api\/(?:fields\/|game-time\/)/;
  function localPath(value) {
    if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
    const url = new URL(value, origin);
    return url.origin === origin ? url.pathname + url.search : null;
  }
  async function multipart(form) {
    const result = [];
    for (const [key, item] of form) {
      if (typeof item === "string") result.push({ key, type: "string", value: item });
      else {
        const value = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(Error("Could not read the selected image."));
          reader.readAsDataURL(item);
        });
        result.push({ key, type: "base64File", value, fileName: item.name.replace(/[\r\n"\\]/g, "_"), contentType: item.type || "application/octet-stream" });
      }
    }
    return result;
  }
  function installNativeVenue(session, request) {
    const fallback = window.fetch.bind(window);
    async function send(path, init, binary = false) {
      const member = await session();
      if (!member?.token) return new Response(null, { status: 401 });
      if (init.signal?.aborted) throw new DOMException("Request cancelled.", "AbortError");
      const headers = new Headers(init.headers);
      headers.set("Authorization", "Bearer " + member.token);
      headers.set("X-PBN-Native-Client", "game-time-controller");
      headers.set("X-PBN-Controller-Mode", "field-manager");
      let data = init.body, dataType;
      if (data instanceof FormData) {
        data = await multipart(data);
        dataType = "formData";
        headers.set("Content-Type", "multipart/form-data; boundary=PBN" + crypto.randomUUID());
      }
      if ((await session())?.token !== member.token) return new Response(null, { status: 401 });
      const response = await request({
        url: origin + path,
        method: init.method || "GET",
        headers: Object.fromEntries(headers),
        data,
        dataType,
        responseType: binary ? "blob" : "text",
        disableRedirects: true,
        connectTimeout: 15e3,
        readTimeout: 45e3
      });
      if (init.signal?.aborted) throw new DOMException("Request cancelled.", "AbortError");
      if ((await session())?.token !== member.token) return new Response(null, { status: 401 });
      if (response.status >= 300 && response.status < 400) throw Error("Unexpected venue redirect.");
      if (response.status === 428) window.dispatchEvent(new Event("pbn:nda-required"));
      const body = response.status === 204 || response.status === 205 ? null : binary && response.status === 200 ? Uint8Array.from(atob(response.data), (c) => c.charCodeAt(0)) : typeof response.data === "string" ? response.data : JSON.stringify(response.data);
      return new Response(body, { status: response.status, headers: response.headers });
    }
    window.fetch = (input2, init = {}) => {
      const path = typeof input2 === "string" && localPath(input2);
      return path && apiPath.test(path) ? send(path, init) : fallback(input2, init);
    };
    const media = /* @__PURE__ */ new Map();
    function release(image) {
      const entry = media.get(image);
      if (entry?.url) URL.revokeObjectURL(entry.url);
      media.delete(image);
    }
    function update(element) {
      if (element.tagName === "A") {
        const path2 = localPath(element.getAttribute("href"));
        if (path2?.startsWith("/game-time-controller/index.html?leaguePortal=")) {
          element.href = "./index.html?" + path2.split("?")[1];
          element.removeAttribute("target");
        } else if (path2?.startsWith("/game-time/")) element.href = origin + path2;
        return;
      }
      const value = element.getAttribute("src"), path = localPath(value);
      const previous = media.get(element);
      if (previous && (value === previous.url || path === previous.path)) return;
      release(element);
      if (!path) return;
      if (!apiPath.test(path)) {
        if (path.startsWith("/field-board-scenes/") || path.startsWith("/game-time/")) element.src = origin + path;
        return;
      }
      const entry = { path, url: null };
      media.set(element, entry);
      void send(path, {}, true).then(async (response) => {
        if (!response.ok || !response.headers.get("content-type")?.toLowerCase().startsWith("image/")) return;
        const blob = await response.blob();
        if (media.get(element) !== entry || element.getAttribute("src") !== value || !element.isConnected) return;
        entry.url = URL.createObjectURL(blob);
        element.src = entry.url;
      }).catch(() => {
      });
    }
    function visit(node) {
      if (node.nodeType !== 1) return;
      if (node.matches("img[src],a[href]")) update(node);
      node.querySelectorAll("img[src],a[href]").forEach(update);
    }
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") update(record.target);
        else record.addedNodes.forEach(visit);
      }
      for (const image of media.keys()) if (!image.isConnected) release(image);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href"] });
    visit(document.body);
  }

  // node_modules/@capacitor/app/dist/esm/index.js
  init_dist();
  var App = registerPlugin("App", {
    web: () => Promise.resolve().then(() => (init_web(), web_exports)).then((m) => new m.AppWeb())
  });

  // src/app.js
  init_dist();

  // native/controller-audio/index.js
  init_dist();
  var PBNControllerAudio = registerPlugin("PBNControllerAudio");

  // src/staff-invite.js
  function staffInviteFromLink(value, controllerOrigin = "https://www.pbnetwork.tv") {
    try {
      const url = new URL(value);
      const native = url.protocol === "pbngametimecontroller:" && url.host === "staff" && url.pathname === "/join";
      const web = url.origin === "https://www.pbnetwork.tv" && url.pathname === "/game-time/staff/join";
      const controller = url.origin === controllerOrigin && url.pathname === "/game-time-controller/index.html";
      const code = url.searchParams.get("code");
      if (!native && !web && !controller || !code || !/^[a-z0-9]{6}$/i.test(code)) return null;
      const day = url.searchParams.get("day");
      return { code: code.toUpperCase(), day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null };
    } catch {
      return null;
    }
  }
  function staffInviteLink(code, day) {
    const url = new URL("https://www.pbnetwork.tv/game-time/staff/join");
    url.searchParams.set("code", code);
    if (day) url.searchParams.set("day", day);
    return url.toString();
  }

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/index.js
  init_dist();
  init_definitions();
  var proxy = registerPlugin("SecureStorage", {
    web: async () => {
      const module = await Promise.resolve().then(() => (init_web2(), web_exports2));
      return new module.SecureStorageWeb();
    },
    ios: async () => {
      const module = await Promise.resolve().then(() => (init_native(), native_exports));
      return new module.SecureStorageNative(proxy);
    },
    android: async () => {
      const module = await Promise.resolve().then(() => (init_native(), native_exports));
      return new module.SecureStorageNative(proxy);
    }
  });

  // src/controller-rules.js
  function controllerDeckStyle(configured, hasInactiveMatch) {
    if (/^single(?:[ -]deck)?$/i.test(String(configured ?? "").trim())) return "single";
    return hasInactiveMatch ? "split" : "single";
  }
  function raceToComplete(match, format2, pointLimit, deckStyle) {
    const limit = Number(pointLimit);
    return String(format2).toLowerCase() === "race-to" && deckStyle !== "split" && Number.isInteger(limit) && limit > 0 && limit <= 7 && Math.max(match.leftScore, match.rightScore) >= limit && match.leftScore !== match.rightScore;
  }
  function applyMatchTerms(controller, terms) {
    if (!terms) return controller;
    const next = structuredClone(controller), gameMs = terms.mode === "TIMED" ? terms.matchMinutes * 6e4 : 432e5;
    next.matchTerms = structuredClone(terms);
    next.gameMs = gameMs;
    next.breakMs = terms.breakSeconds * 1e3;
    next.breakDefaultMs = next.breakMs;
    next.timeoutsUsed = {};
    if (next.activeMatch) next.activeMatch.gameMs = gameMs;
    if (next.inactiveMatch) next.inactiveMatch.gameMs = gameMs;
    return next;
  }
  function useTeamTimeout(controller, terms, side, remaining, atTap = remaining) {
    if (!terms || !["READY", "BREAK_RUNNING", "BREAK_PAUSED"].includes(controller.phase)) throw new Error("Timeouts can be called between points.");
    if (!(remaining > 0 && atTap >= 1e4)) throw new Error("Timeouts close below 10 seconds on the break clock.");
    const teamId = side === "left" ? controller.activeMatch.leftPhysicalTeamId : controller.activeMatch.rightPhysicalTeamId;
    const used = controller.timeoutsUsed?.[teamId] || 0;
    if (used >= terms.timeoutsPerTeam) throw new Error("This team has no timeouts remaining.");
    const next = structuredClone(controller);
    next.timeoutsUsed = { ...next.timeoutsUsed, [teamId]: used + 1 };
    next.breakMs = remaining + terms.timeoutSeconds * 1e3;
    return next;
  }
  function parseMercyRuleLead(value) {
    if (value == null || String(value).trim() === "") return null;
    const lead = Number(value);
    if (!Number.isInteger(lead) || lead < 1 || lead > 1e3) throw Error("Enter a whole-number mercy lead from 1 to 1000, or leave it blank.");
    return lead;
  }
  function mercyRuleLead(event) {
    if (!event || event.coinChallenge || event.agreementRevision || !(event.eventType === "Paintball tournament" || event.source === "local")) return null;
    const lead = event.matchTerms?.mercyRuleLead ?? (event.source === "local" && !event.matchTerms ? event.mercyRuleLead : void 0);
    return typeof lead === "number" && Number.isInteger(lead) && lead >= 1 && lead <= 1e3 ? lead : null;
  }
  function mercyRuleReached(match, event) {
    const lead = mercyRuleLead(event);
    return lead !== null && Number.isInteger(match?.leftScore) && Number.isInteger(match?.rightScore) && Math.abs(match.leftScore - match.rightScore) >= lead;
  }

  // src/point-flow.js
  var POINT_TYPES = Object.freeze([
    Object.freeze({ kind: "approve", label: "Approve", voice: "Point approved" }),
    Object.freeze({ kind: "reverse", label: "Reverse", voice: "Point reversed" }),
    Object.freeze({ kind: "none", label: "No points", voice: "No points" })
  ]);
  var WAITING = "POINT_STOPPED_WAITING_DECISION";
  var MAX_SCORE = 1e3;
  var copy = (value) => structuredClone(value);
  var typeFor = (kind) => POINT_TYPES.find((type) => type.kind === kind);
  function activeMatch(controller) {
    const match = controller?.activeMatch;
    if (!match?.id || !match.leftTeamId || !match.rightTeamId || match.leftTeamId === match.rightTeamId) {
      throw new Error("A match with two assigned teams is required.");
    }
    for (const score of [match.leftScore, match.rightScore]) {
      if (!Number.isSafeInteger(score) || score < 0 || score > MAX_SCORE) {
        throw new Error("Team scores must be between 0 and 1000.");
      }
    }
    return match;
  }
  function remainingTime(value, fallback) {
    const safe = Number.isFinite(value) ? value : Number.isFinite(fallback) ? fallback : 0;
    return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(safe)));
  }
  function physicalTeam(match, side) {
    if (side !== "left" && side !== "right") throw new Error("Choose the left or right team.");
    const teamId = side === "left" ? match.leftPhysicalTeamId : match.rightPhysicalTeamId;
    if (teamId !== match.leftTeamId && teamId !== match.rightTeamId) {
      throw new Error("This pit is not assigned to either team.");
    }
    return teamId;
  }
  function freshDraft(controller, gameMs, { id, at } = {}) {
    const match = activeMatch(controller);
    return {
      id: id || `${match.id}:point:${(controller.pointHistory?.length || 0) + 1}:${gameMs}`,
      matchId: match.id,
      kind: null,
      baseline: {
        leftTeamId: match.leftTeamId,
        rightTeamId: match.rightTeamId,
        leftScore: match.leftScore,
        rightScore: match.rightScore
      },
      deltas: { [match.leftTeamId]: 0, [match.rightTeamId]: 0 },
      gameMs,
      at: at ?? null
    };
  }
  function validateDraft(controller) {
    if (controller?.phase !== WAITING || !controller.pointDraft) {
      throw new Error("Stop the game with Base before recording a point.");
    }
    const match = activeMatch(controller);
    const draft = controller.pointDraft;
    const baseline = draft.baseline;
    if (!draft.id || draft.matchId !== match.id || baseline?.leftTeamId !== match.leftTeamId || baseline?.rightTeamId !== match.rightTeamId) {
      throw new Error("This pending point belongs to a different match or team assignment.");
    }
    if (baseline.leftScore !== match.leftScore || baseline.rightScore !== match.rightScore) {
      throw new Error("The match score changed while this point was pending. Undo or reopen the point.");
    }
    if (draft.kind !== null && !typeFor(draft.kind)) throw new Error("Choose Approve, Reverse, or No points.");
    if (!draft.deltas || typeof draft.deltas !== "object" || Array.isArray(draft.deltas)) {
      throw new Error("This pending point has invalid score adjustments.");
    }
    const teamIds = [match.leftTeamId, match.rightTeamId];
    for (const teamId of Object.keys(draft.deltas)) {
      if (!teamIds.includes(teamId)) throw new Error("This pending point includes an unknown team.");
    }
    for (const [teamId, score] of [[match.leftTeamId, match.leftScore], [match.rightTeamId, match.rightScore]]) {
      const delta = draft.deltas[teamId] ?? 0;
      if (!Number.isSafeInteger(delta) || score + delta < 0 || score + delta > MAX_SCORE) {
        throw new Error("Point adjustments must keep team scores between 0 and 1000.");
      }
    }
    if (controller.pointHistory?.some((point) => point.pointId === draft.id)) {
      throw new Error("This point has already been recorded.");
    }
    return draft;
  }
  function beginPointDraft(controller, remainingGameMs = controller?.gameMs, metadata = {}) {
    if (!["POINT_LIVE", "GAME_PAUSED"].includes(controller?.phase)) {
      throw new Error("Base is available while a point is playing or paused.");
    }
    activeMatch(controller);
    const next = copy(controller);
    next.gameMs = remainingTime(remainingGameMs, controller.gameMs);
    next.activeMatch.gameMs = next.gameMs;
    next.activeAnchor = null;
    next.phase = WAITING;
    next.pendingBaseSide = null;
    next.pointDraft = freshDraft(next, next.gameMs, metadata);
    return next;
  }
  function normalizePointDraft(controller) {
    if (controller?.phase !== WAITING) return controller;
    if (controller.pointDraft) {
      validateDraft(controller);
      return controller;
    }
    activeMatch(controller);
    const next = copy(controller);
    next.gameMs = remainingTime(controller.gameMs);
    next.activeMatch.gameMs = next.gameMs;
    next.activeAnchor = null;
    next.pendingBaseSide = null;
    next.pointDraft = freshDraft(next, next.gameMs);
    return next;
  }
  function selectPointType(controller, kind) {
    if (!typeFor(kind)) throw new Error("Choose Approve, Reverse, or No points.");
    const current = normalizePointDraft(controller);
    validateDraft(current);
    const next = copy(current);
    next.pointDraft.kind = kind;
    if (kind === "none") {
      next.pointDraft.deltas = { [next.activeMatch.leftTeamId]: 0, [next.activeMatch.rightTeamId]: 0 };
    }
    return next;
  }
  function adjustPointScore(controller, physicalSide, delta) {
    if (!Number.isSafeInteger(delta) || delta === 0) throw new Error("Use a whole-point score adjustment.");
    const current = normalizePointDraft(controller);
    const draft = validateDraft(current);
    if (draft.kind === "none") throw new Error("No points leaves both scores unchanged. Choose Approve or Reverse to adjust a score.");
    if (!typeFor(draft.kind)) throw new Error("Choose Approve or Reverse before adjusting a team score.");
    const match = current.activeMatch;
    const teamId = physicalTeam(match, physicalSide);
    const baselineScore = teamId === match.leftTeamId ? draft.baseline.leftScore : draft.baseline.rightScore;
    const target = Math.max(0, Math.min(MAX_SCORE, baselineScore + (draft.deltas[teamId] ?? 0) + delta));
    const next = copy(current);
    next.pointDraft.deltas[teamId] = target - baselineScore;
    return next;
  }
  function previewPointScore(controller, physicalSide) {
    const match = activeMatch(controller);
    const teamId = physicalTeam(match, physicalSide);
    const score = teamId === match.leftTeamId ? match.leftScore : match.rightScore;
    if (controller.phase !== WAITING || !controller.pointDraft) return score;
    const draft = validateDraft(controller);
    return score + (draft.kind === "none" ? 0 : draft.deltas[teamId] ?? 0);
  }
  function commitPointDraft(controller, { at } = {}) {
    const current = normalizePointDraft(controller);
    const draft = validateDraft(current);
    const type = typeFor(draft.kind);
    if (!type) throw new Error("Choose Approve, Reverse, or No points before starting the break.");
    const match = current.activeMatch;
    const adjustments = draft.kind === "none" ? { [match.leftTeamId]: 0, [match.rightTeamId]: 0 } : { [match.leftTeamId]: draft.deltas[match.leftTeamId] ?? 0, [match.rightTeamId]: draft.deltas[match.rightTeamId] ?? 0 };
    if (draft.kind !== "none" && !Object.values(adjustments).some((delta) => delta !== 0)) {
      throw new Error("Adjust a team score before starting the break, or choose No points.");
    }
    const next = copy(current);
    next.activeMatch.leftScore = draft.baseline.leftScore + adjustments[match.leftTeamId];
    next.activeMatch.rightScore = draft.baseline.rightScore + adjustments[match.rightTeamId];
    next.gameMs = remainingTime(current.gameMs, draft.gameMs);
    next.activeMatch.gameMs = next.gameMs;
    next.activeAnchor = null;
    const gainingTeams = Object.keys(adjustments).filter((teamId) => adjustments[teamId] > 0);
    const scoringTeamId = gainingTeams.length === 1 ? gainingTeams[0] : null;
    const scoringTeam = scoringTeamId === match.leftTeamId ? match.leftTeam : scoringTeamId === match.rightTeamId ? match.rightTeam : null;
    const scoringPhysicalSide = !scoringTeamId ? null : scoringTeamId === match.leftPhysicalTeamId ? "left" : "right";
    const decision = {
      at: at ?? draft.at ?? null,
      pointId: draft.id,
      matchId: draft.matchId,
      kind: draft.kind,
      decision: draft.kind === "none" ? "no_point" : draft.kind,
      baseSide: null,
      scoringTeamId,
      scoringTeam,
      gameMs: next.gameMs,
      adjustments,
      baseline: copy(draft.baseline),
      scores: { leftScore: next.activeMatch.leftScore, rightScore: next.activeMatch.rightScore }
    };
    next.pointHistory = [...next.pointHistory || [], copy(decision)];
    next.pendingBaseSide = null;
    next.pointDraft = null;
    next.phase = "POINT_CONFIRMED";
    next.pointConfirmation = {
      ...copy(decision),
      scoringPhysicalSide,
      label: `${type.voice.toUpperCase()}${scoringTeam ? ` \xB7 ${scoringTeam}` : ""}`
    };
    return { controller: next, voice: type.voice, decision };
  }
  function startingEnd(match, pit) {
    if (!["left", "right"].includes(pit)) throw Error("Choose a pit.");
    const id = pit === "left" ? match.leftTeamId : match.rightTeamId;
    return id === match.leftPhysicalTeamId ? "left" : "right";
  }
  function resolveSelectedPoint(controller, kind, pit, metadata = {}) {
    if (!["approve", "reverse", "none"].includes(kind)) throw Error("Choose a valid point decision.");
    let c = selectPointType(controller, "none");
    if (kind !== "none") {
      const side = startingEnd(c.activeMatch, pit), before = previewPointScore(c, side);
      c = adjustPointScore(selectPointType(c, kind), side, 1);
      if (previewPointScore(c, side) !== before + 1) throw Error("The team has reached the score limit.");
    }
    return commitPointDraft(c, metadata);
  }

  // src/towel-flow.js
  var fieldPointKey = (c) => [c?.activeMatch?.id, c?.activeAnchor?.startedAt ?? "stopped", c?.pointHistory?.length ?? 0].join(":");
  function towelPoint(controller, teamId, remainingMs, metadata = {}) {
    const match = controller?.activeMatch;
    if (controller?.phase !== "POINT_LIVE" || !match || ![match.leftTeamId, match.rightTeamId].includes(teamId)) throw Error("Towel is available for an assigned team during live play.");
    const next = beginPointDraft(controller, remainingMs, metadata);
    next.breakMs = next.nextBreakMs ?? next.breakDefaultMs;
    next.lastTowel = { id: metadata.id ?? next.pointDraft.id, pointId: next.pointDraft.id, matchId: match.id, teamId, teamName: teamId === match.leftTeamId ? match.leftTeam : match.rightTeam, at: metadata.at ?? (/* @__PURE__ */ new Date()).toISOString(), source: metadata.source ?? "OPERATOR" };
    const side = teamId === match.leftPhysicalTeamId ? "right" : "left";
    const before = previewPointScore(next, side);
    const staged = adjustPointScore(selectPointType(next, "approve"), side, 1);
    if (previewPointScore(staged, side) !== before + 1) throw Error("The opponent has reached the score limit.");
    return commitPointDraft(staged, { at: next.lastTowel.at }).controller;
  }
  function captainTimeout(controller, terms, teamId, remainingMs, metadata = {}) {
    const match = controller?.activeMatch;
    if (!match || ![match.leftTeamId, match.rightTeamId].includes(teamId)) throw Error("Choose a team in the active match.");
    const side = teamId === match.leftPhysicalTeamId ? "left" : teamId === match.rightPhysicalTeamId ? "right" : null;
    if (!side) throw Error("The team is not assigned to a pit.");
    const anchor = controller.activeAnchor;
    const atTap = Number.isFinite(metadata.timeoutAt) && anchor?.kind === "break" ? anchor.startingMs - Math.max(0, metadata.timeoutAt - anchor.startedAt) : remainingMs;
    const next = useTeamTimeout(controller, terms, side, remainingMs, atTap);
    if (next.phase === "BREAK_RUNNING") next.activeAnchor = { kind: "break", startedAt: metadata.nowMs ?? Date.now(), startingMs: next.breakMs };
    next.lastTeamTimeout = { id: metadata.id, matchId: match.id, teamId, teamName: teamId === match.leftTeamId ? match.leftTeam : match.rightTeam, at: metadata.at ?? (/* @__PURE__ */ new Date()).toISOString(), source: metadata.source ?? "OPERATOR" };
    return next;
  }

  // src/controller-view.js
  var escape3 = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
  var icon = (name) => {
    const paths2 = {
      undo: '<path d="M4 8h7a8 8 0 1 1-7 12M4 8l5-5M4 8l5 5"/>',
      home: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
      pause: '<rect x="5" y="3" width="5" height="18" rx="1.3" fill="currentColor" stroke="none"/><rect x="14" y="3" width="5" height="18" rx="1.3" fill="currentColor" stroke="none"/>',
      play: '<path d="m7 3 15 9-15 9z" fill="currentColor" stroke="none"/>',
      tools: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'
    };
    return `<svg class="arena-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths2[name] || ""}</svg>`;
  };
  var disabled = (enabled) => enabled ? "" : " disabled";
  function isFinalBreakCountdown(milliseconds) {
    return Number.isFinite(milliseconds) && milliseconds >= 0 && milliseconds <= 1e4;
  }
  function inactiveMarkup(match) {
    if (!match) return "";
    return `<section class="arena-inactive" aria-label="${escape3(match.label || "Game 2")}, inactive">
    <div class="arena-inactive-heading"><strong>${escape3(match.label || "Game 2")}</strong><span>${match.finishReason === "MERCY_RULE" ? "Mercy rule \xB7 final" : match.complete ? "Final" : "Inactive"}</span></div>
    <div class="arena-inactive-match">
      <div class="arena-inactive-team"><span title="${escape3(match.leftName)}">${escape3(match.leftName)}</span><strong>${escape3(match.leftScore)}</strong></div>
      <span class="arena-inactive-clock" aria-label="Remaining game time ${escape3(match.clock)}">${escape3(match.clock)}</span>
      <div class="arena-inactive-team arena-inactive-team-right"><span title="${escape3(match.rightName)}">${escape3(match.rightName)}</span><strong>${escape3(match.rightScore)}</strong></div>
    </div>
  </section>`;
  }
  function teamMarkup(side, active, view) {
    const left = side === "left";
    const name = left ? active.leftName : active.rightName;
    const pit = (left ? active.pitLeft : active.pitRight) || (left ? "Pit 1" : "Pit 2");
    const score = left ? active.leftScore : active.rightScore;
    const minusOverride = left ? view.scoreMinusLeftEnabled : view.scoreMinusRightEnabled;
    const canScore = Boolean(view.scoreEnabled && !view.settled);
    const canSubtract = canScore && (minusOverride ?? Number(score) > 0);
    const button = (operation) => {
      const plus = operation === "plus";
      return `<button type="button" class="arena-button arena-score-button" data-action="score-${operation}" data-side="${side}" aria-label="${plus ? "Add" : "Subtract"} one point ${plus ? "to" : "from"} ${escape3(name)}, ${escape3(pit)}"${disabled(plus ? canScore : canSubtract)}><span aria-hidden="true">${plus ? "+" : "\u2212"}</span></button>`;
    };
    const longName = String(name ?? "").length > 18;
    const reviewing = view.phase === "POINT_STOPPED_WAITING_DECISION", chosen = reviewing && view.selectedTeam === side;
    const end = (left ? active.leftStartingEnd : active.rightStartingEnd) || side;
    const teamContent = `<div class="arena-pit"><i aria-hidden="true"></i><span>${escape3(pit)}</span></div>
    <h3 class="arena-team-name${longName ? " arena-team-name-long" : ""}" title="${escape3(name)}">${escape3(name)}</h3><small class="arena-starting-end">Starting end: ${escape3(end)}</small>
    <strong class="arena-score"${Number(score) >= 100 ? " data-long-score" : ""} aria-label="${escape3(name)} score ${escape3(score)}">${escape3(score)}</strong>`;
    return `<section class="arena-team arena-team-${side}" aria-label="${escape3(pit)}, ${escape3(name)}">
    ${reviewing ? `<button type="button" class="arena-point-team${chosen ? " is-selected" : ""}" data-action="select-point-team" data-side="${side}" aria-pressed="${chosen}" aria-label="Select ${escape3(name)} to receive the point"${disabled(view.typeEnabled && !view.settled)}>${teamContent}<small>${chosen ? "SELECTED \xB7 +1" : "SELECT TEAM"}</small></button>` : `${teamContent}<div class="arena-score-controls">${button("minus") + button("plus")}</div>`}
  </section>`;
  }
  function renderControllerView(view) {
    const active = view.active || {};
    const canUndo = Boolean(view.undoEnabled && !view.settled);
    const selectedType = ["approve", "reverse", "none"].includes(view.selectedType) ? view.selectedType : null;
    const breakEditable = view.breakEditable !== false && !view.settled;
    const types = [["approve", "Approve"], ["reverse", "Reverse"], ["none", "No point"]];
    const reviewing = view.phase === "POINT_STOPPED_WAITING_DECISION";
    const changes = ["left", "right"].flatMap((side) => {
      const delta = (active[side + "Preview"] ?? active[side + "Score"]) - active[side + "Score"];
      return delta ? [escape3(active[side + "Name"]) + " " + (delta > 0 ? "+" : "") + delta] : [];
    });
    const hasPreview = selectedType === "none" || changes.length > 0;
    function pitCalls(side) {
      const name = escape3(active[side + "Name"]);
      const left = active[side + "Timeouts"] ?? 0;
      return `<div class="arena-pit-actions"><strong>${name}</strong>
      ${view.hasTimeouts ? `<button type="button" class="arena-button arena-pit-timeout" data-action="team-timeout" data-side="${side}" aria-label="${name} timeout"${disabled(view.timeoutEnabled && left > 0 && !view.settled)}>Timeout<small>${escape3(left)} left</small></button>` : ""}
      <button type="button" class="arena-button arena-towel" data-action="manual-towel" data-side="${side}" aria-label="Concede point for ${name}"${disabled(view.towelEnabled && !view.settled)}>Concede point</button>
    </div>`;
    }
    const headerAction = view.eventCode ? `<button type="button" class="arena-event-code" data-action="copy-event-code" aria-label="Copy event code ${escape3(view.eventCode)}"><small>Event code</small><strong>${escape3(view.eventCode)}</strong></button>` : `<button type="button" class="arena-header-undo" data-action="undo" aria-label="Undo last controller action"${disabled(canUndo)}>${icon("undo")}</button>`;
    return `<div class="arena-controller${view.inactive ? " arena-split" : " arena-single"}${view.completionMarkup ? " arena-complete" : ""}" data-controller-phase="${escape3(view.phase)}">
  <div class="arena-atmosphere" aria-hidden="true"><i class="arena-bunker arena-bunker-one"></i><i class="arena-bunker arena-bunker-two"></i><i class="arena-bunker arena-bunker-three"></i><i class="arena-bunker arena-bunker-four"></i></div>
  <header class="arena-header"><span class="arena-brand" aria-label="PBN">PBN</span><div class="arena-heading"><h1>${escape3(view.title || "Match Controller")}</h1>${view.syncMarkup || ""}</div>${headerAction}</header>
  ${inactiveMarkup(view.inactive)}
  <section class="arena-active" aria-label="${escape3(active.label || "Game 1")}, active">
    <div class="arena-active-heading"><h2>${escape3(active.label || "Game 1")}</h2><span>${view.settled ? "Final" : "Active"}</span></div>
    <div class="arena-scoreboard${view.sideSwapFading ? " is-swapping" : ""}">${teamMarkup("left", active, view)}<div class="arena-clock-stack">
      <span class="arena-clock-label">Game time</span>
      <strong id="gameClock" class="arena-game-clock${active.gameClock === "Untimed" ? " untimed" : ""}">${escape3(active.gameClock)}</strong>
      <div class="arena-break-stack"><span>${["POINT_LIVE", "GAME_PAUSED", "POINT_STOPPED_WAITING_DECISION"].includes(view.phase) ? "Next break" : "Break"}</span><button type="button" id="breakClock" class="arena-break-clock${view.breakWarning ? " warning" : ""}" data-action="set-break" aria-label="Set break clock, ${escape3(active.breakClock)}"${disabled(breakEditable)}>${escape3(active.breakClock)}</button></div>
      ${active.raceTo ? `<small class="arena-race">Race to ${escape3(active.raceTo)}</small>` : ""}
    </div>
    ${teamMarkup("right", active, view)}</div>
    <p class="arena-clock-status" role="status">${escape3(active.status || "Clock stopped")}</p>
    <div class="arena-clock-controls">
      <button type="button" class="arena-button arena-clock-button" data-action="base"${disabled(view.baseEnabled && !view.settled)}>Base</button>
      <button type="button" class="arena-button arena-clock-button" data-action="pause"${disabled(view.pauseEnabled && !view.settled)}>${icon(view.paused ? "play" : "pause")}<span>${view.paused ? "Resume" : "Pause"}</span></button>
    </div>
    <div class="arena-towel-controls" role="group" aria-label="Pit controls">${pitCalls("left")}${pitCalls("right")}</div>
    ${view.towelNotice ? `<p class="arena-towel-notice" role="alert">${escape3(view.towelNotice)}</p>` : ""}
    ${view.fieldConnections === false ? "" : '<button type="button" class="arena-button arena-connections" data-action="field-connections">Pit screens & GameTime controls</button>'}
    <div class="arena-point-type"><p id="arenaPointTypeLabel">Point type</p><div class="arena-type-options" role="group" aria-labelledby="arenaPointTypeLabel">${types.map(([kind, label]) => `<button type="button" class="arena-button arena-type-button${selectedType === kind ? " is-selected" : ""}" data-action="point-type" data-kind="${kind}" aria-pressed="${selectedType === kind}"${disabled(view.typeEnabled && !view.settled && (kind === "none" || ["left", "right"].includes(view.selectedTeam)))}>${label}</button>`).join("")}</div></div>

    ${reviewing ? `<div class="arena-review" role="status"><strong>${view.selectedTeam ? "Award 1 point to " + escape3(active[view.selectedTeam + "Name"]) : "Select the team receiving the point, or choose No point."}</strong></div>` : ""}
    ${view.completionMarkup ? `<section class="arena-completion" aria-label="Match result">${view.completionMarkup}</section>` : ""}
    ${!reviewing ? `<button type="button" class="arena-button arena-start-break" data-action="start-break"${disabled(view.startBreakEnabled && !view.settled)}>${icon("play")}<span>Start</span></button>` : ""}
  </section>
  <footer class="arena-footer${view.hasEventTools ? " arena-footer-with-tools" : ""}">
    <button type="button" class="arena-footer-button arena-undo" data-action="undo"${disabled(canUndo)}>${icon("undo")}<span>Undo last action</span></button>
    ${view.hasEventTools ? `<button type="button" class="arena-footer-button arena-tools" data-action="event-tools" aria-label="Event tools, schedule and match rules">${icon("tools")}<span>Event tools</span></button>` : ""}
    <button type="button" class="arena-footer-button arena-home" data-route="command-home">${icon("home")}<span>Home</span></button>
  </footer>
</div>`;
  }

  // src/controller-audio.js
  var VOICE_ASSETS = Object.freeze({
    base: "audio/voice-base.mp3",
    "point approved": "audio/voice-point-approved.mp3",
    "point reversed": "audio/voice-point-reversed.mp3",
    "game stopped": "audio/voice-game-stopped.mp3"
  });
  var isAudioCancellation = (error) => ["CANCELLED", "INTERRUPTED", "canceled", "interrupted"].includes(error?.code || error?.error);
  var failure = (message, code = "PLAYBACK_ERROR") => Object.assign(new Error(message), { code });
  var voiceKey = (text) => String(text).trim().replace(/[.!]+$/, "").toLowerCase();
  function createMediaChannel({ createAudio, setTimer, clearTimer }) {
    let player;
    let active;
    let revision = 0;
    let unlocked = false;
    function getPlayer(asset) {
      if (!player) {
        player = createAudio();
        player.preload = "auto";
        player.setAttribute("playsinline", "");
      }
      const path = `./${asset}`;
      if (player.getAttribute("src") !== path) {
        player.src = path;
        player.load();
      }
      return player;
    }
    function stop() {
      revision += 1;
      const previous = active;
      active = null;
      if (previous) {
        clearTimer(previous.timer);
        previous.reject(failure("Audio cancelled", "CANCELLED"));
      }
      if (player) {
        player.onended = null;
        player.onerror = null;
        player.pause();
      }
    }
    function unlock(asset) {
      if (unlocked || active) return Promise.resolve();
      const token = revision;
      try {
        const audio = getPlayer(asset);
        audio.volume = 0;
        return Promise.resolve(audio.play()).then(() => {
          unlocked = true;
          if (token !== revision) return;
          audio.pause();
          audio.currentTime = 0;
          audio.volume = 1;
        }, () => {
          if (token === revision) audio.volume = 1;
        });
      } catch {
        return Promise.resolve();
      }
    }
    function play(asset, timeoutMs) {
      stop();
      return new Promise((resolve, reject) => {
        let audio;
        const job = { resolve, reject, timer: null };
        active = job;
        const finish = (error) => {
          if (active !== job) return;
          active = null;
          clearTimer(job.timer);
          audio.onended = null;
          audio.onerror = null;
          if (error) audio.pause();
          if (error) reject(error);
          else resolve();
        };
        try {
          audio = getPlayer(asset);
          audio.currentTime = 0;
          audio.volume = 1;
          audio.onended = () => finish();
          audio.onerror = () => finish(failure(`Could not load ${asset}`));
          job.timer = setTimer(() => finish(failure(`Playback timed out: ${asset}`, "PLAYBACK_TIMEOUT")), timeoutMs);
          Promise.resolve(audio.play()).then(() => {
            unlocked = true;
          }, finish);
        } catch (error) {
          active = null;
          clearTimer(job.timer);
          reject(error);
        }
      });
    }
    return { play, stop, unlock };
  }
  function createControllerAudio({
    native = null,
    createAudio = () => new Audio(),
    speech = globalThis.speechSynthesis,
    Utterance = globalThis.SpeechSynthesisUtterance,
    setTimer = globalThis.setTimeout,
    clearTimer = globalThis.clearTimeout,
    onError = () => {
    }
  } = {}) {
    const voice = native ? null : createMediaChannel({ createAudio, setTimer, clearTimer });
    const cue = native ? null : createMediaChannel({ createAudio, setTimer, clearTimer });
    let utteranceJob = null;
    let queue = [];
    let active = null;
    let stopCount = 0;
    function report(error) {
      if (!isAudioCancellation(error)) onError(error);
    }
    function stopWebSpeech() {
      const previous = utteranceJob;
      utteranceJob = null;
      if (previous) {
        clearTimer(previous.timer);
        previous.utterance.onend = null;
        previous.utterance.onerror = null;
        previous.reject(failure("Speech cancelled", "CANCELLED"));
      }
      speech?.cancel();
    }
    function webSpeak(text) {
      return new Promise((resolve, reject) => {
        if (!speech || !Utterance) return reject(failure("Speech is not supported on this device", "UNAVAILABLE"));
        const utterance = new Utterance(text);
        const job = { utterance, reject, timer: null };
        utteranceJob = job;
        const finish = (error) => {
          if (utteranceJob !== job) return;
          utteranceJob = null;
          clearTimer(job.timer);
          utterance.onend = null;
          utterance.onerror = null;
          if (error?.code === "PLAYBACK_TIMEOUT") speech.cancel();
          if (error) reject(error);
          else resolve();
        };
        utterance.lang = "en-US";
        utterance.rate = 0.86;
        utterance.volume = 1;
        utterance.onend = () => finish();
        utterance.onerror = (event) => finish(failure("Voice announcement failed", event.error || "SPEECH_ERROR"));
        job.timer = setTimer(() => finish(failure("Voice announcement timed out", "PLAYBACK_TIMEOUT")), Math.max(8e3, text.length * 150));
        try {
          if (speech.paused) speech.resume();
          speech.speak(utterance);
        } catch (error) {
          finish(error);
        }
      });
    }
    function synthesize(text) {
      return native ? native.speak({ text, rate: 0.86, volume: 1 }) : webSpeak(text);
    }
    function announce(text) {
      const asset = VOICE_ASSETS[voiceKey(text)];
      if (!asset) return synthesize(text);
      const playback = native ? native.play({ asset, channel: "voice", volume: 1 }) : voice.play(asset, 8e3);
      return Promise.resolve(playback).catch((error) => {
        if (isAudioCancellation(error)) throw error;
        return synthesize(text);
      });
    }
    function pump() {
      if (active || stopCount || !queue.length) return;
      const job = queue.shift();
      active = job;
      const finish = (error) => {
        if (active !== job) return;
        active = null;
        job.resolve(!error);
        if (error) report(error);
        pump();
      };
      try {
        Promise.resolve(announce(job.text)).then(async () => {
          for (let tick = 0; tick < job.beeps; tick += 1) {
            if (active !== job || stopCount) return;
            const asset = "audio/field-reference-beep.mp3";
            await (native ? native.play({ asset, channel: "voice", volume: 1 }) : voice.play(asset, 1800));
            if (tick + 1 < job.beeps && active === job) await new Promise((resolve) => setTimer(resolve, 100));
          }
          finish();
        }, finish).catch(finish);
      } catch (error) {
        finish(error);
      }
    }
    function clearAnnouncements(allChannels = false) {
      const previous = active;
      active = null;
      previous?.resolve(false);
      queue.splice(0).forEach((job) => job.resolve(false));
      stopCount += 1;
      const done = () => {
        stopCount -= 1;
        pump();
      };
      try {
        const stopping = native ? allChannels ? native.stop() : native.stopSpeech() : (() => {
          voice.stop();
          stopWebSpeech();
          if (allChannels) cue.stop();
        })();
        if (stopping?.then) return stopping.then(done, (error) => {
          report(error);
          done();
        });
        done();
      } catch (error) {
        report(error);
        done();
      }
      return Promise.resolve();
    }
    function say(text, { interrupt = true, beeps = 0 } = {}) {
      const message = String(text || "").trim();
      if (!message) return Promise.resolve(false);
      return new Promise((resolve) => {
        if (interrupt) clearAnnouncements();
        queue.push({ text: message, beeps: Math.min(3, Math.max(0, Math.floor(beeps))), resolve });
        pump();
      });
    }
    return {
      say,
      stop: () => clearAnnouncements(true),
      stopSpeech: () => clearAnnouncements(),
      prepare: (countdownName = "field-reference-beep") => {
        if (native) return native.prepare().catch(report);
        return Promise.all([voice.unlock(VOICE_ASSETS.base), cue.unlock(`audio/${countdownName}.mp3`)]);
      },
      playCue: (name) => native ? native.play({ asset: `audio/${name}.mp3`, channel: "cue", volume: 1 }) : cue.play(`audio/${name}.mp3`, name === "game-start-horn" ? 4500 : 1800)
    };
  }

  // node_modules/@capacitor/geolocation/dist/esm/index.js
  init_dist();

  // node_modules/@capacitor/synapse/dist/synapse.mjs
  function s(t) {
    t.CapacitorUtils.Synapse = new Proxy(
      {},
      {
        get(e, n) {
          return new Proxy({}, {
            get(w, o) {
              return (c, p, r) => {
                const i = t.Capacitor.Plugins[n];
                if (i === void 0) {
                  r(new Error(`Capacitor plugin ${n} not found`));
                  return;
                }
                if (typeof i[o] != "function") {
                  r(new Error(`Method ${o} not found in Capacitor plugin ${n}`));
                  return;
                }
                (async () => {
                  try {
                    const a = await i[o](c);
                    p(a);
                  } catch (a) {
                    r(a);
                  }
                })();
              };
            }
          });
        }
      }
    );
  }
  function u(t) {
    t.CapacitorUtils.Synapse = new Proxy(
      {},
      {
        get(e, n) {
          return t.cordova.plugins[n];
        }
      }
    );
  }
  function f(t = false) {
    typeof window > "u" || (window.CapacitorUtils = window.CapacitorUtils || {}, window.Capacitor !== void 0 && !t ? s(window) : window.cordova !== void 0 && u(window));
  }

  // node_modules/@capacitor/geolocation/dist/esm/index.js
  var Geolocation2 = registerPlugin("Geolocation", {
    web: () => Promise.resolve().then(() => (init_web3(), web_exports3)).then((m) => new m.GeolocationWeb())
  });
  f();

  // src/companion-api.js
  function createPbnRequest({ origin: origin2, nativeHttp, fetcher = (...args) => fetch(...args), timeout = 15e3 }) {
    return async function request(path, options3 = {}, token = null) {
      const url = new URL(path, origin2());
      const headers = { Accept: "application/json", ...options3.body ? { "Content-Type": "application/json" } : {}, ...options3.headers || {} };
      if (token) headers.Authorization = `Bearer ${token}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      let status, payload;
      try {
        if (nativeHttp) {
          const response = await Promise.race([
            nativeHttp({
              url: url.href,
              method: options3.method || "GET",
              headers: { ...headers, "X-PBN-Native-Client": "game-time-controller" },
              data: options3.body,
              connectTimeout: timeout,
              readTimeout: timeout,
              disableRedirects: true,
              responseType: "text"
            }),
            new Promise((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("PBN could not be reached. Check your connection and retry.")), { once: true }))
          ]);
          status = response.status;
          try {
            payload = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
          } catch {
            payload = null;
          }
        } else {
          const response = await fetcher(url.href, { ...options3, headers, credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
          status = response.status;
          payload = await response.json().catch(() => null);
        }
      } catch (cause) {
        const error = new Error(cause?.message || "PBN could not be reached. Check your connection and retry.");
        error.status = 0;
        throw error;
      } finally {
        clearTimeout(timer);
      }
      if (status < 200 || status >= 300 || !payload || !Object.prototype.hasOwnProperty.call(payload, "data")) {
        const error = new Error(payload?.error || payload?.message || "PBN could not complete that request. Please retry.");
        if (status === 428 && typeof window !== "undefined") window.dispatchEvent(new Event("pbn:nda-required"));
        error.status = status;
        error.code = payload?.code;
        throw error;
      }
      return payload.data;
    };
  }

  // src/controller-handoff.js
  var validEventId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(value);
  function controllerEventFromLink(input2, hostedOrigin) {
    try {
      const url = new URL(input2);
      const native = url.protocol === "pbngametimecontroller:" && url.hostname === "event" && url.pathname === "/open";
      const hosted = hostedOrigin && url.origin === hostedOrigin && ["/game-time/controller", "/game-time/controller/", "/game-time-controller/index.html", "/game-time/player-controller-assets/index.html"].includes(url.pathname);
      const eventId = url.searchParams.get("event");
      return (native || hosted) && validEventId(eventId) ? eventId : null;
    } catch {
      return null;
    }
  }

  // src/companion-view.js
  var htmlText = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
  function workTime2(milliseconds) {
    const seconds = Math.max(0, Math.floor((milliseconds || 0) / 1e3));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((number) => String(number).padStart(2, "0")).join(":");
  }
  var option = (value, name, selected) => `<option value="${htmlText(value)}"${value === selected ? " selected" : ""}>${htmlText(name)}</option>`;
  function staffJoinView({ view, code, day, error, busy }) {
    const own = view?.own, current = own?.current;
    const dates = view?.days?.length ? `<div class="field"><label for="staffDay">Event day</label><select id="staffDay">${option("", "Choose a day", day)}${view.days.map((item) => option(item.date, item.weekday + " \xB7 " + item.date, day)).join("")}</select></div>` : "";
    const role = current && view.roles.find((role2) => role2.id === current.roleId);
    const active = current ? `<section class="staff-current"><span class="eyebrow">YOUR ROLE</span><h3>${htmlText(role?.name)}</h3><strong class="staff-worked" data-staff-elapsed>${workTime2(own.workedMs)}</strong><p>${view.startedAt === null ? "Waiting for the event to start." : "Work time is being recorded."}</p><p>${htmlText(own.pending)} Paintballs earned so far${own.paid ? ` \xB7 ${htmlText(own.paid)} already paid` : ""}</p><div class="button-row">${role?.controls && own.canControl ? `<button type="button" class="primary" data-action="open-staff-controller">OPEN MATCH CONTROLS</button>` : ""}<button type="button" class="secondary" data-action="leave-staff-role" data-shift-id="${htmlText(current.id)}"${busy ? " disabled" : ""}>FINISH MY ROLE</button></div></section>` : "";
    const roles = view?.configured && day ? `<p class="form-note">${htmlText(view.rate)} Paintballs per hour worked. Be at ${htmlText(view.field?.name || view.venue)} to claim a role.</p>${view.endedAt ? '<p class="staff-finished" role="status">This event day has finished. Earned Paintballs have been added to staff accounts.</p>' : `<div class="staff-role-list">${view.roles.map((role2) => `<button type="button" class="staff-role${role2.mine ? " mine" : ""}" data-action="claim-staff-role" data-role-id="${htmlText(role2.id)}"${busy || role2.occupied || current ? " disabled" : ""}><span><strong>${htmlText(role2.name)}</strong><small>${role2.mine ? "Your role" : role2.occupied ? "Taken" : "Available"}</small></span><b>${role2.occupied ? "\u2713" : "\u203A"}</b></button>`).join("")}</div>${!current ? '<p class="form-note muted">Precise Location is checked when you claim a role.</p>' : ""}`}` : view && day ? '<p role="status">The organizer needs to enable staffing for this day.</p>' : "";
    return `<section class="card"><form id="staffJoinForm"><div class="field"><label for="staffCode">Event code</label><input id="staffCode" value="${htmlText(code)}" placeholder="D34A78" maxlength="12" autocapitalize="characters" autocomplete="off" required></div><button type="submit" class="primary wide"${busy ? " disabled" : ""}>${busy ? "Please wait\u2026" : "FIND EVENT"}</button></form>${error ? `<p class="form-error" role="alert">${htmlText(error)}</p>` : ""}</section>${view ? `<section class="card staff-card"><span class="eyebrow">${htmlText(view.code)}</span><h2>${htmlText(view.name)}</h2><p>${htmlText(view.venue)}</p>${dates}${active}${roles}${own?.paid && !current ? `<p role="status">${htmlText(own.paid)} Paintballs added to your account.</p>` : ""}<button type="button" class="secondary" data-action="copy-staff-day">COPY STAFF LINK</button></section>` : ""}`;
  }
  function organizerStaffView({ view, fields, error, busy }) {
    if (!view) return `<section class="card"><p role="${error ? "alert" : "status"}">${htmlText(error || "Loading event staff\u2026")}</p>${error ? '<button class="secondary" data-action="refresh-staff">RETRY</button>' : ""}</section>`;
    const locked = !!view.startedAt || !!view.roster?.length;
    const roles = view.availableRoles || view.roles;
    const fieldId = view.field?.id || "";
    const zones = [.../* @__PURE__ */ new Set([view.timezone, Intl.DateTimeFormat().resolvedOptions().timeZone, "America/Chicago", "America/New_York", "America/Denver", "America/Los_Angeles", "UTC"])].filter(Boolean);
    const rates = [.../* @__PURE__ */ new Set([0, ...[0.25, 0.5, 0.75, 1].map((fraction) => Math.floor(view.policy.paintballsPerHour * fraction)), view.rate])].sort((a, b) => a - b);
    return `<section class="card staff-card"><h2>Event staff</h2><p>Share the code. Staff visit the field, choose an available role and earn Paintballs for their work time.</p><div class="field"><label for="staffManageDay">Event day</label><select id="staffManageDay">${view.days.map((item) => option(item.date, item.weekday + " \xB7 " + item.date, view.selectedDay)).join("")}</select></div>${error ? `<p class="form-error" role="alert">${htmlText(error)}</p>` : ""}
  <form id="staffConfigureForm"><fieldset${locked || busy ? " disabled" : ""}><div class="field"><label for="staffField">Venue</label><select id="staffField" required>${option("", "Choose the field", fieldId)}${fields.filter((field) => field.id).map((field) => option(field.id, [field.name, field.city, field.region].filter(Boolean).join(" \xB7 "), fieldId)).join("")}</select></div><div class="field"><label for="staffRate">Paintballs per hour</label><select id="staffRate">${rates.map((rate) => option(String(rate), String(rate), String(view.rate))).join("")}</select></div><details class="staff-options"><summary>Time zone &amp; available roles</summary><div class="field"><label for="staffTimezone">Event time zone</label><select id="staffTimezone">${zones.map((zone) => option(zone, zone, view.timezone)).join("")}</select></div><div class="staff-checkboxes">${roles.map((role) => `<label><input type="checkbox" name="staffRole" value="${htmlText(role.id)}"${view.roles.some((enabled) => enabled.id === role.id) ? " checked" : ""}> ${htmlText(role.name)}</label>`).join("")}</div></details></fieldset>${!locked ? `<button type="submit" class="primary wide"${busy || !fields.some((field) => field.id) ? " disabled" : ""}>${busy ? "SAVING\u2026" : view.configured ? "SAVE STAFF SETTINGS" : "ENABLE STAFFING"}</button>` : ""}</form>
  ${view.configured ? `<div class="staff-day-state"><p>${view.endedAt ? "Staffing finished. Earned Paintballs are paid." : view.startedAt ? "Staff time is running." : "Staff time starts with the first match."}</p>${view.code ? '<button type="button" class="secondary wide" data-action="share-staff-invite">SHARE STAFF LINK</button>' : ""}</div>${view.roster?.length ? `<div class="list">${view.roster.map((person) => `<div class="list-row"><div><strong>${htmlText(person.name)}</strong><small>${htmlText(view.roles.find((role) => role.id === person.roleId)?.name || person.roleId)} \xB7 ${workTime2(person.workedMs)}</small></div><span class="status${person.leftAt ? "" : " good"}">${person.paid !== null ? htmlText(person.paid) + " paid" : "Working"}</span></div>`).join("")}</div>` : "<p>No roles claimed yet.</p>"}${!view.endedAt ? '<button type="button" class="secondary wide" data-action="finish-staff-day">FINISH STAFF DAY &amp; PAY WORKERS</button>' : ""}` : ""}</section>`;
  }

  // src/official-setup.js
  var labels = { TOURNAMENT: "Tournament", SCRIMMAGE: "Team scrimmage", CHALLENGE: "Challenge" };
  var options2 = (values, selected) => values.map((item) => {
    const [value, label] = Array.isArray(item) ? item : [item, item];
    return `<option value="${htmlText(value)}"${String(value) === String(selected) ? " selected" : ""}>${htmlText(label)}</option>`;
  }).join("");
  var select = (id, label, values, value) => `<div class="field"><label for="setup-${id}">${htmlText(label)}</label><select id="setup-${id}" data-setup-key="${id}">${options2(values, value)}</select></div>`;
  var input = (id, label, value, type = "text", extra = "") => `<div class="field"><label for="setup-${id}">${htmlText(label)}</label><input id="setup-${id}" data-setup-key="${id}" type="${type}" value="${htmlText(value)}" ${extra}></div>`;
  var rules = [["Follow the field referee. Major and minor penalties follow the agreed field rules.", "Field referee rules"], ["NXL major and minor penalties apply. The head referee makes the final decision.", "NXL penalties"], ["ICPL major and minor penalties apply. The head referee makes the final decision.", "ICPL penalties"]];
  function createOfficialSetup({ modal, body, request, stamp, getPending, setPending, saved, openController, origin: origin2 }) {
    let kind, context, values, opponents = [], opponentFields = [], loading = false, busy = false, error = "", receipt = null, turn = 0, lookup = 0, account;
    const current = () => account === stamp();
    const collect = () => {
      if (kind === "TOURNAMENT" && body.querySelector("[data-registration-prefix]")) values.registrationProfile = readRegistrationFields("officialRegistration", values.registrationProfile || {}, context?.organizers || {});
      for (const node of body.querySelectorAll("[data-setup-key]")) values[node.dataset.setupKey] = node.value;
      values.playerIds = [...body.querySelectorAll("[data-setup-player]:checked")].map((node) => node.value);
    };
    const link = (path) => `${origin2()}/game-time/app${path}`;
    function render() {
      if (!current()) return;
      if (receipt) {
        body.innerHTML = `<section class="setup-receipt"><span class="eyebrow">SAVED IN GAMETIME</span><h2>${htmlText(receipt.name)}</h2>${receipt.canViewEventCode && receipt.eventCode ? `<strong class="setup-code">${htmlText(receipt.eventCode)}</strong>` : ""}<p role="status">${htmlText(receipt.statusLabel)}</p><p>${htmlText(receipt.venue)}</p><a class="primary companion-return" href="${htmlText(link(receipt.gameTimePath))}" target="_blank" rel="noreferrer">VIEW IN GAMETIME \u2197</a>${receipt.canControl ? '<button type="button" class="secondary wide" data-setup-action="open">OPEN CONTROLLER</button>' : '<p class="form-note">Finish the agreement or invitation in GameTime. This setup will appear here as ready when confirmations are complete.</p>'}</section>`;
        return;
      }
      const pending = getPending();
      if (pending) {
        body.innerHTML = `<h2>Finish saving ${htmlText(labels[pending.kind].toLowerCase())}</h2><p>Your setup request is kept on this device until GameTime confirms it. Retrying uses the same request.</p>${error ? `<p class="form-error" role="alert">${htmlText(error)}</p>` : ""}<button type="button" class="primary wide" data-setup-action="save"${busy ? " disabled" : ""}>${busy ? "SAVING\u2026" : "RETRY SAVE"}</button><a class="companion-return" href="${htmlText(link("/events/mine"))}" target="_blank" rel="noreferrer">CHECK MY GAMETIME EVENTS \u2197</a>`;
        return;
      }
      if (loading || !context) {
        body.innerHTML = `<h2>Set up ${htmlText(labels[kind].toLowerCase())}</h2><p role="status">${htmlText(error || "Loading your GameTime fields and teams\u2026")}</p>${error ? '<button type="button" class="secondary" data-setup-action="reload">RETRY</button>' : ""}`;
        return;
      }
      const settingsOpen = !!body.querySelector("[data-setup-settings]")?.open;
      const advanced = (content) => `<details class="setup-full setup-settings" data-setup-settings${settingsOpen ? " open" : ""}><summary>${htmlText(kind === "TOURNAMENT" ? `Event settings \xB7 ${values.visibility === "PUBLIC" ? "Public" : "Private"} \xB7 ${values.deckStyle === "SPLIT" ? "Split deck" : "Single deck"}` : `Match settings \xB7 ${values.equipment} \xB7 ${values.breakSeconds}s between points`)}</summary><p class="form-note">Defaults are ready to use. Change these only when your event needs different rules.</p><div class="field-grid">${content}</div></details>`;
      const team = context.teams.find((team2) => team2.id === values.teamId), duel = kind === "CHALLENGE" && values.challengeKind === "DUEL";
      const zones = [.../* @__PURE__ */ new Set([values.timezone, "America/Chicago", "America/New_York", "America/Denver", "America/Los_Angeles", "America/Phoenix", "Pacific/Honolulu", "America/Anchorage", "UTC"])];
      const teamSelect = select("teamId", "Your PBN team (Coach)", [["", "Choose your team"], ...context.teams.map((team2) => [team2.id, team2.name])], values.teamId);
      const terms = kind === "TOURNAMENT" ? `${input("name", "Event name", values.name, "text", 'required minlength="3" maxlength="100"')}${registrationFields("officialRegistration", values.registrationProfile || defaultRegistrationProfile(values.date), context.organizers || {})}${select("format", "Scoring format", ["Race-to", "Uncapped", "Round robin", "ICPL"], values.format)}${select("raceTo", "Race-to score", [1, 2, 3, 4, 5, 6, 7], values.raceTo)}${input("matchMinutes", "Match clock (minutes)", values.matchMinutes, "number", 'min="1" max="180" step="1" required')}${input("mercyRuleLead", "Mercy rule \u2014 point lead (optional)", values.mercyRuleLead, "number", 'min="1" max="1000" step="1" placeholder="No mercy rule"')}<p class="form-note setup-full">End the match at this point difference. Leave blank to disable.</p>${input("betweenMatchesSeconds", "Between-match break (seconds)", values.betweenMatchesSeconds, "number", 'min="0" max="3600" step="1" required')}${select("breakSeconds", "Between-point break (seconds)", [30, 60, 90, 120, 180, 300], values.breakSeconds)}${select("timeoutSeconds", "Team timeout (seconds)", [30, 60, 90, 120], values.timeoutSeconds)}${select("timeoutsPerTeam", "Timeouts per team", [0, 1, 2, 3, 4, 5], values.timeoutsPerTeam)}${advanced(`${select("visibility", "Who can see this event?", [["PUBLIC", "Public \u2014 field Upcoming Events"], ["PRIVATE", "Private \u2014 organizer only"]], values.visibility)}${input("endDate", "Last event day", values.endDate, "date", "required")}${select("deckStyle", "Deck style", [["SINGLE", "Single deck"], ["SPLIT", "Split deck \u2014 at least 4 teams"]], values.deckStyle)}`)}<div class="field setup-full"><label for="setup-teams">Team names (optional, one per line)</label><textarea id="setup-teams" data-setup-key="teams" rows="5" maxlength="5184">${htmlText(values.teams)}</textarea><small>Creates an opening match for each pair. Add later rounds from the event schedule.</small></div>` : `${kind === "CHALLENGE" ? `${select("challengeKind", "Challenge type", [["DUEL", "Player vs player"], ["TEAM", "Team vs team"]], values.challengeKind)}${select("entry", "Entry per player (Paintballs)", context.entryTiers, values.entry)}` : ""}${!duel ? teamSelect : ""}${kind === "CHALLENGE" ? `${duel ? `${select("source", "Find a GameTime player", [["friends", "My GameTime friends"], ["home", "My home field"], ["favorites", "My favorite fields"]], values.source)}${values.source === "favorites" ? select("opponentFieldId", "Favorite field", opponentFields.map((field) => [field.id, field.name]), values.opponentFieldId) : ""}` : `${input("search", "Search opposing team name", values.search, "text", 'maxlength="80"')}<button type="button" class="secondary" data-setup-action="search">FIND TEAMS</button>`}${select("opponentId", duel ? "Opponent" : "Opposing PBN team", [["", opponents.length ? "Choose opponent" : "No opponents found"], ...opponents.map((item) => [item.id, item.name])], values.opponentId)}` : ""}${select("mode", "Match format", [["RACE_TO", "Race to points"], ["TIMED", "Timed match"]], values.mode)}${values.mode === "RACE_TO" ? select("raceTo", "Points to win", [1, 2, 3, 4, 5, 6, 7], values.raceTo) : select("matchMinutes", "Match time (minutes)", [3, 5, 7, 10, 12, 15, 20, 25, 30, 45, 60], values.matchMinutes)}${!duel ? select("playersPerTeam", "Players per team", Array.from({ length: 20 }, (_, i) => i + 1), values.playersPerTeam) : ""}${advanced(`${select("equipment", "Equipment", ["Mech", "Electronic", "Pump", "Airsoft", "Mixed"], values.equipment)}${select("fieldType", "Playing field", ["Airball", "Hyperball", "Woods", "Urban"], values.fieldType)}${kind === "SCRIMMAGE" ? select("deckStyle", "Deck style", [["SINGLE", "Single deck"], ["SPLIT", "Split deck"]], values.deckStyle) : ""}${select("timeoutsPerTeam", "Timeouts per team", [0, 1, 2, 3, 4, 5], values.timeoutsPerTeam)}${select("timeoutSeconds", "Timeout duration", [30, 60, 90, 120].map((n) => [n, `${n} seconds`]), values.timeoutSeconds)}${select("breakSeconds", "Between points", [20, 30, 60, 90, 120, 180, 300].map((n) => [n, `${n} seconds`]), values.breakSeconds)}${select("penaltyRules", "Penalty rules", rules, values.penaltyRules)}`)}${kind === "CHALLENGE" && !duel && team ? `<fieldset class="setup-full setup-roster"><legend>Your starting roster \u2014 choose ${htmlText(values.playersPerTeam)}</legend>${team.members.map((member) => `<label><input type="checkbox" data-setup-player value="${htmlText(member.userId)}"${values.playerIds.includes(member.userId) ? " checked" : ""}> ${htmlText(member.name)}</label>`).join("")}</fieldset>` : ""}`;
      body.innerHTML = `<h2>Set up ${htmlText(labels[kind].toLowerCase())}</h2><p class="form-note">${kind === "TOURNAMENT" ? "Publish a GameTime event with your field, teams, opening schedule and shared event code." : kind === "SCRIMMAGE" ? "Post a real request from your PBN team. The opposing Coach responds in GameTime, and both Coaches confirm the final rules before play." : "Choose a real opponent and agreed match rules. Review your entry and send the invitation in GameTime before any match starts."}</p><fieldset class="setup-fields"><div class="field-grid">${select("fieldId", "GameTime venue", [["", "Choose a field"], ...context.fields.map((field) => [field.id, field.name])], values.fieldId)}${input("date", kind === "TOURNAMENT" ? "First event day" : "Match day", values.date, "date", "required")}${input("time", "Start time at the venue", values.time, "time", "required")}${select("timezone", "Venue time zone", zones, values.timezone)}${terms}</div></fieldset>${!context.teams.length && (kind === "SCRIMMAGE" || kind === "CHALLENGE" && !duel) ? `<p class="form-note">You need a PBN team with a Coach role. <a href="${htmlText(link("/my-team"))}" target="_blank" rel="noreferrer">Manage your teams in GameTime \u2197</a></p>` : ""}<p class="form-error" role="alert">${htmlText(error)}</p><button class="primary wide" type="button" data-setup-action="save"${busy ? " disabled" : ""}>${busy ? "SAVING\u2026" : kind === "TOURNAMENT" ? "CREATE GAMETIME EVENT" : kind === "SCRIMMAGE" ? "CREATE SCRIMMAGE REQUEST" : "CREATE CHALLENGE DRAFT"}</button>`;
    }
    async function findOpponents() {
      if (kind !== "CHALLENGE" || !context || getPending()) return;
      const sequence = ++lookup, run = turn;
      try {
        const duel = values.challengeKind === "DUEL";
        const query = new URLSearchParams(duel ? { source: values.source, ...values.source === "favorites" && values.opponentFieldId ? { fieldId: values.opponentFieldId } : {} } : { q: values.search || "" });
        const data = await request(duel ? "coins/opponents?" + query : "teams?" + query);
        if (!current() || sequence !== lookup || run !== turn) return;
        opponents = (duel ? data.players : data.search || []).filter((item) => item.id !== values.teamId);
        opponentFields = data.favoriteFields || [];
        if (duel && values.source === "favorites") values.opponentFieldId = data.selectedFieldId || "";
        if (!opponents.some((item) => item.id === values.opponentId)) values.opponentId = "";
        error = "";
        render();
      } catch (cause) {
        if (current() && sequence === lookup && run === turn) {
          error = cause.message;
          render();
        }
      }
    }
    async function load() {
      const run = ++turn;
      loading = true;
      error = "";
      render();
      try {
        const data = await request("controller-setups/context");
        if (!current() || run !== turn) return;
        context = data;
        values.teamId ||= data.teams[0]?.id || "";
        values.entry ||= data.entryTiers[0];
        loading = false;
        render();
        if (kind === "CHALLENGE") await findOpponents();
      } catch (cause) {
        if (current() && run === turn) {
          loading = false;
          error = cause.message;
          render();
        }
      }
    }
    function payload() {
      collect();
      if (!values.fieldId) throw Error("Choose a registered GameTime field.");
      for (const node of body.querySelectorAll("input[required], textarea[required]")) {
        if (!node.checkValidity()) {
          const section = node.closest("details");
          if (section) section.open = true;
          node.reportValidity();
          throw Error("Complete the highlighted field.");
        }
      }
      const common = { requestId: crypto.randomUUID(), kind, fieldId: values.fieldId, date: values.date, time: values.time, timezone: values.timezone };
      if (kind === "TOURNAMENT") {
        const teams = values.teams.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
        if (teams.length === 1 || teams.length > 64 || teams.some((name) => name.length > 80) || new Set(teams.map((name) => name.toLowerCase())).size !== teams.length) throw Error("Add 2\u201364 different team names, one per line (up to 80 letters each).");
        if (values.deckStyle === "SPLIT" && teams.length && teams.length < 4) throw Error("Split deck needs at least four teams.");
        return { ...common, timezone: values.registrationProfile.timeZone, registrationProfile: values.registrationProfile, name: values.name.trim(), teams, matchTerms: { mode: "TIMED", matchMinutes: +values.matchMinutes, betweenMatchesSeconds: +values.betweenMatchesSeconds, breakSeconds: +values.breakSeconds, timeoutSeconds: +values.timeoutSeconds, timeoutsPerTeam: +values.timeoutsPerTeam, mercyRuleLead: parseMercyRuleLead(values.mercyRuleLead) }, endDate: values.endDate, format: values.format, raceTo: +values.raceTo, deckStyle: values.deckStyle, visibility: values.visibility };
      }
      const duel = kind === "CHALLENGE" && values.challengeKind === "DUEL";
      if (!duel && !values.teamId) throw Error("Choose a PBN team that you coach.");
      if (kind === "CHALLENGE" && !values.opponentId) throw Error("Choose an opposing player or team.");
      if (kind === "CHALLENGE" && !duel && values.playerIds.length !== +values.playersPerTeam) throw Error(`Choose exactly ${values.playersPerTeam} players for your roster.`);
      const terms = { fieldId: values.fieldId, equipment: values.equipment, equipmentOther: "", fieldType: values.fieldType, fieldTypeOther: "", mode: values.mode, raceTo: values.mode === "RACE_TO" ? +values.raceTo : null, matchMinutes: values.mode === "TIMED" ? +values.matchMinutes : null, playersPerTeam: duel ? 1 : +values.playersPerTeam, deckStyle: kind === "CHALLENGE" ? "SINGLE" : values.deckStyle, timeoutsPerTeam: +values.timeoutsPerTeam, timeoutSeconds: +values.timeoutSeconds, breakSeconds: +values.breakSeconds, penaltyRules: values.penaltyRules, notes: "", layoutAssetId: null };
      return { ...common, teamId: values.teamId, terms, ...kind === "CHALLENGE" ? { challengeKind: values.challengeKind, opponentId: values.opponentId, entry: +values.entry, playerIds: values.playerIds } : {} };
    }
    async function submit() {
      if (busy || !current()) return;
      let command;
      try {
        command = getPending() || payload();
      } catch (cause) {
        error = cause.message;
        render();
        return;
      }
      const run = turn;
      setPending(command);
      busy = true;
      error = "";
      render();
      try {
        const result = await request("controller-setups", { method: "POST", body: JSON.stringify(command) });
        if (!current() || run !== turn) return;
        setPending(null);
        receipt = result;
        busy = false;
        render();
        await saved(result);
      } catch (cause) {
        if (!current() || run !== turn) return;
        busy = false;
        error = cause.message;
        if ([400, 403, 404, 422].includes(cause.status)) {
          setPending(null);
          if (!context) {
            const message = error;
            await load();
            if (!current() || run !== turn - 1) return;
            error = message;
          }
        }
        render();
      }
    }
    body.addEventListener("click", (event) => {
      const action = event.target.closest("[data-setup-action]")?.dataset.setupAction;
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === "save") void submit();
      else if (action === "search") {
        collect();
        void findOpponents();
      } else if (action === "reload") void load();
      else if (action === "open" && receipt?.canControl) {
        modal.close();
        void openController(receipt.id);
      }
    });
    body.addEventListener("change", (event) => {
      if (event.target.closest("[data-registration-prefix]")?.dataset.registrationPrefix === "officialRegistration" && current() && kind === "TOURNAMENT" && !busy && !getPending()) {
        collect();
        if (event.target.dataset.registration === "organizerKey") {
          values.registrationProfile.eventScope = "ONE_OFF";
          values.registrationProfile.seriesId = null;
          values.registrationProfile.seriesName = "";
          values.registrationProfile.seasonId = null;
          values.registrationProfile.seasonName = "";
        }
        if (["organizerKey", "competitionType", "eventScope"].includes(event.target.dataset.registration)) render();
        return;
      }
      if (!event.target.matches("[data-setup-key]") || busy || getPending()) return;
      const previousDate = values.date;
      collect();
      const key = event.target.dataset.setupKey;
      if (key === "date" && (values.endDate === previousDate || values.endDate < values.date)) values.endDate = values.date;
      if (key === "teamId") {
        values.playerIds = [];
        values.opponentId = "";
      }
      if (["challengeKind", "source", "opponentFieldId"].includes(key)) {
        values.opponentId = "";
        opponents = [];
        render();
        void findOpponents();
      } else if (["mode", "teamId", "playersPerTeam", "date"].includes(key)) render();
    });
    return {
      async show(nextKind) {
        if (busy && current()) {
          if (!modal.open) modal.showModal();
          return;
        }
        account = stamp();
        kind = nextKind;
        context = null;
        receipt = null;
        opponents = [];
        opponentFields = [];
        error = "";
        busy = false;
        const tomorrow = new Date(Date.now() + 864e5), date = [tomorrow.getFullYear(), String(tomorrow.getMonth() + 1).padStart(2, "0"), String(tomorrow.getDate()).padStart(2, "0")].join("-");
        values = { name: "", teams: "", date, endDate: date, time: "09:00", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago", fieldId: "", teamId: "", challengeKind: "DUEL", source: "friends", opponentFieldId: "", opponentId: "", search: "", playerIds: [], entry: "", visibility: "PUBLIC", format: "Race-to", raceTo: "3", deckStyle: "SINGLE", mode: "RACE_TO", betweenMatchesSeconds: "300", mercyRuleLead: "", matchMinutes: "10", playersPerTeam: "5", equipment: "Electronic", fieldType: "Airball", timeoutsPerTeam: "1", timeoutSeconds: "60", breakSeconds: "120", penaltyRules: rules[0][0] };
        const pending = getPending();
        if (pending) {
          kind = pending.kind;
          values = { ...values, ...pending, ...pending.terms, teams: Array.isArray(pending.teams) ? pending.teams.join("\n") : "", playerIds: pending.playerIds || [] };
        }
        render();
        if (!modal.open) modal.showModal();
        if (!pending) await load();
      }
    };
  }

  // src/permanent-deletion.js
  function deleteResourceButton(type, id, name, busy = false) {
    return '<button type="button" class="danger" data-delete-type="' + htmlText(type) + '" data-delete-id="' + htmlText(id) + '" aria-label="Delete ' + htmlText(name) + ' permanently"' + (busy ? " disabled" : "") + ">Delete permanently</button>";
  }
  function createPermanentDeletion({ root, modal, body, stamp, request, resolveTarget = (target) => target, beforeDelete = () => {
  }, onDeleted, notify = () => {
  } }) {
    let serial = 0, current = null, busy = false;
    const valid = (run) => current === run && run.actor === stamp() && modal.open;
    function error(message) {
      const node = body.querySelector("[data-delete-error]");
      if (node) node.textContent = message;
    }
    function view(run) {
      const p = run.preview, counts = Object.entries(p.counts || {}).filter(([, n]) => n > 0).map(([key, n]) => n + " " + ({ leagues: n === 1 ? "league" : "leagues", series: "series", seasons: n === 1 ? "season" : "seasons", events: n === 1 ? "event" : "events", registrations: n === 1 ? "registration" : "registrations", posts: n === 1 ? "community post" : "community posts", requests: n === 1 ? "verification request" : "verification requests" }[key] || key)).join(", ");
      body.innerHTML = '<section class="permanent-delete"><p class="fm-kicker">PERMANENT DELETION</p><h2>Delete ' + htmlText(p.name || run.target.name) + "?</h2><p>" + (run.target.localOnly ? "This removes this saved practice or event and its scores from this device." : "This permanently removes " + htmlText(counts || "this unfinished event") + ", including linked schedules, scores and controller data.") + "</p><p><strong>This can\u2019t be undone.</strong></p>" + (p.counts?.events && !run.target.localOnly ? '<p class="muted">Held Paintballs are released for deleted challenges. Completed payments and wallet transactions stay unchanged. Deleting an event does not refund a PayPal payment.</p>' : "") + '<p data-delete-error class="form-error" role="alert"></p><div class="button-row"><button type="button" class="secondary" data-delete-cancel>No, keep it</button><button type="button" class="danger" data-delete-commit>Yes, delete</button></div></section>';
      body.querySelector("[data-delete-cancel]")?.focus();
    }
    async function open(type, id) {
      if (busy) return;
      const run = { serial: ++serial, actor: stamp(), target: null, preview: null };
      current = run;
      body.innerHTML = '<h2>Review permanent deletion</h2><p role="status">Checking ownership and linked items\u2026</p><p data-delete-error class="form-error" role="alert"></p><button type="button" class="secondary" data-delete-cancel>No, keep it</button>';
      if (!modal.open) modal.showModal();
      try {
        run.target = await resolveTarget({ type, id });
        if (!valid(run)) return;
        if (!run.target) throw Error("This item is unavailable. Refresh and try again.");
        const localPreview = () => ({ name: run.target.name, counts: { events: 1 }, eventIds: [run.target.id] });
        try {
          run.preview = run.target.localOnly ? localPreview() : await request("/api/game-time/player/permanent-deletions", { method: "POST", body: JSON.stringify({ action: "PREVIEW", type: run.target.type, id: run.target.id }) });
        } catch (e) {
          if (e.status === 404 && run.target.localId) {
            run.target.localOnly = true;
            run.preview = localPreview();
          } else throw e;
        }
        if (valid(run)) view(run);
      } catch (e) {
        if (valid(run)) error(e.message || "Could not load the deletion preview.");
      }
    }
    async function commit() {
      const run = current;
      if (!run?.preview || !valid(run) || busy) return;
      busy = true;
      modal.querySelectorAll("button,input").forEach((n) => n.disabled = true);
      error("");
      try {
        await beforeDelete(run.target, run.preview);
        if (!valid(run)) return;
        const result = run.target.localOnly ? { deleted: true, eventIds: [run.target.id] } : await request("/api/game-time/player/permanent-deletions", { method: "POST", body: JSON.stringify({ action: "DELETE", type: run.target.type, id: run.target.id, token: run.preview.token, confirmation: "DELETE" }) });
        if (current !== run || run.actor !== stamp()) return;
        if (modal.open) modal.close();
        current = null;
        await onDeleted(result, run.target);
        if (run.actor === stamp()) notify("Permanently deleted.");
      } catch (e) {
        if (valid(run)) {
          error(e.message || "Could not delete. Your data is kept.");
          modal.querySelectorAll("button,input").forEach((n) => n.disabled = false);
          if (e.status === 409) {
            run.preview = null;
            body.querySelector("[data-delete-commit]").disabled = true;
            notify("The item changed. Reopen Delete permanently to review the latest items.");
          }
        }
      } finally {
        if (run.serial === serial) {
          busy = false;
          modal.querySelector(".close")?.removeAttribute("disabled");
        }
      }
    }
    root.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-delete-type]");
      if (trigger) {
        event.preventDefault();
        event.stopPropagation();
        if (!trigger.disabled) void open(trigger.dataset.deleteType, trigger.dataset.deleteId);
        return;
      }
      if (event.target.closest("[data-delete-cancel]")) {
        event.preventDefault();
        if (!busy) {
          current = null;
          modal.close();
        }
        return;
      }
      if (event.target.closest("[data-delete-commit]")) {
        event.preventDefault();
        void commit();
      }
    });
    root.addEventListener("submit", (event) => {
      if (current && modal.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    modal.addEventListener("cancel", (event) => {
      if (busy) event.preventDefault();
      else current = null;
    });
    return { open, reset() {
      serial++;
      current = null;
      busy = false;
      modal.querySelector(".close")?.removeAttribute("disabled");
    }, get busy() {
      return busy;
    } };
  }

  // src/event-listing-controls.js
  function eventListingControls(item, busy = false) {
    if (!item?.canManageListing && !item?.canDelete) return "";
    if (!item.canManageListing) return deleteResourceButton("EVENT", item.id, item.name, busy);
    const button = (action, label, danger = false) => `<button type="button" class="${danger ? "danger" : "secondary"}" data-action="manage-listing" data-event-id="${htmlText(item.id)}" data-listing-action="${action}"${busy ? " disabled" : ""}>${label}</button>`;
    return `<div class="listing-controls" aria-label="Listing controls for ${htmlText(item.name)}">${item.visibility === "DELETED" ? button("RESTORE", "RESTORE LISTING") : `${item.visibility === "PUBLIC" ? button("UNLIST", "UNLIST EVENT") : item.visibility === "UNLISTED" ? button("RELIST", "PUBLISH LISTING") : ""}${button("DELETE", "DELETE LISTING", true)}`}${deleteResourceButton("EVENT", item.id, item.name, busy)}</div>`;
  }

  // src/field-manager.js
  var cleanName = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  var timeInput = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "";
  };
  var niceTime = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  };
  function managerEventKind(event) {
    return event.coinChallenge || event.kind === "CHALLENGE" || /challenge/i.test(event.eventType || "") ? "challenge" : /scrimmage|practice/i.test(event.eventType || event.kind || "") ? "scrimmage" : "tournament";
  }
  function managerLeagueKey(event) {
    const profile = event.registrationProfile;
    return profile?.leagueName ? String(profile.leagueId || "name:" + cleanName(profile.leagueName)) : "";
  }
  function managerLeagueTools(rows, selected = "") {
    const leagues = /* @__PURE__ */ new Map();
    const eventCount = rows.filter((row) => managerEventKind(row.event) === "tournament").length;
    for (const { event } of rows) {
      const key = managerLeagueKey(event);
      if (!key || managerEventKind(event) !== "tournament") continue;
      const league = leagues.get(key) || { key, name: event.registrationProfile.leagueName, count: 0 };
      league.count++;
      leagues.set(key, league);
    }
    if (!leagues.size) return '<p class="fm-section-note">Your league appears here when you save a tournament\u2019s league and registration details.</p>';
    return '<section class="fm-league-picker" aria-label="Your leagues"><h2>Your leagues</h2><div class="fm-league-options"><button type="button" data-action="filter-manager-league" data-league="" aria-pressed="' + !selected + '"><strong>All leagues</strong><span>' + eventCount + " event" + (eventCount === 1 ? "" : "s") + "</span></button>" + [...leagues.values()].sort((a, b) => a.name.localeCompare(b.name)).map((league) => '<button type="button" data-action="filter-manager-league" data-league="' + htmlText(league.key) + '" aria-pressed="' + (selected === league.key) + '"><strong>' + htmlText(league.name) + "</strong><span>" + league.count + " event" + (league.count === 1 ? "" : "s") + "</span></button>").join("") + "</div></section>";
  }
  function managerDashboardTools(manager = {}) {
    const owned = manager.hub?.owned || [];
    return '<section class="fm-dashboard-tools" aria-label="Field Manager tools"><button type="button" data-route="field-hub"><span class="fm-tool-symbol" aria-hidden="true">\u25A7</span><span><strong>Venues & community</strong><small>' + (owned.length ? owned.length + " verified field" + (owned.length === 1 ? "" : "s") + " \xB7 Post an update" : "Manage a field and share community updates") + '</small></span></button><button type="button" data-route="event-library"><span class="fm-tool-symbol" aria-hidden="true">\u25A4</span><span><strong>Leagues</strong><small>Create your league, series, seasons and events</small></span></button><button type="button" data-route="match-control"><span class="fm-tool-symbol" aria-hidden="true">\u25F7</span><span><strong>Event Control</strong><small>Run venue and league tournament matches</small></span></button></section>';
  }
  function createFieldManager({ root, stamp, request, changed, navigate, notify, events }) {
    let identity, generation = 0, pending = null;
    let model;
    function reset() {
      generation++;
      pending = null;
      model = { hub: null, feed: [], loading: false, busy: false, error: "", notice: "", selected: "", mode: "", editing: null, draft: null, claim: {}, preview: false };
    }
    reset();
    function sync() {
      const current = stamp();
      if (identity !== current) {
        identity = current;
        reset();
      }
      return current;
    }
    function snapshot() {
      sync();
      return model;
    }
    const ownedField = (id) => model.hub?.owned?.find((field) => field.id === id);
    const update = () => changed();
    async function load(force = false) {
      const actor = sync();
      if (pending) return pending;
      if (model.hub && !force) return model.hub;
      const run = generation;
      model.loading = true;
      model.error = "";
      pending = (async () => {
        const result = await Promise.allSettled([request("/api/fields/hub"), request("/api/game-time/player/field-community")]);
        if (stamp() !== actor || generation !== run) return;
        if (result[0].status === "rejected") {
          model.error = result[0].reason.message || "Could not load field access.";
          return;
        }
        const hub = result[0].value;
        model.hub = { eventDrafts: hub.eventDrafts || {}, fields: Array.isArray(hub.fields) ? hub.fields : [], owned: Array.isArray(hub.owned) ? hub.owned : [], claims: Array.isArray(hub.claims) ? hub.claims : [], posts: Array.isArray(hub.posts) ? hub.posts : [] };
        if (!ownedField(model.selected)) model.selected = model.hub.owned[0]?.id || "";
        model.feed = result[1].status === "fulfilled" && Array.isArray(result[1].value?.events) ? result[1].value.events : [];
      })().catch((error) => {
        if (stamp() === actor && generation === run) model.error = error.message;
      }).finally(() => {
        if (stamp() === actor && generation === run) {
          model.loading = false;
          pending = null;
          update();
        }
      });
      return pending;
    }
    function newPost(post = null, inProfile = false) {
      sync();
      const field = ownedField(post?.fieldId || model.selected);
      if (!field) {
        model.error = "Verified field ownership is required to post updates.";
        update();
        return;
      }
      model.selected = field.id;
      model.editing = post;
      model.mode = inProfile ? "profile-post" : "post";
      model.preview = false;
      model.error = "";
      model.notice = "";
      model.draft = { fieldId: field.id, kind: post?.kind || "UPDATE", title: post?.title || "", body: post?.body || "", startsAt: timeInput(post?.startsAt), endsAt: timeInput(post?.endsAt || Date.now() + 7 * 864e5), flyerId: post?.flyerId || null, linkUrl: post?.linkUrl || "" };
      if (inProfile) update();
      else navigate("field-hub");
    }
    const capture = (form) => Object.fromEntries(new FormData(form));
    async function mutation(body, success) {
      const actor = sync();
      if (model.busy) return;
      const run = ++generation;
      pending = null;
      model.loading = false;
      model.busy = true;
      model.error = "";
      update();
      try {
        const value = await request("/api/fields/hub", { method: "POST", body: JSON.stringify(body) });
        if (stamp() !== actor || generation !== run) return;
        success?.(value);
        model.notice = body.action === "REQUEST_CLAIM" ? "Verification requested. PBN will review your field access." : value.state === "PUBLISHED" ? "Published to your field\u2019s community board in Game Time." : value.state === "HIDDEN" ? "Post unpublished from Game Time." : "Draft saved.";
        await load(true);
      } catch (error) {
        if (stamp() === actor && generation === run) model.error = error.message || "Could not save. Please try again.";
      } finally {
        if (stamp() === actor && generation === run) {
          model.busy = false;
          update();
        }
      }
    }
    function postBody(state) {
      const d = model.draft;
      if (!d || !ownedField(d.fieldId)) throw Error("Verified field ownership is required to publish.");
      if (!d.title?.trim() || !d.body?.trim()) throw Error("Add a title and details.");
      const endsAt = new Date(d.endsAt);
      if (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= Date.now()) throw Error("Choose a future expiry time.");
      let startsAt = null;
      if (d.kind === "EVENT") {
        const start = new Date(d.startsAt);
        if (!Number.isFinite(start.getTime()) || start > endsAt) throw Error("Choose a start time before the event ends.");
        startsAt = start.toISOString();
      }
      if (d.linkUrl) {
        const url = new URL(d.linkUrl);
        if (url.protocol !== "https:" || url.username || url.password) throw Error("Use an HTTPS link.");
      }
      return { action: "SAVE_POST", ...d, state, startsAt, endsAt: endsAt.toISOString(), ...model.editing ? { id: model.editing.id, version: model.editing.version } : {} };
    }
    function postManagementView() {
      const model2 = snapshot(), selected = ownedField(model2.selected);
      if (!selected) return "";
      const busy = model2.busy;
      const mine = model2.hub.posts.filter((post) => post.fieldId === selected.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      const editing = model2.mode === "profile-post" && model2.draft;
      const feedback = model2.error ? '<p role="alert">' + htmlText(model2.error) + "</p>" : model2.notice ? '<p role="status">' + htmlText(model2.notice) + "</p>" : "";
      return '<details data-post-management="' + htmlText(selected.id) + '"' + (editing || busy || feedback ? " open" : "") + "><summary>Manage posts and drafts</summary>" + feedback + (editing ? editorView() : mine.length ? mine.map((post) => '<article class="fm-post"><div><span class="fm-status">' + htmlText(post.state === "PUBLISHED" && Date.parse(post.endsAt) <= Date.now() ? "Expired" : post.state === "PUBLISHED" ? "Published" : post.state === "HIDDEN" ? "Unpublished" : "Draft") + "</span><h3>" + htmlText(post.title) + "</h3><p>" + htmlText(post.body) + "</p><small>" + htmlText(post.kind === "EVENT" ? niceTime(post.startsAt) : "Field update") + " \xB7 Expires " + htmlText(niceTime(post.endsAt)) + '</small></div><div class="fm-post-actions"><button type="button" class="secondary" data-fm-action="edit" data-post-id="' + htmlText(post.id) + '"' + (busy ? " disabled" : "") + ">Edit</button>" + (post.state === "PUBLISHED" ? '<button type="button" class="secondary" data-fm-action="hide" data-post-id="' + htmlText(post.id) + '"' + (busy ? " disabled" : "") + ">Unpublish</button>" : "") + deleteResourceButton("POST", post.id, post.title, busy) + "</div></article>").join("") : "<p>No posts or drafts to manage.</p>") + "</details>";
    }
    function fieldsView() {
      sync();
      const hub = model.hub, selected = ownedField(model.selected), busy = model.busy;
      let html = selected && model.mode !== "claim" && !model.error ? "" : '<div class="desk-page-heading"><div><p class="fm-kicker">FIELD OWNERS</p><h1>Venues & community</h1><p>Manage your field and keep players up to date in Game Time.</p></div><button type="button" class="secondary" data-fm-action="refresh"' + (model.loading || busy ? " disabled" : "") + ">Refresh</button></div>";
      if (model.notice) html += '<p class="fm-notice" role="status">' + htmlText(model.notice) + "</p>";
      if (model.error) html += '<p class="form-error" role="alert">' + htmlText(model.error) + "</p>";
      if (!hub) return html + '<section class="fm-panel"><h2>' + (model.loading ? "Loading your field access\u2026" : "Field tools are unavailable") + "</h2><p>" + (model.loading ? "Checking your verified fields and community posts." : "Refresh to try again. Your match controls remain available.") + "</p></section>";
      html += '<div class="fm-field-cards">' + hub.owned.map((field) => '<button type="button" data-fm-action="select" data-field-id="' + htmlText(field.id) + '" aria-pressed="' + (model.selected === field.id) + '"><span class="fm-field-mark" aria-hidden="true">' + htmlText(field.name.split(/\s+/).map((word) => word[0]).slice(0, 2).join("")) + "</span><span><strong>" + htmlText(field.name) + "</strong><span>" + htmlText([field.city, field.state].filter(Boolean).join(", ")) + "</span></span></button>").join("") + "</div>";
      if (!hub.owned.length) html += '<section class="fm-panel fm-onboarding"><p class="fm-kicker">GIVE YOUR FIELD A HOME</p><h2>Keep your community in the loop.</h2><p>Claim your field to publish announcements, community events and updates on the Game Time map. PBN verifies field access before posting is enabled.</p><button type="button" class="primary" data-fm-action="claim">Request venue verification</button></section>';
      if (selected && model.mode !== "post" && model.mode !== "claim") {
        html += "<div data-community-feed-slot></div>";
      }
      if (selected && model.mode === "post" && model.draft) html += editorView();
      if (model.mode === "claim") html += claimView();
      else if (!hub.owned.length) html += '<button type="button" class="fm-text-button" data-fm-action="claim">Find your field</button>';
      if ((!hub.owned.length || model.mode === "claim") && hub.claims.length) html += '<section class="fm-panel"><h2>Field verification</h2>' + hub.claims.map((claim) => '<article class="fm-claim-status"><strong>' + htmlText(claim.fieldName) + '</strong><span class="fm-status">' + htmlText(claim.state) + "</span>" + (claim.reviewNote ? "<p>" + htmlText(claim.reviewNote) + "</p>" : "") + (claim.state !== "APPROVED" ? deleteResourceButton("FIELD_CLAIM", claim.id, claim.fieldName, busy) : "") + "</article>").join("") + "</section>";
      return '<div class="fm-workspace">' + html + "</div>";
    }
    function editorView() {
      const d = model.draft, field = ownedField(d.fieldId);
      if (model.preview) return '<section class="fm-panel fm-publish-review"><p class="fm-kicker">REVIEW YOUR POST</p><h2>' + htmlText(d.title) + '</h2><p class="fm-section-note">' + htmlText(field.name) + " \xB7 " + (d.kind === "EVENT" ? "Community event" : "Field update") + '</p><p class="fm-post-body">' + htmlText(d.body) + "</p>" + (d.kind === "EVENT" ? "<p>Starts " + htmlText(niceTime(d.startsAt)) + "</p>" : "") + "<p>Visible until " + htmlText(niceTime(d.endsAt)) + "</p>" + (d.linkUrl ? "<p>" + htmlText(d.linkUrl) + "</p>" : "") + (d.flyerId ? '<img style="max-width:100%;max-height:260px;object-fit:contain" alt="Post image" src="/api/fields/flyer/' + encodeURIComponent(d.flyerId) + '">' : "") + '<p class="fm-section-note">This post will appear on your field\u2019s community board in Game Time. Followers with notifications enabled may be notified.</p><div class="fm-form-actions"><button type="button" class="secondary" data-fm-action="back-to-editor"' + (model.busy ? " disabled" : "") + '>Back to edit</button><button type="button" class="primary" data-fm-action="publish"' + (model.busy ? " disabled" : "") + ">" + (model.busy ? "Publishing\u2026" : "Publish to Game Time") + "</button></div></section>";
      return '<section class="fm-panel"><div class="fm-section-head"><div><p class="fm-kicker">' + htmlText(field.name) + "</p><h2>" + (model.editing ? "Edit field update" : "Create field update") + '</h2></div><button type="button" class="secondary" data-fm-action="cancel"' + (model.busy ? " disabled" : "") + '>Cancel</button></div><form id="fmPostForm" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + '><label>Post image (optional)<input type="file" data-field-photo accept="image/jpeg,image/png,image/webp"></label>' + (d.flyerId ? '<img style="max-width:100%;max-height:180px;object-fit:contain" alt="Post image" src="/api/fields/flyer/' + encodeURIComponent(d.flyerId) + '">' : "") + '<label>Post type<select name="kind"><option value="UPDATE"' + (d.kind === "UPDATE" ? " selected" : "") + '>Field update</option><option value="EVENT"' + (d.kind === "EVENT" ? " selected" : "") + '>Community event</option></select></label><label>Title<input name="title" required maxlength="160" value="' + htmlText(d.title) + '"></label><label>Details<textarea name="body" rows="6" required maxlength="4000">' + htmlText(d.body) + "</textarea></label>" + (d.kind === "EVENT" ? '<label>Event starts<input name="startsAt" type="datetime-local" required value="' + htmlText(d.startsAt) + '"></label>' : "") + "<label>" + (d.kind === "EVENT" ? "Event ends" : "Update expires") + '<input name="endsAt" type="datetime-local" required value="' + htmlText(d.endsAt) + '"></label><p class="fm-section-note">Times use your device timezone: ' + htmlText(Intl.DateTimeFormat().resolvedOptions().timeZone) + '.</p><label>Link (optional)<input name="linkUrl" type="url" pattern="https://.*" placeholder="https://" value="' + htmlText(d.linkUrl) + '"></label><div class="fm-form-actions">' + (model.editing?.state !== "PUBLISHED" ? '<button type="button" class="secondary" data-fm-action="save-draft">Save draft</button>' : "") + '<button type="submit" class="primary">Review & publish</button></div></fieldset></form><p class="fm-section-note">For tournament registrations, use Create tournament in Leagues & events.</p></section>';
    }
    function claimView() {
      const c = model.claim;
      return '<section class="fm-panel"><h2>Request venue verification</h2><p>Choose your field and give PBN a business contact to verify ownership. Posting is enabled after approval.</p><form id="fmClaimForm" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + '><label>Field<select name="fieldId" required><option value="">Choose a field</option>' + model.hub.fields.map((field) => '<option value="' + htmlText(field.id) + '"' + (c.fieldId === field.id ? " selected" : "") + ">" + htmlText(field.name + ([field.city, field.state].filter(Boolean).length ? " \xB7 " + [field.city, field.state].filter(Boolean).join(", ") : "")) + "</option>").join("") + '</select></label><label>Business / field name<input name="businessName" maxlength="160" required value="' + htmlText(c.businessName || "") + '"></label><label>Business email<input name="businessEmail" type="email" maxlength="200" required value="' + htmlText(c.businessEmail || "") + '"></label><label>Business phone<input name="businessPhone" type="tel" maxlength="60" required value="' + htmlText(c.businessPhone || "") + '"></label><label>Your relationship to this field<input name="relationship" maxlength="1000" required placeholder="Owner or authorized field manager" value="' + htmlText(c.relationship || "") + '"></label><div class="fm-form-actions"><button type="button" class="secondary" data-fm-action="cancel">Cancel</button><button type="submit" class="primary">' + (model.busy ? "Sending\u2026" : "Request verification") + '</button></div></fieldset></form><p class="fm-section-note">Field not listed? <a href="https://www.pbnetwork.tv/fields/hub" target="_blank" rel="noreferrer">Add your field by address</a>.</p></section>';
    }
    root.addEventListener("input", (event) => {
      if (event.target.closest("#fmPostForm")) model.draft = { ...model.draft, ...capture(event.target.closest("form")) };
      if (event.target.closest("#fmClaimForm")) model.claim = capture(event.target.closest("form"));
    });
    root.addEventListener("change", (event) => {
      if (event.target.matches("[data-field-photo]")) {
        const file = event.target.files[0], draft = model.draft, actor = stamp();
        if (!file || !draft || model.busy) return;
        model.busy = true;
        model.error = "";
        update();
        window.uploadVenuePhoto(draft.fieldId, file).then((id) => {
          if (actor === stamp() && draft === model.draft) draft.flyerId = id;
        }).catch((err) => {
          if (actor === stamp()) model.error = err.message;
        }).finally(() => {
          if (actor === stamp()) {
            model.busy = false;
            update();
          }
        });
        return;
      }
      if (event.target.closest("#fmPostForm") && event.target.name === "kind") {
        model.draft = { ...model.draft, ...capture(event.target.closest("form")) };
        model.preview = false;
        update();
      }
      if (event.target.closest("#fmClaimForm")) model.claim = capture(event.target.closest("form"));
    });
    root.addEventListener("submit", (event) => {
      if (!["fmPostForm", "fmClaimForm"].includes(event.target.id)) return;
      event.preventDefault();
      event.stopPropagation();
      sync();
      if (model.busy || !event.target.reportValidity()) return;
      if (event.target.id === "fmClaimForm") {
        model.claim = capture(event.target);
        void mutation({ action: "REQUEST_CLAIM", ...model.claim }, () => {
          model.mode = "";
          model.claim = {};
        });
      } else {
        model.draft = { ...model.draft, ...capture(event.target) };
        try {
          postBody("PUBLISHED");
          model.preview = true;
          model.error = "";
        } catch (error) {
          model.error = error.message;
        }
        update();
      }
    });
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-fm-action]");
      if (!button) return;
      event.stopPropagation();
      sync();
      if (button.disabled || model.busy) return;
      const action = button.dataset.fmAction;
      if (action === "refresh") {
        void load(true);
        update();
      } else if (action === "select") {
        if (ownedField(button.dataset.fieldId)) {
          model.selected = button.dataset.fieldId;
          model.mode = "";
          model.draft = null;
          model.editing = null;
          model.error = "";
          update();
        }
      } else if (action === "new-post") newPost();
      else if (action === "claim") {
        model.mode = "claim";
        model.error = "";
        update();
      } else if (action === "cancel") {
        model.mode = "";
        model.draft = null;
        model.editing = null;
        model.preview = false;
        update();
      } else if (action === "back-to-editor") {
        model.preview = false;
        update();
      } else if (action === "edit") {
        const post = model.hub?.posts.find((item) => item.id === button.dataset.postId);
        if (post) newPost(post, Boolean(button.closest("[data-post-management]")));
      } else if (action === "hide") {
        const post = model.hub?.posts.find((item) => item.id === button.dataset.postId);
        if (post && ownedField(post.fieldId)) void mutation({ action: "SAVE_POST", id: post.id, version: post.version, fieldId: post.fieldId, state: "HIDDEN" });
      } else if (action === "save-draft" || action === "publish") {
        const form = root.querySelector("#fmPostForm");
        if (form) {
          model.draft = { ...model.draft, ...capture(form) };
          if (!form.reportValidity()) return;
        }
        try {
          const body = postBody(action === "publish" ? "PUBLISHED" : "DRAFT");
          void mutation(body, () => {
            model.mode = "";
            model.draft = null;
            model.editing = null;
            model.preview = false;
          });
        } catch (error) {
          model.error = error.message;
          update();
        }
      }
    });
    return { load, snapshot, fieldsView, postManagementView, reset: () => {
      identity = stamp();
      reset();
    }, newPost };
  }

  // src/desk-calendar.js
  var dayMs = 864e5;
  var formats = /* @__PURE__ */ new Map();
  var dateFormat = (options3) => {
    const key = JSON.stringify(options3);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat("en-US", { ...options3, timeZone: "UTC" }));
    return formats.get(key);
  };
  function calendarDate(value) {
    if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
    const date = /* @__PURE__ */ new Date(value + "T12:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  }
  function calendarToday(date = /* @__PURE__ */ new Date()) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }
  function calendarEventDate(event) {
    const explicit = event.startDate || String(event.date || "").match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    if (explicit) return calendarDate(explicit) ? explicit : null;
    if (typeof event.startsAt !== "string") return null;
    if (!calendarDate(event.startsAt.slice(0, 10))) return null;
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(event.startsAt)) return calendarDate(event.startsAt.slice(0, 10)) ? event.startsAt.slice(0, 10) : null;
    const date = new Date(event.startsAt);
    if (!Number.isFinite(date.getTime())) return null;
    try {
      const timeZone = event.timezone || event.timeZone || event.registrationProfile?.timeZone;
      const parts = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", ...timeZone ? { timeZone } : {} }).formatToParts(date);
      const part = (type) => parts.find((item) => item.type === type)?.value;
      const key = `${part("year")}-${part("month")}-${part("day")}`;
      return calendarDate(key) ? key : null;
    } catch {
      return null;
    }
  }
  function calendarEventTime(event) {
    if (event.startTime) return event.startTime;
    if (!event.startsAt || !calendarEventDate(event)) return "";
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(event.startsAt)) return event.startsAt.slice(11, 16);
    try {
      const timeZone = event.timezone || event.timeZone || event.registrationProfile?.timeZone;
      return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", ...timeZone ? { timeZone } : {} }).format(new Date(event.startsAt));
    } catch {
      return "";
    }
  }
  function calendarSpan(event) {
    if (event.visibility === "DELETED" || /\b(cancelled|canceled|declined|rejected|revoked|withdrawn|closed)\b/i.test(`${event.status || ""} ${event.statusLabel || ""}`)) return null;
    const start = calendarEventDate(event);
    if (!start) return null;
    const end = calendarDate(event.endDate) && event.endDate >= start ? event.endDate : start;
    return { start, end };
  }
  function shiftCalendarDay(value, amount) {
    const date = calendarDate(value);
    if (!date || !Number.isInteger(amount) || Math.abs(amount) > 366) return value;
    const next = new Date(date.getTime() + amount * dayMs).toISOString().slice(0, 10);
    return calendarDate(next) ? next : value;
  }
  function calendarMonthDate(month, day = 1) {
    if (!/^[1-9]\d{3}-\d{2}$/.test(month || "")) return null;
    const [year, number] = month.split("-").map(Number);
    if (number < 1 || number > 12) return null;
    const last = new Date(Date.UTC(year, number, 0, 12)).getUTCDate();
    const key = `${month}-${String(Math.max(1, Math.min(last, day))).padStart(2, "0")}`;
    return calendarDate(key) ? key : null;
  }
  function shiftCalendarMonth(value, amount) {
    const date = calendarDate(value);
    if (!date || !Number.isInteger(amount) || Math.abs(amount) > 12) return value;
    const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1, 12));
    return calendarMonthDate(next.toISOString().slice(0, 7), date.getUTCDate()) || value;
  }
  var calendarRecords = (items) => items.map((item) => ({ item, span: calendarSpan(item.event) })).filter((record) => record.span);
  function recordsOnDate(records, value, mode = "calendar") {
    const selected = calendarDate(value);
    if (!selected) return [];
    const start = mode === "list" ? value.slice(0, 7) + "-01" : value;
    const end = mode === "list" ? calendarMonthDate(value.slice(0, 7), 31) : value;
    return records.filter(({ span }) => span.start <= end && span.end >= start).sort((a, b) => a.span.start.localeCompare(b.span.start) || String(a.item.event.startTime || a.item.event.startsAt || "").localeCompare(String(b.item.event.startTime || b.item.event.startsAt || "")) || String(a.item.event.name).localeCompare(String(b.item.event.name))).map((record) => record.item);
  }
  function initialCalendarDate(items, today = calendarToday()) {
    if (items.some((item) => {
      const span = calendarSpan(item.event);
      return span && span.start <= today && span.end >= today;
    })) return today;
    return items.map((item) => calendarSpan(item.event)?.start).filter((value) => value && value >= today).sort()[0] || today;
  }
  function monthOptions(value) {
    const date = calendarDate(value);
    return Array.from({ length: 25 }, (_, index) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + index - 12, 1, 12))).map((date2) => {
      const key = date2.toISOString().slice(0, 7);
      return `<option value="${key}"${key === value.slice(0, 7) ? " selected" : ""}>${dateFormat({ month: "long", year: "numeric" }).format(date2)}</option>`;
    }).join("");
  }
  var chevron = (direction) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction === "left" ? "m14 6-6 6 6 6" : "m10 6 6 6-6 6"}"/></svg>`;
  function deskCalendarView({ items, selectedDate, mode = "calendar", loading = false, renderEvent }) {
    const date = calendarDate(selectedDate);
    if (!date) return "";
    const today = calendarToday();
    const records = calendarRecords(items);
    const selectedItems = recordsOnDate(records, selectedDate, mode);
    const label = dateFormat(mode === "list" ? { month: "long", year: "numeric" } : { weekday: "long", month: "short", day: "numeric" }).format(date);
    const days = Array.from({ length: 5 }, (_, index) => shiftCalendarDay(selectedDate, index - 2));
    return `<section class="desk-calendar" aria-labelledby="desk-schedule-title"><div class="desk-section-heading"><h2 id="desk-schedule-title">Your schedule</h2><div class="desk-view-switch" role="group" aria-label="Schedule view">${["list", "calendar"].map((view) => `<button type="button" data-action="desk-calendar-mode" data-mode="${view}" aria-pressed="${mode === view}">${view === "calendar" ? "Calendar" : "List"}</button>`).join("")}</div></div>
  <div class="desk-calendar-toolbar"><label class="desk-month"><span class="sr-only">Schedule month</span><select data-desk-month aria-label="Schedule month">${monthOptions(selectedDate)}</select></label><div class="desk-day-navigation"><button type="button" data-action="desk-calendar-today">Today</button><button type="button" data-action="desk-calendar-shift" data-days="-5" aria-label="${mode === "list" ? "Previous month" : "Previous 5 days"}">${chevron("left")}</button><button type="button" data-action="desk-calendar-shift" data-days="5" aria-label="${mode === "list" ? "Next month" : "Next 5 days"}">${chevron("right")}</button></div></div>
  ${mode === "calendar" ? `<div class="desk-days" role="group" aria-label="Choose a schedule date">${days.map((key) => {
      const day = calendarDate(key), count = recordsOnDate(records, key).length;
      return `<button type="button" data-action="desk-calendar-date" data-date="${key}" aria-pressed="${key === selectedDate}"${key === today ? ' aria-current="date"' : ""} aria-label="${htmlText(dateFormat({ weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(day))}, ${count} ${count === 1 ? "event" : "events"}"><span>${dateFormat({ weekday: "short" }).format(day)}</span><strong>${day.getUTCDate()}</strong><i class="${count ? "has-events" : ""}" aria-hidden="true"></i></button>`;
    }).join("")}</div>` : ""}
  <div class="desk-agenda-heading"><h3>${htmlText(label)}</h3><span>${selectedItems.length} ${selectedItems.length === 1 ? "event" : "events"}</span></div><div class="desk-agenda" aria-live="polite"${loading ? ' aria-busy="true"' : ""}>${selectedItems.length ? selectedItems.map((item) => `<div class="desk-agenda-record" data-calendar-event="${htmlText(item.id)}">${renderEvent(item)}</div>`).join("") : `<div class="desk-agenda-empty"><strong>${loading ? "Updating your schedule\u2026" : "No events scheduled"}</strong><p>${mode === "list" ? "Choose another month to see its events." : "Choose another day or switch to List to see the month."}</p></div>`}</div></section>`;
  }

  // src/companion-home.js
  var gameTime = "https://www.pbnetwork.tv/game-time/app";
  var paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    scrimmage: '<path d="m5 3 16 16-2 2L3 5V3h2Zm14 0L3 19l2 2L21 5V3h-2ZM5 16l3 3m8-14 3 3"/>',
    staff: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    account: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    link: '<path d="m10 13 4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 0 1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/>'
  };
  function deskIcon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.calendar}</svg>`;
  }
  var destinations = [
    ["command-home", "Dashboard", "Home", "home"],
    ["field-hub", "Venues", "Venues", "home"],
    ["all-events", "Events", "Events", "calendar"],
    ["event-library", "Leagues", "Leagues", "calendar"],
    ["match-control", "Event Control", "Control", "clock"],
    ["settings", "Settings", "More", "more"]
  ];
  function activeDestination(route) {
    return destinations.some(([target]) => target === route) ? route : ["scrimmage-library", "live-controller", "event-dashboard", "event-settings", "master-schedule", "schedule-builder", "standings", "playoffs", "teams", "divisions", "fields", "staff", "publishing", "activity"].includes(route) ? "match-control" : route === "join-staff" || route === "learning-center" ? "settings" : "event-library";
  }
  function deskNavigation(route, mobile = false) {
    return `<nav class="${mobile ? "bottom-nav desk-bottom-nav" : "desk-desktop-nav"}" aria-label="${mobile ? "Primary" : "Dashboard"} navigation">${destinations.map(([target, label, short, icon2]) => `<button type="button" data-route="${target}"${activeDestination(route) === target ? ' class="active" aria-current="page"' : ""}>${mobile ? deskIcon(icon2) : ""}<span>${mobile ? short : label}</span></button>`).join("")}</nav>`;
  }
  function deskHeader(state) {
    if (state.route === "role-choice") return '<header class="desk-header fm-role-header"><div class="desk-header-inner"><div class="desk-brand"><span class="desk-logo-art"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" width="1080" height="1023"></span><span class="desk-controller-word">Field Manager</span></div><span class="fm-role-header-label">WELCOME</span></div></header>';
    const name = state.member?.screenName || state.member?.firstName || "Your account";
    return `<header class="desk-header"><div class="desk-header-inner"><button type="button" class="desk-brand" data-route="command-home" aria-label="GameTime Field Manager dashboard"><span class="desk-logo-art"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" width="1080" height="1023" decoding="async"></span><span class="desk-controller-word">Field Manager</span></button>${deskNavigation(state.route)}<button type="button" class="fm-role-change" data-route="role-choice" aria-label="Choose a different workspace">Switch role</button><button type="button" class="desk-account" data-route="settings" aria-label="Account settings for ${htmlText(name)}">${deskIcon("account")}</button></div></header>`;
  }
  function deskDate(event) {
    const raw = calendarEventDate(event);
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const date = /* @__PURE__ */ new Date(raw + "T12:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return null;
    return { raw, day: raw.slice(8), month: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }), label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) };
  }
  function deskPublication(event) {
    if (event.visibility === "UNLISTED") return { key: "unlisted", label: "Unlisted" };
    if (event.publishedToGameTime === true || event.visibility === "PUBLIC") return { key: "published", label: "Published" };
    return { key: "drafts", label: event.source === "local" || /^draft$/i.test(event.status || "") ? "Draft" : "Private" };
  }
  function deskTime(value) {
    if (!/^\d{2}:\d{2}$/.test(value || "")) return value || "";
    const [hours, minutes] = value.split(":").map(Number);
    if (hours > 23 || minutes > 59) return value;
    return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
  }
  function isScrimmage(event, workspace) {
    return Boolean(/scrimmage|challenge|practice/i.test(event.eventType || event.kind || "") || event.coinChallenge || workspace?.session?.type === "scrimmage");
  }
  function deskItems(state, view = "dashboard") {
    const setups = state.remoteSetups || [];
    const deleted = new Set(setups.filter((item) => item.visibility === "DELETED").map((item) => item.id));
    const rows = (state.remoteEvents || []).filter((event) => event.visibility !== "DELETED" && !deleted.has(event.id)).map((event) => ({ id: event.id, event, local: false }));
    const seen = new Set(rows.map((item) => item.id));
    const workspaces = { ...state.eventWorkspaces || {} };
    if (state.event?.id && state.event.source !== "PBN") workspaces[state.event.id] = { ...workspaces[state.event.id], event: state.event, session: state.session, controller: state.controller };
    for (const [id, workspace] of Object.entries(workspaces)) {
      if (!workspace?.event || !id || seen.has(id) || deleted.has(id) || workspace.event.visibility === "DELETED" || workspace.event.source === "PBN" || workspace.event.source === "demo" || id === "event-demo") continue;
      rows.push({ id, event: workspace.event, workspace, local: true });
      seen.add(id);
    }
    return rows.filter((item) => view === "dashboard" || isScrimmage(item.event, item.workspace) === (view === "scrimmages")).sort((a, b) => (deskDate(a.event)?.raw || "9999").localeCompare(deskDate(b.event)?.raw || "9999") || String(a.event.name || "").localeCompare(String(b.event.name || "")));
  }
  function deskEventRow({ event, attributes = "", details, label = "Open", note = "", href = "", badge }) {
    const date = deskDate(event), publication = badge || deskPublication(event);
    const tag = href ? "a" : "button";
    const control = href ? `href="${htmlText(href)}" target="_blank" rel="noreferrer"` : 'type="button"';
    return `<${tag} ${control} class="event-summary desk-event-row" ${attributes}><span class="desk-date" aria-hidden="true">${date ? `<small>${htmlText(date.month)}</small><strong>${htmlText(date.day)}</strong>` : deskIcon("calendar")}</span><span class="desk-event-name"><strong>${htmlText(event.name)}</strong><small>${htmlText(details || [date?.label, event.venue].filter(Boolean).join(" \xB7 "))}</small>${note ? `<small>${htmlText(note)}</small>` : ""}</span><span class="desk-event-meta"><span class="desk-badge ${publication.key}">${htmlText(publication.label)}</span><span class="desk-row-label">${htmlText(label)}</span></span></${tag}>`;
  }
  var gameTimeLink = (path) => gameTime + (typeof path === "string" && /^\/(?!\/)/.test(path) ? path : "/events/mine");
  function deskScheduleItems(state, view = "dashboard") {
    const rows = deskItems(state, view), seen = new Set(rows.map((item) => item.id));
    for (const event of state.remoteSetups || []) {
      if (!event.id || seen.has(event.id) || event.visibility === "DELETED" || view !== "dashboard" && isScrimmage(event) !== (view === "scrimmages")) continue;
      rows.push({ id: event.id, event, pending: true });
      seen.add(event.id);
    }
    return rows;
  }
  function companionHomeView({ state, staff, loading, error, eventSummary, savedSummary, listingBusy = false, view = "dashboard", filter = "all", calendar = {}, manager = {}, leagueFilter = "" }) {
    const setups = state.remoteSetups || [], session = state.session || {};
    const rows = deskItems(state, view).filter((row) => view !== "events" || row.event.registrationProfile?.organizerType === "LEAGUE" || !row.event.registrationProfile?.organizerType && Boolean(row.event.registrationProfile?.leagueId || row.event.registrationProfile?.leagueName));
    const sharedIds = new Set((state.remoteEvents || []).map((event) => event.id));
    const pending = setups.filter((item) => item.visibility !== "DELETED" && !sharedIds.has(item.id) && (view === "dashboard" || isScrimmage(item) === (view === "scrimmages")));
    const deleted = setups.filter((item) => item.visibility === "DELETED" && item.canManageListing);
    const titles = { dashboard: "Dashboard", events: "League events", scrimmages: "Scrimmages & challenges" };
    const inLeague = (item) => view !== "events" || !leagueFilter || managerLeagueKey(item.event) === leagueFilter;
    const visible = rows.filter((item) => inLeague(item) && (filter === "all" || deskPublication(item.event).key === filter));
    const summary = (item) => item.local ? savedSummary(item.id, item.workspace) : eventSummary(item.event);
    const scheduleSummary = (item) => item.pending ? deskEventRow({ event: item.event, details: [deskTime(calendarEventTime(item.event)), item.event.venue, item.event.statusLabel].filter(Boolean).join(" \xB7 "), label: "Review", href: gameTimeLink(item.event.gameTimePath), badge: { key: "pending", label: "Pending" } }) : item.local ? savedSummary(item.id, item.workspace) : eventSummary(item.event, "Open");
    if (view === "dashboard" && !loading && !error && !rows.length && !pending.length && !deleted.length && !session.active && !staff?.active && manager.hub) {
      const owned = manager.hub.owned;
      const venue = owned.find((field) => field.id === manager.selected) || owned[0];
      const awaiting = manager.hub.claims?.some((claim) => claim.state === "PENDING");
      const title = venue ? "Create your first event" : awaiting ? "Check your venue request" : "Set up your venue";
      const detail = venue ? "Choose a date and format for your first tournament at " + htmlText(venue.name) + "." : awaiting ? "Open Venues to see your verification status." : "Find your field and request access to manage it.";
      const control = venue ? 'data-org-action="event" data-org-type="FIELD" data-org-id="' + htmlText(venue.id) + '"' : 'data-route="field-hub"';
      return '<div class="desk-overview" data-desk-view="dashboard"><h1>Dashboard</h1><section class="fm-panel"><p class="fm-kicker">NEXT STEP</p><h2>' + title + "</h2><p>" + detail + '</p><button type="button" class="primary" ' + control + ">" + (venue ? "Create event" : awaiting ? "View request" : "Find my field") + '</button></section><details class="fm-panel"><summary>More tools</summary>' + managerDashboardTools(manager) + '<button type="button" class="secondary" data-learning-action="hub">Help &amp; walkthroughs</button></details></div>';
    }
    const calendarHtml = view === "dashboard" ? deskCalendarView({ items: deskScheduleItems(state), selectedDate: calendar.selectedDate, mode: calendar.mode, loading, renderEvent: scheduleSummary }) : "";
    return `<div class="desk-overview"><div class="desk-page-heading" data-desk-view="${view}"><div><h1>${titles[view]}</h1><p>${view === "dashboard" ? "Your fields, leagues and game day in one place." : view === "events" ? "Create tournaments, manage registrations and publish to Game Time." : "Arrange play in Game Time, then run the agreed match in Match Control."}</p></div></div>
${session.active && state.event?.visibility !== "DELETED" ? `<section class="desk-next desk-resume"><div><span class="desk-match-marker" aria-hidden="true"></span><span><small>Current match</small><h2>${htmlText(session.label || "Controller session")}</h2></span></div><button type="button" class="desk-navy-button" data-route="live-controller">Resume</button></section>` : ""}
<div class="desk-heading-actions"><a class="secondary" href="${gameTime}/scrimmages" target="_blank" rel="noreferrer">${deskIcon("scrimmage")}New scrimmage</a><button type="button" class="primary" data-action="open-new-event">${deskIcon("calendar")}Create event</button></div></div>
${error ? `<p class="desk-error form-error" role="alert">${htmlText(error)} Your saved events are still available.</p>` : ""}
<div class="desk-columns"><div class="desk-primary">${calendarHtml}<section class="desk-events" aria-labelledby="desk-events-title"><div class="desk-section-heading"><h2 id="desk-events-title">${view === "scrimmages" ? "Your matches" : "Your events"}</h2>${state.authMode === "member" ? `<button type="button" class="desk-refresh" data-action="refresh-events" aria-label="${error ? "Retry loading events" : "Refresh events"}"${loading ? " disabled" : ""}>${deskIcon("refresh")}<span>${loading ? "Updating\u2026" : error ? "Retry" : "Refresh"}</span></button>` : ""}</div>
${view === "events" ? managerLeagueTools(rows, leagueFilter) : ""}
<div class="desk-filters" role="group" aria-label="Event visibility">${[["all", "All"], ["published", "Published"], ["drafts", "Drafts"]].map(([key, label]) => `<button type="button" data-action="filter-desk-events" data-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join("")}</div>
<div class="desk-event-list"${loading ? ' aria-busy="true"' : ""}>${rows.map((item) => `<div class="desk-record" data-desk-event="${htmlText(item.id)}"${!inLeague(item) || filter !== "all" && deskPublication(item.event).key !== filter ? " hidden" : ""}>${summary(item)}${eventListingControls(setups.find((setup) => setup.id === item.id), listingBusy)}</div>`).join("")}${!visible.length ? `<div class="desk-empty">${deskIcon("calendar")}<h3>${loading && !rows.length ? "Loading your events\u2026" : filter !== "all" ? `No ${filter === "drafts" ? "draft" : "published"} events` : view === "scrimmages" ? "No matches yet" : "No events yet"}</h3><p>${filter !== "all" ? "Choose All to see the rest of your events." : view === "scrimmages" ? "Agree a scrimmage in GameTime, or open a practice clock." : "Create your first event. Your drafts and GameTime matches will appear here."}</p></div>` : ""}</div>
${deleted.length ? `<details class="deleted-listings"><summary>Deleted listings (${deleted.length})</summary>${deleted.map((item) => `<section class="setup-pending"><h3>${htmlText(item.name)}</h3><p>Hidden from public events and your active dashboard.</p><small>${htmlText(item.venue)}</small>${eventListingControls(item, listingBusy)}</section>`).join("")}</details>` : ""}</section></div>
<aside class="desk-sidebar"><section class="desk-sidebar-section"><h2>Your workspace</h2>${managerDashboardTools(manager)}</section>${pending.length ? `<section class="desk-sidebar-section"><h2>From GameTime</h2>${pending.map((item) => `<article class="setup-pending desk-incoming"><div>${deskIcon(isScrimmage(item) ? "scrimmage" : "calendar")}<span><h3>${htmlText(item.name)}</h3><p>${htmlText(item.statusLabel || "Waiting for confirmation")}</p>${item.venue ? `<small>${htmlText(item.venue)}</small>` : ""}</span></div><a class="secondary" href="${htmlText(gameTimeLink(item.gameTimePath))}" target="_blank" rel="noreferrer">View in GameTime</a>${eventListingControls(item, listingBusy)}</article>`).join("")}</section>` : ""}
${staff?.active ? `<section class="desk-sidebar-section desk-staff"><h2>Your staff role</h2><p>${htmlText(staff.active.day)}</p><button type="button" class="secondary" data-action="resume-staff-role">Return to role</button></section>` : ""}
<section class="desk-sidebar-section desk-tools"><h2>Game day tools</h2><button type="button" data-route="scrimmage-library"><span><strong>My scrimmages & challenges</strong><small>Shared matches and invitations</small></span></button><button type="button" data-action="open-practice">${deskIcon("clock")}<span><strong>Practice clock</strong><small>Single or split deck</small></span></button><button type="button" data-route="join-staff" aria-label="Join event staff">${deskIcon("staff")}<span><strong>Join staff</strong><small>Use your organizer\u2019s invite code</small></span></button><a class="desk-challenges-link" href="${gameTime}/coin-challenges" target="_blank" rel="noreferrer">${deskIcon("scrimmage")}<span><strong>Challenges</strong><small>Manage invitations in GameTime</small></span></a><a class="desk-text-link" href="${gameTime}/events/mine" target="_blank" rel="noreferrer">My GameTime events</a></section>
<section class="desk-connection${error ? " needs-update" : ""}">${deskIcon("link")}<div><strong>${state.authMode !== "member" ? "Saved on this device" : error ? "GameTime update unavailable" : loading ? "Updating GameTime" : "GameTime connected"}</strong><p>${state.authMode === "member" ? "Published events appear in GameTime." : "Sign in to connect your GameTime events."}</p></div></section></aside></div>`;
  }

  // src/organizer-manager.js
  function createOrganizerManager({ root, stamp, request, changed, openTournament, member = () => null }) {
    let actor, epoch = 0, pending = null;
    let model;
    function reset() {
      epoch++;
      pending = null;
      model = { data: null, loading: false, busy: false, error: "", notice: "", form: null, draft: {}, requestId: null };
    }
    reset();
    function sync() {
      const id = stamp();
      if (id !== actor) {
        actor = id;
        reset();
      }
      return id;
    }
    const snapshot = () => {
      sync();
      return model;
    };
    const context = () => snapshot().data || { leagues: [], fields: [], programs: [] };
    async function load(force = false) {
      const id = sync();
      if (pending) return pending;
      if (model.data && !force) return model.data;
      const run = epoch;
      model.loading = true;
      model.error = "";
      pending = request("/api/game-time/player/organizers").then((data) => {
        if (id !== stamp() || run !== epoch) return;
        model.data = { leagues: Array.isArray(data.leagues) ? data.leagues : [], fields: Array.isArray(data.fields) ? data.fields : [], programs: Array.isArray(data.programs) ? data.programs : [] };
      }).catch((error) => {
        if (id === stamp() && run === epoch) model.error = error.message || "Could not load organizers.";
      }).finally(() => {
        if (id === stamp() && run === epoch) {
          pending = null;
          model.loading = false;
          changed();
        }
      });
      return pending;
    }
    function formView() {
      if (!model.form) return "";
      const d = model.draft, league = model.form === "league";
      const field = (key, label, type = "text", extra = "") => "<label>" + label + '<input name="' + key + '" type="' + type + '" value="' + htmlText(d[key] || "") + '" ' + extra + "></label>";
      return '<section class="fm-panel fm-organizer-form"><h2>' + (league ? "Create your league" : "Create a " + htmlText(d.kind?.toLowerCase())) + "</h2><p>" + (league ? "Add a name, optional logo and organizer contact." : "Add events to this saved competition from the same organizer.") + '</p><form data-org-form="' + (league ? "league" : "program") + '" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + ">" + field("name", league ? "League name" : d.kind === "SEASON" ? "Season name" : "Series name", "text", 'required maxlength="100"') + (league ? window.leagueLogoInput + field("contactName", "Your name", "text", 'required maxlength="160"') + field("contactEmail", "Contact email", "email", 'required maxlength="200"') + field("contactPhone", "Contact phone", "tel", 'required minlength="7" maxlength="60"') + field("website", "League website (optional)", "url", 'maxlength="500" placeholder="https://"') : "") + '<div class="fm-form-actions"><button type="button" class="secondary" data-org-action="cancel">Cancel</button><button class="primary" type="submit">' + (model.busy ? "Saving\u2026" : league ? "Create league" : "Create " + htmlText(d.kind?.toLowerCase())) + "</button></div></fieldset></form></section>";
    }
    function programsView(type, id) {
      const data = context();
      if (!data[type === "LEAGUE" ? "leagues" : "fields"].some((item) => item.id === id)) return "";
      const programs = data.programs.filter((item) => item.organizerType === type && item.organizerId === id);
      return '<div class="fm-program-actions"><button type="button" class="secondary" data-org-action="program" data-org-type="' + type + '" data-org-id="' + htmlText(id) + '" data-kind="SERIES">Create series</button><button type="button" class="secondary" data-org-action="program" data-org-type="' + type + '" data-org-id="' + htmlText(id) + '" data-kind="SEASON">Create season</button><button type="button" class="primary" data-org-action="event" data-org-type="' + type + '" data-org-id="' + htmlText(id) + '">Create one-off event</button></div>' + (programs.length ? '<div class="fm-program-list">' + programs.map((p) => '<article><div><span class="fm-status">' + htmlText(p.kind === "SERIES" ? "Series" : "Season") + "</span><h3>" + htmlText(p.name) + '</h3></div><button type="button" class="secondary" data-org-action="event" data-org-type="' + type + '" data-org-id="' + htmlText(id) + '" data-program-id="' + htmlText(p.id) + '">Add event</button>' + deleteResourceButton("PROGRAM", p.id, p.name, model.busy) + "</article>").join("") + "</div>" : '<p class="fm-section-note">Create a series or season to group multiple events. </p>');
    }
    function status() {
      return (model.error ? '<p class="form-error" role="alert">' + htmlText(model.error) + "</p>" : "") + (model.notice ? '<p class="fm-notice" role="status">' + htmlText(model.notice) + "</p>" : "");
    }
    function leaguesView() {
      const data = context();
      return '<section class="fm-leagues"><div class="desk-page-heading"><div><p class="fm-kicker">LEAGUE ORGANIZERS</p><h1>Leagues</h1><p>Create a league once. Add tournaments or group them into a series.</p></div><button type="button" class="primary" data-org-action="league"' + (model.busy ? " disabled" : "") + ">Create league</button></div>" + status() + (model.form === "league" || model.form === "program" && model.draft.organizerType === "LEAGUE" ? formView() : "") + (model.loading && !model.data ? '<p role="status">Loading your leagues\u2026</p>' : "") + data.leagues.map((l) => '<article class="fm-panel"><div class="fm-section-head"><div><h2>' + htmlText(l.name) + '</h2><input class="fm-league-id" type="hidden" value="' + htmlText(l.id) + '"></div><span class="fm-status">League owner</span></div>' + programsView("LEAGUE", l.id) + deleteResourceButton("LEAGUE", l.id, l.name, model.busy) + "</article>").join("") + (!data.leagues.length && !model.loading ? '<section class="fm-panel"><h2>Give your league its own identity.</h2><p>A league can run ranked tournaments, free practice tournaments, series, seasons and one-off events. Venue ownership is managed separately and requires PBN verification.</p></section>' : "") + "</section>";
    }
    function fieldView(id) {
      const data = context();
      if (!data.fields.some((f2) => f2.id === id)) return "";
      return '<section class="fm-panel"><p class="fm-kicker">VERIFIED VENUE ORGANIZER</p><h2>Series, seasons & events</h2><p>Run ranked tournaments or free practice tournaments under your verified venue.</p>' + status() + (model.form === "program" && model.draft.organizerType === "FIELD" ? formView() : "") + programsView("FIELD", id) + "</section>";
    }
    root.addEventListener("input", (event) => {
      const form = event.target.closest("[data-org-form]");
      if (form) model.draft = { ...model.draft, ...Object.fromEntries(new FormData(form)) };
    });
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-org-action]");
      if (!button) return;
      event.stopPropagation();
      sync();
      if (model.busy || button.disabled) return;
      const action = button.dataset.orgAction;
      model.error = "";
      model.notice = "";
      if (action === "league") {
        const user = member();
        model.form = "league";
        model.draft = { contactName: user?.screenName || "", contactEmail: user?.email || "" };
        model.logoFile = null;
        model.requestId = crypto.randomUUID();
      } else if (action === "cancel") {
        model.form = null;
        model.draft = {};
        model.requestId = null;
      } else if (action === "program") {
        model.form = "program";
        model.logoFile = null;
        model.requestId = crypto.randomUUID();
        model.draft = { kind: button.dataset.kind, organizerType: button.dataset.orgType, organizerId: button.dataset.orgId };
      } else if (action === "event") {
        const p = context().programs.find((item) => item.id === button.dataset.programId);
        openTournament({ organizerType: button.dataset.orgType, organizerId: button.dataset.orgId, competitionType: "RANKED", eventScope: p?.kind || "ONE_OFF", seriesId: p?.kind === "SERIES" ? p.id : null, seriesName: p?.kind === "SERIES" ? p.name : "", seasonId: p?.kind === "SEASON" ? p.id : null, seasonName: p?.kind === "SEASON" ? p.name : "" });
        return;
      }
      changed();
      if (["league", "program"].includes(action)) {
        const input2 = root.querySelector('[data-org-form] [name="name"]');
        input2?.closest(".fm-organizer-form")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
        input2?.focus({ preventScroll: true });
      }
    });
    root.addEventListener("submit", (event) => {
      const form = event.target.closest("[data-org-form]");
      if (!form) return;
      event.preventDefault();
      event.stopPropagation();
      sync();
      if (model.busy || !form.reportValidity()) return;
      model.draft = { ...model.draft, ...Object.fromEntries(new FormData(form)) };
      model.logoFile = form.querySelector("[data-league-logo]")?.files[0] || model.logoFile;
      const body = { ...model.draft, action: model.form === "league" ? "CREATE_LEAGUE" : "CREATE_PROGRAM", requestId: model.requestId };
      const id = stamp(), run = ++epoch;
      pending = null;
      model.loading = false;
      model.busy = true;
      model.error = "";
      changed();
      void window.readLeagueLogo(form.querySelector("[data-league-logo]")?.files[0] || model.logoFile).then((logo) => request("/api/game-time/player/organizers", { method: "POST", body: JSON.stringify({ ...body, logo }) })).then(async (value) => {
        if (id !== stamp() || run !== epoch) return;
        model.notice = body.action === "CREATE_LEAGUE" ? "League created." : (value.kind === "SEASON" ? "Season" : "Series") + " created. Add your events below.";
        model.form = null;
        model.draft = {};
        model.requestId = null;
        await load(true);
      }).catch((error) => {
        if (id === stamp() && run === epoch) model.error = error.message || "Could not save. Retry this request.";
      }).finally(() => {
        if (id === stamp() && run === epoch) {
          model.busy = false;
          changed();
        }
      });
    });
    return { snapshot, context, load, leaguesView, fieldView, reset: () => {
      actor = stamp();
      reset();
    } };
  }

  // src/learning-center.js
  var WALKTHROUGHS = {
    player: {
      title: "Players & match operators",
      description: "Find your games, set up free practice and join an event crew.",
      steps: [
        { route: "command-home", title: "Start with your dashboard", target: "[data-desk-view]", body: "Your schedule, saved events and accepted GameTime matches come together here. Open an event to continue its setup, or use Resume to return to a paused match." },
        { route: "match-control", title: "Open an event", target: ".fm-panel", body: "Choose a venue or league event to open its controller." },
        { route: "all-events", title: "Find the event schedule", target: ".fm-workspace", body: "Events lists your scheduled tournaments and venue activities." },
        { route: "learning-center", title: "Practice the controller", target: '[data-learning-action="training"]', body: "Try the test scrimmage to practice the clocks and point decisions." }
      ]
    },
    venue: {
      title: "Venue owners",
      description: "Request PBN verification, manage your venue and keep players informed.",
      steps: [
        { route: "field-hub", title: "Your venue starts here", target: ".fm-onboarding, .fm-field-picker, .fm-panel", body: "Venues is your field\u2019s home. Find an existing location or request a new one. Running an event at a location does not give an account ownership of that venue." },
        { route: "field-hub", title: "Request PBN verification", target: '[data-fm-action="claim"], .fm-claim-status, .fm-onboarding', body: "Choose Request venue verification and provide the venue and business contact details. PBN reviews ownership before management is enabled. A pending request does not allow venue updates or ranked events under that venue." },
        { route: "field-hub", title: "Keep the community up to date", target: ".fm-field-content, .fm-panel, .fm-onboarding", body: "After approval, select your venue to create an update or community event. Save a draft, review the preview, then publish when it is ready. Published posts appear in GameTime; you can edit or unpublish your own posts." },
        { route: "field-hub", title: "Build events under your venue", target: ".fm-program-actions, .fm-onboarding", body: "Verified venue owners can create one-off events, saved series and saved seasons. Add each tournament to the correct organizer and competition. Ranked tournaments may have entry fees; practice tournaments always stay free." },
        { route: "match-control", title: "Take the event onto the field", target: ".fm-panel", body: "Finish the tournament\u2019s teams, rules and schedule, then open the ready match in Match Control. Venue management and match operation stay in their own areas. Try the test scrimmage to learn the controls first." }
      ]
    },
    league: {
      title: "League owners",
      description: "Create your league identity, group competitions and publish tournaments.",
      steps: [
        { route: "event-library", title: "Create your league once", target: '[data-org-action="league"]', body: "Choose Create league and enter its name and contact details. The app saves a permanent league ID. Use that saved league for future events instead of recreating the league each time." },
        { route: "event-library", title: "Keep a season or series together", target: ".fm-program-actions, .fm-leagues", body: "Under your league, choose Create series or Create season to save a competition. Use Add event on that saved competition so its tournaments share the correct ID. You can also create a one-off event." },
        { route: "event-library", title: "Set the tournament rules", target: '[data-org-action="event"], .fm-leagues', body: "Choose the saved league and event structure, then select Ranked or Practice. Add the venue, date, format, divisions, team size, roster limit and registration deadlines. Practice events cannot collect entry fees or payments." },
        { route: "event-library", title: "Publish when registration is ready", target: ".desk-events", body: "A saved draft remains private until you publish its listing. Players can then find the tournament in GameTime and register. Manage your own listing here to publish, unlist, delete or restore it." },
        { route: "match-control", title: "Move from registration to game day", target: ".fm-panel", body: "Review registered teams and verified payments, add teams to the draw and generate the schedule. Open each ready match in Match Control. Share staff invites with your crew yourself; the creator\u2019s event code stays private to the creator." }
      ]
    }
  };
  var progressKey = (id) => "pbn_field_manager_learning_v1:" + encodeURIComponent(id);
  function createLearningCenter({ root, memberId, navigate, changed, startTraining, storage }) {
    let owner, data, tour = null, focusStep = false;
    function sync() {
      const id = memberId();
      if (id !== owner || !data) {
        owner = id;
        tour = null;
        try {
          data = JSON.parse((storage || root.ownerDocument.defaultView.localStorage).getItem(progressKey(id))) || {};
        } catch {
          data = {};
        }
        if (!data || typeof data !== "object" || Array.isArray(data)) data = {};
        data.completed = Array.isArray(data.completed) ? data.completed.filter((id2) => WALKTHROUGHS[id2]) : [];
        data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
      }
      return data;
    }
    function persist() {
      if (owner) {
        try {
          (storage || root.ownerDocument.defaultView.localStorage).setItem(progressKey(owner), JSON.stringify(data));
        } catch {
        }
      }
    }
    function remember() {
      data.progress[tour.id] = tour.step;
      persist();
    }
    function openStep() {
      focusStep = true;
      navigate(WALKTHROUGHS[tour.id].steps[tour.step].route);
    }
    const button = (action, label, extra = "") => `<button type="button" class="secondary" data-learning-action="${action}" ${extra}>${label}</button>`;
    function welcome() {
      const saved = sync();
      if (saved.dismissed) return "";
      return `<section class="learning-welcome" aria-labelledby="learning-welcome-title"><div><span class="learning-kicker">GET STARTED AT YOUR PACE</span><h2 id="learning-welcome-title">Make Field Manager your own.</h2><p>Pick a walkthrough for your role, or learn the controller with a ready-to-play test scrimmage.</p></div><div class="learning-actions">${button("hub", "Choose a walkthrough")}${button("training", "Try test scrimmage")}${button("dismiss", "Not now")}</div></section>`;
    }
    function entry(kind) {
      sync();
      return `<div class="learning-entry"><span>Need a hand?</span>${button("start", "Show me around", `data-learning-guide="${kind}"`)}${kind === "player" ? button("training", "Try test scrimmage") : ""}</div>`;
    }
    function hub() {
      const saved = sync();
      return `<header class="desk-page-heading"><div><p class="learning-kicker">LEARN GAMETIME FIELD MANAGER</p><h1>Help & walkthroughs</h1><p>Choose the parts you need. Every guide is optional and can be replayed.</p></div></header><section class="learning-guides" aria-label="Role walkthroughs">${Object.entries(WALKTHROUGHS).map(([id, guide]) => {
        const done = saved.completed.includes(id), started = Number.isInteger(saved.progress[id]);
        return `<article class="fm-panel learning-guide"><span class="fm-status">${done ? "Completed" : started ? "In progress" : guide.steps.length + " short steps"}</span><h2>${guide.title}</h2><p>${guide.description}</p>${button("start", done ? "Replay walkthrough" : started ? "Continue walkthrough" : "Start walkthrough", `data-learning-guide="${id}"`)}</article>`;
      }).join("")}</section><section class="learning-demo-card"><span class="learning-kicker">HANDS-ON CONTROLLER PRACTICE</span><h2>Your first point starts here.</h2><p>Blue Squad vs Red Squad. Three-minute game clock, three-second practice breaks and a race to three. Follow the guide or explore the controls yourself.</p><p>Training scores stay in this practice session. Your saved matches are kept.</p>${button("training", saved.trainingCompleted ? "Replay test scrimmage" : "Open test scrimmage")}</section>`;
    }
    function tourView(route) {
      sync();
      if (!tour) return "";
      const guide = WALKTHROUGHS[tour.id], step = guide.steps[tour.step];
      if (route !== step.route) return "";
      return `<aside class="learning-tour" aria-label="${htmlText(guide.title)} walkthrough"><div class="learning-tour-heading"><span>${htmlText(guide.title)} \xB7 ${tour.step + 1} of ${guide.steps.length}</span>${button("close", "Skip walkthrough")}</div><progress value="${tour.step + 1}" max="${guide.steps.length}" aria-label="Walkthrough progress"></progress><h2 tabindex="-1" data-learning-title>${htmlText(step.title)}</h2><p>${htmlText(step.body)}</p><div class="learning-actions">${tour.step ? button("back", "Back") : ""}${button(tour.step + 1 === guide.steps.length ? "finish" : "next", tour.step + 1 === guide.steps.length ? "Finish walkthrough" : "Next")}${tour.step + 1 === guide.steps.length ? button("training", "Try test scrimmage") : ""}</div></aside>`;
    }
    function afterRender(route) {
      if (!tour) return;
      const step = WALKTHROUGHS[tour.id].steps[tour.step];
      if (step.route !== route) return;
      const target = root.querySelector(step.target) || root.querySelector("[data-desk-view], .desk-page-heading, .fm-leagues");
      target?.classList.add("learning-target");
      if (focusStep) {
        root.querySelector("[data-learning-title]")?.focus({ preventScroll: true });
        focusStep = false;
      }
    }
    function handleClick(event) {
      const control = event.target.closest("[data-learning-action]");
      if (!control || control.disabled) return false;
      sync();
      event.preventDefault();
      const action = control.dataset.learningAction;
      if (action === "hub") {
        tour = null;
        navigate("learning-center");
      } else if (action === "dismiss") {
        data.dismissed = true;
        persist();
        changed();
      } else if (action === "training") {
        tour = null;
        data.dismissed = true;
        persist();
        startTraining();
      } else if (action === "start" && WALKTHROUGHS[control.dataset.learningGuide]) {
        const id = control.dataset.learningGuide, saved = data.completed.includes(id) ? 0 : data.progress[id];
        tour = { id, step: Number.isInteger(saved) && saved >= 0 && saved < WALKTHROUGHS[id].steps.length ? saved : 0 };
        data.dismissed = true;
        remember();
        openStep();
      } else if (tour && action === "next") {
        tour.step = Math.min(tour.step + 1, WALKTHROUGHS[tour.id].steps.length - 1);
        remember();
        openStep();
      } else if (tour && action === "back") {
        tour.step = Math.max(0, tour.step - 1);
        remember();
        openStep();
      } else if (tour && action === "finish") {
        data.completed = [.../* @__PURE__ */ new Set([...data.completed, tour.id])];
        delete data.progress[tour.id];
        persist();
        tour = null;
        navigate("learning-center");
      } else if (action === "close") {
        tour = null;
        changed();
      }
      return true;
    }
    return { welcome, hub, entry, tourView, afterRender, handleClick, reset() {
      owner = void 0;
      data = void 0;
      tour = null;
    }, close() {
      tour = null;
    }, trainingComplete() {
      sync();
      data.trainingCompleted = true;
      persist();
    } };
  }

  // src/controller-training.js
  var format = (ms) => {
    const seconds = Math.ceil(Math.max(0, ms) / 1e3);
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  };
  var lessons = [
    ["start", "Start your practice break", "Tap Start. This test uses a three-second break so you can learn quickly. The game clock begins automatically when the break reaches zero.", '[data-action="start-break"]'],
    ["countdown", "The break starts the point", "Watch the break count down, or tap Start test point now. In a real match, use the break duration agreed for that event.", "#breakClock"],
    ["pause", "Pause the game", "Tap Pause to stop the game clock. Pausing does not award a point.", '[data-action="pause"]'],
    ["resume", "Resume play", "Tap Resume. The game clock continues from the time you paused it.", '[data-action="pause"]'],
    ["base", "A team reaches the base", "Tap Base to stop the clock and open the point decision. Base alone does not change either score.", '[data-action="base"]'],
    ["approve", "Choose the decision", "Tap Approve for a successful point. Next you will choose which team receives it.", '[data-action="point-type"][data-kind="approve"]'],
    ["award", "Award the correct team", "Tap + beside the team that earned the point. This is a preview until you commit the decision.", '[data-action="score-plus"]'],
    ["commit", "Commit the point", "Tap Confirm point to save the decision and start the next break. The point stays with the team when the teams change ends.", '[data-action="start-break"]'],
    ["sides", "Teams change ends", "Notice that the team names swapped pits and the point followed its team. Check the team name before changing a score.", ".arena-scoreboard"],
    ["base-none", "Try a point with no score", "When the next point is live, tap Base again. You can skip this short test countdown with Start test point now.", '[data-action="base"]'],
    ["none", "Record No points", "Tap No points. This keeps both scores the same and the teams stay in their current pits.", '[data-action="point-type"][data-kind="none"]'],
    ["commit-none", "Save the no-point decision", "Tap Confirm point to record No points and continue. No team receives a point and the teams do not change ends.", '[data-action="start-break"]'],
    ["undo", "Undo a mistaken action", "Tap Undo last action. This returns to the pending decision so you can correct it.", '[data-action="undo"]'],
    ["reverse", "Try a reversed decision", "Tap Reverse to change this pending decision. Use the score controls to apply the correction before committing it.", '[data-action="point-type"][data-kind="reverse"]'],
    ["adjust", "Preview a correction", "Tap + for either team to try a correction. In a real match, set the correct team scores before committing.", '[data-action="score-plus"]'],
    ["commit-reverse", "Save the correction", "Tap Confirm point to commit the reversed decision. Undo is available if a decision needs correcting.", '[data-action="start-break"]'],
    ["done", "You are ready to practice", "You have used the clocks, Base, all three point decisions, team scoring and Undo. Keep practicing, replay the guide or return to your saved workspace.", null]
  ];
  function presetTestScrimmage() {
    const id = "pbn-training-scrimmage", matchId = id + "-match";
    const match = { id: matchId, eventId: id, gameNumber: 1, leftTeamId: "training-blue", rightTeamId: "training-red", leftTeam: "Blue Squad", rightTeam: "Red Squad", leftPhysicalTeamId: "training-blue", rightPhysicalTeamId: "training-red", leftPhysicalTeam: "Blue Squad", rightPhysicalTeam: "Red Squad", leftScore: 0, rightScore: 0, gameMs: 18e4 };
    return { id, name: "Test scrimmage", source: "TRAINING", controller: { eventId: id, phase: "READY", gameMs: 18e4, breakMs: 3e3, breakDefaultMs: 3e3, activeAnchor: null, activeMatch: match, inactiveMatch: null, pointDraft: null, pointHistory: [], undoStack: [], pendingBaseSide: null } };
  }
  function createControllerTraining({ root, display, onExit, onComplete, clock = () => Date.now(), requestFrame = (cb) => requestAnimationFrame(cb), cancelFrame = (id) => cancelAnimationFrame(id), announce = () => {
  }, stopAudio = () => {
  } }) {
    let model = null, step = 0, guided = true, active = false, frame = null, error = "", notified = false, lastLesson = null;
    const current = () => lessons[step][0];
    const remaining = (anchor2) => Math.max(0, anchor2.startingMs - (clock() - anchor2.startedAt));
    function checkpoint() {
      const { undoStack, ...controller } = model.controller;
      model.controller.undoStack.push(structuredClone(controller));
      if (model.controller.undoStack.length > 20) model.controller.undoStack.shift();
    }
    function anchor(kind, ms) {
      model.controller.activeAnchor = { kind, startingMs: ms, startedAt: clock() };
    }
    function advance(key) {
      if (guided && current() === key) {
        step++;
        if (current() === "done" && !notified) {
          notified = true;
          onComplete?.();
        }
      }
    }
    function startPoint() {
      const c = model.controller;
      c.breakMs = 0;
      c.phase = "POINT_LIVE";
      anchor("game", c.gameMs);
      advance("countdown");
      announce("Game started");
      render();
    }
    function update() {
      if (!active || !model) return;
      const c = model.controller;
      if (c.activeAnchor?.kind === "break") {
        c.breakMs = remaining(c.activeAnchor);
        if (!c.breakMs) {
          startPoint();
          return;
        }
        const el = root.querySelector(".training-session #breakClock");
        if (el) {
          el.textContent = format(c.breakMs);
          el.classList.toggle("warning", isFinalBreakCountdown(c.breakMs));
        }
      } else if (c.activeAnchor?.kind === "game") {
        c.gameMs = remaining(c.activeAnchor);
        c.activeMatch.gameMs = c.gameMs;
        const el = root.querySelector(".training-session #gameClock");
        if (el) el.textContent = format(c.gameMs);
        if (!c.gameMs) {
          checkpoint();
          model.controller = beginPointDraft(c, 0);
          announce("Game stopped");
          render();
        }
      }
    }
    function animate() {
      if (!active) return;
      update();
      frame = requestFrame(animate);
    }
    function render() {
      if (!active) return;
      const c = model.controller, match = c.activeMatch, pending = c.phase === "POINT_STOPPED_WAITING_DECISION";
      const editable = ["READY", "GAME_PAUSED", "BREAK_PAUSED", "MATCH_COMPLETE"].includes(c.phase) || pending && ["approve", "reverse"].includes(c.pointDraft?.kind);
      const score = (side) => previewPointScore(c, side), edited = Object.values(c.pointDraft?.deltas || {}).some((value) => value !== 0);
      const lesson = lessons[step];
      const view = {
        active: { label: "Blue Squad vs Red Squad \xB7 race to 3", leftName: match.leftPhysicalTeam, rightName: match.rightPhysicalTeam, leftScore: match.leftPhysicalTeamId === match.leftTeamId ? match.leftScore : match.rightScore, rightScore: match.rightPhysicalTeamId === match.leftTeamId ? match.leftScore : match.rightScore, leftPreview: score("left"), rightPreview: score("right"), raceTo: 3, pitLeft: "Pit 1", pitRight: "Pit 2", gameClock: format(c.gameMs), breakClock: format(c.breakMs), status: { READY: "Ready to practice", POINT_LIVE: "Game playing", GAME_PAUSED: "Game paused", BREAK_RUNNING: "Break running", BREAK_PAUSED: "Break paused", POINT_STOPPED_WAITING_DECISION: "Choose a point decision", MATCH_COMPLETE: "Practice match complete" }[c.phase] },
        phase: c.phase,
        selectedType: c.pointDraft?.kind,
        baseEnabled: ["POINT_LIVE", "GAME_PAUSED"].includes(c.phase),
        pauseEnabled: ["POINT_LIVE", "GAME_PAUSED", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase),
        paused: c.phase.endsWith("PAUSED"),
        scoreEnabled: editable,
        scoreMinusLeftEnabled: editable && score("left") > 0,
        scoreMinusRightEnabled: editable && score("right") > 0,
        typeEnabled: pending,
        startBreakEnabled: c.phase === "READY" || pending && (c.pointDraft?.kind === "none" || edited),
        undoEnabled: c.undoStack.length > 0,
        breakEditable: false,
        breakWarning: isFinalBreakCountdown(c.breakMs),
        hasEventTools: false,
        completionMarkup: c.phase === "MATCH_COMPLETE" ? "<h3>Practice match complete</h3><p>Restart this test scrimmage to try again.</p>" : ""
      };
      display(`<div class="training-session"><header class="training-banner"><div><strong>TEST SCRIMMAGE</strong><span>Training only \xB7 sample teams</span></div><button type="button" data-training-action="exit">Exit training</button></header><section class="training-lesson" aria-label="Controller practice guide"><div><span>${guided ? "STEP " + (step + 1) + " OF " + lessons.length : "FREE PRACTICE"}</span><button type="button" data-training-action="${guided ? "free" : "guide"}">${guided ? "Skip guide" : "Restart guide"}</button></div><h2 tabindex="-1">${htmlText(guided ? lesson[1] : "Explore the controller")}</h2><p aria-live="polite">${htmlText(error || (guided ? lesson[2] : "Use the clocks and scoring buttons. These sample scores do not publish to GameTime. Exit whenever you are ready."))}</p><div class="training-extra-actions">${c.phase === "BREAK_RUNNING" ? '<button type="button" data-training-action="skip-countdown">Start test point now</button>' : ""}${guided && current() === "sides" ? '<button type="button" data-training-action="continue">Next lesson</button>' : ""}${guided && current() === "done" ? '<button type="button" data-training-action="free">Keep practicing</button><button type="button" data-training-action="exit">Finish training</button>' : ""}<button type="button" data-training-action="restart">Restart test</button></div></section>${renderControllerView(view)}</div>`);
      if (guided && lesson[3]) {
        const target = root.querySelector(".training-session " + lesson[3]);
        target?.classList.add("training-target");
        if (lastLesson !== current()) target?.scrollIntoView?.({ block: "center", behavior: "auto" });
      }
      lastLesson = guided ? current() : null;
    }
    function commit() {
      const c = model.controller, result = commitPointDraft(c);
      checkpoint();
      result.controller.undoStack = c.undoStack;
      model.controller = result.controller;
      const next = model.controller, match = next.activeMatch;
      if (["approve", "reverse"].includes(result.decision.kind)) {
        [match.leftPhysicalTeamId, match.rightPhysicalTeamId] = [match.rightPhysicalTeamId, match.leftPhysicalTeamId];
        [match.leftPhysicalTeam, match.rightPhysicalTeam] = [match.rightPhysicalTeam, match.leftPhysicalTeam];
      }
      match.gameMs = next.gameMs;
      match.complete = Math.max(match.leftScore, match.rightScore) >= 3 && match.leftScore !== match.rightScore || next.gameMs <= 0;
      next.pointDraft = null;
      next.pointConfirmation = null;
      next.phase = match.complete ? "MATCH_COMPLETE" : "BREAK_RUNNING";
      next.breakMs = 3e3;
      next.activeAnchor = null;
      if (!match.complete) anchor("break", 3e3);
      if (result.decision.kind === "approve") advance("commit");
      else if (result.decision.kind === "none") advance("commit-none");
      else advance("commit-reverse");
      announce(result.voice);
    }
    function action(name, button) {
      error = "";
      update();
      const c = model.controller;
      if (name === "start-break") {
        if (c.phase === "READY") {
          checkpoint();
          c.phase = "BREAK_RUNNING";
          anchor("break", c.breakMs);
          advance("start");
        } else if (c.phase === "POINT_STOPPED_WAITING_DECISION") commit();
      } else if (name === "pause") {
        if (!["POINT_LIVE", "GAME_PAUSED", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase)) return;
        checkpoint();
        const game = c.phase.startsWith("GAME") || c.phase === "POINT_LIVE", paused = c.phase.endsWith("PAUSED");
        const key = game ? "gameMs" : "breakMs";
        c[key] = c.activeAnchor ? remaining(c.activeAnchor) : c[key];
        c.activeAnchor = null;
        c.phase = game ? paused ? "POINT_LIVE" : "GAME_PAUSED" : paused ? "BREAK_RUNNING" : "BREAK_PAUSED";
        if (paused) anchor(game ? "game" : "break", c[key]);
        if (game) {
          advance(paused ? "resume" : "pause");
          announce(paused ? "Game started" : "Game stopped");
        }
      } else if (name === "base") {
        checkpoint();
        const next = beginPointDraft(c, c.gameMs);
        next.undoStack = c.undoStack;
        model.controller = next;
        advance(current() === "base-none" ? "base-none" : "base");
        announce("Base");
      } else if (name === "point-type") {
        checkpoint();
        const next = selectPointType(c, button.dataset.kind);
        next.undoStack = c.undoStack;
        model.controller = next;
        advance(button.dataset.kind === "approve" ? "approve" : button.dataset.kind === "none" ? "none" : "reverse");
      } else if (name === "score-plus" || name === "score-minus") {
        const delta = name === "score-plus" ? 1 : -1, side = button.dataset.side;
        if (c.phase === "POINT_STOPPED_WAITING_DECISION") {
          const next = adjustPointScore(c, side, delta);
          checkpoint();
          next.undoStack = c.undoStack;
          model.controller = next;
          if (delta > 0) advance(current() === "adjust" ? "adjust" : "award");
        } else if (["READY", "GAME_PAUSED", "BREAK_PAUSED", "MATCH_COMPLETE"].includes(c.phase)) {
          checkpoint();
          const team = side === "left" ? c.activeMatch.leftPhysicalTeamId : c.activeMatch.rightPhysicalTeamId, key = team === c.activeMatch.leftTeamId ? "leftScore" : "rightScore";
          c.activeMatch[key] = Math.max(0, Math.min(1e3, c.activeMatch[key] + delta));
        }
      } else if (name === "undo") {
        const previous = c.undoStack.pop();
        if (previous) {
          model.controller = { ...previous, undoStack: c.undoStack };
          const next = model.controller;
          if (next.activeAnchor) anchor(next.activeAnchor.kind, next.activeAnchor.kind === "game" ? next.gameMs : next.breakMs);
          advance("undo");
        }
      }
      render();
    }
    function start() {
      stopAudio();
      if (frame !== null) cancelFrame(frame);
      model = presetTestScrimmage();
      step = 0;
      guided = true;
      active = true;
      error = "";
      notified = false;
      lastLesson = null;
      render();
      frame = requestFrame(animate);
    }
    function stop() {
      if (!active && frame === null) return;
      active = false;
      if (frame !== null) cancelFrame(frame);
      frame = null;
      stopAudio();
      model = null;
    }
    root.addEventListener("click", (event) => {
      if (!active || !event.target.closest(".training-session")) return;
      const button = event.target.closest("button");
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (button.disabled) return;
      const name = button.dataset.trainingAction;
      if (name === "exit" || button.dataset.route) {
        stop();
        onExit();
      } else if (name === "restart" || name === "guide") start();
      else if (name === "free") {
        guided = false;
        render();
      } else if (name === "continue") {
        advance("sides");
        render();
      } else if (name === "skip-countdown" && model.controller.phase === "BREAK_RUNNING") startPoint();
      else if (button.dataset.action) {
        try {
          action(button.dataset.action, button);
        } catch (cause) {
          error = cause.message;
          render();
        }
      }
    }, true);
    return { start, stop, render, get active() {
      return active;
    }, snapshot: () => model ? structuredClone(model) : null };
  }

  // src/tournament-schedule.js
  function tournamentPairings(teams, eventId, draw = "ROUND_ROBIN") {
    if (!Array.isArray(teams) || teams.length < 2 || teams.length > 64 || teams.some((t) => typeof t !== "string" || !t.trim() || t.length > 80) || new Set(teams.map((t) => t.trim().toLowerCase())).size !== teams.length) throw Error("Enter 2\u201364 different team names.");
    const pairs = [];
    for (let a = 0; a < teams.length; a++) for (let b = a + 1; b < teams.length; b++) {
      if (draw === "OPENING_ROUND" && (a % 2 || b !== a + 1)) continue;
      pairs.push({ id: `${eventId}-match-${pairs.length + 1}`, eventId, left: teams[a], right: teams[b] });
    }
    if (!["ROUND_ROBIN", "OPENING_ROUND"].includes(draw)) throw Error("Choose a supported draw.");
    if (draw === "OPENING_ROUND" && teams.length % 2) throw Error("Opening pairs need an even team count. Use round robin for an odd team count.");
    if (pairs.length > 500) throw Error("This draw exceeds 500 matches. Split the teams into smaller divisions.");
    return pairs;
  }
  function scheduleTournament({ pairs, fields, startDate, days = 1, start = "09:00", slotMinutes = 20, restSlots = 1, breakAt = "", breakMinutes = 30 }) {
    if (!Array.isArray(pairs) || !pairs.length || pairs.length > 500 || pairs.some((p) => !p.id || !p.left || !p.right || p.left === p.right) || new Set(pairs.map((p) => p.id)).size !== pairs.length) throw Error("Add valid match pairings first.");
    if (!Array.isArray(fields) || fields.length < 1 || fields.length > 32 || fields.some((f2) => !f2.id || !f2.name) || new Set(fields.map((f2) => f2.id)).size !== fields.length) throw Error("Choose 1\u201332 different playing fields.");
    if (!Number.isInteger(days) || days < 1 || days > 31 || !Number.isInteger(slotMinutes) || slotMinutes < 1 || slotMinutes > 180 || !Number.isInteger(restSlots) || restSlots < 0 || restSlots > 10) throw Error("Choose valid match timing and rest settings.");
    const clock = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : NaN;
    const first = clock(start), pause = breakAt ? clock(breakAt) : null, date = Date.parse(startDate + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== startDate || !Number.isFinite(first) || pause !== null && (!Number.isFinite(pause) || !Number.isInteger(breakMinutes) || breakMinutes < 1 || breakMinutes > 180)) throw Error("Choose a valid event date, start time and break.");
    const pending = pairs.map((p) => ({ ...p })), result = [], lastEnd = /* @__PURE__ */ new Map();
    for (let day = 0; day < days && pending.length; day++) {
      for (let minute = first; minute + slotMinutes <= 1440 && pending.length; minute += slotMinutes) {
        if (pause !== null && minute < pause + breakMinutes && minute + slotMinutes > pause) continue;
        const absolute = day * 1440 + minute;
        for (const field of fields) {
          const index = pending.findIndex((p) => [p.left, p.right].every((team) => !lastEnd.has(team) || absolute >= lastEnd.get(team) + restSlots * slotMinutes));
          if (index < 0) break;
          const [match] = pending.splice(index, 1);
          for (const team of [match.left, match.right]) lastEnd.set(team, absolute + slotMinutes);
          result.push({ ...match, fieldId: field.id, field: field.name, date: new Date(date + day * 864e5).toISOString().slice(0, 10), time: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`, status: result.length ? "Scheduled" : "On deck" });
        }
      }
    }
    if (pending.length) throw Error(`${pending.length} matches do not fit. Add event days or fields, reduce rest, or shorten the match slots.`);
    return result;
  }

  // src/event-progress.js
  function completedMatches(controller) {
    const records = { ...controller.completedMatches || {} };
    for (const match of [controller.activeMatch, controller.inactiveMatch]) {
      if (!match) continue;
      if (match.complete) records[match.id] = { ...match };
      else delete records[match.id];
    }
    return records;
  }
  function nextEventMatch(schedule, controller) {
    const complete = completedMatches(controller);
    return schedule.find((match) => !complete[match.id]) || null;
  }
  function eventStandings(teams, controller) {
    const rows = new Map(teams.map((team) => [team, { team, w: 0, l: 0, d: 0, diff: 0 }]));
    for (const match of Object.values(completedMatches(controller))) {
      for (const [name, own, other] of [[match.leftTeam, match.leftScore, match.rightScore], [match.rightTeam, match.rightScore, match.leftScore]]) {
        const row = rows.get(name);
        if (!row) continue;
        row.diff += own - other;
        if (own > other) row.w++;
        else if (own < other) row.l++;
        else row.d++;
      }
    }
    return [...rows.values()].sort((a, b) => b.w - a.w || b.diff - a.diff || a.team.localeCompare(b.team));
  }

  // src/app.js
  (() => {
    "use strict";
    const playerController = Capacitor.getPlatform() !== "ios" && (location.pathname.startsWith("/game-time/player-controller-assets/") || new URLSearchParams(location.search).get("product") === "player");
    const embeddedController = playerController && window.parent !== window;
    window.pbnControllerProduct = playerController ? "GAMETIME" : "FIELD_MANAGER";
    document.body.classList.toggle("player-controller", playerController);
    let parentOrigin = location.origin, embeddedSession = null, connectSession;
    const sessionReady = embeddedController ? new Promise((resolve) => {
      connectSession = resolve;
    }) : Promise.resolve();
    if (embeddedController) {
      window.addEventListener("message", (event) => {
        const allowed = event.origin === location.origin || ["capacitor://localhost", "http://localhost", "https://localhost"].includes(event.origin);
        if (event.source !== window.parent || !allowed || event.data?.type !== "pbn:controller-session") return;
        const session = event.data.session;
        if (!session?.user?.id || typeof session.token !== "string") return;
        parentOrigin = event.origin;
        embeddedSession = { ...session, cookie: !session.token };
        connectSession();
      });
      const notifyParent = () => window.parent.postMessage({ type: "pbn:controller-ready" }, "*");
      notifyParent();
      window.addEventListener("pageshow", notifyParent);
    }
    function navigateToGameTime(path) {
      if (embeddedController) window.parent.postMessage({ type: "pbn:controller-navigate", path }, parentOrigin);
      else window.location.assign("https://www.pbnetwork.tv/game-time/app" + path);
    }
    function eventControllerProduct(event) {
      if (event?.controllerProduct) return event.controllerProduct;
      if (/scrimmage|challenge|practice/i.test(event?.eventType || "")) return "GAMETIME";
      const profile = event?.registrationProfile;
      return profile?.competitionType === "PRACTICE" && (!profile.organizerType || profile.organizerType === "PERSONAL") && !profile.leagueId && !profile.leagueName ? "GAMETIME" : "FIELD_MANAGER";
    }
    const controllerMatchesProduct = (event) => eventControllerProduct(event) === window.pbnControllerProduct;
    let managerLeagueFilter = "", managerMatchFilter = "all";
    let newEventRegistrationDraft = null;
    const STORAGE_KEY = playerController ? "pbn_game_time_player_controller_v1" : "pbn_game_time_controller_v3";
    const EVENT_LOG_KEY = "pbn_game_time_action_log_v1";
    const VENUE_DIRECTORY_KEY = "pbn_controller_venue_directory_v1";
    const AUTH_SESSION_KEY = "pbn_member_session_v1";
    const DEFAULT_API_ORIGIN = "https://www.pbnetwork.tv";
    const OTHER_VENUE = "__other_venue__";
    const SCORING_PRESETS = [
      ["Race-to", "Race-to"],
      ["Uncapped", "Uncapped points"],
      ["Round robin", "Round robin"],
      ["ICPL", "ICPL"]
    ];
    const BREAK_OPTIONS = [["", "No required break"], ["Lunch", "Lunch break"], ["Field maintenance", "Field maintenance"], ["Scheduled break", "Scheduled break"]];
    const $ = (selector) => document.querySelector(selector);
    const app = $("#app");
    let startupLoading = true, restoringSession = null, startupProgress = 0.08, startupMessage = "Restoring your sign-in\u2026";
    let staffInviteOpening = null, launchLinkReady = Promise.resolve();
    function controllerLoading(message = startupMessage, progress = startupProgress) {
      startupMessage = message;
      startupProgress = progress;
      if (playerController) message = message.replaceAll("Field Manager", "Match Controller");
      showAccessLoading(app, { product: playerController ? "game-time" : "controller", message, progress });
    }
    let ndaApproved = false, ndaGatePromise = null, ndaDestroy = null;
    async function ensureControllerNda() {
      if (ndaGatePromise) return ndaGatePromise;
      const generation = accountGeneration;
      loginMusic?.pause();
      ndaApproved = false;
      staffAuthReady = false;
      if (modal.open) modal.close();
      ndaGatePromise = (async () => {
        const session = await readSecureSession();
        return new Promise((resolve) => {
          ndaDestroy = mountNdaGate(app, {
            product: playerController ? "game-time" : "controller",
            onStateChange: (status) => {
              if (status.error && generation === accountGeneration) {
                loginNotice = status.error;
                ndaDestroy?.();
                ndaDestroy = null;
                ndaGatePromise = null;
                void signOut(true);
                resolve(false);
              }
            },
            request: (path, options3) => authRequest(path, options3, session?.token),
            onAccepted: () => {
              ndaDestroy?.();
              ndaDestroy = null;
              ndaGatePromise = null;
              if (generation !== accountGeneration) {
                resolve(false);
                return;
              }
              ndaApproved = true;
              controllerLoading("Preparing Field Manager\u2026", 0.4);
              resolve(true);
            },
            onDeclined: async () => {
              ndaDestroy?.();
              ndaDestroy = null;
              ndaGatePromise = null;
              if (generation === accountGeneration) await signOut();
              resolve(false);
            }
          });
        });
      })();
      return ndaGatePromise;
    }
    window.addEventListener("pbn:nda-required", () => {
      if (state.authenticated && !ndaGatePromise) void ensureControllerNda().then((ok) => {
        if (ok) {
          staffAuthReady = true;
          render();
          void refreshRemoteEvents();
        }
      });
    });
    const modal = $("#modal");
    const modalBody = $("#modalBody");
    const now = () => (/* @__PURE__ */ new Date()).toISOString();
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const defaultState = {
      version: 3,
      authenticated: false,
      authMode: null,
      member: null,
      startRole: null,
      remoteEvents: [],
      remoteSetups: [],
      officialSetupPending: null,
      activeEventId: "event-demo",
      eventWorkspaces: {},
      pendingCreations: {},
      ownerUserId: null,
      route: "login",
      connection: { configured: false, name: "PBN Backend", baseUrl: "" },
      audio: { countdownCue: "field-reference-beep", cueLibraryVersion: 2 },
      operator: { name: "Demo Operator", role: "Event Director" },
      session: { active: false, type: null, label: null, format: null, pointLimit: null, deckStyle: null },
      league: { id: "league-demo", name: "PBN Demo League", season: "2026 Season" },
      event: { id: "event-demo", source: "demo", name: "Fall Championship", date: "Sep 19\u201320, 2026", startDate: "2026-09-19", endDate: "2026-09-20", venue: "PBN Field Complex", format: "Race-to preset", status: "Draft" },
      divisions: [{ id: "d1", name: "Open X-Ball", teams: 8, format: "Race-to-4" }, { id: "d2", name: "3v3 Novice", teams: 6, format: "Race-to-2" }],
      teams: ["RED LEGION", "DAMAGE", "AFTERMATH", "DYNASTY", "IMPACT", "HEAT", "INFAMOUS", "REBELS"],
      fields: [{ id: "f1", name: "Field 1", pitLeft: "Pit 1", pitRight: "Pit 2" }, { id: "f2", name: "Field 2", pitLeft: "Pit 3", pitRight: "Pit 4" }],
      staff: [{ name: "Brady", role: "Event Director" }, { name: "Unassigned", role: "Field Referee" }, { name: "Unassigned", role: "Broadcast Crew" }],
      schedule: [
        { id: "m1", time: "9:00 AM", field: "Field 1", left: "RED LEGION", right: "DAMAGE", status: "On deck" },
        { id: "m2", time: "9:20 AM", field: "Field 1", left: "AFTERMATH", right: "DYNASTY", status: "Scheduled" },
        { id: "m3", time: "9:40 AM", field: "Field 1", left: "IMPACT", right: "HEAT", status: "Scheduled" },
        { id: "m4", time: "10:00 AM", field: "Field 1", left: "INFAMOUS", right: "REBELS", status: "Scheduled" },
        { id: "m5", time: "10:20 AM", field: "Field 1", left: "DAMAGE", right: "AFTERMATH", status: "Scheduled" }
      ],
      standings: [
        { team: "RED LEGION", w: 2, l: 0, diff: 5 },
        { team: "DYNASTY", w: 2, l: 0, diff: 3 },
        { team: "DAMAGE", w: 1, l: 1, diff: 1 },
        { team: "IMPACT", w: 1, l: 1, diff: 0 }
      ],
      controller: {
        phase: "READY",
        gameMs: 6e5,
        breakMs: 12e4,
        breakDefaultMs: 12e4,
        activeAnchor: null,
        activeMatch: { id: "m1", leftTeamId: "m1-left", rightTeamId: "m1-right", leftTeam: "RED LEGION", rightTeam: "DAMAGE", leftScore: 0, rightScore: 0, leftPhysicalTeamId: "m1-left", rightPhysicalTeamId: "m1-right", leftPhysicalTeam: "RED LEGION", rightPhysicalTeam: "DAMAGE", gameMs: 6e5 },
        inactiveMatch: { id: "m2", leftTeamId: "m2-left", rightTeamId: "m2-right", leftTeam: "AFTERMATH", rightTeam: "DYNASTY", leftScore: 0, rightScore: 0, leftPhysicalTeamId: "m2-left", rightPhysicalTeamId: "m2-right", leftPhysicalTeam: "AFTERMATH", rightPhysicalTeam: "DYNASTY", gameMs: 6e5 },
        pendingBaseSide: null,
        pointDraft: null,
        pointHistory: [],
        undoStack: [],
        lastAnnouncement: null
      },
      scheduleDraft: { step: 1, days: 2, fields: 2, start: "09:00", matchMinutes: 20, breaks: "Lunch at 12:00", restSlots: 1, generated: false, published: false, version: 1 },
      activity: [],
      sync: { pending: 0, localVersion: 0, lastSync: null, error: null, conflict: false }
    };
    function normalizeControllerState(controller) {
      let next = { ...clone(defaultState.controller), ...controller };
      next.undoStack = Array.isArray(next.undoStack) ? next.undoStack : [];
      next.pointHistory = Array.isArray(next.pointHistory) ? next.pointHistory : [];
      if (next.activeMatch) next.activeMatch.gameNumber ||= next.inactiveMatch?.gameNumber === 1 ? 2 : 1;
      if (next.inactiveMatch) next.inactiveMatch.gameNumber ||= next.activeMatch?.gameNumber === 1 ? 2 : 1;
      try {
        next = normalizePointDraft(next);
        delete next.pointDraftError;
      } catch (error) {
        next.pointDraftError = error.message;
      }
      return next;
    }
    function loadState(key = STORAGE_KEY) {
      try {
        let saved = JSON.parse(localStorage.getItem(key));
        if (!saved && playerController && key.startsWith(STORAGE_KEY + ":")) {
          const legacy = JSON.parse(localStorage.getItem(key.replace(STORAGE_KEY, "pbn_game_time_controller_v3")));
          if (legacy) {
            legacy.eventWorkspaces = Object.fromEntries(Object.entries(legacy.eventWorkspaces || {}).filter(([, workspace]) => controllerMatchesProduct(workspace.event)));
            if (!controllerMatchesProduct(legacy.event)) {
              legacy.activeEventId = null;
              legacy.controller = clone(defaultState.controller);
              legacy.session = clone(defaultState.session);
              legacy.route = "match-control";
            }
            saved = legacy;
          }
        }
        if (!saved || saved.version !== 3) return clone(defaultState);
        const migratedAudio = saved.audio?.cueLibraryVersion === 2 ? { ...clone(defaultState.audio), ...saved.audio } : clone(defaultState.audio);
        const migrated = { ...clone(defaultState), ...saved, audio: migratedAudio, controller: { ...clone(defaultState.controller), ...saved.controller || {} } };
        if (!Object.prototype.hasOwnProperty.call(saved, "activeEventId") && saved.event?.id && saved.event.id !== "event-demo") {
          migrated.activeEventId = saved.event.id;
          migrated.eventWorkspaces = {};
          migrated.divisions = [];
          migrated.teams = [];
          migrated.fields = [];
          migrated.staff = [];
          migrated.schedule = [];
          migrated.standings = [];
          migrated.controller = { ...clone(defaultState.controller), eventId: saved.event.id, activeMatch: null, inactiveMatch: null, activeAnchor: null, pointHistory: [], undoStack: [] };
          migrated.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: saved.event.id, fields: 0, generated: false, published: false };
          migrated.session = { active: false, type: null, eventId: saved.event.id, label: saved.event.name, format: saved.event.format, pointLimit: saved.event.pointLimit || null, deckStyle: saved.event.deckStyle || null };
        }
        if (migrated.session?.type === "event" && migrated.session.eventId === migrated.event?.id) {
          const configuredDeck = migrated.event.matchTerms?.deckStyle || migrated.event.deckStyle;
          migrated.session.deckStyle = controllerDeckStyle(configuredDeck, Boolean(migrated.controller.inactiveMatch));
          if (migrated.session.deckStyle === "single") migrated.controller.inactiveMatch = null;
        }
        migrated.controller = normalizeControllerState(migrated.controller);
        for (const workspace of Object.values(migrated.eventWorkspaces || {})) {
          if (workspace?.controller) workspace.controller = normalizeControllerState(workspace.controller);
        }
        return migrated;
      } catch {
        return clone(defaultState);
      }
    }
    let state = loadState();
    let frame = null;
    let clockPickerMode = "jump";
    let audioContext = null;
    let cueSequence = 0;
    let cueCompletionTimer = null;
    let lastAudioErrorAt = 0;
    const controllerAudio = createControllerAudio({
      native: Capacitor.getPlatform() === "ios" ? PBNControllerAudio : null,
      onError: () => {
        if (Date.now() - lastAudioErrorAt < 3e3) return;
        lastAudioErrorAt = Date.now();
        toast("Could not play the announcement. Try Test announcements in Settings.");
      }
    });
    let authView = "sign-in";
    let loginNotice = "";
    let loginMusic;
    function startLoginMusic() {
      if (!loginMusic) {
        loginMusic = new Audio("https://www.pbnetwork.tv/game-time/login-media/music");
        loginMusic.loop = true;
        loginMusic.volume = 0.2;
      }
      void Promise.resolve(loginMusic.play()).catch(() => {
      });
    }
    document.addEventListener("pointerdown", () => {
      if (!state.authenticated) startLoginMusic();
    }, { capture: true });
    let authBusy = false;
    let volatileSession = null;
    let accountGeneration = 0;
    let remoteEventsLoading = false, remoteEventsSequence = 0;
    let deskFilter = "all";
    let deskCalendar = { selectedDate: null, mode: "calendar" };
    let remoteEventsError = "";
    let pendingEventId = null;
    let openingEventId = null;
    let publishingEvent = false, publishingListing = false;
    let listingMutation = null;
    let staffManagement = null;
    let staffManagementBusy = false;
    let staffManagementError = "";
    let staffRoleRequest = null;
    let staffMineView = null;
    let fieldPollBusy = false;
    const fieldOperatorDevice = crypto.randomUUID();
    let fieldLinks = [];
    let fieldLinkUrls = /* @__PURE__ */ new Map();
    let conflictPreview = null;
    let pendingStaffInvite = null;
    let staffAuthReady = false;
    let staffPreview = null;
    let staffLookup = 0;
    let staffCode = "";
    let staffDay = null;
    let staffError = "";
    let staffBusy = false;
    let syncTimer = null;
    let syncBusy = false;
    let lastClockPersist = 0;
    const coinConfirmations = /* @__PURE__ */ new Map();
    const coinSyncedScores = /* @__PURE__ */ new Map();
    const scoreKey = (controller) => {
      const match = controller?.activeMatch;
      return controller?.phase === "MATCH_COMPLETE" && match ? `${match.id}/${match.leftScore}/${match.rightScore}` : null;
    };
    let coinConfirming = false;
    const remoteRevisions = /* @__PURE__ */ new Map();
    let venueDirectory = [];
    try {
      const cached = JSON.parse(localStorage.getItem(VENUE_DIRECTORY_KEY));
      if (Array.isArray(cached)) venueDirectory = cached;
    } catch {
    }
    let venueDirectoryRequest = null;
    let trainingReturnRoute = "learning-center";
    const learning = createLearningCenter({ root: app, memberId: () => state.ownerUserId, navigate: route, changed: render, startTraining: openControllerTraining });
    const controllerTraining = createControllerTraining({
      root: app,
      display: (markup) => page(markup, null, "controller-screen arena-screen training-screen"),
      onExit: () => route(trainingReturnRoute),
      onComplete: () => learning.trainingComplete(),
      announce: (message) => speak(message),
      stopAudio: stopControllerAudio
    });
    function openControllerTraining() {
      if (state.controller?.activeAnchor) return toast("Pause your current match before opening the test scrimmage.");
      if (publishingEvent || publishingListing || openingEventId) return toast("Let the current event finish saving or opening before starting training.");
      learning.close();
      trainingReturnRoute = state.route === "training-controller" ? "learning-center" : state.route;
      route("training-controller");
    }
    function renderControllerTraining() {
      if (controllerTraining.active) controllerTraining.render();
      else controllerTraining.start();
    }
    function queueControllerSync() {
      if (state.authMode !== "member" || state.event?.source !== "PBN" || state.event.coinResult || state.sync.conflict) return;
      if (!remoteRevisions.has(state.activeEventId) && Number.isInteger(state.sync.revision)) remoteRevisions.set(state.activeEventId, state.sync.revision);
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => void flushControllerSync(), 450);
    }
    async function flushControllerSync() {
      if (syncBusy) {
        queueControllerSync();
        return;
      }
      if (!state.sync.pending && !state.sync.inFlight && !coinConfirmations.has(state.activeEventId)) return;
      const eventId = state.activeEventId;
      const generation = accountGeneration;
      if (!eventId || state.event?.source !== "PBN" || state.event.coinResult || state.sync.conflict) return;
      syncBusy = true;
      const session = await readSecureSession();
      if (!hasMemberSession(session)) {
        syncBusy = false;
        return;
      }
      if (state.activeEventId !== eventId) {
        syncBusy = false;
        return;
      }
      try {
        if (!remoteRevisions.has(eventId)) {
          const restored = await restoreControllerWorkspace(eventId);
          if (!restored || state.sync.conflict) return;
        }
        captureActiveEventWorkspace();
        let batch = state.sync.inFlight;
        if (!batch) {
          const snapshot2 = clone(state.eventWorkspaces[eventId]);
          delete snapshot2.sync;
          const completedScore2 = scoreKey(snapshot2.controller);
          const confirmCoinResult = coinConfirmations.get(eventId) === true && completedScore2 !== null && coinSyncedScores.get(eventId) === completedScore2;
          batch = { mutationId: crypto.randomUUID(), revision: remoteRevisions.get(eventId), snapshot: snapshot2, confirmCoinResult, localVersion: state.sync.localVersion || 0 };
          state.sync.inFlight = batch;
          save();
        }
        const snapshot = batch.snapshot;
        const completedScore = scoreKey(snapshot.controller);
        const { localVersion, ...command } = batch;
        const result = await authRequest(`/api/game-time/player/controller/${encodeURIComponent(eventId)}`, { method: "PUT", body: JSON.stringify(command) }, session.token);
        if (generation !== accountGeneration) return;
        coinSyncedScores.set(eventId, completedScore);
        remoteRevisions.set(eventId, result.revision);
        const sync = state.activeEventId === eventId ? state.sync : state.eventWorkspaces[eventId]?.sync;
        if (sync) {
          sync.lastSync = now();
          sync.revision = result.revision;
          sync.pending = (sync.localVersion || 0) === localVersion ? 0 : 1;
          sync.error = null;
          delete sync.inFlight;
        }
        if (result.coinResult) {
          coinConfirmations.delete(eventId);
          if (state.activeEventId === eventId) state.event.coinResult = result.coinResult;
          if (state.eventWorkspaces[eventId]?.event) state.eventWorkspaces[eventId].event.coinResult = result.coinResult;
          if (sync) sync.pending = 0;
        }
        save();
      } catch (error) {
        if (generation !== accountGeneration) return;
        const sync = state.activeEventId === eventId ? state.sync : state.eventWorkspaces[eventId]?.sync;
        if (sync) {
          sync.error = error.message;
          sync.pending = 1;
          if (error.status === 409) sync.conflict = true;
        }
        save();
        if (error.status === 409 || coinConfirmations.has(eventId)) {
          coinConfirmations.delete(eventId);
          toast(error.message);
        }
        if (error.status === 0 || error.status >= 500) {
          clearTimeout(syncTimer);
          syncTimer = setTimeout(() => {
            if (!document.hidden && state.activeEventId === eventId) void flushControllerSync();
          }, 1e4);
        }
      } finally {
        syncBusy = false;
        if (generation !== accountGeneration) return;
        if (!coinConfirmations.has(eventId)) coinConfirming = false;
        else if (state.activeEventId === eventId) queueControllerSync();
        if (state.activeEventId === eventId && state.sync.pending && !state.sync.error) queueControllerSync();
        if (state.activeEventId === eventId && !modal.open && ["live-controller", "event-dashboard"].includes(state.route)) render();
      }
    }
    async function restoreControllerWorkspace(eventId, force = false) {
      const session = await readSecureSession();
      if (!hasMemberSession(session)) return false;
      const generation = accountGeneration;
      try {
        const saved = await authRequest(`/api/game-time/player/controller/${encodeURIComponent(eventId)}`, { method: "GET" }, session.token);
        if (generation !== accountGeneration) return false;
        const local2 = state.eventWorkspaces[eventId];
        if (!force && local2?.sync?.pending) {
          const expected = local2.sync.inFlight?.revision ?? local2.sync.revision;
          const repeated = saved?.mutationId && saved.mutationId === local2.sync.inFlight?.mutationId;
          if (!Number.isInteger(expected) || saved?.revision !== expected && !repeated) {
            local2.sync.conflict = true;
            local2.sync.error = "Another Controller has a newer score. Review both copies to continue.";
            if (state.activeEventId === eventId) state.sync = clone(local2.sync);
          }
          remoteRevisions.set(eventId, expected ?? saved?.revision ?? 0);
          return true;
        }
        remoteRevisions.set(eventId, saved?.revision ?? 0);
        coinSyncedScores.set(eventId, scoreKey(saved?.snapshot?.controller));
        if (saved?.snapshot) {
          const snapshot = clone(saved.snapshot);
          const localSettings = local2?.event?.controllerSettings;
          if (snapshot.event && localSettings?.updatedAt > (snapshot.event.controllerSettings?.updatedAt || "")) {
            snapshot.event.controllerSettings = localSettings;
          }
          if (local2?.scheduleDraft?.updatedAt > (snapshot.scheduleDraft?.updatedAt || "")) {
            snapshot.scheduleDraft = local2.scheduleDraft;
          }
          state.eventWorkspaces[eventId] = snapshot;
          if (saved.coinResult && snapshot.event) snapshot.event.coinResult = saved.coinResult;
          snapshot.sync = { ...clone(defaultState.sync), revision: saved.revision, lastSync: saved.savedAt || now() };
        }
        return true;
      } catch (error) {
        if (generation === accountGeneration && state.activeEventId === eventId) {
          state.sync.error = error.message;
          save();
        }
        toast(`Could not load the shared score. Your device copy is kept: ${error.message}`);
        return false;
      }
    }
    function captureActiveEventWorkspace() {
      const eventId = state.activeEventId;
      if (!eventId) return;
      state.eventWorkspaces ||= {};
      state.eventWorkspaces[eventId] = clone({
        eventId,
        savedAt: now(),
        agreementRevision: state.event?.agreementRevision,
        league: state.league,
        event: state.event,
        divisions: state.divisions,
        teams: state.teams,
        fields: state.fields,
        staff: state.staff,
        schedule: state.schedule,
        standings: state.standings,
        controller: state.controller,
        scheduleDraft: state.scheduleDraft,
        session: state.session,
        recovery: state.eventWorkspaces[eventId]?.recovery,
        sync: { ...state.sync, revision: remoteRevisions.get(eventId) ?? state.sync.revision ?? null }
      });
    }
    function save() {
      captureActiveEventWorkspace();
      try {
        const json = JSON.stringify(state);
        localStorage.setItem(STORAGE_KEY, json);
        if (state.ownerUserId) localStorage.setItem(STORAGE_KEY + ":" + state.ownerUserId, json);
      } catch {
        state.sync.storageError = "Device storage is unavailable. Keep Controller open while shared updates save.";
      }
    }
    function selectMemberWorkspace(user) {
      controllerTraining.stop();
      learning.reset();
      const previousOwner = state.ownerUserId || state.member?.id;
      if (previousOwner !== user.id) {
        if (modal.open) modal.close();
        modalBody.innerHTML = "";
        if (previousOwner) save();
        state = loadState(STORAGE_KEY + ":" + user.id);
        if ((state.ownerUserId || state.member?.id) !== user.id) {
          state = clone(defaultState);
          state.activeEventId = null;
          state.event = { id: "", source: "local", name: "Choose an event", venue: "", status: "Draft" };
          for (const key of ["teams", "divisions", "fields", "staff", "schedule", "standings"]) state[key] = [];
          state.controller = emptyControllerForEvent(null);
        }
        remoteRevisions.clear();
        coinConfirmations.clear();
        coinSyncedScores.clear();
        staffPreview = null;
        staffManagement = null;
        staffMineView = null;
      }
      accountGeneration += 1;
      fieldManager.reset();
      organizerManager.reset();
      permanentDelete.reset();
      newEventRegistrationDraft = null;
      managerLeagueFilter = "";
      managerMatchFilter = "all";
      publishingEvent = false;
      publishingListing = false;
      listingMutation = null;
      openingEventId = null;
      staffBusy = false;
      staffManagementBusy = false;
      staffLookup += 1;
      state.ownerUserId = user.id;
      state.sync = { ...clone(defaultState.sync), ...state.sync };
      remoteEventsError = "";
      remoteEventsLoading = false;
      deskFilter = "all";
      deskCalendar = { selectedDate: null, mode: "calendar" };
    }
    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
    }
    function remoteEventDateLabel(event) {
      const date = event.endDate && event.endDate !== event.startDate ? `${event.startDate} \u2013 ${event.endDate}` : event.startDate;
      return [date, event.startTime].filter(Boolean).join(" \xB7 ");
    }
    function eventDates(event) {
      const [start, end = start] = String(event.date || "").match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
      const demo = event.id === defaultState.event.id && event.date === defaultState.event.date ? defaultState.event : {};
      return {
        startDate: event.startDate || start || demo.startDate || "",
        endDate: event.endDate || end || demo.endDate || "",
        startTime: event.startTime || String(event.date || "").match(/ · (\d{2}:\d{2})$/)?.[1] || ""
      };
    }
    function scoringPreset(value) {
      const format2 = String(value || "").trim();
      if (/^race-to(?: preset|-[1-7])?$/i.test(format2)) return "Race-to";
      return SCORING_PRESETS.find(([preset]) => preset.toLowerCase() === format2.toLowerCase())?.[0] || format2;
    }
    function eventSettingsLocked(event) {
      return Boolean(event.coinChallenge || event.matchTerms && event.eventType !== "Paintball tournament");
    }
    async function readSecureSession() {
      if (embeddedController) return embeddedSession;
      if (volatileSession) return volatileSession;
      try {
        const value = await proxy.getItem(AUTH_SESSION_KEY);
        return value ? JSON.parse(value) : null;
      } catch {
        return null;
      }
    }
    async function writeSecureSession(session) {
      if (embeddedController) {
        embeddedSession = session;
        return;
      }
      volatileSession = session;
      try {
        await proxy.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      } catch {
        toast("Signed in for this session. Secure storage could not remember it yet.");
      }
    }
    async function clearSecureSession() {
      if (embeddedController) {
        embeddedSession = null;
        return;
      }
      volatileSession = null;
      try {
        await proxy.removeItem(AUTH_SESSION_KEY);
      } catch {
      }
    }
    function authApiOrigin() {
      if (isHostedController()) return window.location.origin;
      const configured = state.connection?.baseUrl?.trim();
      return (configured || DEFAULT_API_ORIGIN).replace(/\/$/, "");
    }
    function isHostedController() {
      return /^https?:$/.test(window.location.protocol) && ["/game-time-controller/index.html", "/game-time/player-controller-assets/index.html"].includes(window.location.pathname);
    }
    const controllerRequest = createPbnRequest({ origin: authApiOrigin, nativeHttp: Capacitor.getPlatform() === "ios" ? (options3) => CapacitorHttp.request(options3) : null });
    const authRequest = (path, options3 = {}, token = null) => controllerRequest(path, { ...options3, headers: { ...options3.headers, "X-PBN-Controller-Mode": playerController ? "player" : "field-manager" } }, token);
    if (Capacitor.getPlatform() === "ios") installNativeVenue(readSecureSession, (options3) => CapacitorHttp.request(options3));
    const hasMemberSession = (session) => !!session?.user?.id && (!!session.token || isHostedController());
    async function acceptAuthSession(session) {
      startupLoading = true;
      controllerLoading("Connecting your account\u2026", 0.18);
      sessionStorage.removeItem("pbn-controller-signed-out");
      await writeSecureSession(session);
      selectMemberWorkspace(session.user);
      state.authenticated = true;
      state.authMode = "member";
      state.member = session.user;
      state.operator = { name: session.user.screenName || session.user.firstName || session.user.email, role: "PBN Member" };
      state.route = "command-home";
      try {
        await prepareControllerEntry(session.token);
        save();
      } finally {
        startupLoading = false;
        render();
      }
    }
    const officialSetup = createOfficialSetup({
      modal,
      body: modalBody,
      origin: authApiOrigin,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      getPending: () => state.officialSetupPending,
      setPending: (value) => {
        state.officialSetupPending = value;
        save();
      },
      request: async (path, options3 = {}) => {
        const generation = accountGeneration, owner = state.ownerUserId;
        const session = await readSecureSession();
        if (generation !== accountGeneration || owner !== state.ownerUserId || !hasMemberSession(session)) throw Error("Sign in to your PBN account to set up an event.");
        const result = await authRequest("/api/game-time/player/" + path, options3, session.token);
        if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
        return result;
      },
      saved: async () => {
        await refreshRemoteEvents();
      },
      openController: async (id) => {
        await refreshRemoteEvents();
        const event = state.remoteEvents.find((item) => item.id === id);
        if (event) await activateRemoteEvent(event);
        else toast("Your setup is saved. Refresh My PBN events to open it.");
      }
    });
    const fieldManager = createFieldManager({
      root: app,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: async (path, options3 = {}) => {
        const generation = accountGeneration, owner = state.ownerUserId;
        const session = await readSecureSession();
        if (generation !== accountGeneration || owner !== state.ownerUserId || state.authMode !== "member" || !hasMemberSession(session)) throw Error("Sign in to your PBN account to manage a field.");
        const result = await authRequest(path, options3, session.token);
        if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
        return result;
      },
      changed: () => {
        if (!startupLoading && !modal.open && ["field-hub", "command-home", "settings", "all-events"].includes(state.route)) render();
      },
      navigate: route,
      events: () => state.remoteEvents || []
    });
    const organizerManager = createOrganizerManager({
      root: app,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: async (path, options3 = {}) => {
        const generation = accountGeneration, owner = state.ownerUserId, session = await readSecureSession();
        if (generation !== accountGeneration || owner !== state.ownerUserId || state.authMode !== "member" || !hasMemberSession(session)) throw Error("Sign in to manage your organizers.");
        const value = await authRequest(path, options3, session.token);
        if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
        return value;
      },
      changed: () => {
        if (!startupLoading && !modal.open && ["field-hub", "all-events", "event-library", "command-home"].includes(state.route)) render();
      },
      member: () => state.member,
      openTournament: (preset) => showNewEventSetup(preset)
    });
    function forgetDeletedWorkspaces(ids) {
      const removed = new Set(ids);
      for (const [localId, pending] of Object.entries(state.pendingCreations || {})) if (removed.has(pending.createdId)) removed.add(localId);
      if (removed.has(state.activeEventId)) {
        stopFrame();
        stopControllerAudio();
        clearTimeout(syncTimer);
        state.activeEventId = null;
        state.event = { id: "", source: "local", name: "Choose an event", venue: "", status: "Draft" };
        state.controller = emptyControllerForEvent(null);
        state.session = { ...clone(defaultState.session), active: false, eventId: null };
        state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: null };
        state.sync = { ...clone(defaultState.sync) };
        for (const key of ["teams", "divisions", "fields", "staff", "schedule", "standings", "activity"]) state[key] = [];
        if (!["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control", "settings"].includes(state.route)) state.route = "match-control";
      }
      for (const id of removed) {
        delete state.eventWorkspaces?.[id];
        delete state.pendingCreations?.[id];
        remoteRevisions.delete(id);
        coinConfirmations.delete(id);
        coinSyncedScores.delete(id);
      }
      for (const [id, pending] of Object.entries(state.pendingCreations || {})) if (removed.has(pending.createdId)) {
        delete state.pendingCreations[id];
        delete state.eventWorkspaces?.[id];
      }
      state.remoteEvents = (state.remoteEvents || []).filter((e) => !removed.has(e.id));
      state.remoteSetups = (state.remoteSetups || []).filter((e) => !removed.has(e.id));
      try {
        localStorage.setItem(logStorageKey(), JSON.stringify(getLog().filter((entry) => !removed.has(entry.eventId))));
      } catch {
      }
      save();
    }
    const permanentDelete = createPermanentDeletion({
      root: document,
      modal,
      body: modalBody,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: async (path, options3) => {
        const generation = accountGeneration, session = await readSecureSession();
        if (generation !== accountGeneration || !hasMemberSession(session)) throw Error("Sign in to permanently delete a shared item.");
        const result = await authRequest(path, options3, session.token);
        if (generation !== accountGeneration) throw Error("The signed-in account changed.");
        return result;
      },
      resolveTarget: (target) => {
        if (publishingEvent || publishingListing || listingMutation || coinConfirming) throw Error("Wait for the current save to finish, then try again.");
        if (target.type !== "LOCAL") return target;
        const saved = state.eventWorkspaces?.[target.id];
        if (!saved) throw Error("This saved session is unavailable.");
        const pending = state.pendingCreations?.[target.id];
        const name = saved.session?.label || saved.event?.name;
        if (pending) return { type: pending.createdId ? "EVENT" : "CREATION", id: pending.createdId || pending.requestId, localId: target.id, name };
        if (saved.event?.source === "PBN") return { type: "EVENT", id: target.id, localId: target.id, name };
        return { ...target, localOnly: true, name: saved.session?.label || saved.event?.name };
      },
      beforeDelete: async (target, preview) => {
        if (publishingEvent || publishingListing || listingMutation || coinConfirming) throw Error("Wait for the current save to finish, then try again.");
        if ([...preview.eventIds || [], target.localId].includes(state.activeEventId)) {
          if (state.controller?.activeAnchor) throw Error("Pause the match clock before permanently deleting it.");
          if (!target.localOnly) {
            await flushControllerSync();
            if (state.sync.pending || state.sync.inFlight || state.sync.conflict || syncBusy) throw Error("Save the current match before deleting it. Check the connection and retry.");
          }
        }
      },
      onDeleted: async (result, target) => {
        const generation = accountGeneration;
        remoteEventsSequence++;
        forgetDeletedWorkspaces([...result.eventIds || [], ...target.localId ? [target.localId] : []]);
        if (target.type === "LEAGUE") managerLeagueFilter = "";
        organizerManager.reset();
        fieldManager.reset();
        render();
        if (!target.localOnly) {
          await Promise.allSettled([refreshRemoteEvents(), organizerManager.load(true), fieldManager.load(true)]);
          if (generation === accountGeneration) render();
        }
      },
      notify: toast
    });
    let guideKey = "", guideNode = null, fullVenue = false, tourStep = -1;
    function renderVenueGuide() {
      if (!window.createVenueWalkthrough || !ndaApproved || startupLoading) return false;
      const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
      if (!field || !state.member?.id) return false;
      const key = [accountGeneration, state.member.id, field.id].join(":");
      if (key !== guideKey) {
        guideKey = key;
        guideNode = window.createVenueWalkthrough({
          field,
          fields: manager.hub.fields,
          member: state.member,
          organizers: organizerManager.context,
          refreshOrganizers: () => organizerManager.load(true),
          defaultProfile: defaultRegistrationProfile,
          nextEvent: (leagueId) => (state.remoteEvents || []).filter((event) => event.fieldId === field.id && event.registrationProfile?.leagueId === leagueId && event.visibility !== "DELETED" && (event.endDate || event.startDate) >= localDateValue()).sort((a, b) => (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime))[0],
          dashboard: (showTour) => {
            if (key !== guideKey || !["field-hub", "command-home"].includes(state.route)) return;
            tourStep = showTour ? 0 : -1;
            fullVenue = true;
            route("field-hub");
          },
          leave: () => {
            fullVenue = true;
            route("field-hub");
          },
          openWorkspace: async (id) => {
            await refreshRemoteEvents();
            const event = state.remoteEvents.find((e) => e.id === id);
            if (!event) throw Error("Refresh the event list and try again.");
            await activateRemoteEvent(event);
          }
        });
      }
      if (app.contains(guideNode) && guideNode.dataset.route === state.route) return true;
      page("<div data-venue-guide-host></div>", "command-home", "command-screen field-manager-screen");
      const host = app.querySelector("[data-venue-guide-host]");
      if (host) {
        guideNode.dataset.route = state.route;
        host.append(guideNode);
      }
      return true;
    }
    const boardTour = [
      ["Community", "Post to your community", "Share venue news or a poll. Players can reply with a photo."],
      ["Teams", "See who plays here", "Open an affiliated team to see its roster."],
      ["Upcoming", "See what\u2019s scheduled", "Find events and player matches hosted at your field."]
    ];
    function dashboardActions() {
      const status = guideNode?.guideStatus();
      if (!status?.complete) return '<button type="button" class="secondary" data-action="venue-guide">Venue setup</button>';
      const tour = boardTour[tourStep];
      return tour ? '<section class="venue-tour fm-panel" aria-live="polite"><small>' + tour[0] + " \xB7 " + (tourStep + 1) + " of 3</small><h2>" + tour[1] + "</h2><p>" + tour[2] + '</p><button type="button" class="primary" data-action="venue-tour-next">' + (tourStep === 2 ? "Finish tour" : "Next") + '</button> <button type="button" class="secondary" data-action="venue-tour-finish">Skip tour</button></section>' : "";
    }
    function openVenueStep(kind) {
      fullVenue = false;
      renderVenueGuide();
      guideNode?.openStep(kind);
    }
    window.refreshManagerPosts = () => fieldManager.load(true);
    window.managerBoardPosts = () => fieldManager.snapshot().hub?.posts || [];
    function renderFieldHub() {
      const current = fieldManager.snapshot();
      if (guideKey !== [accountGeneration, state.member?.id, current.selected].join(":")) {
        fullVenue = false;
        tourStep = -1;
      }
      if (!fullVenue && renderVenueGuide()) return;
      const m = fieldManager.snapshot();
      page((m.hub?.owned.length ? dashboardActions() : "") + (guideNode?.guideStatus().complete ? "" : learning.entry("venue")) + fieldManager.fieldsView(), "command-home", "command-screen field-manager-screen");
      if (fullVenue && guideNode?.guideStatus().complete) {
        const shell = app.querySelector(".app-shell");
        if (shell) {
          const status = guideNode.guideStatus();
          shell.dataset.leagueHint = String(!status.hasLeague);
          shell.dataset.eventHint = String(!status.hasEvent);
          if (boardTour[tourStep]) shell.dataset.tourTab = boardTour[tourStep][0];
        }
      }
    }
    function renderMatchControl() {
      if (playerController) return renderPlayerMatchControl();
      const rows = deskItems(state).filter((row) => controllerMatchesProduct(row.event));
      const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event, "Open Event Control")).join("");
      page('<div class="desk-page-heading"><h1>Event Control</h1></div><p>Choose your venue or league event to run its matches.</p><section class="fm-panel">' + (remoteEventsError ? '<p role="alert">' + escapeHtml(remoteEventsError) + "</p>" : "") + content + (!rows.length ? '<p>No events ready for control.</p><button class="primary" data-route="all-events">Open Events</button>' : "") + "</section>", "command-home", "command-screen field-manager-screen");
    }
    function renderPlayerMatchControl() {
      const rows = deskItems(state).filter((row) => controllerMatchesProduct(row.event));
      const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event, "Open match")).join("");
      page('<div class="player-control-heading"><h1>Match Controller</h1><button type="button" class="secondary" data-action="refresh-events">Refresh</button></div><div class="player-control-actions"><button class="primary" data-action="open-new-event">Create practice tournament</button><button class="secondary" data-player-path="/scrimmages">Scrimmages</button><button class="secondary" data-player-path="/coin-challenges">Challenges</button></div>' + (remoteEventsError ? '<p role="alert">' + escapeHtml(remoteEventsError) + "</p>" : "") + content + (!rows.length ? "<p>" + (remoteEventsLoading ? "Loading matches\u2026" : "Your agreed scrimmages, ready challenges and practice tournaments appear here.") + "</p>" : ""), "command-home", "player-control-home");
    }
    async function loadRemoteEvents(token) {
      const generation = accountGeneration, loadRun = ++remoteEventsSequence;
      remoteEventsLoading = true;
      remoteEventsError = "";
      try {
        const [ready, setups] = await Promise.allSettled([
          authRequest("/api/game-time/player/controller-events", { method: "GET" }, token),
          authRequest("/api/game-time/player/controller-setups", { method: "GET" }, token)
        ]);
        if (ready.status === "rejected") throw ready.reason;
        const events = ready.value;
        if (generation !== accountGeneration || loadRun !== remoteEventsSequence) return false;
        state.remoteEvents = Array.isArray(events) ? events : [];
        if (setups.status === "fulfilled") {
          state.remoteSetups = setups.value?.items || [];
          if (setups.value?.deletedEventIds?.length) forgetDeletedWorkspaces(setups.value.deletedEventIds);
        } else remoteEventsError = "Ready matches loaded. Retry to update pending GameTime setups.";
        const active = state.remoteEvents.find((event) => event.id === state.activeEventId);
        if (active && state.event?.source === "PBN") {
          state.event.eventCode = active.eventCode;
          state.event.canViewEventCode = active.canViewEventCode === true;
          state.event.visibility = active.visibility;
          state.event.publishedToGameTime = active.publishedToGameTime === true;
        }
        const deleted = state.remoteSetups?.find((item) => item.id === state.activeEventId && item.visibility === "DELETED");
        if (deleted && state.event?.source === "PBN") {
          parkActiveWorkspace();
          clearTimeout(syncTimer);
          state.event.visibility = "DELETED";
          state.event.publishedToGameTime = false;
          state.session.active = false;
          if (!["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control", "settings", "join-staff"].includes(state.route)) state.route = "command-home";
        }
        save();
        return true;
      } catch (error) {
        if (generation === accountGeneration) remoteEventsError = error.message || "Unable to load GameTime events.";
        return false;
      } finally {
        if (generation === accountGeneration && loadRun === remoteEventsSequence) remoteEventsLoading = false;
      }
    }
    async function refreshRemoteEvents() {
      if (state.authMode !== "member") return;
      const session = await readSecureSession();
      if (!hasMemberSession(session)) return;
      const refreshed = await loadRemoteEvents(session.token);
      if (!modal.open) {
        if (["command-home", "all-events", "event-library", "scrimmage-library"].includes(state.route)) renderCommandHome();
        else if (state.route === "match-control") renderMatchControl();
        else if (state.route === "field-hub") renderFieldHub();
      }
      if (refreshed && pendingEventId) void resumeEventHandoff();
    }
    function restoreAuthSession() {
      if (restoringSession) return restoringSession;
      startupLoading = true;
      controllerLoading("Restoring your sign-in\u2026", 0.12);
      const request = restoreAuthSessionNow().finally(() => {
        if (restoringSession !== request) return;
        restoringSession = null;
        startupLoading = false;
        render();
      });
      restoringSession = request;
      return request;
    }
    async function prepareControllerEntry(token) {
      const generation = accountGeneration;
      if (!await ensureControllerNda() || generation !== accountGeneration) return false;
      controllerLoading("Loading your fields and events\u2026", 0.5);
      await Promise.all(playerController ? [loadRemoteEvents(token)] : [loadRemoteEvents(token), fieldManager.load(), organizerManager.load()]);
      if (playerController) {
        state.startRole = "player";
        if (["command-home", "role-choice", "field-hub", "event-library", "all-events"].includes(state.route)) state.route = "match-control";
      }
      if (generation !== accountGeneration) return false;
      if (!playerController && state.startRole === "player") {
        state.startRole = null;
        state.route = "role-choice";
      }
      controllerLoading("Loading your event roles\u2026", 0.7);
      if (!playerController) await loadStaffMine();
      if (generation !== accountGeneration) return false;
      staffAuthReady = true;
      controllerLoading("Preparing your destination\u2026", 0.86);
      await launchLinkReady;
      if (!playerController && !pendingEventId && fieldManager.snapshot().hub?.owned.length && !["league", "player"].includes(state.startRole)) {
        state.startRole = "field";
        state.route = "field-hub";
        fullVenue = false;
      }
      if (resumeStaffInvite()) await staffInviteOpening;
      else await resumeEventHandoff();
      if (generation !== accountGeneration) return false;
      controllerLoading("Finishing Field Manager\u2026", 0.96);
      const image = app.querySelector("img");
      let timer;
      await Promise.race([
        Promise.all([document.fonts?.ready, image?.decode?.().catch(() => {
        })]),
        new Promise((resolve) => {
          timer = setTimeout(resolve, 8e3);
        })
      ]).finally(() => clearTimeout(timer));
      return generation === accountGeneration;
    }
    async function restoreAuthSessionNow() {
      await sessionReady;
      let saved = await readSecureSession();
      let cookieVerified = false;
      if (embeddedController && saved?.cookie) {
        const shared = await authRequest("/api/game-time/web-session");
        if (shared?.user?.id !== saved.user.id) throw Error("Your account changed. Reopen Match Controller.");
        saved = { ...shared, cookie: true };
        embeddedSession = saved;
        cookieVerified = true;
      }
      if (isHostedController() && !embeddedController && sessionStorage.getItem("pbn-controller-signed-out") !== "1") {
        try {
          const shared = await authRequest("/api/game-time/web-session");
          if (shared?.user?.id) {
            saved = { ...shared, cookie: true };
            cookieVerified = true;
            await writeSecureSession(saved);
          }
        } catch (error) {
          if (saved?.cookie && [401, 402, 403].includes(error.status)) {
            saved = null;
            await clearSecureSession();
          }
        }
      }
      if (saved?.cookie && cookieVerified && isHostedController()) {
        selectMemberWorkspace(saved.user);
        state.authenticated = true;
        state.authMode = "member";
        state.member = saved.user;
        state.operator = { name: saved.user.screenName || saved.user.email, role: "PBN Member" };
        if (state.route === "login") state.route = "command-home";
        await prepareControllerEntry(null);
        return;
      }
      if (!saved?.token) {
        state.authenticated = false;
        state.authMode = null;
        state.member = null;
        state.route = "login";
        save();
        render();
        return;
      }
      try {
        let session = saved;
        const refreshWithinMs = 7 * 24 * 60 * 60 * 1e3;
        const verified = await authRequest("/api/mobile-auth/me", { method: "GET" }, saved.token);
        session = { ...saved, ...verified };
        if (!embeddedController && (!saved.expiresAt || new Date(saved.expiresAt).getTime() - Date.now() <= refreshWithinMs)) {
          const refreshed = await authRequest("/api/mobile-auth/refresh", { method: "POST" }, saved.token);
          session = refreshed;
          await writeSecureSession(session);
        }
        selectMemberWorkspace(session.user);
        state.authenticated = true;
        state.authMode = "member";
        state.member = session.user;
        state.operator = { name: session.user.screenName || session.user.firstName || session.user.email, role: "PBN Member" };
        if (state.route === "login") state.route = "command-home";
        if (!await prepareControllerEntry(session.token)) return;
        save();
      } catch (error) {
        loginNotice = error.message || "Couldn\u2019t verify account access. Please sign in again.";
        await signOut(true);
        return;
      }
      if (state.authenticated && !ndaApproved) await prepareControllerEntry(saved.token);
    }
    function logStorageKey() {
      return state.ownerUserId ? EVENT_LOG_KEY + ":" + state.ownerUserId : EVENT_LOG_KEY;
    }
    function getLog() {
      try {
        return JSON.parse(localStorage.getItem(logStorageKey())) || [];
      } catch {
        return [];
      }
    }
    function logAction(type, payload = {}) {
      const entry = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, eventId: state.activeEventId || state.event?.id || null, at: now(), type, payload, syncStatus: state.connection.configured ? "pending" : "local-only" };
      const log = [...getLog(), entry].slice(-500);
      try {
        localStorage.setItem(logStorageKey(), JSON.stringify(log));
      } catch {
      }
      state.activity = log.slice(-30).reverse();
      if (state.event?.source === "PBN" && !state.event.coinResult) {
        state.sync.pending = 1;
        state.sync.localVersion = (state.sync.localVersion || 0) + 1;
      }
      save();
      queueControllerSync();
      return entry;
    }
    function getEventLog(eventId = state.activeEventId || state.event?.id) {
      return getLog().filter((entry) => entry.eventId === eventId);
    }
    function toast(message) {
      const el = $("#toast");
      el.textContent = message;
      el.classList.add("show");
      clearTimeout(toast.timer);
      toast.timer = setTimeout(() => el.classList.remove("show"), 2200);
    }
    function formatMs(ms) {
      const total = Math.max(0, Math.ceil(ms / 1e3));
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    }
    function spokenDuration(ms) {
      const total = Math.max(0, Math.ceil(ms / 1e3));
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      const parts = [];
      if (minutes) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
      if (seconds) parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
      return parts.join(" and ") || "zero seconds";
    }
    function route(name) {
      if (playerController && ["field-hub", "all-events", "event-library", "role-choice", "leagues", "league-home", "staff", "join-staff"].includes(name)) name = "match-control";
      if (name !== "all-events") venueEventNode = null;
      if (name !== "training-controller") controllerTraining.stop();
      if (state.event?.visibility === "DELETED" && !["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control", "settings", "learning-center", "training-controller", "login", "join-staff"].includes(name)) {
        toast("Restore this listing from Deleted listings before opening its event tools.");
        name = "command-home";
      }
      stopFrame();
      if (modal.open) modal.close();
      if (name !== state.route) {
        deskFilter = "all";
        managerLeagueFilter = "";
        managerMatchFilter = "all";
      }
      state.route = name;
      save();
      render();
      if (!playerController && name === "field-hub") void fieldManager.load(true);
      if (!playerController && name === "settings" && state.authMode === "member") void fieldManager.load();
      if (!playerController && ["field-hub", "all-events", "event-library"].includes(name)) void organizerManager.load(true);
      if (["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control"].includes(name)) {
        void refreshRemoteEvents();
        if (!playerController) void loadStaffMine();
      }
      if (name === "staff") void loadStaffManagement();
    }
    function nav(active) {
      return `<nav class="bottom-nav" aria-label="Primary navigation">
    <button data-route="command-home" class="${active === "command-home" ? "active" : ""}"><span>\u2302</span>Home</button>
    <button data-route="master-schedule" class="${active === "master-schedule" ? "active" : ""}"><span>\u25A4</span>Schedule</button>
    <button data-route="live-controller" class="${active === "live-controller" ? "active" : ""}"><span>\u25C9</span>Control</button>
    <button data-route="settings" class="${active === "settings" ? "active" : ""}"><span>\u2699</span>Settings</button>
  </nav>`;
    }
    function topbar(title, back = "event-dashboard") {
      return `<header class="topbar"><button class="icon-btn" data-route="${back}" aria-label="Back">&#8592;</button><h1>${escapeHtml(title)}</h1>${connectionStatusButton()}</header>`;
    }
    function page(content, active, className = "") {
      if (startupLoading) {
        if (!ndaGatePromise) controllerLoading();
        return;
      }
      if (state.authenticated && !ndaApproved) {
        if (!ndaGatePromise) void ensureControllerNda().then((ok) => {
          if (ok) render();
        });
        return;
      }
      const desk = !playerController && state.authenticated && state.route !== "login" && !className.includes("arena-screen");
      if (playerController) {
        content = content.replaceAll("Event overview", "Match setup").replaceAll("Live Controller", "Match Controller");
      }
      const chooser = desk && state.route === "role-choice";
      const pageDocument = app.ownerDocument;
      pageDocument.body?.classList.toggle("event-desk", desk);
      pageDocument.querySelector('meta[name="theme-color"]')?.setAttribute("content", desk ? "#0b1e39" : "#07070c");
      const eventNavigation = desk && state.activeEventId && !["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control", "settings", "learning-center", "training-controller", "join-staff", "leagues", "league-home"].includes(state.route) ? `<nav class="desk-event-nav" aria-label="Current event"><button type="button" data-route="event-dashboard"${state.route === "event-dashboard" ? ' aria-current="page"' : ""}>Overview</button><button type="button" data-route="master-schedule"${state.route === "master-schedule" ? ' aria-current="page"' : ""}>Schedule</button><button type="button" data-route="live-controller">Open controller</button></nav>` : "";
      app.innerHTML = `<div class="app-shell${desk ? " event-desk-shell" : ""}">${desk ? deskHeader(state) : ""}<section class="screen ${className}${desk ? " event-desk-screen" : ""}">${className.includes("arena-screen") ? "" : connectionNotice()}${eventNavigation}${playerController ? "" : learning.tourView(state.route)}${content}</section>${desk && !chooser ? deskNavigation(state.route, true) : !desk && active ? nav(active) : ""}</div>`;
      if (!playerController) learning.afterRender(state.route);
    }
    const pageDefinitions = {
      "login": renderLogin,
      "role-choice": renderRoleChoice,
      "command-home": renderCommandHome,
      "all-events": renderCommandHome,
      "event-library": renderCommandHome,
      "scrimmage-library": renderCommandHome,
      "field-hub": renderFieldHub,
      "match-control": renderMatchControl,
      "learning-center": () => page(learning.hub(), "settings", "command-screen field-manager-screen"),
      "training-controller": renderControllerTraining,
      "join-staff": renderStaffJoin,
      "leagues": renderLeagues,
      "league-home": renderLeagueHome,
      "event-dashboard": renderDashboard,
      "event-settings": renderEventSettings,
      "schedule-builder": renderScheduleBuilder,
      "master-schedule": renderMasterSchedule,
      "live-controller": renderController,
      "standings": renderStandings,
      "playoffs": renderPlayoffs,
      "teams": renderTeams,
      "divisions": renderDivisions,
      "fields": renderFields,
      "staff": renderStaff,
      "activity": renderActivity,
      "publishing": renderPublishing,
      "settings": renderSettings
    };
    function render() {
      if (startupLoading) {
        if (!ndaGatePromise) controllerLoading();
        return;
      }
      if (state.authenticated && !ndaApproved) {
        if (!ndaGatePromise) void ensureControllerNda().then((ok) => {
          if (ok) render();
        });
        return;
      }
      if (!playerController && state.authenticated && ndaApproved && !state.startRole && !state.session?.active && !state.controller?.activeAnchor && ["command-home", "all-events", "event-library", "scrimmage-library", "field-hub", "match-control", "role-choice"].includes(state.route)) {
        state.route = "role-choice";
        save();
      }
      (pageDefinitions[state.route] || renderLogin)();
    }
    function renderRoleChoice() {
      if (playerController) return renderPlayerMatchControl();
      const options3 = [
        { id: "field", number: "01", eyebrow: "FIELD / VENUE OWNER", title: "Run my field", description: "Venue access, community news and events.", next: "VENUE COMMAND", icon: "home" },
        { id: "league", number: "02", eyebrow: "LEAGUE COMMISSIONER", title: "Run my league", description: "Leagues, tournaments, seasons and series.", next: "LEAGUE COMMAND", icon: "calendar" }
      ];
      const cards = options3.map((item) => '<button type="button" class="fm-role-option" data-action="select-start-role" data-start-role="' + item.id + '"><span class="fm-role-option-serial">' + item.number + '</span><span class="fm-role-option-icon">' + deskIcon(item.icon) + '</span><span class="fm-role-option-copy"><small>' + item.eyebrow + "</small><strong>" + item.title + "</strong><span>" + item.description + '</span></span><span class="fm-role-option-cta">' + item.next + ' <span aria-hidden="true">\u2197</span></span></button>').join("");
      page('<div class="fm-role-intro"><h1>What are you here for?</h1><div class="fm-role-options" role="group" aria-label="Choose your Field Manager workspace">' + cards + '</div><div class="fm-role-footer"><a href="/game-time/app/controller">Run a scrimmage, challenge or practice tournament in Game Time</a><button type="button" data-action="select-start-role" data-start-role="overview" class="fm-role-browse">VIEW ALL TOOLS <span aria-hidden="true">\u2197</span></button></div></div>', null, "command-screen fm-role-choice-screen");
    }
    function renderLogin() {
      startLoginMusic();
      const signIn = authView === "sign-in";
      page(`<div class="auth-screen"><section class="auth-card"><div class="auth-logo"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" style="width:260px;max-width:100%"><small>FIELD MANAGER</small></div><h1>${signIn ? "SIGN IN TO YOUR ACCOUNT" : "CREATE YOUR PBN ACCOUNT"}</h1><p class="auth-intro">${signIn ? "Manage your fields and leagues, or run a match with your PBN account." : "Create one free account for PBN Game Time and PBNetwork.tv."}</p>
    <form id="${signIn ? "signInForm" : "signUpForm"}" class="auth-form">
      ${signIn ? "" : `<div class="auth-name-row"><div class="field"><label>First name</label><input id="authFirstName" autocomplete="given-name" required maxlength="40"></div><div class="field"><label>Last name</label><input id="authLastName" autocomplete="family-name" required maxlength="40"></div></div>`}
      <div class="field"><label>Email</label><input id="authEmail" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required></div>
      <div class="field"><label>Password</label><input id="authPassword" type="password" autocomplete="${signIn ? "current-password" : "new-password"}" placeholder="Enter your password" minlength="8" required></div>
      ${signIn ? "" : `<div class="field"><label>Confirm password</label><input id="authConfirmPassword" type="password" autocomplete="new-password" minlength="8" required></div><label class="terms-check"><input id="authTerms" type="checkbox" required><span>I agree to the <a href="https://www.pbnetwork.tv/legal/terms" target="_blank">Terms</a> and <a href="https://www.pbnetwork.tv/legal/privacy" target="_blank">Privacy Policy</a>.</span></label>`}
      <p id="authError" class="auth-error" role="alert">${escapeHtml(loginNotice)}</p>
      <button class="auth-submit" type="submit" ${authBusy ? "disabled" : ""}>${authBusy ? "Please wait\u2026" : signIn ? "Sign in" : "Create account"}</button>
    </form>
    <p class="auth-switch-copy">${signIn ? "Need a free account?" : "Already have an account?"} <button data-action="toggle-auth">${signIn ? "Sign up" : "Sign in"}</button></p>
  </section></div>`, null);
    }
    let venueEventNode = null;
    function beginVenueEvent() {
      const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
      if (!field) return;
      const user = state.ownerUserId;
      const editor = window.venueEventEditor.open({
        user,
        field,
        remoteDraft: manager.hub.eventDrafts?.[field.id],
        context: organizerManager.context,
        preferredLeague: guideNode?.dataset.route && guideKey === [accountGeneration, state.member?.id, field.id].join(":") ? guideNode.guideStatus().leagueId : "",
        profileFor: defaultRegistrationProfile,
        leave: () => {
          venueEventNode = null;
          route("all-events");
        },
        finish: () => {
          if (state.ownerUserId !== user) return;
          delete manager.hub.eventDrafts[field.id];
          if (venueEventNode === editor) venueEventNode = null;
          if (state.route === "all-events") renderCommandHome();
          void fieldManager.load(true);
          void refreshRemoteEvents();
          toast("Event published to the community and map.");
        }
      });
      venueEventNode = editor;
      route("all-events");
    }
    window.addEventListener("venue-compose-event", beginVenueEvent);
    function renderCommandHome() {
      if (playerController) return renderPlayerMatchControl();
      if (state.route === "all-events") {
        const manager = fieldManager.snapshot();
        if (venueEventNode) {
          if (app.contains(venueEventNode)) return;
          page("<div data-event-wizard></div>", "command-home", "command-screen field-manager-screen");
          app.querySelector("[data-event-wizard]")?.append(venueEventNode);
          return;
        }
        const draft = manager.selected && window.venueEventEditor.read(state.ownerUserId, manager.selected, manager.hub?.eventDrafts?.[manager.selected]);
        const localEvents = (manager.hub?.posts || []).filter((post) => post.fieldId === manager.selected && post.kind === "EVENT" && post.state === "PUBLISHED" && Date.parse(post.endsAt) > Date.now()).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
        const venueListings = localEvents.map((post) => '<article class="fm-post"><div><h3>' + escapeHtml(post.title) + "</h3><p>" + escapeHtml((post.eventType || "Venue event") + " \xB7 " + new Date(post.startsAt).toLocaleString()) + '</p></div><a class="secondary" href="/game-time/fields/' + encodeURIComponent(post.fieldId) + "?post=" + encodeURIComponent(post.id) + '">View event</a></article>').join("");
        const fieldTools = manager.selected ? organizerManager.fieldView(manager.selected) : "";
        const rows = deskItems(state, "events");
        const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event)).join("");
        const status = remoteEventsError ? escapeHtml(remoteEventsError) : remoteEventsLoading ? "Loading events\u2026" : rows.length || localEvents.length ? "" : "No events scheduled.";
        return page('<section class="fm-workspace"><div class="desk-page-heading"><h1>Events</h1><button type="button" class="primary" data-action="schedule-field-event">' + (draft ? "Resume event draft" : "Schedule an event") + '</button></div><section class="fm-panel"><p role="status">' + status + "</p>" + venueListings + content + "</section>" + (fieldTools ? "<details><summary>Venue tournament tools</summary>" + fieldTools + "</details>" : "") + "</section>", "command-home", "command-screen field-manager-screen");
      }
      if (state.route === "command-home" && state.startRole === "field" && fullVenue && guideNode?.guideStatus().complete) return route("field-hub");
      if (state.route === "command-home" && state.startRole === "field" && renderVenueGuide()) return;
      if (state.route === "event-library") return page(organizerManager.leaguesView(), "command-home", "command-screen field-manager-screen");
      const view = state.route === "scrimmage-library" ? "scrimmages" : "dashboard";
      if (!calendarDate(deskCalendar.selectedDate)) deskCalendar.selectedDate = initialCalendarDate(deskScheduleItems(state));
      const sameView = app.querySelector("[data-desk-view]")?.dataset.deskView === view;
      const scroll = sameView ? app.querySelector(".app-shell")?.scrollTop || 0 : 0;
      page(companionHomeView({ state, staff: staffMineView, loading: remoteEventsLoading, error: remoteEventsError, eventSummary: renderRemoteEventSummary, savedSummary: renderSavedSession, listingBusy: Boolean(listingMutation), view, filter: deskFilter, calendar: deskCalendar, manager: fieldManager.snapshot(), leagueFilter: managerLeagueFilter }), "command-home", "command-screen");
      if (scroll && app.querySelector(".app-shell")) app.querySelector(".app-shell").scrollTop = scroll;
    }
    function renderSavedSession(eventId, workspace) {
      const session = workspace.session || {};
      const controller = workspace.controller;
      const match = session.active ? controller?.activeMatch : null;
      const label = session.type === "scrimmage" ? "Scrimmage" : workspace.event.source === "PBN" ? "PBN event" : "Saved on this device";
      const details = match ? `${match.leftTeam} ${match.leftScore} \u2013 ${match.rightScore} ${match.rightTeam} \xB7 ${formatMs(controller.gameMs)} remaining` : [workspace.event.date, workspace.event.venue].filter(Boolean).join(" \xB7 ");
      return deskEventRow({ event: { ...workspace.event, name: session.label || workspace.event.name }, attributes: `data-action="resume-saved-session" data-event-id="${escapeHtml(eventId)}"`, details: match ? details : [deskDate(workspace.event)?.label, deskTime(workspace.event.startTime), workspace.event.venue].filter(Boolean).join(" \xB7 "), label: match ? "Resume" : "Continue setup", note: label + (controller?.phase?.endsWith("PAUSED") ? " \xB7 Paused" : "") }) + deleteResourceButton("LOCAL", eventId, session.label || workspace.event.name, permanentDelete.busy);
    }
    function renderRemoteEventSummary(event, label = "Manage") {
      const settings = state.eventWorkspaces?.[event.id]?.event?.controllerSettings;
      const details = !eventSettingsLocked(event) && settings ? settings : event;
      return deskEventRow({ event: { ...event, ...details }, attributes: `data-action="open-remote-event" data-event-id="${escapeHtml(event.id)}"`, details: [deskDate(details)?.label, deskTime(details.startTime), details.venue, details.format].filter(Boolean).join(" \xB7 "), label }) + (state.route === "match-control" ? eventListingControls((state.remoteSetups || []).find((item) => item.id === event.id), permanentDelete.busy) : "");
    }
    function renderLeagues() {
      state.route = "event-library";
      renderCommandHome();
    }
    function renderLeagueHome() {
      state.route = "event-library";
      renderCommandHome();
    }
    function eventCodeControl() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      if (typeof code !== "string" || !/^[A-Z0-9]{6}$/.test(code)) return "";
      return `<div class="button-row"><strong>Event code <span>${code}</span></strong><button class="secondary" type="button" data-action="copy-event-code" aria-label="Copy event code">Copy code</button><button class="secondary" type="button" data-action="share-staff-invite">Share staff link</button></div>`;
    }
    async function copyEventCode() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        toast("Event code copied.");
      } catch {
        toast("Could not copy. You can enter the displayed code on another Controller.");
      }
    }
    function renderStaffJoin() {
      page(topbar("Join Event Staff", "command-home") + staffJoinView({ view: staffPreview, code: staffCode, day: staffDay, error: staffError, busy: staffBusy }), "command-home");
    }
    async function lookupStaffEvent(input2, day = null, quiet = false) {
      if (staffBusy) return;
      const lookup = ++staffLookup, generation = accountGeneration;
      staffCode = input2.trim();
      staffDay = day;
      staffError = "";
      if (!quiet) staffPreview = null;
      if (!/^[a-z0-9]{6}(?:-\((sun|mon|tue|wed|thu|fri|sat)\))?$/i.test(staffCode)) {
        staffError = "Enter the six-character event code.";
        return renderStaffJoin();
      }
      staffBusy = true;
      if (!quiet) renderStaffJoin();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) {
          pendingStaffInvite = { code: staffCode, day };
          route("login");
          return;
        }
        const params = new URLSearchParams({ code: staffCode });
        if (day) params.set("day", day);
        const event = await authRequest("/api/game-time/player/staff/join?" + params, {}, session.token);
        if (lookup === staffLookup && generation === accountGeneration) {
          staffPreview = event;
          staffPreview.receivedAt = Date.now();
          staffDay = event.selectedDay;
        }
      } catch (error) {
        if (lookup === staffLookup && generation === accountGeneration) staffError = error.message || "Could not find the event. Retry the connection.";
      } finally {
        if (lookup === staffLookup && generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    function resumeStaffInvite() {
      if (!staffAuthReady || !pendingStaffInvite || state.authMode !== "member") return false;
      const { code, day } = pendingStaffInvite;
      pendingStaffInvite = null;
      route("join-staff");
      staffInviteOpening = lookupStaffEvent(code, day);
      return true;
    }
    function openStaffInvite(url) {
      const origin2 = isHostedController() ? window.location.origin : void 0;
      const eventId = controllerEventFromLink(url, origin2);
      if (eventId) {
        pendingEventId = eventId;
        void resumeEventHandoff();
        return;
      }
      const invite = staffInviteFromLink(url, origin2);
      if (invite) {
        pendingStaffInvite = invite;
        resumeStaffInvite();
      }
    }
    async function shareStaffInvite() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session) || !code) return;
        await authRequest("/api/game-time/player/staff/share", { method: "POST", body: JSON.stringify({ code }) }, session.token);
        const url = staffInviteLink(code, staffManagement?.selectedDay || null);
        modalBody.innerHTML = `<h2>Share staff link</h2><div class="field"><label for="staffShareUrl">Invite link</label><input id="staffShareUrl" value="${escapeHtml(url)}" readonly></div><div class="button-row"><button type="button" class="primary" data-action="send-staff-invite">${navigator.share ? "Share link" : "Copy link"}</button><button class="secondary" value="cancel">Close</button></div>`;
        if (!modal.open) modal.showModal();
      } catch (error) {
        if (error.name !== "AbortError") toast(error.message || "Could not share the staff link.");
      }
    }
    async function sendStaffInvite() {
      const link = $("#staffShareUrl");
      if (!link) return;
      try {
        if (navigator.share) await navigator.share({ title: "Join Event Staff", url: link.value });
        else {
          await navigator.clipboard.writeText(link.value);
          toast("Staff link copied.");
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          link.select();
          toast("Select and copy the staff link.");
        }
      }
    }
    async function copyStaffDayLink() {
      if (!staffPreview) return;
      try {
        await navigator.clipboard.writeText(staffInviteLink(staffPreview.code, staffDay));
        toast("Staff link copied.");
      } catch {
        toast("Could not copy the staff link.");
      }
    }
    async function loadStaffManagement(day = null) {
      if (state.event?.source !== "PBN") return;
      const eventId = state.activeEventId, generation = accountGeneration;
      staffManagementBusy = true;
      staffManagementError = "";
      if (state.route === "staff") renderStaff();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to manage event staff.");
        const params = new URLSearchParams({ eventId });
        if (day) params.set("day", day);
        const [view] = await Promise.all([authRequest("/api/game-time/player/staff/session?" + params, {}, session.token), loadVenueDirectory()]);
        if (generation !== accountGeneration || state.activeEventId !== eventId) return;
        staffManagement = view;
        state.staff = (view.roster || []).filter((person) => person.leftAt === null).map((person) => ({ name: person.name, role: view.roles.find((role) => role.id === person.roleId)?.name || person.roleId }));
      } catch (error) {
        if (generation === accountGeneration) staffManagementError = error.message;
      } finally {
        if (generation === accountGeneration && state.activeEventId === eventId) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function configureStaff(form) {
      if (staffManagementBusy || !staffManagement) return;
      const input2 = {
        eventId: state.activeEventId,
        day: staffManagement.selectedDay,
        fieldId: form.querySelector("#staffField").value,
        timezone: form.querySelector("#staffTimezone").value,
        rate: Number(form.querySelector("#staffRate").value),
        roles: [...form.querySelectorAll('[name="staffRole"]:checked')].map((input22) => input22.value)
      };
      staffManagementBusy = true;
      staffManagementError = "";
      renderStaff();
      const generation = accountGeneration;
      try {
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/configure", { method: "POST", body: JSON.stringify(input2) }, session?.token);
        if (generation === accountGeneration && state.activeEventId === input2.eventId) {
          staffManagement = view;
          toast("Staffing is open. Share the event code with your crew.");
        }
      } catch (error) {
        if (generation === accountGeneration) staffManagementError = error.message;
      } finally {
        if (generation === accountGeneration) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function claimStaffRole(roleId) {
      if (staffBusy || !staffPreview?.configured || !staffDay) return;
      const code = staffPreview.code, day = staffDay, generation = accountGeneration, key = [code, day, roleId].join("/");
      if (staffRoleRequest?.key !== key) staffRoleRequest = { key, requestId: crypto.randomUUID() };
      const requestId = staffRoleRequest.requestId;
      staffBusy = true;
      staffError = "";
      renderStaffJoin();
      try {
        const position = await Geolocation2.getCurrentPosition({ enableHighAccuracy: true, timeout: 15e3, maximumAge: 0 });
        const location2 = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp };
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/claim", { method: "POST", body: JSON.stringify({ code, day, roleId, requestId, location: location2 }) }, session?.token);
        if (generation !== accountGeneration) return;
        staffRoleRequest = null;
        if (staffCode.toUpperCase() === code && staffDay === day) staffPreview = view;
        toast("Role claimed. Work time starts with the event.");
        if (!playerController) void loadStaffMine();
        void refreshRemoteEvents();
      } catch (error) {
        if (generation === accountGeneration) staffError = /permission|denied|location/i.test(error.message) ? "Allow Precise Location and visit the field to claim this role." : error.message;
      } finally {
        if (generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    async function leaveStaffRole(shiftId) {
      if (staffBusy) return;
      const generation = accountGeneration, code = staffPreview?.code, day = staffDay;
      staffBusy = true;
      staffError = "";
      renderStaffJoin();
      try {
        const session = await readSecureSession();
        await authRequest("/api/game-time/player/staff/leave", { method: "POST", body: JSON.stringify({ shiftId }) }, session?.token);
        if (generation !== accountGeneration) return;
        if (code) staffPreview = await authRequest("/api/game-time/player/staff/join?" + new URLSearchParams({ code, day }), {}, session.token);
        if (!playerController) await loadStaffMine();
        toast("Role finished. Earned Paintballs are in your GameTime account.");
      } catch (error) {
        if (generation === accountGeneration) staffError = error.message;
      } finally {
        if (generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    async function loadStaffMine() {
      const generation = accountGeneration;
      try {
        const session = await readSecureSession();
        if (hasMemberSession(session)) {
          const mine = await authRequest("/api/game-time/player/staff/mine", {}, session.token);
          if (generation === accountGeneration) {
            staffMineView = mine;
            if (!modal.open) {
              if (["command-home", "all-events", "event-library", "scrimmage-library"].includes(state.route)) renderCommandHome();
              else if (state.route === "match-control") renderMatchControl();
              else if (state.route === "field-hub") renderFieldHub();
            }
          }
        }
      } catch {
      }
    }
    async function openStaffController() {
      const eventId = staffPreview?.eventId || staffMineView?.active?.eventId;
      if (!eventId) return;
      pendingEventId = eventId;
      await resumeEventHandoff();
    }
    function showFinishStaffDay() {
      if (!staffManagement?.configured || staffManagement.endedAt) return;
      modalBody.innerHTML = `<h2>Finish this staff day?</h2><p>Close the roles for ${escapeHtml(staffManagement.selectedDay)} and add each worker\u2019s earned Paintballs to their GameTime account.</p><div class="button-row"><button class="secondary" value="cancel">BACK</button><button class="primary" type="button" data-action="confirm-finish-staff">FINISH &amp; PAY</button></div>`;
      modal.showModal();
    }
    async function finishStaffDay() {
      if (staffManagementBusy || !staffManagement) return;
      const input2 = { eventId: state.activeEventId, day: staffManagement.selectedDay }, generation = accountGeneration;
      staffManagementBusy = true;
      try {
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/finish", { method: "POST", body: JSON.stringify(input2) }, session?.token);
        if (generation !== accountGeneration) return;
        staffManagement = view;
        modal.close();
        toast("Staff day finished. Earned Paintballs are paid.");
      } catch (error) {
        if (generation === accountGeneration) {
          staffManagementError = error.message;
          modal.close();
        }
      } finally {
        if (generation === accountGeneration) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function resumeEventHandoff() {
      if (!pendingEventId || !staffAuthReady || state.authMode !== "member" || openingEventId) return;
      const eventId = pendingEventId, generation = accountGeneration;
      openingEventId = eventId;
      try {
        const session = await readSecureSession();
        if (!await loadRemoteEvents(session?.token)) throw Error(remoteEventsError || "GameTime could not load this event. Retry the connection.");
        if (generation !== accountGeneration) return;
        const event = state.remoteEvents.find((event2) => event2.id === eventId);
        if (!event) throw Error("This event is not ready for your Controller. Check the GameTime agreement or claim its Controller operator role.");
        pendingEventId = null;
        await activateRemoteEvent(event, { openControl: playerController });
      } catch (error) {
        if (generation === accountGeneration) toast(error.message);
      } finally {
        if (generation === accountGeneration) openingEventId = null;
      }
    }
    function connectionStatusButton() {
      if (state.pendingCreations?.[state.activeEventId]) return '<button type="button" class="companion-sync pending" data-action="publish-event"' + (publishingEvent ? " disabled" : "") + ">" + (publishingEvent ? "SAVING EVENT." : "RETRY SAVE") + "</button>";
      if (state.event?.source !== "PBN") return '<span class="companion-local">On this device</span>';
      const error = state.sync.error || state.sync.conflict;
      return `<button type="button" class="companion-sync${error ? " failed" : state.sync.pending ? " pending" : " saved"}" data-action="${state.sync.conflict ? "review-sync" : "retry-sync"}" aria-label="${state.sync.conflict ? "Review score conflict" : "Check GameTime connection"}">${state.sync.conflict ? "REVIEW SCORE" : error ? "RETRY SAVE" : state.sync.pending ? "SAVING\u2026" : state.sync.lastSync ? "GAMETIME \u2713" : "CONNECTING\u2026"}</button>`;
    }
    function connectionNotice() {
      const creation = state.pendingCreations?.[state.activeEventId];
      if (creation) return `<aside class="companion-notice" role="status"><span>${escapeHtml(creation.error || "Saving this event to GameTime.")}</span><button class="secondary" type="button" data-action="publish-event"${publishingEvent ? " disabled" : ""}>${publishingEvent ? "SAVING." : "RETRY SAVE"}</button></aside>`;
      if (!state.sync.storageError && (state.event?.source !== "PBN" || !state.sync.error && !state.sync.conflict)) return "";
      return `<aside class="companion-notice" role="status"><span>${escapeHtml(state.sync.storageError || state.sync.error || "Review the latest shared score.")}</span>${connectionStatusButton()}</aside>`;
    }
    async function retryControllerSync() {
      if (state.sync.conflict) return reviewSyncConflict();
      await restoreAuthSession();
      if (state.sync.pending || state.sync.inFlight) queueControllerSync();
      else await refreshRemoteEvents();
      if (!modal.open) render();
    }
    async function reviewSyncConflict() {
      const eventId = state.activeEventId, generation = accountGeneration;
      try {
        const session = await readSecureSession(), saved = await authRequest("/api/game-time/player/controller/" + encodeURIComponent(eventId), {}, session?.token);
        if (generation !== accountGeneration || state.activeEventId !== eventId) return;
        captureActiveEventWorkspace();
        conflictPreview = { eventId, generation, saved, local: clone(state.eventWorkspaces[eventId]) };
        const score = (controller) => {
          const match = controller?.activeMatch;
          return match ? `${match.leftTeam} ${match.leftScore} \u2014 ${match.rightScore} ${match.rightTeam}` : "No match started";
        };
        modalBody.innerHTML = `<h2>Review the shared score</h2><p>Another Controller saved a different version. Choose the score to continue with.</p><section class="card"><small>ON THIS DEVICE</small><p>${escapeHtml(score(state.controller))}</p><small>IN GAMETIME</small><p>${escapeHtml(score(saved?.snapshot?.controller))}</p></section><div class="button-row"><button class="primary" type="button" data-action="use-server-score">USE GAMETIME COPY</button>${!saved?.coinResult ? '<button class="secondary" type="button" data-action="use-local-score">USE THIS DEVICE</button>' : ""}<button class="secondary" value="cancel">BACK</button></div>`;
        modal.showModal();
      } catch (error) {
        toast(error.message || "Could not load the shared score. Retry the connection.");
      }
    }
    function resolveSyncConflict(useLocal) {
      const preview = conflictPreview;
      if (!preview || preview.generation !== accountGeneration || preview.eventId !== state.activeEventId) return;
      state.eventWorkspaces[preview.eventId].recovery = clone(preview.local);
      delete state.eventWorkspaces[preview.eventId].recovery.recovery;
      if (!useLocal) {
        const workspace = preview.saved?.snapshot;
        if (!workspace) return toast("The shared event has no saved match. Use the device copy.");
        for (const key of ["league", "event", "divisions", "teams", "fields", "staff", "schedule", "standings", "scheduleDraft", "session"]) if (workspace[key] !== void 0) state[key] = clone(workspace[key]);
        state.controller = normalizeControllerState(clone(workspace.controller));
        if (preview.saved.coinResult) state.event.coinResult = preview.saved.coinResult;
      }
      state.sync = { ...clone(defaultState.sync), revision: preview.saved?.revision ?? 0, lastSync: preview.saved?.savedAt || null, pending: useLocal ? 1 : 0, localVersion: useLocal ? 1 : 0 };
      remoteRevisions.set(preview.eventId, state.sync.revision);
      coinConfirmations.delete(preview.eventId);
      coinConfirming = false;
      conflictPreview = null;
      modal.close();
      save();
      render();
      if (useLocal) queueControllerSync();
    }
    function renderDashboard() {
      if (!controllerMatchesProduct(state.event)) return renderMatchControl();
      const next = nextScheduledMatch();
      const steps = eventSetupSteps().filter((step) => !playerController || step.route !== "staff");
      const complete = steps.filter((step) => step.done).length;
      const nextStep = steps.slice(0, 4).find((step) => !step.done);
      const actionLabel = nextStep ? { "event-settings": "Finish event details", teams: "Add teams & divisions", "schedule-builder": "Build match schedule", "master-schedule": "Review match schedule", fields: "Set up fields & pits" }[nextStep.route] || nextStep.title : next ? "Open Match Controller" : "Review match schedule";
      const actionRoute = nextStep?.route || "master-schedule";
      const publication = state.event.publishedToGameTime ? "Listed in GameTime" : "Private event";
      page(`${topbar(playerController ? "Match setup" : "Event Control", "command-home")}<section class="event-command-hero"><div><span class="eyebrow">${escapeHtml(state.event.date)}</span><h2>${escapeHtml(state.event.name)}</h2><p>${escapeHtml(state.event.venue)}</p><span class="event-publication">${publication}</span></div>
  <div class="event-next-action"><span class="eyebrow">${nextStep ? "NEXT SETUP STEP" : next ? "MATCH CONTROLLER" : "SCHEDULE"}</span><h3>${nextStep ? escapeHtml(actionLabel) : next ? escapeHtml(next.left) + " vs " + escapeHtml(next.right) : "No match is ready yet"}</h3><p>${nextStep ? escapeHtml(nextStep.detail) : next ? escapeHtml(next.field) + " \xB7 " + escapeHtml(next.time) : "Add or review your scheduled matches to continue."}</p><button class="primary" ${!nextStep && next ? 'data-action="run-event"' : `data-route="${actionRoute}"`}>${escapeHtml(actionLabel)} \u203A</button></div></section>
  <div class="readiness-head"><div><h2>Event setup</h2><p>${complete} of ${steps.length} sections complete</p></div></div><div class="readiness-bar" aria-hidden="true"><span style="width:${complete / steps.length * 100}%"></span></div>
  <section class="setup-path" aria-label="Event setup checklist">${steps.filter((step) => !playerController || !["staff"].includes(step.route)).map((step, index) => `<button class="setup-step ${step.done ? "done" : step === nextStep ? "current" : ""}" data-route="${step.route}"><i>${step.done ? "\u2713" : index + 1}</i><span><strong>${step.title}</strong><small>${step.detail}</small></span><b>\u203A</b></button>`).join("")}</section>
  ${playerController ? "" : `<details class="event-tools event-management"><summary>Listing & staff access</summary><div>${state.event.eventType === "Paintball tournament" ? `<button data-route="publishing">${state.event.publishedToGameTime ? "Manage GameTime listing" : "Publish to GameTime"}</button>` : ""}<button data-route="staff">Manage event staff</button></div>${eventCodeControl() || (state.event.source === "PBN" ? "" : '<p class="form-note">Private draft saved on this device.</p>')}${state.event.source === "PBN" ? eventListingControls((state.remoteSetups || []).find((item) => item.id === state.activeEventId), Boolean(listingMutation) || permanentDelete.busy) : deleteResourceButton("LOCAL", state.activeEventId, state.event.name, permanentDelete.busy)}</details>`}
  <details class="event-tools"><summary>Results & event tools</summary><div><button data-route="standings">Scores & standings</button><button data-route="playoffs">Playoffs</button><button data-route="activity">Activity log</button><button data-route="settings">Recovery & connection</button></div></details>`, "command-home", "event-command-screen");
    }
    function eventSetupSteps() {
      const assignedStaff = state.staff.filter((person) => person.name !== "Unassigned").length;
      return [
        { title: "Event details", detail: "Format, dates, venue, and rules", route: "event-settings", done: Boolean(state.event.name && state.event.date && state.event.venue) },
        { title: "Teams & divisions", detail: `${state.teams.length} teams \xB7 ${state.divisions.length} divisions`, route: "teams", done: state.teams.length >= 2 && state.divisions.length >= 1 },
        { title: "Build schedule", detail: state.scheduleDraft.generated ? `${state.schedule.length} matches generated` : "Generate and review match times", route: state.scheduleDraft.generated ? "master-schedule" : "schedule-builder", done: state.scheduleDraft.generated },
        { title: "Fields & pits", detail: `${state.fields.length} fields configured`, route: "fields", done: state.fields.length >= 1 },
        { title: "Staff & broadcast", detail: state.staff.length > 0 && assignedStaff === state.staff.length ? "All roles assigned" : state.staff.length ? `${state.staff.length - assignedStaff} roles need attention` : "No staff assigned", route: "staff", done: state.staff.length > 0 && assignedStaff === state.staff.length },
        { title: "GameTime listing", detail: state.event.publishedToGameTime ? "Published for signups and the map" : "Publish for registration, or keep the event private", route: "publishing", done: Boolean(state.event.publishedToGameTime) }
      ];
    }
    function menu(target, count, title, text) {
      return `<button class="menu-card" data-route="${target}"><span class="count">${count}</span><strong>${title}</strong><small>${text}</small></button>`;
    }
    function optionMarkup(options3, value) {
      const selected = String(value ?? "");
      const choices = selected && !options3.some(([key]) => String(key) === selected) ? [[selected, selected], ...options3] : options3;
      return choices.map(([key, label]) => `<option value="${escapeHtml(key)}" ${String(key) === selected ? "selected" : ""}>${escapeHtml(label)}</option>`).join("");
    }
    function selectField(id, label, options3, value) {
      return `<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${id}">${optionMarkup(options3, value)}</select></div>`;
    }
    function tournamentTimingFields(prefix, terms = {}) {
      return `<div class="field setup-full"><h3>Match rules</h3><p class="muted">The Controller uses these clocks. Schedule slots reserve playing time plus turnaround; stopped-clock games may finish later.</p></div>${[
        ["MatchMinutes", "Match clock (minutes)", 1, 180, terms.matchMinutes ?? 10],
        ["BreakSeconds", "Between-point break (seconds)", 10, 1800, terms.breakSeconds ?? 120],
        ["BetweenMatchesSeconds", "Between-match break (seconds)", 0, 3600, terms.betweenMatchesSeconds ?? 300],
        ["TimeoutSeconds", "Team timeout (seconds)", 10, 600, terms.timeoutSeconds ?? 60],
        ["TimeoutsPerTeam", "Timeouts per team per match", 0, 5, terms.timeoutsPerTeam ?? 1]
      ].map(([key, label, min, max, value]) => `<div class="field"><label for="${prefix + key}">${label}</label><input type="number" id="${prefix + key}" name="${prefix + key}" min="${min}" max="${max}" step="1" value="${value}" required></div>`).join("")}<div class="field"><label for="${prefix}MercyRuleLead">Mercy rule \u2014 point lead (optional)</label><input type="number" id="${prefix}MercyRuleLead" name="${prefix}MercyRuleLead" min="1" max="1000" step="1" placeholder="No mercy rule" value="${escapeHtml(terms.mercyRuleLead ?? "")}"><small>End the match when either team leads by this many points. Leave blank to disable.</small></div>`;
    }
    function readTournamentTiming(prefix) {
      return { mode: "TIMED", matchMinutes: Number($("#" + prefix + "MatchMinutes").value), breakSeconds: Number($("#" + prefix + "BreakSeconds").value), betweenMatchesSeconds: Number($("#" + prefix + "BetweenMatchesSeconds").value), timeoutSeconds: Number($("#" + prefix + "TimeoutSeconds").value), timeoutsPerTeam: Number($("#" + prefix + "TimeoutsPerTeam").value), mercyRuleLead: parseMercyRuleLead($("#" + prefix + "MercyRuleLead").value) };
    }
    function numberOptions(min, max, label) {
      return Array.from({ length: max - min + 1 }, (_, index) => {
        const value = min + index;
        return [value, label(value)];
      });
    }
    function venueOptions(region, current) {
      const options3 = /* @__PURE__ */ new Map();
      const add = (name, label = name) => {
        if (typeof name === "string" && name.trim() && !options3.has(name.toLowerCase())) options3.set(name.toLowerCase(), [name, label]);
      };
      add(current);
      for (const field of venueDirectory) {
        if (region && field.region !== region) continue;
        const location2 = [field.city, field.region].filter(Boolean).join(", ");
        add(field.name, location2 ? `${field.name} \xB7 ${location2}` : field.name);
      }
      if (!region) {
        for (const event of state.remoteEvents) add(event.venue);
        add(defaultState.event.venue);
        add("Local practice");
      }
      return [["", "Choose a venue"], ...options3.values(), [OTHER_VENUE, "Other venue\u2026"]];
    }
    function refreshVenueOptions(regionChanged = false) {
      const venue = $("#eventVenue");
      const region = $("#venueRegion");
      if (!venue || !region || venue.matches(":disabled")) return;
      const regions = [...new Set(venueDirectory.map((field) => field.region).filter(Boolean))].sort();
      region.innerHTML = optionMarkup([["", "All regions"], ...regions.map((name) => [name, name])], region.value);
      region.closest(".field").hidden = !regions.length;
      const selected = venue.value;
      const current = state.event.venue;
      const options3 = venueOptions(region.value, current);
      const stillListed = options3.some(([value]) => value === selected);
      venue.innerHTML = optionMarkup(options3, regionChanged && !stillListed ? "" : selected);
      updateCustomVenue(venue);
    }
    function updateCustomVenue(venue) {
      const custom = $("#customVenue");
      if (!custom) return;
      const show = venue.value === OTHER_VENUE;
      custom.closest(".field").hidden = !show;
      custom.disabled = !show;
      custom.required = show;
    }
    async function loadVenueDirectory() {
      if (state.authMode !== "member") return;
      if (venueDirectoryRequest) return venueDirectoryRequest;
      venueDirectoryRequest = (async () => {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to load GameTime fields.");
        const fields = await authRequest("/api/game-time/player/fields", {}, session.token);
        venueDirectory = fields.filter((field) => typeof field.name === "string" && field.name.trim()).map((field) => ({ id: field.id, name: field.name.trim(), city: field.city, region: field.state })).sort((a, b) => a.name.localeCompare(b.name));
        try {
          localStorage.setItem(VENUE_DIRECTORY_KEY, JSON.stringify(venueDirectory));
        } catch {
        }
        refreshVenueOptions();
        refreshScrimmageVenues();
      })().catch((error) => {
        toast(error.message || "Could not load fields. Retry when connected.");
      }).finally(() => {
        venueDirectoryRequest = null;
      });
      return venueDirectoryRequest;
    }
    function refreshScrimmageVenues() {
      const select2 = $("#scrimmageVenue");
      if (select2) select2.innerHTML = optionMarkup([["", "Practice on this device"], ...venueDirectory.filter((field) => field.id).map((field) => [field.id, [field.name, field.city, field.region].filter(Boolean).join(" - ")])], select2.value);
    }
    function updateEventPointLimit(format2) {
      const limit = $("#eventPointLimit");
      limit.closest(".field").hidden = format2 !== "Race-to";
    }
    function renderEventSettings() {
      const event = state.event;
      const dates = eventDates(event);
      const format2 = scoringPreset(event.format);
      const locked = eventSettingsLocked(event);
      const singleDay = event.eventType === "Paintball scrimmage" || event.source === "local" && state.session?.type === "scrimmage";
      const presets = singleDay ? SCORING_PRESETS.slice(0, 2) : SCORING_PRESETS;
      const sessionLimit = state.session?.eventId === event.id ? state.session.pointLimit : null;
      const pointLimit = event.pointLimit || sessionLimit || String(event.format || "").match(/-([1-7])$/)?.[1] || 3;
      const notice = locked ? "These details come from the confirmed match rules." : event.source === "PBN" ? "Changes apply to the Controller\u2019s event settings." : "";
      page(`${topbar("Event Settings")}
    <form id="eventSettingsForm" class="card">
      ${notice ? `<p class="form-note muted">${notice}</p>` : ""}
      <fieldset class="field-grid" ${locked ? "disabled" : ""}>
        <div class="field"><label for="eventName">Event name</label><input id="eventName" name="eventName" value="${escapeHtml(event.name)}" maxlength="100" required></div>
        <div class="field"><label for="eventStartDate">${dates.endDate && dates.endDate !== dates.startDate ? "Start date" : "Date"}</label><input id="eventStartDate" name="eventStartDate" type="date" value="${escapeHtml(dates.startDate)}" required></div>
        ${singleDay && (!dates.endDate || dates.endDate === dates.startDate) ? "" : `<div class="field"><label for="eventEndDate">End date (optional)</label><input id="eventEndDate" name="eventEndDate" type="date" min="${escapeHtml(dates.startDate)}" value="${escapeHtml(dates.endDate === dates.startDate ? "" : dates.endDate)}"></div>`}
        ${locked ? "" : `<div class="field" hidden><label for="venueRegion">Venue region</label><select id="venueRegion"><option value="">All regions</option></select></div>`}
        <div class="field"><label for="eventVenue">Venue</label><select id="eventVenue" name="eventVenue" required>${optionMarkup(locked ? [[event.venue, event.venue]] : venueOptions("", event.venue), event.venue)}</select></div>
        <div class="field" hidden><label for="customVenue">Venue name</label><input id="customVenue" name="customVenue" maxlength="160" disabled></div>
        ${selectField("eventFormat", "Scoring preset", [["", "Choose a preset"], ...presets], format2)}
        ${selectField("eventPointLimit", "Race-to points", numberOptions(1, 7, (n) => `${n} ${n === 1 ? "point" : "points"}`), pointLimit)}
        ${event.eventType === "Paintball tournament" ? tournamentTimingFields("event", event.matchTerms || {}) : ""}
      </fieldset>
      ${locked ? "" : `<button class="primary wide form-save" type="submit">SAVE CHANGES</button>`}
    </form>`, "settings");
      updateEventPointLimit(format2);
      if (!locked) {
        refreshVenueOptions();
        loadVenueDirectory();
      }
    }
    function saveEventSettings(form) {
      if (eventSettingsLocked(state.event)) return;
      const data = new FormData(form);
      const name = data.get("eventName").trim();
      const startDate = data.get("eventStartDate");
      const endDate = data.get("eventEndDate") || startDate;
      const venue = data.get("eventVenue") === OTHER_VENUE ? data.get("customVenue").trim() : data.get("eventVenue");
      const format2 = data.get("eventFormat");
      if (!name || !venue || !format2) return toast("Enter a name and choose a venue and scoring preset.");
      const startTime = eventDates(state.event).startTime;
      const pointLimit = format2 === "Race-to" ? data.get("eventPointLimit") : "";
      let settings;
      try {
        settings = { name, startDate, endDate, startTime, venue, format: format2, pointLimit, ...state.event.eventType === "Paintball tournament" ? { matchTerms: readTournamentTiming("event") } : {} };
      } catch (error) {
        return toast(error.message);
      }
      if (settings.matchTerms && state.controller.matchTerms) state.controller.matchTerms.mercyRuleLead = settings.matchTerms.mercyRuleLead;
      if (settings.matchTerms) state.scheduleDraft.matchMinutes = Math.ceil(settings.matchTerms.matchMinutes + settings.matchTerms.betweenMatchesSeconds / 60);
      settings.fieldId = venueDirectory.find((field) => field.name === venue)?.id || null;
      Object.assign(state.event, settings, { date: remoteEventDateLabel(settings) });
      if (state.event.source === "PBN") state.event.controllerSettings = { ...settings, updatedAt: now() };
      if (state.session?.eventId === state.event.id) Object.assign(state.session, { label: name, format: format2, pointLimit });
      logAction("EVENT_SETTINGS_UPDATED");
      renderEventSettings();
      toast("Controller event settings saved.");
    }
    function renderScheduleBuilder() {
      const d = state.scheduleDraft;
      page(`${topbar("Schedule Builder")}<div class="steps">${[1, 2, 3, 4].map((n) => `<i class="${n <= d.step ? "on" : ""}"></i>`).join("")}</div><form id="scheduleBuilderForm" class="card"><span class="eyebrow">STEP ${d.step} OF 4</span>${scheduleStep(d)}<div class="button-row">${d.step > 1 ? `<button class="secondary" type="button" data-action="schedule-back">BACK</button>` : ""}<button class="primary" type="submit">${d.step === 4 ? "GENERATE SCHEDULE" : "CONTINUE"}</button></div></form>`, "master-schedule");
      if (d.step === 3) updateScheduleBreakTime($("#draftBreaks").value);
    }
    function scheduleStep(d) {
      if (d.step === 1) return `<h2>Event structure</h2><div class="field-grid">
    ${selectField("draftDays", "Event days", numberOptions(1, 31, (n) => `${n} ${n === 1 ? "day" : "days"}`), d.days)}
    ${selectField("draftFields", "Active fields", numberOptions(0, 32, (n) => n === 0 ? "None configured" : `${n} ${n === 1 ? "field" : "fields"}`), d.fields)}
  </div>`;
      if (d.step === 2) return `<h2>Match timing</h2><div class="field-grid">
    <div class="field"><label for="draftStart">First match</label><input id="draftStart" name="draftStart" type="time" value="${escapeHtml(d.start)}" required></div>
    ${selectField("draftMinutes", "Minutes per slot", numberOptions(1, 180, (n) => `${n} ${n === 1 ? "minute" : "minutes"}`), d.matchMinutes)}
  </div>`;
      if (d.step === 3) {
        const savedBreak = String(d.breaks || "").match(/^(.+) at (\d{2}:\d{2})$/);
        const breakKind = BREAK_OPTIONS.some(([kind]) => kind === savedBreak?.[1]) ? savedBreak[1] : d.breaks;
        return `<h2>Constraints</h2><div class="field-grid">
      ${selectField("draftBreaks", "Required break", BREAK_OPTIONS, breakKind)}
      <div class="field"><label for="draftBreakTime">Break time</label><input id="draftBreakTime" name="draftBreakTime" type="time" value="${escapeHtml(savedBreak?.[2] || "12:00")}"></div>
      ${selectField("draftBreakMinutes", "Break duration", Array.from({ length: 36 }, (_, i) => [(i + 1) * 5, `${(i + 1) * 5} minutes`]), d.breakMinutes || 30)}
      ${selectField("draftRest", "Rest protection", numberOptions(0, 10, (n) => n === 0 ? "No minimum rest" : `Minimum ${n} match ${n === 1 ? "slot" : "slots"}`), d.restSlots ?? 1)}
    </div>`;
      }
      const rest = d.restSlots ?? 1;
      return `<h2>Review schedule settings</h2><div class="list">
    <div class="list-row"><div><strong>Field capacity</strong><small>${escapeHtml(d.fields)} fields across ${escapeHtml(d.days)} days</small></div></div>
    <div class="list-row"><div><strong>Match timing</strong><small>Starts at ${escapeHtml(d.start)} \xB7 ${escapeHtml(d.matchMinutes)} minutes per slot</small></div></div>
    <div class="list-row"><div><strong>Breaks and rest</strong><small>${escapeHtml(d.breaks || "No required break")} \xB7 ${rest ? `Minimum ${escapeHtml(rest)} match ${rest === 1 ? "slot" : "slots"} between matches` : "No minimum rest"}</small></div></div>
  </div>`;
    }
    function updateScheduleBreakTime(kind) {
      const time = $("#draftBreakTime");
      const show = kind !== "" && BREAK_OPTIONS.some(([value]) => value === kind);
      time.closest(".field").hidden = !show;
      time.disabled = !show;
      time.required = show;
      const duration = $("#draftBreakMinutes");
      if (duration) {
        duration.disabled = !show;
        duration.closest(".field").hidden = !show;
      }
    }
    function saveScheduleStep(form) {
      const data = new FormData(form);
      const draft = state.scheduleDraft;
      if (draft.step === 1) {
        draft.days = Number(data.get("draftDays"));
        draft.fields = Number(data.get("draftFields"));
      } else if (draft.step === 2) {
        draft.start = data.get("draftStart") || draft.start;
        draft.matchMinutes = Number(data.get("draftMinutes"));
      } else if (draft.step === 3) {
        const kind = data.get("draftBreaks");
        const time = data.get("draftBreakTime");
        draft.breaks = time ? `${kind} at ${time}` : kind;
        draft.restSlots = Number(data.get("draftRest"));
        draft.breakMinutes = Number(data.get("draftBreakMinutes") || 30);
      }
      draft.updatedAt = now();
      if (state.event?.source === "PBN") {
        state.sync.pending = 1;
        state.sync.localVersion = (state.sync.localVersion || 0) + 1;
        save();
      }
      queueControllerSync();
    }
    function advanceScheduleBuilder(form) {
      saveScheduleStep(form);
      const draft = state.scheduleDraft;
      if (draft.step === 4) {
        if (eventSettingsLocked(state.event)) return toast("Agreed scrimmage and challenge schedules are managed in GameTime.");
        if (state.session?.active || Object.keys(completedMatches(state.controller)).length) return toast("Finish or clear the active tournament before rebuilding its schedule.");
        const fields = Array.from({ length: draft.fields }, (_, i) => state.fields[i] || { id: `${state.event.id}-field-${i + 1}`, name: `Field ${i + 1}`, pitLeft: "Pit 1", pitRight: "Pit 2" });
        let schedule;
        try {
          schedule = scheduleTournament({ pairs: state.schedule, fields, startDate: state.event.startDate, days: draft.days, start: draft.start, slotMinutes: draft.matchMinutes, restSlots: draft.restSlots ?? 1, breakAt: String(draft.breaks || "").match(/ at (\d{2}:\d{2})$/)?.[1] || "", breakMinutes: draft.breakMinutes || 30 });
        } catch (error) {
          return toast(error.message);
        }
        state.schedule = schedule;
        state.fields = fields;
        draft.published = false;
        state.event.endDate = new Date(Date.parse(state.event.startDate + "T00:00:00Z") + (draft.days - 1) * 864e5).toISOString().slice(0, 10);
        state.event.date = remoteEventDateLabel(state.event);
        draft.generated = true;
        draft.version += 1;
        logAction("SCHEDULE_GENERATED", { version: draft.version });
        return route("master-schedule");
      }
      draft.step += 1;
      save();
      renderScheduleBuilder();
    }
    function renderMasterSchedule() {
      page(`${topbar("Master Schedule")}<section class="card"><div class="section-title" style="margin-top:0"><h2>Schedule v${state.scheduleDraft.version}</h2><span class="status ${state.scheduleDraft.published ? "good" : "warn"}">${state.scheduleDraft.published ? "PUBLISHED" : "DRAFT"}</span></div><div class="list">${state.schedule.map(matchRow).join("")}</div><div class="button-row"><button class="secondary" data-route="schedule-builder">EDIT VERSION</button><button class="primary" data-action="publish-schedule">PUBLISH</button></div></section>`, "master-schedule");
    }
    function matchRow(m) {
      return `<div class="list-row"><div><strong>${escapeHtml(m.left)} vs ${escapeHtml(m.right)}</strong><small>${escapeHtml(m.time)} \xB7 ${escapeHtml(m.field)}</small></div><span class="status">${escapeHtml(m.status)}</span></div>`;
    }
    function controllerEditingLocked() {
      return !controllerMatchesProduct(state.event) || Boolean(state.event?.privateShowcase && state.event?.showcaseMode === "GAMETIME" || state.event?.coinResult || coinConfirming || state.sync.conflict || publishingEvent && state.pendingCreations?.[state.activeEventId]);
    }
    function currentDeckStyle() {
      return controllerDeckStyle(state.event?.matchTerms?.deckStyle || state.event?.deckStyle || state.session?.deckStyle, Boolean(state.controller.inactiveMatch));
    }
    function controllerStatus(controller) {
      if (controller.pointDraftError) return controller.pointDraftError;
      return {
        READY: "Ready to start",
        POINT_LIVE: "Point in play",
        GAME_PAUSED: "Game paused",
        BREAK_RUNNING: "Break running",
        BREAK_PAUSED: "Break paused",
        POINT_STOPPED_WAITING_DECISION: "Point review",
        POINT_CONFIRMED: "Point saved",
        MATCH_COMPLETE: "Match complete"
      }[controller.phase] || "Clock stopped";
    }
    let pointSelection = null;
    function renderController() {
      if (!controllerMatchesProduct(state.event)) return renderMatchControl();
      if (!state.controller?.activeMatch) {
        page(topbar("Live Controller", "event-dashboard") + '<section class="card empty"><h2>No match is ready</h2><p>This event has no scheduled teams yet. Add teams and build its schedule before opening the controller.</p></section>', "event-dashboard");
        return;
      }
      state.controller = normalizeControllerState(state.controller);
      if (state.controller.phase === "POINT_CONFIRMED" && !controllerEditingLocked()) finalizePointDecision(false);
      const c = state.controller;
      const match = c.activeMatch;
      const pending = c.phase === "POINT_STOPPED_WAITING_DECISION";
      const locked = controllerEditingLocked();
      if (!pending || pointSelection?.id !== c.pointDraft?.id) pointSelection = null;
      const kind = c.pointDraft?.kind;
      const correcting = ["READY", "BREAK_PAUSED", "GAME_PAUSED", "MATCH_COMPLETE"].includes(c.phase);
      const scoreEnabled = !locked && !c.pointDraftError && correcting;
      const visibleScore = (side) => {
        try {
          return previewPointScore(c, side);
        } catch {
          return scoreForPhysical(side);
        }
      };
      const next = currentDeckStyle() === "split" ? c.inactiveMatch : null;
      const field = state.fields.find((item) => item.name === state.schedule.find((item2) => item2.id === match.id)?.field) || state.fields[0];
      const terms = c.matchTerms || state.event?.matchTerms;
      const raceTo = terms?.mode === "RACE_TO" ? terms.raceTo : null;
      const timeoutsLeft = (id) => Math.max(0, (terms?.timeoutsPerTeam || 0) - (c.timeoutsUsed?.[id] || 0));
      const view = {
        active: {
          label: "Game " + match.gameNumber,
          leftName: match.leftTeam,
          rightName: match.rightTeam,
          leftScore: match.leftScore,
          leftStartingEnd: startingEnd(match, "left"),
          leftTimeouts: timeoutsLeft(match.leftTeamId),
          rightScore: match.rightScore,
          rightStartingEnd: startingEnd(match, "right"),
          rightTimeouts: timeoutsLeft(match.rightTeamId),
          pitLeft: field?.pitLeft || "Pit 1",
          pitRight: field?.pitRight || "Pit 2",
          gameClock: raceTo && !c.regulationClock ? "Untimed" : formatMs(c.gameMs),
          raceTo,
          breakClock: formatMs(c.phase === "POINT_LIVE" || c.phase === "GAME_PAUSED" ? c.nextBreakMs ?? c.breakDefaultMs : c.breakMs),
          status: controllerStatus(c)
        },
        inactive: next ? {
          label: "Game " + next.gameNumber,
          finishReason: next.finishReason,
          complete: !!next.complete,
          leftName: next.leftTeam,
          rightName: next.rightTeam,
          leftScore: next.leftScore,
          rightScore: next.rightScore,
          clock: raceTo && !c.regulationClock ? "Untimed" : formatMs(next.gameMs)
        } : null,
        title: playerController ? "Match Controller" : "Event Controller",
        fieldConnections: !playerController,
        phase: c.phase,
        towelEnabled: !locked && c.phase === "POINT_LIVE",
        towelNotice: pending && c.lastTowel?.pointId === c.pointDraft?.id ? "TOWEL \u2014 " + c.lastTowel.teamName + ". Referee: decide the point below." : "",
        selectedType: kind,
        selectedTeam: pointSelection?.side || null,
        baseEnabled: !locked && ["POINT_LIVE", "GAME_PAUSED"].includes(c.phase),
        pauseEnabled: !locked && ["POINT_LIVE", "GAME_PAUSED", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase),
        paused: c.phase === "GAME_PAUSED" || c.phase === "BREAK_PAUSED",
        scoreEnabled,
        typeEnabled: !locked && pending && !c.pointDraftError,
        startBreakEnabled: !locked && c.phase === "READY",
        startBreakLabel: "Start",
        undoEnabled: !locked && c.undoStack.length > 0,
        breakEditable: !locked && !(state.event?.coinChallenge && c.phase === "MATCH_COMPLETE"),
        breakWarning: isFinalBreakCountdown(c.breakMs),
        scoreMinusLeftEnabled: scoreEnabled && match.leftScore > 0,
        scoreMinusRightEnabled: scoreEnabled && match.rightScore > 0,
        settled: locked,
        eventCode: state.event?.canViewEventCode === true ? state.event.eventCode || null : null,
        syncMarkup: connectionStatusButton() + (state.event?.privateShowcase ? '<div class="showcase-operator"><strong>PRIVATE SHOWCASE \xB7 ' + (state.event.showcaseMode === "CONTROLLER" ? "Teams simulated" : state.event.showcaseMode === "GAMETIME" ? "Controller simulated in GameTime" : "Simulation off") + '</strong><button type="button" data-action="showcase-controller">SHOWCASE THIS CONTROLLER</button><small>Simulated captains call timeouts between points and towel during live play. Referee decisions remain yours.</small></div>' : ""),
        timeoutEnabled: !controllerEditingLocked() && ["READY", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase) && c.breakMs >= 1e4 && Boolean(terms?.timeoutsPerTeam),
        hasTimeouts: Boolean(c.matchTerms || state.event.matchTerms),
        hasEventTools: state.session?.type === "event" || Boolean(state.event?.matchTerms),
        completionMarkup: c.phase === "MATCH_COMPLETE" ? controllerCompletionPanel() : ""
      };
      page(renderControllerView(view), null, "controller-screen arena-screen");
      startFrame();
    }
    function scoreForPhysical(side, match = state.controller.activeMatch) {
      const teamId2 = side === "left" ? match.leftPhysicalTeamId : match.rightPhysicalTeamId;
      return teamId2 === match.leftTeamId ? match.leftScore : match.rightScore;
    }
    function controllerCompletionPanel() {
      const result = state.event?.coinResult;
      const controls = !state.event?.coinChallenge ? `<p>${state.event.source !== "PBN" ? "Final score saved on this device." : state.sync.error || state.sync.pending ? "Final score is saved on this device and waiting to reach GameTime." : "Final score saved to GameTime."}</p>` : result === "SETTLED" ? "<p>Official result saved. Paintballs settled.</p>" : result === "REVIEW" ? "<p>Official result saved. Awaiting review.</p>" : `<button type="button" class="primary wide" data-action="confirm-coin-result"${coinConfirming || state.sync.conflict ? " disabled" : ""}>${coinConfirming ? "Confirming." : "Confirm final score"}</button>`;
      const next = nextScheduledMatch();
      return `<section class="arena-result"><h3>${state.controller.activeMatch.finishReason === "MERCY_RULE" ? "Mercy rule \xB7 final score" : "Match complete"}</h3><p>Final score ${state.controller.activeMatch.leftScore} - ${state.controller.activeMatch.rightScore}</p>${controls}${next && !state.event.coinChallenge ? `<button type="button" class="primary wide" data-action="next-match">NEXT: ${escapeHtml(next.left)} vs ${escapeHtml(next.right)}</button>` : ""}<a class="companion-return" href="https://www.pbnetwork.tv/game-time">BACK TO GAMETIME</a></section>`;
    }
    function showControllerTools() {
      const c = state.controller;
      const terms = state.controller?.matchTerms || state.event?.matchTerms;
      const betweenPoints = ["READY", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase);
      const timeouts = terms ? '<section class="controller-card"><h3>Team timeouts</h3><div class="button-row">' + ["left", "right"].map((side) => {
        const id = side === "left" ? c.activeMatch.leftPhysicalTeamId : c.activeMatch.rightPhysicalTeamId;
        const name = side === "left" ? c.activeMatch.leftPhysicalTeam : c.activeMatch.rightPhysicalTeam;
        const remaining = Math.max(0, terms.timeoutsPerTeam - (c.timeoutsUsed?.[id] || 0));
        return '<button type="button" class="secondary" data-action="team-timeout" data-side="' + side + '"' + (!betweenPoints || c.breakMs < 1e4 || !remaining || controllerEditingLocked() ? " disabled" : "") + ">" + escapeHtml(name) + " \xB7 " + remaining + " left</button>";
      }).join("") + "</div></section>" : "";
      const mercy = mercyRuleLead(state.event);
      const rules2 = terms ? `<section class="controller-card"><h3>Match rules</h3><p>${mercy === null ? "Mercy rule: off" : "Mercy rule: " + mercy + "-point lead"}</p><p>${terms.mode === "TIMED" ? `${escapeHtml(terms.matchMinutes)} minute match clock` : `Race to ${escapeHtml(terms.raceTo)}`} \xB7 ${escapeHtml(terms.breakSeconds)}s between points</p><p>${escapeHtml(terms.timeoutsPerTeam)} timeout(s) per team \xB7 ${escapeHtml(terms.timeoutSeconds)}s each</p>${terms.betweenMatchesSeconds != null ? `<p>${escapeHtml(terms.betweenMatchesSeconds)}s between matches</p>` : ""}${terms.equipment ? `<p>${escapeHtml(terms.equipment)} \xB7 ${escapeHtml(terms.fieldType)}</p>` : ""}${terms.penaltyRules ? `<p>${escapeHtml(terms.penaltyRules)}</p>` : ""}</section>` : mercy !== null ? `<section class="controller-card"><h3>Match rules</h3><p>Mercy rule: ${mercy}-point lead</p></section>` : "";
      const upcoming = state.schedule.filter((match) => match.id !== c.activeMatch.id && !completedMatches(c)[match.id]).slice(0, 5);
      const schedule = upcoming.length ? '<section class="controller-card"><h3>Next up</h3>' + upcoming.map((match) => '<div class="list-row"><div><strong>' + escapeHtml(match.left) + " vs " + escapeHtml(match.right) + "</strong><small>" + escapeHtml(match.time) + " \xB7 " + escapeHtml(match.field) + "</small></div></div>").join("") + "</section>" : "";
      modalBody.innerHTML = "<h2>Event tools</h2>" + eventCodeControl() + timeouts + rules2 + schedule + '<div class="button-row"><button type="button" class="secondary" data-route="event-dashboard">Event setup</button><button type="button" class="secondary" data-route="master-schedule">Full schedule</button><button type="button" class="secondary" data-route="standings">Standings</button></div>';
      modal.showModal();
    }
    function renderStandings() {
      page(`${topbar("Scores & Standings")}<section class="card"><span class="eyebrow">${escapeHtml(state.event.format || "EVENT")} \xB7 EVENT ID ${escapeHtml(state.activeEventId || state.event.id)}</span><div class="list">${state.standings.length ? state.standings.map((s2, i) => `<div class="list-row"><strong style="width:22px">${i + 1}</strong><div><strong>${escapeHtml(s2.team)}</strong><small>${s2.w} W \xB7 ${s2.l} L</small></div><span class="status ${i < 2 ? "good" : ""}">${s2.diff >= 0 ? "+" : ""}${s2.diff}</span></div>`).join("") : `<div class="empty">No scores have been recorded for this event.</div>`}</div></section>`, "event-dashboard");
    }
    function renderPlayoffs() {
      const teams = state.standings.slice(0, 4).map((standing) => standing.team);
      const bracket = teams.length >= 4 ? `<h2>Semifinals</h2><div class="list"><div class="list-row"><div><strong>1 ${escapeHtml(teams[0])} vs 4 ${escapeHtml(teams[3])}</strong><small>Projected from this event's standings</small></div></div><div class="list-row"><div><strong>2 ${escapeHtml(teams[1])} vs 3 ${escapeHtml(teams[2])}</strong><small>Projected from this event's standings</small></div></div></div>` : `<div class="empty">This event does not have enough results to project playoffs.</div>`;
      page(`${topbar("Playoffs")}<section class="card"><span class="eyebrow">PROJECTED \xB7 NOT OFFICIAL</span>${bracket}</section>`, "event-dashboard");
    }
    function renderTeams() {
      const tournament = state.event.eventType !== "Paintball scrimmage" && !state.event.coinChallenge && !eventSettingsLocked(state.event);
      page(`${topbar("Teams")}<div class="list">${state.teams.map((team, index) => `<div class="list-row"><strong>${index + 1}</strong><div><strong>${escapeHtml(team)}</strong></div></div>`).join("")}</div>${tournament ? '<button class="primary wide" data-action="edit-tournament-draw">EDIT TEAMS & MATCH DRAW</button>' : '<p class="form-note">Teams and rules are agreed in GameTime.</p>'}`, "event-dashboard");
    }
    function tournamentDrawLocked() {
      return state.session?.active || Object.keys(completedMatches(state.controller)).length || eventSettingsLocked(state.event) || state.event.coinChallenge || state.event.eventType === "Paintball scrimmage";
    }
    function showTournamentDraw() {
      if (tournamentDrawLocked()) return toast("The draw is locked after play starts. Agreed scrimmage and challenge rules are managed in GameTime.");
      const divisions = state.divisions.length ? state.divisions : [{ id: "open", name: "Open", teamNames: state.teams }];
      modalBody.innerHTML = `<h2>Teams & match draw</h2><p>Build each division from its registered teams. Saving schedules every configured division together, with field capacity and rest protection.</p>${selectField("drawDivision", "Division", divisions.map((d) => [d.id, d.name]), divisions[0].id)}<div class="field"><label for="drawTeams">One team per line</label><textarea id="drawTeams" rows="8" maxlength="5184" required>${escapeHtml((divisions[0].teamNames || state.teams).join("\n"))}</textarea></div>${selectField("drawFormat", "Draw", [["ROUND_ROBIN", "Round robin"], ["OPENING_ROUND", "Opening bracket pairs \u2014 list in match order"]], state.event.draw || "ROUND_ROBIN")}${state.event.source === "PBN" ? '<button type="button" class="secondary wide" data-action="load-registered-teams">LOAD REGISTERED TEAMS FROM GAMETIME</button>' : ""}<p id="drawStatus" role="status"></p><button class="primary wide" type="button" data-action="save-tournament-draw">BUILD MATCH DRAW</button>`;
      modalBody.dataset.drawEvent = state.activeEventId;
      modalBody.dataset.drawDivision = divisions[0].id;
      modalBody.dataset.divisionDrafts = "{}";
      modal.querySelector(".close").formNoValidate = true;
      modal.showModal();
    }
    async function loadRegisteredTeams() {
      const id = state.activeEventId, generation = accountGeneration;
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to load entries.");
        const entries = await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(id) + "/registrations", {}, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id || !modal.open || modalBody.dataset.drawEvent !== id || !$("#drawTeams")) return;
        const registered = entries.entries.filter((entry) => entry.kind === "TEAM" && (!entry.divisionId || entry.divisionId === modalBody.dataset.drawDivision));
        const names = registered.map((entry) => entry.name);
        modalBody.dataset.registeredEntries = JSON.stringify(registered);
        if (!names.length) throw Error("No teams have registered yet. You can still paste your existing team list.");
        $("#drawTeams").value = names.join("\n");
        $("#drawStatus").textContent = new Set(names.map((name) => name.toLowerCase())).size !== names.length ? "Some teams share a name. Distinguish them in this list before building." : `${names.length} registered teams loaded. Review them, then build the match draw.`;
      } catch (error) {
        if (generation === accountGeneration && state.activeEventId === id && $("#drawStatus")) $("#drawStatus").textContent = error.message;
      }
    }
    function saveTournamentDraw() {
      if (tournamentDrawLocked() || modalBody.dataset.drawEvent !== state.activeEventId) return toast("This match draw is no longer editable.");
      const teams = $("#drawTeams").value.split(/\r?\n/).map((team) => team.trim()).filter(Boolean), draw = $("#drawFormat").value, d = state.scheduleDraft;
      try {
        const selected = modalBody.dataset.drawDivision;
        const divisions = state.divisions.length ? state.divisions : [{ id: selected, name: "Open", teamNames: state.teams }];
        const updated = divisions.map((division, i) => ({ ...division, ...division.id === selected && modalBody.dataset.registeredEntries ? { registeredEntries: JSON.parse(modalBody.dataset.registeredEntries) } : {}, teamNames: division.id === selected ? teams : division.teamNames || (i === 0 ? state.teams : []) }));
        const pairs = updated.flatMap((division) => division.teamNames.length ? tournamentPairings(division.teamNames, state.activeEventId + "-" + division.id, draw).map((pair) => ({ ...pair, eventId: state.activeEventId, divisionId: division.id, leftEntryId: division.registeredEntries?.find((e) => e.name === pair.left)?.id ?? null, rightEntryId: division.registeredEntries?.find((e) => e.name === pair.right)?.id ?? null })) : []);
        const schedule = scheduleTournament({ pairs, fields: state.fields, startDate: state.event.startDate, days: d.days || 1, start: d.start || state.event.startTime, slotMinutes: d.matchMinutes || 20, restSlots: d.restSlots ?? 1, breakAt: String(d.breaks || "").match(/ at (\d{2}:\d{2})$/)?.[1] || "", breakMinutes: d.breakMinutes || 30 });
        state.teams = [...new Set(updated.flatMap((d2) => d2.teamNames))];
        state.schedule = schedule;
        state.event.draw = draw;
        state.controller = emptyControllerForEvent(state.activeEventId);
        state.standings = [];
        state.divisions = updated.map((division) => ({ ...division, teams: division.teamNames.length }));
        d.generated = true;
        d.published = false;
        d.version = (d.version || 1) + 1;
        logAction("TOURNAMENT_DRAW_UPDATED", { teams: teams.length, matches: schedule.length });
        modal.close();
        route("master-schedule");
      } catch (error) {
        $("#drawStatus").textContent = error.message;
      }
    }
    function renderDivisions() {
      page(`${topbar("Divisions")}<div class="list">${state.divisions.map((division) => `<div class="list-row"><div><strong>${escapeHtml(division.name)}</strong><small>${escapeHtml(division.teams)} teams - ${escapeHtml(division.format)}</small></div></div>`).join("")}</div>`, "event-dashboard");
    }
    function renderFields() {
      page(`${topbar("Fields & Pits")}<div class="list">${state.fields.map((field) => `<div class="list-row"><div><strong>${escapeHtml(field.name)}</strong><small>${escapeHtml(field.pitLeft)} - ${escapeHtml(field.pitRight)}</small></div></div>`).join("")}</div>`, "event-dashboard");
    }
    function renderStaff() {
      const shared = state.event?.source === "PBN";
      page(topbar("Event staff") + (shared ? organizerStaffView({ view: staffManagement, fields: venueDirectory, error: staffManagementError, busy: staffManagementBusy }) : `<section class="card"><h2>Bring your crew</h2><p>Save this event to GameTime to share its code, open field check-in and reward your staff.</p>${state.authMode === "member" ? '<button class="primary wide" data-action="publish-event">SAVE EVENT TO GAMETIME</button>' : "<p>Sign in with your PBN account to connect an event.</p>"}</section>`), "event-dashboard");
    }
    function renderActivity() {
      const log = getEventLog();
      page(`${topbar("Activity Log")}<section class="card"><span class="eyebrow">APPEND-ONLY LOCAL AUDIT</span><div class="list">${log.length ? log.slice().reverse().map((a) => `<div class="list-row"><div><strong>${a.type.replaceAll("_", " ")}</strong><small>${new Date(a.at).toLocaleString()}</small></div><span class="status">${a.syncStatus}</span></div>`).join("") : `<div class="empty">Actions will appear here immediately, even offline.</div>`}</div></section>`, "event-dashboard");
    }
    function listingItem(id) {
      if (state.authMode !== "member") return null;
      return (state.remoteSetups || []).find((item) => item.id === id && item.canManageListing) || null;
    }
    function showListingAction(id, action) {
      const item = listingItem(id);
      if (!item || listingMutation || publishingListing) return;
      if (action !== "DELETE") return void changeListingVisibility(id, action, item.visibility);
      modalBody.innerHTML = `<section class="listing-confirmation"><h2>Delete ${escapeHtml(item.name)}?</h2><p>This removes the listing from public events, the map, and your active dashboard.</p><p>Registrations, payments, and scores are kept. You can restore it from Deleted listings.</p><div class="button-row"><button class="secondary" value="cancel">KEEP LISTING</button><button class="danger" type="button" data-action="confirm-listing-action" data-event-id="${escapeHtml(id)}" data-listing-action="DELETE" data-expected-visibility="${escapeHtml(item.visibility)}">CONFIRM DELETE LISTING</button></div></section>`;
      modal.showModal();
    }
    async function changeListingVisibility(id, action, expectedVisibility) {
      if (listingMutation || publishingListing || !listingItem(id) || !["UNLIST", "DELETE", "RESTORE", "RELIST"].includes(action)) return;
      const generation = accountGeneration;
      const mutation = { id, action };
      listingMutation = mutation;
      if (modal.open) modalBody.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
      });
      render();
      try {
        const session = await readSecureSession();
        if (generation !== accountGeneration || !hasMemberSession(session)) return;
        if (action === "DELETE" && id === state.activeEventId) {
          if (state.controller?.activeAnchor) throw Error("Stop the match clock before deleting this listing.");
          await flushControllerSync();
          if (state.sync.pending || state.sync.inFlight || state.sync.conflict || syncBusy) throw Error("Save the current match to GameTime before deleting this listing. Check the connection and retry.");
        }
        if (generation !== accountGeneration) return;
        await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/listing", {
          method: "POST",
          body: JSON.stringify({ action, expectedVisibility, ...action === "DELETE" ? { confirmed: true } : {} })
        }, session.token);
        if (generation !== accountGeneration) return;
        const visibility = action === "DELETE" ? "DELETED" : action === "RELIST" ? "PUBLIC" : "UNLISTED";
        state.remoteSetups = (state.remoteSetups || []).map((item) => item.id === id ? { ...item, visibility, canControl: visibility !== "DELETED" && item.canControl } : item);
        state.remoteEvents = (state.remoteEvents || []).filter((item) => item.id !== id || visibility !== "DELETED").map((item) => item.id === id ? { ...item, visibility, publishedToGameTime: visibility === "PUBLIC" } : item);
        const workspace = state.eventWorkspaces?.[id];
        if (workspace?.event) Object.assign(workspace.event, { visibility, publishedToGameTime: visibility === "PUBLIC" });
        if (state.activeEventId === id) {
          Object.assign(state.event, { visibility, publishedToGameTime: visibility === "PUBLIC" });
          if (visibility === "DELETED") {
            stopFrame();
            stopControllerAudio();
            clearTimeout(syncTimer);
            state.session.active = false;
            state.controller.activeAnchor = null;
            state.route = "command-home";
          }
        }
        if (modal.open) modal.close();
        save();
        await refreshRemoteEvents();
        if (generation !== accountGeneration) return;
        toast(action === "DELETE" ? "Listing moved to Deleted listings." : action === "RESTORE" ? "Restored as unlisted. Publish it when you\u2019re ready." : action === "UNLIST" ? "Event hidden from public events and the map." : "Listing published.");
      } catch (error) {
        if (generation === accountGeneration) {
          if (modal.open) modal.close();
          await refreshRemoteEvents();
          if (generation === accountGeneration) toast(error.message || "Could not update the listing. Retry when connected.");
        }
      } finally {
        if (listingMutation === mutation) listingMutation = null;
        if (generation === accountGeneration) render();
      }
    }
    function renderPublishing() {
      const tournament = state.event.eventType === "Paintball tournament";
      const details = state.event.publication || {};
      if (!state.event.registrationProfile) {
        const profile = defaultRegistrationProfile(state.event.startDate);
        if (state.divisions[0]) {
          profile.divisions[0].id = state.divisions[0].id;
          profile.divisions[0].name = state.divisions[0].name;
        }
        state.event.registrationProfile = profile;
      }
      page(`${topbar("Publish to GameTime")}<section class="card"><h2>${escapeHtml(state.event.name)}</h2><p>${state.event.publishedToGameTime ? "Published in GameTime. Players and teams can register on the event page." : "Publishing opens registration and adds this event to PBN Events and its venue on the map. You can publish before teams or a schedule are ready."}</p>
      ${!state.event.fieldId ? '<p class="form-note">Choose a registered venue in Event Settings to appear on the map.</p><button class="secondary wide" data-route="event-settings">CHOOSE VENUE</button>' : ""}
      ${state.authMode !== "member" ? '<p class="form-note">Sign in with your PBN account to publish and upload layouts. Your private draft stays saved on this device.</p><button class="primary wide" data-route="settings">ACCOUNT SETTINGS</button>' : ""}
      ${tournament ? `<form id="publicationForm">${registrationFields("publicationRegistration", state.event.registrationProfile || defaultRegistrationProfile(state.event.startDate), organizerManager.context())}<button type="button" class="secondary wide" data-action="add-registration-division">ADD DIVISION</button><div class="field"><label for="eventWebsite">Event website (optional)</label><input id="eventWebsite" type="url" maxlength="2000" placeholder="https://" value="${escapeHtml(details.websiteUrl || "")}"></div><div class="field" data-event-payment${state.event.registrationProfile.competitionType === "RANKED" ? "" : " hidden"}><label for="eventPaypal">PayPal payment link (optional)</label><input id="eventPaypal" type="url" maxlength="2000" placeholder="https://paypal.me/\u2026" value="${escapeHtml(details.paypalUrl || "")}"></div><p class="muted">Registration is saved in GameTime. Payments open your PayPal link; payment confirmation is handled by the organizer.</p></form>
      <div class="field" data-event-brand${state.event.registrationProfile.organizerType !== "PERSONAL" ? "" : " hidden"}><label for="eventLeagueLogo">Organizer logo (PNG, JPEG or WebP)</label><input id="eventLeagueLogo" type="file" accept="image/jpeg,image/png,image/webp"></div>${state.event.registrationProfile?.leagueLogoUrl ? `<img src="${escapeHtml(state.event.registrationProfile.leagueLogoUrl)}" alt="League logo" style="max-width:140px;max-height:90px;object-fit:contain">` : ""}<h3>Field layouts</h3><p class="muted">Upload up to eight images. Players can open each layout from the GameTime event page.</p>${(details.layouts || []).map((layout) => `<div class="list-row"><span>${escapeHtml(layout.name)}</span><button type="button" class="secondary" data-action="remove-event-layout" data-layout="${escapeHtml(layout.id)}"${publishingListing ? " disabled" : ""}>Remove</button></div>`).join("")}
      <div class="field"><label for="eventLayouts">Add layout images</label><input id="eventLayouts" type="file" accept="image/jpeg,image/png,image/webp" multiple${publishingListing ? " disabled" : ""}></div>
      ${state.authMode === "member" ? `<button type="button" class="secondary wide" data-action="save-event-details"${publishingListing ? " disabled" : ""}>${publishingListing ? "SAVING\u2026" : "SAVE DETAILS & UPLOAD LAYOUTS"}</button><p class="muted">Saving uploads connects a private shared draft. Use Publish when it is ready for players.</p><button class="primary wide" data-action="publish-public-event"${publishingListing ? " disabled" : ""}>${publishingListing ? "SAVING\u2026" : state.event.publishedToGameTime ? "UPDATE PUBLIC LISTING" : "PUBLISH TO GAMETIME"}</button>` : ""}` : ""}
      ${state.event.publishedToGameTime ? `<a class="companion-return" href="https://www.pbnetwork.tv/game-time/app/events/community/${encodeURIComponent(state.activeEventId)}">OPEN EVENT IN GAMETIME</a>` : ""}
      ${eventListingControls(listingItem(state.activeEventId), Boolean(listingMutation))}${state.event.source === "PBN" ? `${eventCodeControl()}<button class="secondary wide" data-route="staff">EVENT STAFF</button>` : ""}</section>`, "event-dashboard");
    }
    async function layoutImage(file, logo = false) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12e6) throw Error("Choose a JPEG, PNG or WebP under 12 MB.");
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.naturalWidth * image.naturalHeight > 24e6) throw Error("Choose a layout image under 24 megapixels.");
        const scale = Math.min(1, (logo ? 640 : 1600) / image.naturalWidth, (logo ? 640 : 1600) / image.naturalHeight), canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!logo) {
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL(logo ? "image/png" : "image/jpeg", 0.78);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    async function savePublication(publish = false, removeLayoutId) {
      if (publishingListing || state.authMode !== "member") return;
      const form = $("#publicationForm");
      if (!form?.reportValidity()) return;
      if (publish && !state.event.fieldId) return toast("Choose a registered venue in Event Settings before publishing.");
      const input2 = { websiteUrl: $("#eventWebsite").value.trim(), paypalUrl: state.event.registrationProfile?.competitionType === "RANKED" ? $("#eventPaypal").value.trim() : "", ...removeLayoutId ? { removeLayoutId } : {} };
      const registrationProfile = readRegistrationFields("publicationRegistration", state.event.registrationProfile || {}, organizerManager.context());
      const logo = registrationProfile.organizerType !== "PERSONAL" ? $("#eventLeagueLogo")?.files?.[0] : null;
      const files = Array.from($("#eventLayouts")?.files || []);
      state.event.registrationProfile = registrationProfile;
      save();
      if (files.length + (state.event.publication?.layouts?.length || 0) > 8) return toast("An event can have up to eight layout images.");
      const generation = accountGeneration, originalId = state.activeEventId;
      publishingListing = true;
      try {
        const logoImage = logo ? await layoutImage(logo, true) : null;
        const images = [];
        for (const file of files) images.push({ name: file.name.slice(0, 120), image: await layoutImage(file) });
        if (generation !== accountGeneration || state.activeEventId !== originalId) return;
        const id = state.event.source === "PBN" ? originalId : await publishCurrentEvent();
        if (!id || generation !== accountGeneration || state.activeEventId !== id) return;
        const session = await readSecureSession();
        if (!hasMemberSession(session) || generation !== accountGeneration) return;
        const profile = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/registration-setup", { method: "POST", body: JSON.stringify({ ...registrationProfile, revision: state.event.registrationProfile?.revision ?? 0 }) }, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        state.event.registrationProfile = profile;
        state.divisions = profile.divisions.map((d) => ({ ...state.divisions.find((old) => old.id === d.id), ...d, teams: state.divisions.find((old) => old.id === d.id)?.teams || 0 }));
        if (logoImage) state.event.registrationProfile = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/league-logo", { method: "POST", body: JSON.stringify({ image: logoImage }) }, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        let details = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/details", { method: "POST", body: JSON.stringify(input2) }, session.token);
        for (const image of images) {
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          details = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/layouts", { method: "POST", body: JSON.stringify(image) }, session.token);
        }
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        state.event.publication = { websiteUrl: details.websiteUrl, paypalUrl: details.paypalUrl, layouts: details.layouts.map(({ id: id2, name }) => ({ id: id2, name })) };
        save();
        if (publish) {
          await flushControllerSync();
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          if (state.sync.pending || state.sync.error || state.sync.conflict) throw Error("Save the latest event settings to GameTime before publishing. Check the connection and retry.");
          await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/publish", { method: "POST", body: "{}" }, session.token);
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          state.event.publishedToGameTime = true;
          logAction("EVENT_PUBLISHED_TO_GAMETIME");
        }
        toast(publish ? "Published. Players can find and register for this event in GameTime." : "Event details and layouts saved.");
      } catch (error) {
        if (generation === accountGeneration) toast(error.message || "Could not save. Your private event is still saved.");
      } finally {
        if (generation === accountGeneration) {
          publishingListing = false;
          save();
          render();
        }
      }
    }
    function venueSettings() {
      const manager = fieldManager.snapshot();
      const owned = manager.hub?.owned || [];
      const field = owned.find((item) => item.id === manager.selected);
      if (!field) return "";
      const switcher = owned.length > 1 ? '<div class="button-row">' + owned.map((item) => '<button type="button" class="secondary" data-fm-action="select" data-field-id="' + htmlText(item.id) + '" aria-pressed="' + (item.id === field.id) + '">' + htmlText(item.name) + "</button>").join("") + "</div>" : "";
      return '<section class="card"><p class="fm-kicker">Venue profile</p><h2>' + htmlText(field.name) + "</h2>" + switcher + '<button type="button" class="secondary wide" data-action="venue-guide">Edit venue details</button><div data-venue-brand-settings="' + htmlText(field.id) + '"></div>' + fieldManager.postManagementView() + '<details><summary>Venue tools</summary><button type="button" class="secondary wide" data-action="venue-tour-start">Dashboard tour</button><button type="button" class="secondary wide" data-action="venue-claim-another">Manage another field</button></details></section>';
    }
    function renderSettings() {
      if (playerController) return page(topbar("Controller settings", "match-control") + '<section class="card"><h2>Audio</h2><button type="button" class="secondary wide" data-action="test-announcements">Test announcements</button>' + selectField("countdownCue", "Countdown sound", [["field-reference-beep", "Field controller reference"], ["scoreboard-beep", "Electronic scoreboard"], ["referee-timer-beep", "Referee timer"], ["tournament-beep", "Tournament start system"]], state.audio?.countdownCue) + "</section>", "settings");
      page(`${topbar("Settings", "command-home")}${venueSettings()}<section class="card"><span class="eyebrow">LEARN FIELD MANAGER</span><h2>Help & walkthroughs</h2><p>Optional setup guides for players, venue owners and league owners. Try the ready-to-play test scrimmage to learn Match Control.</p><button type="button" class="primary wide" data-learning-action="hub">OPEN WALKTHROUGHS</button><button type="button" class="secondary wide" data-learning-action="training">TRY TEST SCRIMMAGE</button></section><section class="card"><span class="eyebrow">ACCOUNT</span><h2>${escapeHtml(state.authMode === "member" ? state.member?.screenName || state.member?.email || "PBN Member" : "Offline practice")}</h2><p class="muted">${escapeHtml(state.member?.email || "Practice clock and scores stay on this device.")}</p>${state.authMode === "member" ? '<div class="button-row"><button class="secondary" data-action="sign-out">SIGN OUT</button><button class="danger" data-action="delete-account">DELETE ACCOUNT</button></div>' : ""}</section><section class="card"><span class="eyebrow">AUDIO</span><button type="button" class="secondary wide" data-action="test-announcements">TEST ANNOUNCEMENTS</button><p class="muted">Base, Point Approved, Point Reversed, No Points, Game Started, Game Stopped and Towel with beeper.</p>${selectField("countdownCue", "Countdown sound", [["field-reference-beep", "Field controller reference"], ["scoreboard-beep", "Sharp electronic scoreboard"], ["referee-timer-beep", "Clean referee timer"], ["tournament-beep", "Loud tournament start system"]], state.audio?.countdownCue)}</section><section class="card"><h2>GameTime connection</h2><p>Your PBN account connects automatically. Shared event scores are kept on this device until GameTime confirms each save.</p><button class="primary wide" data-action="retry-sync">CHECK CONNECTION</button><button class="secondary wide" data-action="export-log">EXPORT EVENT LOG</button></section>`, "settings");
    }
    function startFrame() {
      stopFrame();
      const tick = () => {
        updateClocks();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    function stopFrame() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
    }
    function startAnchor(kind, ms) {
      state.controller.activeAnchor = { kind, startedAt: Date.now(), startingMs: ms };
      save();
    }
    function anchoredRemaining(anchor) {
      return Math.max(0, anchor.startingMs - (Date.now() - anchor.startedAt));
    }
    function updateClocks() {
      if (state.event?.privateShowcase && state.event?.showcaseMode === "GAMETIME") return;
      const c = state.controller;
      if (!c.activeAnchor) return;
      const remaining = anchoredRemaining(c.activeAnchor);
      if (c.activeAnchor.kind === "break") {
        c.breakMs = remaining;
        const el = $("#breakClock");
        if (el) {
          el.textContent = formatMs(remaining);
          el.classList.toggle("warning", isFinalBreakCountdown(remaining));
        }
        if (remaining < 1e4) {
          document.querySelectorAll('[data-action="team-timeout"]:not(:disabled)').forEach((button) => {
            button.disabled = true;
          });
        }
        announceCountdown(remaining);
        if (remaining <= 0) {
          c.breakMs = 0;
          c.phase = "POINT_LIVE";
          startAnchor("game", c.gameMs);
          const startedAt = c.activeAnchor.startedAt;
          const matchId = c.activeMatch.id;
          if (c.lastAnnouncement !== 0) {
            c.lastAnnouncement = 0;
            playCue("game-start-horn", synthHorn, () => {
              if (state.controller.phase === "POINT_LIVE" && state.controller.activeMatch.id === matchId && state.controller.activeAnchor?.startedAt === startedAt) speak("Game started");
            });
          }
          logAction("GAME_CLOCK_AUTO_STARTED", { gameMs: c.gameMs });
          renderController();
        }
      } else if (c.activeAnchor.kind === "game") {
        c.gameMs = remaining;
        c.activeMatch.gameMs = remaining;
        const el = $("#gameClock");
        if (el && (state.event?.matchTerms?.mode !== "RACE_TO" || c.regulationClock)) el.textContent = formatMs(remaining);
        if (remaining <= 0 && state.event?.matchTerms?.mode !== "RACE_TO") {
          stopControllerAudio();
          snapshotController();
          const next = beginPointDraft(c, 0, { id: crypto.randomUUID(), at: now() });
          next.undoStack = c.undoStack;
          next.breakMs = next.nextBreakMs ?? next.breakDefaultMs;
          state.controller = next;
          logAction("GAME_CLOCK_EXPIRED", { matchId: next.activeMatch.id, awaitingDecision: true });
          speak("Game stopped");
          renderController();
        }
      }
      if (Date.now() - lastClockPersist >= 1e3) {
        lastClockPersist = Date.now();
        save();
      }
    }
    function announceCountdown(ms) {
      const seconds = Math.ceil(ms / 1e3);
      if ([30, 20, 10].includes(seconds) && state.controller.lastAnnouncement !== seconds) {
        state.controller.lastAnnouncement = seconds;
        speak(`${seconds} seconds`, { interrupt: false });
        if (seconds === 10) playCountdownCue();
        return;
      }
      if (seconds > 0 && seconds <= 10 && state.controller.lastAnnouncement !== seconds) {
        state.controller.lastAnnouncement = seconds;
        playCountdownCue();
      }
    }
    function playCountdownCue() {
      playCue(state.audio?.countdownCue || "field-reference-beep", () => tone(1450, 0.16));
    }
    function unlockCueAudio() {
      return controllerAudio.prepare(state.audio?.countdownCue || "field-reference-beep");
    }
    function stopControllerAudio() {
      cueSequence += 1;
      clearTimeout(cueCompletionTimer);
      cueCompletionTimer = null;
      void controllerAudio.stop();
    }
    function playCue(name, fallback, onFinished) {
      const sequence = ++cueSequence;
      clearTimeout(cueCompletionTimer);
      cueCompletionTimer = null;
      const finish = () => {
        if (sequence === cueSequence) onFinished?.();
      };
      void controllerAudio.playCue(name).then(finish, (error) => {
        if (sequence !== cueSequence || isAudioCancellation(error)) return;
        fallback?.();
        if (onFinished) cueCompletionTimer = setTimeout(finish, 2050);
      });
    }
    function ensureAudio() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!audioContext) audioContext = new Ctx();
        if (audioContext.state === "suspended") audioContext.resume();
        return audioContext;
      } catch {
        return null;
      }
    }
    function tone(frequency, seconds) {
      try {
        const ctx = ensureAudio();
        if (!ctx) return;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.72;
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start();
        gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + seconds);
        oscillator.stop(ctx.currentTime + seconds);
      } catch {
      }
    }
    function synthHorn() {
      try {
        const ctx = ensureAudio();
        if (!ctx) return;
        const gain = ctx.createGain();
        gain.gain.value = 0.68;
        gain.connect(ctx.destination);
        [260, 330].forEach((frequency) => {
          const oscillator = ctx.createOscillator();
          oscillator.type = "sawtooth";
          oscillator.frequency.value = frequency;
          oscillator.connect(gain);
          oscillator.start();
          oscillator.stop(ctx.currentTime + 2);
        });
        gain.gain.setValueAtTime(0.68, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + 2);
      } catch {
      }
    }
    function speak(text, options3) {
      void controllerAudio.say(text, { ...options3, beeps: ["base", "game stopped", "point approved", "towel", "team timeout"].includes(String(text).trim().toLowerCase()) ? 3 : 0 });
    }
    function testAnnouncements() {
      stopControllerAudio();
      void unlockCueAudio();
      ["Base", "Point approved", "Point reversed", "No points", "Game started", "Game stopped", "Towel", "Team timeout"].forEach((text, index) => speak(text, { interrupt: index === 0 }));
    }
    function snapshotController() {
      const { undoStack, ...current } = state.controller;
      const snapshot = clone(current);
      if (snapshot.activeAnchor) {
        const remaining = anchoredRemaining(snapshot.activeAnchor);
        if (snapshot.activeAnchor.kind === "break") snapshot.breakMs = remaining;
        else {
          snapshot.gameMs = remaining;
          if (snapshot.activeMatch) snapshot.activeMatch.gameMs = remaining;
        }
        snapshot.activeAnchor = { kind: snapshot.activeAnchor.kind, startedAt: Date.now(), startingMs: remaining };
      }
      state.controller.undoStack = [...undoStack, snapshot].slice(-20);
    }
    function pauseClock() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (!["BREAK_RUNNING", "POINT_LIVE", "BREAK_PAUSED", "GAME_PAUSED"].includes(c.phase)) return;
      stopControllerAudio();
      snapshotController();
      if (c.phase === "BREAK_RUNNING") {
        c.breakMs = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.breakMs;
        c.phase = "BREAK_PAUSED";
        c.activeAnchor = null;
      } else if (c.phase === "POINT_LIVE") {
        c.gameMs = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs;
        c.activeMatch.gameMs = c.gameMs;
        c.phase = "GAME_PAUSED";
        c.activeAnchor = null;
      } else if (c.phase === "BREAK_PAUSED") {
        c.phase = "BREAK_RUNNING";
        startAnchor("break", c.breakMs);
      } else {
        c.phase = "POINT_LIVE";
        startAnchor("game", c.gameMs);
      }
      const paused = c.phase.endsWith("PAUSED");
      logAction(paused ? "CLOCK_PAUSED" : "CLOCK_RESUMED", { phase: c.phase });
      if (paused) speak("Game stopped");
      else if (c.phase === "POINT_LIVE") speak("Game started");
      renderController();
    }
    function applyCaptainTimeout(teamId2, request = null) {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (request && (request.matchId !== c.activeMatch?.id || request.pointKey !== fieldPointKey(c))) return;
      try {
        const remaining = c.activeAnchor?.kind === "break" ? anchoredRemaining(c.activeAnchor) : c.breakMs;
        const next = captainTimeout(c, c.matchTerms || state.event.matchTerms, teamId2, remaining, { id: request?.id ?? crypto.randomUUID(), at: now(), timeoutAt: request?.timeoutAt, source: request ? "PHONE" : "OPERATOR" });
        stopControllerAudio();
        snapshotController();
        next.undoStack = c.undoStack;
        state.controller = next;
        logAction("TEAM_TIMEOUT", next.lastTeamTimeout);
        speak("Team timeout");
        if (modal.open && !request) modal.close();
        renderController();
        if (request) void flushControllerSync();
      } catch (error) {
        toast(error.message);
      }
    }
    function manualTowel(side, request = null) {
      if (controllerEditingLocked()) return;
      const c = state.controller, m = c.activeMatch;
      const teamId2 = request?.teamId ?? (side === "left" ? m?.leftPhysicalTeamId : side === "right" ? m?.rightPhysicalTeamId : null);
      if (request && (request.matchId !== m?.id || request.pointKey !== fieldPointKey(c))) return;
      try {
        const next = towelPoint(c, teamId2, c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs, { id: request?.id ?? crypto.randomUUID(), at: now(), source: request ? "PHONE" : "OPERATOR", awardPoint: true });
        stopControllerAudio();
        snapshotController();
        next.undoStack = c.undoStack;
        state.controller = next;
        logAction("TOWEL", { ...next.lastTowel, gameMs: next.gameMs });
        if (next.phase === "POINT_CONFIRMED") {
          logAction("POINT_APPROVED", next.pointConfirmation);
          finalizePointDecision(false);
        }
        speak("Towel");
        renderController();
        if (request) void flushControllerSync();
      } catch (error) {
        toast(error.message);
      }
    }
    async function fieldRequest(body, method = "POST") {
      const eventId = state.activeEventId, generation = accountGeneration;
      const session = await readSecureSession();
      if (!hasMemberSession(session) || state.event?.source !== "PBN") throw Error("Save this event to GameTime and sign in before connecting field devices.");
      const result = await authRequest("/api/game-time/player/controller/" + encodeURIComponent(eventId) + "/connections", { method, ...body ? { body: JSON.stringify(body) } : {} }, session.token);
      if (eventId !== state.activeEventId || generation !== accountGeneration) throw Error("The active event changed.");
      return result;
    }
    let fieldRegisteredEntries = [];
    async function assignCaptainEntries() {
      const match = state.controller.activeMatch, row = state.schedule.find((r) => r.id === match?.id);
      if (!row) return toast("Save a scheduled match before assigning captains.");
      const left = $("#captainLeftEntry")?.value, right = $("#captainRightEntry")?.value;
      if (!left || !right || left === right) return toast("Choose two different registered teams.");
      if (![left, right].every((id) => fieldRegisteredEntries.some((e) => e.id === id && String(e.divisionId || "") === String(row.divisionId || "")))) return toast("Choose entries from this match\u2019s division.");
      row.leftEntryId = left;
      row.rightEntryId = right;
      match.leftEntryId = left;
      match.rightEntryId = right;
      logAction("CAPTAIN_ENTRIES_ASSIGNED", { matchId: match.id, leftEntryId: left, rightEntryId: right });
      await flushControllerSync();
      renderFieldConnections();
      if (state.sync.pending || state.sync.error || state.sync.conflict) return toast("Assignments are not synced yet. Reconnect and save before using captain controls.");
      toast("GameTime team assignments saved.");
    }
    function fieldConnectionMarkup() {
      const match = state.controller.activeMatch;
      const shared = state.event?.source === "PBN";
      const assignment = match && shared ? "<section><h3>GameTime captain access</h3><p>Captains use their event dashboard in GameTime. Select the registered entry for each team in this match. Only current team Coaches can send towel and timeout requests.</p>" + selectField("captainLeftEntry", match.leftTeam, [["", "Choose registered team"], ...fieldRegisteredEntries.map((e) => [e.id, e.name + " \xB7 " + e.id.slice(-6)])], match.leftEntryId || "") + selectField("captainRightEntry", match.rightTeam, [["", "Choose registered team"], ...fieldRegisteredEntries.map((e) => [e.id, e.name + " \xB7 " + e.id.slice(-6)])], match.rightEntryId || "") + '<button class="secondary wide" type="button" data-action="assign-captain-entries">SAVE TEAM ASSIGNMENTS</button></section>' : "";
      return "<h2>Pit screens & GameTime controls</h2><p>Internet access is required on every device. Keep this operator\u2019s Match Control open and connected. TV links expire after 12 hours.</p>" + (!shared ? '<p>Save this event to GameTime first to connect devices.</p><button type="button" class="primary wide" data-action="publish-event">SAVE EVENT TO GAMETIME</button>' : '<div class="button-row"><button type="button" class="primary" data-action="create-field-link" data-role="PIT">ADD PIT SCREEN</button></div>' + assignment + fieldLinks.filter((link) => !link.revoked && link.expiresAt > Date.now()).map((link) => {
        const url = fieldLinkUrls.get(link.id), name = link.role === "PIT" ? "Pit display" : "Captain controls \xB7 " + (link.teamId === match?.leftTeamId ? match.leftTeam : link.teamId === match?.rightTeamId ? match.rightTeam : "Previous match");
        return '<section class="field-link-row"><strong>' + escapeHtml(name) + "</strong><small>Expires " + escapeHtml(new Date(link.expiresAt).toLocaleTimeString()) + "</small>" + (url ? '<input readonly aria-label="Private field connection link" value="' + escapeHtml(url) + '"><button type="button" class="secondary" data-action="copy-field-link" data-link-id="' + escapeHtml(link.id) + '">COPY LINK</button>' : "<p>Link is hidden after reopening. Revoke and create another if needed.</p>") + '<button type="button" class="danger" data-action="revoke-field-link" data-link-id="' + escapeHtml(link.id) + '">REVOKE</button></section>';
      }).join("")) + '<p class="field-connection-state" id="fieldConnectionStatus" role="status">' + (state.sync.error ? "Match sync needs attention." : shared ? "Opening field connections\u2026" : "Local practice stays on this device.") + "</p>";
    }
    function renderFieldConnections() {
      modalBody.dataset.fieldConnections = state.activeEventId;
      modalBody.innerHTML = fieldConnectionMarkup();
      modal.showModal();
    }
    async function showFieldConnections() {
      fieldLinks = [];
      fieldRegisteredEntries = [];
      renderFieldConnections();
      if (state.event?.source !== "PBN") return;
      const eventId = state.activeEventId;
      try {
        const result = await fieldRequest(null, "GET");
        fieldLinks = result.links;
        const session = await readSecureSession();
        const registrations = await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(eventId) + "/registrations", {}, session.token).catch(() => ({ entries: [] }));
        if (state.activeEventId !== eventId) return;
        fieldRegisteredEntries = registrations.entries.filter((e) => e.kind === "TEAM" && e.teamId);
        state.connection.fieldDevices ||= {};
        state.connection.fieldDevices[eventId] = true;
        save();
        if (modal.open && modalBody.dataset.fieldConnections === eventId) {
          renderFieldConnections();
          const status = $("#fieldConnectionStatus");
          if (status) status.textContent = "Ready to connect. Keep Match Control open.";
        }
      } catch (error) {
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = error.message;
      }
    }
    async function createFieldLink(role, teamId2) {
      if (fieldPollBusy) return toast("The field connection is updating. Try again.");
      fieldPollBusy = true;
      try {
        await flushControllerSync();
        if (state.sync.pending || state.sync.inFlight || state.sync.error || state.sync.conflict) throw Error("Save the latest match successfully before creating a connection.");
        const result = await fieldRequest({ action: "CREATE", role, teamId: teamId2 });
        const url = new URL(role === "PIT" ? "/game-time-controller/pit-monitor.html" : "/game-time-controller/field-screen.html", authApiOrigin());
        url.hash = new URLSearchParams({ event: state.activeEventId, key: result.token }).toString();
        fieldLinkUrls.set(result.link.id, url.href);
        fieldLinks.push(result.link);
        state.connection.fieldDevices ||= {};
        state.connection.fieldDevices[state.activeEventId] = true;
        save();
        renderFieldConnections();
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = "Copy this private link to the intended device. It is shown only during this session.";
      } catch (error) {
        toast(error.message);
      } finally {
        fieldPollBusy = false;
      }
    }
    async function revokeFieldLink(linkId) {
      try {
        await fieldRequest({ action: "REVOKE", linkId });
        fieldLinks = fieldLinks.filter((l) => l.id !== linkId);
        fieldLinkUrls.delete(linkId);
        renderFieldConnections();
        toast("Field connection revoked.");
      } catch (error) {
        toast(error.message);
      }
    }
    async function copyFieldLink(linkId) {
      const url = fieldLinkUrls.get(linkId);
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        toast("Private device link copied.");
      } catch {
        toast("Select and copy the link shown above.");
      }
    }
    async function pollFieldConnections() {
      if (playerController || fieldPollBusy || document.hidden || state.route !== "live-controller" || !state.authenticated || state.event?.source !== "PBN" || controllerEditingLocked()) return;
      if (syncBusy || state.sync.pending || state.sync.inFlight || state.sync.error) {
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = "Waiting for match sync. Phone towel controls are unavailable.";
        return;
      }
      fieldPollBusy = true;
      const eventId = state.activeEventId, pointKey = fieldPointKey(state.controller), generation = accountGeneration;
      try {
        const result = await fieldRequest({ action: "POLL", instantTowel: true, deviceId: fieldOperatorDevice, pointKey, phase: state.controller.phase, matchId: state.controller.activeMatch?.id });
        if (eventId !== state.activeEventId || pointKey !== fieldPointKey(state.controller) || generation !== accountGeneration || document.hidden || state.route !== "live-controller" || controllerEditingLocked()) return;
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = "Field devices connected. Keep Match Control open.";
        if (result.requests?.length) {
          const command = result.requests[0];
          if (command.control === "TIMEOUT") applyCaptainTimeout(command.teamId, command);
          else manualTowel(null, command);
        }
      } catch (error) {
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = error.message;
      } finally {
        fieldPollBusy = false;
      }
    }
    function base() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (!["POINT_LIVE", "GAME_PAUSED"].includes(c.phase)) return;
      pointSelection = null;
      stopControllerAudio();
      const remaining = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs;
      const next = beginPointDraft(c, remaining, { id: crypto.randomUUID(), at: now() });
      next.breakMs = next.nextBreakMs ?? next.breakDefaultMs;
      snapshotController();
      next.undoStack = c.undoStack;
      state.controller = next;
      logAction("BASE", { pointId: next.pointDraft.id, matchId: next.activeMatch.id, gameMs: remaining });
      speak("Base");
      renderController();
    }
    function selectPointTeam(side) {
      const c = state.controller;
      if (controllerEditingLocked() || c.phase !== "POINT_STOPPED_WAITING_DECISION" || !["left", "right"].includes(side) || !c.pointDraft?.id) return;
      pointSelection = { id: c.pointDraft.id, side };
      renderController();
    }
    function choosePointType(kind) {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (c.phase !== "POINT_STOPPED_WAITING_DECISION") return;
      if (kind !== "none" && (!pointSelection || pointSelection.id !== c.pointDraft?.id)) return toast("Choose the team receiving the point.");
      if (currentDeckStyle() === "split" && !c.inactiveMatch) return toast("No second match is assigned to this event.");
      try {
        const result = resolveSelectedPoint(c, kind, pointSelection?.side, { at: now() });
        stopControllerAudio();
        snapshotController();
        result.controller.undoStack = c.undoStack;
        state.controller = result.controller;
        pointSelection = null;
        logAction(result.decision.kind === "approve" ? "POINT_APPROVED" : result.decision.kind === "reverse" ? "POINT_REVERSED" : "NO_POINT", result.decision);
        finalizePointDecision(false);
        ensureAudio();
        void unlockCueAudio();
        speak(result.voice);
        renderController();
      } catch (error) {
        toast(error.message);
      }
    }
    function adjustScore(side, delta) {
      if (controllerEditingLocked() || !["left", "right"].includes(side)) return;
      const c = state.controller;
      const match = c.activeMatch;
      if (!match) return;
      const teamId2 = side === "left" ? match.leftPhysicalTeamId : match.rightPhysicalTeamId;
      if (c.phase === "POINT_STOPPED_WAITING_DECISION") {
        try {
          const next = adjustPointScore(c, side, delta);
          if (previewPointScore(next, side) === previewPointScore(c, side)) return;
          snapshotController();
          next.undoStack = c.undoStack;
          state.controller = next;
          logAction("POINT_SCORE_ADJUSTED", { pointId: next.pointDraft.id, teamId: teamId2, side, delta });
        } catch (error) {
          return toast(error.message);
        }
      } else {
        if (!["READY", "BREAK_PAUSED", "GAME_PAUSED", "MATCH_COMPLETE"].includes(c.phase)) return;
        const key = teamId2 === match.leftTeamId ? "leftScore" : "rightScore";
        const value = Math.max(0, Math.min(1e3, match[key] + delta));
        if (value === match[key]) return;
        snapshotController();
        match[key] = value;
        if (mercyRuleReached(match, state.event)) {
          match.gameMs = c.gameMs;
          match.complete = true;
          match.finishReason = "MERCY_RULE";
          c.activeAnchor = null;
          c.completedMatches = completedMatches(c);
          state.standings = eventStandings(state.teams, c);
          if (currentDeckStyle() === "split" && c.inactiveMatch && !c.inactiveMatch.complete) {
            [c.activeMatch, c.inactiveMatch] = [c.inactiveMatch, match];
            c.gameMs = c.activeMatch.gameMs;
            c.breakMs = c.nextBreakMs ?? c.breakDefaultMs;
            delete c.nextBreakMs;
            c.phase = "BREAK_RUNNING";
            c.lastAnnouncement = null;
            startAnchor("break", c.breakMs);
          } else c.phase = "MATCH_COMPLETE";
          logAction("MATCH_COMPLETED", { matchId: match.id, finishReason: "MERCY_RULE" });
        } else if (match.finishReason === "MERCY_RULE") {
          delete match.finishReason;
          match.complete = false;
          match.complete = controllerMatchComplete(match);
          if (!match.complete) {
            c.phase = "GAME_PAUSED";
            c.activeAnchor = null;
            delete c.completedMatches?.[match.id];
          }
          c.completedMatches = completedMatches(c);
          state.standings = eventStandings(state.teams, c);
        }
        logAction("MANUAL_SCORE_CORRECTION", { matchId: match.id, teamId: teamId2, side, delta });
      }
      renderController();
    }
    function startBreak() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (c.phase === "POINT_STOPPED_WAITING_DECISION") {
        if (currentDeckStyle() === "split" && !c.inactiveMatch) return toast("No second match is assigned to this event.");
        try {
          const result = commitPointDraft(c, { at: now() });
          stopControllerAudio();
          snapshotController();
          result.controller.undoStack = c.undoStack;
          state.controller = result.controller;
          logAction(result.decision.kind === "approve" ? "POINT_APPROVED" : result.decision.kind === "reverse" ? "POINT_REVERSED" : "NO_POINT", result.decision);
          finalizePointDecision(false);
          ensureAudio();
          void unlockCueAudio();
          speak(result.voice);
          renderController();
        } catch (error) {
          toast(error.message);
        }
        return;
      }
      if (c.phase !== "READY") return;
      stopControllerAudio();
      snapshotController();
      const ms = c.breakMs ?? c.breakDefaultMs;
      c.breakMs = ms;
      c.phase = "BREAK_RUNNING";
      c.lastAnnouncement = null;
      startAnchor("break", ms);
      logAction("BREAK_STARTED", { ms });
      ensureAudio();
      void unlockCueAudio();
      speak(spokenDuration(ms));
      renderController();
    }
    function controllerMatchComplete(match) {
      if (mercyRuleReached(match, state.event)) {
        match.finishReason = "MERCY_RULE";
        return true;
      }
      if (match.finishReason === "MERCY_RULE") {
        delete match.finishReason;
        match.complete = false;
      }
      if (match.complete) return true;
      const terms = state.controller?.matchTerms || state.event?.matchTerms;
      if (terms?.mode === "RACE_TO") {
        return Math.max(match.leftScore, match.rightScore) >= terms.raceTo && match.leftScore !== match.rightScore;
      }
      return match.gameMs <= 0 || raceToComplete(match, state.session.format, state.session.pointLimit, "single");
    }
    function finalizePointDecision(shouldRender = true) {
      const c = state.controller;
      if (c.phase !== "POINT_CONFIRMED") return;
      const confirmation = c.pointConfirmation;
      if (confirmation?.matchId && confirmation.matchId !== c.activeMatch.id) {
        c.phase = "GAME_PAUSED";
        c.activeAnchor = null;
        c.pointDraftError = "This saved result belongs to another match. Use Undo to recover it.";
        save();
        if (shouldRender) renderController();
        return;
      }
      const pointAwarded = confirmation?.kind === "approve" || confirmation?.kind === "reverse";
      c.activeMatch.gameMs = c.gameMs;
      if (pointAwarded) {
        [c.activeMatch.leftPhysicalTeamId, c.activeMatch.rightPhysicalTeamId] = [c.activeMatch.rightPhysicalTeamId, c.activeMatch.leftPhysicalTeamId];
        [c.activeMatch.leftPhysicalTeam, c.activeMatch.rightPhysicalTeam] = [c.activeMatch.rightPhysicalTeam, c.activeMatch.leftPhysicalTeam];
      }
      c.activeMatch.complete = controllerMatchComplete(c.activeMatch);
      if (c.activeMatch.finishReason === "MERCY_RULE") logAction("MERCY_RULE_FINISH", { matchId: c.activeMatch.id, leftScore: c.activeMatch.leftScore, rightScore: c.activeMatch.rightScore });
      c.completedMatches = completedMatches(c);
      state.standings = eventStandings(state.teams, c);
      c.pointConfirmation = null;
      c.pointDraft = null;
      c.pendingBaseSide = null;
      c.sideSwapFading = false;
      const shouldRotate = currentDeckStyle() === "split" && c.inactiveMatch && !c.inactiveMatch.complete;
      if (shouldRotate) {
        [c.activeMatch, c.inactiveMatch] = [c.inactiveMatch, c.activeMatch];
        c.gameMs = c.activeMatch.gameMs;
      }
      if (c.activeMatch.complete) {
        c.phase = "MATCH_COMPLETE";
        c.activeAnchor = null;
        logAction("MATCH_COMPLETED", { matchId: c.activeMatch.id });
      } else {
        c.breakMs = c.nextBreakMs ?? c.breakDefaultMs;
        delete c.nextBreakMs;
        c.phase = "BREAK_RUNNING";
        const seconds = Math.ceil(c.breakMs / 1e3);
        c.lastAnnouncement = [30, 20, 10].includes(seconds) ? seconds : null;
        startAnchor("break", c.breakMs);
        if (shouldRotate) logAction("ACTIVE_INACTIVE_SWAPPED", { activeMatchId: c.activeMatch.id });
        logAction("BREAK_STARTED", { ms: c.breakMs, pointId: confirmation?.pointId });
      }
      save();
      if (shouldRender) renderController();
    }
    function undo() {
      if (controllerEditingLocked()) return;
      const undoStack = state.controller.undoStack;
      const snapshot = undoStack.pop();
      if (!snapshot) return toast("Nothing to undo.");
      state.controller = normalizeControllerState({ ...clone(snapshot), undoStack });
      state.standings = eventStandings(state.teams, state.controller);
      const c = state.controller;
      if (c.activeAnchor) {
        const ms = c.activeAnchor.kind === "break" ? c.breakMs : c.gameMs;
        c.activeAnchor = { kind: c.activeAnchor.kind, startedAt: Date.now(), startingMs: ms };
      }
      stopControllerAudio();
      logAction("UNDO");
      renderController();
    }
    function showClockPicker() {
      clockPickerMode = "jump";
      renderClockPicker();
      modal.showModal();
    }
    function renderClockPicker() {
      const options3 = [];
      for (let s2 = 5; s2 <= 60; s2 += 5) options3.push(s2);
      for (let s2 = 90; s2 <= 300; s2 += 30) options3.push(s2);
      for (let s2 = 360; s2 <= 1500; s2 += 60) options3.push(s2);
      modalBody.innerHTML = `<h2>${clockPickerMode === "default" ? "Set New Default" : "Set Clock To"}</h2><button type="button" class="clock-default ${clockPickerMode === "default" ? "active" : ""}" data-action="set-default-mode">SET NEW DEFAULT (${formatMs(state.controller.breakDefaultMs)})</button><div class="clock-options">${options3.map((s2) => `<button type="button" data-clock-seconds="${s2}">${formatMs(s2 * 1e3)}</button>`).join("")}</div>`;
    }
    function setBreakClock(ms) {
      const c = state.controller;
      if (controllerEditingLocked() || !Number.isFinite(ms) || ms < 5e3 || ms > 15e5) return;
      if (clockPickerMode === "default" && state.event?.matchTerms) return toast("The default break is fixed by the Coaches' agreement.");
      snapshotController();
      const wasRunning = c.phase === "BREAK_RUNNING";
      const wasPaused = c.phase === "BREAK_PAUSED";
      c.breakMs = ms;
      c.lastAnnouncement = null;
      if (clockPickerMode === "default") c.breakDefaultMs = ms;
      if (wasRunning) {
        c.phase = "BREAK_RUNNING";
        startAnchor("break", ms);
      } else if (wasPaused) {
        c.phase = "BREAK_PAUSED";
        c.activeAnchor = null;
      } else if (["POINT_LIVE", "GAME_PAUSED", "POINT_STOPPED_WAITING_DECISION"].includes(c.phase)) c.nextBreakMs = ms;
      logAction(clockPickerMode === "default" ? "BREAK_DEFAULT_CHANGED" : "BREAK_CLOCK_JUMPED", { ms, running: wasRunning, paused: wasPaused });
      ensureAudio();
      speak(spokenDuration(ms));
      modal.close();
      renderController();
    }
    function showConnection() {
      const mode = state.connection.baseUrl ? "custom" : "default";
      modalBody.innerHTML = `<h2>Connect PBN Backend</h2><div class="field-grid">
    ${selectField("connectionMode", "Backend", [["default", "PBNetwork.tv"], ["custom", "Custom server\u2026"]], mode)}
    <div class="field"><label for="connectionUrl">Backend base URL</label><input id="connectionUrl" type="url" placeholder="https://api.example.com" value="${escapeHtml(state.connection.baseUrl)}" required aria-describedby="connectionHint"><p id="connectionHint" class="form-note muted">Store the public base URL here. Configure <strong>PBN_BACKEND_ACCESS_TOKEN</strong> in the engine after import.</p></div>
  </div><button class="primary wide form-save" type="button" data-action="save-connection">SAVE CONNECTION</button>`;
      updateConnectionMode(mode);
      modal.showModal();
    }
    function updateConnectionMode(mode) {
      const url = $("#connectionUrl");
      url.disabled = mode !== "custom";
      url.closest(".field").hidden = url.disabled;
    }
    function saveConnection() {
      const url = $("#connectionUrl");
      if (!url.reportValidity()) return;
      const value = url.disabled ? "" : url.value.trim();
      state.connection.baseUrl = value;
      state.connection.configured = Boolean(value);
      venueDirectoryRequest = null;
      save();
      modal.close();
      toast(value ? "Custom connection saved." : "Default PBN connection saved.");
      render();
    }
    function showScrimmageSetup(practiceOnly = false) {
      modalBody.dataset.practiceOnly = String(practiceOnly);
      modalBody.innerHTML = `<h2>${practiceOnly ? "Practice clock" : "Start a Scrimmage"}</h2><p class="muted">${practiceOnly ? "Run a practice on this device. Create a GameTime scrimmage request from the home screen to arrange play with another PBN team." : "Choose your teams and format. Select a GameTime field to share this scrimmage with your crew."}</p><div class="field"><label for="scrimmageVenue">Venue</label><select id="scrimmageVenue"><option value="">Practice on this device</option></select></div><div class="field-grid"><div class="field"><label>Deck style</label><select id="scrimmageDeck"><option value="single">Single Deck (2 teams)</option><option value="split">Split Deck (4 teams)</option></select></div><div class="field"><label>Scoring format</label><select id="scrimmageFormat"><option value="race-to">Race-to</option><option value="uncapped">Uncapped points</option></select></div><div class="field"><label>Point limit</label><select id="scrimmagePointLimit">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${n === 3 ? "selected" : ""}>${n} points</option>`).join("")}</select></div>${practiceOnly ? '<div class="field"><label for="scrimmageMercyRuleLead">Mercy rule \u2014 point lead (optional)</label><input id="scrimmageMercyRuleLead" type="number" min="1" max="1000" step="1" placeholder="No mercy rule"><small>Leave blank to disable.</small></div>' : ""}<div class="field"><label>Left team</label><input id="scrimmageLeft" value="TEAM 1" maxlength="24"></div><div class="field"><label>Right team</label><input id="scrimmageRight" value="TEAM 2" maxlength="24"></div><div id="splitDeckTeams" class="field-grid hidden"><div class="field"><label>Second match \u2014 left team</label><input id="scrimmageNextLeft" value="TEAM 3" maxlength="24"></div><div class="field"><label>Second match \u2014 right team</label><input id="scrimmageNextRight" value="TEAM 4" maxlength="24"></div></div></div><button class="primary wide" style="margin-top:16px" type="button" data-action="start-scrimmage">OPEN CONTROLLER</button>`;
      modal.showModal();
      refreshScrimmageVenues();
      void loadVenueDirectory();
    }
    function localDateValue() {
      const today = /* @__PURE__ */ new Date();
      return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
    }
    function parkActiveWorkspace() {
      if (coinConfirming) {
        toast("Wait for the current result to finish saving, then try again.");
        return false;
      }
      stopFrame();
      stopControllerAudio();
      const controller = state.controller;
      const anchor = controller?.activeAnchor;
      if (anchor) {
        const remaining = anchoredRemaining(anchor);
        if (anchor.kind === "break") {
          controller.breakMs = remaining;
          controller.phase = "BREAK_PAUSED";
        } else {
          controller.gameMs = remaining;
          if (controller.activeMatch) controller.activeMatch.gameMs = remaining;
          controller.phase = "GAME_PAUSED";
        }
        controller.activeAnchor = null;
      }
      save();
      return true;
    }
    function resumeSavedSession(eventId) {
      const stored = state.eventWorkspaces?.[eventId];
      if (!stored?.event || stored.event.id !== eventId) return toast("That saved session could not be found on this device.");
      if (stored.event.source === "PBN") {
        const shared = (state.remoteEvents || []).find((event) => event.id === eventId);
        if (!shared) return toast("Reopen this shared event from My PBN events when it is available.");
        return void activateRemoteEvent(shared);
      }
      if (state.activeEventId === eventId) return route(state.session?.active ? "live-controller" : "event-dashboard");
      const workspace = clone(stored);
      if (!parkActiveWorkspace()) return;
      state.activeEventId = eventId;
      state.event = workspace.event;
      if (workspace.league) state.league = workspace.league;
      for (const key of ["divisions", "teams", "fields", "staff", "schedule", "standings"]) state[key] = clone(workspace[key] || []);
      state.controller = normalizeControllerState(workspace.controller || emptyControllerForEvent(eventId));
      state.sync = { ...clone(defaultState.sync), ...workspace.sync };
      if (state.controller.activeAnchor) {
        const anchor = state.controller.activeAnchor;
        const remaining = anchoredRemaining(anchor);
        if (anchor.kind === "break") state.controller.breakMs = remaining;
        else {
          state.controller.gameMs = remaining;
          if (state.controller.activeMatch) state.controller.activeMatch.gameMs = remaining;
        }
        state.controller.phase = anchor.kind === "break" ? "BREAK_PAUSED" : "GAME_PAUSED";
        state.controller.activeAnchor = null;
      }
      state.scheduleDraft = clone(workspace.scheduleDraft || { ...defaultState.scheduleDraft, eventId, fields: state.fields.length, generated: false, published: false });
      state.session = clone(workspace.session || { ...defaultState.session, eventId, label: state.event.name });
      coinConfirming = false;
      logAction("SAVED_SESSION_OPENED", { eventId });
      route(state.session.active && state.controller.activeMatch ? "live-controller" : "event-dashboard");
    }
    function showNewEventSetup(preset = {}) {
      const organizers = organizerManager.context();
      if (!playerController && !preset.organizerId) {
        const league = organizers.leagues[0], field = organizers.fields[0];
        if (!league && !field) return toast("Set up your league or verify your venue to use Event Control.");
        preset = { ...preset, organizerType: league ? "LEAGUE" : "FIELD", organizerId: (league || field).id, competitionType: "RANKED" };
      }
      if (playerController) preset = { organizerType: "PERSONAL", competitionType: "PRACTICE", eventScope: "ONE_OFF" };
      const date = localDateValue();
      newEventRegistrationDraft = { ...defaultRegistrationProfile(date), ...preset };
      modalBody.innerHTML = `<h2>Start New Event</h2><p class="muted">Build your tournament privately. Add your existing teams, choose the rules and playing fields, then publish to GameTime only when you are ready.</p>
  ${state.session?.active ? `<p class="muted">Creating this event pauses and saves your current session so you can return to it.</p>` : ""}
  <div class="field-grid">
    <div class="field"><label for="newEventName">Event name</label><input id="newEventName" maxlength="100" required placeholder="Practice day or tournament name"></div>
    <div class="field"><label for="eventStartDate">Date</label><input id="eventStartDate" type="date" value="${date}" required></div>
    <div class="field"><label for="newEventStartTime">First match</label><input id="newEventStartTime" type="time" value="09:00" required></div>
    <div class="field" hidden><label for="venueRegion">Venue region</label><select id="venueRegion"><option value="">All regions</option></select></div>
    <div class="field"><label for="eventVenue">Venue</label><select id="eventVenue" required>${optionMarkup(venueOptions("", ""), "")}</select></div>
    <div class="field" hidden><label for="customVenue">Venue name</label><input id="customVenue" maxlength="160" disabled></div>
    ${selectField("eventFormat", "Scoring preset", SCORING_PRESETS, "Race-to")}
    ${selectField("eventPointLimit", "Race-to points", numberOptions(1, 7, (n) => `${n} ${n === 1 ? "point" : "points"}`), 3)}
    ${selectField("newEventDeck", "Deck style", [["single", "Single deck"], ["split", "Split deck"]], "single")}
    ${selectField("newEventField", "Number of playing fields", numberOptions(1, 32, (n) => `${n} fields`), 1)}
    ${registrationFields("newEventRegistration", newEventRegistrationDraft, organizerManager.context())}
    <div class="field setup-full"><label for="newEventTeams">Existing teams (optional) \u2014 one team per line</label><textarea id="newEventTeams" rows="6" maxlength="5184" placeholder="Team 1&#10;Team 2&#10;Team 3"></textarea></div>
    ${selectField("newEventDraw", "Match draw", [["ROUND_ROBIN", "Round robin \u2014 every team plays every other team"], ["OPENING_ROUND", "Opening pairs \u2014 list teams in bracket order"]], "ROUND_ROBIN")}
    ${tournamentTimingFields("newEvent")}<p class="muted setup-full">Leave teams empty to publish and collect registrations first. Opening pairs use your list order; round robin gives every team the same opponents.</p>
  </div><div class="button-row"><button class="secondary" value="cancel" formnovalidate>CANCEL</button><button class="primary" type="button" data-action="create-local-event">CREATE EVENT</button></div>`;
      modal.querySelector(".close").formNoValidate = true;
      modal.showModal();
      refreshVenueOptions();
      updateEventPointLimit("Race-to");
      loadVenueDirectory();
    }
    function createLocalEvent() {
      if (!modal.querySelector("form").reportValidity()) return;
      const name = $("#newEventName").value.trim();
      const date = $("#eventStartDate").value;
      const startTime = $("#newEventStartTime").value;
      const venue = $("#eventVenue").value === OTHER_VENUE ? $("#customVenue").value.trim() : $("#eventVenue").value;
      const format2 = $("#eventFormat").value;
      const pointLimit = format2 === "Race-to" ? Number($("#eventPointLimit").value) : null;
      const deckStyle = $("#newEventDeck").value;
      const fieldCount = Number($("#newEventField").value);
      const fieldName = "Field 1";
      const registrationProfile = readRegistrationFields("newEventRegistration", newEventRegistrationDraft || {}, organizerManager.context());
      const divisionName = registrationProfile.divisions[0].name.trim();
      const teams = $("#newEventTeams").value.split(/\r?\n/).map((name2) => name2.trim()).filter(Boolean);
      const eventId = `local-event-${crypto.randomUUID()}`;
      const fields = Array.from({ length: fieldCount }, (_, i) => ({ id: `${eventId}-field-${i + 1}`, name: `Field ${i + 1}`, pitLeft: "Pit 1", pitRight: "Pit 2" }));
      let matchTerms;
      try {
        matchTerms = readTournamentTiming("newEvent");
      } catch (error) {
        return toast(error.message);
      }
      const slotMinutes = Math.ceil(matchTerms.matchMinutes + matchTerms.betweenMatchesSeconds / 60), draw = $("#newEventDraw").value;
      let schedule;
      try {
        schedule = teams.length ? scheduleTournament({ pairs: tournamentPairings(teams, eventId, draw), fields, startDate: date, start: startTime, slotMinutes, restSlots: 1 }) : [];
      } catch (error) {
        return toast(error.message);
      }
      if (deckStyle === "split" && teams.length && teams.length < 4) return toast("Split deck needs at least four teams.");
      if (!name || !venue || !divisionName) return toast("Enter an event name, venue and division.");
      if (!parkActiveWorkspace()) return;
      state.activeEventId = eventId;
      state.event = { id: eventId, source: "local", eventType: "Paintball tournament", visibility: "PRIVATE", registrationProfile, matchTerms, draw, name, startDate: date, endDate: date, startTime, date: remoteEventDateLabel({ startDate: date, endDate: date, startTime }), venue, format: format2, pointLimit, deckStyle, status: "Draft" };
      state.sync = clone(defaultState.sync);
      state.event.fieldId = venueDirectory.find((field) => field.name === venue)?.id || null;
      state.league = { id: `${eventId}-league`, name: "GameTime event", season: date.slice(0, 4) };
      const divisionId = registrationProfile.divisions[0].id;
      const fieldId = `${eventId}-field-1`;
      state.divisions = [{ id: divisionId, name: divisionName, teams: teams.length, teamNames: teams, format: format2 }];
      state.teams = teams;
      state.fields = fields;
      state.staff = [];
      state.standings = [];
      state.schedule = schedule.map((match) => ({ ...match, divisionId }));
      state.controller = emptyControllerForEvent(eventId);
      state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId, step: 1, days: 1, fields: fieldCount, start: startTime, matchMinutes: slotMinutes, breaks: "", generated: schedule.length > 0, published: false, version: 1 };
      state.session = { active: false, type: "event", eventId, label: name, format: format2, pointLimit, deckStyle };
      logAction("LOCAL_EVENT_CREATED", { eventId, deckStyle, teams: teams.length, matches: state.schedule.length });
      modal.close();
      route("event-dashboard");
    }
    function teamId(prefix) {
      return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
    function scrimmageMatch(id, left, right, eventId = state.activeEventId || state.event?.id || null) {
      const scheduled = state.schedule.find((row) => row.id === id);
      const leftTeamId = teamId(`${id}-left`);
      const rightTeamId = teamId(`${id}-right`);
      return { id, eventId, leftEntryId: scheduled?.leftEntryId ?? null, rightEntryId: scheduled?.rightEntryId ?? null, leftTeamId, rightTeamId, leftTeam: left, rightTeam: right, leftScore: 0, rightScore: 0, leftPhysicalTeamId: leftTeamId, rightPhysicalTeamId: rightTeamId, leftPhysicalTeam: left, rightPhysicalTeam: right, gameMs: 6e5 };
    }
    function startScrimmage() {
      const venue = venueDirectory.find((field) => field.id === $("#scrimmageVenue")?.value);
      const left = $("#scrimmageLeft").value.trim() || "TEAM 1";
      const right = $("#scrimmageRight").value.trim() || "TEAM 2";
      const format2 = $("#scrimmageFormat").value;
      const pointLimit = Number($("#scrimmagePointLimit").value);
      let practiceMercy;
      try {
        practiceMercy = parseMercyRuleLead($("#scrimmageMercyRuleLead")?.value ?? "");
      } catch (error) {
        return toast(error.message);
      }
      const deckStyle = $("#scrimmageDeck").value;
      const c = clone(defaultState.controller);
      const localEventId = `local-scrimmage-${crypto.randomUUID()}`;
      if (!parkActiveWorkspace()) return;
      state.activeEventId = localEventId;
      const date = localDateValue();
      state.event = { id: localEventId, source: "local", eventType: "Paintball scrimmage", name: `${left} vs ${right}`, date, startDate: date, endDate: date, venue: "Local practice", format: format2, pointLimit: format2 === "race-to" ? pointLimit : "", status: "Local", mercyRuleLead: practiceMercy };
      state.sync = clone(defaultState.sync);
      if (venue) {
        state.event.venue = venue.name;
        state.event.fieldId = venue.id;
      }
      state.event.deckStyle = deckStyle;
      const clock = /* @__PURE__ */ new Date();
      state.event.startTime = `${String(clock.getHours()).padStart(2, "0")}:${String(clock.getMinutes()).padStart(2, "0")}`;
      c.eventId = localEventId;
      c.activeMatch = scrimmageMatch(`scrimmage-${Date.now()}`, left, right, localEventId);
      if (deckStyle === "split") {
        const nextLeft = $("#scrimmageNextLeft").value.trim() || "TEAM 3";
        const nextRight = $("#scrimmageNextRight").value.trim() || "TEAM 4";
        c.inactiveMatch = scrimmageMatch(`scrimmage-next-${Date.now()}`, nextLeft, nextRight, localEventId);
      } else c.inactiveMatch = null;
      state.controller = normalizeControllerState(c);
      state.league = { id: `${localEventId}-league`, name: "Local practice", season: date.slice(0, 4) };
      state.divisions = [];
      state.teams = [c.activeMatch.leftTeam, c.activeMatch.rightTeam, ...c.inactiveMatch ? [c.inactiveMatch.leftTeam, c.inactiveMatch.rightTeam] : []];
      state.fields = [{ id: `${localEventId}-field-1`, name: "Practice field", pitLeft: "Pit 1", pitRight: "Pit 2" }];
      state.staff = [];
      state.schedule = [c.activeMatch, c.inactiveMatch].filter(Boolean).map((match, index) => ({ id: match.id, eventId: localEventId, left: match.leftTeam, right: match.rightTeam, field: "Practice field", time: state.event.startTime, status: index ? "Scheduled" : "On deck" }));
      state.standings = [];
      state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: localEventId, days: 1, fields: 1, generated: false, published: false };
      state.session = { active: true, type: "scrimmage", eventId: localEventId, label: `${left} vs ${right}`, format: format2, pointLimit, deckStyle };
      logAction("SCRIMMAGE_STARTED", { left, right, format: format2, pointLimit, deckStyle });
      modal.close();
      route("live-controller");
      if (venue && state.authMode === "member" && modalBody.dataset.practiceOnly !== "true") void publishCurrentEvent();
    }
    function runEvent() {
      if (!controllerMatchesProduct(state.event)) return toast("Open this event in its controller workspace.");
      const eventId = state.activeEventId || state.event?.id;
      if (!eventId || eventId !== state.event?.id) return toast("This event could not be identified. Reopen it from My PBN events.");
      if (!state.schedule.length) return toast("Add teams and build a schedule before running this event.");
      const configuredDeck = state.event.matchTerms?.deckStyle || state.event.deckStyle;
      if (!state.session?.active || state.session?.type !== "event" || state.session?.eventId !== eventId || !state.controller?.activeMatch) {
        const c = clone(defaultState.controller);
        const active = nextScheduledMatch() || state.schedule[0];
        const inactive = state.schedule.find((match) => match.id !== active.id && !completedMatches(state.controller)[match.id]);
        if (active.eventId && active.eventId !== eventId) return toast("That match belongs to a different event.");
        c.eventId = eventId;
        c.activeMatch = scrimmageMatch(active.id, active.left, active.right, eventId);
        c.inactiveMatch = controllerDeckStyle(configuredDeck, Boolean(inactive)) === "split" ? scrimmageMatch(inactive.id, inactive.left, inactive.right, eventId) : null;
        state.controller = applyMatchTerms(c, state.event.matchTerms);
      }
      const deckStyle = controllerDeckStyle(configuredDeck, Boolean(state.controller.inactiveMatch));
      if (deckStyle === "single") state.controller.inactiveMatch = null;
      state.session = { active: true, type: "event", eventId, label: state.event.name, format: state.event.format, pointLimit: state.event.pointLimit || null, deckStyle };
      logAction("EVENT_CONTROL_OPENED", { eventId });
      route("live-controller");
    }
    function nextScheduledMatch() {
      return nextEventMatch(state.schedule, state.controller);
    }
    async function openNextMatch() {
      if (state.controller.phase !== "MATCH_COMPLETE" || state.event.coinChallenge) return;
      if (state.event.source === "PBN") {
        await flushControllerSync();
        if (state.sync.pending || state.sync.error || state.sync.conflict) return toast("Save the final score to GameTime before opening the next match.");
      }
      const active = nextScheduledMatch();
      if (!active) return;
      const completed = completedMatches(state.controller), c = emptyControllerForEvent(state.activeEventId);
      c.completedMatches = completed;
      c.activeMatch = scrimmageMatch(active.id, active.left, active.right, state.activeEventId);
      const inactive = state.schedule.find((match) => match.id !== active.id && !completed[match.id]);
      c.inactiveMatch = currentDeckStyle() === "split" && inactive ? scrimmageMatch(inactive.id, inactive.left, inactive.right, state.activeEventId) : null;
      state.controller = applyMatchTerms(c, state.event.matchTerms);
      if (state.event.matchTerms?.betweenMatchesSeconds != null) state.controller.breakMs = state.event.matchTerms.betweenMatchesSeconds * 1e3;
      state.session.active = true;
      logAction("NEXT_MATCH_OPENED", { matchId: active.id });
      route("live-controller");
    }
    async function publishTournamentListing() {
      return savePublication(true);
    }
    async function publishCurrentEvent() {
      if (publishingEvent || state.authMode !== "member" || state.event?.source === "PBN") return;
      const localId = state.activeEventId, generation = accountGeneration;
      if (!localId || !state.schedule.length && state.event.eventType !== "Paintball tournament") return toast("Add the opening teams and schedule before saving the event.");
      captureActiveEventWorkspace();
      state.pendingCreations ||= {};
      if (!state.pendingCreations[localId]) {
        const snapshot = clone(state.eventWorkspaces[localId]);
        delete snapshot.sync;
        delete snapshot.recovery;
        const event = state.event, format2 = scoringPreset(event.format);
        state.pendingCreations[localId] = { requestId: crypto.randomUUID(), event: { registrationProfile: event.registrationProfile, matchTerms: event.matchTerms, name: event.name, venue: event.venue, fieldId: event.fieldId || void 0, startDate: event.startDate, endDate: event.endDate || event.startDate, startTime: event.startTime || "09:00", eventType: event.eventType === "Paintball scrimmage" ? "Paintball scrimmage" : "Paintball tournament", format: /uncapped/i.test(format2) ? "Uncapped" : format2, pointLimit: event.pointLimit || 3, deckStyle: currentDeckStyle() === "split" ? "SPLIT" : "SINGLE", visibility: "PRIVATE" }, snapshot };
      }
      const payload = state.pendingCreations[localId];
      publishingEvent = true;
      save();
      if (!modal.open) render();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to save this event.");
        const created = payload.createdId ? { id: payload.createdId } : await authRequest("/api/game-time/player/controller-events", { method: "POST", body: JSON.stringify({ requestId: payload.requestId, event: payload.event, snapshot: payload.snapshot }) }, session.token);
        if (generation !== accountGeneration) return;
        payload.createdId = created.id;
        delete payload.error;
        save();
        await loadRemoteEvents(session.token);
        if (generation !== accountGeneration) return;
        if (state.activeEventId !== localId) {
          save();
          toast("Event saved to GameTime. Open it from My PBN events.");
          return;
        }
        const event = state.remoteEvents.find((event2) => event2.id === created.id);
        if (!event) throw Error("Event saved. Retry to load it from GameTime.");
        await activateRemoteEvent(event, { openControl: false });
        if (state.activeEventId !== created.id) throw Error("Event saved. Retry to load its shared score.");
        const local2 = state.eventWorkspaces[localId];
        const remap = (value) => Array.isArray(value) ? value.map(remap) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === "eventId" ? created.id : remap(item)])) : value;
        if (local2) {
          for (const key of ["controller", "session", "schedule", "scheduleDraft", "teams", "fields", "divisions", "standings"]) if (local2[key] !== void 0) state[key] = remap(clone(local2[key]));
          state.controller = normalizeControllerState(state.controller);
          if ((state.sync.revision || 0) > 1) {
            state.sync.conflict = true;
            state.sync.error = "Another Controller already updated this new event. Review both copies to continue.";
          }
        }
        delete state.pendingCreations[localId];
        delete state.eventWorkspaces[localId];
        logAction("CREATED_EVENT_CONNECTED", { eventId: created.id });
        route(state.session.active && state.controller.activeMatch ? "live-controller" : "event-dashboard");
        toast("Event saved to GameTime. Your event code is ready.");
        return created.id;
      } catch (error) {
        if (generation === accountGeneration) {
          if (error.status === 400 && !payload.createdId) delete state.pendingCreations[localId];
          else if (state.pendingCreations[localId]) state.pendingCreations[localId].error = error.message;
          save();
          toast(error.message || "Event kept on this device. Retry saving to GameTime.");
        }
      } finally {
        if (generation === accountGeneration) {
          publishingEvent = false;
          if (!modal.open) render();
        }
      }
    }
    function exportLog() {
      const blob = new Blob([JSON.stringify({ exportedAt: now(), eventId: state.activeEventId || state.event?.id, event: state.event, actions: getEventLog() }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pbn-event-action-log.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Local action log exported.");
    }
    async function submitAuthentication(form) {
      if (authBusy) return;
      authBusy = true;
      renderLogin();
      const isSignUp = form.id === "signUpForm";
      const body = {
        email: form.querySelector("#authEmail")?.value.trim(),
        password: form.querySelector("#authPassword")?.value
      };
      if (isSignUp) Object.assign(body, {
        firstName: form.querySelector("#authFirstName")?.value.trim(),
        lastName: form.querySelector("#authLastName")?.value.trim(),
        confirmPassword: form.querySelector("#authConfirmPassword")?.value,
        agreeToTerms: Boolean(form.querySelector("#authTerms")?.checked)
      });
      try {
        const session = await authRequest(`/api/mobile-auth/${isSignUp ? "sign-up" : "sign-in"}`, { method: "POST", body: JSON.stringify(body) });
        await acceptAuthSession(session);
        toast(isSignUp ? "PBN account created." : "Signed in securely.");
      } catch (error) {
        authBusy = false;
        renderLogin();
        const errorElement = $("#authError");
        if (errorElement) errorElement.textContent = error.message || "Unable to sign in right now.";
      }
      authBusy = false;
    }
    async function signOut(force = false) {
      controllerTraining.stop();
      learning.reset();
      ndaApproved = false;
      if (!parkActiveWorkspace() && !force) return;
      save();
      accountGeneration += 1;
      fieldManager.reset();
      organizerManager.reset();
      permanentDelete.reset();
      newEventRegistrationDraft = null;
      managerLeagueFilter = "";
      managerMatchFilter = "all";
      staffAuthReady = false;
      publishingEvent = false;
      publishingListing = false;
      listingMutation = null;
      openingEventId = null;
      staffLookup += 1;
      clearTimeout(syncTimer);
      remoteRevisions.clear();
      coinConfirmations.clear();
      coinSyncedScores.clear();
      const session = await readSecureSession();
      sessionStorage.setItem("pbn-controller-signed-out", "1");
      await clearSecureSession();
      state = clone(defaultState);
      state.activeEventId = null;
      state.eventWorkspaces = {};
      state.route = "login";
      staffPreview = null;
      staffManagement = null;
      staffMineView = null;
      staffRoleRequest = null;
      staffBusy = false;
      staffManagementBusy = false;
      if (modal.open) modal.close();
      render();
      try {
        if (session?.token) await authRequest("/api/mobile-auth/sign-out", { method: "POST" }, session.token);
      } catch {
      }
    }
    function confirmAccountDeletion() {
      modalBody.innerHTML = `<h2>Delete PBN account?</h2><p class="muted">Your account will be disabled immediately and scheduled for permanent deletion. This signs you out everywhere.</p><div class="button-row"><button class="secondary" value="cancel">CANCEL</button><button class="danger" type="button" data-action="confirm-delete-account">DELETE ACCOUNT</button></div>`;
      modal.showModal();
    }
    async function deleteAccount() {
      const session = await readSecureSession();
      if (!session?.token) return signOut();
      try {
        await authRequest("/api/mobile-auth/delete-account", { method: "DELETE" }, session.token);
        modal.close();
        await signOut();
        toast("Account scheduled for deletion.");
      } catch (error) {
        toast(error.message || "Account deletion failed.");
      }
    }
    function emptyControllerForEvent(eventId) {
      const controller = clone(defaultState.controller);
      controller.eventId = eventId;
      controller.activeMatch = null;
      controller.inactiveMatch = null;
      controller.phase = "READY";
      controller.activeAnchor = null;
      controller.pendingBaseSide = null;
      controller.pointHistory = [];
      controller.undoStack = [];
      return controller;
    }
    async function activateRemoteEvent(selected, { openControl = playerController, leagueTask = "" } = {}) {
      if (!controllerMatchesProduct(selected)) return toast(playerController ? "Open this organizer event in PBN Field Manager." : "Open this match in the Game Time Match Controller.");
      if (coinConfirming) return toast("Wait for the current result to finish saving, then try again.");
      const previousEventId = state.activeEventId;
      save();
      if (!await restoreControllerWorkspace(selected.id)) return;
      if (state.activeEventId !== previousEventId || modal.open) return;
      const eventId = selected.id;
      const stored = state.eventWorkspaces?.[eventId];
      if (eventId !== state.activeEventId && !parkActiveWorkspace()) return;
      const eventRecord = {
        ...stored?.event || {},
        id: eventId,
        source: "PBN",
        eventCode: selected.canViewEventCode === true ? selected.eventCode : void 0,
        canViewEventCode: selected.canViewEventCode === true,
        name: String(selected.name).replace(/[<>"`]/g, ""),
        date: remoteEventDateLabel(selected),
        ...eventDates(selected),
        venue: String(selected.venue).replace(/[<>"`]/g, ""),
        format: selected.format || selected.eventType,
        eventType: selected.eventType,
        staffOperator: selected.staffOperator === true,
        fieldId: selected.fieldId || stored?.event?.fieldId || null,
        pointLimit: selected.pointLimit || "",
        matchTerms: selected.matchTerms || stored?.event?.matchTerms || null,
        publishedToGameTime: selected.publishedToGameTime === true,
        registrationProfile: selected.registrationProfile || stored?.event?.registrationProfile || null,
        publication: selected.publication || stored?.event?.publication || {},
        agreementRevision: selected.agreementRevision || null,
        coinChallenge: selected.coinChallenge === true,
        coinResult: stored?.event?.coinResult || selected.coinResult || null,
        deckStyle: selected.deckStyle || "",
        visibility: selected.visibility,
        status: selected.status === "DRAFT" ? "Draft" : selected.status
      };
      const settings = eventRecord.controllerSettings;
      if (eventSettingsLocked(eventRecord)) {
        delete eventRecord.controllerSettings;
      } else if (settings) {
        const { name, startDate, endDate, startTime, venue, format: format2, pointLimit, matchTerms } = settings;
        Object.assign(eventRecord, { name, startDate, endDate, startTime, venue, format: format2, pointLimit, ...matchTerms ? { matchTerms } : {}, date: remoteEventDateLabel(settings) });
      }
      const scheduleSource = stored?.schedule || (Array.isArray(selected.schedule) ? selected.schedule : []);
      const schedule = scheduleSource.map((match) => ({ ...match, left: String(match.left).replace(/[<>"`]/g, ""), right: String(match.right).replace(/[<>"`]/g, ""), eventId }));
      state.activeEventId = eventId;
      coinConfirming = false;
      state.event = eventRecord;
      staffManagement = null;
      staffManagementError = "";
      state.sync = { ...clone(defaultState.sync), ...stored?.sync, revision: remoteRevisions.get(eventId) ?? 0 };
      if (stored?.league) state.league = clone(stored.league);
      state.divisions = clone(stored?.divisions || (Array.isArray(selected.divisions) ? selected.divisions : []));
      state.teams = clone(stored?.teams || (Array.isArray(selected.teams) ? selected.teams : []));
      state.fields = clone(stored?.fields || (Array.isArray(selected.fields) ? selected.fields : []));
      state.staff = clone(stored?.staff || (Array.isArray(selected.staff) ? selected.staff : []));
      state.schedule = clone(schedule);
      state.standings = clone(stored?.standings || (Array.isArray(selected.standings) ? selected.standings : []));
      state.controller = normalizeControllerState(clone(stored?.controller?.eventId === eventId ? stored.controller : emptyControllerForEvent(eventId)));
      state.scheduleDraft = clone(stored?.scheduleDraft || { ...defaultState.scheduleDraft, eventId, days: selected.endDate && selected.endDate !== selected.startDate ? 2 : 1, fields: 0, generated: false, published: false });
      const session = stored?.session?.eventId === eventId ? stored.session : { active: false, type: null, eventId, deckStyle: eventRecord.deckStyle || null };
      state.session = { ...session, label: eventRecord.name, format: eventRecord.format, pointLimit: eventRecord.pointLimit || null };
      save();
      if (leagueTask === "setup" && !state.sync.conflict) {
        const next = !state.fields.length ? "fields" : !state.teams.length ? "teams" : !state.schedule.length ? "schedule-builder" : "publishing";
        route(next);
      } else if (leagueTask === "scores") route("standings");
      else if (openControl && !state.sync.conflict && state.schedule.length) runEvent();
      else route("event-dashboard");
    }
    document.addEventListener("click", (event) => {
      if (event.target.closest(".pbn-nda")) return;
      if (state.authenticated && !ndaApproved) return;
      if (learning.handleClick(event)) return;
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      if (button.dataset.route === "field-hub" && guideNode?.guideStatus().complete) fullVenue = true;
      if (button.dataset.route === "event-library" && state.route === "field-hub" && fullVenue && guideNode?.guideStatus().complete) {
        const status = guideNode.guideStatus();
        if (!status.hasLeague) return openVenueStep("league");
      }
      if (button.dataset.route) return route(button.dataset.route);
      if (button.dataset.clockSeconds) {
        setBreakClock(Number(button.dataset.clockSeconds) * 1e3);
        return;
      }
      if (button.dataset.playerPath) {
        navigateToGameTime(button.dataset.playerPath);
        return;
      }
      const action = button.dataset.action;
      if (action === "venue-guide") {
        if (state.route === "settings") route("field-hub");
        return openVenueStep("profile");
      }
      if (action === "venue-claim-another") {
        fieldManager.snapshot().mode = "claim";
        route("field-hub");
        fullVenue = true;
        renderFieldHub();
        return;
      }
      if (action === "venue-events") return route("all-events");
      if (action === "schedule-field-event") {
        if (fieldManager.snapshot().selected) return beginVenueEvent();
        const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
        const leagueId = guideNode?.guideStatus().leagueId;
        return showNewEventSetup(leagueId ? { organizerType: "LEAGUE", organizerId: leagueId } : field ? { organizerType: "FIELD", organizerId: field.id } : {});
      }
      if (action === "venue-league") return guideNode?.guideStatus().hasLeague ? route("event-library") : openVenueStep("league");
      if (action === "venue-tour-start") {
        if (state.route !== "field-hub") route("field-hub");
        fullVenue = true;
        tourStep = 0;
        renderFieldHub();
        return;
      }
      if (action === "venue-tour-next" && tourStep < 2) {
        tourStep++;
        renderFieldHub();
        return;
      }
      if (action === "venue-tour-finish" || action === "venue-tour-next") {
        button.disabled = true;
        const current = guideNode;
        void current.finishTour().then(() => {
          if (current === guideNode) {
            tourStep = -1;
            if (state.route === "field-hub") renderFieldHub();
          }
        }).catch((error) => {
          button.disabled = false;
          toast(error.message);
        });
        return;
      }
      if (action === "select-start-role") {
        fullVenue = false;
        const destinations2 = { field: "field-hub", league: "event-library", player: "match-control", overview: "command-home" };
        const selection = button.dataset.startRole;
        if (!Object.prototype.hasOwnProperty.call(destinations2, selection)) return;
        state.startRole = selection;
        save();
        route(destinations2[selection]);
        return;
      } else if (action === "filter-manager-league") {
        managerLeagueFilter = button.dataset.league || "";
        renderCommandHome();
        return;
      } else if (action === "filter-manager-matches") {
        managerMatchFilter = ["all", "tournament", "scrimmage", "challenge"].includes(button.dataset.kind) ? button.dataset.kind : "all";
        renderMatchControl();
        return;
      } else if (action === "demo-login") {
        if (!ndaApproved) {
          toast("Sign in and complete the NDA to use Controller.");
          return;
        }
        state.authenticated = true;
        state.authMode = "demo";
        logAction("OFFLINE_DEMO_STARTED");
        route("command-home");
      } else if (action === "toggle-auth") {
        authView = authView === "sign-in" ? "sign-up" : "sign-in";
        renderLogin();
      } else if (action === "open-remote-event") {
        const selected = (state.remoteEvents || []).find((item) => item.id === button.dataset.eventId);
        if (!selected) return toast("That PBN event is no longer available.");
        const leagueTask = button.dataset.leagueTask || "";
        void activateRemoteEvent(selected, { openControl: playerController && !leagueTask, leagueTask });
      } else if (action === "desk-calendar-date" || action === "desk-calendar-today" || action === "desk-calendar-shift") {
        if (action === "desk-calendar-today") deskCalendar.selectedDate = calendarToday();
        else if (action === "desk-calendar-date" && calendarDate(button.dataset.date)) deskCalendar.selectedDate = button.dataset.date;
        else if (action === "desk-calendar-shift" && [-5, 5].includes(Number(button.dataset.days))) deskCalendar.selectedDate = deskCalendar.mode === "list" ? shiftCalendarMonth(deskCalendar.selectedDate, Math.sign(Number(button.dataset.days))) : shiftCalendarDay(deskCalendar.selectedDate, Number(button.dataset.days));
        renderCommandHome();
        const focus = action === "desk-calendar-today" ? '[data-action="desk-calendar-today"]' : action === "desk-calendar-shift" ? `[data-action="desk-calendar-shift"][data-days="${Number(button.dataset.days)}"]` : `[data-action="desk-calendar-date"][data-date="${deskCalendar.selectedDate}"]`;
        app.querySelector(focus)?.focus({ preventScroll: true });
      } else if (action === "desk-calendar-mode") {
        deskCalendar.mode = button.dataset.mode === "list" ? "list" : "calendar";
        renderCommandHome();
        app.querySelector(`[data-action="desk-calendar-mode"][data-mode="${deskCalendar.mode}"]`)?.focus({ preventScroll: true });
      } else if (action === "filter-desk-events") {
        deskFilter = ["all", "published", "drafts"].includes(button.dataset.filter) ? button.dataset.filter : "all";
        renderCommandHome();
        app.querySelector(`.desk-filters [data-filter="${deskFilter}"]`)?.focus({ preventScroll: true });
      } else if (action === "refresh-events") void refreshRemoteEvents();
      else if (action === "manage-listing") showListingAction(button.dataset.eventId, button.dataset.listingAction);
      else if (action === "confirm-listing-action") void changeListingVisibility(button.dataset.eventId, button.dataset.listingAction, button.dataset.expectedVisibility);
      else if (action === "publish-event") void publishCurrentEvent();
      else if (action === "publish-public-event") void publishTournamentListing();
      else if (action === "edit-tournament-draw") showTournamentDraw();
      else if (action === "showcase-controller") void (async () => {
        try {
          await flushControllerSync();
          const session = await readSecureSession();
          await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(state.activeEventId) + "/showcase", { method: "POST", body: JSON.stringify({ action: "MODE", mode: "CONTROLLER" }) }, session.token);
          await restoreControllerWorkspace(state.activeEventId, true);
          const stored = state.eventWorkspaces[state.activeEventId];
          state.controller = clone(stored.controller);
          state.event = { ...state.event, ...stored.event, showcaseMode: "CONTROLLER" };
          state.sync = clone(stored.sync);
          renderController();
          toast("Teams simulated. You operate the controller.");
        } catch (error) {
          toast(error.message);
        }
      })();
      else if (action === "assign-captain-entries") void assignCaptainEntries();
      else if (action === "load-registered-teams") void loadRegisteredTeams();
      else if (action === "save-tournament-draw") saveTournamentDraw();
      else if (action === "retry-sync") void retryControllerSync();
      else if (action === "review-sync") void reviewSyncConflict();
      else if (action === "use-server-score") resolveSyncConflict(false);
      else if (action === "use-local-score") resolveSyncConflict(true);
      else if (action === "refresh-staff") void loadStaffManagement(staffManagement?.selectedDay);
      else if (action === "claim-staff-role") void claimStaffRole(button.dataset.roleId);
      else if (action === "leave-staff-role") void leaveStaffRole(button.dataset.shiftId);
      else if (action === "open-staff-controller") {
        if (modal.open) modal.close();
        void openStaffController();
      } else if (action === "resume-staff-role") {
        if (staffMineView?.active) void lookupStaffEvent(staffMineView.active.code, staffMineView.active.day);
      } else if (action === "finish-staff-day") showFinishStaffDay();
      else if (action === "confirm-finish-staff") void finishStaffDay();
      else if (action === "next-match") openNextMatch();
      else if (action === "copy-event-code") void copyEventCode();
      else if (action === "share-staff-invite") void shareStaffInvite();
      else if (action === "send-staff-invite") void sendStaffInvite();
      else if (action === "copy-staff-day") void copyStaffDayLink();
      else if (action === "sign-out") signOut();
      else if (action === "delete-account") confirmAccountDeletion();
      else if (action === "confirm-delete-account") deleteAccount();
      else if (action === "open-scrimmage") window.open(authApiOrigin() + "/game-time/app/scrimmages", "_blank");
      else if (action === "open-practice") showScrimmageSetup(true);
      else if (action === "open-challenge") window.open(authApiOrigin() + "/game-time/app/challenges", "_blank");
      else if (action === "start-scrimmage") startScrimmage();
      else if (action === "open-new-event") showNewEventSetup();
      else if (action === "create-local-event") createLocalEvent();
      else if (action === "resume-saved-session") resumeSavedSession(button.dataset.eventId);
      else if (action === "run-event") runEvent();
      else if (action === "connection") showConnection();
      else if (action === "save-connection") saveConnection();
      else if (action === "test-announcements") testAnnouncements();
      else if (action === "schedule-back") {
        saveScheduleStep(button.form);
        state.scheduleDraft.step = Math.max(1, state.scheduleDraft.step - 1);
        save();
        renderScheduleBuilder();
      } else if (action === "publish-schedule") {
        state.scheduleDraft.published = true;
        state.event.status = "Published";
        logAction("SCHEDULE_PUBLISHED", { version: state.scheduleDraft.version });
        renderMasterSchedule();
      } else if (action === "start-break") startBreak();
      else if (action === "team-timeout") {
        const match = state.controller.activeMatch;
        applyCaptainTimeout(button.dataset.side === "left" ? match?.leftTeamId : match?.rightTeamId);
      } else if (action === "pause") pauseClock();
      else if (action === "base") base();
      else if (action === "manual-towel") {
        const match = state.controller.activeMatch;
        if (match) manualTowel(startingEnd(match, button.dataset.side));
      } else if (action === "field-connections" && !playerController) void showFieldConnections();
      else if (action === "create-field-link") void createFieldLink(button.dataset.role, button.dataset.teamId);
      else if (action === "revoke-field-link") void revokeFieldLink(button.dataset.linkId);
      else if (action === "copy-field-link") void copyFieldLink(button.dataset.linkId);
      else if (action === "select-point-team") selectPointTeam(button.dataset.side);
      else if (action === "point-type") choosePointType(button.dataset.kind);
      else if (action === "team-timeouts") showControllerTools();
      else if (action === "add-registration-division" || action === "remove-registration-division") {
        const profile = readRegistrationFields("publicationRegistration", state.event.registrationProfile || {}, organizerManager.context());
        if (action === "add-registration-division") {
          if (profile.divisions.length >= 16) return toast("An event can have up to 16 divisions.");
          profile.divisions.push(newRegistrationDivision("Division " + (profile.divisions.length + 1), state.event.startDate));
        } else profile.divisions = profile.divisions.filter((d) => d.id !== button.dataset.division);
        state.event.registrationProfile = profile;
        save();
        renderPublishing();
      } else if (action === "save-event-details") void savePublication();
      else if (action === "remove-event-layout") void savePublication(false, button.dataset.layout);
      else if (action === "event-tools") showControllerTools();
      else if (action === "confirm-coin-result") {
        const id = state.activeEventId;
        if (!state.event?.coinChallenge || state.event.coinResult || coinConfirming || state.controller.phase !== "MATCH_COMPLETE") return;
        if (!remoteRevisions.has(id)) return toast("Reconnect and reopen the challenge to confirm its score.");
        coinConfirming = true;
        coinConfirmations.set(id, true);
        renderController();
        queueControllerSync();
      } else if (action === "undo" && !state.event?.coinResult && !coinConfirming) undo();
      else if (action === "set-break" && !state.event?.coinResult && !coinConfirming && !(state.event?.coinChallenge && state.controller.phase === "MATCH_COMPLETE")) showClockPicker();
      else if (action === "set-default-mode") {
        clockPickerMode = "default";
        renderClockPicker();
      } else if (action === "score-plus" || action === "score-minus") {
        const match = state.controller.activeMatch;
        if (match) adjustScore(startingEnd(match, button.dataset.side), action === "score-plus" ? 1 : -1);
      } else if (action === "export-log") exportLog();
      else if (action === "reset-all") {
        const auth = { authenticated: state.authenticated, authMode: state.authMode, member: state.member, operator: state.operator, route: state.authenticated ? "command-home" : "login" };
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(EVENT_LOG_KEY);
        state = { ...clone(defaultState), ...auth };
        save();
        render();
      } else if (action === "finalize-playoffs") toast("Qualifying is still active. Projection was not finalized.");
      else if (action === "team-detail") toast("Roster details belong to the future player app.");
    });
    document.addEventListener("change", (event) => {
      const registration = event.target.closest("[data-registration-prefix]");
      if (registration && ["organizerKey", "competitionType", "eventScope"].includes(event.target.dataset.registration) && registration.dataset.registrationPrefix !== "officialRegistration") {
        const prefix = registration.dataset.registrationPrefix, previous = prefix === "newEventRegistration" ? newEventRegistrationDraft : state.event.registrationProfile;
        const next = readRegistrationFields(prefix, previous || {}, organizerManager.context());
        if (event.target.dataset.registration === "organizerKey") {
          next.eventScope = "ONE_OFF";
          next.seriesId = null;
          next.seriesName = "";
          next.seasonId = null;
          next.seasonName = "";
        }
        if (prefix === "newEventRegistration") newEventRegistrationDraft = next;
        else {
          state.event.registrationProfile = next;
          save();
        }
        registration.outerHTML = registrationFields(prefix, next, organizerManager.context());
        if (prefix === "publicationRegistration") {
          const payment = app.querySelector("[data-event-payment]");
          if (payment) payment.hidden = next.competitionType !== "RANKED";
          const brand = app.querySelector("[data-event-brand]");
          if (brand) brand.hidden = next.organizerType === "PERSONAL";
        }
        return;
      }
      if (event.target.matches("[data-desk-month]")) {
        if (!state.authenticated || !ndaApproved) return;
        const date = calendarMonthDate(event.target.value, Number(deskCalendar.selectedDate?.slice(8) || 1));
        if (date) deskCalendar.selectedDate = date;
        renderCommandHome();
        app.querySelector("[data-desk-month]")?.focus({ preventScroll: true });
        return;
      }
      if (event.target.id === "drawDivision") {
        modalBody.dataset.drawDivision = event.target.value;
        delete modalBody.dataset.registeredEntries;
        const division = state.divisions.find((d) => d.id === event.target.value);
        $("#drawTeams").value = (division?.teamNames || []).join("\n");
        $("#drawStatus").textContent = "";
      }
      if (event.target.id === "eventStartDate" && $("#eventEndDate")) $("#eventEndDate").min = event.target.value;
      if (event.target.id === "venueRegion") refreshVenueOptions(true);
      if (event.target.id === "eventVenue") updateCustomVenue(event.target);
      if (event.target.id === "eventFormat") updateEventPointLimit(event.target.value);
      if (event.target.id === "draftBreaks") updateScheduleBreakTime(event.target.value);
      if (event.target.id === "connectionMode") updateConnectionMode(event.target.value);
      if (event.target.id === "staffDay") void lookupStaffEvent(staffCode, event.target.value || null);
      if (event.target.id === "staffManageDay") void loadStaffManagement(event.target.value);
      if (event.target.id === "scrimmageDeck") $("#splitDeckTeams")?.classList.toggle("hidden", event.target.value !== "split");
      if (event.target.id === "newEventDeck") {
        const split = event.target.value === "split";
        $("#newEventSplitTeams")?.classList.toggle("hidden", !split);
        for (const id of ["#newEventNextLeft", "#newEventNextRight"]) if ($(id)) $(id).disabled = !split;
      }
      if (event.target.id === "scrimmageFormat") $("#scrimmagePointLimit")?.closest(".field")?.classList.toggle("hidden", event.target.value === "uncapped");
      if (event.target.id === "countdownCue") {
        state.audio = { ...state.audio || {}, countdownCue: event.target.value };
        save();
        playCountdownCue();
      }
    });
    document.addEventListener("submit", (event) => {
      if (event.target.id === "eventSettingsForm") {
        event.preventDefault();
        saveEventSettings(event.target);
        return;
      }
      if (event.target.id === "scheduleBuilderForm") {
        event.preventDefault();
        advanceScheduleBuilder(event.target);
        return;
      }
      if (event.target.id === "staffConfigureForm") {
        event.preventDefault();
        void configureStaff(event.target);
        return;
      }
      if (event.target.id === "staffJoinForm") {
        event.preventDefault();
        void lookupStaffEvent(event.target.querySelector("#staffCode").value);
        return;
      }
      if (event.target.id !== "signInForm" && event.target.id !== "signUpForm") return;
      event.preventDefault();
      submitAuthentication(event.target);
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        if (state.authenticated) {
          void ensureControllerNda().then((ok) => {
            if (ok) {
              staffAuthReady = true;
              render();
              void refreshRemoteEvents();
            }
          });
          return;
        }
        void refreshRemoteEvents();
        if (!playerController) void loadStaffMine();
        queueControllerSync();
        if (state.route === "staff") void loadStaffManagement(staffManagement?.selectedDay);
        if (state.route === "join-staff" && staffPreview && !staffBusy) void lookupStaffEvent(staffCode, staffDay);
      }
    });
    setInterval(() => {
      if (state.route === "join-staff" && staffPreview?.own?.current && staffPreview.startedAt !== null && !staffPreview.endedAt) {
        const timer = document.querySelector("[data-staff-elapsed]");
        if (timer) timer.textContent = workTime(staffPreview.own.workedMs + Math.max(0, Date.now() - (staffPreview.receivedAt || Date.now())));
      }
    }, 1e3);
    window.addEventListener("online", () => {
      void refreshRemoteEvents();
      queueControllerSync();
    });
    setInterval(() => {
      void pollFieldConnections();
    }, 700);
    setInterval(() => {
      if (document.hidden || modal.open) return;
      if (state.route === "join-staff" && staffPreview?.own?.current && !staffBusy) void lookupStaffEvent(staffCode, staffDay, true);
      if (state.route === "staff" && staffManagement?.configured && !staffManagementBusy && !$("#staffConfigureForm")?.matches(":focus-within")) void loadStaffManagement(staffManagement.selectedDay);
    }, 15e3);
    state.activity = getLog().slice(-30).reverse();
    if (state.controller.activeAnchor) {
      const remaining = anchoredRemaining(state.controller.activeAnchor);
      if (state.controller.activeAnchor.kind === "break") state.controller.breakMs = remaining;
      else state.controller.gameMs = remaining;
    }
    controllerLoading();
    if (window.Capacitor?.isNativePlatform()) {
      void App.addListener("appUrlOpen", (event) => openStaffInvite(event.url)).catch(() => {
      });
      launchLinkReady = App.getLaunchUrl().then((event) => {
        if (event?.url) openStaffInvite(event.url);
      }).catch(() => {
      });
    } else if (isHostedController()) openStaffInvite(window.location.href);
    restoreAuthSession();
  })();
})();
/*! Bundled license information:

@capacitor/core/dist/index.js:
  (*! Capacitor: https://capacitorjs.com/ - MIT License *)
*/
